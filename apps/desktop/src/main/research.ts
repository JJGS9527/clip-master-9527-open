/**
 * 写稿用的资料检索（主进程）。为什么要它、和 web_search 的分工见 shared/research.ts 的文件头。
 *
 * ## 用的都是不要 key 的公开接口
 *
 * | 来源 | 接口 | 给什么 |
 * |---|---|---|
 * | 维基百科 | `zh/en.wikipedia.org/w/api.php`（opensearch + extracts） | 词条摘要、背景、时间线，中英各搜一遍 |
 * | OpenAlex | `api.openalex.org/works` | 2.5 亿篇论文的元数据：标题、作者、年份、**被引次数**、DOI、开放获取链接 |
 * | Crossref | `api.crossref.org/works` | DOI 权威元数据（OpenAlex 搜不到时兜底） |
 * | arXiv | `export.arxiv.org/api/query` | 预印本（AI、物理、数学这类领域最新的东西） |
 * | 必应 / 谷歌新闻 | RSS | 最近的报道、时间和媒体名 |
 * | 网页 / 公众号 / 书 / Semantic Scholar / Europe PMC | 见 researchWeb.ts | 第二批：国内一手解读、书里的原文片段、带研究类型的医学文献 |
 *
 * 维基和新闻都是中英两路：讲国外的人物 / 事件时中文词条常常只有两句话，英文词条有完整的时间线和引用。
 *
 * ## 为什么 OpenAlex 排在 Crossref 前面
 *
 * 它直接给**被引次数**和**开放获取全文链接**。写口播稿时「这是一篇被引 3000 次的综述」和
 * 「这是一篇被引 2 次的会议论文」要给的权重完全不同，而 Crossref 要再查一次才知道。
 *
 * ## 参考视频
 *
 * B 站：搜索接口给播放 / 收藏 / 评论，`x/web-interface/view` 再给点赞和简介，
 * `x/player/v2` 给字幕地址（有的视频 UP 主传了 CC 字幕，或者有 AI 字幕）。
 * YouTube：结果页给播放量，观看页的 `ytInitialPlayerResponse.captions` 给字幕轨地址。
 * 字幕拿不到就退回简介 + 章节 —— 结构（怎么开头、分几段、什么时候抛结论）看章节也能看出来。
 */
import { createHash } from 'node:crypto'
import { mkdir, readFile, readdir, rm } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { app } from 'electron'
import {
  biliSearchRaw,
  clockSec,
  collectByKey,
  extractJsonAfter,
  findYtDlp,
  httpGet,
  relevanceOf,
  stripTags,
  youtubeMainResults,
  youtubeReachable,
  ytText,
  type Rec
} from './webMedia'
import { mainCount, mainLog } from './fileLog'
import { runLogged } from './runLog'
import { bookSearch, coreTerms, europePmc, semanticScholar, webSearch, wechatSearch } from './researchWeb'
import {
  parseCount,
  RESEARCH_KIND_LABEL,
  type ReferenceVideo,
  type ReferenceVideoRequest,
  type ReferenceVideoResult,
  type ResearchItem,
  type ResearchKind,
  type ResearchRequest,
  type ResearchResult
} from '../shared/research'

const rec = (value: unknown): Rec => (value && typeof value === 'object' ? (value as Rec) : {})
const arr = (value: unknown): unknown[] => (Array.isArray(value) ? value : [])
const str = (value: unknown): string => (typeof value === 'string' ? value : typeof value === 'number' ? String(value) : '')
const numOr = (value: unknown): number | undefined => (typeof value === 'number' && Number.isFinite(value) ? value : undefined)
const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))
const cut = (text: string, max: number): string => (text.length > max ? `${text.slice(0, max)}…` : text)

/** 维基 / OpenAlex 都要求写明是谁在调（不写会被限流），邮箱按它们文档的惯例给一个联系方式 */
const UA = 'ClipMaster9527/1.0 (desktop video editor; script research)'
const POLITE = 'mailto:clipmaster9527@users.noreply.github.com'

async function getJson(url: string, timeoutMs = 15_000): Promise<{ ok: boolean; json: unknown; error: string }> {
  const out = await httpGet(url, { headers: { Accept: 'application/json', 'User-Agent': UA }, timeoutMs })
  if (!out.ok) return { ok: false, json: null, error: out.error }
  try {
    return { ok: true, json: JSON.parse(out.text), error: '' }
  } catch {
    return { ok: false, json: null, error: '返回的不是 JSON（可能被网关拦了）' }
  }
}

// ---------------------------------------------------------------------------
// 百科
// ---------------------------------------------------------------------------

/** 一种语言的维基：先 opensearch 找词条，再 extracts 取摘要 */
async function wikiOne(query: string, lang: 'zh' | 'en', limit: number): Promise<ResearchItem[]> {
  const base = `https://${lang}.wikipedia.org/w/api.php`
  const search = await getJson(`${base}?action=query&list=search&srsearch=${encodeURIComponent(query)}&srlimit=${limit}&format=json&origin=*`)
  const hits = arr(rec(rec(search.json).query).search).map(rec)
  if (!hits.length) return []
  const titles = hits.map((item) => str(item.title)).filter(Boolean)
  if (!titles.length) return []
  const extracts = await getJson(
    `${base}?action=query&prop=extracts|info&inprop=url&exintro=1&explaintext=1&titles=${encodeURIComponent(titles.join('|'))}&format=json&origin=*`
  )
  const pages = rec(rec(rec(extracts.json).query).pages)
  const byTitle = new Map<string, Rec>()
  for (const page of Object.values(pages)) {
    const item = rec(page)
    byTitle.set(str(item.title), item)
  }
  return titles.map((title): ResearchItem => {
    const page = byTitle.get(title)
    const extract = str(page?.extract).replace(/\s+/g, ' ').trim()
    return {
      kind: 'encyclopedia',
      title,
      url: str(page?.fullurl) || `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`,
      source: lang === 'zh' ? '维基百科（中文）' : '维基百科（英文）',
      summary: extract ? cut(extract, 900) : undefined
    }
  })
}

// ---------------------------------------------------------------------------
// 学术文献
// ---------------------------------------------------------------------------

/**
 * OpenAlex：被引次数 + 开放获取链接都直接给。
 *
 * **不加 `sort=cited_by_count:desc`**：那样排出来的是「库里被引最多的、顺带沾一点关键词」的论文 ——
 * 实测用「间歇性断食 代谢」查，前两条是污水处理脱硫和水务碳中和（被引 209 / 21），和题目毫无关系。
 * 用接口默认的相关度排序把对题的捞回来，再在客户端按被引次数排（见 searchResearch）。
 */
async function openAlex(query: string, limit: number): Promise<ResearchItem[]> {
  // 多要几条：下面要按关键词重合度筛掉不对题的
  const want = Math.min(25, limit * 3)
  const url = `https://api.openalex.org/works?search=${encodeURIComponent(query)}&per-page=${want}&mailto=${encodeURIComponent(POLITE)}`
  const out = await getJson(url, 20_000)
  if (!out.ok) throw new Error(out.error)
  return arr(rec(out.json).results)
    .map(rec)
    .map((work): ResearchItem => {
      const authors = arr(work.authorships)
        .map(rec)
        .slice(0, 4)
        .map((item) => str(rec(item.author).display_name))
        .filter(Boolean)
      const total = arr(work.authorships).length
      const oa = rec(work.best_oa_location)
      const doi = str(work.doi).replace(/^https?:\/\/doi\.org\//, '')
      // 摘要在 abstract_inverted_index 里（词 → 位置），还原成句子
      const inverted = rec(work.abstract_inverted_index)
      let abstract = ''
      if (Object.keys(inverted).length) {
        const slots: string[] = []
        for (const [word, positions] of Object.entries(inverted)) {
          for (const at of arr(positions)) {
            const index = numOr(at)
            if (index !== undefined) slots[index] = word
          }
        }
        abstract = slots.filter(Boolean).join(' ').replace(/\s+/g, ' ').trim()
      }
      return {
        kind: 'paper',
        title: str(work.display_name) || '(无标题)',
        url: str(oa.landing_page_url) || str(work.doi) || str(work.id),
        source: str(rec(rec(work.primary_location).source).display_name) || '期刊未标注',
        authors: authors.length ? `${authors.join('、')}${total > authors.length ? ` 等 ${total} 人` : ''}` : undefined,
        published: str(work.publication_year) || undefined,
        citedBy: numOr(work.cited_by_count),
        doi: doi || undefined,
        openAccess: work.is_oa === true,
        summary: abstract ? cut(abstract, 900) : undefined
      }
    })
}

/** Crossref：OpenAlex 连不上时的兜底（DOI 元数据最权威，但没有被引次数） */
async function crossref(query: string, limit: number): Promise<ResearchItem[]> {
  const out = await getJson(`https://api.crossref.org/works?query=${encodeURIComponent(query)}&rows=${limit}&select=title,author,container-title,issued,DOI,URL,abstract`, 20_000)
  if (!out.ok) throw new Error(out.error)
  return arr(rec(rec(out.json).message).items)
    .map(rec)
    .map((work): ResearchItem => {
      const authors = arr(work.author)
        .map(rec)
        .slice(0, 4)
        .map((item) => `${str(item.given)} ${str(item.family)}`.trim())
        .filter(Boolean)
      const year = numOr(arr(arr(rec(work.issued)['date-parts'])[0])[0])
      const doi = str(work.DOI)
      return {
        kind: 'paper',
        title: stripTags(str(arr(work.title)[0])) || '(无标题)',
        url: str(work.URL) || (doi ? `https://doi.org/${doi}` : ''),
        source: str(arr(work['container-title'])[0]) || 'Crossref',
        authors: authors.length ? authors.join('、') : undefined,
        published: year ? String(year) : undefined,
        doi: doi || undefined,
        summary: work.abstract ? cut(stripTags(str(work.abstract)), 900) : undefined
      }
    })
}

/** arXiv：预印本（AI / 物理 / 数学领域最新的研究常常只在这里） */
async function arxiv(query: string, limit: number): Promise<ResearchItem[]> {
  const out = await httpGet(
    `https://export.arxiv.org/api/query?search_query=all:${encodeURIComponent(query)}&start=0&max_results=${limit}&sortBy=relevance`,
    { headers: { 'User-Agent': UA }, timeoutMs: 20_000 }
  )
  if (!out.ok) throw new Error(out.error)
  const items: ResearchItem[] = []
  for (const hit of out.text.matchAll(/<entry>([\s\S]*?)<\/entry>/g)) {
    const body = hit[1] ?? ''
    const pick = (tag: string): string => stripTags(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, 'i').exec(body)?.[1] ?? '').replace(/\s+/g, ' ').trim()
    const authors = [...body.matchAll(/<author>\s*<name>([^<]+)<\/name>/g)].map((m) => m[1].trim()).slice(0, 4)
    const link = /<id>([^<]+)<\/id>/.exec(body)?.[1]?.trim() ?? ''
    const title = pick('title')
    if (!title) continue
    items.push({
      kind: 'paper',
      title,
      url: link,
      source: 'arXiv（预印本，未经同行评审）',
      authors: authors.length ? authors.join('、') : undefined,
      published: pick('published').slice(0, 10) || undefined,
      openAccess: true,
      summary: cut(pick('summary'), 900) || undefined
    })
  }
  return items
}

// ---------------------------------------------------------------------------
// 新闻
// ---------------------------------------------------------------------------

function rssItems(xml: string): Array<{ title: string; link: string; pubDate: string; source: string; description: string }> {
  const out: Array<{ title: string; link: string; pubDate: string; source: string; description: string }> = []
  for (const hit of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const body = hit[1] ?? ''
    const pick = (tag: string): string => {
      const found = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, 'i').exec(body)
      return found ? stripTags(found[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')) : ''
    }
    out.push({ title: pick('title'), link: pick('link'), pubDate: pick('pubDate'), source: pick('source') || pick('News:Source'), description: pick('description') })
  }
  return out
}

async function newsSearch(query: string, limit: number, lang: 'zh' | 'en'): Promise<ResearchItem[]> {
  const urls = [
    `https://www.bing.com/news/search?q=${encodeURIComponent(query)}&format=rss&setlang=${lang === 'en' ? 'en-US' : 'zh-CN'}`,
    `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&${lang === 'en' ? 'hl=en-US&gl=US&ceid=US:en' : 'hl=zh-CN&gl=CN&ceid=CN:zh-Hans'}`
  ]
  const out: ResearchItem[] = []
  const seen = new Set<string>()
  for (const url of urls) {
    const res = await httpGet(url, { timeoutMs: 15_000 })
    if (!res.ok) continue
    for (const item of rssItems(res.text)) {
      if (!item.title || out.length >= limit) continue
      // 必应的 link 是跳转地址，真正的文章地址在 url= 参数里
      let link = item.link
      try {
        const real = new URL(item.link).searchParams.get('url')
        if (real) link = real
      } catch {
        // 保持原样
      }
      if (seen.has(link)) continue
      seen.add(link)
      out.push({
        kind: 'news',
        title: item.title,
        url: link,
        source:
          item.source ||
          (() => {
            try {
              return new URL(link).hostname.replace(/^www\./, '')
            } catch {
              return '新闻'
            }
          })(),
        published: item.pubDate ? new Date(item.pubDate).toISOString().slice(0, 10) : undefined,
        // 谷歌新闻的 description 是转义过的 HTML（&lt;a href=…&gt;）：解码一遍之后还要再去一次标签
        summary: item.description ? cut(stripTags(item.description).replace(/\s+/g, ' '), 300) || undefined : undefined
      })
    }
    if (out.length >= limit) break
  }
  return out
}

// ---------------------------------------------------------------------------
// searchResearch
// ---------------------------------------------------------------------------

/**
 * 文献去掉不对题的，再按被引次数排。
 *
 * 文献库的「相关度」排序只能保证沾到关键词，沾一个词就能进前几名 —— 写稿时拿到一篇讲污水处理的
 * 来支持「间歇性断食影响代谢」，比没有资料更糟（模型会真的引用它）。这里按标题 + 摘要里命中了
 * 几个关键词筛一遍（和联网素材那边同一套 `queryTerms` / `relevanceOf`，口径一致）。
 *
 * 中文关键词查英文文献库时**所有条目都会是 0 命中**：这种情况下不筛（筛了就一条不剩），
 * 原样返回并由调用方提示「用英文关键词再查一遍」。
 */
function pickRelevantPapers(list: ResearchItem[], query: string, limit: number, strict = false): ResearchItem[] {
  // 只按主题词算（「研究」「效果」这类泛词命中不说明对题，见 researchWeb.coreTerms）
  const terms = coreTerms(query)
  const scored = list.map((item) => ({
    item,
    score: terms.length ? relevanceOf({ title: `${item.title} ${item.summary ?? ''}`, author: item.authors, outlet: item.source } as never, terms).score : 1
  }))
  /**
   * 关键词多（中文按两字切片，「间歇性断食 减肥」就是 5 个片段）时只命中一个不算对题：
   * 一篇讲「间歇导尿」的护理论文就是这么混进来的。四个词以上至少要中三分之一。
   */
  const minScore = terms.length >= 4 ? 0.34 : 0.01
  const relevant = scored.filter((entry) => entry.score >= minScore)
  // 对题的够两条才敢筛（一条都没中说明是中文词查英文库，不是这些文献都不对题）；strict = 宁缺毋滥（补充文献库用）
  const pool = strict || relevant.length >= 2 ? relevant : scored
  return pool
    .sort((a, b) => b.score - a.score || (b.item.citedBy ?? 0) - (a.item.citedBy ?? 0))
    .slice(0, limit)
    .map((entry) => entry.item)
}

/** 关键词全是中日韩文字（英文文献库基本查不到，要提示换英文词） */
function cjkOnly(query: string): boolean {
  const latin = query.match(/[A-Za-z]{2,}/g)
  return !latin?.length && /[\u3400-\u9fff]/.test(query)
}

/**
 * 不传 kinds 时查哪几类。网页是第二批加进默认的：国内话题最有信息量的解读（知乎长答、科普站、门户专题、机构官网）
 * 都在网页里，只查百科 + 文献 + 新闻时模型手里的中文料太少，只能凭记忆补。
 * 公众号和书不进默认：公众号要多打几次跳转页（打急了要验证码），书要走代理、慢。
 */
const DEFAULT_KINDS: ResearchKind[] = ['encyclopedia', 'paper', 'news', 'web']

/** 立场性媒体（名字或网址）：见 searchResearch 里的排序说明 */
const PARTISAN_OUTLET = /大紀元|大纪元|新唐人|希望之声|希望之聲|看中国|看中國|阿波罗|阿波羅|epochtimes|ntdtv|soundofhope|secretchina|aboluowang|kanzhongguo/i

export async function searchResearch(req: ResearchRequest): Promise<ResearchResult> {
  const query = String(req.query ?? '').trim()
  if (!query) return { ok: false, message: '缺少 query（要查什么）', items: [], sources: [] }
  const kinds = (req.kinds?.length ? req.kinds : DEFAULT_KINDS).filter((kind) => kind in RESEARCH_KIND_LABEL)
  const perKind = Math.max(1, Math.min(12, Math.round(req.perKind ?? 5)))
  const lang = req.lang === 'en' ? 'en' : 'zh'
  const started = Date.now()
  const reports: ResearchResult['sources'] = []
  /** 一路来源跑一遍，失败只记一笔不影响别的（国内网络下谷歌、维基连不上是常态） */
  const run = async (name: string, job: () => Promise<ResearchItem[]>): Promise<ResearchItem[]> => {
    const t0 = Date.now()
    try {
      const list = await job()
      reports.push({ name, ok: true, count: list.length })
      mainLog('research', 'debug', '资料来源完成', { 来源: name, 条: list.length, ms: Date.now() - t0 })
      return list
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      reports.push({ name, ok: false, count: 0, message })
      return []
    }
  }

  const jobs: Array<Promise<ResearchItem[]>> = []
  if (kinds.includes('encyclopedia')) {
    // 中英各一路：讲国外的人物 / 事件时中文词条常常只有两句话
    jobs.push(run('维基百科（中文）', () => wikiOne(query, 'zh', Math.min(3, perKind))))
    jobs.push(run('维基百科（英文）', () => wikiOne(query, 'en', Math.min(3, perKind))))
  }
  if (kinds.includes('paper')) {
    jobs.push(
      run('OpenAlex（学术文献）', async () => {
        /**
         * 中文关键词时只留确实对题的：OpenAlex 收了不少中文期刊，对得上的是真资料；
         * 一个词都对不上的那些（实测「间歇性断食 减肥」回了讲血液透析、导尿护理的论文）原样给出去只会被当成论据引用。
         * 英文关键词照旧（全不中时多半是同义词问题，原样给并提示）。
         */
        const strict = cjkOnly(query)
        const list = await openAlex(query, perKind)
        const picked = pickRelevantPapers(list, query, perKind, strict)
        if (picked.length) return picked
        return pickRelevantPapers(await crossref(query, perKind), query, perKind, strict)
      })
    )
    // arXiv 一律只留对题的：它几乎只有物理 / 数学 / 计算机，健康、历史这类话题回来的全是沾一个词的（实测「intermittent fasting」回了讲玻璃态「intermittency」的物理论文）
    jobs.push(run('arXiv（预印本）', async () => pickRelevantPapers(await arxiv(query, Math.min(6, perKind)), query, Math.min(3, perKind), true)))
    /**
     * 第二批：Semantic Scholar（带一句话 TLDR）、Europe PMC（生物医学，带研究类型）。
     * 这两个库只收英文标题和摘要，中文关键词查回来的全是沾边的（实测：查「间歇性断食」回了一堆讲别的病的中文期刊）——
     * 中文关键词时不查，等模型按提示换英文术语再查；查到的也只留确实对题的（宁缺毋滥）。
     */
    if (!cjkOnly(query)) {
      jobs.push(run('Semantic Scholar（学术文献）', async () => pickRelevantPapers(await semanticScholar(query, perKind), query, Math.min(4, perKind), true)))
      jobs.push(run('Europe PMC（生物医学文献）', async () => pickRelevantPapers(await europePmc(query, perKind), query, Math.min(4, perKind), true)))
    }
  }
  if (kinds.includes('news')) jobs.push(run('新闻（必应 / 谷歌）', () => newsSearch(query, perKind, lang)))
  /** 网页搜索里几个引擎各自的成败也报出来（只报失败的：成功的已经体现在条数里） */
  const webJob = async (name: string, text: string, kind: 'web' | 'stats', official: boolean): Promise<ResearchItem[]> => {
    const out = await webSearch(text, kind === 'stats' ? Math.min(5, perKind) : perKind, lang, { official })
    for (const engine of out.engines) if (!engine.ok) reports.push({ name: `${name} · ${engine.name}`, ok: false, count: 0, message: engine.message })
    return out.items.map((item) => ({ ...item, kind }))
  }
  if (kinds.includes('web')) jobs.push(run('网页（360 / 必应 / DuckDuckGo）', () => webJob('网页', query, 'web', false)))
  // 统计口径：通用搜索 + 「统计 / 数据」，机构官网（gov / edu / 国际组织 / 顶刊）排前面
  if (kinds.includes('stats')) jobs.push(run('数据与统计口径（网页检索）', () => webJob('统计', `${query} 统计 数据`, 'stats', true)))
  if (kinds.includes('wechat')) jobs.push(run('公众号文章（搜狗微信）', () => wechatSearch(query, perKind)))
  if (kinds.includes('book')) {
    jobs.push(
      run('书（Open Library / 豆瓣读书）', async () => {
        const out = await bookSearch(query, perKind, lang)
        for (const part of out.parts) if (!part.ok) reports.push({ name: `书 · ${part.name}`, ok: false, count: 0, message: part.message })
        return out.items
      })
    )
  }

  const lists = await Promise.all(jobs)
  const items: ResearchItem[] = []
  const seen = new Set<string>()
  /** 同一篇文献会从 OpenAlex / Semantic Scholar / Europe PMC 各来一遍：按 DOI 和标题再去一次重 */
  const titleKey = (item: ResearchItem): string => `${item.kind}:${item.title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '').slice(0, 80)}`
  // 按类别轮流取，别让 10 篇论文把百科和新闻挤出去
  const byKind = new Map<ResearchKind, ResearchItem[]>()
  for (const list of lists) {
    for (const item of list) {
      const keys = [item.url, item.doi ? `doi:${item.doi.toLowerCase()}` : '', titleKey(item)].filter(Boolean)
      if (!item.url || keys.some((key) => seen.has(key))) continue
      for (const key of keys) seen.add(key)
      const bucket = byKind.get(item.kind) ?? []
      bucket.push(item)
      byKind.set(item.kind, bucket)
    }
  }
  // 文献按被引次数排（对题与否已经在 pickRelevantPapers 里筛过了；这里排的是「哪篇更有分量」）
  const papers = byKind.get('paper')
  if (papers) {
    papers.sort((a, b) => (b.citedBy ?? 0) - (a.citedBy ?? 0))
    // 四个文献库合起来会有十几篇：只留最有分量的那些，别把上下文吃光
    papers.splice(perKind + 2)
  }
  /**
   * 立场鲜明的海外中文媒体：谷歌新闻对中文健康 / 时政关键词常把它们排在前面（实测「间歇性断食 风险」前四条有两条）。
   * 不删（有时是唯一的报道），但排到同类最后、出处里注明 —— 拿去当口播的论据，发到国内平台风险大，事实也该回到一手来源。
   */
  for (const kind of ['news', 'web'] as const) {
    const bucket = byKind.get(kind)
    if (!bucket) continue
    const flagged = new Set(bucket.filter((item) => PARTISAN_OUTLET.test(item.source) || PARTISAN_OUTLET.test(item.url)))
    if (!flagged.size) continue
    for (const item of flagged) item.source = `${item.source}（立场性媒体，事实请再找一手来源）`
    byKind.set(kind, [...bucket.filter((item) => !flagged.has(item)), ...flagged])
  }
  const buckets = [...byKind.values()]
  for (let round = 0; buckets.some((list) => list.length > round); round += 1) {
    for (const list of buckets) {
      const item = list[round]
      if (item) items.push(item)
    }
  }
  const okCount = reports.filter((item) => item.ok).length
  mainCount('research.search')
  mainLog('research', 'info', '资料检索', { query, 类别: kinds, 结果: items.length, ms: Date.now() - started, 来源: reports.map((r) => `${r.name}:${r.ok ? r.count : '失败'}`) })
  /**
   * 中文关键词查英文文献库时，相关度筛不动（全是 0 命中），返回的文献可能只是沾了一点边。
   * 这件事必须告诉调用方 —— 否则模型会把一篇讲别的事的论文当成支持材料引用。
   */
  const paperCount = byKind.get('paper')?.length ?? 0
  const hint = kinds.includes('paper') && paperCount > 0 && cjkOnly(query)
    ? '文献库（OpenAlex / Crossref / arXiv）基本只收英文标题和摘要：这次是中文关键词，返回的文献**可能只是沾了一点边**，' +
    '引用之前先看标题和摘要对不对题，并用英文关键词（lang="en"）再查一遍。'
    : ''
  return {
    ok: items.length > 0,
    message: items.length
      ? `查到 ${items.length} 条（${okCount}/${reports.length} 个来源可用）${hint ? `。${hint}` : ''}`
      : `一条都没查到：${reports.map((item) => `${item.name}${item.ok ? ' 0 条' : `失败（${item.message}）`}`).join('；')}`,
    items,
    sources: reports
  }
}

// ---------------------------------------------------------------------------
// 参考视频
// ---------------------------------------------------------------------------

/** B 站：搜索 → 取前几条的详情（点赞、简介、看点）→ 字幕 */
async function biliReferences(query: string, count: number): Promise<ReferenceVideo[]> {
  const raw = await biliSearchRaw(query)
  if (!raw.length) return []
  const out: ReferenceVideo[] = []
  for (const item of raw.slice(0, count)) {
    const bvid = str(item.bvid)
    const views = numOr(item.play)
    out.push({
      platform: 'bilibili',
      title: stripTags(str(item.title)),
      url: `https://www.bilibili.com/video/${bvid}`,
      author: str(item.author),
      durationSec: clockSec(str(item.duration)),
      published: numOr(item.pubdate) ? new Date((numOr(item.pubdate) as number) * 1000).toISOString().slice(0, 10) : undefined,
      views,
      favorites: numOr(item.favorites),
      comments: numOr(item.review),
      description: stripTags(str(item.description)).slice(0, 600) || undefined
    })
  }
  return out
}

/** 一条 B 站视频的详情：点赞数、完整简介、视频看点（章节）。read_video 直接给网址时标题 / UP 主 / 日期也从这里补 */
export async function biliDetail(video: ReferenceVideo): Promise<void> {
  const bvid = /\/video\/(BV[0-9A-Za-z]{10})/.exec(video.url)?.[1]
  if (!bvid) return
  const out = await getJson(`https://api.bilibili.com/x/web-interface/view?bvid=${bvid}`)
  const data = rec(rec(out.json).data)
  if (!Object.keys(data).length) return
  if (!video.title) video.title = stripTags(str(data.title))
  if (!video.author) video.author = str(rec(data.owner).name)
  const pubdate = numOr(data.pubdate)
  if (!video.published && pubdate) video.published = new Date(pubdate * 1000).toISOString().slice(0, 10)
  if (!video.durationSec) video.durationSec = numOr(data.duration)
  const stat = rec(data.stat)
  video.likes = numOr(stat.like) ?? video.likes
  video.views = numOr(stat.view) ?? video.views
  video.favorites = numOr(stat.favorite) ?? video.favorites
  video.comments = numOr(stat.reply) ?? video.comments
  const desc = stripTags(str(data.desc))
  if (desc) video.description = desc.slice(0, 1200)
  const cid = numOr(data.cid)
  const aid = numOr(data.aid)
  // 视频看点 = UP 主自己分的章节：看得出这条片子怎么分段
  if (cid && aid) {
    const player = await getJson(`https://api.bilibili.com/x/player/v2?aid=${aid}&cid=${cid}`)
    const pdata = rec(rec(player.json).data)
    const points = arr(rec(pdata.view_points))
      .map(rec)
      .map((point) => ({ startSec: numOr(point.from) ?? 0, title: stripTags(str(point.content)) }))
      .filter((point) => point.title)
    if (points.length) video.chapters = points.slice(0, 40)
    // 字幕：UP 主上传的 CC 字幕或 AI 字幕，subtitle_url 是一份 JSON
    const subs = arr(rec(pdata.subtitle).subtitles).map(rec)
    const pick = subs.find((sub) => /zh/i.test(str(sub.lan))) ?? subs[0]
    const subUrl = str(pick?.subtitle_url)
    if (subUrl) {
      const full = subUrl.startsWith('//') ? `https:${subUrl}` : subUrl
      const body = await getJson(full, 20_000)
      const lines = arr(rec(body.json).body)
        .map(rec)
        .map((line) => str(line.content).trim())
        .filter(Boolean)
      if (lines.length) {
        video.transcript = lines.join(' ')
        video.transcriptNote = `B 站字幕（${str(pick?.lan_doc) || str(pick?.lan)}），${lines.length} 句`
      }
    } else if (subs.length === 0) video.transcriptNote = '这条没有字幕（UP 主没传，也没有 AI 字幕）'
  }
}

/** YouTube 结果页 → 参考视频（带播放量） */
function youtubeReferences(html: string, count: number): ReferenceVideo[] {
  const data = extractJsonAfter(html, 'var ytInitialData') ?? extractJsonAfter(html, 'ytInitialData')
  if (!data) return []
  const out: ReferenceVideo[] = []
  const seen = new Set<string>()
  for (const item of youtubeMainResults(data).items) {
    const id = str(item.videoId)
    if (!/^[\w-]{11}$/.test(id) || seen.has(id)) continue
    seen.add(id)
    const views = parseCount(ytText(item.viewCountText) || ytText(item.shortViewCountText))
    out.push({
      platform: 'youtube',
      title: ytText(item.title) || id,
      url: `https://www.youtube.com/watch?v=${id}`,
      author: ytText(item.ownerText) || ytText(item.longBylineText),
      durationSec: clockSec(ytText(item.lengthText)),
      published: ytText(item.publishedTimeText) || undefined,
      views,
      description: ytText(item.detailedMetadataSnippets ? rec(arr(item.detailedMetadataSnippets)[0]).snippetText : item.descriptionSnippet) || undefined
    })
    if (out.length >= count) break
  }
  return out
}

/** 一条 YouTube 视频的详情：点赞数、完整简介、章节、字幕。read_video 直接给网址时标题 / 频道 / 日期也从这里补 */
export async function youtubeDetail(video: ReferenceVideo): Promise<void> {
  const id = /[?&]v=([\w-]{11})/.exec(video.url)?.[1]
  if (!id) return
  const page = await httpGet(`https://www.youtube.com/watch?v=${id}&hl=zh-CN`, { timeoutMs: 20_000 })
  if (!page.ok) {
    video.transcriptNote = `观看页读不到（${page.error.slice(0, 60)}）`
    return
  }
  const player = extractJsonAfter(page.text, 'ytInitialPlayerResponse')
  const details = rec(rec(player ?? {}).videoDetails)
  if (!video.title) video.title = str(details.title)
  if (!video.author) video.author = str(details.author)
  const publishDate = str(rec(rec(rec(player ?? {}).microformat).playerMicroformatRenderer).publishDate)
  if (!video.published && publishDate) video.published = publishDate.slice(0, 10)
  const desc = str(details.shortDescription)
  if (desc) video.description = desc.slice(0, 1200)
  video.views = parseCount(str(details.viewCount)) ?? video.views
  video.durationSec = Number(str(details.lengthSeconds)) || video.durationSec
  /**
   * 点赞数：页面数据里没有一个叫 likeCount 的字段，只有界面上那个按钮的文字（「1.2万」）。
   * 按钮的结构 YouTube 改过好几版，所以不按路径找，而是**找带 LIKE 图标的那个按钮**：
   * 新版是 `buttonViewModel { iconName: 'LIKE', title: '1.2万' }`，老版是
   * `toggleButtonRenderer { defaultIcon: { iconType: 'LIKE' }, defaultText }`。两种都认。
   */
  const initial = extractJsonAfter(page.text, 'var ytInitialData') ?? extractJsonAfter(page.text, 'ytInitialData')
  if (initial) {
    for (const button of collectByKey(initial, 'buttonViewModel', 80)) {
      if (str(button.iconName) !== 'LIKE') continue
      const likes = parseCount(str(button.title))
      if (likes !== undefined && likes > 0) {
        video.likes = likes
        break
      }
    }
    if (video.likes === undefined) {
      for (const button of collectByKey(initial, 'toggleButtonRenderer', 20)) {
        if (str(rec(button.defaultIcon).iconType) !== 'LIKE') continue
        const likes = parseCount(ytText(button.defaultText))
        if (likes !== undefined && likes > 0) {
          video.likes = likes
          break
        }
      }
    }
    // 章节
    const chapters = collectByKey(initial, 'macroMarkersListItemRenderer', 40)
      .map((marker) => ({ startSec: clockSec(ytText(marker.timeDescription)) ?? -1, title: ytText(marker.title) }))
      .filter((marker) => marker.startSec >= 0 && marker.title)
    if (chapters.length) video.chapters = chapters
  }
  // 字幕轨：优先中文，没有就取英文 / 第一条（多数英文视频有自动字幕）
  const tracks = arr(rec(rec(rec(player ?? {}).captions).playerCaptionsTracklistRenderer).captionTracks).map(rec)
  const pick = tracks.find((track) => /^zh/i.test(str(track.languageCode))) ?? tracks.find((track) => /^en/i.test(str(track.languageCode))) ?? tracks[0]
  const label = pick ? ytText(pick.name) || str(pick.languageCode) : ''
  const base = str(pick?.baseUrl)
  if (base) {
    const res = await httpGet(`${base}&fmt=json3`, { timeoutMs: 20_000 })
    if (res.ok) {
      try {
        const events = arr(rec(JSON.parse(res.text)).events).map(rec)
        const lines = events
          .map((event) => arr(event.segs).map((seg) => str(rec(seg).utf8)).join(''))
          .map((line) => line.replace(/\s+/g, ' ').trim())
          .filter(Boolean)
        if (lines.length) {
          video.transcript = lines.join(' ')
          video.transcriptNote = `YouTube 字幕（${label}），${lines.length} 句`
          return
        }
      } catch {
        // 退回 XML
      }
    }
    const xml = await httpGet(base, { timeoutMs: 20_000 })
    if (xml.ok) {
      const lines = [...xml.text.matchAll(/<text[^>]*>([\s\S]*?)<\/text>/g)].map((hit) => stripTags(hit[1]).replace(/\s+/g, ' ').trim()).filter(Boolean)
      if (lines.length) {
        video.transcript = lines.join(' ')
        video.transcriptNote = `YouTube 字幕（${label}），${lines.length} 句`
        return
      }
    }
  }
  /**
   * 匿名请求拿不到字幕是常态：YouTube 2024 年之后给 timedtext 加了播放器令牌（pot），
   * 直接请求 baseUrl 会回空。yt-dlp 自己会算这个令牌 —— 装了它就借它下一份字幕（只下字幕，不下视频）。
   */
  const viaYtDlp = await ytDlpSubtitles(video.url)
  if (viaYtDlp) {
    video.transcript = viaYtDlp.text
    video.transcriptNote = `YouTube 字幕（yt-dlp 取的 ${viaYtDlp.lang}），${viaYtDlp.lines} 句`
    return
  }
  video.transcriptNote = tracks.length
    ? (await findYtDlp())
      ? '有字幕轨，但这次 yt-dlp 也没取回来（YouTube 限流或要求登录验证；过一会儿再试，或在设置里给 yt-dlp 配 cookies）'
      : '有字幕轨但取不回来（YouTube 对未登录请求限制了字幕接口；装上 yt-dlp 就能取：web_media_setup action=install_ytdlp）'
    : '这条没有字幕轨（原视频没开字幕）'
}

/** WebVTT / SRT → 一行行的文字（去掉时间轴、序号、样式标签，合并重复行） */
function parseSubtitleText(body: string): string[] {
  const out: string[] = []
  for (const raw of body.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line || line === 'WEBVTT' || /^\d+$/.test(line)) continue
    if (/^(NOTE|STYLE|Kind:|Language:)/i.test(line)) continue
    if (/-->/.test(line)) continue
    const text = line
      .replace(/<[^>]+>/g, '')
      .replace(/\s+/g, ' ')
      .trim()
    // 自动字幕会把同一句滚动输出好几遍
    if (text && text !== out[out.length - 1]) out.push(text)
  }
  return out
}

/**
 * 用 yt-dlp 只下字幕（不下视频）。没装 yt-dlp 就返回 null。
 *
 * `--write-subs --write-auto-subs`：先要人工字幕，没有就要自动字幕；`--skip-download` 不碰视频流。
 */
export async function ytDlpSubtitles(url: string): Promise<{ text: string; lines: number; lang: string } | null> {
  const bin = await findYtDlp()
  if (!bin) return null
  const dir = join(app.getPath('temp'), 'kb-research-subs')
  await mkdir(dir, { recursive: true })
  const stem = join(dir, createHash('sha1').update(url).digest('hex').slice(0, 16))
  const run = await runLogged(
    'research:subs',
    bin.path,
    [
      '--encoding',
      'utf-8',
      '--no-warnings',
      '--no-playlist',
      '--skip-download',
      '--write-subs',
      '--write-auto-subs',
      '--sub-langs',
      'zh-Hans,zh-Hant,zh,en,en-orig',
      '--sub-format',
      'vtt',
      '--convert-subs',
      'vtt',
      '-o',
      `${stem}.%(ext)s`,
      url
    ],
    { timeoutMs: 90_000, failOnNonZero: false, data: { url } }
  )
  try {
    const names = (await readdir(dir)).filter((name) => name.startsWith(basename(stem)) && name.endsWith('.vtt'))
    // 优先中文字幕文件（文件名里带语言码）
    const want = names.find((name) => /\.zh/i.test(name)) ?? names[0]
    if (!want) {
      mainLog('research', 'debug', 'yt-dlp 没取到字幕文件', { url, ok: run.ok, 文件: names.length })
      return null
    }
    const body = await readFile(join(dir, want), 'utf8')
    const lines = parseSubtitleText(body)
    await Promise.all(names.map((name) => rm(join(dir, name), { force: true }).catch(() => undefined)))
    if (!lines.length) return null
    const lang = /\.([\w-]+)\.vtt$/.exec(want)?.[1] ?? '未知语言'
    return { text: lines.join(' '), lines: lines.length, lang }
  } catch (error) {
    mainLog('research', 'debug', 'yt-dlp 字幕读取失败', { url, message: error instanceof Error ? error.message : String(error) })
    return null
  }
}

export async function findReferenceVideos(req: ReferenceVideoRequest): Promise<ReferenceVideoResult> {
  const query = String(req.query ?? '').trim()
  if (!query) return { ok: false, message: '缺少 query（同题材的关键词）', videos: [], sources: [] }
  const count = Math.max(1, Math.min(20, Math.round(req.count ?? 8)))
  const sort = req.sort === 'views' || req.sort === 'rate' ? req.sort : 'likes'
  const wantTranscript = req.withTranscript !== false
  const transcriptCount = Math.max(0, Math.min(6, Math.round(req.transcriptCount ?? 3)))
  const platforms = req.platforms?.length ? req.platforms : (['bilibili', 'youtube'] as const)
  const reports: ReferenceVideoResult['sources'] = []
  const started = Date.now()
  const videos: ReferenceVideo[] = []

  if (platforms.includes('bilibili')) {
    try {
      const list = await biliReferences(query, count)
      videos.push(...list)
      reports.push({ name: 'B 站', ok: true, count: list.length })
    } catch (error) {
      reports.push({ name: 'B 站', ok: false, count: 0, message: error instanceof Error ? error.message : String(error) })
    }
  }
  if (platforms.includes('youtube')) {
    const net = await youtubeReachable()
    if (!net.ok) reports.push({ name: 'YouTube', ok: false, count: 0, message: `当前网络连不上（${net.message.slice(0, 60)}）` })
    else {
      try {
        /**
         * 只匿名读结果页，**不走 Chrome 自动化那条路**。
         *
         * 取画面素材时用 Chrome 是必要的（要登录状态才看得到完整结果、才录得了屏），
         * 代价是接管用户的鼠标键盘十几秒。但这里只是查资料：为了「看看别人怎么讲」就把用户的
         * 屏幕和键鼠占住十几秒不划算，读不到就老实说读不到（模型会改用 B 站）。
         */
        const anon = await httpGet(`https://www.youtube.com/results?search_query=${encodeURIComponent(query)}&sp=EgIQAQ%3D%3D&hl=zh-CN`, { timeoutMs: 20_000 })
        const list = anon.ok ? youtubeReferences(anon.text, count) : []
        videos.push(...list)
        reports.push({
          name: 'YouTube',
          ok: list.length > 0,
          count: list.length,
          ...(list.length ? {} : { message: anon.ok ? '结果页里没解析出视频（可能被风控页拦了）' : `结果页读不到：${anon.error.slice(0, 80)}` })
        })
      } catch (error) {
        reports.push({ name: 'YouTube', ok: false, count: 0, message: error instanceof Error ? error.message : String(error) })
      }
    }
  }

  /**
   * 详情（点赞、简介、章节、字幕）要逐条请求，所以只查前面这些 —— 按播放量粗排后取 count + 4 条
   * （比 count 多几条：最终是按**点赞**排的，多留点候选才换得动位置；没查详情的拿不到点赞数，会沉到最后）。
   */
  videos.sort((a, b) => (b.views ?? 0) - (a.views ?? 0))
  const detailed = videos.slice(0, Math.min(videos.length, count + 4, 14))
  for (const [index, video] of detailed.entries()) {
    try {
      if (video.platform === 'bilibili') await biliDetail(video)
      else await youtubeDetail(video)
    } catch (error) {
      video.transcriptNote = `详情读取失败：${error instanceof Error ? error.message : String(error)}`
    }
    // 别把平台接口打太急
    if (index < detailed.length - 1) await wait(250)
  }
  for (const video of videos) {
    if (video.views && video.likes !== undefined) video.likeRate = Math.round((video.likes / Math.max(1, video.views)) * 10000) / 10000
  }
  // 最终排序：点赞 / 播放 / 点赞率
  videos.sort((a, b) => {
    if (sort === 'views') return (b.views ?? 0) - (a.views ?? 0)
    if (sort === 'rate') return (b.likeRate ?? 0) - (a.likeRate ?? 0)
    return (b.likes ?? 0) - (a.likes ?? 0) || (b.views ?? 0) - (a.views ?? 0)
  })
  const top = videos.slice(0, count)
  // 字幕只抓排在最前面的几条（一条字幕几千字，全抓会把上下文吃光）
  if (!wantTranscript || transcriptCount === 0) {
    for (const video of top) {
      delete video.transcript
      video.transcriptNote = '没抓字幕（withTranscript=false）'
    }
  } else {
    for (const video of top.slice(transcriptCount)) {
      if (video.transcript) {
        delete video.transcript
        video.transcriptNote = `有字幕但没返回（只返回前 ${transcriptCount} 条的字幕，要的话单独再查这一条）`
      }
    }
  }
  mainCount('research.referenceVideos')
  mainLog('research', 'info', '同题材参考视频', {
    query,
    结果: top.length,
    有字幕: top.filter((item) => item.transcript).length,
    ms: Date.now() - started,
    来源: reports.map((item) => `${item.name}:${item.ok ? item.count : '失败'}`)
  })
  return {
    ok: top.length > 0,
    message: top.length
      ? `找到 ${top.length} 条同题材视频（按${sort === 'views' ? '播放量' : sort === 'rate' ? '点赞率' : '点赞数'}排），${top.filter((item) => item.transcript).length} 条带字幕`
      : `一条都没找到：${reports.map((item) => `${item.name}${item.ok ? ' 0 条' : `失败（${item.message}）`}`).join('；')}`,
    videos: top,
    sources: reports
  }
}
