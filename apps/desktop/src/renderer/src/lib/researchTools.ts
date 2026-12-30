/**
 * 写稿用的三个对话工具：`research_topic`（查资料）、`find_reference_videos`（同题材高赞视频）、
 * `check_originality`（查重）。
 *
 * ## 为什么要加这一组
 *
 * 用户的反馈是「AI 在编写文章方面的能力还很差」。原因不在模型本身，在**手里没料**：
 * 以前写稿这一步只有一个 `web_search`（厂商的联网插件，回一段模型自己写的总结），
 * 于是稿子只能靠模型的记忆，数字含糊、没有出处、结构套路化。
 *
 * 这组工具补的是写稿前那一步：
 * - **资料**：百科的背景和时间线、学术文献（带被引次数和 DOI）、新闻报道（带媒体名和日期）、
 *   以及要用的那几篇的**正文**。写出来的每个数字都能说出哪来的。
 * - **参考**：同题材博主里点赞高的那些视频 —— 它们的标题、开头、章节结构、讲法是被验证过的。
 *   看它们是为了**学结构和角度**，不是为了抄句子。
 * - **查重**：写完和参考材料逐句比一遍，雷同的段落报出来让模型自己改。
 *
 * ## 合规（这件事必须写在代码里，不能只靠提示词）
 *
 * - 参考视频的字幕、文章正文只进上下文供分析，**不落盘、不进素材库**；
 * - 每个工具的返回里都带着 {@link ORIGINALITY_RULES}，而且 `check_originality` 会算出实际的重合度 ——
 *   模型说「我没抄」和程序量出来「有一段 23 个字和参考完全一样」是两件事。
 */
import type { AgentToolResult } from './agentTools'
import { toolEditor as useEditor } from '../store'
import { previewLog } from '@kb/preview-engine'
import type { AssetTranscript } from '@kb/project-schema'
import {
  RESEARCH_KIND_LABEL,
  formatCount,
  type ReferenceVideo,
  type ResearchItem,
  type ResearchKind,
  type ResearchResult
} from '../../../shared/research'
import { citeLine, factCheck, listSources, pickEvidence, registerSource, type LedgerKind, type LedgerSource } from './researchLedger'

/**
 * 第二批加的三个：
 * - `research_brief`：一次查清一组问题（多角度并行检索 + 读正文 + 每份资料挑出要点），资料全部编号进资料库；
 * - `read_video`：把一条视频当资料读（字幕；没字幕就下音频交给转写引擎）；
 * - `verify_facts`：拿稿子和资料库逐句对数字、引语、「研究显示」这类说法。
 */
export const RESEARCH_TOOL_NAMES = new Set([
  'research_topic',
  'read_article',
  'find_reference_videos',
  'check_originality',
  'research_brief',
  'read_video',
  'verify_facts'
])

type Raw = Record<string, unknown>

const json = (value: unknown): AgentToolResult => ({ content: JSON.stringify(value) })
const fail = (message: string, extra?: Raw): AgentToolResult => json({ ok: false, message, visualEdit: false, ...(extra ?? {}) })
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')
const num = (v: unknown): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() && Number.isFinite(Number(v)) ? Number(v) : undefined
const cut = (text: string, max: number): string => (text.length > max ? `${text.slice(0, max)}…` : text)

/** 每个工具都附一遍：模型容易在「参考」和「照搬」之间滑过去 */
export const ORIGINALITY_RULES = [
  '这些资料和参考视频**只用来了解事实、学结构和角度，不是用来抄的**：',
  '① 句子必须自己写 —— 不要原样搬参考里的任何一句话（连续 12 个字以上和参考相同就算抄）；',
  '② 别人的观点、结论、独家采访要么不用，要么点名说「某某的说法是…」；',
  '③ 事实、数字、时间、引语只能来自上面的资料，并在稿子里（或给用户的汇报里）写明出处和发布时间；',
  '④ 查到的东西互相矛盾、或者只有一个来源时，在稿子里说清这一点，不要当成定论；',
  '⑤ 写完调 check_originality 把稿子和参考比一遍，重合的段落改掉再配音。'
].join('\n')

// ── research_topic ───────────────────────────────────────────────────────

const KIND_ALIAS: Record<string, ResearchKind> = {
  encyclopedia: 'encyclopedia',
  wiki: 'encyclopedia',
  百科: 'encyclopedia',
  paper: 'paper',
  papers: 'paper',
  文献: 'paper',
  论文: 'paper',
  学术: 'paper',
  news: 'news',
  新闻: 'news',
  报道: 'news',
  stats: 'stats',
  data: 'stats',
  数据: 'stats',
  统计: 'stats',
  web: 'web',
  网页: 'web',
  网站: 'web',
  知乎: 'web',
  wechat: 'wechat',
  weixin: 'wechat',
  公众号: 'wechat',
  微信: 'wechat',
  book: 'book',
  books: 'book',
  书: 'book',
  书籍: 'book',
  图书: 'book'
}

function kindList(value: unknown): ResearchKind[] {
  const raw = Array.isArray(value) ? value : typeof value === 'string' ? value.split(/[,，、;\s]+/) : []
  const out = raw.map((item) => KIND_ALIAS[String(item).trim().toLowerCase()]).filter((item): item is ResearchKind => Boolean(item))
  return [...new Set(out)]
}

/** 一条资料在返回里长什么样（文献把被引次数和 DOI 摆出来：写稿时要知道哪篇有分量） */
function itemView(item: ResearchItem, index: number, sourceId?: string): Raw {
  return {
    编号: index + 1,
    ...(sourceId ? { 资料编号: sourceId } : {}),
    类别: RESEARCH_KIND_LABEL[item.kind],
    标题: cut(item.title, 120),
    出处: item.source,
    ...(item.authors ? { 作者: item.authors } : {}),
    ...(item.published ? { 时间: item.published } : {}),
    ...(item.citedBy !== undefined ? { 被引: item.citedBy } : {}),
    ...(item.doi ? { DOI: item.doi } : {}),
    ...(item.openAccess === false ? { 全文: '要订阅（只有摘要）' } : {}),
    ...(item.tldr ? { 一句话结论: `${item.tldr}（模型生成的概括，引用前对一下摘要）` } : {}),
    ...(item.summary ? { 摘要: item.summary } : {}),
    ...(item.excerpts?.length ? { 书里的原文片段: item.excerpts } : {}),
    链接: item.url
  }
}

/** 检索结果登记进资料库（只有摘要的先按 snippet 记，读了正文再升级） */
function registerItem(item: ResearchItem): LedgerSource {
  return registerSource({
    kind: RESEARCH_KIND_LABEL[item.kind] as LedgerKind,
    title: item.title,
    url: item.url,
    outlet: item.source,
    author: item.authors,
    published: item.published,
    text: [item.summary, item.tldr, ...(item.excerpts ?? [])].filter(Boolean).join('\n'),
    depth: 'snippet'
  })
}

/** 读到的正文登记进资料库：搜索给的地址（可能是跳转链接）和读到的原文地址算同一份 */
/**
 * 读正文拿到的标题和搜索结果给的标题对不上时用搜索结果的：
 * 有的站 h1 / og:title 是界面文字（实测万方的页面标题读出来是「检索历史 清除」），引用时写这个就闹笑话了。
 */
function articleTitle(read: string | undefined, searched: string): string {
  const a = (read ?? '').trim()
  if (!a) return searched
  if (!searched || a.includes(searched) || searched.includes(a)) return a
  const grams = (text: string): Set<string> => {
    const clean = text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')
    const out = new Set<string>()
    for (let i = 0; i + 2 <= clean.length; i += 1) out.add(clean.slice(i, i + 2))
    return out
  }
  const ga = grams(a)
  const shared = [...grams(searched)].filter((gram) => ga.has(gram)).length
  return shared >= 2 ? a : searched
}

function registerArticle(
  article: { url: string; title?: string; siteName?: string; published?: string; author?: string; text?: string },
  fallback: { kind: LedgerKind; title: string; url: string; outlet?: string }
): LedgerSource {
  return registerSource({
    kind: fallback.kind,
    title: articleTitle(article.title, fallback.title),
    url: article.url || fallback.url,
    aliases: [fallback.url],
    outlet: article.siteName || fallback.outlet,
    author: article.author,
    published: article.published?.slice(0, 10),
    text: article.text,
    depth: 'fulltext'
  })
}

/** 只给网址时按网址猜类别（公众号 / 视频站 / 其它网页） */
function kindFromUrl(url: string): LedgerKind {
  if (/mp\.weixin\.qq\.com/i.test(url)) return '公众号文章'
  if (/bilibili\.com|youtube\.com|youtu\.be|douyin\.com|ixigua\.com|vimeo\.com|ted\.com/i.test(url)) return '视频'
  if (/doi\.org|europepmc|ncbi\.nlm\.nih\.gov|arxiv\.org|sciencedirect|springer|wiley|nature\.com|thelancet|bmj\.com|cnki/i.test(url)) return '学术文献'
  if (/wikipedia\.org|baike\.baidu\.com/i.test(url)) return '百科'
  if (/book\.douban\.com|openlibrary\.org|archive\.org\/details/i.test(url)) return '书籍'
  return '网页'
}

async function researchTool(args: Raw): Promise<AgentToolResult> {
  const query = str(args.query)
  if (!query) return fail('缺少 query（要查什么，写成一个具体的问题或主题）')
  const kinds = kindList(args.kinds)
  const readTop = Math.max(0, Math.min(5, Math.round(num(args.readTop) ?? 0)))
  useEditor.getState().setStatus(`正在查资料：${cut(query, 20)}…`)
  const result = await window.desktop
    .researchSearch({ query, kinds: kinds.length ? kinds : undefined, perKind: num(args.perKind), lang: args.lang === 'en' ? 'en' : 'zh' })
    .finally(() => useEditor.getState().setStatus(''))
  if (!result.items.length) {
    return json({
      ok: false,
      message: result.message,
      visualEdit: false,
      来源情况: result.sources.map((item) => `${item.name}：${item.ok ? `${item.count} 条` : `失败（${item.message}）`}`),
      怎么办:
        '① 换个说法（更短、更具体的主体名）再查一次；② 外国的人物 / 事件用**英文**查（lang="en"，文献和报道都全得多）；' +
        '③ 只要某一类就传 kinds（["paper"] 只查文献）；④ 这几个来源都连不上时在「设置 → AI 剪辑 → 联网素材」里填代理。'
    })
  }
  // 全部登记进资料库：写稿时按编号引用（[S3]），verify_facts 按编号核对
  const ledgerIds = result.items.map((item) => registerItem(item).id)
  /** 正文：模型指定要读前几条时，并发读回来（读正文要真的跑一遍页面，几秒一篇） */
  const articles: Raw[] = []
  if (readTop > 0) {
    useEditor.getState().setStatus(`正在读 ${readTop} 篇正文…`)
    const targets = result.items.slice(0, readTop)
    const loaded = await Promise.all(
      targets.map((item) => window.desktop.researchArticle({ url: item.url, maxChars: num(args.maxChars) ?? 8000 }).catch(() => null))
    ).finally(() => useEditor.getState().setStatus(''))
    loaded.forEach((article, index) => {
      const item = targets[index]
      if (!item) return
      if (!article?.ok || !article.text) {
        articles.push({ 资料编号: ledgerIds[index], 标题: cut(item.title, 60), 链接: item.url, 读取失败: article?.message ?? '打不开' })
        return
      }
      const source = registerArticle(article, { kind: RESEARCH_KIND_LABEL[item.kind] as LedgerKind, title: item.title, url: item.url, outlet: item.source })
      articles.push({
        资料编号: source.id,
        标题: article.title || cut(item.title, 60),
        出处: article.siteName || item.source,
        ...(article.published ? { 时间: article.published.slice(0, 10) } : {}),
        字数: article.chars,
        链接: article.url,
        正文: article.text
      })
    })
  }
  const papers = result.items.filter((item) => item.kind === 'paper')
  previewLog.log('agent', 'info', '查资料完成', { query, 条: result.items.length, 读正文: articles.length })
  return json({
    ok: true,
    message: result.message,
    visualEdit: false,
    问题: query,
    资料: result.items.map((item, index) => itemView(item, index, ledgerIds[index])),
    ...(articles.length ? { 正文: articles } : {}),
    ...(result.sources.some((item) => !item.ok)
      ? { 不可用的来源: result.sources.filter((item) => !item.ok).map((item) => `${item.name}：${cut(item.message ?? '失败', 80)}`) }
      : {}),
    ...(papers.length
      ? {
        文献怎么用:
          `被引次数高的（这里最高 ${Math.max(...papers.map((item) => item.citedBy ?? 0))} 次）说明在领域里站得住，优先用它的结论；` +
          'arXiv 是预印本、没过同行评审，引用时要说明；只有摘要的不要替它脑补细节。' +
          '**先看标题和摘要对不对题**：文献库的相关度只保证沾到关键词，不保证讲的是同一件事。'
      }
      : {}),
    /**
     * 文献库（OpenAlex / Crossref / arXiv）基本只收英文标题和摘要。中文关键词查出来的文献常常只是沾了一点边，
     * 而模型会老老实实把它当成支持材料引用 —— 所以这里直接要求它用英文术语再查一次。
     */
    ...(!/[A-Za-z]{2,}/.test(query) && /[\u3400-\u9fff]/.test(query) && (!kinds.length || kinds.includes('paper'))
      ? {
        文献要用英文再查一遍:
          '刚才是中文关键词，英文文献库基本查不准。把主题换成**英文学术术语**再调一次（kinds:["paper"], lang:"en"），' +
          '例如「间歇性断食 代谢」→「intermittent fasting metabolism」、「斯大林格勒 伤亡」→「Stalingrad casualties」。'
      }
      : {}),
    原创要求: ORIGINALITY_RULES,
    下一步:
      '挑 2–4 条最相关的 → 要细节就 read_article 读正文 → 按「事实 | 数字 / 原话 | 出处（资料编号）」列一张事实表 → 再写稿。' +
      '稿子里的每个数字句末标资料编号（如 [S3]）；写完 verify_facts 核对数字和引语，再 check_originality 查重。' +
      '要一次查清好几个问题用 research_brief（并行查、自动读正文、挑要点）。'
  })
}

async function articleTool(args: Raw): Promise<AgentToolResult> {
  const url = str(args.url)
  if (!/^https?:\/\//i.test(url)) return fail('要给 http(s) 开头的网址')
  useEditor.getState().setStatus('正在读网页正文…')
  const out = await window.desktop.researchArticle({ url, maxChars: num(args.maxChars) }).finally(() => useEditor.getState().setStatus(''))
  if (!out.ok) {
    return fail(out.message, {
      怎么办: '这个页面读不出正文（要登录 / 反爬 / 纯视频页）：换一条来源，或者用 screenshot_webpage 把它截成图当画面用（截图不等于读到了内容，别凭截图编正文）。'
    })
  }
  const source = registerArticle(out, { kind: kindFromUrl(out.url || url), title: out.title || url, url, outlet: out.siteName })
  return json({
    ok: true,
    message: out.message,
    visualEdit: false,
    资料编号: source.id,
    标题: out.title,
    出处: out.siteName,
    ...(out.author ? { 作者: out.author } : {}),
    ...(out.published ? { 时间: out.published.slice(0, 10) } : {}),
    字数: out.chars,
    ...(out.truncated ? { 说明: '正文太长，只给了开头一段；要后面的内容就把 maxChars 调大' } : {}),
    链接: out.url,
    正文: out.text,
    原创要求: ORIGINALITY_RULES
  })
}

// ── find_reference_videos ────────────────────────────────────────────────

/** 视频登记进资料库：同题材参考视频单独记一类（核对时只被它支持的数字会被点出来：博主的说法要再找一手来源） */
function registerVideo(video: ReferenceVideo, kind: LedgerKind): LedgerSource {
  return registerSource({
    kind,
    title: video.title,
    url: video.url,
    outlet: `${video.platform === 'bilibili' ? 'B 站' : 'YouTube'}${video.author ? ` · ${video.author}` : ''}`,
    author: video.author,
    published: video.published,
    text: [video.description, video.chapters?.map((item) => item.title).join('；'), video.transcript].filter(Boolean).join('\n'),
    depth: video.transcript ? 'fulltext' : 'snippet'
  })
}

function videoView(video: ReferenceVideo, index: number, sourceId?: string): Raw {
  return {
    编号: index + 1,
    ...(sourceId ? { 资料编号: sourceId } : {}),
    平台: video.platform === 'bilibili' ? 'B 站' : 'YouTube',
    标题: cut(video.title, 100),
    博主: video.author,
    ...(video.durationSec ? { 时长: `${Math.floor(video.durationSec / 60)}:${String(Math.round(video.durationSec % 60)).padStart(2, '0')}` } : {}),
    ...(video.published ? { 发布: video.published } : {}),
    播放: formatCount(video.views),
    点赞: formatCount(video.likes),
    ...(video.favorites !== undefined ? { 收藏: formatCount(video.favorites) } : {}),
    ...(video.likeRate !== undefined ? { 点赞率: `${(video.likeRate * 100).toFixed(2)}%` } : {}),
    ...(video.chapters?.length
      ? { 章节: video.chapters.slice(0, 20).map((item) => `${Math.floor(item.startSec / 60)}:${String(item.startSec % 60).padStart(2, '0')} ${cut(item.title, 30)}`) }
      : {}),
    ...(video.description ? { 简介: cut(video.description, 400) } : {}),
    ...(video.transcript ? { 字幕: video.transcript } : {}),
    ...(video.transcriptNote && !video.transcript ? { 字幕情况: video.transcriptNote } : {}),
    链接: video.url
  }
}

async function referenceVideosTool(args: Raw): Promise<AgentToolResult> {
  const query = str(args.query)
  if (!query) return fail('缺少 query（同题材的关键词，例如「二战 转折点 纪录片」「iPhone 17 测评」）')
  const platformsRaw = Array.isArray(args.platforms) ? args.platforms.map((item) => String(item).trim().toLowerCase()) : []
  const platforms = platformsRaw.filter((item): item is 'bilibili' | 'youtube' => item === 'bilibili' || item === 'youtube')
  useEditor.getState().setStatus(`正在找同题材的高赞视频：${cut(query, 20)}…`)
  const result = await window.desktop
    .researchReferenceVideos({
      query,
      platforms: platforms.length ? platforms : undefined,
      count: num(args.count),
      sort: args.sort === 'views' || args.sort === 'rate' ? args.sort : 'likes',
      withTranscript: args.withTranscript !== false,
      transcriptCount: num(args.transcriptCount)
    })
    .finally(() => useEditor.getState().setStatus(''))
  if (!result.videos.length) {
    return json({
      ok: false,
      message: result.message,
      visualEdit: false,
      来源情况: result.sources.map((item) => `${item.name}：${item.ok ? `${item.count} 条` : `失败（${item.message}）`}`),
      怎么办: '换关键词再找一次（题材词 + 内容词，别太长）；只搜 B 站就传 platforms:["bilibili"]（当前网络连不上 YouTube 时它才是唯一的来源）。'
    })
  }
  const withText = result.videos.filter((item) => item.transcript).length
  previewLog.log('agent', 'info', '同题材参考视频', { query, 条: result.videos.length, 带字幕: withText })
  return json({
    ok: true,
    message: result.message,
    visualEdit: false,
    题材: query,
    参考视频: result.videos.map((video, index) => videoView(video, index, registerVideo(video, '同题材参考视频').id)),
    ...(result.sources.some((item) => !item.ok)
      ? { 不可用的平台: result.sources.filter((item) => !item.ok).map((item) => `${item.name}：${cut(item.message ?? '失败', 80)}`) }
      : {}),
    怎么看这些数据:
      '点赞数看绝对量、点赞率（点赞 / 播放）看内容质量 —— 点赞率高说明看完的人认可，比单纯播放高更值得学。' +
      '发布时间近的说明这个角度现在还有人看。',
    该学什么:
      '① **选题角度**：同一个主题，这几条各自切的是哪个角度？哪个角度还没人讲透？' +
      '② **开头 15 秒**：第一句说了什么（反常识结论 / 冲突 / 数字 / 提问）？' +
      '③ **结构**：看章节和字幕的段落 —— 分几段、每段多长、什么时候抛结论、怎么过渡；' +
      '④ **信息密度**：多久给一个新信息、有没有废话；⑤ **标题怎么起**。',
    不该做什么: '不要照搬他们的句子、标题、独家观点和未经核实的说法。事实和数字要自己用 research_topic 查一遍。',
    原创要求: ORIGINALITY_RULES,
    下一步: '从这几条里总结出 2–3 个「他们都在用、而且有效」的做法，再定自己的角度和结构 → research_topic 查事实 → 写稿 → check_originality 查重。'
  })
}

// ── check_originality ────────────────────────────────────────────────────

/** 中日韩字符、字母、数字算内容；标点空格不算（「，的」这种重合没有意义） */
export function normalizeForCompare(text: string): string {
  return text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')
}

/**
 * 两段文字里最长的连续相同片段（在归一化后的字符串上做）。
 *
 * 用后缀自动机之类的做法当然更快，但这里的量级是几千字 × 几篇，滑动窗口足够，
 * 而且好读 —— 查重这种会被用来背书「我的稿子是原创的」的功能，实现必须让人看得懂。
 * 为了不退化成 O(n²·m)，先用长度为 MIN_HIT 的指纹集合求交集，再从命中处往两边扩。
 */
export const MIN_HIT = 12

/** 自检脚本也用它（导出只是为了能单独测这段算法） */
export function longestOverlap(draft: string, source: string): { length: number; text: string } {
  if (draft.length < MIN_HIT || source.length < MIN_HIT) return { length: 0, text: '' }
  const grams = new Map<string, number[]>()
  for (let i = 0; i + MIN_HIT <= source.length; i += 1) {
    const key = source.slice(i, i + MIN_HIT)
    const at = grams.get(key)
    if (at) {
      if (at.length < 64) at.push(i)
    } else grams.set(key, [i])
  }
  let best = { length: 0, text: '' }
  for (let i = 0; i + MIN_HIT <= draft.length; i += 1) {
    const hits = grams.get(draft.slice(i, i + MIN_HIT))
    if (!hits) continue
    for (const start of hits) {
      let len = MIN_HIT
      while (i + len < draft.length && start + len < source.length && draft[i + len] === source[start + len]) len += 1
      if (len > best.length) best = { length: len, text: draft.slice(i, i + len) }
    }
    // 已经命中的那一段跳过去，不用逐字再扫一遍
    if (best.length > MIN_HIT) i += best.length - MIN_HIT
  }
  return best
}

/** 稿子按句切开，逐句找它在参考材料里的最长重合 */
function sentences(text: string): string[] {
  return text
    .split(/(?<=[。！？!?；;\n])/)
    .map((item) => item.trim())
    .filter((item) => normalizeForCompare(item).length >= MIN_HIT)
}

async function originalityTool(args: Raw): Promise<AgentToolResult> {
  const draft = str(args.draft)
  if (!draft) return fail('缺少 draft（要查重的稿子全文）')
  const rawSources = Array.isArray(args.sources) ? args.sources : args.sources ? [args.sources] : []
  const urls = rawSources.map((item) => str(item)).filter((item) => /^https?:\/\//i.test(item))
  const texts = rawSources.map((item) => str(item)).filter((item) => item && !/^https?:\/\//i.test(item) && !/^S\d{1,3}$/i.test(item))
  // sources 里也可以直接写资料编号（"S3"）：取资料库里读过的正文 / 字幕
  const byId = rawSources
    .map((item) => str(item).toUpperCase())
    .filter((item) => /^S\d{1,3}$/.test(item))
    .map((id) => listSources().find((source) => source.id === id))
    .filter((source): source is LedgerSource => Boolean(source?.text))
  /**
   * 什么都没给：拿资料库里**读过全文**的那些（文章正文、视频字幕）来比 —— 写稿前查过、读过的东西就是最可能被照搬的东西。
   */
  const pool = !urls.length && !texts.length && !byId.length ? listSources().filter((source) => source.depth === 'fulltext' && source.text.length > 200).slice(-12) : byId
  if (!urls.length && !texts.length && !pool.length) {
    return fail('要给 sources：参考材料的原文（字符串数组）、参考网页的网址（会自动读正文）或资料编号（"S3"）。资料库里还没有读过的正文 / 字幕')
  }
  const loaded: Array<{ name: string; text: string }> = [
    ...texts.map((text, index) => ({ name: `材料 ${index + 1}`, text })),
    ...pool.map((source) => ({ name: `${source.id} ${cut(source.title, 40)}`, text: source.text }))
  ]
  const failedUrls: string[] = []
  if (urls.length) {
    useEditor.getState().setStatus(`正在读 ${urls.length} 篇参考材料…`)
    const pages = await Promise.all(urls.slice(0, 6).map((url) => window.desktop.researchArticle({ url, maxChars: 20_000 }).catch(() => null))).finally(() =>
      useEditor.getState().setStatus('')
    )
    pages.forEach((page, index) => {
      const url = urls[index] ?? ''
      if (page?.ok && page.text) loaded.push({ name: page.title || url, text: page.text })
      else failedUrls.push(url)
    })
  }
  if (!loaded.length) return fail('参考材料一篇都没读到（网址都打不开）：把参考原文直接贴进 sources', { 打不开: failedUrls })

  const draftNorm = normalizeForCompare(draft)
  const perSource = loaded.map((source) => {
    const hit = longestOverlap(draftNorm, normalizeForCompare(source.text))
    return { name: source.name, 最长重合字数: hit.length, 重合片段: hit.length >= MIN_HIT ? cut(hit.text, 80) : '' }
  })
  // 逐句看：哪几句和参考雷同（给模型指出来改哪里）
  const flagged: Raw[] = []
  const normalizedSources = loaded.map((source) => normalizeForCompare(source.text))
  for (const sentence of sentences(draft)) {
    const norm = normalizeForCompare(sentence)
    let worst = { length: 0, name: '', text: '' }
    for (const [index, source] of normalizedSources.entries()) {
      const hit = longestOverlap(norm, source)
      if (hit.length > worst.length) worst = { length: hit.length, name: loaded[index]?.name ?? '', text: hit.text }
    }
    if (worst.length >= MIN_HIT) {
      flagged.push({
        稿子里的句子: cut(sentence, 100),
        重合字数: worst.length,
        和哪份材料: cut(worst.name, 60),
        重合的片段: cut(worst.text, 80),
        占这句的比例: `${Math.round((worst.length / Math.max(1, norm.length)) * 100)}%`
      })
    }
  }
  const worstLen = Math.max(0, ...perSource.map((item) => item.最长重合字数))
  const verdict =
    worstLen >= 25 || flagged.length >= 3
      ? '不通过：有成段照搬的痕迹，必须改'
      : worstLen >= MIN_HIT
        ? '要改：有几处连续雷同，把那几句用自己的话重写'
        : '通过：没有发现连续雷同的片段'
  previewLog.log('agent', 'info', '稿子查重', { 字数: draft.length, 材料: loaded.length, 最长重合: worstLen, 可疑句: flagged.length })
  return json({
    ok: true,
    message: `${verdict}（稿子 ${draft.length} 字，比了 ${loaded.length} 份材料，最长连续重合 ${worstLen} 字）`,
    visualEdit: false,
    结论: verdict,
    逐份材料: perSource,
    ...(flagged.length ? { 要改的句子: flagged } : {}),
    ...(failedUrls.length ? { 没读到的材料: failedUrls } : {}),
    判定标准: `连续 ${MIN_HIT} 个字（归一化后，不算标点空格）以上相同就算雷同；25 字以上或 3 句以上算成段照搬。`,
    说明:
      '这是**机械比对**，只能查出字面雷同。它查不出「换了措辞但观点、结构、案例全是别人的」—— 那同样是抄，要靠你自己把握：' +
      '观点和独家信息要点名出处，结构可以学但要按自己的内容重排。',
    下一步: flagged.length ? '把上面「要改的句子」逐句用自己的话重写（信息保留、措辞全换），改完再调一次确认。' : '可以继续：generate_voiceover 配音。'
  })
}

// ── read_video ───────────────────────────────────────────────────────────

const mmss = (sec: number): string => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`

/** 转写结果 → 带时间点的文字（给模型看，引用时能说「第 12 分钟」）+ 纯文字（进资料库核对用） */
function transcriptText(transcript: AssetTranscript): { timed: string; plain: string } {
  const segments = transcript.segments?.length
    ? transcript.segments.map((segment) => ({ startMs: segment.startMs, text: segment.text }))
    : (() => {
      // 没有分句就按 24 个词一段拼
      const out: Array<{ startMs: number; text: string }> = []
      for (let i = 0; i < transcript.words.length; i += 24) {
        const chunk = transcript.words.slice(i, i + 24)
        out.push({ startMs: chunk[0]?.startMs ?? 0, text: chunk.map((word) => word.word).join('') })
      }
      return out
    })()
  const lines = segments.map((segment) => ({ at: segment.startMs / 1000, text: segment.text.trim() })).filter((line) => line.text)
  return { timed: lines.map((line) => `[${mmss(line.at)}] ${line.text}`).join('\n'), plain: lines.map((line) => line.text).join(' ') }
}

/** 字符串 → 短哈希（给临时转写任务起一个稳定的 id） */
function shortHash(text: string): string {
  let h = 5381
  for (let i = 0; i < text.length; i += 1) h = ((h << 5) + h + text.charCodeAt(i)) | 0
  return (h >>> 0).toString(16)
}

async function videoTool(args: Raw): Promise<AgentToolResult> {
  const url = str(args.url)
  if (!/^https?:\/\//i.test(url)) return fail('要给视频网址（B 站 / YouTube / 抖音 / TED / Vimeo… yt-dlp 认得的站点都行）')
  const transcribe = args.transcribe !== false
  const maxChars = Math.max(1000, Math.min(40_000, Math.round(num(args.maxChars) ?? 12_000)))
  useEditor.getState().setStatus('正在读视频：取标题、章节和字幕…')
  const out = await window.desktop
    .researchVideo({ url, maxMinutes: num(args.maxMinutes), transcribe })
    .finally(() => useEditor.getState().setStatus(''))
  if (!out.ok) {
    return fail(out.message, { 怎么办: '确认网址能打开；要登录才能看的视频读不了；抖音 / 小红书这类常要 cookies（设置 → AI 剪辑 → 联网素材）。' })
  }
  let timed = out.transcript ?? ''
  let plain = out.transcript ?? ''
  let note = out.transcriptNote ?? ''
  if (!plain && out.audioPath && transcribe) {
    useEditor.getState().setStatus(`视频没有字幕，正在转写音频（约 ${Math.max(1, Math.round((out.audioSec ?? 0) / 60))} 分钟）…`)
    const engine = str(args.engine)
    const asr = await window.desktop
      .transcribeAsset({ assetId: `websrc-${shortHash(out.url)}`, filePath: out.audioPath, force: true, ...(engine ? { providerId: engine as never } : {}) })
      .catch((error: unknown) => ({ ok: false as const, message: error instanceof Error ? error.message : String(error), assetId: '', transcript: undefined }))
      .finally(() => useEditor.getState().setStatus(''))
    if (asr.ok && asr.transcript) {
      const text = transcriptText(asr.transcript)
      timed = text.timed
      plain = text.plain
      note = `没有字幕，用转写引擎（${asr.transcript.provider}${asr.transcript.modelId ? ` · ${asr.transcript.modelId}` : ''}）转了约 ${Math.max(1, Math.round((out.audioSec ?? 0) / 60))} 分钟的音频`
    } else {
      note = `${note}；转写失败：${asr.message}（设置 → 语音识别里配好引擎，或者换一条有字幕的视频）`
    }
  }
  const source = registerSource({
    kind: '视频',
    title: out.title || url,
    url: out.url,
    aliases: [url],
    outlet: `${out.platform ?? '视频'}${out.author ? ` · ${out.author}` : ''}`,
    author: out.author,
    published: out.published,
    text: [out.description, out.chapters?.map((item) => item.title).join('；'), plain].filter(Boolean).join('\n'),
    depth: plain ? 'fulltext' : 'snippet'
  })
  previewLog.log('agent', 'info', '读视频资料', { url: out.url, 字数: plain.length, 转写: !out.transcript && Boolean(plain) })
  const shown = timed.length > maxChars ? `${timed.slice(0, maxChars)}…` : timed
  return json({
    ok: true,
    message: plain ? `读到 ${plain.length} 字（${note || '字幕'}）` : out.message,
    visualEdit: false,
    资料编号: source.id,
    标题: out.title,
    平台: out.platform,
    ...(out.author ? { 作者或频道: out.author } : {}),
    ...(out.published ? { 发布: out.published } : {}),
    ...(out.durationSec ? { 时长: mmss(out.durationSec) } : {}),
    ...(out.views !== undefined ? { 播放: formatCount(out.views) } : {}),
    ...(out.likes !== undefined ? { 点赞: formatCount(out.likes) } : {}),
    ...(out.chapters?.length ? { 章节: out.chapters.slice(0, 30).map((item) => `${mmss(item.startSec)} ${cut(item.title, 40)}`) } : {}),
    ...(out.description ? { 简介: cut(out.description, 600) } : {}),
    文字来源: note || (plain ? '字幕' : '没有字幕'),
    ...(shown ? { 文字: shown } : {}),
    ...(timed.length > maxChars ? { 说明: `文字太长，只给了前 ${maxChars} 字（全文已进资料库，verify_facts 核对时会用到）；要后面的内容把 maxChars 调大` } : {}),
    链接: out.url,
    怎么用:
      '这是**一手说法**（讲者自己说的话）：引用时写清是谁、在哪条视频、什么时候说的，句末标资料编号；' +
      '原话要逐字对上才加引号，转述就别加；讲者的个人观点要点名，不能写成定论。自动字幕 / 转写可能有错字，关键数字最好再用 research_topic 找文字来源对一下。',
    原创要求: ORIGINALITY_RULES
  })
}

// ── research_brief ───────────────────────────────────────────────────────

async function mapLimit<T, R>(items: T[], limit: number, job: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length)
  let next = 0
  const worker = async (): Promise<void> => {
    while (next < items.length) {
      const index = next
      next += 1
      out[index] = await job(items[index] as T, index)
    }
  }
  await Promise.all(Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, worker))
  return out
}

/** 读正文时先挑哪类（新闻 / 网页 / 公众号细节最多；文献只有开放获取的读得到） */
const READ_ORDER: ResearchKind[] = ['web', 'news', 'wechat', 'stats', 'encyclopedia', 'paper', 'book']

function readable(item: ResearchItem): boolean {
  if (/\.pdf(?:$|[?#])/i.test(item.url)) return false
  if (item.kind === 'paper') return item.openAccess === true || /europepmc\.org|ncbi\.nlm\.nih\.gov|arxiv\.org/i.test(item.url)
  return true
}

/**
 * 一次查清一组问题。
 *
 * 做法借鉴 STORM（斯坦福的「多视角提问 → 检索 → 成文」）和 GPT Researcher（拆子问题 → 并行检索 → 读全文 → 带引用汇总）：
 * 问题由模型自己按角度拆好传进来（定义 / 关键数据 / 机制 / 争议与反方 / 最新进展 / 案例），这里负责并行查、读正文、
 * 每份资料挑出和问题最相关的几句、全部编号进资料库。模型拿到的是「问题 → 带编号的要点」，而不是一堆链接。
 */
async function briefTool(args: Raw): Promise<AgentToolResult> {
  const topic = str(args.topic)
  const asked = Array.isArray(args.questions) ? args.questions.map((item) => str(item)).filter(Boolean) : []
  if (!topic && !asked.length) return fail('缺少 topic（主题）和 questions（要查清楚的几个具体问题，按角度拆：定义、关键数据、原因、争议、最新进展、案例）')
  const questions = [...new Set(asked.length ? asked : [topic])].slice(0, 8)
  const kinds = kindList(args.kinds)
  const lang = args.lang === 'en' ? 'en' : 'zh'
  const readPer = Math.max(0, Math.min(3, Math.round(num(args.readPerQuestion) ?? 1)))
  const started = Date.now()

  useEditor.getState().setStatus(`正在查 ${questions.length} 个问题…`)
  const results = await mapLimit(questions, 3, (question) =>
    window.desktop.researchSearch({ query: question, kinds: kinds.length ? kinds : undefined, perKind: 4, lang }).catch((): ResearchResult | null => null)
  )
  // 每个问题挑要读正文的（同一篇只读一次；最多读 10 篇，一篇几秒）
  const picks: Array<{ question: number; item: ResearchItem }> = []
  const chosen = new Set<string>()
  results.forEach((result, question) => {
    const pool = (result?.items ?? [])
      .filter(readable)
      .sort((a, b) => READ_ORDER.indexOf(a.kind) - READ_ORDER.indexOf(b.kind) || Number(/news\.google\.com/.test(a.url)) - Number(/news\.google\.com/.test(b.url)))
    for (const item of pool) {
      if (picks.filter((pick) => pick.question === question).length >= readPer || picks.length >= 10) break
      if (chosen.has(item.url)) continue
      chosen.add(item.url)
      picks.push({ question, item })
    }
  })
  const fulltext = new Map<string, LedgerSource>()
  if (picks.length) {
    let done = 0
    useEditor.getState().setStatus(`正在读 ${picks.length} 篇正文…`)
    await mapLimit(picks, 2, async ({ item }) => {
      const article = await window.desktop.researchArticle({ url: item.url, maxChars: 9000 }).catch(() => null)
      done += 1
      useEditor.getState().setStatus(`正在读正文（${done}/${picks.length}）…`)
      if (article?.ok && article.text) {
        fulltext.set(item.url, registerArticle(article, { kind: RESEARCH_KIND_LABEL[item.kind] as LedgerKind, title: item.title, url: item.url, outlet: item.source }))
      }
    }).finally(() => useEditor.getState().setStatus(''))
  }
  // 视频资料（可选）：同主题点赞高的视频里拿字幕，当一手说法用
  let videos: Raw[] = []
  if (args.videos === true) {
    useEditor.getState().setStatus('正在找相关视频的字幕…')
    const found = await window.desktop
      .researchReferenceVideos({ query: topic || questions[0] || '', count: 4, sort: 'likes', withTranscript: true, transcriptCount: 2 })
      .catch(() => null)
      .finally(() => useEditor.getState().setStatus(''))
    videos = (found?.videos ?? []).map((video) => {
      const source = registerVideo(video, '视频')
      return {
        编号: source.id,
        标题: cut(video.title, 70),
        出处: source.outlet,
        ...(video.published ? { 时间: video.published } : {}),
        字幕: video.transcript ? '有' : video.transcriptNote ?? '没有',
        要点: video.transcript ? pickEvidence(video.transcript, `${topic} ${questions.join(' ')}`, 3, 160) : [],
        链接: video.url
      }
    })
  }

  // 拼资料包：每个问题 ≤ 4 份资料，读过正文的挑 3 句要点、只有摘要的挑 1 句；总字数控制在 16000 左右
  let budget = 16_000
  const failed = new Map<string, string>()
  const dossier = questions.map((question, index) => {
    const result = results[index]
    for (const source of result?.sources ?? []) if (!source.ok) failed.set(source.name, cut(source.message ?? '失败', 80))
    const items = (result?.items ?? []).slice(0, 8)
    const entries: Raw[] = []
    for (const item of items) {
      if (entries.length >= 4 || budget <= 0) break
      const full = fulltext.get(item.url)
      const source = full ?? registerItem(item)
      const points = full ? pickEvidence(full.text, `${question} ${topic}`, 3, 160) : pickEvidence(source.text, `${question} ${topic}`, 1, 160)
      const fallback = !points.length && item.summary ? [cut(item.summary, 160)] : []
      const view: Raw = {
        编号: source.id,
        类别: RESEARCH_KIND_LABEL[item.kind],
        标题: cut(source.title, 70),
        出处: source.outlet,
        ...(source.published || item.published ? { 时间: (source.published || item.published || '').slice(0, 10) } : {}),
        ...(item.citedBy !== undefined ? { 被引: item.citedBy } : {}),
        正文: full ? '已读' : '只有摘要',
        要点: points.length ? points : fallback,
        链接: source.url
      }
      budget -= JSON.stringify(view).length
      entries.push(view)
    }
    return {
      问题: question,
      ...(entries.length ? { 资料: entries } : { 没查到: '换更短、更具体的说法再查；外国的人和事用英文（lang:"en"）；或者单独 research_topic 指定 kinds' })
    }
  })
  const total = new Set(dossier.flatMap((entry) => ('资料' in entry ? (entry.资料 as Raw[]).map((item) => String(item.编号)) : []))).size
  previewLog.log('agent', 'info', '资料包', { 问题: questions.length, 资料: total, 读正文: fulltext.size, 视频: videos.length, ms: Date.now() - started })
  return json({
    ok: total > 0,
    message: `查了 ${questions.length} 个问题，${total} 份资料（${fulltext.size} 份读了正文${videos.length ? `，${videos.length} 条视频` : ''}），用时 ${Math.round((Date.now() - started) / 1000)} 秒`,
    visualEdit: false,
    主题: topic || questions[0],
    资料包: dossier,
    ...(videos.length ? { 视频资料: videos } : {}),
    ...(failed.size ? { 不可用的来源: [...failed].map(([name, why]) => `${name}：${why}`) } : {}),
    怎么用这份资料包:
      '① 先把能用的事实列成「事实 | 数字 / 原话 | 资料编号」表给用户看；只有一份来源、或几份资料说法打架的，单独标出来；' +
      '② 写稿时每个数字 / 引语 / 「研究显示」句末标资料编号（[S3]），稿子里只用表里的东西，查不到的就不写或写模糊；' +
      '③ 写完 verify_facts 核对，按它报的问题改；再 check_originality 查重；④ 配音用 verify_facts 给的「配音稿」（已去掉编号）。' +
      '要点是从资料里机械挑的句子，引用前看一眼上下文（read_article 读全文），别断章取义。',
    原创要求: ORIGINALITY_RULES
  })
}

// ── verify_facts ─────────────────────────────────────────────────────────

/** 稿子里的资料编号标记（配音前去掉） */
const CITE_MARK = /\s*[[【（(]\s*S\d{1,3}(?:\s*[,，、;；]\s*S?\d{1,3})*\s*[\]】）)]/gi

async function verifyTool(args: Raw): Promise<AgentToolResult> {
  const draft = str(args.draft)
  if (!draft) return fail('缺少 draft（要核对的稿子全文；句末可以标资料编号，如 [S3]）')
  // 用户自己给的材料（报告原文、采访记录…）也算出处
  const extras = (Array.isArray(args.sources) ? args.sources : args.sources ? [args.sources] : []).map((item) => str(item)).filter((item) => item.length >= 20)
  const extraIds = extras.map(
    (text, index) =>
      registerSource({ kind: '用户资料', title: `用户提供的材料 ${index + 1}：${cut(text.replace(/\s+/g, ' '), 24)}`, url: `user-material:${shortHash(text)}`, text, depth: 'fulltext' }).id
  )
  const pool = listSources()
  if (!pool.length) {
    return fail('资料库是空的：先用 research_brief / research_topic / read_article / read_video 查资料再核对；用户自己给了材料就传 sources')
  }
  const report = factCheck(draft, pool)
  const problems = report.unsupported.length + report.miscited.length + report.quotes.length + report.uncitedClaims.length
  const cited = report.cited.map((id) => pool.find((source) => source.id === id)).filter((source): source is LedgerSource => Boolean(source))
  const unknownRefs = report.cited.filter((id) => !pool.some((source) => source.id === id))
  const usedIds = new Set([...report.cited, ...report.supported.flatMap((item) => item.出处)])
  const references = pool.filter((source) => usedIds.has(source.id) && source.kind !== '用户资料')
  const verdict = problems
    ? `要改：${[
      report.unsupported.length ? `${report.unsupported.length} 处数字找不到出处` : '',
      report.miscited.length ? `${report.miscited.length} 处编号标错` : '',
      report.quotes.length ? `${report.quotes.length} 句引语对不上原文` : '',
      report.uncitedClaims.length ? `${report.uncitedClaims.length} 句「研究 / 数据显示」没标出处` : ''
    ]
      .filter(Boolean)
      .join('，')}`
    : report.checked
      ? '通过：稿子里的数字和引语都能在资料里找到'
      : '没有需要核对的数字和引语（只看到观点和叙述）'
  previewLog.log('agent', 'info', '稿子事实核对', { 句: report.sentences, 核对: report.checked, 问题: problems, 资料: pool.length })
  return json({
    ok: true,
    message: `${verdict}（${report.sentences} 句，核对了 ${report.checked} 处数字 / 原话，资料库 ${pool.length} 份）`,
    visualEdit: false,
    结论: verdict,
    ...(report.unsupported.length ? { 找不到出处的数字: report.unsupported.slice(0, 20) } : {}),
    ...(report.miscited.length ? { 编号标错: report.miscited.slice(0, 12) } : {}),
    ...(report.quotes.length ? { 对不上的引语: report.quotes.slice(0, 12) } : {}),
    ...(report.uncitedClaims.length ? { 没标出处的说法: report.uncitedClaims.slice(0, 12) } : {}),
    ...(unknownRefs.length ? { 不存在的编号: unknownRefs } : {}),
    ...(report.weakOnly.length
      ? { 只有同题材视频支持的: report.weakOnly.slice(0, 10).map((item) => `${item.内容} ← ${item.出处.join('、')}（博主的说法，最好再找一手来源）`) }
      : {}),
    ...(report.supported.length ? { 有出处的: report.supported.slice(0, 25).map((item) => `${item.内容} ← ${item.出处.join('、')}`) } : {}),
    ...(extraIds.length ? { 这次登记的用户材料: extraIds } : {}),
    ...(references.length ? { 参考资料: references.map(citeLine) } : cited.length ? { 参考资料: cited.map(citeLine) } : {}),
    配音稿: draft.replace(CITE_MARK, '').replace(/[ \t]{2,}/g, ' ').trim(),
    怎么改:
      '找不到出处的数字：删掉、改成不带数字的说法（「不少研究」「一大半」），或者 research_topic 查到出处再写；' +
      '编号标错的改成它说的编号；引语对不上的去掉引号改成转述（「某某认为…」）；「研究显示」没标出处的补上编号，查不到就改口气（「有说法认为」）。' +
      '改完再调一次确认，然后 check_originality 查重。',
    说明:
      '机械比对：只认数字（含 ±6% 的「约 / 近 / 超过」）和引号里的原话在不在资料里，判断不了「理解得对不对」「是不是断章取义」——那要自己对照上下文。' +
      '「参考资料」可以直接放进视频简介；配音用「配音稿」（已去掉 [S#] 编号）。'
  })
}

// ── web_search 的兜底 ────────────────────────────────────────────────────

/**
 * web_search 走不了 MiMo 联网插件时（插件没开通、MiMo 没配好、插件报错），改用软件自带的免 key 搜索。
 *
 * 以前那几种情况直接回「这次对话别再调用 web_search，直接用已有知识继续」—— 软件自己就有搜索
 * （research_topic 那一套：新闻 RSS + 360 / 必应 / DuckDuckGo 网页搜索 + 读正文），却让模型凭记忆写时效性的事实，
 * 最容易出错的恰恰是这种问题（「英伟达市值突破 5 万亿」这类新闻）。
 *
 * 做法：新闻 + 网页各查几条 → 读最相关的两篇正文 → 按问题挑出原句当要点 → 全部登记进资料库（[S#] 编号，
 * verify_facts 照样能核对）。不替模型写「结论」：插件版的结论是厂商模型总结的，这里给的是原文句子，归纳由模型自己做。
 */
/** web_search 兜底读正文最多等多久（毫秒） */
const WEB_SEARCH_READ_MS = 20_000

/** 搜索结果里漏网的 HTML 实体（「Nvidia&#x27;s」这种）还原成字 */
function unescapeHtml(text: string): string {
  const named: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }
  return text.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi, (whole, code: string) => {
    const lower = code.toLowerCase()
    if (lower.startsWith('#x')) return String.fromCodePoint(parseInt(lower.slice(2), 16) || 32)
    if (lower.startsWith('#')) return String.fromCodePoint(parseInt(lower.slice(1), 10) || 32)
    return named[lower] ?? whole
  })
}

export async function builtinWebSearch(query: string, options: { reason: string; readTop?: number }): Promise<AgentToolResult> {
  const lang = /[\u3400-\u9fff]/.test(query) ? 'zh' : 'en'
  useEditor.getState().setStatus(`正在联网搜索：${cut(query, 20)}…`)
  const result = await window.desktop
    .researchSearch({ query, kinds: ['news', 'web'], perKind: 5, lang })
    .catch(
      (error: unknown): ResearchResult => ({
        ok: false,
        message: error instanceof Error ? error.message : String(error),
        items: [],
        sources: []
      })
    )
    .finally(() => useEditor.getState().setStatus(''))
  const via = `软件自带的搜索（新闻 RSS + 网页搜索，免 key）；原因：${options.reason}`
  if (!result.items.length) {
    return json({
      ok: false,
      message: `联网搜索没查到结果（${via}）：${result.message}`,
      visualEdit: false,
      来源情况: result.sources.map((item) => `${item.name}：${item.ok ? `${item.count} 条` : `失败（${cut(item.message ?? '失败', 60)}）`}`),
      怎么办:
        '① 把问题缩短成主体名 + 关键词再搜一次（「英伟达 市值 5万亿」）；② 外国的公司 / 人物 / 事件用英文再搜；' +
        '③ 要百科背景、文献、公众号用 research_topic（kinds 选对应类别）；④ 都连不上时在「设置 → AI 剪辑 → 联网素材」里填代理。' +
        '查不到的事实不要凭记忆补数字，跟用户说明这一条没核实。'
    })
  }
  const ledgerIds = result.items.map((item) => registerItem(item).id)
  // 读正文：按检索排序取前几条能读的（新闻和网页是交错排的，前两条通常一条新闻一条网页）
  const readTop = Math.max(0, Math.min(3, Math.round(options.readTop ?? 2)))
  const targets = result.items
    .map((item, index) => ({ item, index }))
    .filter(({ item }) => readable(item))
    .slice(0, readTop)
  const points: Raw[] = []
  if (targets.length) {
    useEditor.getState().setStatus(`正在读 ${targets.length} 篇正文…`)
    /**
     * 读正文最多等 20 秒：web_search 是「补一刀」的快查，读不出来就用搜索摘要兜（下面那段）。
     * 实测英文页面读不出正文时要等满 IPC 的 60 秒，一次查询拖到一分多钟。
     */
    const loaded = await Promise.all(
      targets.map(({ item }) =>
        Promise.race([
          window.desktop.researchArticle({ url: item.url, maxChars: 9000 }).catch(() => null),
          new Promise<null>((resolve) => setTimeout(() => resolve(null), WEB_SEARCH_READ_MS))
        ])
      )
    ).finally(() => useEditor.getState().setStatus(''))
    loaded.forEach((article, order) => {
      const target = targets[order]
      if (!target || !article?.ok || !article.text) return
      const { item, index } = target
      const source = registerArticle(article, {
        kind: RESEARCH_KIND_LABEL[item.kind] as LedgerKind,
        title: item.title,
        url: item.url,
        outlet: item.source
      })
      ledgerIds[index] = source.id
      const picked = pickEvidence(article.text, query, 3, 160)
      if (!picked.length) return
      points.push({
        资料编号: source.id,
        出处: article.siteName || item.source,
        ...(article.published || item.published ? { 时间: (article.published || item.published || '').slice(0, 10) } : {}),
        要点: picked
      })
    })
  }
  // 没读到正文的，用摘要兜一条（至少让模型知道这条讲了什么）
  if (!points.length) {
    for (let index = 0; index < result.items.length && points.length < 3; index += 1) {
      const item = result.items[index]
      if (!item?.summary) continue
      points.push({
        资料编号: ledgerIds[index],
        出处: item.source,
        ...(item.published ? { 时间: item.published.slice(0, 10) } : {}),
        要点: [cut(unescapeHtml(item.summary), 160)],
        说明: '只有搜索摘要，没读到正文'
      })
    }
  }
  previewLog.log('agent', 'info', 'web_search 改用自带搜索', { query, 原因: options.reason, 条: result.items.length, 读正文: targets.length, 要点: points.length })
  return json({
    ok: true,
    message: `已用软件自带的搜索查到 ${result.items.length} 条（${options.reason}）`,
    visualEdit: false,
    问题: query,
    搜索方式: via,
    ...(points.length ? { 要点: points } : {}),
    来源: result.items.slice(0, 8).map((item, index) => ({
      资料编号: ledgerIds[index],
      类别: RESEARCH_KIND_LABEL[item.kind],
      标题: cut(unescapeHtml(item.title), 100),
      站点: item.source,
      ...(item.published ? { 发布时间: item.published.slice(0, 10) } : {}),
      ...(item.summary ? { 摘要: cut(unescapeHtml(item.summary), 140) } : {}),
      链接: item.url
    })),
    ...(result.sources.some((item) => !item.ok)
      ? { 不可用的来源: result.sources.filter((item) => !item.ok).map((item) => `${item.name}：${cut(item.message ?? '失败', 60)}`) }
      : {}),
    怎么用:
      '这里没有现成的「结论」：要点是从正文里原样挑出来的句子，自己归纳；数字和日期以正文为准，引用时说出处和发布时间（句末标资料编号）。' +
      '来源之间对不上、或者只有一个来源时要说明，不要当成定论。要细节就 read_article 读全文；要多角度查用 research_brief。'
  })
}

export async function runResearchTool(name: string, args: Raw): Promise<AgentToolResult | null> {
  if (name === 'research_topic') return researchTool(args)
  if (name === 'read_article') return articleTool(args)
  if (name === 'find_reference_videos') return referenceVideosTool(args)
  if (name === 'check_originality') return originalityTool(args)
  if (name === 'research_brief') return briefTool(args)
  if (name === 'read_video') return videoTool(args)
  if (name === 'verify_facts') return verifyTool(args)
  return null
}
