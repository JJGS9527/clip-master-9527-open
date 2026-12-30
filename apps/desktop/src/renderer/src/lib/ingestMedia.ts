import type { Asset } from '@kb/project-schema'
import { queueImportedTranscripts } from './asrQueue'
import { completeAssets } from './completeAsset'
import { useEditor } from '../store'
import { historyGroup } from './history'
import { ensureProxiesFor } from './proxyQueue'
import { uiAction, uiFail, uiWarn } from './uiLog'

export function reportImport(errors: string[], imported: number, setStatus: (text: string) => void): void {
  if (!imported && errors.length) {
    setStatus(errors[0] ?? '导入失败')
    return
  }
  if (errors.length) {
    setStatus(`已导入 ${imported} 个素材，${errors.length} 个失败：${errors[0]}`)
  }
}

/** 导入目录时主进程给的分组：目录名 → 该目录下的素材路径（root = 目录的绝对路径，用来还原子文件夹） */
export type ImportGroup = { name: string; root?: string; paths: string[] }

/** 素材文件夹操作（store 里的同名动作）：导入时按来源目录建文件夹、归类 */
export type ImportFolderActions = {
  folders: Array<{ id: string; name: string; parentId?: string }>
  addAssetFolder: (name: string, parentId?: string | null) => string
  assignAssetsToFolder: (assetIds: string[], folderId: string | null) => void
  /** 有它就把子目录还原成子文件夹（没有就按老办法：一个目录一个文件夹，子目录摊平） */
  ensureAssetFolderPath?: (segments: string[], parentId?: string | null) => string | null
  /** 导入到哪个文件夹（素材页当前打开的那个）；不传 = 根目录 */
  targetFolderId?: string | null
}

/** 文件在所选目录里的子目录（不含文件名）：root = D:\素材\项目A，文件 D:\素材\项目A\镜头1\a.mp4 → ['镜头1'] */
function subDirsOf(root: string, file: string): string[] {
  const norm = (value: string): string => value.replace(/[\\/]+/g, '/').replace(/\/+$/, '')
  const base = norm(root)
  const full = norm(file)
  if (!full.toLowerCase().startsWith(`${base.toLowerCase()}/`)) return []
  const parts = full.slice(base.length + 1).split('/').filter(Boolean)
  return parts.slice(0, -1)
}

/**
 * 把素材按来源目录归到同名素材文件夹（建在 targetFolderId 下面），子目录还原成子文件夹。
 *
 * 这是「多文件夹素材 → 各自的时间线/轨道」这条链的起点：AI 的 `spread_folders_to_tracks` /
 * `run_folders_auto` 按顶层文件夹分组，子文件夹里的素材算进上层，所以还原子目录不影响这条链。
 *
 * 同一层的同名文件夹会被复用而不是新建一个 —— 分两次导入同一个目录不该出现两个同名文件夹。
 * 不属于任何目录组的单个文件放进 targetFolderId（不传就留在根目录）。
 */
function groupIntoFolders(
  assets: Asset[],
  groups: ImportGroup[],
  actions: ImportFolderActions
): Array<{ name: string; count: number }> {
  const byPath = new Map(assets.map((asset) => [asset.path, asset.id]))
  const target = actions.targetFolderId ?? null
  const done: Array<{ name: string; count: number }> = []
  const grouped = new Set<string>()
  for (const group of groups) {
    const ids = group.paths.map((path) => byPath.get(path)).filter((id): id is string => Boolean(id))
    if (!ids.length) continue
    const existing = actions.folders.find((folder) => (folder.parentId ?? null) === target && folder.name === group.name)
    const folderId = existing?.id ?? actions.addAssetFolder(group.name, target)
    // 按子目录分批放：同一个子目录的素材一次放进去
    const buckets = new Map<string, string[]>()
    for (const path of group.paths) {
      const id = byPath.get(path)
      if (!id) continue
      grouped.add(id)
      const dirs = group.root && actions.ensureAssetFolderPath ? subDirsOf(group.root, path) : []
      const key = dirs.join('/')
      const list = buckets.get(key) ?? []
      list.push(id)
      buckets.set(key, list)
    }
    for (const [key, list] of buckets) {
      const dest = key && actions.ensureAssetFolderPath ? actions.ensureAssetFolderPath(key.split('/'), folderId) ?? folderId : folderId
      actions.assignAssetsToFolder(list, dest)
    }
    done.push({ name: group.name, count: ids.length })
  }
  const loose = assets.filter((asset) => !grouped.has(asset.id)).map((asset) => asset.id)
  if (target && loose.length) actions.assignAssetsToFolder(loose, target)
  return done
}

/** Keep an import bound to the project, fps and optional destination it started
 * with. Tab switches alone are fine. An identically named reopened project is
 * still a different owner. Capture before the first IPC or file picker. */
export function captureImportTarget(timelineId?: string, trackId?: string, folderId?: string | null): () => boolean {
  const { projectEpoch, project } = useEditor.getState()
  const fps = project.fps
  const kind = trackId ? project.timelines.find(t => t.id === timelineId)?.tracks.find(t => t.id === trackId)?.kind : undefined
  return () => {
    const live = useEditor.getState()
    if (live.projectEpoch !== projectEpoch || live.project.fps !== fps) return false
    if (folderId && !live.project.folders?.some(f => f.id === folderId)) return false
    if (!timelineId) return true
    const timeline = live.project.timelines.find(t => t.id === timelineId)
    return !!timeline && (!trackId || (!!kind && timeline.tracks.some(t => t.id === trackId && t.kind === kind)))
  }
}

export async function ingestImported(
  raw: { assets: Asset[]; errors: string[]; groups?: ImportGroup[] },
  fps: number,
  addAssets: (assets: Asset[]) => void,
  setStatus: (text: string) => void,
  /**
   * 导入目录时传进来，用于把素材自动归到同名文件夹（以及放进当前打开的文件夹）。
   * 不传就保持原来的行为（只入库，不归类）。
   */
  folderActions?: ImportFolderActions,
  current = captureImportTarget()
): Promise<Asset[]> {
  if (!current()) return []
  // 导入是「素材有问题」类反馈的起点：主进程侧已记了每个文件的 ffprobe 结果，
  // 这里补上渲染进程视角的补全与入库结果，两边合起来才是完整链路。
  uiAction('import', '开始入库', {
    主进程返回素材数: raw.assets.length,
    主进程失败数: raw.errors.length,
    失败原因: raw.errors.slice(0, 5),
    目录组: raw.groups?.map((item) => `${item.name}(${item.paths.length})`),
    目标文件夹: folderActions?.targetFolderId ?? undefined,
    fps
  })
  const assets = await completeAssets(raw.assets, fps)
  if (!current()) return []
  let folded: Array<{ name: string; count: number }> = []
  // 入库 + 建文件夹 + 归类合成一步撤销：导入 3 个目录不该要按 7 次 Ctrl+Z 才撤干净
  historyGroup(`导入 ${assets.length} 个素材`, () => {
    if (assets.length) addAssets(assets)
    else if (raw.assets.length) {
      // 主进程给了素材但一个都没入库，属于不该发生的情况
      uiWarn('import', '主进程返回了素材但补全后一个都没入库', { 原始数: raw.assets.length })
    }
    // 归类要在 addAssets 之后：assignAssetsToFolder 改的是已经在库里的那批
    if (assets.length && folderActions && (raw.groups?.length || folderActions.targetFolderId)) {
      folded = groupIntoFolders(assets, raw.groups ?? [], folderActions)
      if (folded.length) uiAction('import', '已按来源目录归类', { 文件夹: folded.map((item) => `${item.name}(${item.count})`) })
    }
  })
  reportImport(raw.errors, assets.length, setStatus)
  if (folded.length && !raw.errors.length) {
    setStatus(
      `已导入 ${assets.length} 个素材，归到 ${folded.length} 个文件夹：${folded
        .map((item) => `${item.name}(${item.count})`)
        .join('、')}`
    )
  }
  uiAction('import', '入库完成', {
    入库数: assets.length,
    // 时长为 0 的素材在时间线上只有一帧，这里点名便于对照
    时长为0的素材: assets.filter((item) => item.durationSec <= 0.05).map((item) => item.name).slice(0, 8),
    分类: assets.reduce<Record<string, number>>((acc, item) => {
      acc[item.kind] = (acc[item.kind] ?? 0) + 1
      return acc
    }, {})
  })
  queueImportedTranscripts(assets)
  // 预览代理在后台补：不 await，用户导入完立刻就能拖片段。
  // 代理没就绪的素材照旧解原始文件，只是拖动会慢一些。
  void ensureProxiesFor(assets).catch((error: unknown) => {
    uiFail('proxy', '派发代理任务失败', error, { 素材数: assets.length })
  })
  return assets
}
