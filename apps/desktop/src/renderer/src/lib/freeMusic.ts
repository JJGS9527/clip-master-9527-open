/**
 * 「无版权音乐」清单的渲染层缓存（主进程 freeMusic:list，见 main/freeMusic.ts）。
 *
 * 音效窗口的「无版权音乐」页、AI 配乐渠道（lib/musicChannel.ts）都从这里取。
 */
import { FREE_MUSIC_PREFIX, type FreeMusicFile, type FreeMusicListing } from '../../../shared/freeMusic'

let cached: FreeMusicListing | null = null
let inflight: Promise<FreeMusicListing> | null = null
const listeners = new Set<() => void>()

/** 读清单；force = 不用缓存重读（写了标签之后）。同一时间只发一个请求 */
export function loadFreeMusic(force = false): Promise<FreeMusicListing> {
  if (cached && !force) return Promise.resolve(cached)
  if (inflight) return inflight
  inflight = window.desktop
    .freeMusicList()
    .then((listing) => {
      cached = listing
      for (const listener of listeners) listener()
      return listing
    })
    .finally(() => {
      inflight = null
    })
  return inflight
}

/** 已读到的清单（还没读过是 null） */
export function freeMusicNow(): FreeMusicListing | null {
  return cached
}

/** 清单重读了就通知（返回取消订阅） */
export function onFreeMusicChange(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function stemOf(name: string): string {
  return name.replace(/\.[^.]+$/, '')
}

/** 列表里显示的名字：文件自带的名称标签，没有就用文件名 */
export function freeMusicName(file: FreeMusicFile): string {
  return file.title || stemOf(file.name)
}

/** `freemusic:<rel>` → 清单里的那首（要先 loadFreeMusic 读过；没有返回 null） */
export function freeMusicById(id: string): FreeMusicFile | null {
  if (!id.startsWith(FREE_MUSIC_PREFIX) || !cached) return null
  const rel = id.slice(FREE_MUSIC_PREFIX.length).replace(/\\/g, '/')
  return cached.files.find((item) => item.rel === rel) ?? cached.files.find((item) => item.rel.toLowerCase() === rel.toLowerCase()) ?? null
}

/** 秒 → 「2:14」 */
export function formatMusicDuration(sec: number | undefined): string {
  if (!sec || !Number.isFinite(sec)) return ''
  const s = Math.round(sec)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}
