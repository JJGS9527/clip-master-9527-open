/**
 * 联网素材的出处文字：来源角标（kb-source-credit）的一行小字、片尾出处卡（kb-source-list）的清单。
 *
 * 之前出处直接拼成「视频：YouTube @CriticalPas」「图：维基共享资源 · CC BY-SA 3.0 at」再按 20 个字宽硬截：
 * 频道名被截半、协议被截半，还每段 B-roll 一个深色胶囊。这里统一口径：
 * - 角标只写「来源：<最该被署名的那个名字>」—— 频道 / 档案馆 / 作者有就写它，没有才写平台；
 * - 片尾清单一行一个来源：「频道 · 平台」，要署名的 CC 素材带上协议，重复的合并。
 */
import type { WebMediaRights, WebMediaSource, WebMediaSourceNote } from '../../../shared/webMedia'
import { WEB_MEDIA_SOURCE_LABEL } from '../../../shared/webMedia'

/** 存在 asset.webSource 里的出处 */
export type WebSourceInfo = {
  platform: string
  author?: string
  license?: string
  rights?: WebMediaRights
  url?: string
}

/** 平台的署名写法（片尾、角标都用这个，不用界面上那种带括号说明的长名字） */
const PLATFORM_NAME: Record<WebMediaSource, string> = {
  'bing-images': '',
  openverse: 'Openverse',
  wikimedia: 'Wikimedia Commons',
  pexels: 'Pexels',
  pixabay: 'Pixabay',
  youtube: 'YouTube',
  bilibili: 'B站',
  archive: 'Internet Archive',
  'bing-news': '',
  'google-news': ''
}

/** 界面名 → 源 id（老素材的旁注里存的是 WEB_MEDIA_SOURCE_LABEL 的界面名） */
const SOURCE_BY_LABEL = new Map<string, WebMediaSource>(
  (Object.entries(WEB_MEDIA_SOURCE_LABEL) as Array<[WebMediaSource, string]>).map(([id, label]) => [label, id])
)

/** 「Unknown (uncredited)」「Anonymous」这类作者栏当作没有 */
export function realAuthor(author: string | undefined): string {
  const text = (author ?? '').replace(/\s+/g, ' ').trim()
  if (!text || /unknown|uncredited|anonym|unbekannt|佚名|未知|not provided/i.test(text)) return ''
  // 维基的作者栏常是「Bundesarchiv, Bild 183-…」「Photograph by X (www.x.net)」「Photo: X / Agency」：去掉前缀、括号，只留第一段
  const bare = text
    .replace(/^(photo(graph)?|picture|image|foto(grafie)?|bild|author|uploaded)\s*(by|von|:)\s*/i, '')
    .replace(/\s*[(（][^)）]*[)）]\s*/g, ' ')
    .trim()
  return (bare.split(/\s*[,;，；/|]\s*|\s+-\s+/)[0] ?? '').replace(/[\s.,;:。，、]+$/, '').trim()
}

/** 视觉宽度（中日韩字算 1，其余算 0.55） */
export function visualWidth(text: string): number {
  let units = 0
  for (const ch of text) units += /[\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef]/.test(ch) ? 1 : 0.55
  return units
}

/** 按视觉宽度截断，截在词边界上（英文名不截成半个词）；截了才加「…」 */
export function fitWords(text: string, maxUnits: number): string {
  if (visualWidth(text) <= maxUnits) return text
  let out = ''
  for (const part of text.split(/(\s+)/)) {
    if (visualWidth(out + part) > maxUnits - 0.6) break
    out += part
  }
  out = out.trim()
  // 第一个词就放不下（很长的单词 / 一长串中文）：按字截
  if (!out) {
    for (const ch of text) {
      if (visualWidth(out + ch) > maxUnits - 0.6) break
      out += ch
    }
  }
  return `${out.replace(/[\s,，·:：(（-]+$/, '')}…`
}

/** 协议写法统一：「cc by-sa 3.0 at」→「CC BY-SA 3.0 AT」；公有领域写中文 */
export function licenseLabel(license: string | undefined): string {
  const text = (license ?? '').trim()
  if (!text || /版权|copyright|restricted|all rights/i.test(text)) return ''
  if (/public\s*domain|^pd\b|公有领域|cc0/i.test(text)) return '公有领域'
  if (/^cc\b|creative commons/i.test(text)) return text.replace(/creative commons/i, 'CC').toUpperCase().replace(/\s+/g, ' ')
  return text.length > 24 ? '' : text
}

/** 直接给网址下载（没有搜索候选）时按域名认平台 */
const PLATFORM_BY_HOST: Array<[RegExp, WebMediaSource]> = [
  [/(^|\.)(youtube\.com|youtu\.be)$/i, 'youtube'],
  [/(^|\.)(bilibili\.com|b23\.tv)$/i, 'bilibili'],
  [/(^|\.)archive\.org$/i, 'archive'],
  [/(^|\.)wiki(m|p)edia\.org$/i, 'wikimedia'],
  [/(^|\.)pexels\.com$/i, 'pexels'],
  [/(^|\.)pixabay\.com$/i, 'pixabay']
]

/** 从搜索候选 / 下载结果里整理出处（入库时写进 asset.webSource） */
export function sourceInfoOf(input: {
  source?: WebMediaSource
  author?: string
  outlet?: string
  site?: string
  license?: string
  rights?: WebMediaRights
  url?: string
}): WebSourceInfo {
  const host = (input.site ?? '').replace(/^www\./, '')
  const source = input.source ?? PLATFORM_BY_HOST.find(([pattern]) => pattern.test(host))?.[1]
  // 新闻 / 搜图的「作者」其实是站名，平台位已经写了它；平台视频没有作者栏时，outlet 就是频道 / UP 主
  const channel = source === 'youtube' || source === 'bilibili' || source === 'archive' ? input.outlet : ''
  const platform = (source ? PLATFORM_NAME[source] : '') || (channel ? '' : input.outlet) || input.site || '网络'
  const author = realAuthor(source === 'bing-news' || source === 'google-news' || source === 'bing-images' ? '' : input.author || channel)
  return {
    platform: fitWords(platform, 22),
    ...(author && author !== platform ? { author: fitWords(author, 22) } : {}),
    ...(input.license ? { license: input.license } : {}),
    ...(input.rights ? { rights: input.rights } : {}),
    ...(input.url ? { url: input.url } : {})
  }
}

/** 老素材：从文件旁的 .source.json 旁注还原出处 */
export function sourceInfoFromNote(note: WebMediaSourceNote): WebSourceInfo {
  const label = (note.source ?? '').trim()
  const source = SOURCE_BY_LABEL.get(label)
  let host = ''
  try {
    host = note.pageUrl ? new URL(note.pageUrl).hostname.replace(/^www\./, '') : ''
  } catch {
    host = ''
  }
  // 搜图 / 新闻没有「平台名」：署名写图片所在的网站（旁注里 source 是「必应图片」这类搜索入口，不是出处）
  return sourceInfoOf({ source, author: note.author, outlet: source ? undefined : label, site: host, license: note.license, rights: note.rights, url: note.pageUrl })
}

/** 角标文字：「来源：British Pathé」。频道 / 作者优先，平台其次 */
export function badgeTextOf(info: WebSourceInfo): string {
  return `来源：${fitWords(info.author || info.platform, 22)}`
}

/** 片尾清单的一行：「British Pathé · YouTube」「Bundesarchiv · Wikimedia Commons · CC BY-SA 3.0 DE」 */
export function listLineOf(info: WebSourceInfo): string {
  const license = info.rights === 'attribution' ? licenseLabel(info.license) : ''
  const parts = [info.author, info.platform, license].filter((item): item is string => Boolean(item))
  return fitWords([...new Set(parts)].join(' · '), 34)
}

/**
 * 片尾清单：去重、按出现顺序；超过 maxLines 时把同平台的尾巴合并成一行「以及 YouTube 上的另外 N 个频道」。
 */
export function creditLines(infos: WebSourceInfo[], maxLines = 12): string[] {
  const seen = new Map<string, WebSourceInfo>()
  for (const info of infos) {
    const line = listLineOf(info)
    if (!seen.has(line)) seen.set(line, info)
  }
  const lines = [...seen.keys()]
  if (lines.length <= maxLines) return lines
  const kept = lines.slice(0, maxLines - 1)
  const rest = [...seen.values()].slice(maxLines - 1)
  const platforms = [...new Set(rest.map((info) => info.platform))]
  return [...kept, fitWords(`以及 ${platforms.slice(0, 3).join('、')}${platforms.length > 3 ? ' 等' : ''} 上的另外 ${rest.length} 处素材`, 42)]
}

/** 片尾卡放得下几行：清单框高 0.34（按画面高），行高 0.034 × 短边 × 1.65，允许缩到 0.75 倍 */
export function creditLineBudget(width: number, height: number): number {
  const lineH = ((0.034 * Math.min(width, height)) / Math.max(1, height)) * 1.65
  return Math.max(5, Math.min(16, Math.floor(0.34 / lineH / 0.75)))
}
