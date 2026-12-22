/** 只把规范化后的作品链接传给主进程，分享人的追踪参数和整段文案不进 IPC 日志。 */
function extractLinks(text: string, profile: boolean): string[] {
  if (typeof text !== 'string' || text.length > 16384) return []
  const links = new Set<string>()
  const plain = text.replace(/\\([:/?&=])/g, '$1').replace(/&amp;/gi, '&')
  for (const match of plain.matchAll(/https?:\/\/[^\s<>"'，。！？、；）【】（）「」\[\]()]+/gi)) {
    let url: URL
    try {
      url = new URL(match[0].replace(/[.,;!]+$/, ''))
    } catch {
      continue
    }
    if (url.username || url.password || url.port) continue
    if (url.hostname === 'v.douyin.com') {
      const token = /^\/([a-zA-Z0-9_-]{4,64})\/?$/.exec(url.pathname)?.[1]
      if (token) links.add('https://v.douyin.com/' + token + '/')
      continue
    }
    if (!/^(?:(?:www|m)\.)?(?:douyin|iesdouyin)\.com$/.test(url.hostname)) continue
    if (profile) {
      const key = /^\/(?:share\/)?user\/([\w-]{5,160})\/?$/.exec(url.pathname)?.[1]
      if (key) links.add('https://www.douyin.com/user/' + key)
      continue
    }
    const id = /^\/(?:(?:share|jingxuan)\/)?video\/(\d{15,20})\/?$/.exec(url.pathname)?.[1] ?? url.searchParams.get('modal_id')
    // 抖音作品号超过 Number.MAX_SAFE_INTEGER，保持为字符串。
    if (id && /^\d{15,20}$/.test(id)) links.add('https://www.douyin.com/video/' + id)
  }
  return [...links]
}

export const douyinLinks = (text: string) => extractLinks(text, false)
export const douyinProfileLinks = (text: string) => extractLinks(text, true)

export type DouyinPost = { id: string; title: string; pinned: boolean }
export type DouyinProfile = {
  profileId: string
  author: string
  total?: number
  posts: DouyinPost[]
  note: string
  login: boolean
}
export type DouyinProfileResult = { ok: true; profile: DouyinProfile } | { ok: false; message: string; canceled?: boolean }
export type DouyinProfileProgress = { count: number; total?: number; waiting?: boolean }

export type DouyinDownloadMode = 'share' | 'direct' | 'repair'
export type DouyinDownloadRequest = { links: string[]; directory: string; mode: DouyinDownloadMode; profileId?: string }
export const DOUYIN_VERSIONS = {
  share: '分享版',
  playback: '公开播放版',
  direct: '播放版直下',
  repaired: '本地修复版'
} as const
export type DouyinVersion = keyof typeof DOUYIN_VERSIONS
export type DouyinDownloadProgress = {
  stage: 'resolve' | 'download' | 'verify' | 'scan' | 'repair'
  fraction?: number
  candidate?: number
  candidates?: number
  title?: string
  author?: string
  bytes?: number
  total?: number
}
export type DouyinReference = {
  version: DouyinVersion
  path: string
  id: string
  title: string
  author: string
  bytes: number
  warning?: string
}
export type DouyinDownloadResult =
  | { ok: false; message: string; canceled?: boolean; stopBatch?: boolean }
  | (DouyinReference & { ok: true; duration: number; width: number; height: number })

/** 手动修复会先尝试直下。已有修复件绝不能冒充直下。 */
export function savedForMode(version: DouyinVersion, mode: DouyinDownloadMode): boolean {
  return mode === 'repair' ? version === 'direct' || version === 'repaired' : version === mode
}
