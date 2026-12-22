/**
 * 素材文件夹（素材页的虚拟文件夹，和磁盘目录无关）：树形结构的纯函数工具。
 *
 * 数据只有两处：`Project.folders`（每个文件夹 { id, name, parentId? }，parentId 为空 = 在素材库根目录）
 * 和 `Asset.folderId`（素材直接所在的文件夹，空 = 在根目录）。移动文件夹只改 parentId，
 * 移动素材只改 folderId —— 素材 id 永远不变，时间线上的片段不受影响。
 *
 * 老工程的文件夹都没有 parentId，原样就是一层文件夹，不需要迁移。
 * AI 的「一个文件夹 = 一条时间线」按顶层文件夹算，子文件夹里的素材算进上层（assetIdsInFolder 的 recursive）。
 */
import type { Asset, AssetFolder } from './schema'

/** 文件夹路径的分隔符（显示「A/B」、AI 工具按路径找文件夹） */
export const FOLDER_PATH_SEP = '/'

const CN_DIGIT: Record<string, number> = { 零: 0, 〇: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 }
const CN_UNIT: Record<string, number> = { 十: 10, 百: 100, 千: 1000 }

/** 一段中文数字 → 数：「十二」= 12、「一百零五」= 105、没有十百千的按位读（「二〇二六」= 2026） */
function parseChineseNumber(text: string): number {
  if (![...text].some((ch) => ch in CN_UNIT)) return Number([...text].map((ch) => CN_DIGIT[ch] ?? 0).join(''))
  let total = 0
  let digit = 0
  for (const ch of text) {
    if (ch in CN_UNIT) {
      total += (digit || 1) * (CN_UNIT[ch] as number)
      digit = 0
    } else digit = CN_DIGIT[ch] ?? 0
  }
  return total + digit
}

/**
 * 排序用的名字：中文数字换成阿拉伯数字。
 * 拼音排序会把「第二天」排在「第一天」前面（er < yi）、「第十天」排在「第三天」前面，按名字排就全乱了。
 */
function sortKey(name: string): string {
  return name.replace(/[零〇一二两三四五六七八九十百千]+/g, (run) => String(parseChineseNumber(run)))
}

const byName = (a: AssetFolder, b: AssetFolder): number =>
  sortKey(a.name).localeCompare(sortKey(b.name), 'zh-Hans-CN', { numeric: true }) || a.name.localeCompare(b.name, 'zh-Hans-CN')

/** 某个文件夹的直接子文件夹，按名字排序。parentId = null 表示根目录 */
export function childFolders(folders: AssetFolder[] | undefined, parentId: string | null): AssetFolder[] {
  return (folders ?? []).filter((folder) => (folder.parentId ?? null) === parentId).sort(byName)
}

/** 从根到这个文件夹的链（含自己）。断链 / 成环时截断，不会死循环 */
export function folderChain(folders: AssetFolder[] | undefined, id: string | null | undefined): AssetFolder[] {
  if (!id) return []
  const map = new Map((folders ?? []).map((folder) => [folder.id, folder]))
  const chain: AssetFolder[] = []
  const seen = new Set<string>()
  let cursor = map.get(id)
  while (cursor && !seen.has(cursor.id)) {
    seen.add(cursor.id)
    chain.unshift(cursor)
    cursor = cursor.parentId ? map.get(cursor.parentId) : undefined
  }
  return chain
}

/** 显示用路径「A/B/C」；文件夹不存在返回 '' */
export function folderPathLabel(folders: AssetFolder[] | undefined, id: string | null | undefined): string {
  return folderChain(folders, id)
    .map((folder) => folder.name)
    .join(FOLDER_PATH_SEP)
}

/** 这个文件夹和它下面所有层级子文件夹的 id */
export function folderSubtreeIds(folders: AssetFolder[] | undefined, id: string): Set<string> {
  const out = new Set<string>([id])
  const list = folders ?? []
  // 逐层往下扩，直到不再新增（成环的脏数据也只会扩到环上的节点为止）
  for (let grew = true; grew;) {
    grew = false
    for (const folder of list) {
      if (folder.parentId && out.has(folder.parentId) && !out.has(folder.id)) {
        out.add(folder.id)
        grew = true
      }
    }
  }
  return out
}

/** folderId 是不是 ancestorId 自己或它下面的文件夹（把文件夹移进自己的子文件夹会成环，移动前要查） */
export function isFolderInside(folders: AssetFolder[] | undefined, folderId: string, ancestorId: string): boolean {
  return folderChain(folders, folderId).some((folder) => folder.id === ancestorId)
}

/** 同一层里不重名：重名就加「 (2)」「 (3)」…；exceptId = 改名时排除自己 */
export function uniqueFolderName(
  folders: AssetFolder[] | undefined,
  parentId: string | null,
  name: string,
  exceptId?: string
): string {
  const base = name.trim().replace(/[\\/]+/g, '-') || '新建文件夹'
  const taken = new Set(
    childFolders(folders, parentId)
      .filter((folder) => folder.id !== exceptId)
      .map((folder) => folder.name)
  )
  if (!taken.has(base)) return base
  for (let n = 2; ; n += 1) {
    const next = `${base} (${n})`
    if (!taken.has(next)) return next
  }
}

/**
 * 按名字或「A/B」路径找文件夹（AI 工具、导入用）：
 * 先按完整路径精确匹配，再按最后一级的名字匹配（同名时取顶层的、再取先建的）。
 */
export function findAssetFolder(folders: AssetFolder[] | undefined, ref: string | null | undefined): AssetFolder | undefined {
  const want = String(ref ?? '').trim()
  if (!want) return undefined
  const list = folders ?? []
  const byId = list.find((folder) => folder.id === want)
  if (byId) return byId
  const normalized = want.split(/[\\/]+/).filter(Boolean).join(FOLDER_PATH_SEP)
  const byPath = list.find((folder) => folderPathLabel(list, folder.id) === normalized)
  if (byPath) return byPath
  const leaf = normalized.split(FOLDER_PATH_SEP).pop() ?? normalized
  const named = list.filter((folder) => folder.name === leaf)
  return named.find((folder) => !folder.parentId) ?? named[0]
}

/** 文件夹里的素材 id。recursive = 连子文件夹里的一起算（AI「一个文件夹一条时间线」用这个） */
export function assetIdsInFolder(
  assets: Asset[],
  folders: AssetFolder[] | undefined,
  folderId: string,
  recursive = true
): string[] {
  const ids = recursive ? folderSubtreeIds(folders, folderId) : new Set([folderId])
  return assets.filter((asset) => asset.folderId && ids.has(asset.folderId)).map((asset) => asset.id)
}

/** 顶层文件夹（parentId 为空），按建立顺序 */
export function rootFolders(folders: AssetFolder[] | undefined): AssetFolder[] {
  return (folders ?? []).filter((folder) => !folder.parentId)
}

/**
 * 加载时规范化：去掉重复 id；parentId 指向不存在的文件夹 / 指向自己 / 成环的改回根目录；
 * 素材的 folderId 指向不存在的文件夹的，放回根目录。返回修了什么（给日志用）。
 */
export function normalizeFolders(
  folders: AssetFolder[] | undefined,
  assets: Asset[]
): { folders: AssetFolder[] | undefined; assets: Asset[]; fixes: string[] } {
  if (!folders?.length) {
    const stray = assets.filter((asset) => asset.folderId)
    if (!stray.length) return { folders, assets, fixes: [] }
    return {
      folders,
      assets: assets.map((asset) => (asset.folderId ? { ...asset, folderId: undefined } : asset)),
      fixes: [`${stray.length} 个素材指向的文件夹不存在，放回根目录`]
    }
  }
  const fixes: string[] = []
  const seen = new Set<string>()
  const unique = folders.filter((folder) => {
    if (seen.has(folder.id)) {
      fixes.push(`重复的文件夹 id ${folder.id}（${folder.name}）`)
      return false
    }
    seen.add(folder.id)
    return true
  })
  const ids = new Set(unique.map((folder) => folder.id))
  let next = unique.map((folder) => {
    if (!folder.parentId) return folder
    if (folder.parentId === folder.id || !ids.has(folder.parentId)) {
      fixes.push(`文件夹「${folder.name}」的上级不存在，放回根目录`)
      return { ...folder, parentId: undefined }
    }
    return folder
  })
  // 成环：顺着 parentId 走，走回自己就把这一个断开（环上的每个都会断开；挂在环下面的不算成环，原样保留）
  const map = new Map(next.map((item) => [item.id, item]))
  next = next.map((folder) => {
    if (!folder.parentId) return folder
    const visited = new Set<string>([folder.id])
    let cursor = map.get(folder.parentId)
    while (cursor) {
      if (cursor.id === folder.id) {
        fixes.push(`文件夹「${folder.name}」的上级成环，放回根目录`)
        return { ...folder, parentId: undefined }
      }
      if (visited.has(cursor.id)) break
      visited.add(cursor.id)
      cursor = cursor.parentId ? map.get(cursor.parentId) : undefined
    }
    return folder
  })
  let strays = 0
  const nextAssets = assets.map((asset) => {
    if (!asset.folderId || ids.has(asset.folderId)) return asset
    strays += 1
    return { ...asset, folderId: undefined }
  })
  if (strays) fixes.push(`${strays} 个素材指向的文件夹不存在，放回根目录`)
  return { folders: next, assets: strays ? nextAssets : assets, fixes }
}
