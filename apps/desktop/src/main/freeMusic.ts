/**
 * 「无版权音乐」目录（数据形状见 shared/freeMusic.ts）：音效窗口「无版权音乐」页签列的就是这里的文件，
 * AI 配乐渠道选「无版权音乐」时 add_music_bed / list_music 也从这里挑。
 *
 * 安装包只带一部分曲子，完整曲库另有曲库包：找法（完整曲库排在随包那份前面）见 main/freeLibrary.ts。
 * 只扫一层分类文件夹；`_` / `.` 开头的（_原始包、_工具）不算。
 */
import { existsSync, readFileSync } from 'node:fs'
import { readdir, stat } from 'node:fs/promises'
import { join, relative, sep } from 'node:path'
import { shell } from 'electron'
import type { FreeLibrarySubset } from '../shared/freeLibrary'
import { FREE_MUSIC_DIR_PARTS, FREE_MUSIC_PREFIX, type FreeMusicFile, type FreeMusicListing } from '../shared/freeMusic'
import { mainLog } from './fileLog'
import { createFreeLibrary, isInside, parseSubset } from './freeLibrary'
import { handleLogged } from './ipcLog'
import { guessKind } from './media'
import { withSfxTags } from './sfxTags'

const collator = new Intl.Collator('zh-Hans-CN', { numeric: true, sensitivity: 'base' })

const library = createFreeLibrary({
  tag: 'freeMusic',
  label: '无版权音乐',
  noun: '曲库',
  fullName: '无版权音乐曲库',
  pack: '曲库包',
  unit: '首',
  envVar: 'KB_OPEN_FREE_MUSIC_DIR',
  settingKey: 'freeMusicDir',
  dirParts: FREE_MUSIC_DIR_PARTS,
  catalogKey: 'tracks'
})
export const freeMusicDirectory = library.directory

/** 无版权音乐目录；一个都找不到时返回空串 */
export function freeMusicRoot(): string {
  return library.root()
}

type TrackMeta = { duration?: number; styles?: string[]; originalTitle?: string; author?: string }
type Catalog = { uses: Map<string, string>; order: string[]; tracks: Map<string, TrackMeta>; subset?: FreeLibrarySubset }

const str = (value: unknown): string | undefined => (typeof value === 'string' && value.trim() ? value.trim() : undefined)

/**
 * catalog.json 可选：有就取分类用途、分类顺序，和每首的时长 / 风格 / 原名 / 作者；
 * 安装包随带的那份还有 subset（带了几首、完整曲库几首），见 packaging/free-library.mjs
 */
function readCatalog(dir: string): Catalog {
  const out: Catalog = { uses: new Map(), order: [], tracks: new Map() }
  const file = join(dir, 'catalog.json')
  if (!existsSync(file)) return out
  try {
    const raw = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, '')) as { categories?: unknown; tracks?: unknown; subset?: unknown }
    if (Array.isArray(raw.categories)) {
      for (const item of raw.categories) {
        const { name, use } = (item ?? {}) as Record<string, unknown>
        if (typeof name !== 'string') continue
        out.order.push(name)
        const text = str(use)
        if (text) out.uses.set(name, text)
      }
    }
    if (Array.isArray(raw.tracks)) {
      for (const item of raw.tracks) {
        const row = (item ?? {}) as Record<string, unknown>
        if (typeof row.file !== 'string') continue
        const styles = Array.isArray(row.styles) ? row.styles.filter((s): s is string => typeof s === 'string') : undefined
        out.tracks.set(row.file.replace(/\\/g, '/'), {
          ...(typeof row.duration === 'number' && row.duration > 0 ? { duration: row.duration } : {}),
          ...(styles?.length ? { styles } : {}),
          ...(str(row.originalTitle) ? { originalTitle: str(row.originalTitle) } : {}),
          ...(str(row.author) ? { author: str(row.author) } : {})
        })
      }
    }
    const subset = parseSubset(raw.subset)
    if (subset) out.subset = subset
  } catch (error) {
    mainLog('freeMusic', 'warn', '无版权音乐的 catalog.json 读不了，分类用途、时长和风格先不显示', { file, error: error instanceof Error ? error.message : String(error) })
  }
  return out
}

export async function listFreeMusic(): Promise<FreeMusicListing> {
  const dir = freeMusicRoot()
  const { lost, ...where } = library.where()
  const errors: string[] = lost ? [lost] : []
  if (!dir) {
    errors.push(library.notFound())
    return { dir: '', categories: [], files: [], ...where, error: errors.join('。') }
  }
  const catalog = readCatalog(dir)
  let top
  try {
    top = await readdir(dir, { withFileTypes: true })
  } catch (error) {
    errors.push(`无版权音乐文件夹读不了：${error instanceof Error ? error.message : String(error)}`)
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
  const files: FreeMusicFile[] = []
  const categories: FreeMusicListing['categories'] = []
  const problems: string[] = []
  for (const folder of folders) {
    const full = join(dir, folder)
    let names: string[] = []
    try {
      names = (await readdir(full)).filter((name) => !name.startsWith('.') && guessKind(name) === 'audio').sort((a, b) => collator.compare(a, b))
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
        const meta = catalog.tracks.get(rel) ?? {}
        files.push({
          id: `${FREE_MUSIC_PREFIX}${rel}`,
          rel,
          path,
          name,
          category: folder,
          bytes: info.size,
          mtimeMs: Math.round(info.mtimeMs),
          ...(meta.duration ? { durationSec: meta.duration } : {}),
          ...(meta.styles ? { styles: meta.styles } : {}),
          ...(meta.originalTitle ? { originalTitle: meta.originalTitle } : {}),
          ...(meta.author ? { author: meta.author } : {})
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
    mainLog('freeMusic', 'warn', '无版权音乐有分类文件夹读不了', { dir, problems })
    errors.push(`有 ${problems.length} 个分类文件夹读不了：${problems[0]}`)
  }
  return {
    dir,
    categories,
    // 中文名 / 描述读文件自带的标签（右键改过的叠用户目录的覆盖表，和无版权音效同一套，见 sfxTags.ts）
    files: await withSfxTags(files),
    ...where,
    ...(catalog.subset ? { subset: catalog.subset } : {}),
    ...(errors.length ? { error: errors.join('。') } : {})
  }
}

export function registerFreeMusicIpc(): void {
  handleLogged('freeMusic:list', () => listFreeMusic())
  /** 在资源管理器里打开无版权音乐文件夹；返回空串 = 成功，否则是错误说明 */
  handleLogged('freeMusic:openDir', async () => {
    const dir = freeMusicRoot()
    if (!dir) return '找不到无版权音乐文件夹'
    return shell.openPath(dir)
  })
  /** 在资源管理器里选中一首无版权音乐：只认无版权音乐文件夹里的路径 */
  handleLogged('freeMusic:reveal', (_event, path: unknown) => {
    const dir = freeMusicRoot()
    if (!dir || typeof path !== 'string' || !isInside(dir, path) || !existsSync(path)) return false
    shell.showItemInFolder(path)
    return true
  })
  // 「完整曲库…」：选曲库文件夹 / 改回默认 / 打开默认解压位置
  library.registerDirIpc()
}
