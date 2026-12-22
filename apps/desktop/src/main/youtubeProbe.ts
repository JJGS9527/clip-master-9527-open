/**
 * YouTube 视频「讲了什么、哪几秒最对题」的探查（search_web_media 的 probe、inspect_web_video 的 keywords 用）。
 *
 * 两路信息：
 * - **观看页**（匿名读一次，两三秒）：章节、回看热度（most replayed）、预览雪碧图（storyboard）、简介、标签、分类、播放量；
 * - **字幕**（yt-dlp -J 给的 timedtext 地址，json3，带时间）：观看页里的字幕地址要 PO token，匿名取回来是空的
 *   （2026-10-13 实测：页面给的 baseUrl 0 字节、get_transcript 接口 FAILED_PRECONDITION）；yt-dlp 走的是别的客户端，
 *   它给的地址直接能取。一条十秒左右，所以只给排在最前面的几条读，读过的存盘（同一条视频换个检索词又搜到时不再读）。
 *
 * 参考的做法：yt-dlp 的 heatmap / chapters / sb* 故事板字段（yt-dlp#3888）、jdepoix/youtube-transcript-api 取带时间字幕、
 * LuanRT/YouTube.js 读观看页数据；拿「回看热度」切精彩片段的思路来自 yt-heatmap-clipper 这类项目。
 *
 * 观看页匿名被要求登录（LOGIN_REQUIRED）时退到 yt-dlp -J：同样有章节、热度、故事板、字幕，只是慢。
 */
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { heatPeaks, parseJson3Captions, parseVttCaptions, planSections, sectionKeywords, type CaptionCue, type HeatPoint } from '../shared/footageSections'
import { webVideoTailGuardSec, type WebFootageSection, type WebMediaCandidate, type WebMediaChapter, type WebVideoProbeSummary } from '../shared/webMedia'
import { mainLog } from './fileLog'
import { webMediaDir } from './paths'
import { chaptersFromText, collectByKey, extractJsonAfter, httpGet, sheetLoader, tileOf, tinyBitmap, ytDlpInfo, type Rec } from './webMedia'

const rec = (value: unknown): Rec => (value && typeof value === 'object' ? (value as Rec) : {})
const arr = (value: unknown): unknown[] => (Array.isArray(value) ? value : [])
const str = (value: unknown): string => (typeof value === 'string' ? value : typeof value === 'number' ? String(value) : '')
const num = (value: unknown): number | undefined => {
  const n = typeof value === 'number' ? value : typeof value === 'string' && value.trim() ? Number(value) : Number.NaN
  return Number.isFinite(n) ? n : undefined
}
const round1 = (value: number): number => Math.round(value * 10) / 10

/** 预览雪碧图：一张张拼好的缩略图大图，每张 cols×rows 格，每格隔 tileSec 秒 */
type Storyboard = { sheets: Array<{ url: string; startSec: number }>; cols: number; rows: number; w: number; h: number; tileSec: number; referer: string }

export type YouTubeMeta = {
  id: string
  title: string
  channel: string
  durationSec: number
  description: string
  tags: string[]
  category?: string
  views?: number
  published?: string
  chapters: WebMediaChapter[]
  heat: HeatPoint[]
  storyboard?: Storyboard
  /** 观看页 / yt-dlp 给的播放状态（OK 才录得了、下得了） */
  status: string
  via: 'page' | 'ytdlp'
  at: number
}

// ── 观看页 ───────────────────────────────────────────────────────────────

function withEnds(chapters: WebMediaChapter[], duration: number): WebMediaChapter[] {
  return chapters.map((item, index) => ({ ...item, endSec: chapters[index + 1]?.startSec ?? (duration || undefined) }))
}

/** 回看热度：新版在 frameworkUpdates 的 macroMarkersListEntity（HEATMAP），老版是 heatMarkerRenderer */
function heatOfPage(data: Rec | null): HeatPoint[] {
  if (!data) return []
  for (const mutation of arr(rec(rec(rec(data.frameworkUpdates).entityBatchUpdate)).mutations).map(rec)) {
    const list = rec(rec(rec(mutation.payload).macroMarkersListEntity).markersList)
    if (str(list.markerType) !== 'MARKER_TYPE_HEATMAP') continue
    const points = arr(list.markers)
      .map(rec)
      .map((marker): HeatPoint | null => {
        const start = num(marker.startMillis)
        const length = num(marker.durationMillis)
        const value = num(marker.intensityScoreNormalized)
        return start === undefined || length === undefined || value === undefined ? null : { start: start / 1000, end: (start + length) / 1000, value }
      })
      .filter((point): point is HeatPoint => Boolean(point))
    if (points.length) return points
  }
  return collectByKey(data, 'heatMarkerRenderer', 200)
    .map((marker): HeatPoint | null => {
      const start = num(marker.timeRangeStartMillis)
      const length = num(marker.markerDurationMillis)
      const value = num(marker.heatMarkerIntensityScoreNormalized)
      return start === undefined || length === undefined || value === undefined ? null : { start: start / 1000, end: (start + length) / 1000, value }
    })
    .filter((point): point is HeatPoint => Boolean(point))
}

/** spec = 基础地址|档位0|档位1|…，每档 宽#高#张数#列#行#间隔毫秒#名字#签名；取最清楚的一档 */
function storyboardOfSpec(spec: string, duration: number, referer: string): Storyboard | undefined {
  if (!spec || !duration) return undefined
  const [base, ...levels] = spec.split('|')
  const levelIndex = levels.length - 1
  const parts = (levels[levelIndex] ?? '').split('#')
  const [w, h, count, cols, rows, interval] = parts.slice(0, 6).map(Number)
  const name = parts[6] ?? ''
  const sigh = parts[7] ?? ''
  if (!base || !w || !h || !count || !cols || !rows) return undefined
  const tileSec = interval > 0 ? interval / 1000 : duration / count
  const perSheet = cols * rows
  const sheets = Array.from({ length: Math.ceil(count / perSheet) }, (_, sheet) => ({
    url: `${base.replace('$L', String(levelIndex)).replace('$N', name.replace('$M', String(sheet)))}&sigh=${sigh}`,
    startSec: sheet * perSheet * tileSec
  }))
  return { sheets, cols, rows, w, h, tileSec, referer }
}

/** 观看页源码 → 元数据（纯解析，单测用） */
export function parseWatchPage(html: string, id: string): YouTubeMeta | null {
  const player = extractJsonAfter(html, 'ytInitialPlayerResponse')
  if (!player) return null
  const details = rec(player.videoDetails)
  const status = str(rec(player.playabilityStatus).status)
  const duration = num(details.lengthSeconds) ?? 0
  const description = str(details.shortDescription)
  const micro = rec(rec(player.microformat).playerMicroformatRenderer)
  const chapters: WebMediaChapter[] = []
  for (const hit of html.matchAll(/"chapterRenderer":\{"title":\{"simpleText":"((?:[^"\\]|\\.)*)"\},"timeRangeStartMillis":(\d+)/g)) {
    let title = hit[1] ?? ''
    try {
      title = JSON.parse(`"${title}"`) as string
    } catch {
      // 保持原样
    }
    if (!chapters.some((item) => item.startSec === Math.round(Number(hit[2]) / 100) / 10)) chapters.push({ startSec: Math.round(Number(hit[2]) / 100) / 10, title })
  }
  const data = extractJsonAfter(html, 'var ytInitialData') ?? extractJsonAfter(html, 'ytInitialData')
  const published = str(micro.publishDate).slice(0, 10)
  return {
    id,
    title: str(details.title),
    channel: str(details.author),
    durationSec: duration,
    description,
    tags: arr(details.keywords).map(str).filter(Boolean).slice(0, 30),
    ...(str(micro.category) ? { category: str(micro.category) } : {}),
    ...(num(details.viewCount) !== undefined ? { views: num(details.viewCount) } : {}),
    ...(published ? { published } : {}),
    chapters: chapters.length >= 2 ? withEnds(chapters, duration) : chaptersFromText(description, duration),
    heat: heatOfPage(data),
    storyboard: storyboardOfSpec(str(rec(rec(player.storyboards).playerStoryboardSpecRenderer).spec), duration, 'https://www.youtube.com/'),
    status: status || 'UNKNOWN',
    via: 'page',
    at: Date.now()
  }
}

/** yt-dlp -J → 同样的元数据（观看页被要求登录时用；故事板取 sb0/sb1 里最清楚的那档） */
export function metaOfYtDlpInfo(info: Rec, id: string): YouTubeMeta {
  const duration = num(info.duration) ?? 0
  const description = str(info.description)
  const chapters = arr(info.chapters)
    .map(rec)
    .map((item): WebMediaChapter => ({ startSec: num(item.start_time) ?? 0, endSec: num(item.end_time), title: str(item.title) }))
    .filter((item) => item.title)
  const heat = arr(info.heatmap)
    .map(rec)
    .map((point): HeatPoint | null => {
      const start = num(point.start_time)
      const end = num(point.end_time)
      const value = num(point.value)
      return start === undefined || end === undefined || value === undefined ? null : { start, end, value }
    })
    .filter((point): point is HeatPoint => Boolean(point))
  const boards = arr(info.formats)
    .map(rec)
    .filter((format) => /^sb\d/.test(str(format.format_id)) && arr(format.fragments).length)
    .sort((a, b) => (num(b.width) ?? 0) - (num(a.width) ?? 0))
  const best = boards[0]
  let storyboard: Storyboard | undefined
  if (best) {
    const cols = num(best.columns) ?? 0
    const rows = num(best.rows) ?? 0
    const fragments = arr(best.fragments).map(rec)
    const firstSec = num(fragments[0]?.duration) ?? 0
    if (cols && rows && firstSec) {
      let at = 0
      const sheets = fragments.map((fragment) => {
        const sheet = { url: str(fragment.url), startSec: at }
        at += num(fragment.duration) ?? firstSec
        return sheet
      })
      storyboard = { sheets, cols, rows, w: num(best.width) ?? 160, h: num(best.height) ?? 90, tileSec: firstSec / (cols * rows), referer: 'https://www.youtube.com/' }
    }
  }
  const upload = str(info.upload_date)
  return {
    id,
    title: str(info.title),
    channel: str(info.channel) || str(info.uploader),
    durationSec: duration,
    description,
    tags: arr(info.tags).map(str).filter(Boolean).slice(0, 30),
    ...(arr(info.categories).length ? { category: str(arr(info.categories)[0]) } : {}),
    ...(num(info.view_count) !== undefined ? { views: num(info.view_count) } : {}),
    ...(/^\d{8}$/.test(upload) ? { published: `${upload.slice(0, 4)}-${upload.slice(4, 6)}-${upload.slice(6, 8)}` } : {}),
    chapters: chapters.length >= 2 ? chapters : chaptersFromText(description, duration),
    heat,
    ...(storyboard ? { storyboard } : {}),
    status: str(info.availability) === 'public' || !str(info.availability) ? 'OK' : str(info.availability),
    via: 'ytdlp',
    at: Date.now()
  }
}

// ── 缓存 ─────────────────────────────────────────────────────────────────

/** 观看页的元数据只在内存里留 6 小时（故事板地址带签名，会过期） */
const META_TTL_MS = 6 * 60 * 60_000
const metaCache = new Map<string, YouTubeMeta>()
/** 字幕存盘留 30 天：字幕基本不变，一条要十秒 */
const CAPTION_TTL_MS = 30 * 24 * 60 * 60_000
const captionMemo = new Map<string, { lang: string; cues: CaptionCue[]; at: number } | null>()
/** yt-dlp -J 的结果：字幕和观看页退路共用一次 */
const infoMemo = new Map<string, Promise<Rec | null>>()

function metaDir(): string {
  return join(webMediaDir(), 'meta')
}

function rememberMeta(meta: YouTubeMeta): void {
  metaCache.delete(meta.id)
  metaCache.set(meta.id, meta)
  while (metaCache.size > 300) {
    const oldest = metaCache.keys().next().value
    if (oldest === undefined) break
    metaCache.delete(oldest)
  }
}

function infoOf(id: string): Promise<Rec | null> {
  let hit = infoMemo.get(id)
  if (!hit) {
    hit = ytDlpInfo(`https://www.youtube.com/watch?v=${id}`).then((out) => (out.ok && out.info ? out.info : null))
    infoMemo.set(id, hit)
    // 只留最近的几十条（info 里有几百个格式，很大）
    while (infoMemo.size > 40) {
      const oldest = infoMemo.keys().next().value
      if (oldest === undefined) break
      infoMemo.delete(oldest)
    }
  }
  return hit
}

/** 一条视频的元数据：先匿名读观看页，读不到（要登录 / 网络）且允许慢路时退到 yt-dlp -J */
export async function youtubeMeta(id: string, options: { allowYtDlp?: boolean } = {}): Promise<YouTubeMeta | null> {
  const cached = metaCache.get(id)
  if (cached && Date.now() - cached.at < META_TTL_MS) return cached
  const page = await httpGet(`https://www.youtube.com/watch?v=${id}&hl=en`, { timeoutMs: 15_000 })
  const parsed = page.ok ? parseWatchPage(page.text, id) : null
  if (parsed && parsed.status === 'OK' && parsed.durationSec) {
    rememberMeta(parsed)
    return parsed
  }
  if (!options.allowYtDlp) return parsed
  const info = await infoOf(id)
  if (!info) return parsed
  const meta = metaOfYtDlpInfo(info, id)
  rememberMeta(meta)
  return meta
}

/**
 * 挑字幕轨：人工字幕优先；英文（原声识别 en-orig，再 en —— 原声不是英文时它是 YouTube 机翻的英文）、中文，最后才是别的语言的原声。
 * 检索词基本是英文：2026-10-13 实测原声被认成阿拉伯语的那条，只有「1933」这种数字对得上。要 json3（没有就 vtt）。
 */
export function pickCaptionTrack(info: Rec): { lang: string; url: string; ext: string; auto: boolean } | null {
  const pick = (map: Rec, auto: boolean): { lang: string; url: string; ext: string; auto: boolean } | null => {
    const keys = Object.keys(map)
    const order = ['en-orig', 'en', 'en-US', 'en-GB', 'zh-Hans', 'zh-CN', 'zh', 'zh-Hant', 'zh-TW', ...keys.filter((key) => /^(en|zh)/.test(key)), ...keys.filter((key) => /-orig$/.test(key))]
    for (const key of [...new Set(order)]) {
      const list = arr(map[key]).map(rec)
      const track = list.find((item) => str(item.ext) === 'json3') ?? list.find((item) => str(item.ext) === 'vtt')
      if (track && str(track.url)) return { lang: key, url: str(track.url), ext: str(track.ext), auto }
    }
    return null
  }
  return pick(rec(info.subtitles), false) ?? pick(rec(info.automatic_captions), true)
}

/** 一条视频的字幕（带时间）。没有字幕 / 读不到返回 null；结果存盘 */
export async function youtubeCaptions(id: string): Promise<{ lang: string; cues: CaptionCue[] } | null> {
  if (captionMemo.has(id)) return captionMemo.get(id) ?? null
  const file = join(metaDir(), `yt-${id}.captions.json`)
  if (existsSync(file)) {
    try {
      const saved = JSON.parse(await readFile(file, 'utf8')) as { lang: string; cues: CaptionCue[]; at: number }
      if (Date.now() - saved.at < CAPTION_TTL_MS && Array.isArray(saved.cues)) {
        captionMemo.set(id, saved)
        return saved
      }
    } catch {
      // 坏了就重读
    }
  }
  const info = await infoOf(id)
  if (!info) return null
  // 观看页没读成的话，顺手把 yt-dlp 给的元数据也记下来（章节、热度、故事板）
  if (!metaCache.has(id)) rememberMeta(metaOfYtDlpInfo(info, id))
  const track = pickCaptionTrack(info)
  let result: { lang: string; cues: CaptionCue[]; at: number } | null = null
  if (track) {
    const out = await httpGet(track.url, { timeoutMs: 15_000, maxBytes: 6 * 1024 * 1024 })
    const cues = out.ok ? (track.ext === 'json3' ? parseJson3Captions(out.text) : parseVttCaptions(out.text)) : []
    if (cues.length) result = { lang: track.lang, cues, at: Date.now() }
  }
  captionMemo.set(id, result)
  if (result) {
    await mkdir(metaDir(), { recursive: true })
    await writeFile(file, JSON.stringify(result), 'utf8').catch(() => undefined)
  }
  return result
}

// ── 故事板切帧 ───────────────────────────────────────────────────────────

/** 在这些时刻从故事板里切小图（同一张雪碧图只下一次） */
export async function storyboardFrames(board: Storyboard, times: number[], load = sheetLoader(board.referer)): Promise<Array<{ t: number; data: string }>> {
  const perSheet = board.cols * board.rows
  const out: Array<{ t: number; data: string }> = []
  await Promise.all(
    times.map(async (t) => {
      let sheetIndex = 0
      board.sheets.forEach((sheet, index) => {
        if (sheet.startSec <= t + 0.01) sheetIndex = index
      })
      const sheet = board.sheets[sheetIndex]
      if (!sheet) return
      const pos = Math.max(0, Math.min(perSheet - 1, Math.floor((t - sheet.startSec) / board.tileSec)))
      const bytes = await load(sheet.url)
      if (!bytes) return
      const data = tileOf(bytes, { x: (pos % board.cols) * board.w, y: Math.floor(pos / board.cols) * board.h, width: board.w, height: board.h })
      if (data) out.push({ t: round1(sheet.startSec + pos * board.tileSec), data })
    })
  )
  return out.sort((a, b) => a.t - b.t)
}

// ── 选段 ─────────────────────────────────────────────────────────────────

export type ProbeKeywords = { keywords: string[]; strong: string[] }

/**
 * 检索词 + 给的关键词 → 字幕里找的词。
 *
 * 强关键词（人名、事件名）整条保留、不拆词：「fear itself」拆开，itself 就成了强词，哪句字幕都中。
 * 年份不当强词：2026-10-13 实测，一条讲坦慕尼协会的老新闻片字幕里有「April 19 1933」，
 * 靠强词 1933 成了「罗斯福炉边谈话」的首选。年份照常当普通词（检索词里带着）。
 */
export function probeKeywords(queries: string[], keywords: string[] = [], strong: string[] = []): ProbeKeywords {
  const strongList = [
    ...new Set(
      strong
        .map((word) => word.replace(/\s+/g, ' ').trim().toLowerCase())
        .filter((word) => word.length >= 2 && !/^\d+$/.test(word))
    )
  ].slice(0, 12)
  return {
    keywords: sectionKeywords([...keywords, ...queries], 28),
    strong: strongList
  }
}

function summaryOf(meta: YouTubeMeta, captions: boolean): WebVideoProbeSummary {
  return {
    chapters: meta.chapters.length,
    captions,
    heatPeaks: heatPeaks(meta.heat, meta.durationSec)
      .slice(0, 3)
      .map((point) => round1(point.start)),
    ...(meta.description ? { description: meta.description.replace(/\s+/g, ' ').slice(0, 160) } : {}),
    ...(meta.tags.length ? { tags: meta.tags.slice(0, 8) } : {}),
    ...(meta.category ? { category: meta.category } : {}),
    ...(meta.views !== undefined ? { views: meta.views } : {}),
    ...(meta.published ? { published: meta.published } : {})
  }
}

/** 按元数据（+ 字幕）给一条视频算建议区间 */
export function sectionsOf(meta: YouTubeMeta, words: ProbeKeywords, cues: CaptionCue[] | undefined, moments: WebMediaChapter[] | undefined, max = 3): WebFootageSection[] {
  return planSections({
    durationSec: meta.durationSec,
    keywords: words.keywords,
    strong: words.strong,
    chapters: meta.chapters,
    ...(cues?.length ? { cues } : {}),
    heat: meta.heat,
    ...(moments?.length ? { moments } : {}),
    tailGuardSec: webVideoTailGuardSec(meta.durationSec, 'youtube'),
    lengthSec: 6,
    max
  })
}

/** 几帧小图（16×9 BGRA）两两之间的最大平均色差（0–255）；不到两帧返回 undefined */
export function bitmapMotion(bitmaps: Buffer[]): number | undefined {
  if (bitmaps.length < 2) return undefined
  let max = 0
  for (let i = 0; i < bitmaps.length; i += 1) {
    for (let j = i + 1; j < bitmaps.length; j += 1) {
      const a = bitmaps[i] as Buffer
      const b = bitmaps[j] as Buffer
      const n = Math.min(a.length, b.length)
      let sum = 0
      let count = 0
      for (let p = 0; p + 3 < n; p += 4) {
        sum += Math.abs((a[p] ?? 0) - (b[p] ?? 0)) + Math.abs((a[p + 1] ?? 0) - (b[p + 1] ?? 0)) + Math.abs((a[p + 2] ?? 0) - (b[p + 2] ?? 0))
        count += 3
      }
      if (count) max = Math.max(max, sum / count)
    }
  }
  return Math.round(max * 10) / 10
}

/**
 * 画面变化低于这个值（0–255）算「一张静图配音频」。定得很低：固定机位的演讲新闻片人在动、胶片有闪烁，
 * 缩到 16×9 也有两三个色阶的差；静图的几帧只差 JPEG 噪声（1 以下）。
 */
export const STATIC_MOTION = 1.2

/** 有限并发跑一组任务；到点没开始的就不开始（已经在跑的照常跑完） */
async function pool<T>(items: T[], limit: number, deadline: number, work: (item: T) => Promise<void>): Promise<void> {
  let next = 0
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length && Date.now() < deadline) {
      const item = items[next]
      next += 1
      if (item !== undefined) {
        await work(item).catch((error: unknown) => {
          // 单条失败不拖垮整批，但 worker 自己抛的错（不是网络失败）原来整个被吞，查不到为什么少了几条
          mainLog('youtube', 'warn', '并发探测里有一条失败，已跳过', { detail: error instanceof Error ? error.message.slice(0, 200) : String(error) })
        })
      }
    }
  })
  await Promise.all(runners)
}

/** 等一个 promise，最多等到 deadline（到点返回 undefined，原 promise 继续在后台跑） */
function until<T>(work: Promise<T>, deadline: number): Promise<T | undefined> {
  const left = deadline - Date.now()
  if (left <= 0) return Promise.resolve(undefined)
  return Promise.race([work, new Promise<undefined>((resolve) => setTimeout(() => resolve(undefined), left))])
}

/**
 * 给搜索结果里排在前面的 YouTube 候选读元数据、算建议区间、切预览帧（就地写进候选的 sections / probe）。
 *
 * - 观看页 4 条并发；字幕只给前 captionsTop 条读（yt-dlp 一条十秒左右，3 条并发）；
 * - 整个过程最多 budgetMs：到点没读完的就不等了（搜索结果照常返回，只是那几条没有建议区间）；
 * - 每条最多带 2 段建议区间的预览帧（每段 2 张），联系表上看的就是要下的那几秒。
 */
export async function probeYouTubeCandidates(
  list: WebMediaCandidate[],
  options: { words: ProbeKeywords; budgetMs: number; captionsTop: number; frames: boolean }
): Promise<{ count: number; captions: number; ms: number }> {
  const started = Date.now()
  const deadline = started + Math.max(3000, options.budgetMs)
  const targets = list.filter((item) => item.source === 'youtube' && item.kind === 'video' && /^youtube:[\w-]{11}$/.test(item.id))
  if (!targets.length) return { count: 0, captions: 0, ms: 0 }
  const metas = new Map<string, YouTubeMeta>()
  const cues = new Map<string, CaptionCue[]>()
  const idOf = (item: WebMediaCandidate): string => item.id.slice('youtube:'.length)
  // 字幕和观看页同时开始读：字幕慢，等观看页读完再开就来不及了
  const captionTargets = targets.slice(0, Math.max(0, options.captionsTop))
  const captionWork = Promise.all(
    captionTargets.map(async (item, index) => {
      // 错开一点启动（三条 yt-dlp 同时起，Windows 上开进程本身就要一两秒）
      await new Promise((resolve) => setTimeout(resolve, index * 400))
      if (Date.now() >= deadline) return
      const got = await until(youtubeCaptions(idOf(item)), deadline)
      if (got?.cues.length) cues.set(item.id, got.cues)
    })
  )
  await pool(targets, 4, deadline, async (item) => {
    const meta = await until(youtubeMeta(idOf(item)), deadline)
    if (meta && meta.durationSec) metas.set(item.id, meta)
  })
  await until(captionWork, deadline)
  // 观看页没读成、字幕那一路顺手记下了 yt-dlp 的元数据
  for (const item of captionTargets) {
    if (!metas.has(item.id)) {
      const fallback = metaCache.get(idOf(item))
      if (fallback?.durationSec) metas.set(item.id, fallback)
    }
  }
  let withCaptions = 0
  const frameJobs: Array<Promise<void>> = []
  for (const item of targets) {
    const meta = metas.get(item.id)
    if (!meta) continue
    const itemCues = cues.get(item.id)
    if (itemCues?.length) withCaptions += 1
    const sections = sectionsOf(meta, options.words, itemCues, item.moments)
    item.probe = summaryOf(meta, Boolean(itemCues?.length))
    if (!item.durationSec && meta.durationSec) item.durationSec = meta.durationSec
    if (!sections.length) continue
    item.sections = sections
    const board = meta.storyboard
    if (options.frames && board && Date.now() < deadline) {
      const load = sheetLoader(board.referer)
      frameJobs.push(
        (async () => {
          const sampled: Array<{ t: number; data: string }> = []
          for (const section of sections.slice(0, 2)) {
            const span = section.toSec - section.fromSec
            const frames = await until(storyboardFrames(board, [section.fromSec + span * 0.25, section.fromSec + span * 0.75], load), deadline + 4000)
            if (frames?.length) {
              section.frames = frames
              sampled.push(...frames)
            }
          }
          // 动没动：再从片子 25% / 75% 处各取一帧（同一张雪碧图不再下）。几帧至少隔开 20 秒才下结论，固定机位的短镜头不算
          if (meta.durationSec > 60) {
            const spread = await until(storyboardFrames(board, [meta.durationSec * 0.25, meta.durationSec * 0.75], load), deadline + 4000)
            sampled.push(...(spread ?? []))
          }
          const times = sampled.map((frame) => frame.t)
          if (times.length < 2 || Math.max(...times) - Math.min(...times) < 20 || !item.probe) return
          const motion = bitmapMotion(sampled.map((frame) => tinyBitmap(frame.data)).filter((bitmap): bitmap is Buffer => Boolean(bitmap)))
          if (motion === undefined) return
          item.probe.motion = motion
          if (motion < STATIC_MOTION) {
            item.probe.static = true
            item.quality = {
              score: Math.round(((item.quality?.score ?? 0) - 2.5) * 10) / 10,
              notes: ['画面几乎不动（像是一张静图配音频），不适合当 B-roll', ...(item.quality?.notes ?? [])]
            }
          }
        })()
      )
    }
  }
  // 切帧给 4 秒的宽限：雪碧图已经在下了，等一下比丢掉划算
  await until(Promise.all(frameJobs), deadline + 4000)
  const ms = Date.now() - started
  mainLog('webMedia', 'info', '读 YouTube 候选的字幕 / 章节 / 热度', {
    候选: targets.length,
    读到: metas.size,
    有字幕: withCaptions,
    有建议区间: targets.filter((item) => item.sections?.length).length,
    ms
  })
  return { count: metas.size, captions: withCaptions, ms }
}

/** inspect_web_video 给了 keywords：读字幕、算建议区间（观看页已经由调用方读过） */
export async function inspectSections(
  id: string,
  words: ProbeKeywords,
  moments?: WebMediaChapter[]
): Promise<{ sections: WebFootageSection[]; heatPeaks: number[]; captionHits: Array<{ t: number; text: string }>; notes: string[] }> {
  const notes: string[] = []
  const meta = await youtubeMeta(id, { allowYtDlp: true })
  if (!meta) return { sections: [], heatPeaks: [], captionHits: [], notes: ['读不到这条视频的元数据（章节 / 热度 / 字幕）'] }
  const captions = await youtubeCaptions(id)
  if (!captions) notes.push('这条视频没有字幕（或读不到）：建议区间只按章节和回看热度算')
  const sections = sectionsOf(meta, words, captions?.cues, moments)
  const tests = [...words.strong, ...words.keywords].map((word) => word.toLowerCase())
  const captionHits = (captions?.cues ?? [])
    .filter((cue) => tests.some((word) => cue.text.toLowerCase().includes(word)))
    .slice(0, 12)
    .map((cue) => ({ t: cue.start, text: cue.text.slice(0, 80) }))
  if (meta.storyboard) {
    const load = sheetLoader(meta.storyboard.referer)
    for (const section of sections.slice(0, 3)) {
      const span = section.toSec - section.fromSec
      section.frames = await storyboardFrames(meta.storyboard, [section.fromSec + span * 0.25, section.fromSec + span * 0.75], load)
    }
  }
  return {
    sections,
    heatPeaks: heatPeaks(meta.heat, meta.durationSec)
      .slice(0, 5)
      .map((point) => round1(point.start)),
    captionHits,
    notes
  }
}
