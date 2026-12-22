/**
 * 写稿用的资料检索（主进程 research.ts ↔ 渲染进程 agent 工具 共用的类型）。
 *
 * ## 为什么要单独做这一套，而不是只靠 web_search
 *
 * 已有的 `web_search` 优先走厂商（小米 MiMo）的联网插件：它只回**一段模型自己写的总结** +
 * 几条引用链接（插件用不了时 web_search 会改用这里的新闻 + 网页搜索兜底，见 renderer/lib/researchTools.ts 的 builtinWebSearch）。
 * 写口播稿光靠它够不着：
 * - 拿不到**正文**。模型总结过一遍的东西再被拿去写稿，等于转述的转述，细节和数字会越传越糊；
 * - 没有**文献 / 学术**来源。讲科学、医学、历史、经济时，「某公众号说」和「一篇综述说」完全不是一回事；
 * - 要**用户没配 MiMo 密钥就完全不能用**，而写稿是这个软件的主线活儿；
 * - 它不知道**同题材的博主在怎么讲**。选题、结构、钩子最好的参考就是同题材里已经被验证过的高赞视频。
 *
 * 所以这里给三类东西，全部不依赖任何付费 key：
 * 1. `searchResearch`：百科（维基）、学术文献（OpenAlex / Crossref / arXiv）、新闻（必应 / 谷歌新闻 RSS）、官方统计口径；
 * 2. `readArticle`：把选中的几篇**正文**读回来（隐藏窗口取 innerText，去掉导航和广告）；
 * 3. `findReferenceVideos`：同题材博主的视频 + **播放 / 点赞数** + 简介 / 字幕 —— 只拿来看别人怎么讲，不照搬。
 *
 * ## 合规
 *
 * 参考视频的字幕和文章正文只进上下文**供分析**，不落盘、不进素材库。提示词里明确要求写出来的稿子
 * 必须是自己的话（见 renderer/lib/researchTools.ts 的 ORIGINALITY_RULES 和 check_originality 工具）。
 */

/**
 * 一条资料的来源类别。
 *
 * web / wechat / book 是第二批加的（main/researchWeb.ts）：
 * - web：通用网页搜索（360 搜索 + 必应 + DuckDuckGo 合并去重、按关键词命中筛过）—— 知乎、科普站、门户、机构官网；
 * - wechat：公众号文章（搜狗微信搜索）—— 国内很多一手解读、行业报告摘要只发在公众号；
 * - book：书（Open Library 书目 + 扫描书全文检索的原文片段；中文书走豆瓣读书的站内结果）。
 */
export type ResearchKind = 'encyclopedia' | 'paper' | 'news' | 'web' | 'stats' | 'wechat' | 'book'

export const RESEARCH_KIND_LABEL: Record<ResearchKind, string> = {
  encyclopedia: '百科',
  paper: '学术文献',
  news: '新闻报道',
  web: '网页',
  stats: '统计 / 数据',
  wechat: '公众号文章',
  book: '书籍'
}

export type ResearchItem = {
  kind: ResearchKind
  title: string
  url: string
  /** 出处（期刊名、媒体名、站名、「维基百科」） */
  source: string
  /** 作者 / 第一作者等 */
  authors?: string
  /** 发表年份或日期（ISO 或 YYYY） */
  published?: string
  /** 摘要 / 正文开头（百科是词条摘要，文献是 abstract） */
  summary?: string
  /** 文献的被引次数：判断这篇在领域里有多少分量 */
  citedBy?: number
  /** 文献的 DOI（引用时写上） */
  doi?: string
  /** 开放获取（能读到全文）；false = 只有摘要 */
  openAccess?: boolean
  /** 文献的一句话结论（Semantic Scholar 的 TLDR，模型生成的，引用前要对一下摘要） */
  tldr?: string
  /** 书里命中关键词的**原文片段**（扫描书全文检索）、或搜索结果页给的多段摘录 */
  excerpts?: string[]
  /** 网页 / 公众号是哪个搜索引擎找到的（排查「为什么搜到这条」用） */
  engine?: string
}

export type ResearchRequest = {
  query: string
  /** 要哪几类资料；不传 = 百科 + 文献 + 新闻 */
  kinds?: ResearchKind[]
  /** 每类最多几条（默认 5，上限 12） */
  perKind?: number
  /** 语言区：zh（默认，中文优先）/ en（英文文献和报道更全） */
  lang?: 'zh' | 'en'
}

export type ResearchResult = {
  ok: boolean
  message: string
  items: ResearchItem[]
  /** 每个来源的成败（哪个连不上、为什么 0 条） */
  sources: Array<{ name: string; ok: boolean; count: number; message?: string }>
}

export type ArticleRequest = {
  url: string
  /** 最多取多少字（默认 12000，上限 40000） */
  maxChars?: number
}

export type ArticleResult = {
  ok: boolean
  message: string
  url: string
  title?: string
  siteName?: string
  published?: string
  author?: string
  /** 正文（已去掉导航、页脚、广告、推荐位） */
  text?: string
  chars?: number
  truncated?: boolean
}

/** 同题材参考视频：平台数据 + 能拿到的文本（简介 / 字幕 / 章节） */
export type ReferenceVideo = {
  platform: 'bilibili' | 'youtube'
  title: string
  url: string
  author: string
  durationSec?: number
  published?: string
  /** 播放量 */
  views?: number
  /** 点赞数（B 站能直接拿到；YouTube 只有页面上显示的那个数） */
  likes?: number
  /** 收藏 / 投币 / 评论（B 站） */
  favorites?: number
  comments?: number
  /** 点赞率（likes / views）：比绝对数更能说明内容质量 */
  likeRate?: number
  /** 简介 */
  description?: string
  /** 章节 / 视频看点（看得出结构） */
  chapters?: Array<{ startSec: number; title: string }>
  /** 字幕全文（拿不到时为空；只进上下文供分析，不落盘） */
  transcript?: string
  /** 字幕是哪来的 / 为什么没有 */
  transcriptNote?: string
}

export type ReferenceVideoRequest = {
  query: string
  /** 平台：不传 = 两个都搜（连不上 YouTube 时只有 B 站） */
  platforms?: Array<'bilibili' | 'youtube'>
  /** 要几条（默认 8，上限 20） */
  count?: number
  /** 排序：likes 按点赞 / views 按播放 / rate 按点赞率（默认 likes） */
  sort?: 'likes' | 'views' | 'rate'
  /** 要不要抓字幕（慢一些，默认 true；只抓前 withTranscript 条） */
  withTranscript?: boolean
  /** 抓前几条的字幕（默认 3，上限 6） */
  transcriptCount?: number
}

export type ReferenceVideoResult = {
  ok: boolean
  message: string
  videos: ReferenceVideo[]
  sources: Array<{ name: string; ok: boolean; count: number; message?: string }>
}

/**
 * 把一条视频**当资料读**（read_video）：讲座、访谈、纪录片、发布会、财报电话会里的原话和数字。
 *
 * 和 find_reference_videos 的区别：那个是「同题材博主怎么讲」（学结构），这个是「这条视频里说了什么」（取事实）。
 * 字幕优先（平台字幕 / yt-dlp 取字幕）；没有字幕时主进程把**音频**下回来（只下前 maxMinutes 分钟），
 * 由渲染进程交给用户配好的转写引擎（本地 whisper 或云端）转成文字。
 */
export type VideoSourceRequest = {
  url: string
  /** 没字幕时最多转写前几分钟（默认 20，上限 90） */
  maxMinutes?: number
  /** 没字幕时要不要下音频来转写（默认 true） */
  transcribe?: boolean
}

export type VideoSourceResult = {
  ok: boolean
  message: string
  url: string
  platform?: string
  title?: string
  author?: string
  published?: string
  durationSec?: number
  views?: number
  likes?: number
  description?: string
  chapters?: Array<{ startSec: number; title: string }>
  /** 字幕全文（只进上下文供写稿取事实，不落盘） */
  transcript?: string
  transcriptNote?: string
  /** 没字幕时下好的音频文件（渲染进程拿去转写；转完就删） */
  audioPath?: string
  /** 音频覆盖了视频的前多少秒 */
  audioSec?: number
}

/** 「10.2万」「1.2M」「3,456」→ 数字；认不出返回 undefined */
export function parseCount(text: string): number | undefined {
  const raw = String(text ?? '').trim().replace(/,/g, '').replace(/\s+/g, '')
  if (!raw) return undefined
  const cn = /^([\d.]+)(万|亿)/.exec(raw)
  if (cn) {
    const n = Number(cn[1])
    if (!Number.isFinite(n)) return undefined
    return Math.round(n * (cn[2] === '亿' ? 1e8 : 1e4))
  }
  const en = /^([\d.]+)\s*([KMB])/i.exec(raw)
  if (en) {
    const n = Number(en[1])
    if (!Number.isFinite(n)) return undefined
    const unit = en[2].toUpperCase()
    return Math.round(n * (unit === 'B' ? 1e9 : unit === 'M' ? 1e6 : 1e3))
  }
  const plain = /^(\d+)/.exec(raw)
  return plain ? Number(plain[1]) : undefined
}

/** 大数字写成「10.2 万」这种人看得懂的样子 */
export function formatCount(value: number | undefined): string {
  if (value === undefined || !Number.isFinite(value)) return '未知'
  if (value >= 1e8) return `${(value / 1e8).toFixed(2)} 亿`
  if (value >= 1e4) return `${(value / 1e4).toFixed(1)} 万`
  return String(Math.round(value))
}
