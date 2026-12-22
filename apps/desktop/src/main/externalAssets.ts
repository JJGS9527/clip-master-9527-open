/**
 * 「外部资产」：程序目录里的固有素材文件夹（数据形状和分类规则见 shared/externalAssets.ts）。
 *
 * - 位置：安装版 / 便携版 = <程序目录>\resources\外部资产；开发态 = apps/desktop/resources/外部资产。
 *   安装包升级 / 卸载都不删它（build/installer.nsh 的 customRemoveFiles）；便携版换新版本时要自己把它拷过去。
 * - 下面固定七个文件夹（视频 / 图像 / 音效 / 音乐 / 表情包 / GIF / 动画），没有就建；用户放进来的素材原地引用，不复制。
 *   老版本的「音频」文件夹启动时改名成「音效」（里面的素材跟着走）。
 * - 整个目录登记成 kb-media 可读目录：卡片缩略图、悬停预览、导入后的片段都直接读这里的文件。
 */
import { existsSync, mkdirSync, readdirSync, renameSync, rmdirSync, statSync, watch, type FSWatcher } from 'node:fs'
import { readdir, stat } from 'node:fs/promises'
import { extname, join, relative, resolve, sep } from 'node:path'
import { app, BrowserWindow, shell } from 'electron'
import {
  EXTERNAL_SFX_CHANGED_CHANNEL,
  EXTERNAL_ASSET_LIMIT,
  EXTERNAL_ASSET_RENAMED,
  EXTERNAL_ASSET_TABS,
  isExternalAssetTab,
  type ExternalAssetFile,
  type ExternalAssetGroup,
  type ExternalAssetListing,
  type ExternalAssetSub,
  type ExternalAssetTab
} from '../shared/externalAssets'
import { mainLog } from './fileLog'
import { handleLogged } from './ipcLog'
import { guessKind } from './media'
import { registerMediaRoot } from './paths'
import { withSfxTags } from './sfxTags'

const ROOT_NAME = '外部资产'

/** 二级分类下面最多再往下找几层（并进二级显示）：防目录联接绕成环、防超深目录拖慢扫描 */
const MAX_NESTED_DEPTH = 12

const collator = new Intl.Collator('zh-Hans-CN', { numeric: true, sensitivity: 'base' })

/** 外部资产根目录（不保证存在，见 ensureExternalAssetsRoot） */
export function externalAssetsRoot(): string {
  return app.isPackaged ? join(process.resourcesPath, ROOT_NAME) : join(app.getAppPath(), 'resources', ROOT_NAME)
}

let rootWarned = false
const renameWarned = new Set<string>()

function isEmptyDir(dir: string): boolean {
  try {
    return readdirSync(dir).length === 0
  } catch {
    return false
  }
}

/**
 * 老文件夹改名（「音频」→「音效」）：素材原样跟着走。
 * 新文件夹已经有了但是空的（比如安装包先建了空的「音效」）就先删掉空的再改名；两边都有素材就不动，记一次日志。
 */
function migrateRenamedTabs(root: string): void {
  for (const [old, now] of Object.entries(EXTERNAL_ASSET_RENAMED)) {
    const from = join(root, old)
    const to = join(root, now)
    if (!existsSync(from)) continue
    try {
      if (existsSync(to)) {
        if (!isEmptyDir(to)) {
          if (!renameWarned.has(old)) {
            renameWarned.add(old)
            mainLog('externalAssets', 'warn', `外部资产里「${old}」和「${now}」两个文件夹都有素材，没自动合并：「${old}」里的素材要手动挪到「${now}」才会显示`, { from, to })
          }
          continue
        }
        rmdirSync(to)
      }
      renameSync(from, to)
      mainLog('externalAssets', 'info', `外部资产「${old}」文件夹改名为「${now}」`, { from, to })
    } catch (error) {
      if (!renameWarned.has(old)) {
        renameWarned.add(old)
        mainLog('externalAssets', 'warn', `外部资产「${old}」文件夹改名为「${now}」失败`, { from, to, error: error instanceof Error ? error.message : String(error) })
      }
    }
  }
}

/**
 * 建好根目录和七个固有文件夹（已有的不动），并登记成渲染进程可读的素材目录。
 * 程序目录不可写（装到了受保护的位置）时建不了，只记一次日志：安装包本身会建好这七个文件夹。
 */
export function ensureExternalAssetsRoot(): string {
  const root = externalAssetsRoot()
  migrateRenamedTabs(root)
  for (const tab of EXTERNAL_ASSET_TABS) {
    const dir = join(root, tab)
    if (existsSync(dir)) continue
    try {
      mkdirSync(dir, { recursive: true })
    } catch (error) {
      if (!rootWarned) {
        rootWarned = true
        mainLog('externalAssets', 'warn', '外部资产文件夹建不了（程序目录可能不可写）', { dir, error: error instanceof Error ? error.message : String(error) })
      }
    }
  }
  // 只登记真实存在的目录：registerMediaRoot 遇到不存在的路径会退到上一级（那就放开整个 resources 了）
  try {
    if (statSync(root).isDirectory()) registerMediaRoot(root)
  } catch {
    // 根目录不存在：上面已经记过日志
  }
  return root
}

/** path 是否在 root 里面（解析后的绝对路径比前缀，Windows 不分大小写） */
function isInside(root: string, path: string): boolean {
  const base = resolve(root)
  const full = resolve(path)
  const a = process.platform === 'win32' ? base.toLowerCase() : base
  const b = process.platform === 'win32' ? full.toLowerCase() : full
  return b.startsWith(a.endsWith(sep) ? a : a + sep)
}

/**
 * 这个切换项收哪些文件（扩展名和「导入」同一套，见 media.ts 的 guessKind）：
 * - 视频：视频文件；图像、表情包：图片（含 .gif，表情包静图动图都有）；GIF：只收 .gif；
 * - 音效、音乐：音频文件；
 * - 动画：带透明通道的动画视频（.webm / .mov 等）和 .gif。
 */
function accepts(tab: ExternalAssetTab, name: string): boolean {
  if (name.startsWith('.')) return false
  const gif = extname(name).toLowerCase() === '.gif'
  const kind = guessKind(name)
  switch (tab) {
    case '视频':
      return kind === 'video'
    case '图像':
    case '表情包':
      return kind === 'image'
    case 'GIF':
      return gif
    case '音效':
    case '音乐':
      return kind === 'audio'
    case '动画':
      return kind === 'video' || gif
    default: {
      // 新加了切换项没写规则：编译期就报错，不让它悄悄落到某一类里
      const never: never = tab
      return Boolean(never)
    }
  }
}

type Scan = {
  root: string
  tab: ExternalAssetTab
  /** 还能收多少个文件 */
  left: number
  truncated: boolean
  problems: string[]
}

type Entry = { name: string; full: string; dir: boolean; file: boolean }

/** 读一个目录（按名字自然排序）；目录联接 / 符号链接跟到目标上判断是文件还是目录 */
async function entriesOf(scan: Scan, dir: string): Promise<Entry[]> {
  let dirents
  try {
    dirents = await readdir(dir, { withFileTypes: true })
  } catch (error) {
    if (scan.problems.length < 5) scan.problems.push(`${relative(scan.root, dir) || dir}：${error instanceof Error ? error.message : String(error)}`)
    return []
  }
  const out: Entry[] = []
  for (const dirent of dirents) {
    if (dirent.name.startsWith('.')) continue
    const full = join(dir, dirent.name)
    let isDir = dirent.isDirectory()
    let isFile = dirent.isFile()
    if (dirent.isSymbolicLink()) {
      try {
        const target = await stat(full)
        isDir = target.isDirectory()
        isFile = target.isFile()
      } catch {
        continue
      }
    }
    if (isDir || isFile) out.push({ name: dirent.name, full, dir: isDir, file: isFile })
  }
  return out.sort((a, b) => collator.compare(a.name, b.name))
}

async function filesOf(scan: Scan, entries: Entry[]): Promise<ExternalAssetFile[]> {
  const picked = entries.filter((entry) => entry.file && accepts(scan.tab, entry.name))
  const room = Math.max(0, scan.left)
  if (picked.length > room) scan.truncated = true
  const kept = picked.slice(0, room)
  scan.left -= kept.length
  const files = await Promise.all(
    kept.map(async (entry): Promise<ExternalAssetFile | null> => {
      try {
        const info = await stat(entry.full)
        return {
          rel: relative(scan.root, entry.full).split(sep).join('/'),
          path: entry.full,
          name: entry.name,
          bytes: info.size,
          mtimeMs: Math.round(info.mtimeMs)
        }
      } catch {
        return null
      }
    })
  )
  return files.filter((file): file is ExternalAssetFile => file !== null)
}

/** 二级分类：自己和下面所有层级的文件（更深的文件夹并进来，按路径顺序排） */
async function deepFiles(scan: Scan, dir: string, depth: number): Promise<ExternalAssetFile[]> {
  if (scan.left <= 0) {
    scan.truncated = true
    return []
  }
  const entries = await entriesOf(scan, dir)
  const files = await filesOf(scan, entries)
  if (depth >= MAX_NESTED_DEPTH) return files
  for (const entry of entries) {
    if (!entry.dir) continue
    files.push(...(await deepFiles(scan, entry.full, depth + 1)))
  }
  return files
}

/** 扫一个切换项（视频 / 图像 / 音效 / 音乐 / 表情包 / GIF / 动画）：一级 → 下拉框，二级 → 分类列表，根目录的散文件 → 未分类 */
export async function listExternalAssets(tabArg: unknown): Promise<ExternalAssetListing> {
  // 老名字（「音频」）也认：渲染进程里存着的旧视图 / 旧收藏可能还在用
  const tab = typeof tabArg === 'string' && EXTERNAL_ASSET_RENAMED[tabArg] ? EXTERNAL_ASSET_RENAMED[tabArg] : tabArg
  if (!isExternalAssetTab(tab)) throw new Error(`不认识的外部资产分类：${String(tabArg)}`)
  const root = ensureExternalAssetsRoot()
  const dir = join(root, tab)
  if (!existsSync(dir)) {
    // 程序目录不可写（装到了受保护的位置）时建不出来：说清楚要去哪儿建，别只报一句 ENOENT
    return {
      tab,
      dir,
      groups: [],
      loose: [],
      total: 0,
      truncated: false,
      error: `找不到「${tab}」文件夹：${dir}。程序目录可能不可写，可以手动建好这个文件夹再点「刷新」`
    }
  }
  const scan: Scan = { root, tab, left: EXTERNAL_ASSET_LIMIT, truncated: false, problems: [] }
  const top = await entriesOf(scan, dir)
  const loose = await filesOf(scan, top)
  const groups: ExternalAssetGroup[] = []
  for (const level1 of top) {
    if (!level1.dir) continue
    const inner = await entriesOf(scan, level1.full)
    const files = await filesOf(scan, inner)
    const subs: ExternalAssetSub[] = []
    for (const level2 of inner) {
      if (!level2.dir) continue
      subs.push({ name: level2.name, files: await deepFiles(scan, level2.full, 0) })
    }
    groups.push({ name: level1.name, files, subs })
  }
  const total = loose.length + groups.reduce((sum, group) => sum + group.files.length + group.subs.reduce((n, sub) => n + sub.files.length, 0), 0)
  if (scan.problems.length) mainLog('externalAssets', 'warn', '外部资产有文件夹读不了', { tab, problems: scan.problems })
  // 音效：卡片名 / 搜索先用文件自带的名称和描述标签（带缓存，文件没改过就不重读）。所有文件并成一批读，并发数统一由 withSfxTags 管
  if (tab === '音效') {
    const lists = [loose, ...groups.flatMap((group) => [group.files, ...group.subs.map((sub) => sub.files)])]
    const tagged = await withSfxTags(lists.flat())
    let at = 0
    for (const list of lists) {
      for (let i = 0; i < list.length; i += 1) list[i] = tagged[at + i]
      at += list.length
    }
  }
  return {
    tab,
    dir,
    groups,
    loose,
    total,
    truncated: scan.truncated,
    ...(scan.problems.length ? { error: `有 ${scan.problems.length} 个文件夹读不了：${scan.problems[0]}` } : {})
  }
}

/**
 * 「音效」文件夹的后台文件监视（2026-12-01）：往外部资产\音效 里补文件、删文件、改标签后，
 * 停 1.5 秒没有新变化就通知所有窗口（EXTERNAL_SFX_CHANGED_CHANNEL），渲染进程重读外部资产音效渠道
 * （lib/sfxChannel.ts，清单真变了才通知动效重新配声音）。写标签时的临时文件（.kbtag-）不算。
 * 第一次列「音效」时才开始监视（文件夹还没有就下次再试）；监视出错就关掉，下次列清单时重开。
 */
let sfxWatcher: FSWatcher | null = null
let sfxTimer: ReturnType<typeof setTimeout> | null = null
function armSfxWatch(): void {
  if (sfxWatcher) return
  const dir = join(externalAssetsRoot(), '音效')
  if (!existsSync(dir)) return
  try {
    sfxWatcher = watch(dir, { recursive: true }, (_event, name) => {
      if (name && String(name).includes('.kbtag-')) return
      if (sfxTimer) clearTimeout(sfxTimer)
      sfxTimer = setTimeout(() => {
        sfxTimer = null
        for (const win of BrowserWindow.getAllWindows()) if (!win.isDestroyed()) win.webContents.send(EXTERNAL_SFX_CHANGED_CHANNEL)
      }, 1500)
    })
    sfxWatcher.on('error', (error) => {
      mainLog('externalAssets', 'warn', '外部资产音效文件夹的监视出错，先关掉（下次列清单时重开）', { dir, error: error instanceof Error ? error.message : String(error) })
      sfxWatcher?.close()
      sfxWatcher = null
    })
  } catch (error) {
    mainLog('externalAssets', 'warn', '外部资产音效文件夹监视不了（往里补文件后要手动刷新）', { dir, error: error instanceof Error ? error.message : String(error) })
    sfxWatcher = null
  }
}
export function registerExternalAssetsIpc(): void {
  handleLogged('externalAssets:list', (_event, tab: unknown) => {
    if (tab === '音效') armSfxWatch()
    return listExternalAssets(tab)
  })
  /** 在资源管理器里打开外部资产文件夹（给了切换项就开那一个）；返回空串 = 成功，否则是错误说明 */
  handleLogged('externalAssets:openDir', async (_event, tab?: unknown) => {
    const root = ensureExternalAssetsRoot()
    const dir = isExternalAssetTab(tab) ? join(root, tab) : root
    if (!existsSync(dir)) return `文件夹不存在：${dir}`
    return shell.openPath(dir)
  })
  /** 在资源管理器里选中一个外部资产文件：只认外部资产文件夹里的路径 */
  handleLogged('externalAssets:reveal', (_event, path: unknown) => {
    if (typeof path !== 'string' || !isInside(externalAssetsRoot(), path) || !existsSync(path)) return false
    shell.showItemInFolder(path)
    return true
  })
}
