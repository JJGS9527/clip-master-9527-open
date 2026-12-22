/**
 * 无版权音乐、无版权音效共用的「找库」逻辑（main/freeMusic.ts、main/freeSfx.ts 各建一份，数据形状见 shared/freeLibrary.ts）。
 *
 * 安装包只带一部分（packaging/free-library.mjs 按清单挑），完整的另有曲库包 / 音效包，所以完整的排在随包那份前面找：
 * 1. 环境变量（KB_OPEN_FREE_MUSIC_DIR / KB_OPEN_FREE_SFX_DIR）；
 * 2. 「完整曲库…」/「完整音效库…」里选的文件夹（storage-settings.json 的 freeMusicDir / freeSfxDir）；
 * 3. 便携版随程序解压的音效，其次是 `库` 的上一级 `素材\<目录>`（安装版 = 用户数据\素材\…；
 *    开发版 = 工程里的完整库）；
 * 4. 随包资源 `resources\素材\<目录>`（安装包带的那部分）；
 * 5. 从 cwd 往上找。
 * 除了环境变量，都要像个库（有 catalog.json，或者分类文件夹里有音频）才算：建了个空文件夹不会顶掉随包的那份。
 * 每次现找（几次 stat）：解压完点「重新查找…」就能用上，不用重启。找到的目录登记进 kb-media 白名单（试听、放上时间线都直接读）。
 */
import { mkdirSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, resolve, sep } from 'node:path'
import { app, BrowserWindow, dialog, shell } from 'electron'
import type { FreeLibraryDirResult, FreeLibrarySubset } from '../shared/freeLibrary'
import { mainLog } from './fileLog'
import { handleLogged } from './ipcLog'
import { resolveLibRoot } from './localRuntime'
import { guessKind } from './media'
import { registerMediaRoot } from './paths'
import { readStorageConfig, writeStorageConfig } from './storageConfig'

export type FreeLibraryOptions = {
  /** 日志分类，也是 IPC 前缀：freeMusic / freeSfx */
  tag: 'freeMusic' | 'freeSfx'
  /** 「无版权音乐」/「无版权音效」 */
  label: string
  /** 「曲库」/「音效库」 */
  noun: string
  /** 选文件夹对话框里的叫法：「无版权音乐曲库」/「无版权音效库」 */
  fullName: string
  /** 完整库的包：「曲库包」/「音效包」 */
  pack: string
  /** 「首」/「个」 */
  unit: string
  /** 环境变量名 */
  envVar: string
  /** storage-settings.json 里记选过的文件夹的键 */
  settingKey: 'freeMusicDir' | 'freeSfxDir'
  /** 相对随包资源根（或 `库` 的上一级）的目录 */
  dirParts: readonly string[]
  /** catalog.json 里曲子 / 音效那一组的键：tracks / sounds */
  catalogKey: 'tracks' | 'sounds'
  /** 便携版独立媒体包的解压位置，优先于旧版常驻库。 */
  portableDirs?: () => string[]
}

type Source = 'env' | 'custom' | 'portable' | 'unpack' | 'bundled' | 'cwd'
type Candidate = { dir: string; source: Source }

/** 比较用的路径（Windows 不分大小写） */
export function pathKey(path: string): string {
  const full = resolve(path)
  return process.platform === 'win32' ? full.toLowerCase() : full
}

/** path 是否在 root 里面（Windows 不分大小写） */
export function isInside(root: string, path: string): boolean {
  const base = pathKey(root)
  const full = pathKey(path)
  return full.startsWith(base.endsWith(sep) ? base : base + sep)
}

function isDir(path: string): boolean {
  try {
    return statSync(path).isDirectory()
  } catch {
    return false
  }
}

function isFile(path: string): boolean {
  try {
    return statSync(path).isFile()
  } catch {
    return false
  }
}

/** catalog.json 的 subset（安装包随带的那份才有，packaging/free-library.mjs 写）；完整的、或者对不上的不算 */
export function parseSubset(raw: unknown): FreeLibrarySubset | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const { included, total, totalBytes } = raw as Record<string, unknown>
  if (typeof included !== 'number' || typeof total !== 'number' || !(total > included)) return undefined
  return { included, total, ...(typeof totalBytes === 'number' && totalBytes > 0 ? { totalBytes } : {}) }
}

export function createFreeLibrary(opts: FreeLibraryOptions) {
  const SOURCE_LABEL: Record<Source, string> = {
    env: `环境变量 ${opts.envVar}`,
    custom: `「完整${opts.noun}…」里选的文件夹`,
    portable: '便携版配套媒体包',
    unpack: `库的上一级（${opts.pack}的默认解压位置）`,
    bundled: '安装包随带',
    cwd: '从工作目录往上找'
  }

  /** 包的默认解压位置 = `库` 的上一级（解压出来是 <这里>\素材\<目录>） */
  function legacyUnpackDir(): string {
    try {
      return dirname(resolveLibRoot())
    } catch {
      // 库根解析失败：没有默认解压位置
      return ''
    }
  }

  function unpackDir(): string {
    return app.isPackaged && opts.portableDirs ? dirname(process.execPath) : legacyUnpackDir()
  }

  function customDir(): string {
    return readStorageConfig()[opts.settingKey]?.trim() ?? ''
  }

  function candidates(custom = customDir()): Candidate[] {
    const out: Candidate[] = []
    const fromEnv = process.env[opts.envVar]?.trim()
    if (fromEnv) out.push({ dir: fromEnv, source: 'env' })
    if (custom) out.push({ dir: custom, source: 'custom' })
    if (app.isPackaged) {
      for (const dir of opts.portableDirs?.() ?? []) out.push({ dir, source: 'portable' })
    }
    const unpack = legacyUnpackDir()
    if (unpack) out.push({ dir: join(unpack, ...opts.dirParts), source: 'unpack' })
    if (app.isPackaged) out.push({ dir: join(process.resourcesPath, ...opts.dirParts), source: 'bundled' })
    let dir = process.cwd()
    for (let i = 0; i < 6; i += 1) {
      out.push({ dir: join(dir, ...opts.dirParts), source: 'cwd' })
      const parent = dirname(dir)
      if (parent === dir) break
      dir = parent
    }
    const seen = new Set<string>()
    return out.filter((item) => {
      const key = pathKey(item.dir)
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
  }

  /** 像不像一个库：有 catalog.json，或者有分类文件夹里放着音频 */
  function looksLikeLibrary(dir: string): boolean {
    if (!isDir(dir)) return false
    if (isFile(join(dir, 'catalog.json'))) return true
    try {
      return readdirSync(dir, { withFileTypes: true }).some(
        (entry) =>
          entry.isDirectory() &&
          !entry.name.startsWith('_') &&
          !entry.name.startsWith('.') &&
          readdirSync(join(dir, entry.name)).some((name) => guessKind(name) === 'audio')
      )
    } catch {
      return false
    }
  }

  function locate(custom = customDir()) {
    return candidates(custom).find((item) => (item.source === 'env' ? isDir(item.dir) : looksLikeLibrary(item.dir)))
  }

  let lastRoot = ''

  /** 库目录；一个都找不到时返回空串 */
  function root(): string {
    const hit = locate()
    if (!hit) {
      lastRoot = ''
      return ''
    }
    registerMediaRoot(hit.dir)
    if (hit.dir !== lastRoot) {
      lastRoot = hit.dir
      mainLog(opts.tag, 'info', `${opts.label}目录`, { dir: hit.dir, 来源: SOURCE_LABEL[hit.source] })
    }
    return hit.dir
  }

  /** 清单里关于完整库的几项，外加「选过的文件夹没了」的提示（没有就是空串） */
  function where(): { unpackDir?: string; customDir?: string; lost: string } {
    const unpack = unpackDir()
    const custom = customDir()
    const lost =
      custom && !looksLikeLibrary(custom)
        ? `「完整${opts.noun}…」里选的${opts.noun}文件夹找不到了：${custom}。在移动硬盘上的话插上后点「完整${opts.noun}…」→「重新查找${opts.noun}」，或者重新选一个`
        : ''
    return { ...(unpack ? { unpackDir: unpack } : {}), ...(custom ? { customDir: custom } : {}), lost }
  }

  /** 找不到库时的说明（列出找过的地方） */
  function notFound(): string {
    return `找不到${opts.label}文件夹，找过：${candidates()
      .map((item) => item.dir)
      .join('；')}`
  }

  /** 选的文件夹本身、或者它下面的 <目录名> / 素材\<目录名> 里有 catalog.json，才算库（解压时多套了一层也认） */
  function libraryUnder(picked: string): string {
    const options = [picked, join(picked, opts.dirParts[opts.dirParts.length - 1]), join(picked, ...opts.dirParts)]
    return options.find((dir) => isFile(join(dir, 'catalog.json'))) ?? ''
  }

  /** catalog.json 里登记了几个、是不是随包的那部分 */
  function catalogInfo(dir: string): { count: number; subset?: FreeLibrarySubset } {
    try {
      const raw = JSON.parse(readFileSync(join(dir, 'catalog.json'), 'utf8').replace(/^\uFEFF/, '')) as Record<string, unknown>
      const list = raw[opts.catalogKey]
      const subset = parseSubset(raw.subset)
      return { count: Array.isArray(list) ? list.length : 0, ...(subset ? { subset } : {}) }
    } catch {
      return { count: 0 }
    }
  }

  function saveCustomDir(dir: string | null): boolean {
    const next = { ...readStorageConfig() }
    if (dir) next[opts.settingKey] = dir
    else delete next[opts.settingKey]
    return writeStorageConfig(next)
  }

  /** 「完整…」→「选择…文件夹…」：选包解压出来的文件夹，记进 storage-settings.json */
  async function pickDir(window: BrowserWindow | null): Promise<FreeLibraryDirResult> {
    const current = customDir()
    const options: Electron.OpenDialogOptions = {
      title: `选择解压好的${opts.fullName}（里面有 catalog.json 和各个分类文件夹）`,
      ...(current && isDir(current) ? { defaultPath: current } : {}),
      properties: ['openDirectory']
    }
    const result = window ? await dialog.showOpenDialog(window, options) : await dialog.showOpenDialog(options)
    const picked = result.canceled ? '' : (result.filePaths[0] ?? '')
    if (!picked) return { ok: false, canceled: true, message: `${opts.noun}位置没有变` }
    const dir = libraryUnder(resolve(picked))
    if (!dir) {
      mainLog(opts.tag, 'warn', `选的文件夹不是${opts.fullName}`, { picked })
      return {
        ok: false,
        message: `这个文件夹里没有${opts.noun}（要有 catalog.json 和分类文件夹）：${picked}。请选${opts.pack}解压出来的「${opts.dirParts[opts.dirParts.length - 1]}」文件夹`
      }
    }
    // 库目录整个对渲染进程开放读取（试听、上时间线）：不能是整个盘，也不能把软件自己的设置（API 密钥等）包在里面
    const userData = app.getPath('userData')
    if (dirname(dir) === dir || pathKey(dir) === pathKey(userData) || isInside(dir, userData)) {
      mainLog(opts.tag, 'warn', `选的${opts.noun}文件夹范围太大，没有采用`, { dir })
      return { ok: false, message: `不能把这个文件夹当${opts.noun}（整个盘，或者里面有软件自己的设置）：${dir}。把${opts.pack}解压到单独的文件夹再选` }
    }
    const info = catalogInfo(dir)
    const unpack = unpackDir()
    const isDefault = Boolean(unpack) && pathKey(dir) === pathKey(join(unpack, ...opts.dirParts))
    const saved = saveCustomDir(isDefault ? null : dir)
    mainLog(opts.tag, 'info', `${opts.fullName}位置已更换`, { dir, 数量: info.count, 默认位置: isDefault, 已写盘: saved })
    const partial = info.subset ? `。这是安装包随带的那部分，完整${opts.noun}有 ${info.subset.total} ${opts.unit}` : ''
    return {
      ok: true,
      dir,
      message: `已改用 ${dir} 的${opts.noun}${info.count ? `（${info.count} ${opts.unit}）` : ''}${partial}${saved ? '' : '（设置没能写盘，重启后要重新选）'}`
    }
  }

  function resetDir(): FreeLibraryDirResult {
    const saved = saveCustomDir(null)
    const dir = root()
    mainLog(opts.tag, 'info', `${opts.fullName}位置改回默认`, { dir, 已写盘: saved })
    return { ok: true, dir, message: `${opts.noun}位置已改回默认${dir ? `：${dir}` : ''}${saved ? '' : '（设置没能写盘）'}` }
  }

  /** `<tag>:pickDir` / `<tag>:resetDir` / `<tag>:openUnpackDir` 三个 IPC */
  function registerDirIpc(): void {
    handleLogged(`${opts.tag}:pickDir`, (event) => pickDir(BrowserWindow.fromWebContents(event.sender)))
    handleLogged(`${opts.tag}:resetDir`, () => resetDir())
    /** 打开包的默认解压位置（没有就先建）；返回空串 = 成功，否则是错误说明 */
    handleLogged(`${opts.tag}:openUnpackDir`, async () => {
      const dir = unpackDir()
      if (!dir) return '找不到默认解压位置'
      try {
        mkdirSync(dir, { recursive: true })
      } catch (error) {
        return `建不了 ${dir}：${error instanceof Error ? error.message : String(error)}`
      }
      return shell.openPath(dir)
    })
  }

  const directory = {
    locate,
    resolveCatalog(picked: string): string {
      const dir = libraryUnder(picked)
      if (dir) {
        const raw = JSON.parse(readFileSync(join(dir, 'catalog.json'), 'utf8').replace(/^\uFEFF/, ''))
        if (Array.isArray(raw?.[opts.catalogKey])) return dir
      }
      throw new Error('请选择包含有效 ' + opts.catalogKey + ' 清单的' + opts.noun + '目录（catalog.json）')
    }
  }
  return { root, where, notFound, candidates, registerDirIpc, directory }
}
