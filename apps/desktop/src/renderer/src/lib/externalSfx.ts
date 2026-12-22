/**
 * 外部资产「音效」文件夹 ↔ AI 的 list_sfx / add_sfx。
 *
 * 外部资产里的音效是现成的音频文件，落轨走和文件型音效（AI 生成 / SoundFont）同一条路（placeSfx 的 file 分支：
 * 导入 → 补时长 → 标成音效 → 落音效轨），所以这里只负责：列出来、把 `ext:<rel>` 这种 id 还原成一条 SfxEntry。
 *
 * id 用相对路径（「音效/转场/嗖.wav」）而不是绝对路径：和外部资产窗口、收藏用的是同一个 key，换安装目录也不变。
 */
import { migrateExternalRel, type ExternalAssetFile, type ExternalAssetListing } from '../../../shared/externalAssets'
import type { SfxEntry } from './sfxCatalog'

export const EXTERNAL_SFX_PREFIX = 'ext:'

export function isExternalSfxId(id: string): boolean {
  return id.startsWith(EXTERNAL_SFX_PREFIX)
}

function listingFiles(listing: ExternalAssetListing): ExternalAssetFile[] {
  return [...listing.loose, ...listing.groups.flatMap((group) => [...group.files, ...group.subs.flatMap((sub) => sub.files)])]
}

/** 去掉扩展名的文件名（列表里给模型看的名字） */
function stemOf(name: string): string {
  return name.replace(/\.[^.]+$/, '')
}

export type ExternalSfxListing = {
  dir: string
  total: number
  files: Array<{ id: string; name: string; 描述?: string; 分类: string }>
  error?: string
}

/**
 * 列外部资产音效，query 按相对路径（文件夹名也算）和文件自带的名称 / 描述标签匹配，空格隔开的词都要出现。
 * 读不了文件夹不抛：把原因放进 error，list_sfx 照样返回内置音效。
 */
export async function listExternalSfx(query: string): Promise<ExternalSfxListing> {
  let listing: ExternalAssetListing
  try {
    listing = await window.desktop.externalAssetsList('音效')
  } catch (error) {
    return { dir: '', total: 0, files: [], error: error instanceof Error ? error.message : String(error) }
  }
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean)
  const all = listingFiles(listing)
  const hit = terms.length
    ? all.filter((file) => {
      const hay = `${file.rel} ${file.title ?? ''} ${file.description ?? ''}`.toLowerCase()
      return terms.every((term) => hay.includes(term))
    })
    : all
  return {
    dir: listing.dir,
    total: hit.length,
    files: hit.map((file) => ({
      id: `${EXTERNAL_SFX_PREFIX}${file.rel}`,
      // 先用文件自带的名称 / 描述标签，没有时退回文件名
      name: file.title || stemOf(file.name),
      ...(file.description ? { 描述: file.description } : {}),
      // 「音效/转场/嗖.wav」→「转场」；直接放在根目录的算「未分类」
      分类: file.rel.split('/').slice(1, -1).join(' › ') || '未分类'
    })),
    ...(listing.error ? { error: listing.error } : {})
  }
}

/** `ext:音效/转场/嗖.wav` → 一条文件型 SfxEntry；找不到返回 null */
export async function findExternalSfx(id: string): Promise<SfxEntry | null> {
  if (!isExternalSfxId(id)) return null
  const rel = migrateExternalRel(id.slice(EXTERNAL_SFX_PREFIX.length).trim().replace(/\\/g, '/'))
  const listing = await window.desktop.externalAssetsList('音效')
  const file = listingFiles(listing).find((item) => item.rel === rel || item.rel.toLowerCase() === rel.toLowerCase())
  if (!file) return null
  return {
    kind: 'file',
    id: `${EXTERNAL_SFX_PREFIX}${file.rel}`,
    name: file.title || stemOf(file.name),
    item: {
      id: `${EXTERNAL_SFX_PREFIX}${file.rel}`,
      name: file.title || stemOf(file.name),
      path: file.path,
      // 外部文件的时长要导入后才知道（placeSfx 走 completeAssets 补齐）；下面几项是生成参数，外部文件没有
      durationSec: 0,
      prompt: file.description ?? '',
      negativePrompt: '',
      modelId: '',
      family: 'external',
      seed: 0,
      steps: 0,
      guidance: 0,
      createdAt: new Date(file.mtimeMs || Date.now()).toISOString()
    }
  }
}
