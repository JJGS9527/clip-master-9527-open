/**
 * 「保存为资产」的渲染侧入口。
 *
 * 主进程只负责复制（缓存那份不删，见 main/storage.ts 的 saveAsAsset）；
 * 复制完之后**引用要改到资产那份**，否则用户一清缓存，工程里的素材还是会失链 ——
 * 那就等于没保存。这里统一做「复制 + 把工程里指向旧路径的素材改过去」。
 */

import type { Asset } from '@kb/project-schema'
import type { GeneratedCategory, StoragePlace } from '../../../shared/storage'
import { useEditor } from '../store'
import { markHistory } from './history'
import { uiAction } from './uiLog'

/** 素材 → 该存进哪个资产分类。认不出来的（实拍素材）返回 null：它们本来就不在缓存里。 */
export function categoryForAsset(asset: Pick<Asset, 'kind' | 'synthesized' | 'path'>): GeneratedCategory | null {
  const path = asset.path.replace(/\//g, '\\')
  // 先按目录认：工程缓存里的分类文件夹名就是答案
  const folderHit = /\\缓存\\([^\\]+)\\/.exec(path)?.[1]
  const byFolder: Record<string, GeneratedCategory> = {
    AI图像: 'aiImage',
    图像编辑: 'imageEdit',
    AI音乐: 'aiMusic',
    AI音效: 'aiSfx',
    音效渲染: 'sfxRender',
    AI配音: 'aiVoice',
    音频处理: 'audioProcess',
    封面: 'cover',
    合成帧: 'compositeFrame',
    定格: 'freezeFrame',
    抠像: 'matting',
    分镜图: 'storyboard',
    学习复刻: 'learning'
  }
  if (folderHit && byFolder[folderHit]) return byFolder[folderHit]
  switch (asset.synthesized) {
    case 'music':
      return 'aiMusic'
    case 'tts':
      return 'aiVoice'
    case 'sfx':
      return 'aiSfx'
    case 'image':
      return 'aiImage'
    case 'video':
      return 'matting'
    default:
      return null
  }
}

/** 工程素材里 path === oldPath 的全部改成 newPath。内容是同一份文件的副本，代理照用。 */
export function relinkProjectPath(oldPath: string, newPath: string): number {
  if (!oldPath || !newPath || oldPath === newPath) return 0
  const editor = useEditor.getState()
  const hits = editor.project.assets.filter((asset) => asset.path === oldPath).length
  if (!hits) return 0
  markHistory('保存为资产')
  editor.setProject({
    ...editor.project,
    assets: editor.project.assets.map((asset) => (asset.path === oldPath ? { ...asset, path: newPath } : asset))
  })
  return hits
}

/**
 * 保存为资产：复制进资产目录，并把工程里的引用改过去。
 * 返回资产路径（已经是资产时原样返回、already=true）。
 */
export async function saveFileAsAsset(
  path: string,
  category: GeneratedCategory,
  name?: string
): Promise<{ ok: boolean; path: string; message: string; already?: boolean; relinked: number }> {
  uiAction('storage', '保存为资产', { path, category, name })
  const result = await window.desktop.storageSaveAsset({ path, category, name })
  const relinked = result.ok && result.path ? relinkProjectPath(path, result.path) : 0
  return { ...result, relinked }
}

/** 批量问一下这些路径在哪（资产 / 当前工程缓存 / 其它）。主进程不可用时一律当 other。 */
export async function classifyPaths(paths: string[]): Promise<Map<string, StoragePlace>> {
  const out = new Map<string, StoragePlace>()
  const unique = [...new Set(paths.filter(Boolean))]
  if (!unique.length) return out
  try {
    const places = await window.desktop.storageClassify(unique)
    unique.forEach((path, index) => out.set(path, places[index] ?? 'other'))
  } catch {
    unique.forEach((path) => out.set(path, 'other'))
  }
  return out
}
