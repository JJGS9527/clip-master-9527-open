import { createHash, randomUUID } from 'node:crypto'
import { constants, createReadStream } from 'node:fs'
import { copyFile, link, lstat, open, readdir, readFile, stat, unlink, writeFile } from 'node:fs/promises'
import type { CornerMatch, CornerPatch } from './douyinMark'
import type { IncomingMessage } from 'node:http'
import { get } from 'node:https'
import { join } from 'node:path'
import { douyinLinks, douyinProfileLinks, type DouyinDownloadProgress, type DouyinDownloadRequest, type DouyinDownloadResult, type DouyinReference, type DouyinVersion } from '../shared/douyinDownload'

// 只读公开分享页。分享版保持原地址，播放版只用公开的作品标识，不运行页面脚本或借用浏览器登录态。
const MOBILE = 'Mozilla/5.0 (Linux; Android 13; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36'
const MAX_BYTES = 2 * 1024 ** 3
const PAGE_ORIGIN = 'https://www.iesdouyin.com'
type Progress = (event: DouyinDownloadProgress) => void
type Kind = 'page' | 'media'

/** 只在当前参考目录配对本功能生成的文件和出处，不依赖工程、缓存或上次会话。 */
export async function recentDouyinReferences(directory: string, matching?: ReadonlySet<string>): Promise<DouyinReference[]> {
  if (!directory) return []
  const entries = await readdir(directory, { withFileTypes: true }).catch(() => [])
  const names = new Set(entries.filter((entry) => entry.isFile()).map((entry) => entry.name))
  const recent: Array<DouyinReference & { time: number }> = []
  for (const name of names) {
    const id = /^抖音-(?:.*-)?(\d{15,20})(?: \(\d+\))?\.mp4$/.exec(name)?.[1]
    if (!id || (matching && !matching.has(id)) || !names.has(name + '.source.json')) continue
    const path = join(directory, name)
    try {
      const file = await lstat(path)
      const note = await lstat(path + '.source.json')
      if (!file.isFile() || !file.size || !note.isFile() || note.size > 65536) continue
      const source = JSON.parse(await readFile(path + '.source.json', 'utf8'))
      if (source.pageUrl !== 'https://www.douyin.com/video/' + id || typeof source.title !== 'string') continue
      const author = typeof source.author === 'string' ? source.author : ''
      const version = source.version === 'direct' || source.version === 'repaired' || source.version === 'playback'
        ? source.version : 'share'
      recent.push({ path, id, author, title: source.title, bytes: file.size, time: file.mtimeMs, version })
    } catch {
      // 记录损坏或文件刚被移动，其他参考片仍能回看。
    }
  }
  recent.sort((a, b) => b.time - a.time)
  return matching ? recent : recent.slice(0, 5)
}

export function allowedDouyinUrl(url: URL, kind: Kind): boolean {
  if (url.protocol !== 'https:' || url.port || url.username || url.password) return false
  if (kind === 'page') return ['v.douyin.com', 'www.douyin.com', 'www.iesdouyin.com', 'iesdouyin.com', 'm.douyin.com', 'douyin.com'].includes(url.hostname)
  return url.hostname === 'aweme.snssdk.com' || url.hostname === 'www.iesdouyin.com' ||
    /^(?:[a-z0-9-]+\.)+(?:douyinvod|douyinpic|bytecdn|zjcdn)\.com$/.test(url.hostname)
}

async function request(url: URL, kind: Kind, signal: AbortSignal): Promise<IncomingMessage> {
  signal.throwIfAborted()
  if (!allowedDouyinUrl(url, kind)) throw new Error('抖音返回了不支持的跳转地址，已停止下载')
  return new Promise((resolve, reject) => {
    const req = get(url, {
      signal,
      headers: { 'User-Agent': MOBILE, 'Accept-Encoding': 'identity', Referer: PAGE_ORIGIN + '/' }
    }, resolve)
    req.setTimeout(25_000, () => req.destroy(new Error('抖音连接超时，请检查网络后重试')))
    req.on('error', reject)
  })
}

function redirect(response: IncomingMessage, url: URL): URL | undefined {
  if (![301, 302, 303, 307, 308].includes(response.statusCode ?? 0)) return
  response.destroy()
  if (!response.headers.location) throw new Error('抖音返回了空的跳转地址')
  return new URL(response.headers.location, url)
}

async function resolveId(input: string, signal: AbortSignal): Promise<string> {
  let url = new URL(input)
  for (let n = 0; n < 5; n++) {
    if (!allowedDouyinUrl(url, 'page')) throw new Error('短链跳转到了抖音以外的站点')
    const canonical = douyinLinks(url.href)[0]
    if (canonical?.startsWith('https://www.douyin.com/video/')) return canonical.split('/').pop()!
    const response = await request(url, 'page', signal)
    const next = redirect(response, url)
    if (!next) {
      response.destroy()
      break
    }
    url = next
  }
  throw new Error('短链接失效或没有指向单条视频。博主主页请切换到「主页批量」。')
}

export async function resolveProfileId(input: string, signal: AbortSignal): Promise<string> {
  if (!input || douyinProfileLinks(input)[0] !== input) throw new Error('请粘贴一位博主的抖音主页链接')
  let url = new URL(input)
  for (let n = 0; n < 5; n++) {
    signal.throwIfAborted()
    if (!allowedDouyinUrl(url, 'page')) throw new Error('主页短链跳转到了不支持的地址')
    const key = /^\/(?:share\/)?user\/([\w-]{5,160})\/?$/.exec(url.pathname)?.[1]
    if (key && url.hostname !== 'v.douyin.com') return key
    if (url.hostname !== 'v.douyin.com') break
    const response = await request(url, 'page', signal)
    const next = redirect(response, url)
    if (!next) { response.destroy(); break }
    url = next
  }
  throw new Error('该链接没有指向博主主页，请在抖音个人页选择「分享主页」并复制链接')
}

async function fetchResource(input: string, kind: Kind, signal: AbortSignal): Promise<IncomingMessage> {
  let url = new URL(input)
  for (let n = 0; n < 6; n++) {
    const response = await request(url, kind, signal)
    const next = redirect(response, url)
    if (next) {
      url = next
      continue
    }
    if (response.statusCode === 200) return response
    response.destroy()
    if (response.statusCode === 429) throw Object.assign(new Error('抖音请求过于频繁，请稍后再试'), { code: 'RATE_LIMIT' })
    throw new Error('抖音未提供可下载的公开视频（HTTP ' + response.statusCode + '）')
  }
  throw new Error('抖音页面跳转次数过多，请更换分享链接')
}

type PlayAddress = { url_list?: string[] }
type ShareItem = {
  aweme_id?: string
  desc?: string
  author?: { nickname?: string; sec_uid?: string }
  video?: {
    duration?: number
    play_addr?: PlayAddress
    download_addr?: PlayAddress
    bit_rate?: Array<{ bit_rate?: number; play_addr?: PlayAddress }>
  }
  images?: unknown[]
  video_control?: { allow_download?: boolean; prevent_download?: boolean }
  status?: { allow_download?: boolean; is_delete?: boolean; private_status?: number }
}

function publicPlayback(urls: string[] | undefined): string | undefined {
  for (const value of Array.isArray(urls) ? urls : []) {
    if (typeof value !== 'string' || !URL.canParse(value)) continue
    const url = new URL(value)
    if (!allowedDouyinUrl(url, 'media')) continue
    if (url.hostname === 'aweme.snssdk.com' && /^\/aweme\/v1\/play(?:wm)?\/?$/.test(url.pathname)) {
      const videoId = url.searchParams.get('video_id')
      if (!videoId || !/^[\w-]{10,128}$/.test(videoId)) continue
      const play = new URL('https://aweme.snssdk.com/aweme/v1/play/')
      play.search = new URLSearchParams({ video_id: videoId, ratio: '1080p', line: '0' }).toString()
      return play.href
    }
    if (url.hostname.endsWith('.douyinvod.com') && !url.searchParams.has('logo_name')) return url.href
  }
}

// 同一清晰度的多个 CDN 通常只是镜像。只检查分享页实际列出的不同播放版本。
function playbackCandidates(video: ShareItem['video']): string[] {
  const rates = Array.isArray(video?.bit_rate) ? [...video.bit_rate] : []
  rates.sort((a, b) => Number(b?.bit_rate ?? 0) - Number(a?.bit_rate ?? 0))
  const candidates = new Set<string>()
  for (const address of [video?.play_addr, ...rates.map((r) => r?.play_addr)]) {
    const url = publicPlayback(address?.url_list)
    if (url) candidates.add(url)
    if (candidates.size >= 3) break
  }
  if (!candidates.size) throw new Error('这条作品未提供支持的公开播放地址，可以改为下载分享版')
  return [...candidates]
}

export function readDouyinPage(html: string, id: string, noWatermark = false, profileId?: string) {
  const raw = /(?:window\.)?_ROUTER_DATA\s*=\s*(\{[\s\S]*?\})\s*;?\s*<\/script>/i.exec(html)?.[1]
  type Page = { videoInfoRes?: { item_list?: ShareItem[] } }
  let data: Record<string, Page | null> | undefined
  try {
    if (raw) data = JSON.parse(raw)?.loaderData
  } catch {
    throw new Error('抖音分享页数据不完整，请稍后重试')
  }
  const item = Object.values(data ?? {}).flatMap((page) => page?.videoInfoRes?.item_list ?? []).find((entry) => entry?.aweme_id === id)
  if (!item) throw new Error('分享页未返回这条公开视频，可能已下架、需要验证或页面已经改版')
  if (profileId && item.author?.sec_uid !== profileId) throw new Error('分享页无法确认作品属于这位博主，已跳过')
  if (item.images?.length) throw new Error('这是图文作品，目前仅支持单条视频')
  if (item.status?.is_delete || item.status?.private_status || item.status?.allow_download === false ||
      item.video_control?.allow_download === false || item.video_control?.prevent_download) {
    throw new Error('这条作品不可公开下载')
  }
  const video = item.video
  const urls = video?.download_addr?.url_list?.length ? video.download_addr.url_list : video?.play_addr?.url_list
  const share = Array.isArray(urls) && urls.find((value) => {
    try { return typeof value === 'string' && allowedDouyinUrl(new URL(value), 'media') } catch { return false }
  })
  const candidates = noWatermark ? playbackCandidates(video) : share ? [share] : []
  if (!candidates.length) throw new Error('抖音分享页没有提供支持的视频地址')
  const title = (typeof item.desc === 'string' && item.desc.trim()) || '抖音视频'
  const author = typeof item.author?.nickname === 'string' ? item.author.nickname.trim() : ''
  return { candidates, title, author, seconds: Number(video?.duration || 0) / 1000 }
}

async function metadata(id: string, signal: AbortSignal, noWatermark: boolean, profileId?: string) {
  const response = await fetchResource(PAGE_ORIGIN + '/share/video/' + id + '/', 'page', signal)
  const chunks: Buffer[] = []
  let bytes = 0
  for await (const chunk of response) {
    bytes += chunk.length
    if (bytes > 4 * 1024 ** 2) throw new Error('分享页数据异常，已停止下载')
    chunks.push(chunk)
  }
  return readDouyinPage(Buffer.concat(chunks).toString('utf8'), id, noWatermark, profileId)
}

async function saveMp4(url: string, tmp: string, signal: AbortSignal, report: (bytes: number, total: number) => void) {
  const response = await fetchResource(url, 'media', signal)
  const total = Number(response.headers['content-length'] ?? 0)
  const type = response.headers['content-type'] ?? ''
  try {
    if (total > MAX_BYTES) throw new Error('实验功能暂时只支持 2 GB 以内的视频')
    if (type && !/^(?:video\/mp4|application\/octet-stream)\b/i.test(type)) throw new Error('抖音返回的内容不是 MP4 视频')
    const file = await open(tmp, 'wx')
    try {
      const digest = createHash('sha256')
      let bytes = 0
      let last = 0
      let head = Buffer.alloc(0)
      for await (const chunk of response) {
        signal.throwIfAborted()
        bytes += chunk.length
        if (bytes > MAX_BYTES) throw new Error('视频超过 2 GB，已停止下载')
        if (head.length < 8) {
          head = Buffer.concat([head, chunk.subarray(0, 8 - head.length)])
          if (head.length === 8 && head.toString('ascii', 4) !== 'ftyp') throw new Error('文件头无效，抖音未返回 MP4 视频')
        }
        await file.writeFile(chunk)
        digest.update(chunk)
        if (Date.now() - last > 160 || bytes === total) {
          report(bytes, total)
          last = Date.now()
        }
      }
      if (bytes < 8 || (total && total !== bytes) || !response.complete) throw new Error('视频接收不完整，请重试')
      return { bytes, sha256: digest.digest('hex') }
    } finally {
      await file.close()
    }
  } finally {
    response.destroy()
  }
}

// 只在文件完整且通过探测后发布，不覆盖已有文件。移动硬盘可能不支持硬链接。
async function publish(tmp: string, directory: string, stem: string): Promise<string> {
  for (let i = 1; i <= 1000; i++) {
    const path = join(directory, stem + (i === 1 ? '' : ' (' + i + ')') + '.mp4')
    try {
      await link(tmp, path).catch(async (error: NodeJS.ErrnoException) => {
        if (!['EPERM', 'ENOSYS', 'ENOTSUP', 'EXDEV', 'EINVAL'].includes(error.code ?? '')) throw error
        await copyFile(tmp, path, constants.COPYFILE_EXCL)
      })
      return path
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error
    }
  }
  throw new Error('目录下同名文件过多，请更换保存目录')
}

type Probe = { streams?: Array<{ codec_type?: string; width?: number; height?: number }>; format?: { duration?: string } }

export type ScanCorner = (input: string, width: number, height: number, duration: number, signal: AbortSignal) => Promise<CornerMatch | null>
export type RepairCorner = (input: string, output: string, patch: CornerPatch, height: number, duration: number,
  signal: AbortSignal, onFraction: (fraction: number) => void) => Promise<void>

async function verifyRepair(file: string, original: Probe, probe: (path: string) => Promise<unknown>, signal: AbortSignal) {
  const { size } = await stat(file)
  if (!size || size > MAX_BYTES) throw new Error('修复结果为空或超过 2 GB，未保存视频')
  const checked = await probe(file) as Probe
  signal.throwIfAborted()
  const video = (p: Probe) => p.streams?.find((stream) => stream.codec_type === 'video')
  const audioCount = (p: Probe) => p.streams?.filter((stream) => stream.codec_type === 'audio').length
  const delta = Math.abs(Number(checked.format?.duration) - Number(original.format?.duration))
  if (video(checked)?.width !== video(original)?.width || video(checked)?.height !== video(original)?.height ||
      audioCount(checked) !== audioCount(original) || !(delta < 0.15)) {
    throw new Error('修复后的画幅、音轨或时长与来源不匹配，未保存视频')
  }
  const digest = createHash('sha256')
  for await (const chunk of createReadStream(file, { signal })) digest.update(chunk)
  return { bytes: size, sha256: digest.digest('hex') }
}

export async function downloadDouyin(
  { links, directory, mode, profileId }: DouyinDownloadRequest,
  signal: AbortSignal,
  progress: Progress,
  probe: (path: string) => Promise<unknown>,
  scanCorner?: ScanCorner,
  repairCorner?: RepairCorner
): Promise<DouyinDownloadResult> {
  if (mode !== 'share' && mode !== 'direct' && mode !== 'repair') throw new Error('请选择下载方式')
  if (profileId !== undefined && (typeof profileId !== 'string' || !/^[\w-]{5,160}$/.test(profileId))) throw new Error('博主标识无效，请重新读取主页')
  if (!Array.isArray(links) || !links.length || links.length > 4 || links.some((url) => typeof url !== 'string' || douyinLinks(url)[0] !== url)) {
    throw new Error('请粘贴单条抖音作品的分享文案或链接')
  }
  progress({ stage: 'resolve' })
  const ids = new Set<string>()
  for (const url of links) {
    ids.add(await resolveId(url, signal))
    if (ids.size > 1) throw new Error('检测到多条不同的作品，请一次下载一条')
  }
  const [id] = ids
  const { title, author, candidates, seconds } = await metadata(id, signal, mode !== 'share', profileId)
  for (const [index, media] of candidates.entries()) {
    signal.throwIfAborted()
    const tmp = join(directory, '.douyin-' + randomUUID() + '.part')
    const repaired = tmp + '.repaired'
    try {
      const report = (bytes: number, total: number) => progress({ stage: 'download', title, author, bytes, total })
      report(0, 0)
      const source = await saveMp4(media, tmp, signal, report)
      let file = source
      let version: DouyinVersion = mode === 'share' ? 'share' : 'direct'
      progress({ stage: 'verify', title, author, bytes: source.bytes, total: source.bytes })
      signal.throwIfAborted()
      const info = await probe(tmp) as Probe
      signal.throwIfAborted()
      const video = info.streams?.find((stream) => stream.codec_type === 'video')
      const duration = Number(info.format?.duration)
      if (!video?.width || !video.height || !Number.isFinite(duration) || duration <= 0 || duration + 2 < seconds) {
        throw new Error('视频轨道或时长不完整，未保存文件')
      }
      if (mode !== 'share') {
        if (!scanCorner) throw new Error('无法启动角标检查，未保存视频')
        progress({ stage: 'scan', title, author, candidate: index + 1, candidates: candidates.length })
        const mark = await scanCorner(tmp, video.width, video.height, duration, signal)
        signal.throwIfAborted()
        if (mark !== null) {
          if (typeof mark?.makePatch !== 'function') throw new Error('未能确认角标检查结果，未保存视频')
          if (mode === 'direct') continue
          if (!repairCorner) throw new Error('无法启动局部修复，未保存视频')
          const onFraction = (fraction: number) => progress({ stage: 'repair', title, author, fraction })
          onFraction(0)
          await repairCorner(tmp, repaired, mark.makePatch(), video.height, duration, signal, onFraction)
          signal.throwIfAborted()
          progress({ stage: 'verify', title, author })
          file = await verifyRepair(repaired, info, probe, signal)
          version = 'repaired'
        }
      }
      signal.throwIfAborted()
      const label = Array.from(title.split('#')[0].trim().replace(/[<>:"/\\|?*\x00-\x1f\u202a-\u202e\u2066-\u2069]/g, '_')).slice(0, 52).join('')
      const prefix = version === 'repaired' ? '抖音-本地修复-' : version === 'direct' ? '抖音-直下-' : '抖音-'
      const path = await publish(version === 'repaired' ? repaired : tmp, directory, prefix + (label ? label + '-' : '') + id)
      const note = {
        version, sha256: file.sha256, sourceSha256: version === 'repaired' ? source.sha256 : undefined,
        processing: version === 'repaired' ? '手动选择局部修复，固定抖音角标经补画，视频重新编码，音轨直接复制' :
          version === 'direct' ? '公开播放版直下，抽样未检出固定抖音角标，文件未经修改' : '原始分享版',
        title, author, pageUrl: 'https://www.douyin.com/video/' + id, source: '抖音',
        profileUrl: profileId ? 'https://www.douyin.com/user/' + profileId : undefined,
        rights: 'restricted', license: '版权归原作者，使用前请确认授权', fetchedAt: new Date().toISOString()
      }
      const warning = await writeFile(path + '.source.json', JSON.stringify(note, null, 2), { flag: 'wx' })
        .then(() => undefined, () => '视频已保存，但未能写入来源记录')
      return { ok: true, path, id, version, title, author, bytes: file.bytes, duration, width: video.width, height: video.height, warning }
    } finally {
      await unlink(tmp).catch(() => {})
      if (mode === 'repair') await unlink(repaired).catch(() => {})
    }
  }
  throw new Error('未找到可直接下载的无水印版本，未保存文件。需要处理固定角标时，请手动点「局部修复去水印」。')
}
