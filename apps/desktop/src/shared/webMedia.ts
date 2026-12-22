/**
 * 联网素材获取（主进程 webMedia.ts ↔ 渲染进程 agent 工具 / 设置面板 共用的类型）。
 *
 * 一条素材从「搜到」到「上时间线」分三步：
 * 1. search：各素材源并行搜，合并成候选（带缩略图、尺寸、来源、授权）；
 * 2. fetch：直链下载 / yt-dlp 下视频（可只下一段）/ 网页截图 / 取文章头图，落到 web-media 目录；
 * 3. 渲染进程导入素材库，按原话时间落到时间线。
 */

/** 素材源 */
export const WEB_MEDIA_SOURCES = [
  'bing-images',
  'openverse',
  'wikimedia',
  'pexels',
  'pixabay',
  'youtube',
  'bilibili',
  'archive',
  'bing-news',
  'google-news'
] as const
export type WebMediaSource = (typeof WEB_MEDIA_SOURCES)[number]

export const WEB_MEDIA_SOURCE_LABEL: Record<WebMediaSource, string> = {
  'bing-images': '必应图片',
  openverse: 'Openverse（CC 授权图库）',
  wikimedia: '维基共享资源',
  pexels: 'Pexels',
  pixabay: 'Pixabay',
  youtube: 'YouTube',
  bilibili: '哔哩哔哩',
  archive: 'Internet Archive（历史影像档案）',
  'bing-news': '必应新闻',
  'google-news': '谷歌新闻'
}

export type WebMediaKind = 'image' | 'video' | 'news'

/**
 * 网络视频的「片尾区」有多长（秒）：取段落时整段躲开这一截。录屏、yt-dlp 下一段、直链截一段都按它夹区间。
 *
 * - **YouTube**：≥25 秒的视频，创作者可以在最后 5–20 秒放「片尾画面」（订阅按钮、推荐卡片盖在画面上，录屏会原样录进去），
 *   放完是「下一个视频将在 N 秒后播放」和自动播放的下一条；很多频道最后还有自己的片尾（感谢观看、订阅动画）。
 *   按最长的 20 秒躲、再多留 2 秒（片尾画面会提前淡入，录屏的起点也有 1–2 秒误差）；十分钟以上的长片片尾字幕更长，留 30 秒。
 *   不到 25 秒的不能加片尾画面，只躲最后放完的那一下。
 *   以前 25–90 秒的片子只躲 5–10 秒，而片尾画面最长 20 秒 —— 正好录进推荐卡片。
 * - **其它平台**（B 站、X…）：没有盖在画面上的推荐卡片，但常有 UP 主自己的片尾（一键三连动画、片尾字幕）。
 * - **直链文件**（档案馆、维基、图库）：老新闻片结尾常是 THE END / 片商卡 / 黑场。
 *
 * 片子很短时至少留 3 秒能取（再短也不硬取，由调用方报「换一条」）。
 */
export function webVideoTailGuardSec(totalSec: number, kind: 'youtube' | 'platform' | 'file'): number {
  if (!(totalSec > 0)) return 0
  const guard =
    kind === 'youtube'
      ? totalSec < 25
        ? 1.5
        : totalSec >= 600
          ? 30
          : 22
      : kind === 'platform'
        ? totalSec >= 120
          ? 15
          : totalSec >= 30
            ? 6
            : 1
        : totalSec >= 60
          ? 6
          : 1
  return Math.min(guard, Math.max(1, totalSec - 3))
}

/** 候选来自哪种渠道：决定片尾区按哪一档躲 */
export function webVideoTailKind(source: WebMediaSource | undefined, url = ''): 'youtube' | 'platform' | 'file' {
  if (source === 'youtube' || /youtube\.com|youtu\.be/i.test(url)) return 'youtube'
  if (source === 'bilibili' || (!source && /bilibili\.com|b23\.tv|x\.com|twitter\.com|douyin\.com|vimeo\.com/i.test(url))) return 'platform'
  return 'file'
}

export type WebVideoSection = { fromSec: number; toSec: number; notes: string[] }

/**
 * 把要取的段落夹进视频的可用区间 [0, 片长 − 片尾区]。
 *
 * - 段落伸进片尾区（或起点就在片尾区里）：长度不变、整段往前挪；片子不够长就缩短；
 * - 片长不知道：原样返回（录屏那边不知道片长就不录，见 main/chromeDriver.chromeYouTubeRecord）；
 * - 返回 null：躲开片尾区之后剩下的比要的还短、而且不到 1.5 秒 —— 这条不适合取，换一条。
 */
export function planWebVideoSection(totalSec: number, fromSec: number, toSec: number, guardSec: number): WebVideoSection | null {
  const round1 = (v: number): number => Math.round(v * 10) / 10
  const from0 = Math.max(0, Number.isFinite(fromSec) ? fromSec : 0)
  const to0 = Number.isFinite(toSec) && toSec > from0 ? toSec : from0 + 8
  if (!(totalSec > 0)) return { fromSec: from0, toSec: to0, notes: [] }
  const usable = totalSec - Math.max(0, guardSec)
  const want = to0 - from0
  if (usable < Math.min(1.5, want)) return null
  if (to0 <= usable) return { fromSec: from0, toSec: to0, notes: [] }
  const len = Math.min(want, usable)
  const from = Math.max(0, usable - len)
  return {
    fromSec: round1(from),
    toSec: round1(from + len),
    notes: [
      `要的 ${round1(from0)}–${round1(to0)} 秒伸进了片尾区（片长 ${Math.round(totalSec)} 秒，最后 ${round1(guardSec)} 秒是片尾画面 / 推荐卡片 / 片尾字幕），` +
      `改取 ${round1(from)}–${round1(from + len)} 秒`
    ]
  }
}

/**
 * 能不能放心用：
 * - free：图库授权，可商用、不用署名（Pexels / Pixabay / CC0 / 公有领域）
 * - attribution：CC 授权，要在视频里或简介里署名
 * - restricted：版权归原作者（网页图、新闻、YouTube、B 站、X）—— 只适合评论 / 报道性质的短引用，并标注来源
 */
export type WebMediaRights = 'free' | 'attribution' | 'restricted'

/**
 * 一个视频文件的画面体检结果（main/footageCheck.ts）：能用的那一段、发现的问题。
 * endscreenAt：YouTube 片尾推荐从第几秒开始（录屏录过了片尾）；captionShare：录进 YouTube 字幕的抽样帧占比。
 */
export type WebFootageCheck =
  | {
    keep: { fromSec: number; toSec: number } | null
    trimmed: boolean
    notes: string[]
    endscreenAt: number | null
    durationSec: number
    captionShare?: number
  }
  | { error: string }

/** 素材文件旁的出处旁注（`<文件>.source.json`）：source 是 WEB_MEDIA_SOURCE_LABEL 里的名字或网站域名 */
export type WebMediaSourceNote = {
  title?: string
  source?: string
  pageUrl?: string
  author?: string
  license?: string
  rights?: WebMediaRights
}

export type WebMediaCandidate = {
  /** 「源:原始 id」，fetch 时用它取回这条 */
  id: string
  source: WebMediaSource
  /** image / video = 直链或平台视频；page = 网页（新闻文章，截图或取头图） */
  kind: 'image' | 'video' | 'page'
  title: string
  /** 直链（图片 / 视频文件）或页面地址（平台视频、新闻） */
  url: string
  /** 出处页面（署名用） */
  pageUrl: string
  thumb?: string
  width?: number
  height?: number
  durationSec?: number
  author?: string
  /** 新闻：媒体名 */
  outlet?: string
  /** 新闻：发布时间（ISO） */
  published?: string
  license: string
  licenseUrl?: string
  rights: WebMediaRights
  /**
   * 画面上压着片商水印：bottom = 底部有片号 / 时间码 / 网址（PeriscopeFilm 这类库存片商的上传），
   * 竖屏放大后正好压在字幕那一行。落轨时会自动放大上移、把底部裁掉。
   */
  watermark?: 'bottom'
  /** 视频：搜索结果里和关键词对上的片段（YouTube 的「匹配章节」），可以直接拿来当 fromSec */
  moments?: WebMediaChapter[]
  /** 视频：频道 / UP 主空间的主页（browse_web_channel 在里面接着找同一个来源的其它视频） */
  channelUrl?: string
  /**
   * 选材质量的粗判（主进程按出处和标题打的分，搜索结果已经按它排过序）：
   * 可信档案出处加分；上色 / AI 修复、影视剧、游戏、动画、reaction、带水印的图库预览减分。notes 是给模型看的理由。
   */
  quality?: { score: number; notes: string[] }
  /**
   * 和关键词的重合度（主进程算的）：score 0 = 标题 / 频道里一个关键词都没出现，1 = 全中。
   *
   * 为什么要它：各家搜索接口都会在结果里塞「大家也在看」「相关视频」「同频道其它视频」，
   * 按返回顺序取前几条经常拿到完全不对题的片子。排序和联系表上都带着这个分，
   * 模型能一眼看出哪几条只是陪跑。
   */
  relevance?: { score: number; hit: string[]; miss: string[] }
  /** 多个检索词一起搜时：这条是哪几个检索词搜到的（几个词都搜到它 = 更对题） */
  matchedQueries?: string[]
  /**
   * 视频：主进程看过这条视频的字幕 / 章节 / 回看热度后建议取的区间（按分数排序，见 shared/footageSections.ts）。
   * 有它就不用盲猜 fromSec，也不一定要再 inspect 一次。frames 是这一段的预览帧（故事板切出来的小图）。
   */
  sections?: WebFootageSection[]
  /** 视频：探查到了什么（给模型判断这条是不是讲这件事的） */
  probe?: WebVideoProbeSummary
  /** 缩略图 base64（search 时 withThumbs=true 才带，给联系表用） */
  thumbData?: string
  thumbMime?: string
}

/** 建议取的一段（同 footageSections.PlannedSection，带预览帧） */
export type WebFootageSection = {
  fromSec: number
  toSec: number
  score: number
  /** 为什么挑这段：字幕命中 / 章节命中 / 匹配片段 / 回看热度峰 */
  reasons: string[]
  /** 命中的那句字幕（截短） */
  quote?: string
  /** 这一段的预览帧：t 是视频里的秒数，data 是 JPEG base64 */
  frames?: Array<{ t: number; data: string }>
}

export type WebVideoProbeSummary = {
  /** 章节数 */
  chapters: number
  /** 拿到了字幕（含自动字幕）：有字幕的区间建议是按解说词对出来的，比按标题猜准 */
  captions: boolean
  /** 回看热度峰的时刻（秒） */
  heatPeaks: number[]
  /** 简介开头（截短） */
  description?: string
  /** 视频标签（前几个） */
  tags?: string[]
  /** YouTube 分类（News & Politics / Education / Entertainment…） */
  category?: string
  views?: number
  /** 发布日期 YYYY-MM-DD */
  published?: string
  /**
   * 预览帧之间的画面变化（0–255，几帧缩成 16×9 后的最大平均色差）：很小 = 一张静图配音频
   * （炉边谈话、演讲录音、助眠 / 有声书这类上传很多是这样），不适合当 B-roll。
   */
  motion?: number
  static?: boolean
}

export type WebMediaSearchRequest = {
  query: string
  kind: WebMediaKind
  /** 最多返回几条（合并后），默认 12，上限 30 */
  count?: number
  /** 只搜这些源；不传按 kind 选默认组合 */
  sources?: WebMediaSource[]
  orientation?: 'portrait' | 'landscape' | 'any'
  /** 新闻的语言区：zh（默认）/ en */
  lang?: 'zh' | 'en'
  withThumbs?: boolean
  /**
   * 同一个画面需求的其它检索词（一起并行搜、按视频合并）：一条检索词只讲一件事，
   * 想覆盖「人物 + 事件 + 地点 + 年代」就多给几条，别全塞进一条（YouTube 只按其中一两个词给结果）。
   */
  queries?: string[]
  /** 按联想词库（shared/footageLexicon.ts）补几条检索词：「金融」→ 交易所大厅、华尔街、美联储… 默认 false */
  expand?: boolean
  /**
   * 联想出来的检索词（find_footage 自己按词库联想过时传这里，不用 expand）：一样并行搜，
   * 但只当「同题材的补充」—— 相关度按 query / queries 算，光靠联想词搜到的打折排在后面，也不拿它们的词去字幕里找。
   */
  associated?: string[]
  /** associated 每条的中文说法（一一对应）：B 站这类国内平台用中文搜 */
  associatedZh?: string[]
  /** 视频：对排在前面的几条 YouTube 候选读字幕 / 章节 / 回看热度、算建议区间（0 = 不读，默认 0） */
  probe?: number
  /** 选区间时在字幕 / 章节里找的词（不给就用检索词里的实词） */
  keywords?: string[]
  /** 强关键词：人名、事件名（命中一次顶普通词三次；年份不算强词，满屏都是） */
  strongKeywords?: string[]
}

export type WebMediaSourceReport = { source: WebMediaSource; ok: boolean; count: number; ms: number; message?: string }

/**
 * 按频道 / 博主找素材（browse_web_channel，见 main/webChannel.ts）。
 *
 * 搜索只给第一页：档案馆、通讯社、新闻片公司、同题材博主的频道里往往有几百条同类影像，
 * 搜一次只碰到其中一两条。找到一个好来源之后就该进它的频道里接着翻。
 */
export type WebChannelRequest = {
  /**
   * 频道：YouTube 的 @handle / 频道链接 / 某条视频的链接（取它的频道）；B 站 UP 主空间链接 / UID / 视频链接。
   * 不给 = 按 query 找频道（「这个题材有哪些频道 / UP 主」）。
   */
  channel?: string
  /** 频道里搜什么（不给 = 列最新 / 最热的投稿）；不给 channel 时是找频道的关键词 */
  query?: string
  platform?: 'youtube' | 'bilibili'
  /** 列投稿时的顺序：newest 最新（默认）/ popular 最热 */
  sort?: 'newest' | 'popular'
  /** 要几条（默认 12，上限 30） */
  count?: number
  withThumbs?: boolean
}

export type WebChannelInfo = {
  platform: 'youtube' | 'bilibili'
  name: string
  url: string
  /** 订阅 / 粉丝数（页面上的原文，如「120万位订阅者」「3.2万粉丝」） */
  followers?: string
  /** 投稿数（原文） */
  videos?: string
  description?: string
}

export type WebChannelResult = {
  ok: boolean
  message: string
  /** videos = 列出了某个频道里的视频；channels = 按关键词找到的频道 */
  mode: 'videos' | 'channels'
  channel?: WebChannelInfo
  channels?: WebChannelInfo[]
  candidates: WebMediaCandidate[]
}

export type WebMediaSearchResult = {
  ok: boolean
  message: string
  candidates: WebMediaCandidate[]
  sources: WebMediaSourceReport[]
  /** 实际搜了哪些检索词（原检索词 + queries + 联想补的） */
  queries?: string[]
  /** 联想词库命中了什么（「金融（「华尔街」）→ 交易所大厅、华尔街街景…」） */
  expansion?: string[]
  /** 读了几条视频的字幕 / 章节 / 热度、花了多久 */
  probed?: { count: number; captions: number; ms: number }
}

export type WebMediaFetchMode = 'auto' | 'file' | 'video' | 'screenshot' | 'ogimage'

export type WebMediaFetchRequest = {
  /** 自动分镜给单个直链候选的单线路下载时限。其他入口保留默认 120 秒。 */
  fileTimeoutMs?: number
  candidateId?: string
  /** 不走候选、直接给地址（图片 / 视频直链、YouTube / B 站 / X 链接、新闻网址） */
  url?: string
  mode?: WebMediaFetchMode
  /** 视频只下这一段（秒）：口播 B-roll 通常只要 3–8 秒，不用整条下 */
  startSec?: number
  endSec?: number
  /** 截图：mobile（竖屏手机版，默认）/ desktop */
  device?: 'mobile' | 'desktop'
  /** 截图：整页（最多 3 屏高） */
  fullPage?: boolean
}

export type WebMediaFetchResult = {
  ok: boolean
  message: string
  /** 实际走的方式（auto 落到了哪一种） */
  mode?: WebMediaFetchMode
  path?: string
  kind?: 'image' | 'video'
  title?: string
  width?: number
  height?: number
  durationSec?: number
  source?: string
  /** 新闻：媒体名 / 发布时间（来自搜索候选） */
  outlet?: string
  published?: string
  pageUrl?: string
  license?: string
  rights?: WebMediaRights
  /** 同 WebMediaCandidate.watermark（来自搜索候选） */
  watermark?: 'bottom'
  /** 视频：画面上的台标 / 水印 / 字带已经怎么处理过了（下载时自动做的，见 main/overlayScan.ts） */
  overlay?: WebMediaOverlayFix
  /** 网页截图 / 取头图时从页面读到的信息 */
  page?: { title?: string; siteName?: string; published?: string; description?: string }
}

/**
 * 联网视频画面上「不是内容」的东西怎么处理的：四角台标 / 频道水印抹掉（取旁边的画面镜像补上），
 * 贴边的网址、烧进去的字幕 / 字条保持比例放大推出画面，两边 / 上下的边框裁掉。画面中间的水印不动、只报告。
 */
export type WebMediaOverlayFix = {
  /** 抹掉了几处台标 / 水印 */
  erased: number
  /** 底部 / 顶部裁掉了画面高度的多少（0–1，0 = 没裁） */
  bottomCut: number
  topCut: number
  /** 去掉了边框（letterbox / pillarbox） */
  bars: boolean
  /** 画面中间压着水印（没处理，能换就换一段） */
  centerMark: boolean
  notes: string[]
}

/** audit_web_footage 给时间线上的老素材去台标：处理过的副本写在原文件旁边（分辨率不变，不裁边框） */
export type WebFootageCleanRequest = {
  path: string
  /** 频道 / 档案馆名（认得出的频道有台标位置的先验，固定机位的镜头也能认） */
  channel?: string
  /** 只查不改 */
  dryRun?: boolean
}

export type WebFootageCleanResult = {
  ok: boolean
  message: string
  /** 处理过的副本（没有要处理的 / dryRun 时没有） */
  path?: string
  overlay?: WebMediaOverlayFix
}

/** 看一条视频的时间轴：章节 + 均匀抽的预览帧（挑 fromSec / toSec 用） */
export type WebMediaInspectRequest = {
  candidateId?: string
  url?: string
  /** 要几张预览帧（默认 16，最多 24） */
  frames?: number
  /** 只看这一段（秒）：长视频里先粗看、再细看某个章节 */
  fromSec?: number
  toSec?: number
  /** YouTube：在字幕 / 章节里找这些词，给出建议区间（会读一次字幕，多花几秒） */
  keywords?: string[]
  strongKeywords?: string[]
}

export type WebMediaChapter = { startSec: number; endSec?: number; title: string }

export type WebMediaInspectResult = {
  ok: boolean
  message: string
  title?: string
  durationSec?: number
  source?: string
  pageUrl?: string
  chapters: WebMediaChapter[]
  /** 预览帧：t 是视频里的秒数，data 是 JPEG base64 */
  frames: Array<{ t: number; data: string }>
  /** 拿不到某些信息的原因（要登录、没有章节…） */
  notes: string[]
  /** YouTube：按字幕 / 章节 / 回看热度建议的区间（给了 keywords 才按词对字幕） */
  sections?: WebFootageSection[]
  /** YouTube：回看热度峰的时刻（秒） */
  heatPeaks?: number[]
  /** 命中关键词的字幕句（带时刻） */
  captionHits?: Array<{ t: number; text: string }>
}

export type WebMediaSettings = {
  pexelsKey: string
  pixabayKey: string
  /** 代理（http://127.0.0.1:7890 / socks5://…）。空 = 跟随系统代理 */
  proxy: string
  /** yt-dlp.exe 路径。空 = 自动找（软件工具目录 → PATH） */
  ytDlpPath: string
  /**
   * 给 yt-dlp 下载用的登录 cookies：空 = 不用；firefox / edge / chrome / brave… = 从这个浏览器读取；其余当作 cookies.txt 路径。
   * YouTube 把代理出口 IP 判成机器人（Sign in to confirm you're not a bot）时，要它才下得了。
   * 只能用户自己在设置里填（AI 工具改不了）：这等于把浏览器的登录状态借给 yt-dlp。
   */
  ytDlpCookies: string
}

export type WebMediaStatus = {
  ytDlp: { found: boolean; path?: string; version?: string }
  /** 实际生效的代理（手填的或系统的）；空 = 直连 */
  proxy: string
  keys: { pexels: boolean; pixabay: boolean }
  /** yt-dlp 登录 cookies：浏览器名 / 'file' / 'missing'（填的文件不存在）；没配为空 */
  cookies: string
  /** 这次运行里 yt-dlp 被 YouTube 要求过登录验证、又没配 cookies（说明文字；有 Chrome 时照样能录屏） */
  youtubeBlocked?: string
  /** 用户的 Chrome（YouTube 键鼠搜索 + 录屏用）路径；没找到为空 */
  chrome: string
  /** 当前网络连不连得上 YouTube：连得上以 YouTube 为主，连不上默认改搜 B 站 */
  youtubeReachable: boolean
  /** 正在用 Chrome 做什么（空 = 没在用） */
  chromeBusy?: string
}
