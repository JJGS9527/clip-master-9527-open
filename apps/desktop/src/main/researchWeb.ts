/**
 * 写稿查资料的第二批来源（主进程）：通用网页、公众号文章、书、以及两个补充文献库。
 * 由 research.ts 的 `searchResearch` 按 kinds 调用；类型见 shared/research.ts。
 *
 * ## 为什么要加
 *
 * 第一批（维基 / OpenAlex / arXiv / 新闻 RSS）对中文写稿有个大缺口：**国内的一手解读几乎都不在里面**。
 * 一个健康 / 财经 / 科技话题，最有信息量的往往是知乎长答、公众号解读、门户的专题报道、机构官网的数据页，
 * 以前这一类只能「用新闻 RSS 兜一下」—— 于是模型拿不到料，只能凭记忆写。
 *
 * ## 用了哪些入口（都不要 key，2026-10 在国内网络下实测过）
 *
 * | 类别 | 入口 | 备注 |
 * |---|---|---|
 * | 网页 | 360 搜索结果页 | 国内直连可用，结果块里 `data-mdurl` 就是原文地址（不用再跳转） |
 * | 网页 | 必应 `format=rss` | 英文结果好；中文关键词有时回一页不相关的东西 —— 下面按关键词命中筛掉 |
 * | 网页 | DuckDuckGo HTML 版 | 英文补充；国内时通时不通，失败不影响别的 |
 * | 公众号 | 搜狗微信搜索 | 结果是跳转链接，按它页面上的同一套规则（k / h 参数 + 同一会话的 cookie）换成 mp.weixin.qq.com 原文地址 |
 * | 书 | Open Library 书目 + 扫描书**全文检索** | 全文检索给的是书里命中关键词的**原文片段 + 页码**，这是「引用书」最需要的东西 |
 * | 书（中文） | 360 搜索限定 book.douban.com | 豆瓣没有开放接口；站内结果给书名、作者、出版社、评分 |
 * | 文献 | Semantic Scholar | 每篇带一句话 TLDR；匿名额度是全网共用的，经常 429，失败就算了 |
 * | 文献 | Europe PMC | 生物医学文献（含 PubMed），带**研究类型**（Meta 分析 / 随机对照 / 综述…），讲健康话题时比被引次数更重要 |
 *
 * 试过但没接：百度（直接回安全验证页）、百度百科（403）、Google Books（匿名额度天天被用光）、
 * GDELT 新闻库（单次 10 秒以上、每 5 秒限 1 次）。
 *
 * ## 借鉴
 *
 * 「多个引擎合并 → 去重 → 按相关度筛 → 读正文」这条路是 GPT Researcher / Perplexica / SearXNG 这类开源项目的共同做法；
 * 这里只借思路，代码是按本项目已有的 httpGet（代理 / 直连线路记忆）和相关度口径（queryTerms / relevanceOf）写的。
 */
import { httpGet, queryTerms, relevanceOf, stripTags, type Rec } from './webMedia'
import { mainLog } from './fileLog'
import type { ResearchItem } from '../shared/research'

const rec = (value: unknown): Rec => (value && typeof value === 'object' ? (value as Rec) : {})
const arr = (value: unknown): unknown[] => (Array.isArray(value) ? value : [])
const str = (value: unknown): string => (typeof value === 'string' ? value : typeof value === 'number' ? String(value) : '')
const numOr = (value: unknown): number | undefined => (typeof value === 'number' && Number.isFinite(value) ? value : undefined)
const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))
const cut = (text: string, max: number): string => (text.length > max ? `${text.slice(0, max)}…` : text)

/** stripTags 只解了最常见的几个实体；搜狗 / 360 的标题里还有「&ldquo;看&rdquo;」「&mdash;」这类 */
const NAMED: Record<string, string> = { ldquo: '“', rdquo: '”', lsquo: '‘', rsquo: '’', mdash: '—', ndash: '–', hellip: '…', middot: '·', times: '×', laquo: '«', raquo: '»', bull: '•', yen: '¥' }
const squash = (text: string): string => text.replace(/&([a-z]+);/gi, (whole, name: string) => NAMED[name.toLowerCase()] ?? whole).replace(/\s+/g, ' ').trim()

const UA_API = 'ClipMaster9527/1.0 (desktop video editor; script research)'

async function getJson(url: string, timeoutMs = 15_000): Promise<{ ok: boolean; status: number; json: unknown; error: string }> {
  const out = await httpGet(url, { headers: { Accept: 'application/json', 'User-Agent': UA_API }, timeoutMs })
  if (!out.ok) return { ok: false, status: out.status, json: null, error: out.error }
  try {
    return { ok: true, status: out.status, json: JSON.parse(out.text), error: '' }
  } catch {
    return { ok: false, status: out.status, json: null, error: '返回的不是 JSON（可能被网关拦了）' }
  }
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return ''
  }
}

/** 网站首页（路径为空、只有 ?home / index.html 这类） */
function isHomepage(url: string): boolean {
  try {
    const parsed = new URL(url)
    return /^\/?(?:index\.(?:html?|php|shtml))?$/i.test(parsed.pathname) && (!parsed.search || /^\?(?:home|index)?$/i.test(parsed.search))
  } catch {
    return false
  }
}

/** 「2026年4月28日」「2026-04-28」「2026/4/28」→ 2026-04-28；认不出返回 undefined */
export function isoDateOf(text: string): string | undefined {
  const hit = /(\d{4})\s*[年/.-]\s*(\d{1,2})\s*[月/.-]\s*(\d{1,2})/.exec(text)
  if (!hit) return undefined
  const [y, m, d] = [Number(hit[1]), Number(hit[2]), Number(hit[3])]
  if (y < 1900 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return undefined
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

/**
 * 按关键词命中筛一遍（和文献那边同一套口径）：一个关键词都没命中的去掉。
 *
 * 对题的不到两条时不筛 —— 说明是词形对不上（简繁、同义词），不是结果都不对题；
 * 原样返回，由模型看标题判断。
 */
/**
 * 写稿查资料时几乎每个问题都会带的泛词（研究、效果、影响、风险…）：它们命中不说明对题。
 * 实测「间歇性断食 减肥 效果 研究」能把一篇讲「间歇导尿的临床效果」的护理论文算成对题 —— 靠的就是「效果」「研究」两个泛词。
 * 相关度只按主题词算；一个主题词都没有（整句都是泛词）时才退回全部词。
 */
const GENERIC_TERMS = new Set([
  '研究', '效果', '影响', '作用', '分析', '数据', '统计', '报告', '最新', '方法', '问题', '原因', '风险', '进展', '现状', '机制', '原理',
  '结果', '发现', '案例', '是否', '如何', '真的', '为什', '什么', '怎么', '多少', '哪些', '副作', '证据', '历史', '介绍', '评价', '争议',
  '副作用', '为什么', '怎么样', '有没有', '好不好',
  'study', 'studies', 'effect', 'effects', 'research', 'analysis', 'review', 'data', 'latest', 'new', 'evidence', 'risk', 'risks', 'impact', 'trial', 'trials'
])

export function coreTerms(query: string): string[] {
  const terms = queryTerms(query)
  const core = terms.filter((term) => !GENERIC_TERMS.has(term))
  return core.length ? core : terms
}

export function keepRelevant(list: ResearchItem[], query: string): ResearchItem[] {
  const terms = coreTerms(query)
  if (!terms.length) return list
  const scored = list.map((item) => ({
    item,
    score: relevanceOf({ title: `${item.title} ${item.summary ?? ''} ${(item.excerpts ?? []).join(' ')}`, author: item.authors, outlet: item.source } as never, terms).score
  }))
  const relevant = scored.filter((entry) => entry.score > 0)
  const pool = relevant.length >= 2 ? relevant : scored
  return pool.sort((a, b) => b.score - a.score).map((entry) => entry.item)
}

// ---------------------------------------------------------------------------
// 通用网页
// ---------------------------------------------------------------------------

type WebHit = { title: string; url: string; summary: string; published?: string; site?: string; engine: string }

/** 360 搜索结果页：每条是一个 `<li class="res-list">`，标题链接上的 data-mdurl 是原文地址 */
export function parse360(html: string): WebHit[] {
  const out: WebHit[] = []
  for (const block of html.split(/<li class="res-list/).slice(1)) {
    const head = /<h3[^>]*class="res-title[^"]*"[^>]*>\s*<a([^>]*)>([\s\S]*?)<\/a>/i.exec(block)
    if (!head) continue
    const attrs = head[1] ?? ''
    const attr = (name: string): string => stripTags(new RegExp(`${name}="([^"]*)"`, 'i').exec(attrs)?.[1] ?? '')
    const url = attr('data-mdurl') || attr('href')
    if (!/^https?:\/\//i.test(url) || /\/\/(?:www\.)?so\.com\/s\?|hao\.360\.com|360kan\.com/i.test(url)) continue
    const title = squash(stripTags(head[2] ?? ''))
    if (!title) continue
    const summary = squash(
      stripTags(
        /<(?:span|p|div)[^>]*class="[^"]*(?:res-list-summary|res-desc|res-comm-con|mh-detail-desc)[^"]*"[^>]*>([\s\S]*?)<\/(?:span|p|div)>/i.exec(block)?.[1] ?? ''
      )
    )
    const date = /<span class="g-c-gray">([^<]{4,40})/.exec(block)?.[1] ?? ''
    const site = squash(stripTags(/<cite[^>]*>([\s\S]*?)<\/cite>/i.exec(block)?.[1] ?? ''))
    out.push({ title, url, summary, published: isoDateOf(date), site: site || hostOf(url), engine: '360 搜索' })
  }
  return out
}

/** 必应 RSS（web 结果）：item 里是 title / link / description */
export function parseBingRss(xml: string): WebHit[] {
  const out: WebHit[] = []
  for (const hit of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const body = hit[1] ?? ''
    const pick = (tag: string): string => {
      const found = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, 'i').exec(body)
      return found ? stripTags((found[1] ?? '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')) : ''
    }
    const url = pick('link')
    if (!/^https?:\/\//i.test(url)) continue
    out.push({ title: squash(pick('title')), url, summary: squash(pick('description')), site: hostOf(url), engine: '必应' })
  }
  return out
}

/** DuckDuckGo HTML 版：结果链接是 //duckduckgo.com/l/?uddg=<原文地址>，广告块跳过 */
export function parseDuckDuckGo(html: string): WebHit[] {
  const out: WebHit[] = []
  for (const block of html.split(/<div class="result results_links/).slice(1)) {
    if (/result--ad|ad_domain|badge--ad/i.test(block.slice(0, 600))) continue
    const link = /<a[^>]*class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i.exec(block)
    if (!link) continue
    let url = stripTags(link[1] ?? '')
    const uddg = /[?&]uddg=([^&]+)/.exec(url)?.[1]
    if (uddg) {
      try {
        url = decodeURIComponent(uddg)
      } catch {
        continue
      }
    }
    if (url.startsWith('//')) url = `https:${url}`
    if (!/^https?:\/\//i.test(url)) continue
    const snippet = /<a[^>]*class="result__snippet"[^>]*>([\s\S]*?)<\/a>/i.exec(block)?.[1] ?? ''
    out.push({ title: squash(stripTags(link[2] ?? '')), url, summary: squash(stripTags(snippet)), site: hostOf(url), engine: 'DuckDuckGo' })
  }
  return out
}

/**
 * 结果页类入口的节流：同一个站点的请求排队、两次之间留一点间隔；被要求验证码之后歇一阵再用。
 *
 * 实测 360 搜索连着打四五次就会回验证页，搜狗微信更敏感。research_brief 会一次并行查好几个问题，
 * 不排队的话后面几个问题的网页结果全是空的。歇着的那段时间里网页搜索只走必应 / DuckDuckGo。
 */
type Gate = { last: number; gapMs: number; blockedUntil: number; tail: Promise<void> }
const gates = new Map<string, Gate>()

async function throttled<T>(site: string, gapMs: number, job: () => Promise<T>): Promise<T> {
  const gate = gates.get(site) ?? { last: 0, gapMs, blockedUntil: 0, tail: Promise.resolve() }
  gates.set(site, gate)
  if (Date.now() < gate.blockedUntil) {
    throw new Error(`刚被要求过验证码，${Math.ceil((gate.blockedUntil - Date.now()) / 1000)} 秒内先不查这个站`)
  }
  const turn = gate.tail.then(async () => {
    const waitMs = gate.last + gate.gapMs - Date.now()
    if (waitMs > 0) await wait(waitMs)
    gate.last = Date.now()
  })
  gate.tail = turn.catch(() => undefined)
  await turn
  return job()
}

/** 站点回了验证页：这个站歇 cooldownMs */
function blockSite(site: string, cooldownMs: number): void {
  const gate = gates.get(site)
  if (gate) gate.blockedUntil = Date.now() + cooldownMs
}

async function search360(query: string): Promise<WebHit[]> {
  return throttled('so.com', 2000, async () => {
    // 带上 cookie（和浏览器一样第一次拿到、之后带着）：不带 cookie 的连续请求更容易被当成机器人要验证码
    const res = await httpGet(`https://www.so.com/s?q=${encodeURIComponent(query)}`, { timeoutMs: 15_000, credentials: true, headers: { Referer: 'https://www.so.com/' } })
    if (!res.ok) throw new Error(`360 搜索：${res.error.slice(0, 80)}`)
    if (/qcaptcha|安全验证|访问异常/.test(res.text.slice(0, 4000)) && !/res-list/.test(res.text)) {
      blockSite('so.com', 90_000)
      throw new Error('360 搜索要求验证（访问太频繁），这一分半钟先只用必应 / DuckDuckGo')
    }
    return parse360(res.text)
  })
}

async function searchBing(query: string, lang: 'zh' | 'en'): Promise<WebHit[]> {
  const market = lang === 'en' ? '&setlang=en-US&cc=US' : '&setlang=zh-CN&mkt=zh-CN'
  const res = await httpGet(`https://www.bing.com/search?q=${encodeURIComponent(query)}&format=rss&count=20${market}`, { timeoutMs: 15_000 })
  if (!res.ok) throw new Error(`必应：${res.error.slice(0, 80)}`)
  return parseBingRss(res.text)
}

async function searchDuckDuckGo(query: string, lang: 'zh' | 'en'): Promise<WebHit[]> {
  const res = await httpGet(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}&kl=${lang === 'en' ? 'us-en' : 'cn-zh'}`, { timeoutMs: 12_000 })
  if (!res.ok) throw new Error(`DuckDuckGo：${res.error.slice(0, 80)}`)
  return parseDuckDuckGo(res.text)
}

/** 机构 / 官方来源：统计口径的数字优先用它们 */
const OFFICIAL_HOST = /(?:^|\.)(?:gov\.cn|gov|edu\.cn|edu|ac\.cn|who\.int|un\.org|worldbank\.org|imf\.org|oecd\.org|stats\.gov\.cn|pbc\.gov\.cn|nature\.com|science\.org|thelancet\.com|bmj\.com|nejm\.org|cdc\.gov|nih\.gov)$/i

/** 内容农场 / 问答聚合：信息量低、经常是转述的转述，排到后面 */
const LOW_HOST = /(?:^|\.)(?:jingyan\.baidu\.com|zhidao\.baidu\.com|wenwen\.sogou\.com|wenku\.baidu\.com|doc88\.com|docin\.com|360doc\.com|book118\.com|sohu\.com\/a\/\d+_\d+$)/i

/**
 * 通用网页搜索：几个引擎并行，合并去重、按关键词命中筛、轮流取（别让一个引擎占满）。
 * official=true（统计口径）时机构官网排前面。
 */
export async function webSearch(
  query: string,
  limit: number,
  lang: 'zh' | 'en',
  options: { official?: boolean } = {}
): Promise<{ items: ResearchItem[]; engines: Array<{ name: string; ok: boolean; count: number; message?: string }> }> {
  const engines: Array<{ name: string; job: () => Promise<WebHit[]> }> =
    lang === 'en'
      ? [
        { name: '必应', job: () => searchBing(query, 'en') },
        { name: 'DuckDuckGo', job: () => searchDuckDuckGo(query, 'en') },
        { name: '360 搜索', job: () => search360(query) }
      ]
      : [
        { name: '360 搜索', job: () => search360(query) },
        { name: '必应', job: () => searchBing(query, 'zh') },
        { name: 'DuckDuckGo', job: () => searchDuckDuckGo(query, 'zh') }
      ]
  const reports: Array<{ name: string; ok: boolean; count: number; message?: string }> = []
  const lists = await Promise.all(
    engines.map(async (engine) => {
      try {
        const list = await engine.job()
        reports.push({ name: engine.name, ok: true, count: list.length })
        return list
      } catch (error) {
        reports.push({ name: engine.name, ok: false, count: 0, message: error instanceof Error ? error.message : String(error) })
        return [] as WebHit[]
      }
    })
  )
  const seen = new Set<string>()
  const merged: ResearchItem[] = []
  const toItem = (hit: WebHit): ResearchItem => ({
    kind: 'web',
    title: hit.title,
    url: hit.url,
    source: hit.site || hostOf(hit.url) || '网页',
    ...(hit.published ? { published: hit.published } : {}),
    ...(hit.summary ? { summary: cut(hit.summary, 320) } : {}),
    engine: hit.engine
  })
  // 轮流取：360 第 1 条、必应第 1 条、DDG 第 1 条、360 第 2 条……
  for (let round = 0; lists.some((list) => list.length > round); round += 1) {
    for (const list of lists) {
      const hit = list[round]
      if (!hit) continue
      // 网站首页不是资料（必应常把「中国政府网」首页排进来）
      if (isHomepage(hit.url)) continue
      const key = hit.url.replace(/[?#].*$/, '').replace(/\/$/, '').toLowerCase()
      if (seen.has(key)) continue
      seen.add(key)
      merged.push(toItem(hit))
    }
  }
  let items = keepRelevant(merged, query)
  const terms = coreTerms(query)
  const hostRank = (item: ResearchItem): number => {
    const host = hostOf(item.url)
    // 官方来源只在确实对题（标题里至少命中两个关键词）时才往前提，不然会把沾一个词的机构页顶到第一
    if (options.official && OFFICIAL_HOST.test(host) && terms.filter((term) => item.title.toLowerCase().includes(term)).length >= Math.min(2, terms.length)) return -1
    if (LOW_HOST.test(host) || LOW_HOST.test(item.url)) return 1
    return 0
  }
  // 稳定排序：只在「官方 / 普通 / 低质」三档之间挪，档内保持相关度顺序
  items = items.map((item, index) => ({ item, index })).sort((a, b) => hostRank(a.item) - hostRank(b.item) || a.index - b.index).map((entry) => entry.item)
  return { items: items.slice(0, limit), engines: reports }
}

// ---------------------------------------------------------------------------
// 公众号（搜狗微信）
// ---------------------------------------------------------------------------

type WechatHit = { title: string; link: string; summary: string; account: string; published?: string }

export function parseSogouWeixin(html: string): WechatHit[] {
  const out: WechatHit[] = []
  for (const block of html.split(/<li id="sogou_vr_11002601_box_/).slice(1)) {
    const head = /<h3>\s*<a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i.exec(block)
    if (!head) continue
    const link = stripTags(head[1] ?? '')
    const title = squash(stripTags((head[2] ?? '').replace(/<!--[\s\S]*?-->/g, '')))
    if (!title || !link) continue
    const summary = squash(stripTags((/<p class="txt-info"[^>]*>([\s\S]*?)<\/p>/i.exec(block)?.[1] ?? '').replace(/<!--[\s\S]*?-->/g, '')))
    const account = squash(stripTags(/<span class="all-time-y2">([\s\S]*?)<\/span>/i.exec(block)?.[1] ?? /<a[^>]*class="account"[^>]*>([\s\S]*?)<\/a>/i.exec(block)?.[1] ?? ''))
    const unix = Number(/timeConvert\('(\d{9,11})'\)/.exec(block)?.[1] ?? 0)
    out.push({
      title,
      link: link.startsWith('/') ? `https://weixin.sogou.com${link}` : link,
      summary,
      account,
      ...(unix > 0 ? { published: new Date(unix * 1000).toISOString().slice(0, 10) } : {})
    })
  }
  return out
}

/**
 * 搜狗的跳转链接 → 公众号原文地址。
 *
 * 结果页上的脚本在点击时给链接补两个参数：k = 1–100 的随机数，h = url 参数值里第 21+k 个字符；
 * 带着这两个参数（和搜索时拿到的 cookie）请求跳转页，页面里用 `url += '…'` 一段段拼出原文地址。
 * 这里照着做一遍；拼不出来（被要求验证码）就返回空，调用方保留跳转链接（read_article 打开它时浏览器会自己跳）。
 */
async function resolveSogouLink(link: string, referer: string): Promise<string> {
  const at = link.indexOf('url=')
  if (at < 0) return ''
  const k = 1 + Math.floor(Math.random() * 100)
  const h = link.substr(at + 4 + 21 + k, 1)
  const res = await httpGet(`${link}&k=${k}&h=${encodeURIComponent(h)}`, { credentials: true, timeoutMs: 12_000, headers: { Referer: referer } })
  if (!res.ok || /antispider/i.test(res.finalUrl)) return ''
  if (/^https?:\/\/mp\.weixin\.qq\.com\//i.test(res.finalUrl)) return res.finalUrl
  const joined = [...res.text.matchAll(/url\s*\+=\s*'([^']*)'/g)].map((hit) => hit[1] ?? '').join('').replace('@', '')
  return /^https?:\/\/mp\.weixin\.qq\.com\//i.test(joined) ? joined : ''
}

/** 公众号文章：搜狗微信搜索（type=2 是文章），前几条的链接换成原文地址 */
export async function wechatSearch(query: string, limit: number): Promise<ResearchItem[]> {
  const searchUrl = `https://weixin.sogou.com/weixin?type=2&query=${encodeURIComponent(query)}&ie=utf8`
  const res = await throttled('weixin.sogou.com', 2500, () =>
    httpGet(searchUrl, { credentials: true, timeoutMs: 15_000, headers: { Referer: 'https://weixin.sogou.com/' } })
  )
  if (!res.ok) throw new Error(`搜狗微信：${res.error.slice(0, 80)}`)
  if (/antispider/i.test(res.finalUrl) || (/验证码|异常访问/.test(res.text) && !/sogou_vr_11002601/.test(res.text))) {
    blockSite('weixin.sogou.com', 5 * 60_000)
    throw new Error('搜狗微信要求输验证码（查得太频繁），五分钟内先不查公众号，改用 kinds:["web"] 搜网页')
  }
  const hits = keepRelevantHits(parseSogouWeixin(res.text), query).slice(0, limit)
  const out: ResearchItem[] = []
  let resolved = 0
  for (const [index, hit] of hits.entries()) {
    let url = hit.link
    try {
      const real = await resolveSogouLink(hit.link, searchUrl)
      if (real) {
        url = real
        resolved += 1
      }
    } catch {
      // 保留跳转链接
    }
    out.push({
      kind: 'wechat',
      title: hit.title,
      url,
      source: hit.account ? `公众号「${hit.account}」` : '微信公众号',
      ...(hit.published ? { published: hit.published } : {}),
      ...(hit.summary ? { summary: cut(hit.summary, 300) } : {}),
      engine: '搜狗微信'
    })
    // 跳转页连着打太急会被要求验证码
    if (index < hits.length - 1) await wait(350)
  }
  mainLog('research', 'debug', '公众号检索', { query, 条: out.length, 换成原文地址: resolved })
  return out
}

function keepRelevantHits(hits: WechatHit[], query: string): WechatHit[] {
  const items = hits.map((hit) => ({ kind: 'wechat' as const, title: hit.title, url: hit.link, source: hit.account, summary: hit.summary, hit }))
  const kept = keepRelevant(items, query) as Array<(typeof items)[number]>
  return kept.map((item) => item.hit)
}

// ---------------------------------------------------------------------------
// 书
// ---------------------------------------------------------------------------

/** 扫描书全文检索的高亮片段：{{{词}}} 是命中处 */
function cleanHighlight(text: string): string {
  return squash(text.replace(/\{\{\{|\}\}\}/g, '')).slice(0, 360)
}

/** Open Library 扫描书**全文检索**：书里命中关键词的原文片段 + 页码（英文书为主） */
async function bookInside(query: string, limit: number): Promise<ResearchItem[]> {
  // 全文检索是在几百万本扫描书里跑的，偶尔十几秒不回：限 12 秒，超时就只给书目（失败会换线再试一次，最坏 24 秒）
  const out = await getJson(`https://openlibrary.org/search/inside.json?q=${encodeURIComponent(query)}&limit=${Math.min(10, limit + 2)}`, 12_000)
  if (!out.ok) throw new Error(`Open Library 全文检索：${out.error.slice(0, 80)}`)
  const hits = arr(rec(rec(out.json).hits).hits).map(rec)
  const items: ResearchItem[] = []
  const seen = new Set<string>()
  for (const hit of hits) {
    const fields = rec(hit.fields)
    const edition = rec(hit.edition)
    const id = str(arr(fields.identifier)[0])
    const title = str(edition.title) || str(arr(fields.meta_title)[0])
    if (!id || !title || seen.has(id)) continue
    seen.add(id)
    const page = numOr(arr(arr(fields.page_num)[0])[0]) ?? numOr(arr(fields.page_num)[0])
    const authors = arr(edition.authors).map((author) => str(rec(author).name)).filter(Boolean)
    const creators = authors.length ? authors : arr(fields.meta_creator).map(str).filter(Boolean)
    const excerpts = arr(rec(hit.highlight).text).map((text) => cleanHighlight(str(text))).filter((text) => text.length > 20).slice(0, 3)
    const year = /^(\d{4})/.exec(str(arr(fields.meta_publicdate)[0]) || str(arr(fields.year)[0]))?.[1]
    items.push({
      kind: 'book',
      title,
      url: `https://archive.org/details/${id}${page ? `/page/n${page}` : ''}?q=${encodeURIComponent(query)}`,
      source: `${str(arr(fields.meta_publisher)[0]) || 'Internet Archive 扫描书'}${page ? `（第 ${page} 页附近）` : ''}`,
      ...(creators.length ? { authors: cut(creators.slice(0, 3).join('、'), 80) } : {}),
      ...(year ? { published: year } : {}),
      ...(excerpts.length ? { excerpts, summary: excerpts[0] } : {}),
      engine: 'Open Library 全文检索'
    })
    if (items.length >= limit) break
  }
  return items
}

/** Open Library 书目（书名、作者、首版年份、版本数） */
async function bookCatalog(query: string, limit: number): Promise<ResearchItem[]> {
  const fields = 'key,title,author_name,first_publish_year,publisher,edition_count,ebook_access,subject'
  const out = await getJson(`https://openlibrary.org/search.json?q=${encodeURIComponent(query)}&limit=${Math.min(10, limit)}&fields=${fields}`, 20_000)
  if (!out.ok) throw new Error(`Open Library：${out.error.slice(0, 80)}`)
  return arr(rec(out.json).docs)
    .map(rec)
    .filter((doc) => str(doc.title) && str(doc.key))
    .map((doc): ResearchItem => {
      const subjects = arr(doc.subject).map(str).filter(Boolean).slice(0, 6)
      const access = str(doc.ebook_access)
      return {
        kind: 'book',
        title: str(doc.title),
        url: `https://openlibrary.org${str(doc.key)}`,
        source: str(arr(doc.publisher)[0]) || 'Open Library',
        ...(arr(doc.author_name).length ? { authors: cut(arr(doc.author_name).map(str).slice(0, 3).join('、'), 80) } : {}),
        ...(numOr(doc.first_publish_year) ? { published: String(doc.first_publish_year) } : {}),
        summary: [
          numOr(doc.edition_count) ? `${doc.edition_count} 个版本` : '',
          access === 'public' ? '可在线读全文（公版）' : access === 'borrowable' ? '可在线借阅' : '',
          subjects.length ? `主题：${subjects.join(' / ')}` : ''
        ]
          .filter(Boolean)
          .join('；'),
        openAccess: access === 'public',
        engine: 'Open Library'
      }
    })
}

/**
 * 中文书：豆瓣读书没有开放的搜索接口。两路合起来：
 * - 豆瓣自己搜索框的联想接口（j/subject_suggest）：书名、作者、年份，条数少但准；
 * - 360 搜索限定 book.douban.com：摘要里带评分和内容简介的开头。
 * 要书里的内容就 read_article 读豆瓣的书页（内容简介、目录、短评）。
 */
async function doubanBooks(query: string, limit: number): Promise<ResearchItem[]> {
  const [suggest, site] = await Promise.all([
    httpGet(`https://book.douban.com/j/subject_suggest?q=${encodeURIComponent(query)}`, {
      timeoutMs: 10_000,
      headers: { Accept: 'application/json', Referer: 'https://book.douban.com/' }
    }).catch(() => null),
    search360(`${query} site:book.douban.com`).catch(() => [] as WebHit[])
  ])
  const out: ResearchItem[] = []
  const seen = new Set<string>()
  const add = (item: ResearchItem): void => {
    const id = /subject\/(\d+)/.exec(item.url)?.[1] ?? item.url
    if (seen.has(id)) return
    seen.add(id)
    out.push(item)
  }
  if (suggest?.ok) {
    try {
      for (const raw of arr(JSON.parse(suggest.text))) {
        const item = rec(raw)
        if (str(item.type) && str(item.type) !== 'b') continue
        const url = str(item.url).replace(/\\\//g, '/')
        if (!/book\.douban\.com\/subject\/\d+/.test(url) || !str(item.title)) continue
        add({
          kind: 'book',
          title: str(item.title),
          url,
          source: '豆瓣读书',
          ...(str(item.author_name) ? { authors: squash(str(item.author_name)) } : {}),
          ...(str(item.year) ? { published: str(item.year) } : {}),
          engine: '豆瓣读书'
        })
      }
    } catch {
      // 联想接口回的不是 JSON（被风控）：只用 360 那一路
    }
  }
  for (const hit of site) {
    if (!/book\.douban\.com\/subject\/\d+/.test(hit.url)) continue
    const rating = /评分[:：]\s*([\d.]+)/.exec(hit.summary)?.[1]
    add({
      kind: 'book',
      title: hit.title.replace(/\s*[(（]\s*豆瓣\s*[)）]\s*$/, ''),
      url: hit.url.replace(/[?#].*$/, ''),
      source: rating ? `豆瓣读书（评分 ${rating}）` : '豆瓣读书',
      ...(hit.summary ? { summary: cut(hit.summary.replace(/评分[:：]\s*[\d.]+\s*/, ''), 300) } : {}),
      engine: '360 搜索（豆瓣读书）'
    })
  }
  return out.slice(0, limit)
}

/**
 * 书：中文关键词查豆瓣读书 + Open Library 书目；英文关键词查扫描书全文检索（带原文片段和页码）+ 书目。
 * 全文检索只有英文书多，中文关键词基本查不到，不白等。
 */
export async function bookSearch(
  query: string,
  limit: number,
  lang: 'zh' | 'en'
): Promise<{ items: ResearchItem[]; parts: Array<{ name: string; ok: boolean; count: number; message?: string }> }> {
  const cjk = /[\u3400-\u9fff]/.test(query) && !/[A-Za-z]{3,}/.test(query)
  const jobs: Array<{ name: string; job: () => Promise<ResearchItem[]> }> = cjk
    ? [
      { name: '豆瓣读书（经 360 搜索）', job: () => doubanBooks(query, limit) },
      { name: 'Open Library 书目', job: () => bookCatalog(query, Math.min(4, limit)) }
    ]
    : [
      { name: 'Open Library 全文检索', job: () => bookInside(query, Math.min(4, limit)) },
      { name: 'Open Library 书目', job: () => bookCatalog(query, limit) },
      ...(lang === 'zh' ? [{ name: '豆瓣读书（经 360 搜索）', job: () => doubanBooks(query, Math.min(3, limit)) }] : [])
    ]
  const parts: Array<{ name: string; ok: boolean; count: number; message?: string }> = []
  const lists = await Promise.all(
    jobs.map(async (entry) => {
      try {
        const list = await entry.job()
        parts.push({ name: entry.name, ok: true, count: list.length })
        return list
      } catch (error) {
        parts.push({ name: entry.name, ok: false, count: 0, message: error instanceof Error ? error.message : String(error) })
        return [] as ResearchItem[]
      }
    })
  )
  const seen = new Set<string>()
  const merged: ResearchItem[] = []
  for (const list of lists) {
    for (const item of list) {
      const key = item.title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')
      if (seen.has(key)) continue
      seen.add(key)
      merged.push(item)
    }
  }
  return { items: keepRelevant(merged, query).slice(0, limit), parts }
}

// ---------------------------------------------------------------------------
// 补充文献库
// ---------------------------------------------------------------------------

/** Semantic Scholar：每篇带一句话 TLDR。匿名额度全网共用，429 时等一下再试一次，还不行就算了 */
export async function semanticScholar(query: string, limit: number): Promise<ResearchItem[]> {
  const fields = 'title,year,citationCount,tldr,abstract,venue,externalIds,openAccessPdf,authors,url,publicationDate'
  const url = `https://api.semanticscholar.org/graph/v1/paper/search?query=${encodeURIComponent(query)}&limit=${Math.min(10, limit + 2)}&fields=${fields}`
  let out = await getJson(url, 15_000)
  if (!out.ok && out.status === 429) {
    await wait(1500)
    out = await getJson(url, 15_000)
  }
  if (!out.ok) throw new Error(out.status === 429 ? '匿名额度用完了（全网共用，过一会儿再试）' : out.error.slice(0, 80))
  return arr(rec(out.json).data)
    .map(rec)
    .filter((paper) => str(paper.title))
    .map((paper): ResearchItem => {
      const doi = str(rec(paper.externalIds).DOI)
      const tldr = str(rec(paper.tldr).text)
      const abstract = squash(str(paper.abstract))
      const authors = arr(paper.authors).map((author) => str(rec(author).name)).filter(Boolean)
      return {
        kind: 'paper',
        title: squash(str(paper.title)),
        url: doi ? `https://doi.org/${doi}` : str(paper.url),
        source: str(paper.venue) || 'Semantic Scholar',
        ...(authors.length ? { authors: authors.length > 3 ? `${authors.slice(0, 3).join(', ')} 等` : authors.join(', ') } : {}),
        ...(str(paper.publicationDate) || numOr(paper.year) ? { published: str(paper.publicationDate) || String(paper.year) } : {}),
        ...(abstract ? { summary: cut(abstract, 600) } : tldr ? { summary: tldr } : {}),
        ...(tldr ? { tldr } : {}),
        ...(numOr(paper.citationCount) !== undefined ? { citedBy: numOr(paper.citationCount) } : {}),
        ...(doi ? { doi } : {}),
        openAccess: Boolean(str(rec(paper.openAccessPdf).url)),
        engine: 'Semantic Scholar'
      }
    })
}

/** Europe PMC 的研究类型 → 中文（证据等级从高到低大致是 Meta 分析 / 系统综述 > 随机对照 > 观察性 > 病例） */
const PUB_TYPE: Array<[RegExp, string]> = [
  [/meta-analysis/i, 'Meta 分析'],
  [/systematic review/i, '系统综述'],
  [/randomi[sz]ed controlled trial/i, '随机对照试验'],
  [/clinical trial/i, '临床试验'],
  [/observational study|cohort/i, '观察性研究'],
  [/^review$|review-article/i, '综述'],
  [/case reports?/i, '病例报告'],
  [/preprint/i, '预印本']
]

/** Europe PMC：生物医学文献（含 PubMed 全部），带研究类型、被引次数、开放获取标记 */
export async function europePmc(query: string, limit: number): Promise<ResearchItem[]> {
  const out = await getJson(
    `https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=${encodeURIComponent(query)}&format=json&pageSize=${Math.min(15, limit + 3)}&resultType=core`,
    20_000
  )
  if (!out.ok) throw new Error(`Europe PMC：${out.error.slice(0, 80)}`)
  return arr(rec(rec(out.json).resultList).result)
    .map(rec)
    .filter((paper) => str(paper.title))
    .map((paper): ResearchItem => {
      const journal = str(rec(rec(paper.journalInfo).journal).title) || str(paper.journalTitle) || str(paper.bookOrReportDetails) || 'Europe PMC'
      const types = arr(rec(paper.pubTypeList).pubType).map(str)
      const labels = [...new Set(types.map((type) => PUB_TYPE.find(([pattern]) => pattern.test(type))?.[1]).filter((label): label is string => Boolean(label)))]
      const pmid = str(paper.pmid)
      const pmcid = str(paper.pmcid)
      const doi = str(paper.doi)
      const authors = str(paper.authorString)
      return {
        kind: 'paper',
        title: squash(stripTags(str(paper.title))).replace(/\.$/, ''),
        url: pmid ? `https://europepmc.org/article/MED/${pmid}` : pmcid ? `https://europepmc.org/article/PMC/${pmcid}` : doi ? `https://doi.org/${doi}` : '',
        source: labels.length ? `${journal} · ${labels.slice(0, 2).join(' / ')}` : journal,
        ...(authors ? { authors: cut(authors, 80) } : {}),
        ...(str(paper.firstPublicationDate) || str(paper.pubYear) ? { published: str(paper.firstPublicationDate) || str(paper.pubYear) } : {}),
        ...(str(paper.abstractText) ? { summary: cut(squash(stripTags(str(paper.abstractText))), 600) } : {}),
        ...(numOr(paper.citedByCount) !== undefined ? { citedBy: numOr(paper.citedByCount) } : {}),
        ...(doi ? { doi } : {}),
        openAccess: str(paper.isOpenAccess) === 'Y',
        engine: 'Europe PMC'
      }
    })
    .filter((item) => item.url)
}
