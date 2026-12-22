/**
 * 联网素材获取（主进程）。
 *
 * ## 为什么在主进程
 *
 * - 网络统一走 Electron 的 Chromium 网络栈（`session.fetch`）：**自动跟随系统代理**。
 *   Node 自带的 fetch 不认系统代理，开着 Clash 也连不上 YouTube / 谷歌，用户会以为是功能坏了；
 * - 截图要开隐藏的浏览器窗口，只有主进程能开；
 * - yt-dlp 是外部程序，只有主进程能起。
 *
 * ## 素材源（都是公开接口，没有 key 的也能用）
 *
 * | 源 | 要 key | 内容 | 授权 |
 * |---|---|---|---|
 * | 必应图片 | 否 | 全网图片（新闻图、产品图、人物图） | 版权归原作者 |
 * | Openverse / 维基共享资源 | 否 | CC 授权 / 公有领域图片 | 按条标注 |
 * | Pexels / Pixabay | 是（免费申请） | 高清实拍图片、视频 | 可商用 |
 * | YouTube | 否（用户登录着的 Chrome） | 键鼠搜索 + 全屏录屏只录一段（chromeDriver.ts）；没 Chrome 时 yt-dlp | 版权归原作者 |
 * | B 站 | 否（下载要 yt-dlp） | 只在 YouTube 连不上时默认搜 | 版权归原作者 |
 * | Internet Archive | 否 | 公有领域的历史影像（ffmpeg 只下一段） | 按条标注 |
 * | 必应 / 谷歌新闻 | 否 | 新闻标题、链接、时间 → 截图 / 头图 | 版权归原作者 |
 *
 * 国内网络下谷歌、YouTube、Openverse、维基访问不到是常态：各源独立超时、独立报错，
 * 一个源挂了不影响别的源，失败原因原样报给模型（它会换源或换关键词）。
 */
import { createHash } from 'node:crypto'
import { existsSync, statSync } from 'node:fs'
import { mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { BrowserWindow, app, nativeImage, safeStorage, session, type Session } from 'electron'
import {
  WEB_MEDIA_SOURCE_LABEL,
  planWebVideoSection,
  webVideoTailGuardSec,
  type WebMediaCandidate,
  type WebMediaChapter,
  type WebMediaFetchRequest,
  type WebMediaFetchResult,
  type WebMediaInspectRequest,
  type WebMediaInspectResult,
  type WebMediaRights,
  type WebMediaSearchRequest,
  type WebMediaSearchResult,
  type WebMediaSettings,
  type WebMediaSource,
  type WebMediaSourceNote,
  type WebMediaSourceReport,
  type WebMediaStatus
} from '../shared/webMedia'
import type { ArticleRequest, ArticleResult } from '../shared/research'
import { describeExpansion, eraOf, expandFootageQuery, isArchivalEra } from '../shared/footageLexicon'
import { chromeActivity, chromePageSource, chromeYouTubeRecord, chromeYouTubeSearch, findChrome, youtubeTailGuardSec } from './chromeDriver'
import { pickProxyEncoder } from './encoderProbe'
import { checkFootage, trimFootageTo, type FootageCheck } from './footageCheck'
import { applyOverlayFix, detectOverlays } from './footageOverlay'
import { labelWebContents, mainCount, mainError, mainLog } from './fileLog'
import { resolveBinaries } from './ffmpeg'
import { webMediaDir } from './paths'
import { runLogged } from './runLog'
// youtubeProbe 反过来也用这里的 httpGet / ytDlpInfo：两边都只在函数里调用对方，不在模块加载时用，循环引用没问题
import { inspectSections, parseWatchPage, probeKeywords, probeYouTubeCandidates } from './youtubeProbe'
import { heatPeaks } from '../shared/footageSections'

const UA_DESKTOP =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36'
const UA_MOBILE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1'
/** 维基的接口要求写明是谁在调（不写会被限流） */
const UA_API = 'ClipMaster9527/1.0 (desktop video editor; media search)'

/** 单个源的搜索超时 */
const SOURCE_TIMEOUT_MS = 15_000
/** 直链下载的大小上限 */
const MAX_FILE_BYTES = 400 * 1024 * 1024

// ---------------------------------------------------------------------------
// 设置（密钥加密落盘，和 API 配置同一套做法）
// ---------------------------------------------------------------------------

type DiskField = string | { enc: string }
type DiskSettings = { pexelsKey?: DiskField; pixabayKey?: DiskField; proxy?: string; ytDlpPath?: string; ytDlpCookies?: string }

const EMPTY_SETTINGS: WebMediaSettings = { pexelsKey: '', pixabayKey: '', proxy: '', ytDlpPath: '', ytDlpCookies: '' }
let settingsCache: WebMediaSettings | null = null

function settingsFile(): string {
  return join(app.getPath('userData'), 'web-media-settings.json')
}

function encode(value: string): DiskField {
  if (!value) return ''
  if (!safeStorage.isEncryptionAvailable()) return value
  try {
    return { enc: safeStorage.encryptString(value).toString('base64') }
  } catch {
    return value
  }
}

function decode(value: DiskField | undefined): string {
  if (!value) return ''
  if (typeof value === 'string') return value
  try {
    return safeStorage.decryptString(Buffer.from(value.enc, 'base64'))
  } catch (error) {
    mainError('webMedia', '素材源密钥解密失败（换机器 / 换系统账户后需要重填）', error)
    return ''
  }
}

export async function getWebMediaSettings(): Promise<WebMediaSettings> {
  if (settingsCache) return settingsCache
  try {
    const raw = existsSync(settingsFile()) ? (JSON.parse(await readFile(settingsFile(), 'utf8')) as DiskSettings) : {}
    settingsCache = {
      pexelsKey: decode(raw.pexelsKey),
      pixabayKey: decode(raw.pixabayKey),
      proxy: typeof raw.proxy === 'string' ? raw.proxy : '',
      ytDlpPath: typeof raw.ytDlpPath === 'string' ? raw.ytDlpPath : '',
      ytDlpCookies: typeof raw.ytDlpCookies === 'string' ? raw.ytDlpCookies : ''
    }
  } catch (error) {
    mainError('webMedia', '读素材源设置失败，按空处理', error)
    settingsCache = { ...EMPTY_SETTINGS }
  }
  return settingsCache
}

export async function setWebMediaSettings(patch: Partial<WebMediaSettings>): Promise<WebMediaSettings> {
  const current = await getWebMediaSettings()
  const next: WebMediaSettings = {
    pexelsKey: typeof patch.pexelsKey === 'string' ? patch.pexelsKey.trim() : current.pexelsKey,
    pixabayKey: typeof patch.pixabayKey === 'string' ? patch.pixabayKey.trim() : current.pixabayKey,
    proxy: typeof patch.proxy === 'string' ? patch.proxy.trim() : current.proxy,
    ytDlpPath: typeof patch.ytDlpPath === 'string' ? patch.ytDlpPath.trim() : current.ytDlpPath,
    ytDlpCookies: typeof patch.ytDlpCookies === 'string' ? patch.ytDlpCookies.trim() : current.ytDlpCookies
  }
  const disk: DiskSettings = {
    pexelsKey: encode(next.pexelsKey),
    pixabayKey: encode(next.pixabayKey),
    proxy: next.proxy,
    ytDlpPath: next.ytDlpPath,
    ytDlpCookies: next.ytDlpCookies
  }
  await writeFile(settingsFile(), JSON.stringify(disk, null, 2), 'utf8')
  settingsCache = next
  proxyApplied = null
  // 换了 cookies / 代理，之前「YouTube 要登录」的判断就不作数了
  youtubeBlocked = ''
  if (patch.ytDlpPath !== undefined) ytDlpCache = undefined
  mainLog('webMedia', 'info', '素材源设置已保存', {
    pexels: Boolean(next.pexelsKey),
    pixabay: Boolean(next.pixabayKey),
    代理: next.proxy ? '手填' : '跟随系统',
    ytDlp: next.ytDlpPath || '(自动)',
    cookies: cookieSource(next.ytDlpCookies) || '(无)'
  })
  return next
}

/** cookies 设置是哪一种：浏览器名 / 'file' / 'missing'（文件不存在）/ ''（没配） */
const COOKIE_BROWSER = /^(firefox|edge|chrome|chromium|brave|opera|vivaldi|whale|safari)\b/i
function cookieSource(value: string): string {
  const v = value.trim()
  if (!v) return ''
  const browser = COOKIE_BROWSER.exec(v)?.[1]
  if (browser) return browser.toLowerCase()
  return existsSync(v) ? 'file' : 'missing'
}

/** yt-dlp 下载时带的 cookies 参数（只用于下载：搜索不需要登录，少借用一次登录状态） */
function cookieArgs(value: string): string[] {
  const kind = cookieSource(value)
  if (!kind || kind === 'missing') return []
  return kind === 'file' ? ['--cookies', value.trim()] : ['--cookies-from-browser', value.trim()]
}

/** 这次运行里 YouTube 要求过登录验证（且没配 cookies）：之后的 YouTube 下载直接报原因，默认搜索也不再搜它 */
let youtubeBlocked = ''

// ---------------------------------------------------------------------------
// 网络：独立 session，代理按设置走（手填 / 系统）
// ---------------------------------------------------------------------------

/**
 * 两条线路：代理（手填的或系统的）和直连，各一个独立 session。
 *
 * 为什么要两条：实测用户的系统代理（Clash 127.0.0.1:7897）连 YouTube / 谷歌没问题，
 * 但连一部分国内图床直接断开（ERR_CONNECTION_CLOSED）；反过来直连又上不了谷歌。
 * 所以先走代理，网络层失败就换直连再试一次，并记住这个网站走哪条线（routeMemo）。
 */
const PARTITION = 'kb-web-media'
const PARTITION_DIRECT = 'kb-web-media-direct'
export type Route = 'proxy' | 'direct'
let proxyApplied: string | null = null
let directReady = false
const routeMemo = new Map<string, Route>()

function hardenSession(ses: Session): void {
  // 截图窗口也用这两个 session：别让网页拿到摄像头、通知、下载这些权限
  ses.setPermissionRequestHandler((_wc, _permission, callback) => callback(false))
  ses.on('will-download', (event) => event.preventDefault())
}

async function netSession(route: Route = 'proxy'): Promise<Session> {
  if (route === 'direct') {
    const ses = session.fromPartition(PARTITION_DIRECT)
    if (!directReady) {
      await ses.setProxy({ mode: 'direct' })
      hardenSession(ses)
      directReady = true
    }
    return ses
  }
  const ses = session.fromPartition(PARTITION)
  const settings = await getWebMediaSettings()
  const wanted = settings.proxy || 'system'
  if (proxyApplied !== wanted) {
    if (settings.proxy) await ses.setProxy({ proxyRules: settings.proxy, proxyBypassRules: '<local>' })
    else await ses.setProxy({ mode: 'system' })
    if (proxyApplied === null) hardenSession(ses)
    proxyApplied = wanted
  }
  return ses
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname
  } catch {
    return ''
  }
}

/** 这个网站先走哪条线：记过的按记的；没记过的先走代理（没有代理时两条线是一回事） */
/**
 * 国内站点（新闻、图床、视频站）：没记过线路时先直连。
 * 规则代理（Clash 等）常把国内站点的连接直接断掉（ERR_CONNECTION_CLOSED / EOF occurred in violation of protocol），
 * 先走代理就得白等一次失败再换线。直连不通照样会换代理重试。
 */
const CN_HOST =
  /(?:\.cn|bilibili\.com|hdslb\.com|biliimg\.com|bilivideo\.com|b23\.tv|sina\.com|sinaimg\.cn|qq\.com|gtimg\.com|qpic\.cn|163\.com|126\.net|sohu\.com|baidu\.com|bdstatic\.com|bcebos\.com|weibo\.com|douyin\.com|douyinpic\.com|ixigua\.com|kuaishou\.com|zhihu\.com|zhimg\.com|toutiao\.com|ifeng\.com|ithome\.com|17173\.com|csdn\.net|cctv\.com|36kr\.com|huxiu\.com|thepaper\.cn|xinhuanet\.com|people\.com\.cn)$/i

export function routeFor(url: string): Route {
  const host = hostOf(url)
  return routeMemo.get(host) ?? (CN_HOST.test(host) ? 'direct' : 'proxy')
}

/** 实际生效的代理（给 yt-dlp 用：它不认系统代理） */
export async function effectiveProxy(probeUrl = 'https://www.youtube.com'): Promise<string> {
  const settings = await getWebMediaSettings()
  if (settings.proxy) return settings.proxy
  try {
    const rule = await (await netSession('proxy')).resolveProxy(probeUrl)
    const hit = /(PROXY|HTTPS|SOCKS5|SOCKS)\s+([^\s;]+)/i.exec(rule)
    if (!hit) return ''
    const scheme = hit[1].toUpperCase()
    return `${scheme === 'PROXY' ? 'http' : scheme === 'HTTPS' ? 'https' : 'socks5'}://${hit[2]}`
  } catch {
    return ''
  }
}

export type FetchOut = { ok: boolean; status: number; text: string; bytes?: Buffer; contentType: string; error: string; finalUrl: string }

export type GetOptions = {
  headers?: Record<string, string>
  timeoutMs?: number
  binary?: boolean
  maxBytes?: number
  /** 带上 / 收下这个 session 里的 cookie（默认不带：只有 B 站搜索这类要访客 cookie 的接口才开） */
  credentials?: boolean
}

/**
 * 网络层失败（不是 HTTP 错误码）：换一条线再试一次，成功的那条记下来。
 *
 * 导出给 research.ts 用（资料检索、参考视频走的是同一套代理 / 直连策略和线路记忆 ——
 * 再写一份 fetch 就会出现「素材搜得到、资料搜不到」这种只差一个代理设置的怪事）。
 */
export async function httpGet(url: string, options: GetOptions = {}): Promise<FetchOut> {
  const first = routeFor(url)
  const out = await httpGetOnce(url, options, first)
  const host = hostOf(url)
  if (out.status !== 0) {
    if (host) routeMemo.set(host, first)
    return out
  }
  // 没有代理时两条线一样，不用重试
  if (first === 'proxy' && !(await effectiveProxy())) return out
  const second: Route = first === 'proxy' ? 'direct' : 'proxy'
  const retry = await httpGetOnce(url, options, second)
  if (retry.status !== 0) {
    if (host) routeMemo.set(host, second)
    mainLog('webMedia', 'debug', '换线路后连上了', { host, 线路: second, 原错误: out.error.slice(0, 80) })
    return retry
  }
  return { ...retry, error: `${out.error}；换${second === 'direct' ? '直连' : '代理'}也失败：${retry.error}` }
}

async function httpGetOnce(url: string, options: GetOptions, route: Route): Promise<FetchOut> {
  const ses = await netSession(route)
  const controller = new AbortController()
  const timeoutMs = options.timeoutMs ?? SOURCE_TIMEOUT_MS
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  /**
   * Referer 不能写进 headers：Chromium 网络栈会直接拒掉（net::ERR_BLOCKED_BY_CLIENT）。
   * 走 fetch 的 referrer 字段；网站防盗链看的就是它。
   */
  const { Referer: referer, ...headers } = options.headers ?? {}
  try {
    const response = await ses.fetch(url, {
      headers: { 'User-Agent': UA_DESKTOP, 'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8', ...headers },
      ...(referer && /^https?:/i.test(referer) ? { referrer: referer, referrerPolicy: 'unsafe-url' as const } : {}),
      ...(options.credentials ? { credentials: 'include' as const } : {}),
      signal: controller.signal,
      redirect: 'follow'
    })
    const contentType = response.headers.get('content-type') ?? ''
    const length = Number(response.headers.get('content-length') ?? 0)
    if (options.maxBytes && length > options.maxBytes) {
      controller.abort()
      return { ok: false, status: response.status, text: '', contentType, error: `文件太大（${Math.round(length / 1048576)} MB）`, finalUrl: response.url }
    }
    if (options.binary) {
      const bytes = Buffer.from(await response.arrayBuffer())
      return { ok: response.ok, status: response.status, text: '', bytes, contentType, error: response.ok ? '' : `HTTP ${response.status}`, finalUrl: response.url }
    }
    const text = await response.text()
    return { ok: response.ok, status: response.status, text, contentType, error: response.ok ? '' : `HTTP ${response.status}：${text.replace(/\s+/g, ' ').slice(0, 160)}`, finalUrl: response.url }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    return {
      ok: false,
      status: 0,
      text: '',
      contentType: '',
      error: controller.signal.aborted ? `超时（${Math.round(timeoutMs / 1000)} 秒，多半是这个网站在当前网络下连不上，需要代理）` : message,
      finalUrl: url
    }
  } finally {
    clearTimeout(timer)
  }
}

export async function getJson(url: string, headers?: Record<string, string>): Promise<{ ok: boolean; json: unknown; error: string }> {
  const out = await httpGet(url, { headers: { Accept: 'application/json', ...(headers ?? {}) } })
  if (!out.ok) return { ok: false, json: null, error: out.error }
  try {
    return { ok: true, json: JSON.parse(out.text), error: '' }
  } catch {
    return { ok: false, json: null, error: '返回的不是 JSON（可能被网关 / 登录页拦了）' }
  }
}

// ---------------------------------------------------------------------------
// 小工具
// ---------------------------------------------------------------------------

export type Rec = Record<string, unknown>
const rec = (value: unknown): Rec => (value && typeof value === 'object' ? (value as Rec) : {})
const arr = (value: unknown): unknown[] => (Array.isArray(value) ? value : [])
const str = (value: unknown): string => (typeof value === 'string' ? value : typeof value === 'number' ? String(value) : '')
const numOr = (value: unknown): number | undefined => (typeof value === 'number' && Number.isFinite(value) ? value : undefined)
/** HTML 实体解码（属性值里的 JSON 只能解码、不能去标签，否则描述里的 < 会把 JSON 截断） */
const decodeEntities = (text: string): string =>
  text
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_m, code: string) => String.fromCharCode(Number(code)))
    .replace(/&amp;/g, '&')
export const stripTags = (html: string): string => decodeEntities(html.replace(/<[^>]+>/g, '')).trim()

function hashOf(text: string): string {
  return createHash('sha1').update(text).digest('hex').slice(0, 16)
}

/** 搜到的候选按 id 留着，fetch 时直接取（最多留 600 条） */
const candidateCache = new Map<string, WebMediaCandidate>()

/** 按地址找搜过的候选：YouTube 视频号、archive.org 条目号，或者出处页 / 直链一模一样 */
function candidateForUrl(raw: string): WebMediaCandidate | undefined {
  const url = raw.trim()
  if (!/^https?:\/\//i.test(url)) return undefined
  const yt = /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/i.exec(url)?.[1]
  if (yt) return candidateCache.get(`youtube:${yt}`)
  const item = /archive\.org\/details\/([^/?#]+)/i.exec(url)?.[1]
  if (item) {
    const hit = candidateCache.get(`archive:${decodeURIComponent(item)}`)
    if (hit) return hit
  }
  for (const candidate of candidateCache.values()) if (candidate.pageUrl === url || candidate.url === url) return candidate
  return undefined
}
function remember(list: WebMediaCandidate[]): void {
  for (const item of list) {
    candidateCache.delete(item.id)
    candidateCache.set(item.id, { ...item, thumbData: undefined })
  }
  while (candidateCache.size > 600) {
    const oldest = candidateCache.keys().next().value
    if (oldest === undefined) break
    candidateCache.delete(oldest)
  }
}

export const RESTRICTED = '版权归原作者：只适合评论 / 报道性质的短引用，画面上标注来源'

// ---------------------------------------------------------------------------
// 各素材源
// ---------------------------------------------------------------------------

/**
 * lite：一次搜多个检索词时，附加检索词只走快路（不开 Chrome 键鼠搜 —— 那一路是串行的、要占用户屏幕十几秒，
 * 六个检索词排队就是一两分钟）。主检索词照旧什么路都试。
 */
type SourceSearch = (req: Required<Pick<WebMediaSearchRequest, 'query' | 'kind' | 'orientation' | 'lang'>> & { count: number; lite?: boolean }) => Promise<WebMediaCandidate[]>

/** 必应图片：全网图片，国内直连可用。解析 async 结果页里每张图的 m="{…}" JSON（murl 原图 / turl 缩略图 / purl 出处） */
const bingImages: SourceSearch = async ({ query, count, orientation }) => {
  const aspect = orientation === 'portrait' ? '+filterui:aspect-tall' : orientation === 'landscape' ? '+filterui:aspect-wide' : ''
  const url =
    `https://www.bing.com/images/async?q=${encodeURIComponent(query)}&first=0&count=${Math.min(35, count * 2)}` +
    `&mmasync=1&qft=${encodeURIComponent(`+filterui:imagesize-large${aspect}`)}`
  const out = await httpGet(url)
  if (!out.ok) throw new Error(out.error)
  const list: WebMediaCandidate[] = []
  for (const hit of out.text.matchAll(/\sm="([^"]+)"/g)) {
    try {
      const data = rec(JSON.parse(decodeEntities(hit[1])))
      const murl = str(data.murl)
      if (!/^https?:/i.test(murl)) continue
      const sizeHint = /(\d{3,5})\s*[x×]\s*(\d{3,5})/.exec(str(data.desc) + ' ' + str(data.t))
      list.push({
        id: `bing-images:${hashOf(murl)}`,
        source: 'bing-images',
        kind: 'image',
        title: str(data.t) || query,
        url: murl,
        pageUrl: str(data.purl) || murl,
        thumb: str(data.turl) || undefined,
        width: sizeHint ? Number(sizeHint[1]) : undefined,
        height: sizeHint ? Number(sizeHint[2]) : undefined,
        license: RESTRICTED,
        rights: 'restricted'
      })
    } catch {
      // 单条解析失败跳过
    }
    if (list.length >= count) break
  }
  return list
}

const OPENVERSE_LICENSE: Record<string, string> = { cc0: 'CC0（公有领域）', pdm: '公有领域', by: 'CC BY', 'by-sa': 'CC BY-SA', 'by-nd': 'CC BY-ND', 'by-nc': 'CC BY-NC', 'by-nc-sa': 'CC BY-NC-SA', 'by-nc-nd': 'CC BY-NC-ND' }

const openverse: SourceSearch = async ({ query, count, orientation }) => {
  const aspect = orientation === 'portrait' ? '&aspect_ratio=tall' : orientation === 'landscape' ? '&aspect_ratio=wide' : ''
  const res = await getJson(`https://api.openverse.org/v1/images/?q=${encodeURIComponent(query)}&page_size=${Math.min(20, count)}&mature=false${aspect}`, { 'User-Agent': UA_API })
  if (!res.ok) throw new Error(res.error)
  return arr(rec(res.json).results).map((raw): WebMediaCandidate => {
    const item = rec(raw)
    const code = str(item.license).toLowerCase()
    const free = code === 'cc0' || code === 'pdm'
    return {
      id: `openverse:${str(item.id)}`,
      source: 'openverse',
      kind: 'image',
      title: str(item.title) || query,
      url: str(item.url),
      pageUrl: str(item.foreign_landing_url) || str(item.url),
      thumb: str(item.thumbnail) || undefined,
      width: numOr(item.width),
      height: numOr(item.height),
      author: str(item.creator) || undefined,
      license: `${OPENVERSE_LICENSE[code] ?? code.toUpperCase()}${free ? '' : ` ${str(item.license_version)}`}`.trim(),
      licenseUrl: str(item.license_url) || undefined,
      rights: free ? 'free' : code.includes('nc') || code.includes('nd') ? 'restricted' : 'attribution'
    }
  }).filter((item) => /^https?:/.test(item.url))
}

const wikimedia: SourceSearch = async ({ query, count, kind }) => {
  const filter = kind === 'video' ? 'filetype:video' : 'filetype:bitmap'
  const search = async (q: string): Promise<unknown[]> => {
    const url =
      'https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*&generator=search&gsrnamespace=6' +
      `&gsrsearch=${encodeURIComponent(`${q} ${filter}`)}&gsrlimit=${Math.min(20, count)}` +
      '&prop=imageinfo&iiprop=url|size|mime|extmetadata&iiurlwidth=480'
    const res = await getJson(url, { 'User-Agent': UA_API })
    if (!res.ok) throw new Error(res.error)
    return Object.values(rec(rec(rec(res.json).query).pages))
  }
  /**
   * 维基共享的搜索要求**每个词都命中**：模型给的长句关键词（"Great Depression Germany unemployed men 1930"）
   * 经常一条都搜不到，然后它就换着说法白搜好几轮。没结果时自动去掉末尾的词再搜（最多两次，至少留两个词）。
   */
  const words = query.trim().split(/\s+/)
  let pages = await search(query)
  for (let drop = 1; !pages.length && drop <= 2 && words.length - drop >= 2; drop += 1) {
    pages = await search(words.slice(0, words.length - drop).join(' '))
  }
  return pages
    .map((raw): WebMediaCandidate | null => {
      const page = rec(raw)
      const info = rec(arr(page.imageinfo)[0])
      const meta = rec(info.extmetadata)
      const license = stripTags(str(rec(meta.LicenseShortName).value)) || '见出处页'
      const mime = str(info.mime)
      if (kind !== 'video' && !/^image\/(jpeg|png|webp|gif)/.test(mime)) return null
      if (kind === 'video' && !/^video\//.test(mime)) return null
      const free = /public domain|cc0|pd/i.test(license)
      return {
        id: `wikimedia:${str(page.pageid)}`,
        source: 'wikimedia',
        kind: kind === 'video' ? 'video' : 'image',
        title: str(page.title).replace(/^File:/, '').replace(/\.[a-z0-9]+$/i, ''),
        url: str(info.url),
        pageUrl: str(info.descriptionurl) || str(info.url),
        thumb: str(info.thumburl) || undefined,
        width: numOr(info.width),
        height: numOr(info.height),
        author: stripTags(str(rec(meta.Artist).value)).slice(0, 60) || undefined,
        license,
        licenseUrl: str(rec(meta.LicenseUrl).value) || undefined,
        rights: free ? 'free' : /nc|nd/i.test(license) ? 'restricted' : 'attribution'
      }
    })
    .filter((item): item is WebMediaCandidate => Boolean(item))
}

const pexels: SourceSearch = async ({ query, count, kind, orientation }) => {
  const key = (await getWebMediaSettings()).pexelsKey
  if (!key) throw new Error('没填 Pexels API Key（设置 → AI 剪辑 → 联网素材，免费申请）')
  const orient = orientation === 'any' ? '' : `&orientation=${orientation}`
  if (kind === 'video') {
    const res = await getJson(`https://api.pexels.com/videos/search?query=${encodeURIComponent(query)}&per_page=${Math.min(20, count)}${orient}`, { Authorization: key })
    if (!res.ok) throw new Error(res.error)
    return arr(rec(res.json).videos).map((raw): WebMediaCandidate => {
      const item = rec(raw)
      // 挑 1080p 以内最大的 mp4
      const files = arr(item.video_files)
        .map(rec)
        .filter((file) => str(file.file_type) === 'video/mp4' && (numOr(file.height) ?? 0) > 0)
        .sort((a, b) => Math.min(numOr(b.width) ?? 0, numOr(b.height) ?? 0) - Math.min(numOr(a.width) ?? 0, numOr(a.height) ?? 0))
      const best = files.find((file) => Math.min(numOr(file.width) ?? 0, numOr(file.height) ?? 0) <= 1080) ?? files[files.length - 1] ?? {}
      return {
        id: `pexels:v${str(item.id)}`,
        source: 'pexels',
        kind: 'video',
        title: str(item.url).split('/').filter(Boolean).pop()?.replace(/-\d+$/, '').replace(/-/g, ' ') || query,
        url: str(best.link),
        pageUrl: str(item.url),
        thumb: str(item.image) || undefined,
        width: numOr(best.width),
        height: numOr(best.height),
        durationSec: numOr(item.duration),
        author: str(rec(item.user).name) || undefined,
        license: 'Pexels License（可免费商用，不用署名）',
        rights: 'free'
      }
    }).filter((item) => item.url)
  }
  const res = await getJson(`https://api.pexels.com/v1/search?query=${encodeURIComponent(query)}&per_page=${Math.min(30, count)}${orient}`, { Authorization: key })
  if (!res.ok) throw new Error(res.error)
  return arr(rec(res.json).photos).map((raw): WebMediaCandidate => {
    const item = rec(raw)
    const src = rec(item.src)
    return {
      id: `pexels:p${str(item.id)}`,
      source: 'pexels',
      kind: 'image',
      title: str(item.alt) || query,
      url: str(src.large2x) || str(src.original),
      pageUrl: str(item.url),
      thumb: str(src.medium) || str(src.small) || undefined,
      width: numOr(item.width),
      height: numOr(item.height),
      author: str(item.photographer) || undefined,
      license: 'Pexels License（可免费商用，不用署名）',
      rights: 'free'
    }
  })
}

const pixabay: SourceSearch = async ({ query, count, kind, orientation }) => {
  const key = (await getWebMediaSettings()).pixabayKey
  if (!key) throw new Error('没填 Pixabay API Key（设置 → AI 剪辑 → 联网素材，免费申请）')
  const per = Math.max(3, Math.min(30, count))
  if (kind === 'video') {
    const res = await getJson(`https://pixabay.com/api/videos/?key=${encodeURIComponent(key)}&q=${encodeURIComponent(query)}&per_page=${per}&safesearch=true`)
    if (!res.ok) throw new Error(res.error)
    return arr(rec(res.json).hits).map((raw): WebMediaCandidate => {
      const item = rec(raw)
      const videos = rec(item.videos)
      const pick = rec(videos.large).url ? rec(videos.large) : rec(videos.medium).url ? rec(videos.medium) : rec(videos.small)
      return {
        id: `pixabay:v${str(item.id)}`,
        source: 'pixabay',
        kind: 'video',
        title: str(item.tags) || query,
        url: str(pick.url),
        pageUrl: str(item.pageURL),
        thumb: str(pick.thumbnail) || undefined,
        width: numOr(pick.width),
        height: numOr(pick.height),
        durationSec: numOr(item.duration),
        author: str(item.user) || undefined,
        license: 'Pixabay Content License（可免费商用）',
        rights: 'free'
      }
    }).filter((item) => item.url)
  }
  const orient = orientation === 'portrait' ? '&orientation=vertical' : orientation === 'landscape' ? '&orientation=horizontal' : ''
  const res = await getJson(`https://pixabay.com/api/?key=${encodeURIComponent(key)}&q=${encodeURIComponent(query)}&per_page=${per}&image_type=photo&safesearch=true${orient}`)
  if (!res.ok) throw new Error(res.error)
  return arr(rec(res.json).hits).map((raw): WebMediaCandidate => {
    const item = rec(raw)
    return {
      id: `pixabay:p${str(item.id)}`,
      source: 'pixabay',
      kind: 'image',
      title: str(item.tags) || query,
      url: str(item.largeImageURL),
      pageUrl: str(item.pageURL),
      thumb: str(item.webformatURL) || str(item.previewURL) || undefined,
      width: numOr(item.imageWidth),
      height: numOr(item.imageHeight),
      author: str(item.user) || undefined,
      license: 'Pixabay Content License（可免费商用）',
      rights: 'free'
    }
  })
}

/**
 * yt-dlp 输出到管道时按系统代码页（GBK）编码：中文报错、中文标题、含中文的文件路径（--print filepath）都会乱码，
 * 路径乱码就找不到下好的文件。官方 exe 是 PyInstaller 打包的、不认 PYTHONIOENCODING，
 * 所以每次调用都带 `--encoding utf-8`（YTDLP_BASE）；环境变量只照顾 pip 装的 yt-dlp。
 */
function ytDlpSpawn(): { env: NodeJS.ProcessEnv } {
  return { env: { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' } }
}
const YTDLP_BASE = ['--ignore-config', '--no-warnings', '--encoding', 'utf-8']

/** 网络层失败（连不上，不是网站拒绝）：换一条线再试 */
const YTDLP_NET_FAIL =
  /SSLError|EOF occurred|timed? ?out|Connection (?:refused|reset|aborted)|Remote end closed|getaddrinfo|Tunnel connection failed|ProxyError|Network is unreachable|Temporary failure in name resolution|No route to host/i
/** 网站风控 / 限流（B 站搜索常见 412）：换线没用，隔一会儿同一条线再试一次 */
const YTDLP_THROTTLED = /HTTP Error (?:412|429)/i
const YOUTUBE_URL = /youtube\.com|youtu\.be/i

type YtRoute = { route: Route; args: string[] }

/**
 * yt-dlp 走哪条线。它**不传 --proxy 时会自己读系统代理**（Windows 注册表），想直连必须显式传空串。
 * 记住过的线路优先；没记过的国内站直连优先、其余代理优先。没有代理时只有直连一条。
 */
async function ytDlpRoutes(siteUrl: string): Promise<YtRoute[]> {
  const proxy = await effectiveProxy(siteUrl)
  const direct: YtRoute = { route: 'direct', args: ['--proxy', ''] }
  if (!proxy) return [direct]
  const viaProxy: YtRoute = { route: 'proxy', args: ['--proxy', proxy] }
  return routeFor(siteUrl) === 'direct' ? [direct, viaProxy] : [viaProxy, direct]
}

type YtRun = Awaited<ReturnType<typeof runLogged>> & { route: Route; errorText: string }

/** stderr 里真正的报错那一行（yt-dlp 会先打一堆 WARNING） */
function ytDlpError(run: { stderr: string; spawnError: string; timedOut: boolean }, timeoutSec: number): string {
  if (run.timedOut) return `超时（${timeoutSec} 秒）`
  const lines = run.stderr.split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
  const line = lines.filter((item) => /^ERROR/.test(item)).pop() ?? lines.pop() ?? run.spawnError ?? 'yt-dlp 失败'
  const code = Number(/ffmpeg exited with code (\d+)/.exec(line)?.[1] ?? NaN)
  const why = FFMPEG_EXIT_HINT[code]
  return why ? `${line}（${why}）` : line
}

/**
 * 只下一段时 ffmpeg 的退出码是 32 位无符号写法的 FFmpeg 错误码，看不出意思：
 * 3436169992 = AVERROR_HTTP_FORBIDDEN（片源地址回 403，2026-10-13 的日志里出现过好几次），4294967158 = -138（ETIMEDOUT）。
 */
const FFMPEG_EXIT_HINT: Record<number, string> = {
  3436169992: '片源地址拒绝了下载请求（HTTP 403）',
  4294967158: '连接片源超时 / 30 秒没收到数据'
}

/**
 * 按线路依次跑 yt-dlp：连不上才换线（网站拒绝 / 视频本身的问题换线没用）；被限流就同一条线隔一会儿再试一次。
 * 跑通的线路按站点记下来；都失败时 errorText 里两条线的原因都在（只报最后一条会把真正的原因藏起来）。
 */
async function runYtDlp(
  bin: string,
  siteUrl: string,
  build: (route: YtRoute) => string[],
  options: { timeoutMs: number; data: Record<string, unknown>; retryOnTimeout: boolean }
): Promise<YtRun> {
  const routes = await ytDlpRoutes(siteUrl)
  const timeoutSec = Math.round(options.timeoutMs / 1000)
  const errors: string[] = []
  let last: YtRun | null = null
  for (const route of routes) {
    const once = (): ReturnType<typeof runLogged> =>
      runLogged('ytdlp', bin, build(route), { timeoutMs: options.timeoutMs, spawn: ytDlpSpawn(), data: { ...options.data, 线路: route.route } })
    let run = await once()
    if (!run.ok && !run.timedOut && YTDLP_THROTTLED.test(run.stderr)) {
      await wait(1800)
      run = await once()
    }
    if (run.ok) {
      routeMemo.set(hostOf(siteUrl), route.route)
      return { ...run, route: route.route, errorText: '' }
    }
    const why = ytDlpError(run, timeoutSec)
    errors.push(routes.length > 1 ? `${route.route === 'direct' ? '直连' : '走代理'}：${why}` : why)
    last = { ...run, route: route.route, errorText: errors.join('；') }
    const retry = run.timedOut ? options.retryOnTimeout : YTDLP_NET_FAIL.test(run.stderr)
    if (!retry) break
  }
  return last as YtRun
}

/** YouTube 把当前网络判成机器人时的说明（没配 cookies 的情况） */
const YOUTUBE_BOT_HELP =
  'YouTube 把当前网络（代理出口 IP）判成了机器人，yt-dlp 没有登录 cookies 下不了：' +
  '装了 Chrome 时会改用用户登录着的 Chrome 全屏录屏；没有 Chrome 就请用户在「设置 → AI 剪辑 → 联网素材」里配 cookies（Firefox 最稳），这次先换档案馆 / B 站视频'

/** YouTube / B 站：交给 yt-dlp 的站内搜索（ytsearchN: / bilisearchN:），只取列表不下载 */
function platformSearch(source: 'youtube' | 'bilibili'): SourceSearch {
  return async ({ query, count }) => {
    const bin = await findYtDlp()
    if (!bin) throw new Error('没装 yt-dlp（设置 → AI 剪辑 → 联网素材 → 安装 yt-dlp，或让 AI 调 web_media_setup）')
    const prefix = source === 'youtube' ? 'ytsearch' : 'bilisearch'
    const site = source === 'youtube' ? 'https://www.youtube.com' : 'https://www.bilibili.com'
    const run = await runYtDlp(
      bin.path,
      site,
      (route) => [...YTDLP_BASE, '--flat-playlist', '-J', ...route.args, `${prefix}${Math.min(15, count)}:${query}`],
      { timeoutMs: 40_000, data: { source, query }, retryOnTimeout: true }
    )
    if (!run.ok) {
      throw new Error(
        `${run.errorText}${source === 'bilibili' && /412/.test(run.errorText) ? '（B 站搜索接口的风控，过一会儿再搜或换个关键词）' : ''}`
      )
    }
    let json: Rec
    try {
      json = rec(JSON.parse(run.stdout))
    } catch {
      throw new Error('yt-dlp 返回的不是 JSON')
    }
    return arr(json.entries).map((raw): WebMediaCandidate => {
      const item = rec(raw)
      const id = str(item.id)
      const pageUrl = source === 'youtube' ? `https://www.youtube.com/watch?v=${id}` : str(item.url) || str(item.webpage_url)
      const thumbs = arr(item.thumbnails).map(rec)
      const thumb = source === 'youtube' ? `https://i.ytimg.com/vi/${id}/mqdefault.jpg` : str(thumbs[thumbs.length - 1]?.url) || str(item.thumbnail)
      return {
        id: `${source}:${id || hashOf(pageUrl)}`,
        source,
        kind: 'video',
        title: str(item.title) || query,
        url: pageUrl,
        pageUrl,
        thumb: thumb ? thumb.replace(/^\/\//, 'https://') : undefined,
        durationSec: numOr(item.duration),
        author: str(item.channel) || str(item.uploader) || undefined,
        license: RESTRICTED,
        rights: 'restricted'
      }
    }).filter((item) => /^https?:/.test(item.pageUrl))
  }
}

// ---------------------------------------------------------------------------
// YouTube：用户登录着的 Chrome（键鼠搜索 + 全屏录屏）为主；连不上 YouTube 时默认改用 B 站
// ---------------------------------------------------------------------------

let youtubeNet: { ok: boolean; message: string; at: number } | null = null

/** YouTube 在当前网络下连不连得上（和 Chrome 一样跟随系统代理）。连得上就以它为主，连不上才用 B 站等国内站 */
export async function youtubeReachable(): Promise<{ ok: boolean; message: string }> {
  if (youtubeNet && Date.now() - youtubeNet.at < (youtubeNet.ok ? 10 * 60_000 : 2 * 60_000)) return youtubeNet
  const out = await httpGet('https://www.youtube.com/generate_204', { timeoutMs: 8000 })
  const ok = out.status === 204 || out.status === 200
  youtubeNet = { ok, message: ok ? '' : out.error || `HTTP ${out.status}`, at: Date.now() }
  mainLog('webMedia', ok ? 'debug' : 'info', 'YouTube 连通性', { ok, message: youtubeNet.message.slice(0, 120) })
  return youtubeNet
}

const youtubeIdOf = (url: string): string => /(?:[?&]v=|youtu\.be\/|\/shorts\/|\/embed\/|\/live\/)([\w-]{11})/.exec(url)?.[1] ?? ''

/** 某个名字下的所有对象（YouTube 页面数据的结构经常改，按名字找比按路径找稳） */
export function collectByKey(node: unknown, key: string, limit: number, out: Rec[] = [], depth = 0): Rec[] {
  if (out.length >= limit || depth > 60 || !node || typeof node !== 'object') return out
  if (Array.isArray(node)) {
    for (const item of node) collectByKey(item, key, limit, out, depth + 1)
    return out
  }
  for (const [name, value] of Object.entries(node as Rec)) {
    if (out.length >= limit) break
    if (name === key && value && typeof value === 'object' && !Array.isArray(value)) out.push(value as Rec)
    else collectByKey(value, key, limit, out, depth + 1)
  }
  return out
}

/** YouTube 的文字字段：{ simpleText } 或 { runs: [{ text }] } */
export const ytText = (value: unknown): string => str(rec(value).simpleText) || arr(rec(value).runs).map((run) => str(rec(run).text)).join('')

/**
 * 结果页里**主搜索结果列表**那些条目（按页面上的先后顺序）。
 *
 * 为什么不能直接满页找 `videoRenderer`：YouTube 的结果页里除了主列表，还塞着「大家也在看」
 * （`shelfRenderer`）、Shorts 架子（`reelShelfRenderer`）、「同频道的其它视频」（频道卡片下挂的
 * `horizontalCardListRenderer`）、以及页面右侧 / 底部的推荐。它们和关键词常常没什么关系，
 * 满页乱找再按出现顺序取前几条，拿到的就可能是一条完全不对题的片子 —— 这是「联网找到不相关素材」的主因之一。
 *
 * 主列表的路径是固定的：`contents.twoColumnSearchResultsRenderer.primaryContents.sectionListRenderer
 * .contents[].itemSectionRenderer.contents[].videoRenderer`。只认 itemSectionRenderer 下**直接**挂着的
 * videoRenderer，架子类的容器整个跳过。路径变了（YouTube 改版）就退回满页找，并在日志里记一条。
 */
export function youtubeMainResults(data: Rec): { items: Rec[]; fallback: boolean } {
  const column = collectByKey(data, 'twoColumnSearchResultsRenderer', 1)[0]
  const sections = arr(rec(rec(rec(column ?? {}).primaryContents).sectionListRenderer).contents).map(rec)
  const items: Rec[] = []
  for (const section of sections) {
    const list = arr(rec(section.itemSectionRenderer).contents).map(rec)
    for (const entry of list) {
      // 只要直接挂着的 videoRenderer：架子（shelfRenderer / reelShelfRenderer / horizontalCardListRenderer…）整个跳过
      const video = rec(entry.videoRenderer)
      if (str(video.videoId)) items.push(video)
    }
  }
  if (items.length) return { items, fallback: false }
  return { items: collectByKey(data, 'videoRenderer', 80), fallback: true }
}

/** 结果页源码 → 候选。只要普通视频：直播 / 首播没有时长、录不了一段；Shorts 不在 videoRenderer 里 */
function parseYouTubeResults(html: string, count: number): WebMediaCandidate[] {
  const data = extractJsonAfter(html, 'var ytInitialData') ?? extractJsonAfter(html, 'ytInitialData')
  if (!data) return []
  const out: WebMediaCandidate[] = []
  const seen = new Set<string>()
  const main = youtubeMainResults(data)
  if (main.fallback) mainLog('webMedia', 'info', 'YouTube 结果页结构变了，退回满页找视频（可能混进推荐 / 大家也在看）', {})
  for (const item of main.items) {
    const candidate = youtubeCandidateOf(item)
    if (!candidate || seen.has(candidate.id)) continue
    seen.add(candidate.id)
    out.push(candidate)
    if (out.length >= count) break
  }
  return out
}

/**
 * 一个 videoRenderer（搜索结果 / 频道内搜索 / 频道视频页都是这个结构）→ 候选。
 * 没有时长的是直播 / 首播，录不了一段，跳过。带上频道主页（channelUrl）：找到一条好素材之后，
 * 同一个频道（档案馆、通讯社、新闻片公司、同题材博主）往往还有几十上百条同类影像，browse_web_channel 接着往里翻。
 */
export function youtubeCandidateOf(item: Rec): WebMediaCandidate | null {
  const id = str(item.videoId)
  if (!/^[\w-]{11}$/.test(id)) return null
  const durationSec = clockSec(ytText(item.lengthText))
  if (!durationSec) return null
  const thumbs = arr(rec(item.thumbnail).thumbnails).map(rec)
  // 「匹配章节」：结果里和关键词对上的那几个时间点，可以直接当 fromSec
  const moments = collectByKey(item, 'macroMarkersListItemRenderer', 6)
    .map((marker): WebMediaChapter | null => {
      const startSec = clockSec(ytText(marker.timeDescription))
      const title = ytText(marker.title)
      return startSec === undefined || !title ? null : { startSec, title }
    })
    .filter((marker): marker is WebMediaChapter => Boolean(marker))
  const pageUrl = `https://www.youtube.com/watch?v=${id}`
  const owner = rec(arr(rec(item.ownerText ?? item.longBylineText).runs)[0])
  const browse = rec(rec(owner.navigationEndpoint).browseEndpoint)
  const base = str(browse.canonicalBaseUrl) || (str(browse.browseId) ? `/channel/${str(browse.browseId)}` : '')
  return {
    id: `youtube:${id}`,
    source: 'youtube',
    kind: 'video',
    title: ytText(item.title) || id,
    url: pageUrl,
    pageUrl,
    thumb: str(thumbs[thumbs.length - 1]?.url) || `https://i.ytimg.com/vi/${id}/mqdefault.jpg`,
    durationSec,
    author: ytText(item.ownerText) || ytText(item.longBylineText) || undefined,
    ...(base ? { channelUrl: `https://www.youtube.com${base}` } : {}),
    license: RESTRICTED,
    rights: 'restricted',
    ...(moments.length ? { moments } : {})
  }
}

/**
 * YouTube 搜索：匿名打开结果页 → 用户的 Chrome 里点搜索框、键盘输入回车（登录状态下的结果）→ yt-dlp，
 * 前一种不行才换下一种。当前网络连不上 YouTube 就直接报原因（默认源这时换成 B 站）。
 */
const youtube: SourceSearch = async (params) => {
  const net = await youtubeReachable()
  if (!net.ok) throw new Error(`当前网络连不上 YouTube（${net.message.slice(0, 60)}）：改搜 B 站（sources 加 bilibili）`)
  const notes: string[] = []
  /**
   * 先匿名读结果页（两三秒），结果不够才用用户的 Chrome 键鼠搜（十几到三十秒，还要占用户的鼠标键盘）。
   * 以前反过来：2026-10-12 那支片子 13 次搜索花了 3.6 分钟，大部分是在等 Chrome 开窗口、打字、翻页。
   *
   * `sp=EgIQAQ%3D%3D` 是 YouTube 的「类型 = 视频」筛选（网页上点「筛选器 → 视频」就是这个参数）。
   * 加上它，结果页里就不会混进频道卡片、播放列表和 Shorts 架子 —— 少一类不对题的候选。
   */
  const anon = await httpGet(`https://www.youtube.com/results?search_query=${encodeURIComponent(params.query)}&sp=EgIQAQ%3D%3D&hl=zh-CN`, {
    timeoutMs: 20_000
  })
  const anonList = anon.ok ? parseYouTubeResults(anon.text, params.count) : []
  if (anonList.length >= Math.min(4, params.count)) return anonList
  notes.push(anon.ok ? `匿名结果页只解析出 ${anonList.length} 条` : `匿名结果页读不到：${anon.error.slice(0, 60)}`)
  // 附加检索词：匿名读到几条算几条，不排队开 Chrome
  if (params.lite) {
    if (anonList.length) return anonList
    throw new Error(notes.join('；'))
  }
  if (await findChrome()) {
    const page = await within(chromeYouTubeSearch(params.query), 45_000, 'Chrome 搜 YouTube').catch((error: unknown) => ({
      ok: false as const,
      message: error instanceof Error ? error.message : String(error)
    }))
    if (page.ok) {
      const list = parseYouTubeResults(page.html, params.count)
      if (list.length) {
        mainLog('webMedia', 'info', 'YouTube 搜索改用 Chrome', { query: params.query, 原因: notes })
        return list
      }
      notes.push('Chrome 结果页里没解析出视频')
    } else notes.push(`Chrome：${page.message}`)
  }
  if (anonList.length) return anonList
  try {
    return await platformSearch('youtube')(params)
  } catch (error) {
    throw new Error(`${notes.length ? `${notes.join('；')}；` : ''}${error instanceof Error ? error.message : String(error)}`)
  }
}

/** 「97:30」「1:02:03」→ 秒 */
export function clockSec(text: string): number | undefined {
  const parts = text.trim().split(':').map(Number)
  if (!text.trim() || parts.some((n) => !Number.isFinite(n))) return undefined
  return parts.reduce((sum, n) => sum * 60 + n, 0)
}

/** 访客 cookie（buvid3）拿过了没有：每个 session 拿一次就够 */
let biliWarm = false

/**
 * B 站搜索：直接调网页版的搜索接口（不用登录，也不用 yt-dlp）。
 *
 * 不用 yt-dlp 的 bilisearch：它每次都是新进程、没有 cookie，接口动不动回 412（风控），
 * 而且 flat 结果只有地址 —— 没有标题、时长、封面，联系表上只剩一排空格子。
 * 网页接口一次给全。先访问一次首页拿访客 cookie；新 cookie 的第一次搜索仍可能 412，隔一会儿重试就过（实测）。
 * 下载照旧走 yt-dlp。
 */
/** B 站 WBI 签名用的混淆表（网页端同一张表） */
const WBI_MIXIN = [
  46, 47, 18, 2, 53, 8, 23, 32, 15, 50, 10, 31, 58, 3, 45, 35, 27, 43, 5, 49, 33, 9, 42, 19, 29, 28, 14, 39, 12, 38, 41, 13, 37, 48, 7, 16, 24, 55, 40, 61, 26, 17, 0, 1, 60, 51, 30, 4, 22, 25, 54, 21,
  56, 59, 6, 63, 57, 62, 11, 36, 20, 34, 44, 52
]
let wbiKey: { key: string; at: number } | null = null

/** WBI 签名的密钥：从 nav 接口的 wbi_img 里拼出来（不用登录；一小时换一次） */
async function biliWbiKey(): Promise<string> {
  if (wbiKey && Date.now() - wbiKey.at < 3_600_000) return wbiKey.key
  const res = await httpGet('https://api.bilibili.com/x/web-interface/nav', { timeoutMs: 10_000, credentials: true, headers: { Referer: 'https://www.bilibili.com/' } })
  let img: Rec = {}
  try {
    img = rec(rec(rec(JSON.parse(res.text)).data).wbi_img)
  } catch {
    return ''
  }
  const name = (url: string): string => url.split('/').pop()?.split('.')[0] ?? ''
  const raw = name(str(img.img_url)) + name(str(img.sub_url))
  const key = WBI_MIXIN.map((i) => raw[i] ?? '').join('').slice(0, 32)
  if (key.length === 32) wbiKey = { key, at: Date.now() }
  return key
}

function wbiQuery(params: Record<string, string | number>, key: string): string {
  const all: Record<string, string | number> = { ...params, wts: Math.floor(Date.now() / 1000) }
  const query = Object.keys(all)
    .sort()
    .map((k) => `${encodeURIComponent(k)}=${encodeURIComponent(String(all[k]).replace(/[!'()*]/g, ''))}`)
    .join('&')
  return `${query}&w_rid=${createHash('md5').update(query + key).digest('hex')}`
}

/**
 * B 站搜索的**原始结果**（没有映射成候选）。
 *
 * 导出是因为 research.ts 要的字段比 WebMediaCandidate 多：`play` 播放、`favorites` 收藏、
 * `review` 评论、`danmaku` 弹幕、`description` 简介 —— 找同题材高赞视频就靠这些。
 * 搜索的风控重试逻辑只写一份（见下面的注释），两边共用。
 */
export async function biliSearchRaw(query: string): Promise<Rec[]> {
  if (!biliWarm) {
    const home = await httpGet('https://www.bilibili.com/', { timeoutMs: 10_000, credentials: true })
    biliWarm = home.ok
  }
  /**
   * 普通接口和带 WBI 签名的接口轮着试。实测：新会话的头几次普通请求经常回 412（风控），
   * 这时签名接口能过；过了一两次之后普通接口也就正常了。签名接口偶尔回「成功但 0 条」，那也算没过、接着试。
   */
  const plain = `https://api.bilibili.com/x/web-interface/search/type?search_type=video&page=1&keyword=${encodeURIComponent(query)}`
  const attempts: Array<() => Promise<string>> = [
    async () => plain,
    async () => {
      const key = await biliWbiKey()
      return key ? `https://api.bilibili.com/x/web-interface/wbi/search/type?${wbiQuery({ search_type: 'video', page: 1, keyword: query }, key)}` : plain
    },
    async () => plain,
    async () => {
      const key = await biliWbiKey()
      return key ? `https://api.bilibili.com/x/web-interface/wbi/search/type?${wbiQuery({ search_type: 'video', page: 1, keyword: query }, key)}` : plain
    }
  ]
  let results: unknown[] = []
  let lastError = ''
  for (const [index, next] of attempts.entries()) {
    if (index > 0) await wait(600 + index * 600)
    const res = await httpGet(await next(), { timeoutMs: 12_000, credentials: true, headers: { Accept: 'application/json', Referer: 'https://search.bilibili.com/' } })
    if (!res.ok) {
      lastError = res.status === 412 ? '搜索接口风控（412）' : res.error || `HTTP ${res.status}`
      continue
    }
    let json: Rec
    try {
      json = rec(JSON.parse(res.text))
    } catch {
      lastError = '返回的不是 JSON（可能被风控页拦了）'
      continue
    }
    if (numOr(json.code) !== 0) {
      lastError = `搜索失败：${str(json.message) || str(json.code)}`
      continue
    }
    results = arr(rec(json.data).result)
    if (results.length) break
    lastError = '0 条'
  }
  if (!results.length) {
    if (lastError === '0 条') return []
    throw new Error(`${lastError}，过一会儿再搜或换个关键词`)
  }
  return results.map(rec).filter((item) => /^BV[0-9A-Za-z]{10}$/.test(str(item.bvid)))
}

const bilibili: SourceSearch = async ({ query, count }) => {
  return (await biliSearchRaw(query))
    .slice(0, count)
    .map((item) => biliCandidateOf(item, query))
}

/**
 * B 站搜索结果 / UP 主空间的视频条目 → 候选（两个接口字段名不一样：duration / length、pubdate / created、author）。
 * 带上 UP 主空间（channelUrl）：browse_web_channel 可以接着在这个 UP 主的投稿里找。
 */
export function biliCandidateOf(item: Rec, fallbackTitle = ''): WebMediaCandidate {
  const pageUrl = `https://www.bilibili.com/video/${str(item.bvid)}`
  const pic = str(item.pic).replace(/^\/\//, 'https://').replace(/^http:/, 'https:')
  const pubdate = numOr(item.pubdate) ?? numOr(item.created)
  const mid = numOr(item.mid)
  return {
    id: `bilibili:${str(item.bvid)}`,
    source: 'bilibili',
    kind: 'video',
    title: stripTags(str(item.title)) || fallbackTitle,
    url: pageUrl,
    pageUrl,
    // 原图动辄上 MB：B 站图床支持按尺寸取缩略图
    thumb: pic ? `${pic}@480w_270h_1c.jpg` : undefined,
    durationSec: clockSec(str(item.duration) || str(item.length)),
    author: str(item.author) || undefined,
    ...(mid ? { channelUrl: `https://space.bilibili.com/${mid}` } : {}),
    published: pubdate ? new Date(pubdate * 1000).toISOString() : undefined,
    license: RESTRICTED,
    rights: 'restricted'
  }
}

/** 频道浏览（main/webChannel.ts）用：候选进缓存（之后 fetch / inspect 按 id 取）、配缩略图、按关键词和出处排序 */
export function rememberCandidates(list: WebMediaCandidate[]): void {
  remember(list)
}

export async function attachThumbs(list: WebMediaCandidate[]): Promise<void> {
  await Promise.all(list.map((item) => fetchThumb(item)))
}

/** 和 searchWebMedia 同一套打分：选材质量（出处、标题里的扣分项）+ 关键词重合度 */
export function scoreCandidates(list: WebMediaCandidate[], query: string): WebMediaCandidate[] {
  const terms = queryTerms(query)
  return list
    .map((item, rank) => {
      item.quality = footageQuality(item, query)
      item.relevance = relevanceOf(item, terms)
      return { item, key: (terms.length ? item.relevance.score * 6 : 0) + (item.quality?.score ?? 0) - rank * 0.04 }
    })
    .sort((a, b) => b.key - a.key)
    .map((entry) => entry.item)
}

export { biliWbiKey, wbiQuery }

function rssItems(xml: string): Array<{ title: string; link: string; pubDate: string; source: string; description: string; image: string }> {
  const items: Array<{ title: string; link: string; pubDate: string; source: string; description: string; image: string }> = []
  for (const hit of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const body = hit[1]
    const pick = (tag: string): string => {
      const found = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, 'i').exec(body)
      return found ? stripTags(found[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')) : ''
    }
    const image = /<News:Image>([^<]+)<\/News:Image>/i.exec(body)?.[1] ?? /<media:content[^>]+url="([^"]+)"/i.exec(body)?.[1] ?? ''
    items.push({ title: pick('title'), link: pick('link'), pubDate: pick('pubDate'), source: pick('source') || pick('News:Source'), description: pick('description'), image })
  }
  return items
}

const bingNews: SourceSearch = async ({ query, count, lang }) => {
  const out = await httpGet(`https://www.bing.com/news/search?q=${encodeURIComponent(query)}&format=rss&setlang=${lang === 'en' ? 'en-US' : 'zh-CN'}`)
  if (!out.ok) throw new Error(out.error)
  return rssItems(out.text)
    .slice(0, count)
    .map((item): WebMediaCandidate => {
      // 必应的 link 是跳转地址，真正的文章地址在 url= 参数里
      let link = item.link
      try {
        const real = new URL(item.link).searchParams.get('url')
        if (real) link = real
      } catch {
        // 保持原样
      }
      return {
        id: `bing-news:${hashOf(link)}`,
        source: 'bing-news',
        kind: 'page',
        title: item.title,
        url: link,
        pageUrl: link,
        thumb: item.image ? item.image.replace(/&amp;/g, '&') : undefined,
        outlet: item.source || (() => { try { return new URL(link).hostname } catch { return '' } })(),
        published: item.pubDate ? new Date(item.pubDate).toISOString() : undefined,
        license: RESTRICTED,
        rights: 'restricted'
      }
    })
}

const googleNews: SourceSearch = async ({ query, count, lang }) => {
  const locale = lang === 'en' ? 'hl=en-US&gl=US&ceid=US:en' : 'hl=zh-CN&gl=CN&ceid=CN:zh-Hans'
  const out = await httpGet(`https://news.google.com/rss/search?q=${encodeURIComponent(query)}&${locale}`)
  if (!out.ok) throw new Error(out.error)
  return rssItems(out.text)
    .slice(0, count)
    .map((item): WebMediaCandidate => {
      // 标题形如「标题 - 媒体名」
      const title = item.source && item.title.endsWith(` - ${item.source}`) ? item.title.slice(0, -item.source.length - 3) : item.title
      return {
        id: `google-news:${hashOf(item.link)}`,
        source: 'google-news',
        kind: 'page',
        title,
        // 谷歌新闻的链接要在浏览器里跳转一次才到原文：截图窗口会自己跟过去
        url: item.link,
        pageUrl: item.link,
        outlet: item.source || undefined,
        published: item.pubDate ? new Date(item.pubDate).toISOString() : undefined,
        license: RESTRICTED,
        rights: 'restricted'
      }
    })
}

// ---------------------------------------------------------------------------
// Internet Archive：公有领域的历史新闻片、纪录片（二战、冷战、早期电影…），不用登录、不用 yt-dlp
// ---------------------------------------------------------------------------

type ArchiveFile = { name: string; format?: string; length?: string; size?: string; width?: string; height?: string; source?: string }
type ArchiveMeta = { id: string; title: string; creator?: string; license?: string; year?: string; files: ArchiveFile[] }

const archiveMetaCache = new Map<string, ArchiveMeta>()

async function archiveMeta(id: string): Promise<ArchiveMeta | null> {
  const hit = archiveMetaCache.get(id)
  if (hit) return hit
  const res = await getJson(`https://archive.org/metadata/${encodeURIComponent(id)}`, { 'User-Agent': UA_API })
  if (!res.ok) return null
  const json = rec(res.json)
  const meta = rec(json.metadata)
  const pick = (value: unknown): string => (Array.isArray(value) ? str(value[0]) : str(value))
  const out: ArchiveMeta = {
    id,
    title: stripTags(pick(meta.title)) || id,
    creator: stripTags(pick(meta.creator)) || undefined,
    license: pick(meta.licenseurl) || undefined,
    year: pick(meta.year) || pick(meta.date).slice(0, 4) || undefined,
    files: arr(json.files).map((item) => rec(item) as unknown as ArchiveFile)
  }
  archiveMetaCache.set(id, out)
  if (archiveMetaCache.size > 200) archiveMetaCache.delete(archiveMetaCache.keys().next().value as string)
  return out
}

/** 档案里的时长有「3556.03」和「59:16」两种写法 */
function archiveLength(file: ArchiveFile): number {
  const text = str(file.length)
  return text.includes(':') ? (clockSec(text) ?? 0) : Number(text) || 0
}

/** 一个条目里最适合拿来剪的视频文件：优先 H.264 的 mp4（能直接流复制），其次原始上传 */
function archiveVideoFile(meta: ArchiveMeta): ArchiveFile | null {
  const videos = meta.files.filter((file) => /\.(mp4|m4v|mov|mkv|webm|ogv|avi|mpe?g)$/i.test(file.name) && archiveLength(file) > 0)
  if (!videos.length) return null
  const score = (file: ArchiveFile): number =>
    (/h\.264/i.test(file.format ?? '') ? 40 : 0) + (/\.mp4$/i.test(file.name) ? 20 : 0) + (/512kb/i.test(file.name) ? -15 : 0) + Math.min(20, Number(file.height ?? 0) / 54)
  return [...videos].sort((a, b) => score(b) - score(a))[0] ?? null
}

function archiveRights(license: string | undefined): { license: string; rights: WebMediaRights } {
  const url = (license ?? '').toLowerCase()
  if (/publicdomain|\/zero\//.test(url)) return { license: '公有领域', rights: 'free' }
  if (/creativecommons/.test(url)) {
    const code = /licenses\/([a-z-]+)/.exec(url)?.[1]?.toUpperCase() ?? 'CC'
    return { license: `CC ${code}`, rights: /nc|nd/i.test(code) ? 'restricted' : 'attribution' }
  }
  return { license: '上传者未声明授权（以出处页为准，按有版权处理）', rights: 'restricted' }
}

const archive: SourceSearch = async ({ query, count, kind }) => {
  // 只搜影像：图片这一块维基共享资源更全
  if (kind !== 'video') return []
  const find = async (words: string): Promise<string[]> => {
    const res = await getJson(
      // 不按下载量排：那样「The World at War」这类热门长片永远排在前面，按相关度才对题
      `https://archive.org/advancedsearch.php?q=${encodeURIComponent(`(${words}) AND mediatype:(movies)`)}&fl[]=identifier&fl[]=title&rows=${Math.min(16, count + 4)}&output=json`,
      { 'User-Agent': UA_API }
    )
    if (!res.ok) throw new Error(res.error)
    return arr(rec(rec(res.json).response).docs)
      .map((doc) => str(rec(doc).identifier))
      .filter(Boolean)
  }
  // 档案馆要求每个词都命中：长关键词没结果就从后往前去词再搜（最多三次，至少留两个词）
  const words = query.trim().split(/\s+/)
  let found = await find(query)
  for (let drop = 1; !found.length && drop <= 3 && words.length - drop >= 2; drop += 1) found = await find(words.slice(0, words.length - drop).join(' '))
  const ids = found.slice(0, Math.min(10, count + 2))
  const metas = await Promise.all(ids.map((id) => within(archiveMeta(id), 10_000, '档案条目').catch(() => null)))
  const out: WebMediaCandidate[] = []
  for (const meta of metas) {
    if (!meta) continue
    const file = archiveVideoFile(meta)
    if (!file) continue
    const { license, rights } = archiveRights(meta.license)
    /**
     * 库存片商的上传（PeriscopeFilm、CriticalPast、Huntley…）画面底部压着片号、时间码和网址水印，
     * 竖屏放大后正好压在字幕那一行。结构化标出来：落轨时自动放大上移、裁掉底部（watermark: 'bottom'）；
     * 标题里也写一句，让模型知道这条画面会更紧、能挑别的就挑别的。PeriscopeFilm 的条目号是「5 位片号 + 片名」。
     */
    const watermarked = /periscope|criticalpast|critical past|huntley|pathe|getty|reuters|ap archive/i.test(`${meta.creator ?? ''} ${meta.title}`) || /^\d{5}[A-Z]/.test(meta.id)
    out.push({
      id: `archive:${meta.id}`,
      source: 'archive',
      kind: 'video',
      title: `${meta.title}${meta.year ? `（${meta.year}）` : ''}${watermarked ? '〔底部有片商水印：落轨会自动裁掉底部，画面更紧〕' : ''}`,
      ...(watermarked ? { watermark: 'bottom' as const } : {}),
      url: `https://archive.org/download/${encodeURIComponent(meta.id)}/${file.name.split('/').map(encodeURIComponent).join('/')}`,
      pageUrl: `https://archive.org/details/${encodeURIComponent(meta.id)}`,
      thumb: `https://archive.org/services/img/${encodeURIComponent(meta.id)}`,
      width: numOr(Number(file.width)) || undefined,
      height: numOr(Number(file.height)) || undefined,
      durationSec: archiveLength(file) || undefined,
      author: meta.creator,
      license,
      rights
    })
    if (out.length >= count) break
  }
  return out
}

const SOURCES: Record<WebMediaSource, SourceSearch> = {
  'bing-images': bingImages,
  openverse,
  wikimedia,
  pexels,
  pixabay,
  youtube,
  bilibili,
  archive,
  'bing-news': bingNews,
  'google-news': googleNews
}

/** 每种素材默认搜哪些源（没 key / 没 yt-dlp 的源会被跳过，并在报告里说明） */
async function defaultSources(kind: WebMediaSearchRequest['kind']): Promise<WebMediaSource[]> {
  const settings = await getWebMediaSettings()
  const keyed = (source: WebMediaSource): boolean =>
    source === 'pexels' ? Boolean(settings.pexelsKey) : source === 'pixabay' ? Boolean(settings.pixabayKey) : true
  if (kind === 'news') return ['bing-news', 'google-news']
  if (kind !== 'video') return (['bing-images', 'pexels', 'pixabay', 'openverse', 'wikimedia'] as WebMediaSource[]).filter(keyed)
  /**
   * 视频：YouTube 为主（用户登录着的 Chrome 搜 + 录屏；没 Chrome 时 yt-dlp，被判成机器人又没配 cookies 就不算能用）。
   * 只有当前网络连不上 YouTube（或没有任何办法从它拿画面）时才默认搜 B 站 —— 模型显式点名 sources 照样搜。
   * 档案馆、维基是公有领域的历史影像（直链 + ffmpeg 只下一段），一直搜。
   */
  const ytdlp = Boolean(await findYtDlp())
  const net = await youtubeReachable()
  const viaYtDlp = ytdlp && !(youtubeBlocked && !cookieArgs(settings.ytDlpCookies).length)
  const youtubeUsable = net.ok && (Boolean(await findChrome()) || viaYtDlp)
  const list: WebMediaSource[] = [
    ...(youtubeUsable ? (['youtube'] as WebMediaSource[]) : ytdlp ? (['bilibili'] as WebMediaSource[]) : []),
    'archive',
    'wikimedia',
    'pexels',
    'pixabay'
  ]
  return list.filter(keyed)
}

async function fetchThumb(item: WebMediaCandidate): Promise<void> {
  if (!item.thumb) return
  const out = await httpGet(item.thumb, { binary: true, timeoutMs: 8000, maxBytes: 2 * 1024 * 1024, headers: { Referer: item.pageUrl } })
  if (!out.ok || !out.bytes?.length) return
  const mime = /png/.test(out.contentType) ? 'image/png' : /webp/.test(out.contentType) ? 'image/webp' : /gif/.test(out.contentType) ? 'image/gif' : 'image/jpeg'
  item.thumbData = out.bytes.toString('base64')
  item.thumbMime = mime
}

/**
 * 历史 / 纪实素材的可信出处：档案馆、通讯社、新闻片公司的官方上传。
 * 这些是一手影像（原始新闻片、档案照片），画面和年代对得上，片头片尾也规整。
 */
const TRUSTED_ARCHIVES: Array<[RegExp, string]> = [
  [/british\s*path[eé]/i, 'British Pathé'],
  [/reuters/i, 'Reuters'],
  [/\bap\s*archive\b|associated\s*press/i, 'AP Archive'],
  [/british\s*movietone|movietone/i, 'British Movietone'],
  [/imperial\s*war\s*museum|\biwm\b/i, 'IWM'],
  [/national\s*archives|\bnara\b|archives\.gov/i, 'National Archives'],
  [/bundesarchiv/i, 'Bundesarchiv'],
  [/library\s*of\s*congress|\bloc\.gov\b/i, 'Library of Congress'],
  [/holocaust\s*memorial\s*museum|\bushmm\b|yad\s*vashem/i, '大屠杀纪念馆档案'],
  [/\bina\b.*(archive|société)|ina\s*(histoire|société|arts)|institut\s*national\s*de\s*l.audiovisuel/i, 'INA'],
  [/huntley\s*film/i, 'Huntley Film Archives'],
  [/prelinger/i, 'Prelinger Archives'],
  [/periscope\s*film/i, 'PeriscopeFilm'],
  [/presidential\s*library|\b(fdr|jfk|truman|eisenhower|hoover|reagan|nixon|lbj)\s*library\b/i, '总统图书馆（官方档案）'],
  // 档案素材库：上传的都是原始资料片，右上角有台标（下载时自动抹掉）
  [/kinolibrary/i, 'Kinolibrary（档案素材库）'],
  [/nederlands\s*instituut|beeld\s*en\s*geluid/i, 'Beeld en Geluid'],
  [/deutsche\s*wochenschau/i, 'Deutsche Wochenschau（原始新闻片）']
]

/**
 * 关键词拆成「要在标题里找到的词」。
 *
 * 拉丁词按空白 / 标点切，长度 ≥2 才算（a、of、the 这类噪音词另外去掉）；
 * 中文按连续汉字切成 2 字片段（「二战 转折点」→ 二战、转折、折点）—— 中文没有空格，
 * 整段去匹配标题几乎永远匹配不上，2 字片段既能容忍语序又不至于单字乱中。
 */
const STOP_WORDS = new Set([
  'a', 'an', 'the', 'of', 'in', 'on', 'at', 'to', 'for', 'and', 'or', 'with', 'from', 'by', 'is', 'are', 'was', 'were', 'be',
  'video', 'videos', 'footage', 'hd', '4k', 'full', 'new', 'best',
  '的', '了', '是', '在', '和', '与', '视频', '素材', '画面', '镜头', '高清'
])

export function queryTerms(query: string): string[] {
  const out: string[] = []
  const text = query.toLowerCase()
  for (const word of text.split(/[^\p{L}\p{N}]+/u)) {
    if (!word) continue
    if (/[\u3400-\u9fff\u3040-\u30ff]/.test(word)) {
      // 中日文：整段（短的）+ 2 字片段
      const run = word.replace(/[^\u3400-\u9fff\u3040-\u30ff]/g, '')
      if (run.length <= 3) {
        if (run.length >= 2 && !STOP_WORDS.has(run)) out.push(run)
        continue
      }
      for (let i = 0; i + 2 <= run.length; i += 1) {
        const gram = run.slice(i, i + 2)
        if (!STOP_WORDS.has(gram)) out.push(gram)
      }
      continue
    }
    if (word.length >= 2 && !STOP_WORDS.has(word)) out.push(word)
  }
  return [...new Set(out)].slice(0, 12)
}

/**
 * 候选和关键词的重合度（标题 + 频道 / 媒体名里命中了几个词）。
 * heavy 里的词（人名、事件名这类专名）算双份：「FDR polio wheelchair」搜回来的轮椅广告只中了 wheelchair，
 * 不能和「Franklin D. Roosevelt Swimming at Warm Springs」一样算三分之一。
 */
export function relevanceOf(item: WebMediaCandidate, terms: string[], heavy?: ReadonlySet<string>): { score: number; hit: string[]; miss: string[] } {
  if (!terms.length) return { score: 1, hit: [], miss: [] }
  const text = `${item.title} ${item.author ?? ''} ${item.outlet ?? ''}`.toLowerCase()
  const hit = terms.filter((term) => text.includes(term))
  // 年份 / 年代词算半份：标题里有「1930s」说明不了讲的是哪件事（年份对不上另有 yearConflict 管）
  const weight = (term: string): number => (heavy?.has(term) ? 2 : /^\d+s?$/.test(term) ? 0.5 : 1)
  const total = terms.reduce((sum, term) => sum + weight(term), 0)
  const got = hit.reduce((sum, term) => sum + weight(term), 0)
  return { score: Math.round((got / total) * 100) / 100, hit, miss: terms.filter((term) => !text.includes(term)) }
}

/** 文字里的年份 / 年代 / 年份区间：1933 → [1933,1933]，1930s → [1930,1939]，1930-1939 / 1930–39 → [1930,1939] */
export function yearRanges(text: string): Array<[number, number]> {
  const out: Array<[number, number]> = []
  for (const hit of String(text ?? '').matchAll(/(?<!\d)(1[89]\d\d|20[0-3]\d)(?!\d)(?:\s*[-–—~至到]\s*(\d{4}|\d{2})(?!\d))?('?s\b)?/g)) {
    const from = Number(hit[1])
    if (hit[3]) {
      out.push([from - (from % 10), from - (from % 10) + 9])
      continue
    }
    const tail = hit[2]
    const to = tail ? (tail.length === 2 ? Math.floor(from / 100) * 100 + Number(tail) : Number(tail)) : from
    out.push(to >= from && to - from <= 30 ? [from, to] : [from, from])
  }
  return out
}

/**
 * 标题写着别的年份：要 1933 年的就职，标题是「1941 THIRD INAUGURATION OF F.D.R.」—— 同一个人、同一类场面、不是这一次。
 * 罗斯福第一次运行里 1944 年的竞选演讲配了 1933 年的就职名句就是这么来的。差一年以内不算（新闻片常标上映年份）。
 */
export function yearConflict(title: string, wanted: Array<[number, number]>): number | undefined {
  if (!wanted.length) return undefined
  const own = yearRanges(title)
  if (!own.length) return undefined
  const near = own.some(([a, b]) => wanted.some(([c, d]) => a <= d + 1 && c <= b + 1))
  return near ? undefined : own[0]?.[0]
}

/** 检索词里的专名（大写开头的词、全大写缩写）+ 强关键词：相关度里算双份。年份不算（满屏都是） */
export function entityTerms(queries: string[], strong: string[] = []): Set<string> {
  const out = new Set<string>()
  const add = (term: string): void => {
    if (term.length >= 2 && !/^\d+$/.test(term) && !STOP_WORDS.has(term)) out.add(term)
  }
  for (const query of queries) {
    for (const word of query.split(/[^\p{L}\p{N}]+/u)) {
      if (/^\p{Lu}/u.test(word) && /\p{L}/u.test(word)) add(word.toLowerCase())
    }
  }
  for (const word of strong) for (const term of queryTerms(word)) add(term)
  return out
}

/**
 * 标题 / 作者里的扣分项：[规则, 分, 给模型看的理由, 只在哪类题材里扣]。
 *
 * 第四项是 'archival' 的只对历史 / 档案题材算：讲 1933 年的事，动画、60fps 补帧、上色版都不是史料；
 * 拍咖啡、讲黑洞、测手机就不一样 —— 现代空镜本来就是 4K 60fps，科普本来就靠动画，十秒的空镜也正常。
 * 'modern' 的反过来，只对现代题材算（「Coffee Jazz」是歌单，「1920s jazz」是爵士时代的真影像）。
 */
const FOOTAGE_FLAGS: Array<[RegExp, number, string, ('archival' | 'modern')?]> = [
  [/\breact(s|ion|ing)?\b|反应|看.{0,4}反应/i, -4, 'reaction 视频（画面里是主播，不是资料）'],
  [/hearts\s*of\s*iron|\bhoi\s*4\b|call\s*of\s*duty|battlefield\s*\d|\bgameplay\b|\bminecraft\b|游戏实况|游戏画面/i, -4, '游戏画面'],
  // 动画不分题材都扣（要实拍）；科普联想的检索词里带 animation / 3d，那时不扣（见 footageQuality 的 query）
  [/\banimat(ed|ion)\b|\bcartoon\b|\b3d\b|\bcgi\b|\brender(ed)?\b|动画|动漫/i, -3, '动画 / 三维渲染（不是实拍；历史题材不是史料）'],
  // home movie（私人家庭录像，例如爱娃·布劳恩拍的）是真实影像，不算影视剧
  [/(?<!home\s)\bmovies?\b(?!\s*footage)|\bfilm\s*(scene|clip)s?\b|\bmovie\s*scene\b|\btrailer\b|downfall|der\s*untergang|电影|电视剧|影视剧/i, -3, '影视剧 / 预告片（演员扮演，不是真实影像）'],
  [/\bmeme\b|\bphonk\b|\bsigma\b|\bedit\b|#shorts|\btiktok\b|鬼畜|混剪/i, -4, '网络二创 / 混剪'],
  [/\bai\b|\bai[-\s]*(generated|enhanced|restored|upscal)|neural|deepfake|\bgan\b|AI修复|AI 修复|AI生成|AI 生成/i, -2.5, 'AI 生成 / AI 修复（细节可能是编出来的）'],
  [/upscal|\b4k\b.*(60\s*fps|remaster)|\b60\s*fps\b|remaster(ed)?|enhanced|\brestored\b|修复版|高清修复|补帧/i, -1.5, '重制 / 补帧版（和原始档案混用质感会跳）', 'archival'],
  [/coloui?ri[sz](ed|ation)|in\s*colou?r|full\s*colou?r|上色|彩色修复|彩色版/i, -1.5, '上色版（和黑白档案混用会跳，整片要么都用要么不用）', 'archival'],
  [/shutterstock|pond5|storyblocks|getty\s*images|alamy|istock|dreamstime|adobe\s*stock|videoblocks/i, -3, '图库预览（带水印）'],
  /**
   * 别的收费图库 / 国内素材站：搜图（必应图片）时它们的预览图排得很靠前，画面上横竖压着站名水印、下下来也带着 ——
   * 用户明确说过：真实素材被水印大面积挡住、根本没法用，才轮到 AI 生成。按出处标出来，模型挑图时就绕开它们。
   */
  [
    /123rf|depositphotos|canstockphoto|bigstockphoto|vecteezy|pngtree|pikbest|lovepik|58pic|千图网|699pic|摄图网|ooopic|我图网|nipic|昵图网|huitu\.com|汇图网|ibaotu|包图网|51yuansu|觅元素|90sheji|quanjing\.com|全景网|vcg\.com|视觉中国|veer\.com|hellorf|站酷海洛|stock\.tuchong|图虫创意/i,
    -3,
    '图库 / 素材站预览（画面上压着站名大水印，下下来也带着）'
  ],
  // CriticalPast 是档案片商：内容是一手的，但上传的每一帧正中都压着半透明的大 logo，裁不掉
  [/critical\s*past/i, -2, '画面正中压着 CriticalPast 大水印（裁不掉，尽量换别的出处）'],
  [/buyout\s*footage/i, -2, '画面正中压着 Buyout Footage 水印（裁不掉，尽量换别的出处）'],
  // 卖素材的预览片：网址横在画面下三分之一、右上角走时间码，自动处理得放大 20%–30% 或抹一长条
  [/public\s*domain\s*footage/i, -1.5, '画面上压着网址水印和时间码（下载时会自动裁 / 抹，但画面会变紧；有别的出处先用别的）'],
  [/wallpaper|poster|fan\s*art|illustration|clip\s*art|壁纸|海报|插画|手绘/i, -3, '海报 / 插画 / 壁纸（不是照片）'],
  [/\bspeech\b.*(full|complete)|full\s*speech|\blivestream\b|\blive\b|直播/i, -0.5, '整场演讲 / 直播（要在很长的片子里找段落）'],
  // 2026-10-13 实测：一条一小时的「Relaxing Ambient Soundscape … FDR Fireside Chats」标题全中，成了炉边谈话的首选
  [
    /\b(ambient|soundscape|sleep|relaxing|white\s*noise|lo-?fi|audiobook|podcast|audio\s*only|full\s*audio|playlist|rain\s*sounds)\b|助眠|白噪音|有声书|播客|纯音频/i,
    -3,
    '音频为主（助眠 / 白噪音 / 有声书 / 播客 / 录音，画面多半是一张静图）'
  ],
  // ASMR 在历史题材里多半是「读历史助眠」；现代题材里的开箱 / 做饭 / 化妆 ASMR 不说话、镜头干净，反而是好空镜（见 FOOTAGE_PLUS）
  [/\basmr\b/i, -3, '音频为主（ASMR 读物，画面多半是一张静图）', 'archival'],
  // 现代题材里的「Coffee Jazz」「Study Music」是一张图配一小时音乐（2026-10-13 实测排进了手冲咖啡的前三）；
  // 历史题材的 jazz 多半是爵士时代的真影像，不扣
  [/\b(jazz|bgm|background\s*music)\b|\b(study|cafe|coffee\s*shop|piano|chill)\s*music\b|背景音乐|歌单/i, -3, '音乐歌单（一张图配一长段音乐，当不了 B-roll）', 'modern'],
  // 讲解 / 解说类（2026-10-13 实测：「Why America Closed All Banks in 1933?」整段是卡通配图 + 大字幕，字幕里倒是句句说到 bank holiday）。
  // 「How to …」是教程，不扣：讲怎么涂口红、怎么做红烧肉的教程，画面就是在涂、在做
  [
    /^\s*(why\b|how\b(?!\s+to\b))|\bexplained\b|\bthe\s+truth\s+about\b|\bwhat\s+(really\s+)?happened\b|\bcrash\s*course\b|\bin\s+\d+\s+minutes\b|\bthe\s+(shocking|untold|real|true|hidden|dark)\s+(story|truth|history|reason)\b|(^|[:|]\s*)the\s+(day|week|night|year|month|moment|hour)\s+\w+|讲解|解读|科普/i,
    -1,
    '讲解 / 解说视频（画面多是配图、地图、动画和口播，原始影像少）'
  ],
  [/compilation|top\s*\d+|\bmix\b|合集/i, -0.5, '合集（画面质量参差，挑段落时注意）']
]

/** 标题里的加分项：[规则, 分, 给模型看的理由, 只在现代题材里加]（只取第一条命中的） */
const FOOTAGE_PLUS: Array<[RegExp, number, string, 'modern'?]> = [
  [/newsreel|wochenschau|新闻片/i, 1.5, '原始新闻片'],
  [/archive\s*footage|archival|original\s*footage|rare\s*footage|historical\s*footage|stock\s*footage|档案|历史影像|珍贵影像/i, 1, '档案影像'],
  [/documentary|纪录片/i, 0.5, '纪录片'],
  // 现代空镜：标题自称免版权 / b-roll 的多是干净的实拍空镜（授权以原页面为准）
  [/\bb-?roll\b|no\s*copyright|copyright\s*free|royalty[-\s]*free|free\s*(stock\s*)?footage|空镜|免版权/i, 0.8, '空镜素材（标题自称免版权的，用前看原页面授权）'],
  // 2026-10-13 实测「iPhone 17 aesthetic unboxing」是干净的手部特写，排在两条大博主口播开箱后面
  [/\baesthetic\b|\bcinematic\b|\basmr\b|no\s*talking|silent\s*vlog|无口播|沉浸式/i, 0.6, '纯画面（aesthetic / cinematic / ASMR 类多半不说话、镜头干净）', 'modern']
]

/** 这组检索词讲的是不是历史 / 档案题材（1990 年以前的年份、年代词、newsreel / archival） */
export function archivalQuery(query: string): boolean {
  return isArchivalEra(eraOf(query)) || /newsreel|archival|historical|\bww\s?(1|2|i|ii)\b|world war|旧影像|老影像|新闻片/i.test(query)
}

/**
 * 选材质量粗判。只看出处和标题（不看画面），所以只做排序和提示，不直接丢掉候选 ——
 * 搜索词本身就是「Hitler movie scene」时影视剧就是要的东西，扣分项不会把它们删掉，只是排到后面并说明理由。
 * query 里有的词不扣（传全部检索词，联想补的也算：科普联想了「black hole animation」，动画就是要的）；
 * archival=false（现代题材）时只在历史题材里扣的那几项不算。
 */
function footageQuality(item: WebMediaCandidate, query: string, archival = archivalQuery(query)): { score: number; notes: string[] } {
  const notes: string[] = []
  let score = 0
  const who = `${item.author ?? ''} ${item.outlet ?? ''}`
  const text = `${item.title} ${who} ${item.pageUrl}`
  const trusted = TRUSTED_ARCHIVES.find(([pattern]) => pattern.test(who) || pattern.test(item.pageUrl))
  if (trusted) {
    score += 3
    notes.push(`可信档案出处：${trusted[1]}`)
  } else if (item.source === 'archive' || item.source === 'wikimedia') {
    // 公有领域档案库：原始资料居多，但也混着宣传片、否认史实的上传
    score += 1
  }
  for (const [pattern, points, reason, only] of FOOTAGE_FLAGS) {
    if ((only === 'archival' && !archival) || (only === 'modern' && archival)) continue
    // 搜索词里自己就带这个词（例如「电影」「上色」），说明就是要它，不扣分
    if (pattern.test(text) && !pattern.test(query)) {
      score += points
      notes.push(reason)
    }
  }
  for (const [pattern, points, reason, only] of FOOTAGE_PLUS) {
    if (only === 'modern' && archival) continue
    if (pattern.test(text)) {
      score += points
      if (!trusted) notes.push(reason)
      break
    }
  }
  if (item.kind === 'video' && item.durationSec !== undefined) {
    // 档案片很短多半是别人剪过的短视频；现代空镜十几秒一条是常态
    if (item.durationSec < 15 && archival) {
      score -= 0.5
      notes.push('很短（多半是短视频剪辑）')
    } else if (item.durationSec > 3 * 3600) {
      score -= 0.5
    }
  }
  if (item.watermark === 'bottom') notes.push('底部有片商水印（落轨会自动裁掉）')
  return { score: Math.round(score * 10) / 10, notes }
}

export async function searchWebMedia(req: WebMediaSearchRequest): Promise<WebMediaSearchResult> {
  const query = String(req.query ?? '').trim()
  if (!query) return { ok: false, message: '缺少 query', candidates: [], sources: [] }
  /**
   * **默认找视频**（以前默认 image）。有动态影像的题材配一段 3–8 秒的真实影像，比三张静态图强得多；
   * 整片都是静态图会像幻灯片。图片只在模型显式要 kind=image 时搜（没有影像的题材、或者用户点名要图）。
   */
  const kind = req.kind === 'image' || req.kind === 'news' ? req.kind : 'video'
  const count = Math.max(1, Math.min(30, Math.round(req.count ?? 12)))
  const sources = req.sources?.length ? req.sources.filter((item) => item in SOURCES) : await defaultSources(kind)
  const params = { query, kind, count, orientation: req.orientation ?? 'any', lang: req.lang ?? 'zh' } as const
  const started = Date.now()
  /**
   * 多检索词：同一个画面需求的几条检索词（人物 / 事件 / 地点 / 年代各一条）+ 联想词库补的几条，并行搜、按视频合并。
   * 一条检索词塞四个主题，YouTube 只按其中一两个词给结果 —— 罗斯福那次「大萧条 + 失业 + 挤兑 + 股市崩盘」一条词只回来 6 条。
   * 新闻不扩（RSS 按原词就够了）。
   */
  const expansion = kind !== 'news' && req.expand ? expandFootageQuery([query, ...(req.queries ?? [])].join(' ')) : null
  const tidy = (list: Array<string | undefined>): string[] => [
    ...new Map(
      list
        .map((item) => String(item ?? '').replace(/\s+/g, ' ').trim())
        .filter(Boolean)
        .map((item) => [item.toLowerCase(), item] as const)
    ).values()
  ]
  const cap = kind === 'video' ? 6 : 4
  /**
   * 本题的检索词（模型写的 query + queries）和联想补的检索词（词库联想 / find_footage 传来的 associated）分开记：
   * 两种一样去搜，但相关度只按本题的算、字幕里只找本题的词 —— 2026-10-13 实测，联想词「wheelchair」「1930s factory workers」
   * 搜回来的轮椅广告、工厂工人片标题和联想词全对得上，按「搜到它的那个词」算相关度就排到了罗斯福本人的影像前面。
   */
  const coreList = tidy([query, ...(kind === 'news' ? [] : (req.queries ?? []))]).slice(0, cap)
  const coreKeys = new Set(coreList.map((item) => item.toLowerCase()))
  const assocList =
    kind === 'news'
      ? []
      : tidy([...(req.associated ?? []), ...(expansion?.queries ?? [])])
        .filter((item) => !coreKeys.has(item.toLowerCase()))
        .slice(0, Math.max(0, cap - coreList.length))
  const queryList = [...coreList, ...assocList]
  const assocSet = new Set(assocList)
  /** 联想词的中文说法：B 站按中文搜（「latte art」在 B 站搜不到几条，「拉花」一大堆） */
  const zhFor = new Map<string, string>()
    ; (req.associated ?? []).forEach((item, index) => {
      const zh = req.associatedZh?.[index]
      if (zh) zhFor.set(item.toLowerCase(), zh)
    })
  expansion?.queries.forEach((item, index) => {
    const zh = expansion.zhQueries[index]
    if (zh && !zhFor.has(item.toLowerCase())) zhFor.set(item.toLowerCase(), zh)
  })
  const searchTextFor = (source: WebMediaSource, query: string): string =>
    source === 'bilibili' && assocSet.has(query) ? zhFor.get(query.toLowerCase()) ?? query : query
  const reports: WebMediaSourceReport[] = []
  /**
   * 附加检索词不走慢源 / 会限流的源：档案馆每条要再读一次元数据；维基同时来五六个请求就回 429（2026-10-13 实测）。
   * 这两个源只搜前两条（本题的检索词在前）。
   */
  const jobs: Array<{ source: WebMediaSource; query: string; primary: boolean }> = []
  queryList.forEach((item, index) => {
    for (const source of sources) {
      if (index <= 1 || (source !== 'archive' && source !== 'wikimedia')) jobs.push({ source, query: item, primary: index === 0 })
    }
  })
  const results = await Promise.all(
    jobs.map(async (job) => {
      const t0 = Date.now()
      try {
        const text = searchTextFor(job.source, job.query)
        const list = await SOURCES[job.source](
          job.primary ? { ...params, query: text } : { ...params, query: text, count: Math.max(6, Math.ceil(count * 0.6)), lite: true }
        )
        return { job, list, ms: Date.now() - t0 }
      } catch (error) {
        return { job, list: [] as WebMediaCandidate[], ms: Date.now() - t0, message: error instanceof Error ? error.message : String(error) }
      }
    })
  )
  // 每个源一份报告：主检索词的成败为准，附加词搜到的条数加进去
  for (const source of sources) {
    const mine = results.filter((item) => item.job.source === source)
    const primary = mine.find((item) => item.job.primary)
    const total = mine.reduce((sum, item) => sum + item.list.length, 0)
    const okAny = mine.some((item) => !('message' in item) || item.list.length)
    reports.push({
      source,
      ok: okAny,
      count: total,
      ms: Math.max(0, ...mine.map((item) => item.ms)),
      ...(okAny ? {} : { message: (primary && 'message' in primary ? primary.message : mine.find((item) => 'message' in item && item.message)?.message) ?? '失败' })
    })
  }
  /**
   * 每个源内部先排序：**关键词重合度**为主（权重最大 —— 搜索接口塞进来的「相关视频」「大家也在看」
   * 跟关键词毫无关系，以前按返回顺序取前几条就会拿到它们），再看选材质量，同分保持源自己的顺序。
   *
   * 多检索词时：同一条视频被几个检索词搜到就合并成一条（记下 matchedQueries）。相关度取它和**本题每条检索词**的最好重合度
   * （专名算双份、年份半份），光靠联想词搜到的按联想词的重合度打四折；标题年份和要的对不上再打七折。
   * 几条本题检索词都搜到它的再加分 —— 几个角度都指向它，多半对题。
   */
  const heavy = entityTerms(coreList, req.strongKeywords ?? [])
  const coreTerms = coreList.map((item) => queryTerms(item))
  const wantedYears = kind === 'news' ? [] : yearRanges(coreList.join(' '))
  // 历史 / 档案题材才按史料的标准扣分（补帧、上色、很短）；拍咖啡、讲黑洞、测手机不按这套
  const archival = archivalQuery(coreList.join(' ')) || wantedYears.some(([from]) => from < 1990) || isArchivalEra(expansion?.era)
  const wantedLabel = [...new Set(coreList.join(' ').match(/(?<!\d)(1[89]\d\d|20[0-3]\d)(?!\d)'?s?/g) ?? [])].join(' / ')
  const lists: WebMediaCandidate[][] = sources.map((source) => {
    const byUrl = new Map<string, { item: WebMediaCandidate; rank: number; queries: string[] }>()
    for (const result of results) {
      if (result.job.source !== source) continue
      result.list.forEach((item, rank) => {
        const hit = byUrl.get(item.url)
        if (hit) {
          if (!hit.queries.includes(result.job.query)) hit.queries.push(result.job.query)
          hit.rank = Math.min(hit.rank, rank)
          // 主检索词搜到的那份信息更全（匹配片段是按主检索词标的）
          if (result.job.primary) hit.item = { ...item, ...(hit.item.moments && !item.moments ? { moments: hit.item.moments } : {}) }
          return
        }
        byUrl.set(item.url, { item, rank, queries: [result.job.query] })
      })
    }
    const entries = [...byUrl.values()]
    if (kind === 'news') return entries.sort((a, b) => a.rank - b.rank).map((entry) => entry.item)
    return entries
      .map((entry) => {
        const item = entry.item
        // 相关度按本题的检索词算（不管是哪条搜到的）；光靠联想词搜到、标题又和本题对不上的，按联想词的重合度打四折
        const core = coreTerms.map((terms) => relevanceOf(item, terms, heavy))
        const bestCore = core.reduce((top, score) => (score.score > top.score ? score : top), core[0] ?? { score: 1, hit: [], miss: [] })
        const assocHits = entry.queries.filter((q) => assocSet.has(q))
        const assocScore = assocHits.length ? Math.max(...assocHits.map((q) => relevanceOf(item, queryTerms(searchTextFor(item.source, q))).score)) * 0.4 : 0
        let best = assocScore > bestCore.score ? { ...bestCore, score: Math.round(assocScore * 100) / 100 } : bestCore
        // 「搜索词里自己带这个词就不扣」按全部检索词算（科普联想的 black hole animation 搜回来的动画不扣）
        item.quality = footageQuality(item, queryList.join(' '), archival)
        const clash = yearConflict(item.title, wantedYears)
        if (clash !== undefined) {
          best = { ...best, score: Math.round(best.score * 0.7 * 100) / 100 }
          item.quality = {
            score: Math.round(((item.quality?.score ?? 0) - 1) * 10) / 10,
            notes: [`标题写的是 ${clash} 年，要的是 ${wantedLabel}（同类场面、多半不是这一次）`, ...(item.quality?.notes ?? [])]
          }
        }
        item.relevance = best
        if (queryList.length > 1) item.matchedQueries = entry.queries
        // 几条本题检索词都搜到它 = 几个角度都指向它；联想词搜到只加一点
        const coreHits = entry.queries.length - assocHits.length
        const consensus = Math.min(1.2, Math.max(0, coreHits - 1) * 0.4) + Math.min(0.3, assocHits.length * 0.1)
        return { item, key: best.score * 8 + (item.quality?.score ?? 0) + consensus - entry.rank * 0.08 }
      })
      .sort((a, b) => b.key - a.key)
      .map((entry) => entry.item)
  })
  const terms = queryTerms(query)
  // 轮流从每个源取一条，别让一个源把前几名全占了
  const merged: WebMediaCandidate[] = []
  const seen = new Set<string>()
  for (let round = 0; merged.length < count && lists.some((list) => list.length > round); round += 1) {
    for (const list of lists) {
      const item = list[round]
      if (!item || seen.has(item.url)) continue
      seen.add(item.url)
      merged.push(item)
      if (merged.length >= count) break
    }
  }
  /**
   * 一个关键词都没命中的候选：只要还剩下够多对题的，就直接扔掉不给模型看。
   *
   * 这些基本都是搜索接口自己塞进来的「相关视频」「同频道其它视频」。留在联系表上的代价很具体：
   * 模型看图挑的时候可能就挑了它（画面看着还行，但讲的根本不是这件事），用户看到的就是「配了段不相关的素材」。
   * 保留至少 4 条 —— 全被过滤光了不如让模型自己看着挑。
   */
  let dropped = 0
  if (terms.length >= 2 && kind !== 'news') {
    const related = merged.filter((item) => (item.relevance?.score ?? 1) > 0)
    if (related.length >= Math.min(4, merged.length)) {
      dropped = merged.length - related.length
      merged.length = 0
      merged.push(...related)
    }
  }
  remember(merged)
  /**
   * 探查：排在前面的几条 YouTube 候选读字幕 / 章节 / 回看热度，算出建议区间、切好那几秒的预览帧
   * （见 youtubeProbe.ts）。和拉缩略图同时做；最多 20 秒，到点没读完的那几条就没有建议区间。
   */
  const probeCount = kind === 'video' ? Math.max(0, Math.min(8, Math.round(req.probe ?? 0))) : 0
  /**
   * 探查谁：最对题的几条优先（同分按排序）。按综合排序取前几条时，可信档案馆的「同年代、别的事」常挤掉
   * 标题完全对得上的那条（2026-10-13 实测：「Six Fireside Chats」相关度 100%，没读到字幕和章节）。
   */
  const probeTargets = merged
    .map((item, order) => ({ item, order }))
    .filter((entry) => entry.item.source === 'youtube')
    .sort((a, b) => (b.item.relevance?.score ?? 0) - (a.item.relevance?.score ?? 0) || a.order - b.order)
    .slice(0, probeCount)
    .map((entry) => entry.item)
  const [, probed] = await Promise.all([
    req.withThumbs ? Promise.all(merged.map((item) => fetchThumb(item))) : Promise.resolve([]),
    probeCount
      ? probeYouTubeCandidates(probeTargets, {
        // 字幕 / 章节里只找本题的词：联想词（crowd、building、white house…）在哪条解说里都找得到，会把区间带偏
        words: probeKeywords(coreList, req.keywords ?? [], req.strongKeywords ?? []),
        budgetMs: 20_000,
        captionsTop: Math.min(3, probeCount),
        frames: Boolean(req.withThumbs)
      }).catch((error: unknown) => {
        mainLog('webMedia', 'warn', '读候选的字幕 / 章节失败（搜索结果照常返回）', { error: error instanceof Error ? error.message : String(error) })
        return undefined
      })
      : Promise.resolve(undefined)
  ])
  const okCount = reports.filter((item) => item.ok).length
  mainCount('webMedia.search')
  mainLog('webMedia', 'info', '联网素材搜索', {
    query,
    kind,
    关键词: terms,
    ...(queryList.length > 1 ? { 检索词: coreList } : {}),
    ...(assocList.length ? { 联想补搜: assocList } : {}),
    ...(expansion?.topics.length || expansion?.moods.length ? { 联想: [...(expansion?.topics ?? []), ...(expansion?.moods ?? [])].map((item) => item.label) } : {}),
    结果: merged.length,
    扔掉的不相关: dropped || undefined,
    ...(probed ? { 探查: `${probed.count} 条 / 字幕 ${probed.captions} 条 / ${probed.ms}ms` } : {}),
    ms: Date.now() - started,
    源: reports.map((item) => `${item.source}:${item.ok ? item.count : `失败(${item.message?.slice(0, 40)})`}`)
  })
  return {
    ok: merged.length > 0,
    message: merged.length
      ? `搜到 ${merged.length} 条（${okCount}/${reports.length} 个源可用${queryList.length > 1 ? `，${queryList.length} 个检索词` : ''}${dropped ? `，另有 ${dropped} 条标题里一个关键词都没命中、已剔除` : ''}${probed?.count ? `；${probed.count} 条读了字幕 / 章节 / 热度` : ''}）`
      : `一条都没搜到：${reports.map((item) => `${WEB_MEDIA_SOURCE_LABEL[item.source]}${item.ok ? ' 0 条' : `失败（${item.message}）`}`).join('；')}`,
    candidates: merged,
    sources: reports,
    ...(queryList.length > 1 ? { queries: queryList } : {}),
    ...(expansion && (expansion.topics.length || expansion.moods.length) ? { expansion: describeExpansion(expansion) } : {}),
    ...(probed ? { probed } : {})
  }
}

// ---------------------------------------------------------------------------
// yt-dlp
// ---------------------------------------------------------------------------

function toolsDir(): string {
  return join(app.getPath('userData'), 'tools')
}

let ytDlpCache: { path: string; version: string } | null | undefined

async function probeYtDlp(path: string): Promise<string | null> {
  if (!path || !existsSync(path)) return null
  const run = await runLogged('ytdlp', path, ['--version'], { timeoutMs: 15_000, failOnNonZero: false, spawn: ytDlpSpawn() })
  return run.ok && /^\d{4}\.\d{2}\.\d{2}/.test(run.stdout.trim()) ? run.stdout.trim() : null
}

export async function findYtDlp(force = false): Promise<{ path: string; version: string } | null> {
  if (ytDlpCache !== undefined && !force) return ytDlpCache
  const settings = await getWebMediaSettings()
  const exe = process.platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp'
  // PATH 里真有这个文件才去跑（不存在时 spawn 会记一条「子进程失败」错误日志，每次启动都白记一条）
  const onPath = (process.env.PATH ?? '')
    .split(process.platform === 'win32' ? ';' : ':')
    .map((dir) => join(dir.trim(), exe))
    .find((full) => full && existsSync(full))
  for (const candidate of [settings.ytDlpPath, join(toolsDir(), exe), onPath ?? '']) {
    if (!candidate || !existsSync(candidate)) continue
    const version = await probeYtDlp(candidate)
    if (version) {
      ytDlpCache = { path: candidate, version }
      return ytDlpCache
    }
  }
  ytDlpCache = null
  return null
}

/** 从 yt-dlp 官方 GitHub 发布页下载（只用官方地址：这是要执行的程序，不走第三方镜像） */
export async function installYtDlp(): Promise<{ ok: boolean; message: string; version?: string }> {
  const exe = process.platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp'
  const url = `https://github.com/yt-dlp/yt-dlp/releases/latest/download/${exe}`
  const dest = join(toolsDir(), exe)
  await mkdir(toolsDir(), { recursive: true })
  mainLog('webMedia', 'info', '开始下载 yt-dlp', { url, dest })
  /**
   * 这是要执行的程序：先拿同一发布页的官方校验和（SHA2-256SUMS），下完逐字节对一遍再落盘。
   * 下到一半断了、被代理 / 网关改过、拿到的是错误页，都会对不上 —— 对不上就不装。
   */
  const sums = await httpGet('https://github.com/yt-dlp/yt-dlp/releases/latest/download/SHA2-256SUMS', { timeoutMs: 30_000, maxBytes: 256 * 1024 })
  const expected = sums.ok
    ? new RegExp(`^([a-f0-9]{64})\\s+\\*?${exe.replace(/[.]/g, '\\.')}\\s*$`, 'im').exec(sums.text)?.[1]?.toLowerCase()
    : undefined
  if (!expected) {
    return { ok: false, message: `取不到 yt-dlp 官方校验和（${sums.error || 'SHA2-256SUMS 里没有这个文件'}），为安全起见没有安装。也可以手动下载 ${url}，在设置里填 yt-dlp 路径` }
  }
  const out = await httpGet(url, { binary: true, timeoutMs: 180_000, maxBytes: 80 * 1024 * 1024 })
  if (!out.ok || !out.bytes || out.bytes.length < 1_000_000) {
    return { ok: false, message: `下载失败：${out.error || '文件不完整'}。连不上 GitHub 时可以手动下载 ${url}，在设置里填 yt-dlp 路径` }
  }
  const actual = createHash('sha256').update(out.bytes).digest('hex')
  if (actual !== expected) {
    mainError('webMedia', 'yt-dlp 校验和不一致，已丢弃', undefined, { expected, actual, bytes: out.bytes.length, finalUrl: out.finalUrl })
    return { ok: false, message: '下载的 yt-dlp 和官方校验和对不上，已丢弃没有安装（可能没下完整，稍后再试）' }
  }
  await writeFile(`${dest}.part`, out.bytes)
  await rm(dest, { force: true })
  await rename(`${dest}.part`, dest)
  const found = await findYtDlp(true)
  if (!found) return { ok: false, message: '下载完成但运行不起来（可能被杀毒软件拦了）' }
  mainLog('webMedia', 'info', 'yt-dlp 已安装', { version: found.version })
  return { ok: true, message: `已安装 yt-dlp ${found.version}`, version: found.version }
}

const PLATFORM_VIDEO = /(youtube\.com|youtu\.be|bilibili\.com|b23\.tv|x\.com|twitter\.com|douyin\.com|tiktok\.com|weibo\.com|vimeo\.com|ixigua\.com|kuaishou\.com)/i
/** 直链的视频文件（档案馆、维基、图库）：只下一段走 ffmpeg，不用 yt-dlp */
const VIDEO_FILE = /\.(mp4|m4v|mov|mkv|webm|ogv|avi|mpe?g)(?:$|[?#])/i

/** ffmpeg 读网络流时走的代理参数（它不认系统代理）。国内站点 / 记住直连的不加 */
async function ffmpegProxyArgs(url: string): Promise<string[]> {
  if (routeFor(url) === 'direct') return []
  const proxy = await effectiveProxy(url)
  return /^https?:\/\//i.test(proxy) ? ['-http_proxy', proxy] : []
}

/**
 * 直链视频只下一段：ffmpeg 在输入端 -ss（HTTP Range 直接跳过去），几百 MB 的整片只读需要的那几秒。
 *
 * 编码是 H.264 / VP8 / VP9 / AV1 就流复制（秒出、不损画质）；Chromium 解不了的老编码
 * （档案片常见的 MPEG-4 Part 2、Theora、MPEG-2）就用这台机器实测能用的编码器转一遍
 * —— 和预览代理同一套挑选（pickProxyEncoder），保证转出来的东西编辑器一定能播。
 */
async function ffmpegSection(url: string, startSec: number, endSec: number): Promise<WebMediaFetchResult> {
  const { ffmpeg, ffprobe } = await resolveBinaries()
  if (!ffmpeg) return { ok: false, message: '只下一段需要 ffmpeg（设置 → 导出里检查 ffmpeg 路径）' }
  const dir = join(webMediaDir(), 'video')
  await mkdir(dir, { recursive: true })
  const from = Math.max(0, startSec)
  const dur = Math.max(1, Math.min(60, endSec - from))
  const proxy = await ffmpegProxyArgs(url)
  let vcodec = ''
  if (ffprobe) {
    const probe = await runLogged(
      'webmedia:probe',
      ffprobe,
      ['-v', 'error', ...proxy, '-select_streams', 'v:0', '-show_entries', 'stream=codec_name', '-of', 'default=nw=1:nk=1', url],
      { timeoutMs: 30_000, failOnNonZero: false }
    )
    vcodec = probe.stdout.trim().split(/\s+/)[0] ?? ''
  }
  const tag = `${hashOf(url)}_${Math.round(from * 10)}-${Math.round((from + dur) * 10)}`
  const input = ['-hide_banner', '-loglevel', 'error', '-y', ...proxy, '-ss', from.toFixed(2), '-i', url, '-t', dur.toFixed(2), '-map', '0:v:0', '-map', '0:a:0?']
  let args: string[]
  let path: string
  let note = ''
  if (vcodec === 'vp8' || vcodec === 'vp9') {
    path = join(dir, `${tag}.webm`)
    args = [...input, '-c', 'copy', path]
  } else if (vcodec === 'h264' || vcodec === 'av1') {
    path = join(dir, `${tag}.mp4`)
    args = [...input, '-c:v', 'copy', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', path]
  } else {
    const profile = await pickProxyEncoder(1080)
    if (!profile) return { ok: false, message: `这段视频是 ${vcodec || '未知'} 编码，编辑器播不了，而这台机器上没有能用的 H.264 / VP8 编码器转换它` }
    path = join(dir, `${tag}${profile.ext}`)
    args = [
      ...input,
      '-vf',
      "scale=-2:'min(1080,ih)'",
      '-c:v',
      profile.codec,
      ...profile.args(1080),
      '-pix_fmt',
      'yuv420p',
      ...(profile.ext === '.mp4' ? ['-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart'] : ['-an']),
      path
    ]
    note = `（原片是 ${vcodec || '未知'} 编码，已用 ${profile.codec} 转成编辑器能播的格式）`
  }
  const run = await runLogged('webmedia:section', ffmpeg, args, { timeoutMs: 180_000, data: { url, from, dur, vcodec } })
  if (!run.ok || !existsSync(path) || statSync(path).size < 1024) {
    const why = run.stderr.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).pop() || run.spawnError || '没有产出文件'
    return { ok: false, message: `下载这一段失败：${why.slice(0, 200)}` }
  }
  return { ok: true, message: `已下载 ${from.toFixed(1)}–${(from + dur).toFixed(1)} 秒${note}`, path, kind: 'video', durationSec: dur }
}

/**
 * 只下一段（--download-sections）时 yt-dlp 交给 ffmpeg 去拉流。ffmpeg 读网络默认不设超时：代理那头断了、半天不给数据时
 * 它就一直挂着，直到 150 秒的总超时把整个 yt-dlp 杀掉（2026-10-13 的日志里一批四条有一条就这么挂住）。
 * 给每个输入加 -rw_timeout：30 秒一个字节都没读到就报错退出，交给录屏兜底（慢慢在下的不受影响，只看「完全没动静」）。
 * 已核对 yt-dlp 2026.08.19 会把 ffmpeg_i 的参数加在每个 -i 前面。
 */
const FFMPEG_STALL_ARGS = ['--downloader-args', 'ffmpeg_i:-rw_timeout 30000000']

async function ytDlpDownload(url: string, startSec?: number, endSec?: number, timeoutMs = 15 * 60_000): Promise<WebMediaFetchResult> {
  const bin = await findYtDlp()
  if (!bin) return { ok: false, message: '下平台视频需要 yt-dlp：先调 web_media_setup action=install_ytdlp（或在设置里安装）' }
  const settings = await getWebMediaSettings()
  const cookies = cookieArgs(settings.ytDlpCookies)
  if (youtubeBlocked && YOUTUBE_URL.test(url) && !cookies.length) return { ok: false, message: youtubeBlocked }
  const { ffmpeg } = await resolveBinaries()
  const dir = join(webMediaDir(), 'video')
  await mkdir(dir, { recursive: true })
  /**
   * 只下一段时**不加 --force-keyframes-at-cuts**：那会让 ffmpeg 重新编码，而软件自带的 LGPL 版 ffmpeg 没有 libx264，
   * 落到 mpeg4（MPEG-4 Part 2）编码器 —— 编辑器预览（Chromium）解不了，B-roll 在时间线上一片黑。
   * 不重编码就是流复制、从切点前最近的关键帧开始（多出一两秒），画面编码保持源文件的 H.264。
   */
  const section =
    typeof startSec === 'number' && typeof endSec === 'number' && endSec > startSec
      ? ['--download-sections', `*${startSec.toFixed(2)}-${endSec.toFixed(2)}`, ...FFMPEG_STALL_ARGS]
      : []
  const tag = section.length ? `_${Math.round((startSec ?? 0) * 10)}-${Math.round((endSec ?? 0) * 10)}` : ''
  const run = await runYtDlp(
    bin.path,
    url,
    (route) => [
      ...YTDLP_BASE,
      '--no-playlist',
      '--restrict-filenames',
      '-f',
      'bv*[height<=1080]+ba/b[height<=1080]/bv*+ba/b',
      // 编码优先 H.264 + AAC（预览和导出都能直接用；yt-dlp 默认更偏好 AV1 / VP9 / HEVC），再在 ≤1080p 里挑最清楚的
      '-S',
      '+codec:avc:m4a,res:1080',
      '--merge-output-format',
      'mp4',
      '-o',
      join(dir, `%(extractor_key)s_%(id)s${tag}.%(ext)s`),
      '--print',
      'after_move:filepath',
      '--print',
      'title',
      ...(ffmpeg ? ['--ffmpeg-location', dirname(ffmpeg)] : []),
      ...route.args,
      ...cookies,
      ...section,
      url
    ],
    // 下载本身可能很久：超时不换线重来（那是慢，不是不通）
    { timeoutMs, data: { url, cookies: cookieSource(settings.ytDlpCookies) || undefined }, retryOnTimeout: false }
  )
  const lines = run.stdout.split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
  const path = [...lines].reverse().find((line) => /\.(mp4|mkv|webm|mov)$/i.test(line) && existsSync(line))
  if (!run.ok || !path) {
    const why = run.errorText || (run.ok ? '没有产出文件' : ytDlpError(run, 900))
    if (YOUTUBE_URL.test(url) && /confirm you.{0,3}re not a bot|Sign in to confirm/i.test(why)) {
      if (!cookies.length) {
        youtubeBlocked = YOUTUBE_BOT_HELP
        return { ok: false, message: YOUTUBE_BOT_HELP }
      }
      return {
        ok: false,
        message: 'YouTube 要求登录验证，配的 cookies 没通过：在浏览器里重新登录 YouTube 再试；Chrome / Edge 新版的 cookies 加密 yt-dlp 读不了，换 Firefox 最稳'
      }
    }
    return {
      ok: false,
      message: `yt-dlp 下载失败：${why || '没有产出文件'}${/sign in|login|cookies|members/i.test(why) ? '（这条要登录 / 会员才能看，换一条）' : ''}`
    }
  }
  const title = lines.find((line) => line !== path && !/\.(mp4|mkv|webm|mov)$/i.test(line)) ?? ''
  return { ok: true, message: '已下载', path, kind: 'video', title, pageUrl: url, license: RESTRICTED, rights: 'restricted' }
}

/**
 * 读一条视频的元数据（read_video 用：B 站 / YouTube 之外的站点 —— 抖音、TED、Vimeo、X…—— 交给 yt-dlp 认）。
 * 只取信息不下载；线路、编码约定和下视频是同一套。
 */
export async function ytDlpInfo(url: string): Promise<{ ok: boolean; message: string; info?: Rec }> {
  const bin = await findYtDlp()
  if (!bin) return { ok: false, message: '没装 yt-dlp：先调 web_media_setup action=install_ytdlp' }
  const settings = await getWebMediaSettings()
  const cookies = cookieArgs(settings.ytDlpCookies)
  const run = await runYtDlp(
    bin.path,
    url,
    (route) => [...YTDLP_BASE, '--no-playlist', '--skip-download', '-J', ...route.args, ...cookies, url],
    { timeoutMs: 60_000, data: { url, 用途: '读元数据' }, retryOnTimeout: true }
  )
  if (!run.ok) return { ok: false, message: `yt-dlp 读不到这条视频：${run.errorText || ytDlpError(run, 60)}` }
  try {
    return { ok: true, message: '', info: rec(JSON.parse(run.stdout)) }
  } catch {
    return { ok: false, message: 'yt-dlp 返回的不是 JSON' }
  }
}

/** 转写用的临时音频目录：每次下之前把一小时前的清掉（转写完就没用了，不进素材库） */
async function researchAudioDir(): Promise<string> {
  const dir = join(webMediaDir(), 'research-audio')
  await mkdir(dir, { recursive: true })
  try {
    const cutoff = Date.now() - 60 * 60_000
    for (const name of await readdir(dir)) {
      const path = join(dir, name)
      try {
        if (statSync(path).mtimeMs < cutoff) await rm(path, { force: true })
      } catch {
        // 正在被转写进程读着：下次再清
      }
    }
  } catch {
    // 清不掉不影响这次下载
  }
  return dir
}

/**
 * 只下音频（read_video：视频没有字幕时，把前 maxSec 秒的声音下回来交给转写引擎）。
 * 不要视频流：一小时的讲座也就几十 MB；--download-sections 只取前一段（要 ffmpeg）。
 */
export async function ytDlpAudio(url: string, maxSec: number): Promise<{ ok: boolean; message: string; path?: string }> {
  const bin = await findYtDlp()
  if (!bin) return { ok: false, message: '没装 yt-dlp：先调 web_media_setup action=install_ytdlp' }
  const settings = await getWebMediaSettings()
  const cookies = cookieArgs(settings.ytDlpCookies)
  if (youtubeBlocked && YOUTUBE_URL.test(url) && !cookies.length) return { ok: false, message: youtubeBlocked }
  const { ffmpeg } = await resolveBinaries()
  const dir = await researchAudioDir()
  const section = maxSec > 0 && ffmpeg ? ['--download-sections', `*0-${Math.round(maxSec)}`, ...FFMPEG_STALL_ARGS] : []
  const run = await runYtDlp(
    bin.path,
    url,
    (route) => [
      ...YTDLP_BASE,
      '--no-playlist',
      '--restrict-filenames',
      '-f',
      'ba[ext=m4a]/ba/b[height<=480]/b',
      '-o',
      join(dir, `${hashOf(url)}_${Math.round(maxSec)}.%(ext)s`),
      '--print',
      'after_move:filepath',
      ...(ffmpeg ? ['--ffmpeg-location', dirname(ffmpeg)] : []),
      ...route.args,
      ...cookies,
      ...section,
      url
    ],
    { timeoutMs: 10 * 60_000, data: { url, maxSec, 用途: '下音频转写' }, retryOnTimeout: false }
  )
  const lines = run.stdout.split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
  const path = [...lines].reverse().find((line) => existsSync(line) && /\.(m4a|mp3|webm|opus|ogg|aac|mp4|mkv|flac|wav)$/i.test(line))
  if (!run.ok || !path) {
    const why = run.errorText || (run.ok ? '没有产出文件' : ytDlpError(run, 600))
    if (YOUTUBE_URL.test(url) && /confirm you.{0,3}re not a bot|Sign in to confirm/i.test(why) && !cookies.length) {
      youtubeBlocked = YOUTUBE_BOT_HELP
      return { ok: false, message: YOUTUBE_BOT_HELP }
    }
    return { ok: false, message: `下音频失败：${why}${/sign in|login|cookies|members/i.test(why) ? '（这条要登录 / 会员才能看）' : ''}` }
  }
  return { ok: true, message: section.length ? `已下前 ${Math.round(maxSec / 60)} 分钟音频` : '已下音频', path }
}

/** 一次录屏最长多少秒：录屏是实时的（录 20 秒就占 20 秒屏幕），B-roll 也用不了更长 */
const RECORD_MAX_SEC = 20

/** 观看页 HTML 里的片长（秒）和频道名；读不到是 0 / 空 */
function youtubeDetailsOf(html: string): { lengthSec: number; author: string; title: string } {
  const details = rec(extractJsonAfter(html, 'ytInitialPlayerResponse')?.videoDetails)
  return { lengthSec: Number(str(details.lengthSeconds)) || 0, author: str(details.author), title: str(details.title) }
}

/**
 * 给已经在时间线上的素材做画面体检（audit_web_footage 用）：只认视频文件、只读不改。
 * 录屏文件（youtube_<视频号>_…）按录屏的规则判（出现片尾推荐 = 后面全不要），并查字幕。
 */
export async function checkWebFootage(path: string): Promise<FootageCheck | { error: string }> {
  if (typeof path !== 'string' || !/\.(mp4|webm|mov|mkv)$/i.test(path) || !existsSync(path)) return { error: '不是能读的视频文件' }
  const name = path.split(/[\\/]/).pop() ?? ''
  const recording = /^youtube_[\w-]{11}_/.test(name)
  return checkFootage(path, { recording, captions: recording })
}

/**
 * 下载回来的视频段（yt-dlp / 直链 ffmpeg 截取）也过一遍画面体检：开头结尾的黑场、色板 / 片号卡、片尾卡裁掉。
 * 一段能用的都没有就报失败（不把空白画面交给时间线）。
 *
 * 顺手处理画面上不是内容的东西（footageOverlay.ts）：四角的台标 / 频道水印抹掉，贴边的网址、烧进去的字幕
 * 保持比例放大推出画面，两边的边框裁掉 —— 和裁坏画面合成**一次编码**。channel 是频道 / 档案馆名：
 * 认得出的频道（British Pathé、AP…）有台标位置的先验，固定机位的镜头也能认出来。
 */
async function cleanDownloadedVideo(result: WebMediaFetchResult, channel = ''): Promise<WebMediaFetchResult> {
  if (!result.ok || !result.path || result.kind !== 'video') return result
  const check = await checkFootage(result.path, { recording: false })
  if (!check.keep || check.keep.toSec - check.keep.fromSec < 1) {
    await rm(result.path, { force: true }).catch(() => undefined)
    return { ok: false, message: `下载的这一段几乎没有能用的画面：${check.notes.join('；') || '整段是黑场 / 空白'}。换一个时间点或换一条` }
  }
  const overlay = await detectOverlays(result.path, { keep: check.keep, channel: channel || result.outlet }).catch((error: unknown) => {
    // 台标 / 字幕条检测挂了就不裁：素材照样能用，但可能带着别人的台标进成片
    mainError('webMedia', '台标 / 字幕条检测失败，这段素材不做裁切', error, { path: result.path })
    return null
  })
  const filter = overlay?.filter ?? ''
  const centerNote = overlay?.summary?.centerMark ? overlay.summary.notes.filter((note) => note.includes('中间')) : []
  if (!check.trimmed && !filter) {
    return centerNote.length && overlay?.summary ? { ...result, message: `${result.message}；${centerNote.join('；')}`, overlay: overlay.summary } : result
  }
  let out = await trimFootageTo(result.path, check.keep, filter)
  let overlayDone = Boolean(filter && out)
  if (!out && filter) {
    // 滤镜图出了意外：退回只裁坏画面，素材不能丢
    mainLog('webMedia', 'warn', '去台标 / 水印的编码失败，退回只裁剪', { file: result.path.split(/[\\/]/).pop(), filter: filter.slice(0, 300) })
    out = check.trimmed ? await trimFootageTo(result.path, check.keep) : null
    overlayDone = false
  }
  const notes = [...check.notes, ...(overlayDone ? (overlay?.summary?.notes ?? []) : centerNote)]
  if (!out) {
    return {
      ...result,
      message: `${result.message}；${notes.join('；') || '要处理的画面没处理成'}（没处理成：放上去后 capture_preview 看一眼台标 / 水印）`
    }
  }
  return {
    ...result,
    path: out.path,
    durationSec: out.durationSec,
    ...(overlayDone && overlay ? { width: overlay.width, height: overlay.height } : {}),
    message: notes.length ? `${result.message}；${notes.join('；')}` : result.message,
    ...(overlayDone && overlay?.summary ? { overlay: overlay.summary } : {})
  }
}

/** 给结果的说明前面补上「区间挪过 / 片长核对」的话（模型要知道拿到的是哪一段） */
function withSectionNote(result: WebMediaFetchResult, note: string): WebMediaFetchResult {
  return note && result.ok ? { ...result, message: `${result.message}；${note}` } : result
}

/**
 * YouTube 取一段：先 yt-dlp 只下那一段（原画质、带声音、时间精确、几秒钟），不行再用用户的 Chrome 全屏播放、录屏（chromeDriver.ts）。
 * 只有这次运行里已经被判过「机器人」又没配 cookies 时才直接录屏。没给区间的从 t= 参数 / 片长 20% 处取 8 秒。
 *
 * **先核对片长、再定区间**：不管走 yt-dlp 还是录屏，区间都夹在 [0, 片长 − 片尾区] 里（shared/webMedia.planWebVideoSection）。
 * 以前只有录屏那一步在知道片长时才夹：yt-dlp 那条路原样下（没给区间就整条下），片长读不到时录屏也不夹 ——
 * 起点挑在片尾附近（或者默认的 30 秒对一条 35 秒的短片）就会录进片尾画面、推荐卡片和自动播放的下一条。
 */
async function youtubeFetch(url: string, startSec?: number, endSec?: number, durationHint = 0, channelHint = ''): Promise<WebMediaFetchResult> {
  const vid = youtubeIdOf(url)
  const settings = await getWebMediaSettings()
  const withCookies = cookieArgs(settings.ytDlpCookies).length > 0
  const hasChrome = Boolean(vid) && Boolean(await findChrome())
  /**
   * 片长一定要拿到：录屏要靠它量播放位置、躲开片尾（片尾画面 / 推荐卡片 / 自动播放的下一条）。
   * 候选里没有就匿名读观看页；匿名读不到（要登录、被风控）再用登录着的 Chrome 读一次源码。
   */
  let total = durationHint
  // 直接给网址时没有候选：频道名（署名用）和标题也从观看页拿
  let channel = ''
  let pageTitle = ''
  if (vid && (!total || !channelHint)) {
    const details = youtubeDetailsOf((await httpGet(`https://www.youtube.com/watch?v=${vid}`, { timeoutMs: 12_000 }).catch(() => null))?.text ?? '')
    total = total || details.lengthSec
    channel = details.author
    pageTitle = details.title
  }
  if (!total && hasChrome) {
    const source = await chromePageSource(`https://www.youtube.com/watch?v=${vid}`, 'ytInitialPlayerResponse')
    if (source.ok) {
      const details = youtubeDetailsOf(source.html)
      total = details.lengthSec
      channel = channel || details.author
      pageTitle = pageTitle || details.title
    }
  }
  const fromUrl = Number(/[?&]t=(\d+)/.exec(url)?.[1] ?? NaN)
  const from0 = typeof startSec === 'number' ? Math.max(0, startSec) : Number.isFinite(fromUrl) ? fromUrl : total ? Math.round(total * 0.2) : 30
  const wanted = typeof endSec === 'number' && endSec > from0 ? endSec - from0 : 8
  const guard = youtubeTailGuardSec(total)
  const section = planWebVideoSection(total, from0, from0 + wanted, guard)
  if (!section) {
    return { ok: false, message: `这条视频只有 ${Math.round(total)} 秒，躲开最后 ${Math.round(guard)} 秒的片尾画面区之后没有能用的画面：换一条长一点的` }
  }
  const sectionNote = [
    ...section.notes,
    ...(total ? [] : ['读不到片长，没法核对区间有没有伸进片尾'])
  ].join('；')
  /**
   * 先 yt-dlp，再录屏。yt-dlp 下的是视频文件本身（快、清楚，没有播放器盖上去的推荐卡片 / 字幕 / 控制条），
   * 但 UP 主自己的片尾还在：区间照样夹过。
   *
   * 以前没配 cookies 时直接走 Chrome 录屏：2026-10-12 的日志里录一段 6 秒要 22–150 秒（实时录 + 开窗口 + 关字幕重录，
   * 还只能一条一条排队），同一网络下 yt-dlp 下同样一段 8 秒。只有这次运行里 YouTube 已经判过「机器人」（又没配 cookies）
   * 才跳过 yt-dlp —— 那时它必然失败，录屏是唯一的路。yt-dlp 限 150 秒：卡住就换录屏，不陪它等十几分钟。
   */
  // 频道名给去台标用（British Pathé、AP 这些认得出台标位置）
  const owner = channelHint || channel
  let ytDlpFailed: WebMediaFetchResult | null = null
  if (withCookies || !youtubeBlocked) {
    const viaYtDlp = await cleanDownloadedVideo(await ytDlpDownload(url, section.fromSec, section.toSec, 150_000), owner)
    if (viaYtDlp.ok) return withSectionNote(viaYtDlp, sectionNote)
    ytDlpFailed = viaYtDlp
    mainLog('webMedia', 'info', 'yt-dlp 没下成，改用 Chrome 录屏', { url, cookies: withCookies, message: viaYtDlp.message.slice(0, 160) })
  }
  if (!hasChrome) return withSectionNote(ytDlpFailed ?? (await cleanDownloadedVideo(await ytDlpDownload(url, section.fromSec, section.toSec), owner)), sectionNote)
  const dur = Math.min(RECORD_MAX_SEC, section.toSec - section.fromSec)
  const recorded = await chromeYouTubeRecord(vid, section.fromSec, dur, total)
  if (recorded.ok) {
    // 录屏已经去过黑边、裁过坏画面；台标 / 水印 / 字带再过一遍（有要处理的才重编）
    const fixed = await applyOverlayFix(recorded.path, owner)
    const overlayNotes = fixed?.summary?.notes ?? []
    return {
      ok: true,
      message:
        `已用 Chrome 全屏录下 ${recorded.startSec.toFixed(1)}–${(recorded.startSec + recorded.durationSec).toFixed(1)} 秒（片长 ${Math.round(total)} 秒，录屏不带声音，起点可能差 1–2 秒）` +
        `${section.toSec - section.fromSec > dur ? `；一次最多录 ${RECORD_MAX_SEC} 秒，只录了前 ${dur} 秒` : ''}` +
        `${section.notes.length ? `；${section.notes.join('；')}` : ''}${recorded.notes.length ? `；${recorded.notes.join('；')}` : ''}` +
        `${overlayNotes.length ? `；${overlayNotes.join('；')}` : ''}`,
      path: fixed?.path ?? recorded.path,
      kind: 'video',
      width: fixed?.width ?? recorded.width,
      height: fixed?.height ?? recorded.height,
      durationSec: recorded.durationSec,
      ...(fixed?.summary ? { overlay: fixed.summary } : {}),
      ...(channel ? { outlet: channel } : {}),
      ...(pageTitle ? { title: pageTitle } : {}),
      pageUrl: `https://www.youtube.com/watch?v=${vid}`,
      license: RESTRICTED,
      rights: 'restricted'
    }
  }
  // 录屏不行（窗口被切走、全屏失败…）：前面没试过 yt-dlp 的话再试一次（可能同样被判成机器人），区间同样是夹过的
  if (ytDlpFailed) return { ok: false, message: `yt-dlp 没下成：${ytDlpFailed.message}；Chrome 录屏也失败：${recorded.message}` }
  const viaYtDlp = await cleanDownloadedVideo(await ytDlpDownload(url, section.fromSec, section.toSec), owner)
  if (viaYtDlp.ok) return withSectionNote(viaYtDlp, sectionNote)
  return { ok: false, message: `Chrome 录屏失败：${recorded.message}；yt-dlp 也没下成：${viaYtDlp.message}` }
}

// ---------------------------------------------------------------------------
// 直链下载
// ---------------------------------------------------------------------------

const EXT_BY_TYPE: Array<[RegExp, string]> = [
  [/image\/jpe?g/, '.jpg'],
  [/image\/png/, '.png'],
  [/image\/webp/, '.webp'],
  [/image\/gif/, '.gif'],
  [/image\/avif/, '.avif'],
  [/video\/mp4/, '.mp4'],
  [/video\/webm/, '.webm'],
  [/video\/quicktime/, '.mov']
]

async function downloadFile(url: string, referer?: string, limit?:number): Promise<WebMediaFetchResult> {
  const timeoutMs=typeof limit==='number'&&Number.isFinite(limit)?Math.max(8_000,Math.min(120_000,limit)):120_000
  const out = await httpGet(url, { binary: true, timeoutMs, maxBytes: MAX_FILE_BYTES, headers: referer ? { Referer: referer } : {} })
  if (!out.ok || !out.bytes?.length) return { ok: false, message: `下载失败：${out.error || '空文件'}` }
  const byType = EXT_BY_TYPE.find(([pattern]) => pattern.test(out.contentType))?.[1]
  const byUrl = /\.(jpe?g|png|webp|gif|avif|mp4|webm|mov)(?:$|[?#])/i.exec(url)?.[1]
  const ext = byType ?? (byUrl ? `.${byUrl.toLowerCase().replace('jpeg', 'jpg')}` : '')
  if (!ext) return { ok: false, message: `不是图片或视频（${out.contentType || '未知类型'}），这是网页的话用 mode=screenshot 截图` }
  const kind = /\.(mp4|webm|mov)$/.test(ext) ? 'video' : 'image'
  const dir = join(webMediaDir(), kind)
  await mkdir(dir, { recursive: true })
  const path = join(dir, `${hashOf(url)}${ext}`)
  await writeFile(path, out.bytes)
  return { ok: true, message: '已下载', path, kind }
}

// ---------------------------------------------------------------------------
// 网页截图（隐藏窗口，和应用自己的会话隔离）
// ---------------------------------------------------------------------------

/** 挡在正文前面的东西：cookie 弹窗、「打开 App」条、悬浮广告 */
const CLEAN_CSS = `
[id*="cookie" i],[class*="cookie" i],[id*="consent" i],[class*="consent" i],[class*="gdpr" i],
[class*="open-app" i],[class*="openapp" i],[class*="download-app" i],[class*="app-banner" i],
[class*="smartbanner" i],[id*="smartbanner" i],[class*="login-guide" i],[class*="float-ad" i] { display: none !important; }
html, body { overflow: visible !important; }
::-webkit-scrollbar { display: none !important; }
/* 页面自己写了 scrollbar-width 时 Chromium 会忽略 ::-webkit-scrollbar，标准属性也要压一遍 */
* { scrollbar-width: none !important; }
`

const READ_META = `(() => {
  const m = (sel) => document.querySelector(sel)?.getAttribute('content') || ''
  const h1 = document.querySelector('h1')?.innerText?.trim() || ''
  return {
    title: m('meta[property="og:title"]') || h1 || document.title || '',
    siteName: m('meta[property="og:site_name"]') || location.hostname,
    image: m('meta[property="og:image"]') || m('meta[name="twitter:image"]') || '',
    published: m('meta[property="article:published_time"]') || m('meta[name="pubdate"]') || m('meta[name="publishdate"]') || document.querySelector('time')?.getAttribute('datetime') || '',
    description: m('meta[property="og:description"]') || m('meta[name="description"]') || '',
    height: Math.max(document.documentElement.scrollHeight, document.body?.scrollHeight || 0),
    href: location.href
  }
})()`

type PageMeta = { title: string; siteName: string; image: string; published: string; description: string; height: number; href: string }

let shotQueue: Promise<unknown> = Promise.resolve()
export function queued<T>(job: () => Promise<T>): Promise<T> {
  const next = shotQueue.then(job, job)
  shotQueue = next.catch(() => undefined)
  return next
}

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

/** 截图视口（CSS 像素）和放大倍数：手机版 414×896（iPhone 尺寸）× 2，电脑版 1280×800 × 1 */
const VIEW = {
  mobile: { w: 414, h: 896, zoom: 2 },
  desktop: { w: 1280, h: 800, zoom: 1 }
} as const

/** 截图流程里每一步都限时：网页的脚本可能永远不让 load 结束，任何一步都不能把整个队列卡死 */
export function within<T>(work: Promise<T>, ms: number, step: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${step}超时（${Math.round(ms / 1000)} 秒）`)), ms)
    work.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (error: unknown) => {
        clearTimeout(timer)
        reject(error)
      }
    )
  })
}

export async function openHiddenPage(
  load: (win: BrowserWindow) => Promise<void>,
  device: 'mobile' | 'desktop',
  route: Route = 'proxy',
  /**
   * 自定视口（CSS 像素 + 窗口放大倍数）：GitHub 项目推荐的网页录制用 1280×800 × 约 2 倍。
   * offscreen = 离屏渲染（页面按帧率一直在画，paint 事件拿每一帧：录网页上会动的示例）
   */
  custom?: { w: number; h: number; zoom: number; offscreen?: boolean }
): Promise<BrowserWindow> {
  await netSession(route)
  const view = custom ?? VIEW[device]
  const winW = Math.round(view.w * view.zoom)
  const winH = Math.round(view.h * view.zoom)
  const win = new BrowserWindow({
    width: winW,
    height: winH,
    show: false,
    useContentSize: true,
    // 从没显示过的窗口也要绘制，否则 capturePage 拿到的是空图
    paintWhenInitiallyHidden: true,
    webPreferences: {
      partition: route === 'direct' ? PARTITION_DIRECT : PARTITION,
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      javascript: true,
      backgroundThrottling: false,
      offscreen: custom?.offscreen === true
    }
  })
  win.webContents.setAudioMuted(true)
  if (custom?.offscreen) win.webContents.setFrameRate(30)
  labelWebContents(win.webContents, `联网素材隐藏页（${device}/${route}）`)
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (event, url) => {
    if (!/^https?:/i.test(url)) event.preventDefault()
  })
  win.webContents.setUserAgent(device === 'mobile' ? UA_MOBILE : UA_DESKTOP)
  // 构造时给的尺寸会被夹到屏幕工作区以内（1080p 屏只剩 1067 高）；创建后再设一次就不夹了
  win.setContentSize(winW, winH)
  await load(win)
  return win
}

/**
 * 截图前把缩放调到位。
 *
 * 不用 enableDeviceEmulation：Electron 38 在隐藏窗口上调它会让**整个主进程崩溃**（实测退出码 -36861）。
 * 改成「窗口放大 zoom 倍 + 页面缩放 zoom 倍」：CSS 视口仍是手机宽度（414，网站出手机版排版），
 * 截出来的像素是 zoom 倍（约 1035 宽，竖屏 1080p 视频里足够清楚）。
 * 缩放按站点记，跳转到别的域名（谷歌新闻 → 原文）会复位，所以截图前再设一次。
 */
async function applyZoom(win: BrowserWindow, device: 'mobile' | 'desktop'): Promise<void> {
  const zoom = VIEW[device].zoom
  if (Math.abs(win.webContents.getZoomFactor() - zoom) < 0.01) return
  win.webContents.setZoomFactor(zoom)
  await wait(700)
}

export async function loadWithTimeout(win: BrowserWindow, url: string, timeoutMs: number): Promise<void> {
  // 有的站点 load 事件迟迟不来（一直在拉广告）：到点就按当前画面截
  await Promise.race([
    win.loadURL(url, { userAgent: win.webContents.getUserAgent() }).catch((error: unknown) => {
      // 按当前画面照样截（有的站点首帧就够用），但「为什么截出来是空白页」得能查到
      const detail = error instanceof Error ? error.message : String(error)
      // ERR_ABORTED(-3)：页面自己跳走，不算失败
      if (!/ERR_ABORTED|\(-3\)/.test(detail)) {
        mainCount('webMedia.loadFailed')
        mainLog('webMedia', 'warn', '隐藏页加载失败，按当前画面继续', { url: url.slice(0, 200), detail: detail.slice(0, 200) })
      }
    }),
    wait(timeoutMs)
  ])
}

/** 在页面里跑一段脚本，限时（页面卡死时 executeJavaScript 可能一直不回） */
export function runInPage<T>(win: BrowserWindow, code: string, ms = 5000): Promise<T | null> {
  return within(win.webContents.executeJavaScript(code, true) as Promise<T>, ms, '读页面').catch(() => null)
}

/**
 * 在隐藏窗口里打开一个页面，等它跑完自己的脚本（种下指纹 cookie），再**从这个页面里**发一个 GET、拿回文本。
 *
 * 给风控很严的接口用：B 站空间投稿接口直接请求回 -352「风控校验失败」，连着几次就 412「request was banned」；
 * 网页版空间页自己发同一个请求是通的 —— 区别在页面脚本种的指纹 cookie 和请求的来源。从页面里发就都对上了。
 * 和截图共用隐藏窗口的设置（独立 session、沙箱、禁弹窗、跟随代理）；apiUrl 可以是函数（签名里的时间戳要现算）。
 */
export async function fetchInPage(pageUrl: string, apiUrl: string | (() => string), options: { settleMs?: number; loadMs?: number } = {}): Promise<string | null> {
  let win: BrowserWindow | null = null
  try {
    win = await openHiddenPage((page) => loadWithTimeout(page, pageUrl, options.loadMs ?? 15_000), 'desktop')
    await wait(options.settleMs ?? 1500)
    const url = typeof apiUrl === 'function' ? apiUrl() : apiUrl
    return await runInPage<string>(win, `fetch(${JSON.stringify(url)}, { credentials: 'include' }).then((r) => r.text()).catch(() => '')`, 12_000)
  } catch (error) {
    mainLog('webMedia', 'warn', '页面里发请求失败', { page: pageUrl.slice(0, 120), error: error instanceof Error ? error.message : String(error) })
    return null
  } finally {
    if (win && !win.isDestroyed()) win.destroy()
  }
}

async function captureToFile(win: BrowserWindow, name: string, rect?: Electron.Rectangle): Promise<{ path: string; width: number; height: number } | null> {
  const image = await within(win.webContents.capturePage(rect, { stayHidden: true }), 15_000, '截图')
  if (image.isEmpty()) return null
  const size = image.getSize()
  const dir = join(webMediaDir(), 'shot')
  await mkdir(dir, { recursive: true })
  const path = join(dir, `${name}.png`)
  await writeFile(path, image.toPNG())
  return { path, width: size.width, height: size.height }
}

/**
 * 读网页正文（写稿查资料用，见 shared/research.ts）。
 *
 * 和截图走同一套隐藏窗口（独立 session、沙箱、禁下载、禁权限、跟随代理），区别只在于
 * 截图取像素、这里取 innerText。
 *
 * ## 为什么要开浏览器而不是直接 httpGet + 去标签
 *
 * 现在的新闻站、专栏、知乎、公众号、政府统计页基本都是前端渲染：下回来的 HTML 里只有一个空壳，
 * 正文要等脚本跑完才有。要正文就只能真的跑一遍页面。
 *
 * ## 怎么认正文
 *
 * 先按语义标签找（article / [role=main] / main / .article-content 这类），找不到就在整页里挑
 * **文字最多的那个块级元素**（经典的「正文密度」启发式）。再去掉里面的导航、页脚、评论、
 * 推荐位、广告、分享栏 —— 这些块的文字会把「这篇讲的是什么」整段带偏。
 */
const READ_ARTICLE = `(() => {
  const KILL = 'script,style,noscript,iframe,svg,nav,header,footer,aside,form,button,' +
    '[role=navigation],[role=banner],[role=contentinfo],[role=complementary],' +
    '[class*="nav" i],[class*="menu" i],[class*="header" i],[class*="footer" i],[class*="sidebar" i],' +
    '[class*="comment" i],[class*="relate" i],[class*="recommend" i],[class*="share" i],[class*="social" i],' +
    '[class*="advert" i],[class*="banner" i],[class*="promo" i],[class*="subscribe" i],[class*="newsletter" i],' +
    '[class*="breadcrumb" i],[class*="tag" i],[class*="author-card" i],[class*="toolbar" i],[class*="paywall" i],' +
    '[id*="comment" i],[id*="relate" i],[id*="recommend" i],[id*="sidebar" i]'
  const meta = (sel) => document.querySelector(sel)?.getAttribute('content') || ''
  const clean = (node) => {
    const copy = node.cloneNode(true)
    copy.querySelectorAll(KILL).forEach((el) => el.remove())
    return copy
  }
  const textOf = (node) => (clean(node).innerText || '').replace(/[ \\t]+/g, ' ').replace(/\\n{3,}/g, '\\n\\n').trim()
  // ① 语义标签 / 常见正文容器里字最多的那个
  const named = [...document.querySelectorAll('article,[role=main],main,[class*="article" i],[class*="post-content" i],[class*="entry-content" i],[class*="rich_media_content" i],[itemprop=articleBody]')]
  let best = ''
  for (const node of named) {
    const text = textOf(node)
    if (text.length > best.length) best = text
  }
  // ② 都没有：整页里挑文字最多的块级元素（正文密度）
  if (best.length < 400) {
    for (const node of document.querySelectorAll('div,section,td')) {
      if (node.querySelectorAll('div,section,article').length > 24) continue
      const text = textOf(node)
      if (text.length > best.length) best = text
    }
  }
  if (best.length < 200) best = textOf(document.body)
  return {
    title: meta('meta[property="og:title"]') || document.querySelector('h1')?.innerText?.trim() || document.title || '',
    siteName: meta('meta[property="og:site_name"]') || location.hostname,
    published: meta('meta[property="article:published_time"]') || meta('meta[name="pubdate"]') || meta('meta[name="publishdate"]') || document.querySelector('time')?.getAttribute('datetime') || '',
    author: meta('meta[name="author"]') || meta('meta[property="article:author"]') || '',
    text: best,
    href: location.href,
    // 公众号页面的长期地址在脚本变量 msg_link 里（og:url 有时也是带临时签名的那个）
    canonical: (typeof window.msg_link === 'string' && window.msg_link ? window.msg_link.replace(/&amp;/g, '&').replace(/#rd$/, '') : '') ||
      meta('meta[property="og:url"]') || document.querySelector('link[rel="canonical"]')?.href || ''
  }
})()`

/**
 * 引用时写哪个地址：页面自己声明的规范地址（og:url / canonical）优先 —— 公众号经搜狗跳转进来的地址带临时签名，
 * 过几个小时就「链接已过期」，og:url 才是长期有效的那个；别的站也能去掉跟踪参数。
 * 只认同一个站点、而且不是首页的规范地址（有的站把 og:url 写成首页）。
 */
function citableUrl(canonical: string | undefined, href: string): string {
  if (!canonical) return href
  try {
    const a = new URL(canonical, href)
    const b = new URL(href)
    const host = (value: URL): string => value.hostname.replace(/^www\./, '')
    if (host(a) !== host(b) || a.pathname === '/' || a.pathname === '') return href
    if (a.protocol === 'http:' && b.protocol === 'https:') a.protocol = 'https:'
    return a.toString()
  } catch {
    return href
  }
}

export async function readWebArticle(req: ArticleRequest): Promise<ArticleResult> {
  const url = String(req.url ?? '').trim()
  if (!/^https?:\/\//i.test(url)) return { ok: false, message: '要给 http(s) 开头的网址', url }
  const maxChars = Math.max(500, Math.min(40_000, Math.round(req.maxChars ?? 12_000)))
  const started = Date.now()
  return queued(async () => {
    let win: BrowserWindow | null = null
    try {
      // 桌面版视口：手机版常把正文折叠成「展开全文」
      win = await openHiddenPage((w) => loadWithTimeout(w, url, 25_000), 'desktop', routeFor(url))
      // 前端渲染的站点要等脚本把正文填进去
      let meta = await runInPage<{ title: string; siteName: string; published: string; author: string; text: string; href: string; canonical?: string }>(win, READ_ARTICLE, 8000)
      for (let i = 0; i < 6 && (meta?.text ?? '').length < 400; i += 1) {
        await wait(700)
        meta = await runInPage(win, READ_ARTICLE, 8000)
      }
      const text = (meta?.text ?? '').trim()
      if (!text) return { ok: false, message: '这个页面读不出正文（可能要登录、是纯图片 / 视频页，或者被反爬拦了）', url }
      const truncated = text.length > maxChars
      mainLog('research', 'info', '读网页正文', { url, 字数: text.length, ms: Date.now() - started })
      return {
        ok: true,
        message: `读到 ${text.length} 字${truncated ? `（只返回前 ${maxChars} 字）` : ''}`,
        url: citableUrl(meta?.canonical, meta?.href || url),
        title: meta?.title || undefined,
        siteName: meta?.siteName || undefined,
        published: meta?.published || undefined,
        author: meta?.author || undefined,
        text: truncated ? text.slice(0, maxChars) : text,
        chars: text.length,
        ...(truncated ? { truncated: true } : {})
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      mainLog('research', 'warn', '读网页正文失败', { url, message: message.slice(0, 160) })
      return { ok: false, message: `打不开这个页面：${message}`, url }
    } finally {
      win?.destroy()
    }
  })
}

/** X / Twitter 帖子：未登录看不到原页面，用官方嵌入代码（oEmbed）渲染成卡片再截 */
async function screenshotTweet(url: string): Promise<WebMediaFetchResult> {
  const embed = await getJson(`https://publish.twitter.com/oembed?url=${encodeURIComponent(url)}&dnt=true&lang=zh-cn&hide_thread=true`)
  const html = str(rec(embed.json).html)
  if (!embed.ok || !html) return { ok: false, message: `取不到这条帖子的嵌入代码：${embed.error || '帖子不存在或已删除'}（国内要开代理）` }
  const page = `<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0;padding:24px;background:#fff;display:flex;justify-content:center}</style></head><body>${html}</body></html>`
  let win: BrowserWindow | null = null
  try {
    win = await openHiddenPage((w) => loadWithTimeout(w, `data:text/html;charset=utf-8,${encodeURIComponent(page)}`, 15_000), 'mobile', 'proxy')
    await applyZoom(win, 'mobile')
    const zoom = VIEW.mobile.zoom
    // 等 widgets.js 把 blockquote 换成 iframe 卡片（坐标是 CSS 像素，截图要乘缩放倍数）
    let rect: Electron.Rectangle | undefined
    for (let i = 0; i < 20 && !rect; i += 1) {
      await wait(500)
      const box = await runInPage<Electron.Rectangle>(
        win,
        `(() => { const f = document.querySelector('iframe[id^="twitter-widget"]'); if (!f) return null; const r = f.getBoundingClientRect(); return r.height > 120 ? { x: r.x, y: r.y, width: r.width, height: r.height } : null })()`
      )
      if (box) rect = { x: Math.max(0, Math.floor(box.x)), y: Math.max(0, Math.floor(box.y)), width: Math.ceil(box.width), height: Math.ceil(box.height) }
    }
    if (!rect) return { ok: false, message: '帖子卡片没渲染出来（platform.twitter.com 连不上，需要代理）' }
    if (rect.y + rect.height > VIEW.mobile.h - 16) {
      win.setContentSize(VIEW.mobile.w * zoom, Math.min(1800, rect.y + rect.height + 24) * zoom)
      await wait(600)
    }
    await wait(1200)
    const shot = await captureToFile(win, `x_${hashOf(url)}`, {
      x: rect.x * zoom,
      y: rect.y * zoom,
      width: rect.width * zoom,
      height: Math.min(rect.height, 1800 - rect.y) * zoom
    })
    if (!shot) return { ok: false, message: '截图是空的' }
    return { ok: true, message: '已截取帖子卡片', ...shot, kind: 'image', title: str(rec(embed.json).author_name), pageUrl: url, license: RESTRICTED, rights: 'restricted', page: { siteName: 'X', title: str(rec(embed.json).author_name) } }
  } finally {
    win?.destroy()
  }
}

async function screenshotPage(url: string, device: 'mobile' | 'desktop', fullPage: boolean): Promise<WebMediaFetchResult> {
  if (/^(https?:\/\/)?(www\.|mobile\.)?(x|twitter)\.com\/[^/]+\/status\//i.test(url)) return screenshotTweet(url)
  const first = routeFor(url)
  const once = await within(screenshotOnce(url, device, fullPage, first), 60_000, '截图').catch(
    (error: unknown): WebMediaFetchResult => ({ ok: false, message: `截图失败：${error instanceof Error ? error.message : String(error)}` })
  )
  if (once.ok || !(await effectiveProxy())) return once
  // 代理下打不开（国内站点被代理断开是常见情况）：换直连再截一次
  const second: Route = first === 'proxy' ? 'direct' : 'proxy'
  const retry = await within(screenshotOnce(url, device, fullPage, second), 60_000, '截图').catch(
    (error: unknown): WebMediaFetchResult => ({ ok: false, message: `截图失败：${error instanceof Error ? error.message : String(error)}` })
  )
  if (retry.ok) routeMemo.set(hostOf(url), second)
  return retry.ok ? retry : { ...retry, message: `${once.message}；换${second === 'direct' ? '直连' : '代理'}也失败：${retry.message}` }
}

async function screenshotOnce(url: string, device: 'mobile' | 'desktop', fullPage: boolean, route: Route): Promise<WebMediaFetchResult> {
  let win: BrowserWindow | null = null
  try {
    let failed = ''
    win = await openHiddenPage(async (w) => {
      w.webContents.once('did-fail-load', (_event, code, description, _url, isMainFrame) => {
        if (isMainFrame && code !== -3) failed = `${description}（${code}）`
      })
      await loadWithTimeout(w, url, 20_000)
    }, device, route)
    if (failed) return { ok: false, message: `页面打不开：${failed}` }
    await wait(1500)
    // 页面可能跳转过（新浪 → 手机站、谷歌新闻 → 原文）：清理样式和缩放都在跳转之后、截图之前加
    await win.webContents.insertCSS(CLEAN_CSS).catch(() => undefined)
    await applyZoom(win, device)
    const meta = await runInPage<PageMeta>(win, READ_META)
    if (fullPage && meta?.height) {
      // 整页最多 2 屏（手机）/ 3 屏（电脑）：再长截出来的图在视频里也看不清
      const view = VIEW[device]
      const cssHeight = Math.min(view.h * (device === 'mobile' ? 2 : 3), Math.max(view.h, Math.round(meta.height)))
      win.setContentSize(view.w * view.zoom, cssHeight * view.zoom)
      await wait(900)
    }
    const shot = await captureToFile(win, `${device === 'mobile' ? 'm' : 'd'}_${hashOf(url)}${fullPage ? '_full' : ''}`)
    if (!shot) return { ok: false, message: '截图是空的（页面没渲染出来）' }
    return {
      ok: true,
      message: '已截图',
      ...shot,
      kind: 'image',
      title: meta?.title,
      pageUrl: meta?.href || url,
      license: RESTRICTED,
      rights: 'restricted',
      page: { title: meta?.title, siteName: meta?.siteName, published: meta?.published, description: meta?.description?.slice(0, 200) }
    }
  } catch (error) {
    return { ok: false, message: `截图失败：${error instanceof Error ? error.message : String(error)}` }
  } finally {
    win?.destroy()
  }
}

/** 文章头图（og:image）：新闻配图卡要的就是这张，比截图干净 */
async function ogImage(url: string): Promise<WebMediaFetchResult> {
  const out = await httpGet(url, { timeoutMs: 15_000 })
  let image = ''
  let title = ''
  let site = ''
  if (out.ok) {
    const meta = (prop: string): string =>
      new RegExp(`<meta[^>]+(?:property|name)=["']${prop}["'][^>]+content=["']([^"']+)["']`, 'i').exec(out.text)?.[1] ??
      new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${prop}["']`, 'i').exec(out.text)?.[1] ??
      ''
    image = meta('og:image') || meta('twitter:image')
    title = stripTags(meta('og:title') || /<title>([^<]+)<\/title>/i.exec(out.text)?.[1] || '')
    site = meta('og:site_name')
  }
  if (!image) {
    // 静态 HTML 里没有（前端渲染的站点）：开浏览器读一次
    const shot = await queued(() =>
      within(
        (async () => {
          let win: BrowserWindow | null = null
          try {
            win = await openHiddenPage((w) => loadWithTimeout(w, url, 15_000), 'desktop', routeFor(url))
            await wait(1200)
            return await runInPage<PageMeta>(win, READ_META)
          } finally {
            win?.destroy()
          }
        })(),
        40_000,
        '读头图'
      ).catch(() => null)
    )
    image = shot?.image ?? ''
    title = title || shot?.title || ''
    site = site || shot?.siteName || ''
  }
  if (!image) return { ok: false, message: '这个页面没有头图（og:image），用 mode=screenshot 截图' }
  // 很多站点没给文章配图时 og:image 填的是站点 logo：那不是新闻配图，当作没有
  if (/logo|favicon|default[-_]?(share|og|img|image)|placeholder|apple-touch-icon/i.test(image)) {
    return { ok: false, message: '这个页面的头图只是站点 logo，用 mode=screenshot 截图' }
  }
  const absolute = new URL(image, out.finalUrl || url).toString()
  const file = await downloadFile(absolute, url)
  if (!file.ok) return file
  if (file.path) {
    const size = await imageSize(file.path)
    if (size.width && size.height && (size.width < 360 || size.height < 200)) {
      return { ok: false, message: `头图太小（${size.width}×${size.height}），用 mode=screenshot 截图` }
    }
  }
  return { ...file, title, pageUrl: url, license: RESTRICTED, rights: 'restricted', page: { title, siteName: site } }
}

// ---------------------------------------------------------------------------
// fetch 总入口
// ---------------------------------------------------------------------------

async function imageSize(path: string): Promise<{ width?: number; height?: number }> {
  try {
    const size = nativeImage.createFromPath(path).getSize()
    return size.width ? size : {}
  } catch {
    return {}
  }
}

const GOOGLE_NEWS = /^https?:\/\/news\.google\.com\//i
const googleNewsMemo = new Map<string, string>()

/**
 * 谷歌新闻 RSS 里的文章链接不是 HTTP 跳转，要在浏览器里跑一遍页面脚本才会跳到原文。
 * 直接对它取头图拿到的是谷歌新闻自己的 logo —— 所以先开隐藏窗口等它跳走，拿到原文地址再截图 / 取头图。
 * 调用方负责放进 queued()（这里不再套，避免截图队列里嵌套排队）。
 */
async function resolveGoogleNews(url: string): Promise<string> {
  if (!GOOGLE_NEWS.test(url)) return url
  const memo = googleNewsMemo.get(url)
  if (memo) return memo
  return within(
    (async () => {
      let win: BrowserWindow | null = null
      try {
        win = await openHiddenPage((w) => loadWithTimeout(w, url, 15_000), 'desktop', routeFor(url))
        for (let i = 0; i < 24; i += 1) {
          const now = win.webContents.getURL()
          if (/^https?:/i.test(now) && !GOOGLE_NEWS.test(now) && !/^https?:\/\/(consent|accounts)\.google\./i.test(now)) {
            googleNewsMemo.set(url, now)
            return now
          }
          await wait(500)
        }
        return url
      } finally {
        win?.destroy()
      }
    })(),
    30_000,
    '谷歌新闻跳转'
  ).catch(() => url)
}

export async function fetchWebMedia(req: WebMediaFetchRequest): Promise<WebMediaFetchResult> {
  const started = Date.now()
  /**
   * 只给了 url、没给 candidateId：搜过的候选里有这条就按候选取（知道片长、建议区间、直链）。
   * 2026-10-13 罗斯福那次模型把 archive.org 的详情页地址当 url 传进来，没认出是候选，走了「网页截图」——
   * 想要的三段档案影像变成了三张互相覆盖的手机版网页截图。
   */
  const candidate = req.candidateId ? candidateCache.get(req.candidateId) : candidateForUrl(String(req.url ?? ''))
  if (req.candidateId && !candidate) return { ok: false, message: `候选「${req.candidateId}」已过期或不存在，重新 search_web_media 一次` }
  let url = candidate?.url || String(req.url ?? '').trim()
  if (!/^https?:\/\//i.test(url)) return { ok: false, message: '要给 candidateId，或 http(s) 开头的 url' }
  // 谷歌新闻先跳到原文（截图 / 头图都要原文页面）；跳不过去就按原链接继续，截图窗口自己还会再跟一次
  let articleUrl = ''
  if (GOOGLE_NEWS.test(url) && req.mode !== 'file' && req.mode !== 'video') {
    const real = await queued(() => resolveGoogleNews(url))
    if (real !== url) {
      articleUrl = real
      url = real
    }
  }
  const mode =
    req.mode && req.mode !== 'auto'
      ? req.mode
      : candidate?.kind === 'page'
        ? 'screenshot'
        : candidate?.kind === 'video' && (candidate.source === 'youtube' || candidate.source === 'bilibili')
          ? 'video'
          : candidate
            ? 'file'
            : PLATFORM_VIDEO.test(url) && !/\/status\//.test(url)
              ? 'video'
              : /\.(jpe?g|png|webp|gif|avif|mp4|webm|mov)(?:$|[?#])/i.test(url)
                ? 'file'
                : 'screenshot'
  let result: WebMediaFetchResult
  /**
   * 直链视频（档案馆、维基、图库）：给了区间、或者片子长过 30 秒，就只下一段。
   * 没给区间的长片默认取 20% 处 8 秒 —— 整条下完动辄几百 MB，B-roll 也用不了。
   */
  const directVideo = mode === 'file' && (candidate ? candidate.kind === 'video' : VIDEO_FILE.test(url))
  const knownSec = candidate?.durationSec ?? 0
  const hasSection = typeof req.startSec === 'number' && typeof req.endSec === 'number' && req.endSec > req.startSec
  // 视频段都要过画面体检（黑场 / 色板 / 片尾卡 / 录进去的片尾推荐）：录屏在 chromeYouTubeRecord 里做，下载的在这里做
  if (mode === 'video') {
    if (YOUTUBE_URL.test(url)) {
      // 没给区间：用搜索时按字幕 / 章节 / 热度算好的建议区间（比默认的 20% 处靠谱）
      const auto = typeof req.startSec !== 'number' && typeof req.endSec !== 'number' ? candidate?.sections?.[0] : undefined
      result = await youtubeFetch(url, auto ? auto.fromSec : req.startSec, auto ? auto.toSec : req.endSec, knownSec, candidate?.author ?? '')
    } else {
      // B 站等平台（yt-dlp 只下一段）：知道片长就把区间夹在 UP 主的片尾之前
      const guard = webVideoTailGuardSec(knownSec, 'platform')
      const section = hasSection && knownSec ? planWebVideoSection(knownSec, req.startSec as number, req.endSec as number, guard) : undefined
      result =
        section === null
          ? { ok: false, message: `这条视频只有 ${Math.round(knownSec)} 秒，躲开片尾之后没有能用的画面：换一条` }
          : withSectionNote(
            await cleanDownloadedVideo(await ytDlpDownload(url, section?.fromSec ?? req.startSec, section?.toSec ?? req.endSec), candidate?.author ?? ''),
            section?.notes.join('；') ?? ''
          )
    }
  } else if (directVideo && (hasSection || knownSec > 30)) {
    const from = hasSection ? (req.startSec as number) : Math.round(knownSec * 0.2)
    const to = hasSection ? (req.endSec as number) : from + 8
    // 档案片结尾常是 THE END / 片商卡 / 黑场：知道片长就躲开最后那一截
    const section = planWebVideoSection(knownSec, from, to, webVideoTailGuardSec(knownSec, 'file'))
    if (!section) {
      result = { ok: false, message: `这条视频只有 ${Math.round(knownSec)} 秒，躲开结尾之后没有能用的画面：换一条` }
    } else {
      result = withSectionNote(await cleanDownloadedVideo(await ffmpegSection(url, section.fromSec, section.toSec), candidate?.author ?? ''), section.notes.join('；'))
      if (result.ok && !hasSection) result.message = `${result.message}（没给 fromSec / toSec，默认取了 20% 处 8 秒；先 inspect_web_video 看时间轴再下更准）`
    }
  } else if (mode === 'screenshot') result = await queued(() => screenshotPage(url, req.device ?? 'mobile', Boolean(req.fullPage)))
  else if (mode === 'ogimage') result = await ogImage(url)
  else result = await downloadFile(url, candidate?.pageUrl, req.fileTimeoutMs)
  if (result.ok && result.path) {
    result.mode = mode
    if (result.kind === 'image' && !result.width) Object.assign(result, await imageSize(result.path))
    if (candidate) {
      result.title = result.title || candidate.title
      result.source = WEB_MEDIA_SOURCE_LABEL[candidate.source]
      result.outlet = candidate.outlet || candidate.author
      result.published = candidate.published
      result.pageUrl = articleUrl || candidate.pageUrl
      result.license = candidate.license
      result.rights = candidate.rights
      // 片商名单里的底部水印：下载时已经认出来裁掉了就不再让落轨时裁一次（会裁两遍）
      if (candidate.watermark && !result.overlay?.bottomCut) result.watermark = candidate.watermark
    } else {
      result.source = result.source || (() => { try { return new URL(url).hostname } catch { return url } })()
      result.pageUrl = result.pageUrl || url
      result.license = result.license || RESTRICTED
      result.rights = result.rights || ('restricted' as WebMediaRights)
    }
    // 出处旁注：以后查「这张图哪来的、能不能商用」就看它
    await writeFile(
      `${result.path}.source.json`,
      JSON.stringify(
        { title: result.title, source: result.source, pageUrl: result.pageUrl, author: candidate?.author, license: result.license, rights: result.rights, fetchedAt: new Date().toISOString() },
        null,
        2
      ),
      'utf8'
    ).catch((error: unknown) => {
      // 旁注丢了 = 片尾出处卡 / 来源角标 / 「能不能商用」都按「没有出处」处理，署名信息就没了
      mainCount('webMedia.sourceNoteFailed')
      mainLog('webMedia', 'warn', '出处旁注写不进去，这段素材以后会被当成没有出处', {
        path: result.path,
        detail: error instanceof Error ? error.message : String(error)
      })
    })
    try {
      result.message = `${result.message}（${Math.round(statSync(result.path).size / 1024)} KB）`
    } catch {
      // 读不到大小不影响
    }
  }
  mainCount(result.ok ? 'webMedia.fetch.ok' : 'webMedia.fetch.failed')
  mainLog('webMedia', result.ok ? 'info' : 'warn', '联网素材获取', { mode, url, ok: result.ok, ms: Date.now() - started, message: result.message.slice(0, 200), path: result.path })
  return result
}

/**
 * 读一批素材的出处旁注（fetch 时写在文件旁边的 `<文件>.source.json`）。
 *
 * 片尾出处卡 / 来源角标要知道每段联网素材是哪个频道、哪个图库、什么协议；新入库的素材在工程里记着
 * （asset.webSource），老工程的素材只有这份旁注。只读固定后缀的旁注文件，不读别的路径。
 */
export async function readWebMediaSources(paths: string[]): Promise<Record<string, WebMediaSourceNote>> {
  const out: Record<string, WebMediaSourceNote> = {}
  const unique = [...new Set(paths.filter((item) => typeof item === 'string' && item.length > 0 && item.length < 1024))].slice(0, 300)
  const broken: string[] = []
  await Promise.all(
    unique.map(async (path) => {
      const note = `${path}.source.json`
      try {
        if (!existsSync(note) || statSync(note).size > 64 * 1024) return
        const raw = JSON.parse(await readFile(note, 'utf8')) as Record<string, unknown>
        const text = (key: string): string | undefined => (typeof raw[key] === 'string' && raw[key] ? String(raw[key]).slice(0, 400) : undefined)
        const rights = text('rights')
        out[path] = {
          title: text('title'),
          source: text('source'),
          pageUrl: text('pageUrl'),
          author: text('author'),
          license: text('license'),
          rights: rights === 'free' || rights === 'attribution' || rights === 'restricted' ? rights : undefined
        }
      } catch (error) {
        // 旁注坏了 / 读不了：这一条就按没有出处处理（署名会缺，记下是哪个文件）
        broken.push(`${note}：${error instanceof Error ? error.message.slice(0, 80) : String(error)}`)
      }
    })
  )
  if (broken.length) {
    mainLog('webMedia', 'warn', '有出处旁注读不出来，这些素材按没有出处处理', { 数量: broken.length, 例: broken.slice(0, 3) })
  }
  mainLog('webMedia', 'debug', '读出处旁注', { 请求: unique.length, 读到: Object.keys(out).length })
  return out
}

export async function webMediaStatus(): Promise<WebMediaStatus> {
  const settings = await getWebMediaSettings()
  const found = await findYtDlp()
  const busy = chromeActivity()
  return {
    ytDlp: found ? { found: true, path: found.path, version: found.version } : { found: false },
    proxy: await effectiveProxy(),
    keys: { pexels: Boolean(settings.pexelsKey), pixabay: Boolean(settings.pixabayKey) },
    cookies: cookieSource(settings.ytDlpCookies),
    ...(youtubeBlocked ? { youtubeBlocked } : {}),
    chrome: (await findChrome()) ?? '',
    youtubeReachable: (await youtubeReachable()).ok,
    ...(busy ? { chromeBusy: busy } : {})
  }
}

// ---------------------------------------------------------------------------
// inspect：看一条视频的时间轴（章节 + 带时间的预览帧），挑 fromSec / toSec 用
// ---------------------------------------------------------------------------

const INSPECT_MAX_FRAMES = 24
const round1 = (value: number): number => Math.round(value * 10) / 10

/** 在 [from, to) 里均匀取 n 个时刻（取每一格的中点，避开片头片尾的黑场） */
function evenTimes(from: number, to: number, n: number): number[] {
  const span = Math.max(1, to - from)
  return Array.from({ length: n }, (_, i) => round1(from + (span * (i + 0.5)) / n))
}

/** 一张大图（雪碧图 / 缩略图）裁一格、缩到 240 宽，转成 JPEG base64 */
export function tileOf(bytes: Buffer, crop?: { x: number; y: number; width: number; height: number }): string | null {
  let image = nativeImage.createFromBuffer(bytes)
  if (image.isEmpty()) return null
  if (crop) {
    const size = image.getSize()
    const rect = {
      x: Math.max(0, Math.min(size.width - 1, Math.round(crop.x))),
      y: Math.max(0, Math.min(size.height - 1, Math.round(crop.y))),
      width: Math.round(crop.width),
      height: Math.round(crop.height)
    }
    rect.width = Math.max(1, Math.min(size.width - rect.x, rect.width))
    rect.height = Math.max(1, Math.min(size.height - rect.y, rect.height))
    image = image.crop(rect)
  }
  if (image.getSize().width > 240) image = image.resize({ width: 240, quality: 'good' })
  return image.toJPEG(76).toString('base64')
}

/** 一帧（JPEG base64）缩成 16×9 的 BGRA 像素：比较几帧画面动没动用 */
export function tinyBitmap(data: string): Buffer | null {
  try {
    const image = nativeImage.createFromBuffer(Buffer.from(data, 'base64'))
    if (image.isEmpty()) return null
    const bitmap = image.resize({ width: 16, height: 9 }).toBitmap()
    return bitmap.length >= 16 * 9 * 4 ? bitmap : null
  } catch {
    return null
  }
}

/**
 * nativeImage 只认 PNG / JPEG：YouTube 的预览雪碧图地址是 .jpg，返回的却是 WebP（RIFF…WEBP），
 * 直接裁会得到空图、一张预览帧都出不来。用 ffmpeg 转一下（软件自带的 ffmpeg 有 WebP 解码器）。
 */
async function decodableImage(bytes: Buffer): Promise<Buffer | null> {
  const webp = bytes.length > 12 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP'
  if (!webp) return bytes
  const { ffmpeg } = await resolveBinaries()
  if (!ffmpeg) return null
  const dir = join(webMediaDir(), 'shot')
  await mkdir(dir, { recursive: true })
  const base = join(dir, `sheet_${hashOf(bytes.subarray(0, 8192).toString('base64'))}_${process.pid}`)
  try {
    await writeFile(`${base}.webp`, bytes)
    const run = await runLogged('webmedia:webp', ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', '-i', `${base}.webp`, '-frames:v', '1', '-q:v', '3', `${base}.jpg`], {
      timeoutMs: 20_000,
      failOnNonZero: false
    })
    return run.ok && existsSync(`${base}.jpg`) ? await readFile(`${base}.jpg`) : null
  } finally {
    await rm(`${base}.webp`, { force: true }).catch(() => undefined)
    await rm(`${base}.jpg`, { force: true }).catch(() => undefined)
  }
}

/** 同一次 inspect 里同一张雪碧图只下一次；下载失败记一条日志（同一次 inspect 只记第一张） */
export function sheetLoader(referer?: string): (url: string) => Promise<Buffer | null> {
  const cache = new Map<string, Promise<Buffer | null>>()
  let logged = false
  return (url) => {
    let hit = cache.get(url)
    if (!hit) {
      hit = httpGet(url, { binary: true, timeoutMs: 15_000, maxBytes: 8 * 1024 * 1024, headers: referer ? { Referer: referer } : {} }).then((out) => {
        if (out.ok && out.bytes?.length) return decodableImage(out.bytes)
        if (!logged) {
          logged = true
          mainLog('webMedia', 'warn', '预览雪碧图下载失败', { url: url.slice(0, 160), status: out.status, error: out.error.slice(0, 160), type: out.contentType })
        }
        return null
      })
      cache.set(url, hit)
    }
    return hit
  }
}

/** 从网页源码里取出 `name = {...}` 那段 JSON（花括号配平，跳过字符串里的括号） */
export function extractJsonAfter(html: string, name: string): Rec | null {
  const at = html.indexOf(name)
  if (at < 0) return null
  const start = html.indexOf('{', at + name.length)
  if (start < 0) return null
  let depth = 0
  let inString = false
  for (let i = start; i < html.length; i += 1) {
    const ch = html[i]
    if (inString) {
      if (ch === '\\') i += 1
      else if (ch === '"') inString = false
      continue
    }
    if (ch === '"') inString = true
    else if (ch === '{') depth += 1
    else if (ch === '}') {
      depth -= 1
      if (depth === 0) {
        try {
          return rec(JSON.parse(html.slice(start, i + 1)))
        } catch {
          return null
        }
      }
    }
  }
  return null
}

/** 简介里的时间戳章节：「03:12 入侵波兰」「1:02:03 - 柏林」 */
export function chaptersFromText(text: string, duration: number): WebMediaChapter[] {
  const out: WebMediaChapter[] = []
  for (const line of text.split(/\r?\n/)) {
    const hit = /^\s*[[(（]?((?:\d{1,2}:)?\d{1,2}:\d{2})[\])）]?\s*[-–—:：|]?\s*(.{2,80})$/.exec(line)
    if (!hit) continue
    const startSec = clockSec(hit[1] ?? '')
    if (startSec === undefined || (duration && startSec >= duration)) continue
    out.push({ startSec, title: (hit[2] ?? '').trim() })
  }
  // 至少两条、从小到大才像章节表（单个时间戳多半是正文里提到的）
  if (out.length < 2 || out.some((item, index) => index > 0 && item.startSec <= (out[index - 1]?.startSec ?? 0))) return []
  return withEnds(out, duration)
}

function withEnds(chapters: WebMediaChapter[], duration: number): WebMediaChapter[] {
  return chapters.map((item, index) => ({ ...item, endSec: chapters[index + 1]?.startSec ?? (duration || undefined) }))
}

type InspectCore = Omit<WebMediaInspectResult, 'ok' | 'message'> & { ok?: boolean; message?: string }

/** B 站：章节（视频看点）+ 官方预览雪碧图（每 5 秒左右一帧，不用登录） */
async function inspectBilibili(url: string, n: number, from?: number, to?: number): Promise<InspectCore> {
  const notes: string[] = []
  const bvid = /BV[0-9A-Za-z]{10}/.exec(url)?.[0]
  if (!bvid) return { ok: false, message: '认不出 B 站视频号（BV…）', chapters: [], frames: [], notes }
  const part = Math.max(1, Number(/[?&]p=(\d+)/.exec(url)?.[1] ?? 1))
  const getBili = async (api: string): Promise<Rec> => {
    const res = await httpGet(api, { timeoutMs: 12_000, credentials: true, headers: { Accept: 'application/json', Referer: 'https://www.bilibili.com/' } })
    try {
      return rec(JSON.parse(res.text))
    } catch {
      return {}
    }
  }
  if (!biliWarm) biliWarm = (await httpGet('https://www.bilibili.com/', { timeoutMs: 10_000, credentials: true })).ok
  const view = rec((await getBili(`https://api.bilibili.com/x/web-interface/view?bvid=${bvid}`)).data)
  const pages = arr(view.pages).map(rec)
  const page = pages[part - 1] ?? pages[0]
  const cid = numOr(page?.cid) ?? numOr(view.cid)
  const duration = numOr(page?.duration) ?? numOr(view.duration) ?? 0
  if (!cid) return { ok: false, message: '取不到这条 B 站视频的信息（可能已删除或需要登录）', chapters: [], frames: [], notes }
  if (pages.length > 1) notes.push(`这是多 P 视频（共 ${pages.length} P），现在看的是第 ${part} P「${str(page?.part)}」；换 P 在地址后加 ?p=N`)
  const player = rec((await getBili(`https://api.bilibili.com/x/player/wbi/v2?bvid=${bvid}&cid=${cid}`)).data)
  const chapters = arr(player.view_points)
    .map(rec)
    .map((item): WebMediaChapter => ({ startSec: numOr(item.from) ?? 0, endSec: numOr(item.to), title: stripTags(str(item.content)) }))
    .filter((item) => item.title)
  const shot = rec((await getBili(`https://api.bilibili.com/x/player/videoshot?bvid=${bvid}&cid=${cid}&index=1`)).data)
  const sheets = arr(shot.image).map((item) => str(item).replace(/^\/\//, 'https://'))
  const index = arr(shot.index).map((item) => numOr(item) ?? 0)
  const cols = numOr(shot.img_x_len) ?? 10
  const rows = numOr(shot.img_y_len) ?? 10
  const tileW = numOr(shot.img_x_size) ?? 160
  const tileH = numOr(shot.img_y_size) ?? 90
  const frames: WebMediaInspectResult['frames'] = []
  if (sheets.length && index.length > 1) {
    // index[0] 和 index[1] 都是 0 时，第 k 格对应 index[k+1]（第一项是占位）
    const offset = index[0] === 0 && index[1] === 0 ? 1 : 0
    const times = index.slice(offset)
    const capacity = Math.min(times.length, sheets.length * cols * rows)
    const load = sheetLoader('https://www.bilibili.com/')
    for (const t of evenTimes(from ?? 0, to ?? duration, n)) {
      let k = 0
      while (k + 1 < capacity && (times[k + 1] ?? Infinity) <= t) k += 1
      const sheetUrl = sheets[Math.floor(k / (cols * rows))]
      if (!sheetUrl) continue
      const bytes = await load(sheetUrl)
      if (!bytes) continue
      const pos = k % (cols * rows)
      const data = tileOf(bytes, { x: (pos % cols) * tileW, y: Math.floor(pos / cols) * tileH, width: tileW, height: tileH })
      if (data) frames.push({ t: times[k] ?? t, data })
    }
  } else notes.push('这条视频没有官方预览帧')
  return {
    title: stripTags(str(view.title)),
    durationSec: duration,
    source: `B站 @${str(rec(view.owner).name)}`,
    pageUrl: `https://www.bilibili.com/video/${bvid}${part > 1 ? `?p=${part}` : ''}`,
    chapters: chapters.length ? chapters : chaptersFromText(str(view.desc), duration),
    frames,
    notes
  }
}

/** Internet Archive：派生的缩略图（按秒命名）；需要更密时直接用 ffmpeg 从视频里抽 */
async function inspectArchive(url: string, n: number, from?: number, to?: number): Promise<InspectCore> {
  const notes: string[] = []
  const id = /archive\.org\/(?:details|download|embed)\/([^/?#]+)/.exec(url)?.[1]
  if (!id) return { ok: false, message: '认不出档案馆条目号', chapters: [], frames: [], notes }
  const meta = await archiveMeta(decodeURIComponent(id))
  const file = meta ? archiveVideoFile(meta) : null
  if (!meta || !file) return { ok: false, message: '这个条目里没有视频文件', chapters: [], frames: [], notes }
  const duration = archiveLength(file)
  const fileUrl = `https://archive.org/download/${encodeURIComponent(meta.id)}/${file.name.split('/').map(encodeURIComponent).join('/')}`
  const thumbs = meta.files
    .map((item) => ({ name: item.name, t: Number(/\.thumbs\/.*_(\d+)\.jpg$/i.exec(item.name)?.[1] ?? NaN) }))
    .filter((item) => Number.isFinite(item.t))
    .sort((a, b) => a.t - b.t)
  const wanted = evenTimes(from ?? 0, to ?? duration, n)
  const spacing = thumbs.length > 1 ? (thumbs[thumbs.length - 1]!.t - thumbs[0]!.t) / (thumbs.length - 1) : Infinity
  const frames: WebMediaInspectResult['frames'] = []
  // 派生缩略图够密（相邻两张不超过想要的间隔）就用它；不够密就从视频里现抽
  if (thumbs.length && spacing <= Math.max(5, (wanted[1] ?? 0) - (wanted[0] ?? 0)) * 1.5) {
    const load = sheetLoader()
    const used = new Set<string>()
    for (const t of wanted) {
      const near = thumbs.reduce((best, item) => (Math.abs(item.t - t) < Math.abs(best.t - t) ? item : best), thumbs[0]!)
      if (used.has(near.name)) continue
      used.add(near.name)
      const bytes = await load(`https://archive.org/download/${encodeURIComponent(meta.id)}/${near.name.split('/').map(encodeURIComponent).join('/')}`)
      const data = bytes ? tileOf(bytes) : null
      if (data) frames.push({ t: near.t, data })
    }
  } else {
    frames.push(...(await ffmpegFrames(fileUrl, wanted)))
    if (!frames.length) notes.push('预览帧没抽出来（档案馆连接慢，可以缩小 fromSec–toSec 再看）')
  }
  const { license } = archiveRights(meta.license)
  return {
    title: `${meta.title}${meta.year ? `（${meta.year}）` : ''}`,
    durationSec: duration,
    source: `Internet Archive · ${license}`,
    pageUrl: `https://archive.org/details/${encodeURIComponent(meta.id)}`,
    chapters: [],
    frames,
    notes
  }
}

/** 直接从视频（直链）里抽几帧：每帧一次输入端跳转，只读那一点数据 */
async function ffmpegFrames(url: string, times: number[]): Promise<WebMediaInspectResult['frames']> {
  const { ffmpeg } = await resolveBinaries()
  if (!ffmpeg) return []
  const proxy = await ffmpegProxyArgs(url)
  const dir = join(webMediaDir(), 'shot')
  await mkdir(dir, { recursive: true })
  const one = async (t: number): Promise<{ t: number; data: string } | null> => {
    const out = join(dir, `probe_${hashOf(url)}_${Math.round(t * 10)}.jpg`)
    const run = await runLogged(
      'webmedia:frame',
      ffmpeg,
      ['-hide_banner', '-loglevel', 'error', '-y', ...proxy, '-ss', t.toFixed(2), '-i', url, '-frames:v', '1', '-vf', 'scale=240:-2', '-q:v', '5', out],
      { timeoutMs: 25_000, failOnNonZero: false }
    )
    if (!run.ok || !existsSync(out)) return null
    try {
      const bytes = await readFile(out)
      await rm(out, { force: true })
      return { t, data: bytes.toString('base64') }
    } catch {
      return null
    }
  }
  /**
   * 4 个一组并发（一次全开会被档案馆限速），总共最多 55 秒：到点就把已经抽到的交回去。
   * 以前一帧最多等 40 秒、16 帧排满四组，慢网上整个 inspect 撞上 90 秒超时，一帧都拿不回来。
   */
  const deadline = Date.now() + 55_000
  const frames: WebMediaInspectResult['frames'] = []
  for (let i = 0; i < times.length && Date.now() < deadline; i += 4) {
    const batch = await Promise.all(times.slice(i, i + 4).map((t) => within(one(t), Math.max(5_000, deadline - Date.now()), '抽帧').catch(() => null)))
    for (const item of batch) if (item) frames.push(item)
  }
  return frames
}

/** 匿名打开 YouTube 观看页被要求登录过（LOGIN_REQUIRED）：之后直接用 Chrome 读，不再白等这一趟 */
let youtubeAnonLogin = false

/**
 * YouTube：读观看页里的 ytInitialPlayerResponse / ytInitialData —— 章节、简介里的时间戳、官方预览雪碧图（storyboard）。
 *
 * 先匿名打开（快、不占屏幕）；被要求登录验证（代理出口 IP 被判成机器人时只给 LOGIN_REQUIRED，没有时长和预览图）
 * 就用用户登录着的 Chrome 打开「查看网页源代码」整页复制回来 —— 那是登录状态下的页面数据，章节还是用户语言的。
 * 预览雪碧图的地址带签名，匿名就能下。
 */
async function inspectYouTube(url: string, n: number, from?: number, to?: number): Promise<InspectCore> {
  const notes: string[] = []
  const vid = youtubeIdOf(url)
  if (!vid) return { ok: false, message: '认不出 YouTube 视频号', chapters: [], frames: [], notes }
  const usable = (html: string): boolean => {
    const player = extractJsonAfter(html, 'ytInitialPlayerResponse')
    return str(rec(player?.playabilityStatus).status) === 'OK' && Boolean(str(rec(rec(player?.storyboards).playerStoryboardSpecRenderer).spec))
  }
  let html = ''
  let fallback = ''
  if (!youtubeAnonLogin) {
    const page = await httpGet(`https://www.youtube.com/watch?v=${vid}&hl=zh-CN`, { timeoutMs: 20_000 })
    if (page.ok && usable(page.text)) html = page.text
    else if (page.ok) {
      fallback = page.text
      const status = str(rec(extractJsonAfter(page.text, 'ytInitialPlayerResponse')?.playabilityStatus).status)
      if (/LOGIN_REQUIRED/.test(status)) youtubeAnonLogin = true
    } else notes.push(`匿名打开观看页失败：${page.error.slice(0, 80)}`)
  }
  if (!html && (await findChrome())) {
    const source = await chromePageSource(`https://www.youtube.com/watch?v=${vid}`, 'ytInitialPlayerResponse')
    if (source.ok) html = source.html
    else notes.push(`用 Chrome 读观看页失败：${source.message}`)
  }
  html = html || fallback
  if (!html) return { ok: false, message: `打不开 YouTube 观看页（${notes.join('；') || '网络？'}）`, chapters: [], frames: [], notes }
  const player = extractJsonAfter(html, 'ytInitialPlayerResponse')
  const details = rec(player?.videoDetails)
  const duration = Number(str(details.lengthSeconds)) || 0
  const status = str(rec(player?.playabilityStatus).status)
  if (status && status !== 'OK') notes.push(`YouTube 给的播放状态是 ${status}（要登录 / 会员 / 地区限制）：录屏前先换一条`)
  // 章节：进度条上的章节标记 → 简介时间戳
  const chapters: WebMediaChapter[] = []
  for (const hit of html.matchAll(/"chapterRenderer":\{"title":\{"simpleText":"((?:[^"\\]|\\.)*)"\},"timeRangeStartMillis":(\d+)/g)) {
    let title = hit[1] ?? ''
    try {
      title = JSON.parse(`"${title}"`) as string
    } catch {
      // 保持原样
    }
    chapters.push({ startSec: Math.round(Number(hit[2]) / 100) / 10, title })
  }
  const unique = chapters.filter((item, index) => chapters.findIndex((other) => other.startSec === item.startSec) === index)
  const finalChapters = unique.length >= 2 ? withEnds(unique, duration) : chaptersFromText(str(details.shortDescription), duration)
  // 预览雪碧图：spec = 基础地址|档位0|档位1|…，每档 宽#高#张数#列#行#间隔毫秒#名字#签名
  const frames: WebMediaInspectResult['frames'] = []
  const spec = str(rec(rec(player?.storyboards).playerStoryboardSpecRenderer).spec)
  if (spec && duration) {
    const [base, ...levels] = spec.split('|')
    const levelIndex = levels.length - 1
    const parts = (levels[levelIndex] ?? '').split('#')
    const [w, h, count, cols, rows, interval] = parts.slice(0, 6).map(Number)
    const name = parts[6] ?? ''
    const sigh = parts[7] ?? ''
    if (base && w && h && count && cols && rows) {
      const perSheet = cols * rows
      const step = interval > 0 ? interval / 1000 : duration / count
      const load = sheetLoader('https://www.youtube.com/')
      for (const t of evenTimes(from ?? 0, to ?? duration, n)) {
        const k = Math.max(0, Math.min(count - 1, Math.floor(t / step)))
        const sheet = Math.floor(k / perSheet)
        const sheetUrl = `${base.replace('$L', String(levelIndex)).replace('$N', name.replace('$M', String(sheet)))}&sigh=${sigh}`
        const bytes = await load(sheetUrl)
        if (!bytes) continue
        const pos = k % perSheet
        const data = tileOf(bytes, { x: (pos % cols) * w, y: Math.floor(pos / cols) * h, width: w, height: h })
        if (data) frames.push({ t: round1(k * step), data })
      }
    }
  }
  if (!frames.length) notes.push('拿不到 YouTube 的预览帧（页面没给 storyboard，通常是要求登录验证）')
  // 回看热度（most replayed）：观众反复拖回去看的地方，通常是全片最有看头的画面
  const peaks = heatPeaks(parseWatchPage(html, vid)?.heat ?? [], duration)
    .slice(0, 5)
    .map((point) => round1(point.start))
  return {
    title: str(details.title),
    durationSec: duration,
    source: `YouTube · ${str(details.author)}`,
    pageUrl: `https://www.youtube.com/watch?v=${vid}`,
    chapters: finalChapters,
    frames,
    notes,
    ...(peaks.length ? { heatPeaks: peaks } : {})
  }
}

/** 其它网站：交给 yt-dlp 读信息（标题、时长、章节）；直链视频再用 ffmpeg 抽帧 */
async function inspectGeneric(url: string, n: number, from?: number, to?: number): Promise<InspectCore> {
  const notes: string[] = []
  if (VIDEO_FILE.test(url)) {
    const { ffprobe } = await resolveBinaries()
    let duration = 0
    if (ffprobe) {
      const probe = await runLogged('webmedia:probe', ffprobe, ['-v', 'error', ...(await ffmpegProxyArgs(url)), '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', url], {
        timeoutMs: 30_000,
        failOnNonZero: false
      })
      duration = Number(probe.stdout.trim()) || 0
    }
    if (!duration) return { ok: false, message: '读不到这个视频文件的时长（地址失效或连不上）', chapters: [], frames: [], notes }
    return { durationSec: duration, pageUrl: url, chapters: [], frames: await ffmpegFrames(url, evenTimes(from ?? 0, to ?? duration, n)), notes }
  }
  const bin = await findYtDlp()
  if (!bin) return { ok: false, message: '这个网站要用 yt-dlp 读信息：先 web_media_setup action=install_ytdlp', chapters: [], frames: [], notes }
  const settings = await getWebMediaSettings()
  const run = await runYtDlp(bin.path, url, (route) => [...YTDLP_BASE, '--no-playlist', '-J', ...route.args, ...cookieArgs(settings.ytDlpCookies), url], {
    timeoutMs: 60_000,
    data: { url, inspect: true },
    retryOnTimeout: true
  })
  if (!run.ok) return { ok: false, message: `读不到视频信息：${run.errorText}`, chapters: [], frames: [], notes }
  let info: Rec
  try {
    info = rec(JSON.parse(run.stdout))
  } catch {
    return { ok: false, message: 'yt-dlp 返回的不是 JSON', chapters: [], frames: [], notes }
  }
  const duration = numOr(info.duration) ?? 0
  const chapters = arr(info.chapters)
    .map(rec)
    .map((item): WebMediaChapter => ({ startSec: numOr(item.start_time) ?? 0, endSec: numOr(item.end_time), title: str(item.title) }))
  notes.push('这个网站没有官方预览帧：看章节和时长挑，或者下一小段回来看')
  return {
    title: str(info.title),
    durationSec: duration,
    source: `${str(info.extractor_key)} · ${str(info.uploader) || str(info.channel)}`,
    pageUrl: str(info.webpage_url) || url,
    chapters: chapters.length ? chapters : chaptersFromText(str(info.description), duration),
    frames: [],
    notes
  }
}

export async function inspectWebMedia(req: WebMediaInspectRequest): Promise<WebMediaInspectResult> {
  const started = Date.now()
  const candidate = req.candidateId ? candidateCache.get(req.candidateId) : undefined
  if (req.candidateId && !candidate) {
    return { ok: false, message: `候选「${req.candidateId}」已过期或不存在，重新 search_web_media 一次`, chapters: [], frames: [], notes: [] }
  }
  const url = candidate?.pageUrl || candidate?.url || String(req.url ?? '').trim()
  if (!/^https?:\/\//i.test(url)) return { ok: false, message: '要给 candidateId，或 http(s) 开头的视频地址', chapters: [], frames: [], notes: [] }
  const n = Math.max(4, Math.min(INSPECT_MAX_FRAMES, Math.round(req.frames ?? 16)))
  const from = typeof req.fromSec === 'number' && req.fromSec >= 0 ? req.fromSec : undefined
  const to = typeof req.toSec === 'number' && (from === undefined || req.toSec > from) ? req.toSec : undefined
  const run = async (): Promise<InspectCore> => {
    if (/bilibili\.com\/video|b23\.tv/i.test(url)) return inspectBilibili(url, n, from, to)
    if (/archive\.org\/(details|download|embed)\//i.test(url)) return inspectArchive(url, n, from, to)
    if (YOUTUBE_URL.test(url)) return inspectYouTube(url, n, from, to)
    // 维基 / 图库的视频候选：直链文件
    if (candidate?.kind === 'video' && VIDEO_FILE.test(candidate.url)) return inspectGeneric(candidate.url, n, from, to)
    return inspectGeneric(url, n, from, to)
  }
  /**
   * 给了关键词的 YouTube 视频：同时读字幕、按字幕 / 章节 / 回看热度算建议区间（youtubeProbe.inspectSections）。
   * 和看时间轴并行跑、最多 45 秒，整个 inspect 仍在 90 秒内（渲染进程那边的超时是 90 秒）。
   */
  const vid = YOUTUBE_URL.test(url) ? youtubeIdOf(url) : ''
  const wantSections = Boolean(vid) && Boolean(req.keywords?.length || req.strongKeywords?.length)
  const sectionsWork = wantSections
    ? within(inspectSections(vid, probeKeywords([], req.keywords ?? [], req.strongKeywords ?? []), candidate?.moments), 45_000, '读字幕算区间').catch(
      (error: unknown) => ({ sections: [], heatPeaks: [], captionHits: [], notes: [`读字幕没成：${error instanceof Error ? error.message : String(error)}`] })
    )
    : Promise.resolve(null)
  let core: InspectCore
  try {
    core = await within(run(), 90_000, '看视频时间轴')
  } catch (error) {
    core = { ok: false, message: `看视频时间轴失败：${error instanceof Error ? error.message : String(error)}`, chapters: [], frames: [], notes: [] }
  }
  const extra = await sectionsWork
  if (extra) {
    if (extra.sections.length) core.sections = extra.sections
    if (extra.captionHits.length) core.captionHits = extra.captionHits
    if (!core.heatPeaks?.length && extra.heatPeaks.length) core.heatPeaks = extra.heatPeaks
    core.notes.push(...extra.notes)
  }
  const durationSec = core.durationSec ?? candidate?.durationSec
  const result: WebMediaInspectResult = {
    ok: core.ok !== false && Boolean(core.frames.length || core.chapters.length || durationSec),
    message:
      core.message ??
      `${core.title ? `「${core.title.slice(0, 40)}」` : ''}时长 ${durationSec ? `${Math.round(durationSec)} 秒` : '未知'}，章节 ${core.chapters.length} 个，预览帧 ${core.frames.length} 张`,
    title: core.title || candidate?.title,
    durationSec,
    source: core.source || (candidate ? WEB_MEDIA_SOURCE_LABEL[candidate.source] : undefined),
    pageUrl: core.pageUrl || url,
    chapters: core.chapters.slice(0, 60),
    frames: core.frames,
    notes: core.notes,
    ...(core.sections?.length ? { sections: core.sections } : {}),
    ...(core.heatPeaks?.length ? { heatPeaks: core.heatPeaks } : {}),
    ...(core.captionHits?.length ? { captionHits: core.captionHits } : {})
  }
  mainLog('webMedia', result.ok ? 'info' : 'warn', '看视频时间轴', {
    url,
    ok: result.ok,
    ms: Date.now() - started,
    章节: result.chapters.length,
    帧: result.frames.length,
    ...(result.sections ? { 建议区间: result.sections.map((item) => `${item.fromSec}-${item.toSec}`) } : {}),
    说明: result.notes
  })
  return result
}
