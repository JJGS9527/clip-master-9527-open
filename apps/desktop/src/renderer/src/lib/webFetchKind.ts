/**
 * fetch_web_media 的一条下回来会是什么：按哪种方式取（截图 / 头图 / 文件 / 视频）、是不是视频。
 *
 * 单独成一个纯函数文件，是为了能直接测（tmp-audit/reel-style-check.cjs）：下载前要分清截图 / 头图（图片）和视频，
 * 供 webMediaTools 的素材策略、下载方式和落轨方式共用。Vox2 第五版起视频默认放行。
 */
import type { WebMediaCandidate, WebMediaFetchMode } from '../../../shared/webMedia'

/** 判断要用到的那几项（webMediaTools 的 FetchItem 是它的超集） */
export type FetchKindItem = { mode: WebMediaFetchMode; present: string; url: string }

/** 这一条实际按哪种方式取：配图卡要网页头图、截图卡要截图，其余照传（auto 交给主进程按地址判断） */
export function fetchModeOf(item: FetchKindItem, candidate: Pick<WebMediaCandidate, 'kind'> | undefined): WebMediaFetchMode {
  const isPage = candidate ? candidate.kind === 'page' : Boolean(item.url) && !/\.(jpe?g|png|webp|gif|avif|mp4|webm|mov)(?:$|[?#])/i.test(item.url)
  if (item.mode === 'auto' && item.present === 'card' && isPage) return 'ogimage'
  if (item.mode === 'auto' && item.present === 'shot') return 'screenshot'
  return item.mode
}

/** 主进程按这些地址走视频下载（和 main/webMedia.ts 的 PLATFORM_VIDEO / VIDEO_FILE 一致） */
const PLATFORM_VIDEO_URL = /(youtube\.com|youtu\.be|bilibili\.com|b23\.tv|x\.com|twitter\.com|douyin\.com|tiktok\.com|weibo\.com|vimeo\.com|ixigua\.com|kuaishou\.com)/i
const VIDEO_FILE_URL = /\.(mp4|m4v|mov|mkv|webm|ogv|avi|mpe?g)(?:$|[?#])/i

/**
 * 这一条下回来会不会是视频。
 * 截图 / 取头图出来的是图片；候选按它的 kind；只给地址的看是不是平台视频页、视频直链 ——
 * 事先认不出的（档案馆条目页这类），fetchItems 下回来再按实际类型拦一次。
 */
export function fetchesVideo(item: FetchKindItem, candidate: Pick<WebMediaCandidate, 'kind'> | undefined): boolean {
  const mode = fetchModeOf(item, candidate)
  if (mode === 'screenshot' || mode === 'ogimage') return false
  if (mode === 'video') return true
  if (candidate) return candidate.kind === 'video'
  if (VIDEO_FILE_URL.test(item.url)) return true
  // X / 推特的帖子页（/status/）主进程按截图取
  return mode === 'auto' && PLATFORM_VIDEO_URL.test(item.url) && !/\/status\//.test(item.url)
}
