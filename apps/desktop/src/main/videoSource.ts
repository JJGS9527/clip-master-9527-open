/**
 * 把一条视频当**资料**读（read_video，主进程这半边）：讲座、访谈、纪录片、发布会、财报电话会里的原话和数字。
 *
 * 顺序：平台元数据（标题、作者、日期、时长、章节）→ 字幕（平台字幕 → yt-dlp 取字幕）→ 都没有就把前 N 分钟的
 * **音频**下回来，交给渲染进程用用户配好的转写引擎（本地 whisper / 云端）转成文字。
 * 转写放在渲染进程做，是因为引擎选择、进度显示、失败提示那一套都在那边（asrQueue / transcribeAsset），不另写一份。
 *
 * 思路参考了 BiliNote、video-to-notes 这类「视频 → 字幕 / 转写 → 笔记」的开源工具；
 * 代码用的是本项目已有的 B 站 / YouTube 详情接口和 yt-dlp 封装。
 */
import { biliDetail, youtubeDetail, ytDlpSubtitles } from './research'
import { httpGet, stripTags, ytDlpAudio, ytDlpInfo, type Rec } from './webMedia'
import { mainLog } from './fileLog'
import type { ReferenceVideo, VideoSourceRequest, VideoSourceResult } from '../shared/research'

const rec = (value: unknown): Rec => (value && typeof value === 'object' ? (value as Rec) : {})
const arr = (value: unknown): unknown[] => (Array.isArray(value) ? value : [])
const str = (value: unknown): string => (typeof value === 'string' ? value : typeof value === 'number' ? String(value) : '')
const numOr = (value: unknown): number | undefined => (typeof value === 'number' && Number.isFinite(value) ? value : undefined)

/** youtube.com/watch?v= / youtu.be/ / shorts/ / live/ / embed/ → 11 位 id */
export function youtubeIdOf(url: string): string {
  return (
    /[?&]v=([\w-]{11})/.exec(url)?.[1] ??
    /youtu\.be\/([\w-]{11})/.exec(url)?.[1] ??
    /youtube\.com\/(?:shorts|live|embed)\/([\w-]{11})/.exec(url)?.[1] ??
    ''
  )
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\.|^m\./, '')
  } catch {
    return ''
  }
}

/** yt-dlp 的 upload_date（YYYYMMDD）→ YYYY-MM-DD */
function ymd(text: string): string | undefined {
  const hit = /^(\d{4})(\d{2})(\d{2})$/.exec(text)
  return hit ? `${hit[1]}-${hit[2]}-${hit[3]}` : undefined
}

export async function readVideoSource(req: VideoSourceRequest): Promise<VideoSourceResult> {
  let url = String(req.url ?? '').trim()
  if (!/^https?:\/\//i.test(url)) return { ok: false, message: '要给 http(s) 开头的视频网址', url }
  const maxMinutes = Math.max(1, Math.min(90, Math.round(req.maxMinutes ?? 20)))
  const started = Date.now()
  // b23.tv 短链先展开（分享出来的 B 站链接基本都是它）
  if (/b23\.tv\//i.test(url)) {
    const res = await httpGet(url, { timeoutMs: 10_000 })
    if (res.finalUrl && /bilibili\.com/i.test(res.finalUrl)) url = res.finalUrl
  }
  const yt = youtubeIdOf(url)
  const bv = /(BV[0-9A-Za-z]{10})/.exec(url)?.[1]
  const video: ReferenceVideo = {
    platform: yt ? 'youtube' : 'bilibili',
    title: '',
    url: yt ? `https://www.youtube.com/watch?v=${yt}` : bv ? `https://www.bilibili.com/video/${bv}` : url,
    author: ''
  }
  const platform = yt ? 'YouTube' : bv ? 'B 站' : hostOf(url) || '网页视频'
  const notes: string[] = []
  try {
    if (bv) await biliDetail(video)
    else if (yt) await youtubeDetail(video)
  } catch (error) {
    notes.push(`平台详情读取失败：${error instanceof Error ? error.message : String(error)}`)
  }
  /**
   * 别的站点（抖音、TED、Vimeo、X、新闻站的视频页…）和平台接口没读到标题的情况：交给 yt-dlp 读元数据。
   * B 站接口没给字幕时 yt-dlp 也再试一次（它会带上用户在设置里配的 cookies，AI 字幕要登录才给）。
   */
  if (!video.title) {
    const meta = await ytDlpInfo(video.url)
    if (meta.ok && meta.info) {
      const info = meta.info
      video.title = str(info.title) || str(info.fulltitle)
      video.author = video.author || str(info.uploader) || str(info.channel) || str(info.creator)
      video.published = video.published || ymd(str(info.upload_date))
      video.durationSec = video.durationSec || numOr(info.duration)
      video.views = video.views ?? numOr(info.view_count)
      video.likes = video.likes ?? numOr(info.like_count)
      if (!video.description && str(info.description)) video.description = stripTags(str(info.description)).slice(0, 1500)
      const chapters = arr(info.chapters)
        .map(rec)
        .map((chapter) => ({ startSec: Math.round(numOr(chapter.start_time) ?? -1), title: str(chapter.title) }))
        .filter((chapter) => chapter.startSec >= 0 && chapter.title)
      if (chapters.length && !video.chapters?.length) video.chapters = chapters.slice(0, 60)
    } else if (!bv && !yt) {
      return { ok: false, message: `这个网址读不出视频信息：${meta.message}`, url }
    } else notes.push(meta.message)
  }
  if (!video.transcript) {
    const subs = await ytDlpSubtitles(video.url)
    if (subs) {
      video.transcript = subs.text
      video.transcriptNote = `字幕（yt-dlp 取的 ${subs.lang}），${subs.lines} 句`
    }
  }
  const result: VideoSourceResult = {
    ok: true,
    message: '',
    url: video.url,
    platform,
    title: video.title || undefined,
    author: video.author || undefined,
    published: video.published,
    durationSec: video.durationSec,
    views: video.views,
    likes: video.likes,
    description: video.description,
    chapters: video.chapters,
    transcript: video.transcript,
    transcriptNote: video.transcriptNote
  }
  if (!video.transcript && req.transcribe !== false) {
    const audio = await ytDlpAudio(video.url, maxMinutes * 60)
    if (audio.ok && audio.path) {
      result.audioPath = audio.path
      result.audioSec = video.durationSec ? Math.min(video.durationSec, maxMinutes * 60) : maxMinutes * 60
      notes.push(audio.message)
    } else notes.push(`没有字幕，下音频也失败：${audio.message}`)
  }
  if (notes.length) result.transcriptNote = [result.transcriptNote, ...notes].filter(Boolean).join('；')
  result.message = result.transcript
    ? `读到字幕 ${result.transcript.length} 字`
    : result.audioPath
      ? '没有字幕，已下好音频等待转写'
      : '没拿到字幕，也没下成音频（只有标题、简介和章节）'
  mainLog('research', 'info', '读视频资料', {
    url: video.url,
    平台: platform,
    字幕字数: result.transcript?.length ?? 0,
    音频: Boolean(result.audioPath),
    ms: Date.now() - started
  })
  return result
}
