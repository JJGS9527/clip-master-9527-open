import { existsSync } from 'node:fs'
import { mainCount, mainLog } from './fileLog'
import { adoptIntoCache, dropCacheFile, isAssetPath, isProjectCachePath } from './storage'

/**
 * 故事板分镜图的存放：**当前工程缓存 `缓存\分镜图`**（见 `main/storage.ts`）。
 *
 * 出图时 `canvas:generate` 已经按 `storageCategory: 'storyboard'` 把产物搬进了这个目录，
 * 所以这里的 keep 多数时候是幂等的空操作；只有从别处来的图（导入的参考图、旧版本的临时路径）
 * 才会真的复制一份进来。
 *
 * 以前是 `userData\kb-storyboard`：不属于任何工程，还会被容量上限悄悄淘汰。
 */
export async function keepStoryboardImage(sourcePath: string): Promise<{ ok: boolean; path: string; message: string }> {
  const source = (sourcePath ?? '').trim()
  if (!source || !existsSync(source)) {
    mainLog('storyboard', 'warn', '要另存的分镜图不存在', { source: source || '(空)' })
    return { ok: false, path: '', message: '分镜图文件不存在' }
  }
  if (isProjectCachePath(source) || isAssetPath(source)) {
    return { ok: true, path: source, message: '已在工程缓存 / 资产目录' }
  }
  const target = await adoptIntoCache(source, 'storyboard', { copy: true })
  if (target === source) {
    mainCount('storyboard.imageKeepFailed')
    return { ok: false, path: source, message: '存进工程缓存失败，图仍可用但可能被临时目录清理' }
  }
  mainCount('storyboard.imageKept')
  return { ok: true, path: target, message: '已保存' }
}

/**
 * 删掉一张分镜图（用户删除分镜时调）。
 *
 * **只删缓存目录里的文件**，资产一律拒绝（资产只能手动删）。渲染层传来的路径不可信 ——
 * 不做这个校验，一个拼错的路径就能让它去删工程素材甚至系统文件。
 */
export async function dropStoryboardImage(targetPath: string): Promise<{ ok: boolean; message: string }> {
  const result = await dropCacheFile(targetPath)
  if (!result.ok) mainCount('storyboard.dropRejected')
  return result
}
