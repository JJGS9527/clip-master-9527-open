import type { Asset } from '@kb/project-schema'
import { useEditor } from '../store'
import { captureImportTarget, ingestImported } from './ingestMedia'

/** Windows 路径比较用：分隔符统一、不分大小写 */
function pathKey(path: string): string {
  return path.replace(/\//g, '\\').toLowerCase()
}

/**
 * 外部资产文件 → 项目素材。文件原地引用、不复制（和「导入」一样）。
 *
 * 同一路径已经在素材库里的直接复用：同一段素材拖两次，素材库里不会冒出两份。
 * 返回顺序和传进来的一致；导入失败的跳过（原因 ingestImported 已经写到状态栏）。
 */
export async function ensureExternalAssets(paths: string[], current = captureImportTarget()): Promise<Asset[]> {
  if (!current()) return []
  const state = useEditor.getState()
  const known = new Map<string, Asset>()
  for (const asset of state.project.assets) if (asset.path) known.set(pathKey(asset.path), asset)
  const missing = [...new Set(paths.filter((path) => !known.has(pathKey(path))))]
  if (missing.length) {
    const fps = state.project.fps
    const imported = await ingestImported(await window.desktop.importMediaPaths(missing, fps), fps, state.addAssets, state.setStatus, undefined, current)
    if (!current()) return []
    for (const asset of imported) known.set(pathKey(asset.path), asset)
  }
  return paths.map((path) => known.get(pathKey(path))).filter((asset): asset is Asset => Boolean(asset))
}
