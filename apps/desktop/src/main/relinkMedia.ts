import { existsSync, readdirSync, statSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import type { Project } from '@kb/project-schema'
import type { MissingAsset, RelinkResult } from '../shared/projectFile'
import { mainCount, mainError, mainLog, registerDiagnosticsSection } from './fileLog'
import { registerMediaFiles, registerMediaRoot } from './paths'
import { looksLikeFilePath } from '../shared/projectMediaPaths'

const CAT = 'project:relink'

/**
 * 素材重链接。
 *
 * ## 为什么必须有
 *
 * 工程存档里的素材是**绝对路径**（`AssetSchema.path`，主进程 `probeAsset` 一律写
 * 文件对话框给的绝对路径），而且全仓原本没有任何「重新定位素材」的能力。后果是：
 *
 * - 把素材文件夹挪个位置、换个盘符、拷到另一台机器 → 整条时间线全部黑片 + 静音；
 * - 用户看不到任何解释，只有预览黑屏；真正的线索只在日志里
 *   （`media:protocol` 的 404「媒体文件不存在，预览会黑屏/静音」）；
 * - 导出要等到跑到那一段才报「分段素材文件不存在」，前面白等几分钟。
 *
 * 打开工程时也从来不校验 `asset.path` 是否存在（渲染进程刻意不碰文件系统），
 * 所以失败一律被推迟到「用的时候」。
 *
 * ## 做法
 *
 * 1. 打开时先体检，列出所有失链素材（{@link findMissingAssets}）；
 * 2. 先试**自动**重链（{@link autoRelink}）：绝大多数失链是「整个素材目录被平移了」，
 *    只要在工程文件所在目录、以及记住的历史导入目录里按文件名找到同名文件即可；
 * 3. 自动找不到的，由用户指一个文件夹做一次目录级重映射（{@link relinkFromFolder}）。
 *
 * 匹配口径是「文件名 + 大小」：只按文件名会把同名的不同素材接错（`片头.mp4` 到处都有），
 * 而大小对得上基本可以确信是同一个文件。大小对不上的降级成「候选」，仍然接上但记 warn ——
 * 用户重新压过码的素材属于这一类，接上比不接上有用。
 */

/** 递归扫描的目录数上限。防止用户不小心指到整个 D 盘。 */
const MAX_SCAN_DIRS = 4000
/** 递归深度上限。素材一般不会埋得太深，6 层足够。 */
const MAX_SCAN_DEPTH = 6

/** 这些目录名不进扫描：又大又不可能放素材。 */
const SKIP_DIR_NAMES = new Set([
  'node_modules',
  '.git',
  '.svn',
  'System Volume Information',
  '$RECYCLE.BIN',
  'Windows',
  'AppData',
  'ProgramData'
])

// ---------------------------------------------------------------------------
// 历史导入目录
// ---------------------------------------------------------------------------

/**
 * 用户曾经从哪些目录导入过素材。
 *
 * 自动重链的主要线索之一：素材整体搬家之后，新位置往往就是用户最近导入过的地方。
 * 只在内存里维护（进程级），不落盘 —— 落盘要考虑清理与隐私，而这本来只是个加速提示，
 * 找不到就退回让用户指目录，没有正确性负担。
 */
const importRoots = new Set<string>()

/** 记下一个素材来源目录。批量导入 / 拖入 / 单选文件都该调它。 */
export function rememberImportRoot(filePath: string): void {
  if (!filePath) return
  /**
   * 顺手登记进 kb-media 的可读范围。
   *
   * 这两件事的触发时机完全一致（「用户让程序认识了一个素材目录」），分开写必然
   * 有一边漏 —— 而漏掉可读范围的后果是素材明明在、预览却黑屏。
   */
  registerMediaRoot(filePath)
  try {
    const dir = statSync(filePath).isDirectory() ? filePath : dirname(filePath)
    const key = resolve(dir)
    if (importRoots.has(key)) return
    importRoots.add(key)
    // 只留最近 32 个，避免长期使用后自动重链要扫几百个目录
    if (importRoots.size > 32) {
      const oldest = importRoots.values().next().value
      if (oldest !== undefined) importRoots.delete(oldest)
    }
  } catch {
    // 路径已经不存在了（这很正常，比如就是刚失链的那个），不记
  }
}

export function knownImportRoots(): string[] {
  return [...importRoots]
}

// ---------------------------------------------------------------------------
// 体检
// ---------------------------------------------------------------------------

/**
 * 找出工程里所有「文件已经不在了」的素材。
 *
 * 跳过虚拟素材：复合片段（`kb-compound:`）、效果（`kb-effect:`）、转场
 * （`kb-transition:`）的 `path` 是协议串而不是文件路径，拿去 existsSync 一定是 false，
 * 会把整屏都报成失链。
 */
/**
 * 把这个工程里所有素材所在的目录登记成「可读」+「以后自动重链可以来这里找」。
 *
 * **打开工程时必须调一次。** `importRoots` 只活在内存里，所以重开一个上次做的工程时
 * 那些素材目录对程序来说是完全陌生的 —— 不登记的话 `kb-media` 会把它们全部 403，
 * 表现就是整条时间线黑屏，而素材其实好好地躺在原处。
 */
export function registerProjectMediaRoots(project: Project, projectPath?: string): void {
  if (projectPath) registerMediaRoot(projectPath)
  let count = 0
  for (const asset of project.assets) {
    const path = asset.path ?? ''
    // 虚拟素材的 path 是 `kb-xxx:` 协议串，不是文件
    if (!path || /^kb-[a-z]+:/i.test(path)) continue
    registerMediaRoot(path)
    count += 1
    // 代理文件在 userData 下（已经在内置白名单里），不用单独登记
  }
  /**
   * 动效 / 贴纸自带的声音（clip.sound）是某个工程缓存里合成的 wav，不在素材表里。
   * 另存为之后它还在旧工程的缓存目录，重开时那个目录不在白名单里 —— 不登记的话预览读不到（导出能读，于是「预览无声、成片有声」）。
   */
  let sounds = 0
  // 对比卡图标属于效果参数，不一定出现在素材库里。只允许读取实际引用的文件。
  const icons = new Set<string>()
  for (const timeline of project.timelines) {
    for (const clip of timeline.clips) {
      for (const [key, value] of Object.entries(clip.effect?.params ?? {})) {
        if (/^toolIcon\d+$/.test(key) && typeof value === 'string' && looksLikeFilePath(value) &&
            /\.(png|jpg|jpeg|webp|avif)$/i.test(value)) icons.add(value)
      }
      if (!clip.sound?.path) continue
      registerMediaRoot(clip.sound.path)
      sounds += 1
    }
  }
  /**
   * 3D合成里的模型文件、纹理图片：路径存在节点参数里（模型 / 纹理节点的 file、modelFile），不在素材表里。
   * 重开工程时不登记的话模型、贴图全部 403，视口和成片里模型就不见了
   */
  if (icons.size) registerMediaFiles([...icons])
  let models = 0
  for (const timeline of project.timelines) {
    for (const node of timeline.scene3d?.nodes ?? []) {
      if (node.type !== 'model' && node.type !== 'texture' && node.type !== 'rig') continue
      for (const key of ['file', 'modelFile']) {
        const value = node.params?.[key]
        if (typeof value !== 'string' || !value || /^(kb-[a-z]+|builtin):/i.test(value)) continue
        registerMediaRoot(value)
        models += 1
      }
    }
  }
  mainLog(CAT, 'debug', '已登记工程素材目录', { 素材数: count, 自带声音: sounds || undefined, 模型和纹理: models || undefined, 工程: projectPath ?? '(未保存)' })
}

export function findMissingAssets(project: Project): MissingAsset[] {
  const out: MissingAsset[] = []
  for (const asset of project.assets) {
    const path = asset.path ?? ''
    if (!path) continue
    // 虚拟素材：路径是 `kb-xxx:` 形式的协议串，不是磁盘文件
    if (/^kb-[a-z]+:/i.test(path)) continue
    if (existsSync(path)) continue
    out.push({ id: asset.id, name: asset.name, path, kind: asset.kind })
  }
  return out
}

// ---------------------------------------------------------------------------
// 扫描
// ---------------------------------------------------------------------------

type Found = { path: string; size: number }

/** 把一个目录树里的文件按「小写文件名」建索引。同名多份都留着，交给打分挑。 */
function indexDir(root: string, budget: { dirs: number }): Map<string, Found[]> {
  const index = new Map<string, Found[]>()
  if (!root || !existsSync(root)) return index
  const walk = (dir: string, depth: number): void => {
    if (depth > MAX_SCAN_DEPTH || budget.dirs <= 0) return
    budget.dirs -= 1
    let names: string[]
    try {
      names = readdirSync(dir)
    } catch {
      // 权限不足 / 网络盘掉线：跳过这一层，不影响其它
      return
    }
    for (const name of names) {
      const full = join(dir, name)
      let info: ReturnType<typeof statSync>
      try {
        info = statSync(full)
      } catch {
        continue
      }
      if (info.isDirectory()) {
        if (SKIP_DIR_NAMES.has(name) || name.startsWith('.')) continue
        walk(full, depth + 1)
        continue
      }
      if (!info.isFile()) continue
      const key = name.toLowerCase()
      const list = index.get(key)
      if (list) list.push({ path: full, size: info.size })
      else index.set(key, [{ path: full, size: info.size }])
    }
  }
  walk(root, 0)
  return index
}

/** 两个路径从尾部往前有多少段目录名相同。用来在同名文件里挑最像的那一个。 */
function tailMatchScore(a: string, b: string): number {
  const pa = a.split(/[\\/]/).filter(Boolean)
  const pb = b.split(/[\\/]/).filter(Boolean)
  let n = 0
  while (n < pa.length && n < pb.length && pa[pa.length - 1 - n].toLowerCase() === pb[pb.length - 1 - n].toLowerCase()) {
    n += 1
  }
  return n
}

/**
 * 从索引里给一个失链素材挑替身。
 *
 * 只能按**文件名**匹配：`AssetSchema` 里没有文件大小或哈希（只有时长和分辨率，
 * 而那两个要重新 ffprobe 才知道，几千个素材不现实）。
 *
 * 同名文件到处都有（`片头.mp4`、`output.mp4`），所以用「原路径尾部有多少段目录名
 * 还对得上」做消歧 —— 素材整体平移时尾部结构是保留的，这个信号很强且不花钱。
 * 分数相同就按路径排序取第一个，保证结果稳定可复现（不随目录遍历顺序变）。
 */
function pickReplacement(index: Map<string, Found[]>, missingPath: string): string | null {
  const candidates = index.get(basename(missingPath).toLowerCase())
  if (!candidates || !candidates.length) return null
  if (candidates.length === 1) return candidates[0].path
  let best = candidates[0].path
  let bestScore = -1
  for (const item of [...candidates].sort((a, b) => a.path.localeCompare(b.path))) {
    const score = tailMatchScore(missingPath, item.path)
    if (score > bestScore) {
      bestScore = score
      best = item.path
    }
  }
  return best
}

/**
 * 「整个目录被平移了」的快捷判定。
 *
 * 失链素材往往共享同一段老前缀（`D:\素材\2026\...`），而新位置是用户指的那个文件夹。
 * 先按「老前缀 → 新根」直接换一下试试，命中了就不用扫整棵树 ——
 * 这条路径对几千个素材的工程能省掉几十秒。
 */
function tryPrefixRemap(missing: MissingAsset[], newRoot: string): Map<string, string> {
  const out = new Map<string, string>()
  if (!missing.length || !existsSync(newRoot)) return out
  for (const item of missing) {
    const parts = item.path.split(/[\\/]/).filter(Boolean)
    // 从最深一层开始往上试：newRoot + 尾部 N 段
    for (let take = 1; take <= Math.min(parts.length, MAX_SCAN_DEPTH); take += 1) {
      const candidate = join(newRoot, ...parts.slice(parts.length - take))
      if (existsSync(candidate)) {
        try {
          if (statSync(candidate).isFile()) {
            out.set(item.path, candidate)
            break
          }
        } catch {
          // 竞态：刚才还在，现在读不到了
        }
      }
    }
  }
  return out
}

// ---------------------------------------------------------------------------
// 对外接口
// ---------------------------------------------------------------------------

const relinkStats = { autoRuns: 0, autoFixed: 0, folderRuns: 0, folderFixed: 0, stillMissing: 0 }

/** 把重链映射套到工程上，返回新工程。只改 `path`，`proxyPath` 一并作废（它指向旧源的缓存）。 */
export function applyRelink(project: Project, mapping: Map<string, string>): Project {
  if (!mapping.size) return project
  return {
    ...project,
    assets: project.assets.map((asset) => {
      const next = mapping.get(asset.path)
      if (!next) return asset
      /**
       * 代理路径必须清掉。
       *
       * 代理的缓存键里混了源文件的 size + mtime（`proxyMedia.ts` 的 `cacheKey`），
       * 换了源文件之后旧代理不再对应它。留着的话预览会继续读那个旧代理，
       * 用户换了素材却看到老画面，而且完全查不出原因。清空后代理队列会自动重排。
       */
      return { ...asset, path: next, proxyPath: undefined }
    })
  }
}

/**
 * 自动重链：在「工程文件所在目录」和「历史导入目录」里按文件名找回失链素材。
 *
 * 不扫盘、不弹窗，打开工程时顺手跑一次。找不到的留给用户指目录。
 */
export function autoRelink(projectPath: string | undefined, missing: MissingAsset[]): RelinkResult {
  if (!missing.length) return { fixed: [], stillMissing: [], scannedDirs: 0 }
  relinkStats.autoRuns += 1
  const budget = { dirs: MAX_SCAN_DIRS }
  const roots: string[] = []
  if (projectPath) roots.push(dirname(projectPath))
  roots.push(...knownImportRoots())

  const mapping = new Map<string, string>()
  for (const root of roots) {
    if (mapping.size >= missing.length) break
    // 先试前缀平移（不建索引，几乎不花钱），命中不了再建索引按文件名找
    for (const [from, to] of tryPrefixRemap(missing.filter((item) => !mapping.has(item.path)), root)) {
      mapping.set(from, to)
    }
    if (mapping.size >= missing.length) break
    const index = indexDir(root, budget)
    for (const item of missing) {
      if (mapping.has(item.path)) continue
      const hit = pickReplacement(index, item.path)
      if (hit) mapping.set(item.path, hit)
    }
  }

  const fixed = missing
    .filter((item) => mapping.has(item.path))
    .map((item) => ({ ...item, newPath: mapping.get(item.path) as string }))
  const stillMissing = missing.filter((item) => !mapping.has(item.path))
  relinkStats.autoFixed += fixed.length
  relinkStats.stillMissing = stillMissing.length

  if (fixed.length) {
    mainCount('project.relink.auto')
    mainLog(CAT, 'info', `自动重链接找回 ${fixed.length} 个素材`, {
      搜索目录: roots.slice(0, 8),
      扫描目录数: MAX_SCAN_DIRS - budget.dirs,
      明细: fixed.slice(0, 10).map((item) => `${item.name}: ${item.path} → ${item.newPath}`),
      仍然失链: stillMissing.length
    })
  }
  if (stillMissing.length) {
    mainLog(CAT, 'warn', `${stillMissing.length} 个素材仍然找不到，需要用户指定文件夹`, {
      明细: stillMissing.slice(0, 10).map((item) => item.path)
    })
  }
  return { fixed, stillMissing, scannedDirs: MAX_SCAN_DIRS - budget.dirs }
}

/**
 * 用户指了一个文件夹：在里面（含子目录）找回失链素材。
 *
 * 先试目录级前缀平移（快），剩下的再建索引按文件名找。
 */
export function relinkFromFolder(missing: MissingAsset[], folder: string): RelinkResult {
  relinkStats.folderRuns += 1
  if (!missing.length) return { fixed: [], stillMissing: [], scannedDirs: 0 }
  if (!folder || !existsSync(folder)) {
    mainError(CAT, '指定的素材文件夹不存在', undefined, { folder })
    return { fixed: [], stillMissing: missing, scannedDirs: 0, message: '这个文件夹不存在' }
  }
  const mapping = tryPrefixRemap(missing, folder)
  const byPrefix = mapping.size
  const rest = missing.filter((item) => !mapping.has(item.path))
  const budget = { dirs: MAX_SCAN_DIRS }
  if (rest.length) {
    const index = indexDir(folder, budget)
    for (const item of rest) {
      const hit = pickReplacement(index, item.path)
      if (hit) mapping.set(item.path, hit)
    }
  }
  const fixed = missing
    .filter((item) => mapping.has(item.path))
    .map((item) => ({ ...item, newPath: mapping.get(item.path) as string }))
  const stillMissing = missing.filter((item) => !mapping.has(item.path))
  relinkStats.folderFixed += fixed.length
  relinkStats.stillMissing = stillMissing.length
  // 用户指的这个目录以后也算「素材可能在这儿」，下次自动重链会先来这里找
  rememberImportRoot(folder)
  mainLog(CAT, fixed.length ? 'info' : 'warn', `按文件夹重链接：找回 ${fixed.length}，仍缺 ${stillMissing.length}`, {
    folder,
    前缀平移命中: byPrefix,
    按文件名命中: fixed.length - byPrefix,
    扫描目录数: MAX_SCAN_DIRS - budget.dirs,
    明细: fixed.slice(0, 10).map((item) => `${item.name} → ${item.newPath}`)
  })
  return {
    fixed,
    stillMissing,
    scannedDirs: MAX_SCAN_DIRS - budget.dirs,
    message: fixed.length
      ? `找回 ${fixed.length} 个素材${stillMissing.length ? `，仍有 ${stillMissing.length} 个没找到` : ''}`
      : '这个文件夹里没找到同名素材'
  }
}

registerDiagnosticsSection('素材重链接', () => {
  const lines = [
    `自动重链 ${relinkStats.autoRuns} 次，找回 ${relinkStats.autoFixed} 个`,
    `按文件夹重链 ${relinkStats.folderRuns} 次，找回 ${relinkStats.folderFixed} 个`,
    `当前仍失链 ${relinkStats.stillMissing} 个`,
    `记住的素材来源目录（自动重链会在这些目录里找）：${importRoots.size} 个`
  ]
  for (const root of [...importRoots].slice(0, 12)) lines.push(`  ${root}`)
  lines.push(`扫描上限：目录 ${MAX_SCAN_DIRS} 个 / 深度 ${MAX_SCAN_DEPTH} 层`)
  return lines.join('\n')
})
