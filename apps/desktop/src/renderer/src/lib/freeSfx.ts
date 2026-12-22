/**
 * 「无版权音效」清单的渲染层缓存（主进程 freeSfx:list，见 main/freeSfx.ts）。
 *
 * 音效窗口的「无版权音效」页、时间线拖放（sfxPlace.ts 的 findSfxEntry 认 `free:` id）都从这里取：
 * findSfxEntry 是同步的，所以要先 loadFreeSfx 读过一次（页面打开时就会读）。
 */
import { FREE_SFX_PREFIX, type FreeSfxFile, type FreeSfxListing } from '../../../shared/freeSfx'
import type { SfxEntry } from './sfxCatalog'

let cached: FreeSfxListing | null = null
let inflight: Promise<FreeSfxListing> | null = null
const listeners = new Set<() => void>()

/** 读清单；force = 不用缓存重读（写了标签之后）。同一时间只发一个请求 */
export function loadFreeSfx(force = false): Promise<FreeSfxListing> {
  if (cached && !force) return Promise.resolve(cached)
  if (inflight) return inflight
  inflight = window.desktop
    .freeSfxList()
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
export function freeSfxNow(): FreeSfxListing | null {
  return cached
}

/** 清单重读了就通知（返回取消订阅） */
export function onFreeSfxChange(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function stemOf(name: string): string {
  return name.replace(/\.[^.]+$/, '')
}

/** 卡片 / 列表里显示的名字：文件自带的名称标签，没有就用文件名 */
export function freeSfxName(file: FreeSfxFile): string {
  return file.title || stemOf(file.name)
}

/** 一个无版权音效文件 → 文件型 SfxEntry（落轨走 placeSfx 的 file 分支） */
export function freeFileEntry(file: FreeSfxFile): SfxEntry {
  const name = freeSfxName(file)
  return {
    kind: 'file',
    id: file.id,
    name,
    item: {
      id: file.id,
      name,
      path: file.path,
      durationSec: file.durationSec ?? 0,
      prompt: file.description ?? '',
      negativePrompt: '',
      modelId: '',
      family: 'free',
      seed: 0,
      steps: 0,
      guidance: 0,
      createdAt: new Date(file.mtimeMs || Date.now()).toISOString()
    }
  }
}

/** `free:<rel>` → SfxEntry（从缓存同步取；清单还没读过或没有这个文件返回 null） */
export function freeSfxEntry(id: string): SfxEntry | null {
  if (!id.startsWith(FREE_SFX_PREFIX) || !cached) return null
  const rel = id.slice(FREE_SFX_PREFIX.length).replace(/\\/g, '/')
  const file = cached.files.find((item) => item.rel === rel) ?? cached.files.find((item) => item.rel.toLowerCase() === rel.toLowerCase())
  return file ? freeFileEntry(file) : null
}
