/**
 * 「无版权音效」目录（数据形状见 shared/freeSfx.ts）：音效窗口第三个页签列的就是这里的文件，
 * AI 配音效渠道选「无版权音效」时也从这里挑（renderer/src/lib/sfxChannel.ts）。
 *
 * 便携版使用完整独立音效包。先找用户指定的目录，再找与程序一起解压的音效，最后兼容旧库。
 * 找到的目录登记进 kb-media 白名单（试听、缩略波形、放上时间线都直接读）。
 * 只扫一层分类文件夹；`_` / `.` 开头的（_原始包、_工具）不算。
 */
import { existsSync, readFileSync } from 'node:fs'
import { readdir, stat } from 'node:fs/promises'
import { dirname, join, relative, sep } from 'node:path'
import { app, shell } from 'electron'
import type { FreeLibrarySubset } from '../shared/freeLibrary'
import { FREE_SFX_DIR_PARTS, FREE_SFX_PREFIX, type FreeSfxFile, type FreeSfxListing } from '../shared/freeSfx'
import { mainLog } from './fileLog'
import { createFreeLibrary, isInside, parseSubset } from './freeLibrary'
import { handleLogged } from './ipcLog'
import { guessKind } from './media'
import { withSfxTags } from './sfxTags'
import { installPortableSfx, portableSfxFolders, readPortableSfxPack } from './portableSfx'
import { readStorageConfig } from './storageConfig'

const collator = new Intl.Collator('zh-Hans-CN', { numeric: true, sensitivity: 'base' })

const home = dirname(process.execPath)
const pack = app.isPackaged ? readPortableSfxPack(app.getAppPath()) : undefined
let installing: Promise<string> | undefined

/** 首次启动在后台解压，首次打开列表时等待同一项工作。未带音效包时后续刷新仍能找到。 */
function ensurePortableSfx(): Promise<string> {
  if (!pack || process.env.KB_OPEN_FREE_SFX_DIR?.trim() || readStorageConfig().freeSfxDir?.trim()) return Promise.resolve('')
  installing ??= installPortableSfx(home, pack)
    .then(() => '')
    .catch((error: unknown) => {
      const message = error instanceof Error ? error.message : String(error)
      mainLog('freeSfx', 'warn', '便携版音效包未能自动解压', { message })
      return message
    })
    .finally(() => { installing = undefined })
  return installing
}

const library = createFreeLibrary({
  tag: 'freeSfx',
  label: '无版权音效',
  noun: '音效库',
  fullName: '无版权音效库',
  pack: '音效包',
  unit: '个',
  envVar: 'KB_OPEN_FREE_SFX_DIR',
  settingKey: 'freeSfxDir',
  dirParts: FREE_SFX_DIR_PARTS,
  catalogKey: 'sounds',
  portableDirs: () => portableSfxFolders(home, pack)
})
export const freeSfxDirectory = library.directory

/** 无版权音效目录；一个都找不到时返回空串 */
export function freeSfxRoot(): string {
  return library.root()
}

function isAudio(name: string): boolean {
  return guessKind(name) === 'audio'
}

type Catalog = { uses: Map<string, string>; order: string[]; durations: Map<string, number>; subset?: FreeLibrarySubset }

/** catalog.json 可选：有就取分类用途、分类顺序和每个文件的时长；安装包随带的那份还有 subset（见 packaging/free-library.mjs） */
function readCatalog(dir: string): Catalog {
  const out: Catalog = { uses: new Map(), order: [], durations: new Map() }
  const file = join(dir, 'catalog.json')
  if (!existsSync(file)) return out
  try {
    const raw = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, '')) as { categories?: unknown; sounds?: unknown; subset?: unknown }
    if (Array.isArray(raw.categories)) {
      for (const item of raw.categories) {
        const { name, use } = (item ?? {}) as Record<string, unknown>
        if (typeof name !== 'string') continue
        out.order.push(name)
        if (typeof use === 'string' && use.trim()) out.uses.set(name, use.trim())
      }
    }
    if (Array.isArray(raw.sounds)) {
      for (const item of raw.sounds) {
        const { file: rel, duration } = (item ?? {}) as Record<string, unknown>
        if (typeof rel === 'string' && typeof duration === 'number' && duration > 0) out.durations.set(rel.replace(/\\/g, '/'), duration)
      }
    }
    const subset = parseSubset(raw.subset)
    if (subset) out.subset = subset
  } catch (error) {
    mainLog('freeSfx', 'warn', '无版权音效的 catalog.json 读不了，分类用途和时长先不显示', { file, error: error instanceof Error ? error.message : String(error) })
  }
  return out
}

export async function listFreeSfx(): Promise<FreeSfxListing> {
  const problem = await ensurePortableSfx()
  const dir = freeSfxRoot()
  const { lost, ...where } = library.where()
  const errors: string[] = lost ? [lost] : []
  if (problem) errors.push('完整音效包未安装。' + problem)
  if (!dir) {
    errors.push(pack ? '请将配套的“' + pack.fileName + '”放到程序旁，再点「完整音效库…」重新查找。' : library.notFound())
    return { dir: '', categories: [], files: [], ...where, error: errors.join('。') }
  }
  const catalog = readCatalog(dir)
  let top
  try {
    top = await readdir(dir, { withFileTypes: true })
  } catch (error) {
    errors.push(`无版权音效文件夹读不了：${error instanceof Error ? error.message : String(error)}`)
    return { dir, categories: [], files: [], ...where, error: errors.join('。') }
  }
  const folders = top
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith('_') && !entry.name.startsWith('.'))
    .map((entry) => entry.name)
    .sort((a, b) => {
      const ia = catalog.order.indexOf(a)
      const ib = catalog.order.indexOf(b)
      if (ia >= 0 && ib >= 0) return ia - ib
      if (ia >= 0 || ib >= 0) return ia >= 0 ? -1 : 1
      return collator.compare(a, b)
    })
  const files: FreeSfxFile[] = []
  const categories: FreeSfxListing['categories'] = []
  const problems: string[] = []
  for (const folder of folders) {
    const full = join(dir, folder)
    let names: string[] = []
    try {
      names = (await readdir(full)).filter((name) => !name.startsWith('.') && isAudio(name)).sort((a, b) => collator.compare(a, b))
    } catch (error) {
      problems.push(`${folder}：${error instanceof Error ? error.message : String(error)}`)
    }
    let count = 0
    for (const name of names) {
      const path = join(full, name)
      try {
        const info = await stat(path)
        if (!info.isFile()) continue
        const rel = relative(dir, path).split(sep).join('/')
        const durationSec = catalog.durations.get(rel)
        files.push({
          id: `${FREE_SFX_PREFIX}${rel}`,
          rel,
          path,
          name,
          category: folder,
          bytes: info.size,
          mtimeMs: Math.round(info.mtimeMs),
          ...(durationSec ? { durationSec } : {})
        })
        count += 1
      } catch {
        // 文件刚被删掉：跳过
      }
    }
    const use = catalog.uses.get(folder)
    categories.push({ name: folder, ...(use ? { use } : {}), count })
  }
  if (problems.length) {
    mainLog('freeSfx', 'warn', '无版权音效有分类文件夹读不了', { dir, problems })
    errors.push(`有 ${problems.length} 个分类文件夹读不了：${problems[0]}`)
  }
  return {
    dir,
    categories,
    files: await withSfxTags(files),
    ...where,
    ...(catalog.subset ? { subset: catalog.subset } : {}),
    ...(errors.length ? { error: errors.join('。') } : {})
  }
}

export function registerFreeSfxIpc(): void {
  void ensurePortableSfx()
  handleLogged('freeSfx:list', () => listFreeSfx())
  /** 在资源管理器里打开无版权音效文件夹；返回空串 = 成功，否则是错误说明 */
  handleLogged('freeSfx:openDir', async () => {
    await ensurePortableSfx()
    const dir = freeSfxRoot()
    if (!dir) return '找不到无版权音效文件夹'
    return shell.openPath(dir)
  })
  /** 在资源管理器里选中一个无版权音效文件：只认无版权音效文件夹里的路径 */
  handleLogged('freeSfx:reveal', (_event, path: unknown) => {
    const dir = freeSfxRoot()
    if (!dir || typeof path !== 'string' || !isInside(dir, path) || !existsSync(path)) return false
    shell.showItemInFolder(path)
    return true
  })
  // 「完整音效库…」：选音效库文件夹 / 改回默认 / 打开默认解压位置
  library.registerDirIpc()
}
