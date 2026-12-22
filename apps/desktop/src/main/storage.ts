/**
 * 工程缓存 / 资产 两套目录的唯一出处（分类表见 `shared/storage.ts`）。
 *
 * ## 口径
 *
 * - **工程缓存** `<工程目录>\缓存\<分类>`：AI 生成物默认落在这里。工程还没保存过时落在
 *   `userData\缓存\未保存工程\<分类>`。可以在「设置 → 缓存与资产」里按分类清理。
 * - **资产** `<资产目录>\<分类>`：用户显式「保存为资产」才会复制过去。
 *   这个模块**没有任何删除资产文件的函数**，所有清理 / 删除入口都先过 {@link isAssetPath}，
 *   命中就拒绝 —— 资产只能由用户自己去资产目录里手动删。
 *
 * ## 为什么在主进程里记「当前工程目录」
 *
 * 生成物是主进程写的（sd-cli / audio.cpp / TTS 都在这边跑），而「当前是哪个工程」只有
 * 渲染进程知道。以前每个请求各自带一个可选的 `projectDir`，漏带的就静默落到 userData ——
 * 于是同一个工程的抠像在工程目录、配音在 userData、出图在 temp。
 * 现在渲染进程在工程路径变化时推一次（`storage:setProject`），主进程所有写盘点统一问这里。
 *
 * ## 原生引擎与中文路径
 *
 * 工程目录多半是中文路径，而 sd-cli / audio.cpp 在非 ASCII 路径上会崩或静默不产出。
 * 所以引擎照旧写到 ASCII 暂存目录，跑完由 {@link adoptIntoCache} 搬进工程缓存 ——
 * 搬运是 Node 做的，不受这个限制。之后再把缓存里的文件交给引擎当输入时，
 * 各引擎的入口本来就会做 ASCII 镜像（asciiMirrorFile）。
 */

import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { copyFile, cp, mkdir, readdir, rename, rm, stat, unlink, writeFile } from 'node:fs/promises'
import { basename, dirname, extname, isAbsolute, join, resolve, sep } from 'node:path'
import { app, shell } from 'electron'
import {
  GENERATED_CATEGORIES,
  generatedCategoryDef,
  isGeneratedCategory,
  type DocCategory,
  type GeneratedCategory,
  type StorageClearResult,
  type StorageInfo,
  type StoragePathResult,
  type StoragePlace,
  type StorageProjectState,
  type StorageUsage,
  type StorageWriteRequest
} from '../shared/storage'
import { mainCount, mainError, mainLog, registerDiagnosticsSection } from './fileLog'
import { readStorageConfig, writeStorageConfig } from './storageConfig'
import {
  asrCloudDir,
  audioGenDir,
  cacheBaseInfo,
  cacheRoot,
  cloudMediaDir,
  defaultCacheBase,
  legacyCacheDirs,
  filmstripDir,
  generatedDir,
  lyricAlignDir,
  motionDocDir,
  proxyDir,
  registerMediaRoot,
  storyboardDir,
  sweepDir,
  sweepTempWork,
  tempRoot,
  TEMP_WORK_DIRS,
  transitionPreviewDir,
  ttsDir,
  webMediaDir
} from './paths'
import type { ProjectMediaRoots } from './projectMedia'
import { clearProxyCache } from './proxyMedia'
import { clearFilmstripCache } from './filmstripSheet'
import { clearTransitionPreviews } from './transitionPreview'

const MB = 1024 * 1024

// ---------------------------------------------------------------------------
// 配置（资产目录可改）
// ---------------------------------------------------------------------------

// 读写在 storageConfig.ts（paths.ts 的总缓存目录也读同一份文件，放这里会成环）
const readConfig = readStorageConfig
const writeConfig = writeStorageConfig

// 资产随本份工作目录存放。首次启动不继承其他版本的设置。
export function defaultAssetRoot(): string {
  return join(dirname(app.getPath('userData')), '资产')
}

export function assetRoot(): string {
  const configured = readConfig().assetRoot?.trim()
  return configured && isAbsolute(configured) ? configured : defaultAssetRoot()
}

// ---------------------------------------------------------------------------
// 当前工程
// ---------------------------------------------------------------------------

let activeProjectDir: string | null = null

/** 工程还没保存时的缓存位置。在 `userData\缓存` 下，已经在 kb-media 白名单里。 */
export function unsavedProjectCacheRoot(): string {
  return join(cacheRoot(), '未保存工程')
}

function cacheRootFor(projectDir: string | null | undefined): string {
  return projectDir ? join(projectDir, '缓存') : unsavedProjectCacheRoot()
}

export function activeProjectDirectory(): string | null {
  return activeProjectDir
}

/** 当前工程缓存的根目录（不保证存在）。 */
export function projectCacheRoot(): string {
  return cacheRootFor(activeProjectDir)
}

function ensureDir(dir: string): string {
  try {
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  } catch (error) {
    mainCount('storage.mkdirFailed')
    mainError('storage', '目录创建失败', error, { dir })
  }
  return dir
}

/**
 * 某个分类在工程缓存里的目录（会建好）。
 *
 * `projectDirOverride`：请求自己带了工程目录时优先用它（抠像、定格的老接口是这么传的），
 * 目录不存在就回到当前工程。
 */
export function projectCacheDir(category: GeneratedCategory, projectDirOverride?: string | null): string {
  const base =
    projectDirOverride && existsSync(projectDirOverride) ? cacheRootFor(projectDirOverride) : projectCacheRoot()
  return ensureDir(join(base, generatedCategoryDef(category).folder))
}

/** 某个分类在资产目录里的位置（会建好）。 */
export function assetDir(category: GeneratedCategory): string {
  return ensureDir(join(assetRoot(), generatedCategoryDef(category).folder))
}

function keyOf(path: string): string {
  const full = resolve(path)
  return process.platform === 'win32' ? full.toLowerCase() : full
}

function isUnder(path: string, root: string): boolean {
  if (!path || !root) return false
  const probe = keyOf(path)
  const base = keyOf(root)
  return probe === base || probe.startsWith(base.endsWith(sep) ? base : base + sep)
}

/** 这个路径是不是资产。所有删除入口都要先问它。 */
export function isAssetPath(path: string): boolean {
  return isUnder(path, assetRoot())
}

/** 这个路径是不是在当前工程缓存（或未保存工程的缓存）里。 */
export function isProjectCachePath(path: string): boolean {
  return isUnder(path, projectCacheRoot()) || isUnder(path, unsavedProjectCacheRoot())
}

/** 是不是在任何一个「缓存」目录里（任意工程的 `缓存\`、未保存工程缓存）。删文件前的宽口径判断。 */
function looksLikeCachePath(path: string): boolean {
  if (isProjectCachePath(path)) return true
  const parts = resolve(path).split(sep)
  return parts.includes('缓存')
}

export function classifyPaths(paths: string[]): StoragePlace[] {
  return (Array.isArray(paths) ? paths : []).map((path) => {
    if (typeof path !== 'string' || !path) return 'other'
    if (isAssetPath(path)) return 'asset'
    if (isProjectCachePath(path)) return 'cache'
    return 'other'
  })
}

export function existsMany(paths: string[]): boolean[] {
  return (Array.isArray(paths) ? paths : []).map((path) => {
    try {
      return typeof path === 'string' && Boolean(path) && existsSync(path)
    } catch {
      return false
    }
  })
}

// ---------------------------------------------------------------------------
// 搬运：暂存目录 → 工程缓存；工程缓存 → 资产
// ---------------------------------------------------------------------------

/** 文件名安全化：去掉 Windows 不允许的字符，长度截到 80。空了就给一个时间戳名。 */
function safeName(name: string): string {
  const cleaned = (name ?? '')
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\.+/, '')
  return (cleaned || `file-${Date.now()}`).slice(0, 80)
}

/** 目录里不重名的目标路径：`名字.ext` → `名字-2.ext` → `名字-3.ext` … */
function uniqueTarget(dir: string, fileName: string): string {
  const ext = extname(fileName)
  const stem = ext ? fileName.slice(0, -ext.length) : fileName
  let candidate = join(dir, fileName)
  for (let index = 2; existsSync(candidate) && index < 10_000; index += 1) {
    candidate = join(dir, `${stem}-${index}${ext}`)
  }
  return candidate
}

/** 跨盘 rename 会报 EXDEV，退成复制 + 删源。目录用 cp 递归。 */
async function moveEntry(source: string, target: string, isDir: boolean): Promise<void> {
  try {
    await rename(source, target)
    return
  } catch {
    // 跨盘或被占用：往下走复制
  }
  if (isDir) await cp(source, target, { recursive: true, force: false, errorOnExist: false })
  else await copyFile(source, target)
  try {
    await rm(source, { recursive: true, force: true })
  } catch (error) {
    // 源删不掉（杀软占用）只是多留一份暂存件，临时目录清扫会兜住；记一笔，「磁盘越用越满」时能查到
    mainCount('storage.moveLeftSource')
    mainLog('storage', 'warn', '复制完成但源删不掉，留下一份暂存件', {
      source,
      detail: error instanceof Error ? error.message : String(error)
    })
  }
}

async function copyEntry(source: string, target: string, isDir: boolean): Promise<void> {
  if (isDir) await cp(source, target, { recursive: true, force: false, errorOnExist: false })
  else await copyFile(source, target)
}

/**
 * 把一个生成物放进当前工程缓存的分类目录，返回新路径。
 *
 * - 已经在工程缓存或资产目录里的原样返回（幂等：重复调用不会攒出一串副本）
 * - 默认**移动**（暂存目录里的东西本来就是给它搬的）；`copy: true` 时保留源文件
 * - 失败时返回原路径：文件还能用，只是不在缓存目录里 —— 这比让整个生成流程失败要好
 */
export async function adoptIntoCache(
  source: string,
  category: GeneratedCategory,
  options: { copy?: boolean; name?: string } = {}
): Promise<string> {
  const path = (source ?? '').trim()
  if (!path || !existsSync(path)) return path
  if (isProjectCachePath(path) || isAssetPath(path)) return path
  const dir = projectCacheDir(category)
  let isDir = false
  try {
    isDir = statSync(path).isDirectory()
  } catch {
    return path
  }
  const fileName = safeName(options.name ? `${options.name}${isDir ? '' : extname(path)}` : basename(path))
  const target = uniqueTarget(dir, fileName)
  try {
    if (options.copy) await copyEntry(path, target, isDir)
    else await moveEntry(path, target, isDir)
    mainCount(`storage.adopt.${category}`)
    mainLog('storage', 'debug', '生成物已进工程缓存', { 分类: category, 源: path, 目标: target, 复制: Boolean(options.copy) })
    return target
  } catch (error) {
    mainCount('storage.adoptFailed')
    mainError('storage', '生成物搬进工程缓存失败，继续用原路径', error, { 分类: category, 源: path, 目标: target })
    return path
  }
}

/**
 * 把一组结果路径搬进工程缓存。
 *
 * 分离人声这类任务产出的是「一个目录 + 目录里的几个文件」：先搬目录，
 * 再把 outputs 里落在旧目录下的路径按前缀改写，不能逐个文件搬（会把目录拆散）。
 */
export async function adoptResultPaths<T extends { ok: boolean; path?: string; paths?: string[]; outputs?: string[] }>(
  result: T,
  category: GeneratedCategory
): Promise<T> {
  if (!result || !result.ok) return result
  const moved = new Map<string, string>()
  const adoptOne = async (value: string | undefined): Promise<string | undefined> => {
    if (!value) return value
    const key = keyOf(value)
    const hit = moved.get(key)
    if (hit) return hit
    // 已经随上级目录一起搬走了：按前缀改写
    for (const [from, to] of moved) {
      if (key.startsWith(from + sep)) return join(to, resolve(value).slice(from.length + 1))
    }
    const next = await adoptIntoCache(value, category)
    moved.set(key, next)
    return next
  }
  const next = { ...result }
  next.path = await adoptOne(result.path)
  if (Array.isArray(result.paths)) {
    const paths: string[] = []
    for (const item of result.paths) paths.push((await adoptOne(item)) ?? item)
    next.paths = paths
  }
  if (Array.isArray(result.outputs)) {
    const outputs: string[] = []
    for (const item of result.outputs) outputs.push((await adoptOne(item)) ?? item)
    next.outputs = outputs
  }
  return next
}

/**
 * 保存为资产：复制到 `<资产目录>\<分类>`，返回资产路径。
 *
 * 用复制不用移动：缓存里的那份可能还被画布节点、曲库、工程素材引用着，
 * 移走会让它们立刻失链。调用方拿到新路径后自己把引用改过去；
 * 缓存里那份等用户清缓存时自然消失。
 */
export async function saveAsAsset(
  source: string,
  category: GeneratedCategory,
  name?: string
): Promise<StoragePathResult> {
  const path = (source ?? '').trim()
  if (!isGeneratedCategory(category)) return { ok: false, path, message: `未知分类：${String(category)}` }
  if (!path || !existsSync(path)) return { ok: false, path, message: '文件不存在（可能已被清理）' }
  if (isAssetPath(path)) return { ok: true, path, message: '已经是资产', already: true }
  let isDir = false
  try {
    isDir = statSync(path).isDirectory()
  } catch (error) {
    return { ok: false, path, message: error instanceof Error ? error.message : '读不到文件属性' }
  }
  const dir = assetDir(category)
  const fileName = safeName(name?.trim() ? `${name.trim()}${isDir ? '' : extname(path)}` : basename(path))
  const target = uniqueTarget(dir, fileName)
  try {
    await copyEntry(path, target, isDir)
    registerMediaRoot(assetRoot())
    mainCount(`storage.asset.${category}`)
    mainLog('storage', 'info', '已保存为资产', { 分类: category, 源: path, 资产: target })
    return { ok: true, path: target, message: `已保存为资产：${generatedCategoryDef(category).folder}\\${basename(target)}` }
  } catch (error) {
    mainCount('storage.assetFailed')
    mainError('storage', '保存为资产失败', error, { 分类: category, 源: path, 目标: target })
    return { ok: false, path, message: error instanceof Error ? error.message : '复制失败' }
  }
}

/** 把渲染进程画好的图（base64）写进工程缓存或资产目录。封面、合成帧、学习复刻的联系表都走这里。 */
export async function writeStorageFile(request: StorageWriteRequest): Promise<StoragePathResult> {
  const category = request?.category
  if (!isGeneratedCategory(category)) return { ok: false, path: '', message: `未知分类：${String(category)}` }
  const buffer = Buffer.from(request.dataBase64 ?? '', 'base64')
  if (!buffer.length) return { ok: false, path: '', message: '数据为空' }
  const dir = request.scope === 'asset' ? assetDir(category) : projectCacheDir(category)
  const target = uniqueTarget(dir, safeName(request.name || `${category}-${Date.now()}.png`))
  try {
    await writeFile(target, buffer)
    mainLog('storage', 'info', '已写入生成文件', { 分类: category, 位置: request.scope ?? 'cache', 目标: target, 字节: buffer.length })
    return { ok: true, path: target, message: '已保存' }
  } catch (error) {
    mainError('storage', '写入生成文件失败', error, { 分类: category, 目标: target })
    return { ok: false, path: '', message: error instanceof Error ? error.message : '写文件失败' }
  }
}

/**
 * 删除一个**缓存**文件（故事板删分镜、清掉某条音乐的缓存件时用）。
 *
 * 只删缓存目录里的东西；资产一律拒绝 —— 这是「资产不能在软件内删除」的硬闸门。
 */
export async function dropCacheFile(target: string): Promise<{ ok: boolean; message: string }> {
  const path = (target ?? '').trim()
  if (!path) return { ok: false, message: '路径为空' }
  if (isAssetPath(path)) {
    mainLog('storage', 'warn', '拒绝删除资产文件（资产只能手动删除）', { path })
    mainCount('storage.dropAssetRejected')
    return { ok: false, message: '这是资产文件，软件里不能删除，请到资产目录手动删除' }
  }
  if (!looksLikeCachePath(path) && !isUnder(path, storyboardDir())) {
    mainLog('storage', 'warn', '拒绝删除缓存目录之外的文件', { path })
    return { ok: false, message: '只能删除缓存目录里的文件' }
  }
  if (!existsSync(path)) return { ok: true, message: '文件已不存在' }
  try {
    await unlink(path)
    return { ok: true, message: '已删除' }
  } catch (error) {
    mainLog('storage', 'warn', '缓存文件删除失败，留下一个孤儿文件', {
      path,
      detail: error instanceof Error ? error.message : String(error)
    })
    return { ok: false, message: '删除失败' }
  }
}

// ---------------------------------------------------------------------------
// 自定义文档（动效 / 贴纸 / 效果）的目录
// ---------------------------------------------------------------------------

/** 文档在哪些目录里找：资产优先，其次当前工程缓存。（手绘动画 handAnim 也走这里） */
export function docDirs(category: DocCategory | 'handAnim'): Array<{ scope: 'asset' | 'cache'; dir: string }> {
  const folder = generatedCategoryDef(category).folder
  return [
    { scope: 'asset', dir: join(assetRoot(), folder) },
    { scope: 'cache', dir: join(projectCacheRoot(), folder) }
  ]
}

/**
 * 另存为到新目录时，把旧缓存里的自定义文档带过去。
 *
 * 工程里只存动效 / 贴纸的 id 引用，文档本体在工程缓存里。另存为之后工程目录变了，
 * 不带过去的话下次打开新工程，那些片段就找不到自己的动效了。json 都是几 KB，全带上最稳。
 */
async function carryDocs(fromRoot: string, toRoot: string): Promise<number> {
  if (keyOf(fromRoot) === keyOf(toRoot)) return 0
  let carried = await carryMgScenes(fromRoot, toRoot)
  // 手绘动画也是「工程里只存 id、本体在工程缓存」，另存为时一样要带过去
  for (const category of ['motion', 'sticker', 'effect', 'handAnim'] as const) {
    const folder = generatedCategoryDef(category).folder
    const fromDir = join(fromRoot, folder)
    if (!existsSync(fromDir)) continue
    let names: string[] = []
    try {
      names = await readdir(fromDir)
    } catch {
      continue
    }
    const toDir = ensureDir(join(toRoot, folder))
    for (const name of names) {
      if (!name.endsWith('.json')) continue
      const target = join(toDir, name)
      if (existsSync(target)) continue
      try {
        await copyFile(join(fromDir, name), target)
        carried += 1
      } catch (error) {
        mainLog('storage', 'warn', '带过去一份自定义文档失败', {
          name,
          detail: error instanceof Error ? error.message : String(error)
        })
      }
    }
  }
  return carried
}

/**
 * MG 场景源码跟着另存为走（scene.json / index.html / 附带文件，都是几 KB）。
 *
 * 不带的话：没保存过的工程里做的场景，首次保存后 list_mg_scenes 就找不到了，也没法再改、再渲染。
 * renders/ 里的成片这里不带：时间线用到的那几版由保存时收素材（projectMedia）收进工程，
 * 没用到的旧版本不白占一倍空间。
 */
async function carryMgScenes(fromRoot: string, toRoot: string): Promise<number> {
  const folder = generatedCategoryDef('mgScene').folder
  const fromDir = join(fromRoot, folder)
  if (!existsSync(fromDir)) return 0
  let names: string[] = []
  try {
    names = await readdir(fromDir)
  } catch {
    return 0
  }
  let carried = 0
  for (const name of names) {
    const src = join(fromDir, name)
    const dst = join(toRoot, folder, name)
    // 看 scene.json 而不是目录：保存时收素材（projectMedia）会先把渲染成片收进 dst\renders，目录已经在了，源码还没带过来
    if (!existsSync(join(src, 'scene.json')) || existsSync(join(dst, 'scene.json'))) continue
    try {
      const rendersDir = join(src, 'renders')
      await cp(src, dst, { recursive: true, filter: (path) => keyOf(path) !== keyOf(rendersDir) && !keyOf(path).startsWith(keyOf(rendersDir) + sep) })
      carried += 1
    } catch (error) {
      mainLog('storage', 'warn', '带过去一个 MG 场景失败', { name, detail: error instanceof Error ? error.message : String(error) })
    }
  }
  return carried
}

/**
 * 把封面配方用到的缓存图片带进某个工程目录的缓存「封面」（保存工程时调）。
 *
 * 封面里取的帧、导入的图写在**当时**的工程缓存里（没保存过的工程是 `userData\缓存\未保存工程`），
 * 配方存的是绝对路径。首次保存 / 另存为之后不带过去，清掉旧缓存或把工程拷到别处，封面就只剩底色。
 *
 * 只搬「在某个缓存目录里、但不在目标工程缓存里」的文件：资产和用户自己的原图不动。
 * 目标里已有同名文件时：大小一样当作同一张直接复用，不一样就另起一个名字。
 *
 * @returns 旧路径 → 新路径（只含真的换了位置的）
 */
export async function carryCoverFiles(paths: string[], targetProjectDir: string): Promise<Record<string, string>> {
  const toRoot = cacheRootFor(targetProjectDir)
  const moved: Record<string, string> = {}
  for (const path of new Set(paths)) {
    if (!path || !isAbsolute(path)) continue
    if (isAssetPath(path) || isUnder(path, toRoot) || !looksLikeCachePath(path) || !existsSync(path)) continue
    try {
      const toDir = ensureDir(join(toRoot, generatedCategoryDef('cover').folder))
      const size = (await stat(path)).size
      const ext = extname(path)
      const stem = basename(path, ext)
      let target = join(toDir, basename(path))
      for (let n = 2; existsSync(target); n += 1) {
        if ((await stat(target)).size === size) break
        target = join(toDir, `${stem}-${n}${ext}`)
      }
      if (!existsSync(target)) await copyFile(path, target)
      moved[path] = target
    } catch (error) {
      mainLog('storage', 'warn', '封面图带进工程缓存失败（封面仍引用原位置）', {
        path,
        detail: error instanceof Error ? error.message : String(error)
      })
    }
  }
  if (Object.keys(moved).length) {
    mainLog('storage', 'info', '封面图已带进工程缓存', { 数量: Object.keys(moved).length, 目标: toRoot })
  }
  return moved
}

/**
 * 保存到 projectFilePath 时，哪些目录里的素材要收进工程（见 projectMedia.collectProjectMedia）。
 *
 * 旧版目录和会被定期清掉的临时生成目录都算「软件自己的」：前者启动时按容量淘汰，后者 24 小时一清。
 */
export function projectMediaRoots(projectFilePath: string): ProjectMediaRoots {
  return {
    targetCacheRoot: cacheRootFor(dirname(resolve(projectFilePath))),
    unsavedCacheRoot: unsavedProjectCacheRoot(),
    cacheFolders: GENERATED_CATEGORIES.map((item) => item.folder),
    webMediaRoot: webMediaDir(),
    legacyRoots: [generatedDir(), audioGenDir(), storyboardDir(), ttsDir(), join(tempRoot(), 'kb-canvas'), join(tempRoot(), 'kb-canvas-edit')],
    keepRoots: [assetRoot(), proxyDir()]
  }
}

/**
 * 渲染进程告诉主进程「现在是哪个工程」。
 *
 * @param projectDir 工程文件所在目录；null = 未保存的新工程
 * @param options.carryFrom 另存为时的旧工程目录（null = 从未保存工程的缓存带过来）；
 *   不传 = 打开 / 新建了另一个工程，什么都不带
 */
export async function setActiveProjectDir(
  projectDir: string | null,
  options: { carryFrom?: string | null } = {}
): Promise<StorageProjectState> {
  let next = typeof projectDir === 'string' && projectDir.trim() ? resolve(projectDir.trim()) : null
  if (next && !existsSync(next)) {
    mainLog('storage', 'warn', '工程目录不存在，缓存改落到未保存工程的位置', { projectDir: next })
    next = null
  }
  const previous = activeProjectDir
  activeProjectDir = next
  const root = projectCacheRoot()
  if (next) registerMediaRoot(next)
  let carried = 0
  if (options.carryFrom !== undefined) {
    carried = await carryDocs(cacheRootFor(options.carryFrom), root).catch((error: unknown) => {
      // 搬的是用户在未保存工程里做的文档（动效设计、手绘动画…）：搬失败 = 工程存盘后这些东西找不到了
      mainError('storage', '把未保存工程里的文档搬进新工程缓存失败，这些文档仍留在旧位置', error, {
        从: cacheRootFor(options.carryFrom ?? null),
        到: root
      })
      return 0
    })
  }
  if (previous !== next) {
    mainLog('storage', 'info', '当前工程变了', {
      旧: previous ?? '(未保存工程)',
      新: next ?? '(未保存工程)',
      缓存根: root,
      带过来的自定义文档: carried
    })
  }
  return { projectDir: next, projectCacheRoot: root, assetRoot: assetRoot(), carriedDocs: carried }
}

// ---------------------------------------------------------------------------
// 统计与清理
// ---------------------------------------------------------------------------

/** 递归统计目录占用。条目数封顶，防止几万个代理文件把设置页卡住。 */
async function dirUsage(dir: string, limit = 50_000): Promise<{ bytes: number; files: number; exists: boolean }> {
  if (!existsSync(dir)) return { bytes: 0, files: 0, exists: false }
  let bytes = 0
  let files = 0
  const stack = [dir]
  while (stack.length && files < limit) {
    const current = stack.pop() as string
    let entries: Array<{ name: string; isDirectory: () => boolean }> = []
    try {
      entries = await readdir(current, { withFileTypes: true })
    } catch {
      continue
    }
    for (const entry of entries) {
      const full = join(current, entry.name)
      if (entry.isDirectory()) {
        stack.push(full)
        continue
      }
      try {
        bytes += (await stat(full)).size
        files += 1
      } catch {
        // 正在写入 / 刚被删，跳过
      }
    }
  }
  return { bytes, files, exists: true }
}

type GlobalCacheSpec = {
  id: string
  label: string
  note: string
  dir: () => string
  clear: () => Promise<{ removed: number; bytes: number }>
}

/** 清空一个目录里的全部条目（不删目录本身）。 */
async function emptyDir(dir: string): Promise<{ removed: number; bytes: number }> {
  const before = await dirUsage(dir)
  const result = await sweepDir(dir, { maxAgeMs: 1 })
  // sweepDir 只按顶层条目算字节，目录里嵌套的文件按清理前的统计补上
  return { removed: result.removed, bytes: Math.max(result.bytes, before.bytes) }
}

function globalCaches(): GlobalCacheSpec[] {
  return [
    {
      id: 'proxy',
      label: '代理文件',
      note: '预览用的低分辨率副本（导出始终读原片）。清掉后预览会先解原片，再按需重建',
      dir: proxyDir,
      clear: async () => {
        const before = await dirUsage(proxyDir())
        const removed = clearProxyCache()
        return { removed, bytes: before.bytes }
      }
    },
    {
      id: 'filmstrip',
      label: '胶片条',
      note: '时间线片段缩略图，删了会自动重抽',
      dir: filmstripDir,
      clear: async () => {
        const before = await dirUsage(filmstripDir())
        const removed = await clearFilmstripCache()
        return { removed, bytes: before.bytes }
      }
    },
    {
      id: 'transitionPreview',
      label: '转场 / 效果预览',
      note: '面板里悬停播放的小视频，删了会重录',
      dir: transitionPreviewDir,
      clear: async () => {
        const before = await dirUsage(transitionPreviewDir())
        const removed = clearTransitionPreviews()
        return { removed, bytes: before.bytes }
      }
    },
    {
      id: 'unsavedProject',
      label: '未保存工程的缓存',
      note: '工程还没保存时生成的东西。当前就是未保存工程时，清它等于清当前工程缓存',
      dir: unsavedProjectCacheRoot,
      clear: () => emptyDir(unsavedProjectCacheRoot())
    },
    {
      id: 'asrCloud',
      label: '云识别上传件',
      note: '云端语音识别前转出来的 mp3',
      dir: asrCloudDir,
      clear: () => emptyDir(asrCloudDir())
    },
    {
      id: 'cloudMedia',
      label: '云端生成暂存',
      note: '云端出图 / 生视频 / 配乐下载下来还没搬进工程的文件，以及上传前转码的参考图',
      dir: cloudMediaDir,
      clear: () => emptyDir(cloudMediaDir())
    },
    {
      id: 'lyricAlign',
      label: '歌词对齐工作件',
      note: '歌词强制对齐的中间音频',
      dir: lyricAlignDir,
      clear: () => emptyDir(lyricAlignDir())
    },
    {
      id: 'tempWork',
      label: '临时工作文件',
      note: '系统临时目录里的抽帧、出图中间件、导出中间件',
      dir: tempRoot,
      clear: () => sweepTempWork(0)
    },
    {
      id: 'legacyCache',
      label: '旧位置的全局缓存',
      note: '换总缓存目录之前（或旧版本）放在 userData 里的代理、胶片条、配音、未保存工程缓存。可以「搬到总缓存目录」，也可以直接清掉（清掉后代理会按需重建）',
      dir: () => legacyCacheDirs()[0]?.from ?? cacheRoot(),
      clear: async () => {
        let removed = 0
        let bytes = 0
        for (const pair of legacyCacheDirs()) {
          // 只清旧位置；总缓存目录本身被指到 userData\缓存（兜底）时 legacyCacheDirs 不会列出它
          if (isAssetPath(pair.from)) continue
          const result = await emptyDir(pair.from)
          removed += result.removed
          bytes += result.bytes
        }
        return { removed, bytes }
      }
    },
    {
      id: 'legacyGenerated',
      label: '旧版目录 · 生成素材',
      note: '旧版本放 AI 出图 / 音效渲染的目录。旧工程可能还引用着这里的文件',
      dir: generatedDir,
      clear: () => emptyDir(generatedDir())
    },
    {
      id: 'legacyAudio',
      label: '旧版目录 · 音乐音效',
      note: '旧版本放 AI 音乐 / 音效的目录（现在只做引擎暂存）。旧工程可能还引用着这里的文件',
      dir: audioGenDir,
      clear: () => emptyDir(audioGenDir())
    },
    {
      id: 'legacyStoryboard',
      label: '旧版目录 · 分镜图',
      note: '旧版本放分镜图的目录',
      dir: storyboardDir,
      clear: () => emptyDir(storyboardDir())
    },
    {
      id: 'legacyTts',
      label: '旧版目录 · 配音',
      note: '旧版本放 TTS 配音的目录',
      dir: ttsDir,
      clear: () => emptyDir(ttsDir())
    }
  ]
}

async function usageOf(id: string, label: string, note: string, dir: string, clearable: boolean): Promise<StorageUsage> {
  const usage = await dirUsage(dir)
  return { id, label, note, dir, bytes: usage.bytes, files: usage.files, exists: usage.exists, clearable }
}

export async function storageInfo(): Promise<StorageInfo> {
  const cacheBase = projectCacheRoot()
  const assetsBase = assetRoot()
  const cache: StorageUsage[] = []
  const assets: StorageUsage[] = []
  for (const item of GENERATED_CATEGORIES) {
    cache.push(await usageOf(item.id, item.label, item.note, join(cacheBase, item.folder), true))
    assets.push(await usageOf(item.id, item.label, item.note, join(assetsBase, item.folder), false))
  }
  const global: StorageUsage[] = []
  for (const spec of globalCaches()) {
    // 临时工作目录分散在 temp 根下，逐个统计登记过的那几个
    if (spec.id === 'tempWork') {
      let bytes = 0
      let files = 0
      for (const item of TEMP_WORK_DIRS) {
        if (item.prefix) continue
        const usage = await dirUsage(join(tempRoot(), item.name))
        bytes += usage.bytes
        files += usage.files
      }
      global.push({ id: spec.id, label: spec.label, note: spec.note, dir: tempRoot(), bytes, files, exists: true, clearable: true })
      continue
    }
    if (spec.id === 'legacyCache') {
      // 旧位置分散在 userData 下几个目录，合起来算；一个字节都没有就不列（新装的机器上不会出现这一行）
      let bytes = 0
      let files = 0
      for (const pair of legacyCacheDirs()) {
        const usage = await dirUsage(pair.from)
        bytes += usage.bytes
        files += usage.files
      }
      if (files > 0) {
        global.push({ id: spec.id, label: spec.label, note: spec.note, dir: spec.dir(), bytes, files, exists: true, clearable: true })
      }
      continue
    }
    global.push(await usageOf(spec.id, spec.label, spec.note, spec.dir(), true))
  }
  const base = cacheBaseInfo()
  const configured = readConfig().cacheRoot?.trim() || ''
  return {
    projectDir: activeProjectDir,
    projectCacheRoot: cacheBase,
    projectCacheFallback: !activeProjectDir,
    assetRoot: assetsBase,
    assetRootDefault: defaultAssetRoot(),
    cacheRoot: base.dir,
    cacheRootDefault: defaultCacheBase(),
    cacheRootSource: base.source,
    cacheRootReason: base.reason,
    // 设置里改过、但还没重启：界面上要提示「重启后生效」（重启后会用的目录 ≠ 现在在用的）
    cacheRootPending: pendingCacheRoot(configured, base),
    cache,
    global,
    assets
  }
}

/** 重启后会改用的总缓存目录；和现在在用的一样就返回空串 */
export function pendingCacheRoot(configured: string, base: ReturnType<typeof cacheBaseInfo>): string {
  if (configured) return keyOf(configured) === keyOf(base.dir) ? '' : configured
  // 没指定：重启后用默认目录。现在是「默认目录写不进去才兜底」的话，重启了也还是兜底，不算待生效
  if (base.source === 'custom') return keyOf(defaultCacheBase()) === keyOf(base.dir) ? '' : defaultCacheBase()
  return ''
}

/**
 * 换总缓存目录（null = 恢复默认，也就是程序目录下的「缓存」）。
 *
 * **重启后生效**：代理 / 转场预览这些模块把目录记在自己身上（见 paths.cacheBaseInfo），
 * 中途切换会一半写新位置一半写旧位置。
 *
 * @param moveExisting 把现在在用的全局缓存（含旧版本留在 userData 里的）复制到新目录；
 *   旧目录等下次启动再删 —— 当前进程里预览还开着旧位置的代理文件，Windows 下删不掉正在读的文件。
 */
export async function setCacheRootDir(
  dir: string | null,
  moveExisting: boolean
): Promise<{ ok: boolean; message: string; restart: boolean; copied: number }> {
  const target = dir === null ? defaultCacheBase() : (dir ?? '').trim()
  if (!target || !isAbsolute(target)) return { ok: false, message: '请选择一个完整的目录路径', restart: false, copied: 0 }
  const current = cacheRoot()
  const config = readConfig()
  const nextConfigured = dir === null ? undefined : resolve(target)
  if (keyOf(current) === keyOf(target) && (config.cacheRoot?.trim() || undefined) === nextConfigured) {
    return { ok: true, message: '总缓存目录没有变化', restart: false, copied: 0 }
  }
  if (keyOf(current) !== keyOf(target) && (isUnder(target, current) || isUnder(current, target))) {
    return { ok: false, message: '新旧总缓存目录不能互相包含', restart: false, copied: 0 }
  }
  if (isAssetPath(target) || isUnder(assetRoot(), target)) {
    return { ok: false, message: '总缓存目录不能和资产目录重叠（清缓存时会误伤资产）', restart: false, copied: 0 }
  }
  try {
    await mkdir(target, { recursive: true })
    const probe = join(target, `.kb-write-probe-${process.pid}`)
    await writeFile(probe, 'ok')
    await unlink(probe)
  } catch (error) {
    return { ok: false, message: `这个目录写不进去：${error instanceof Error ? error.message : String(error)}`, restart: false, copied: 0 }
  }
  let copied = 0
  const cleanup: string[] = []
  if (moveExisting && keyOf(current) !== keyOf(target)) {
    // 现在在用的总缓存目录整个搬；旧版本留在 userData 里的几个目录按原来的子目录名对过去
    const pairs = [
      { from: current, to: target },
      ...legacyCacheDirs().map((pair) => ({
        from: pair.from,
        to: pair.label === '缓存' ? target : join(target, basename(pair.to))
      }))
    ].filter((pair, index, list) => list.findIndex((other) => keyOf(other.from) === keyOf(pair.from)) === index)
    for (const pair of pairs) {
      if (!existsSync(pair.from) || keyOf(pair.from) === keyOf(pair.to)) continue
      try {
        await cp(pair.from, pair.to, { recursive: true, force: false, errorOnExist: false })
        copied += 1
        cleanup.push(pair.from)
      } catch (error) {
        mainError('storage', '搬缓存到新目录失败（旧目录保留，不会删）', error, { from: pair.from, to: pair.to })
        return {
          ok: false,
          message: `复制缓存失败：${error instanceof Error ? error.message : String(error)}（什么都没改，旧缓存原样保留）`,
          restart: false,
          copied: 0
        }
      }
    }
  }
  writeConfig({
    ...config,
    cacheRoot: nextConfigured,
    cleanupAfterRestart: [...(config.cleanupAfterRestart ?? []), ...cleanup]
  })
  registerMediaRoot(target)
  mainLog('storage', 'info', '总缓存目录已更换（重启后生效）', { 旧: current, 新: target, 搬过去: copied, 待删旧目录: cleanup })
  return {
    ok: true,
    restart: true,
    copied,
    message: copied
      ? `已把现有缓存复制到「${target}」，重启后改用新目录（旧位置会在重启时删掉）`
      : `总缓存目录改为「${target}」，重启后生效（旧缓存留在原处，可在下面清理）`
  }
}

/**
 * 把旧位置（userData 里）的全局缓存搬进现在的总缓存目录。复制完旧目录等下次启动删。
 */
export async function migrateLegacyCache(): Promise<{ ok: boolean; message: string; copied: number }> {
  const pairs = legacyCacheDirs().filter((pair) => existsSync(pair.from))
  if (!pairs.length) return { ok: true, message: '旧位置没有缓存', copied: 0 }
  const cleanup: string[] = []
  for (const pair of pairs) {
    try {
      await cp(pair.from, pair.to, { recursive: true, force: false, errorOnExist: false })
      cleanup.push(pair.from)
    } catch (error) {
      mainError('storage', '搬旧位置缓存失败', error, { from: pair.from, to: pair.to })
      return { ok: false, message: `搬缓存失败：${error instanceof Error ? error.message : String(error)}`, copied: cleanup.length }
    }
  }
  const config = readConfig()
  writeConfig({ ...config, cleanupAfterRestart: [...(config.cleanupAfterRestart ?? []), ...cleanup] })
  mainLog('storage', 'info', '旧位置缓存已复制进总缓存目录', { 目录: pairs.map((pair) => pair.from), 总缓存目录: cacheRoot() })
  return { ok: true, copied: cleanup.length, message: `已复制到总缓存目录（${cacheRoot()}），旧位置会在下次启动时删掉` }
}

/**
 * 启动时删掉上次「搬过去」留下的旧缓存目录。
 *
 * 只删登记过的目录，而且再核对一遍：不是当前总缓存目录、不包含它、不在资产目录里。
 * 删不掉的（被占用）留着下次再试。
 */
async function cleanupMovedCaches(): Promise<void> {
  const config = readConfig()
  const list = config.cleanupAfterRestart ?? []
  if (!list.length) return
  const current = cacheRoot()
  const left: string[] = []
  for (const dir of list) {
    if (!dir || !isAbsolute(dir) || !existsSync(dir)) continue
    if (keyOf(dir) === keyOf(current) || isUnder(current, dir) || isUnder(dir, current) || isAssetPath(dir) || isUnder(assetRoot(), dir)) {
      mainLog('storage', 'warn', '待删的旧缓存目录和当前目录重叠，跳过不删', { dir, 当前: current })
      continue
    }
    try {
      await rm(dir, { recursive: true, force: true, maxRetries: 2 })
      mainLog('storage', 'info', '已删掉搬走后的旧缓存目录', { dir })
    } catch (error) {
      left.push(dir)
      mainLog('storage', 'warn', '旧缓存目录删不掉，下次启动再试', { dir, detail: error instanceof Error ? error.message : String(error) })
    }
  }
  writeConfig({ ...readConfig(), cleanupAfterRestart: left.length ? left : undefined })
}

function clearedMessage(label: string, removed: number, bytes: number): string {
  return removed
    ? `已清理「${label}」：${removed} 项，释放 ${Math.round((bytes / MB) * 10) / 10} MB`
    : `「${label}」里没有可清理的内容`
}

/**
 * 清理缓存。
 *
 * - scope=cache：清当前工程缓存的某个分类；id='*' 清全部分类
 * - scope=global：清一类全局缓存
 * - scope=asset：**永远拒绝**
 */
export async function clearStorage(scope: string, id: string): Promise<StorageClearResult> {
  if (scope === 'asset') {
    mainLog('storage', 'warn', '拒绝清理资产目录（资产只能手动删除）', { id })
    return { ok: false, removed: 0, bytes: 0, message: '资产不能在软件内删除，请到资产目录里手动删除' }
  }
  try {
    if (scope === 'cache') {
      const categories = id === '*' ? GENERATED_CATEGORIES : GENERATED_CATEGORIES.filter((item) => item.id === id)
      if (!categories.length) return { ok: false, removed: 0, bytes: 0, message: `未知分类：${id}` }
      let removed = 0
      let bytes = 0
      const base = projectCacheRoot()
      for (const item of categories) {
        const dir = join(base, item.folder)
        // 双保险：目录必须在工程缓存根下，且不在资产目录里
        if (!isUnder(dir, base) || isAssetPath(dir)) continue
        const result = await emptyDir(dir)
        removed += result.removed
        bytes += result.bytes
      }
      const label = id === '*' ? '当前工程缓存' : categories[0].label
      mainLog('storage', 'info', '清理工程缓存', { 分类: id, 删除条目: removed, 释放MB: Math.round(bytes / MB) })
      return { ok: true, removed, bytes, message: clearedMessage(label, removed, bytes) }
    }
    if (scope === 'global') {
      const spec = globalCaches().find((item) => item.id === id)
      if (!spec) return { ok: false, removed: 0, bytes: 0, message: `未知缓存：${id}` }
      if (id !== 'tempWork' && isAssetPath(spec.dir())) {
        return { ok: false, removed: 0, bytes: 0, message: '这个目录落在资产目录里，拒绝清理' }
      }
      const result = await spec.clear()
      mainLog('storage', 'info', '清理全局缓存', { 缓存: id, 删除条目: result.removed, 释放MB: Math.round(result.bytes / MB) })
      return { ok: true, removed: result.removed, bytes: result.bytes, message: clearedMessage(spec.label, result.removed, result.bytes) }
    }
    return { ok: false, removed: 0, bytes: 0, message: `未知范围：${scope}` }
  } catch (error) {
    mainError('storage', '清理缓存失败', error, { scope, id })
    return { ok: false, removed: 0, bytes: 0, message: error instanceof Error ? error.message : '清理失败' }
  }
}

/** 在文件管理器里打开某个目录（不存在就先建出来，免得打开一个报错窗口）。 */
export async function openStorageDir(scope: string, id?: string): Promise<{ ok: boolean; dir: string; message: string }> {
  let dir = ''
  if (scope === 'asset') dir = id && isGeneratedCategory(id) ? assetDir(id) : ensureDir(assetRoot())
  else if (scope === 'cache') dir = id && isGeneratedCategory(id) ? projectCacheDir(id) : ensureDir(projectCacheRoot())
  else if (scope === 'global' && id === 'cacheRoot') dir = ensureDir(cacheRoot())
  else if (scope === 'global') {
    const spec = globalCaches().find((item) => item.id === id)
    dir = spec ? (spec.id === 'tempWork' ? tempRoot() : ensureDir(spec.dir())) : ''
  }
  if (!dir) return { ok: false, dir: '', message: '找不到这个目录' }
  const error = await shell.openPath(dir)
  return error ? { ok: false, dir, message: error } : { ok: true, dir, message: '已打开' }
}

/**
 * 换资产目录。
 *
 * @param copyExisting 把旧资产目录里的东西复制过去（不删旧的 —— 资产只能用户自己删）
 */
export async function setAssetRootDir(
  dir: string,
  copyExisting: boolean
): Promise<{ ok: boolean; assetRoot: string; message: string }> {
  const target = (dir ?? '').trim()
  if (!target || !isAbsolute(target)) return { ok: false, assetRoot: assetRoot(), message: '请选择一个完整的目录路径' }
  const previous = assetRoot()
  if (keyOf(previous) === keyOf(target)) return { ok: true, assetRoot: previous, message: '资产目录没有变化' }
  if (isUnder(target, previous) || isUnder(previous, target)) {
    return { ok: false, assetRoot: previous, message: '新旧资产目录不能互相包含' }
  }
  try {
    await mkdir(target, { recursive: true })
  } catch (error) {
    return { ok: false, assetRoot: previous, message: error instanceof Error ? error.message : '目录建不出来' }
  }
  let copied = false
  if (copyExisting && existsSync(previous)) {
    try {
      await cp(previous, target, { recursive: true, force: false, errorOnExist: false })
      copied = true
    } catch (error) {
      mainError('storage', '复制旧资产到新目录失败', error, { from: previous, to: target })
      return { ok: false, assetRoot: previous, message: `复制旧资产失败：${error instanceof Error ? error.message : String(error)}` }
    }
  }
  writeConfig({ ...readConfig(), assetRoot: target })
  registerMediaRoot(target)
  mainLog('storage', 'info', '资产目录已更换', { 旧: previous, 新: target, 复制旧资产: copied })
  return {
    ok: true,
    assetRoot: target,
    message: copied ? '已更换资产目录，旧资产已复制过去（旧目录里的文件保留）' : '已更换资产目录（旧目录里的资产不会自动搬过来）'
  }
}

// ---------------------------------------------------------------------------
// 启动
// ---------------------------------------------------------------------------

/**
 * 旧版自定义动效（`userData\motion-docs`）一次性复制进资产目录。
 *
 * 旧版本里「保存」就是永久保存，搬进资产目录才符合原来的语义；复制而不是移动，
 * 旧目录原样保留，出了问题还能找回。做过一次就留一个标记文件，之后不再重复。
 */
async function migrateLegacyMotionDocs(): Promise<void> {
  const legacy = motionDocDir()
  if (!existsSync(legacy)) return
  const marker = join(legacy, '.migrated-to-assets')
  if (existsSync(marker)) return
  let names: string[] = []
  try {
    names = await readdir(legacy)
  } catch {
    return
  }
  let copied = 0
  for (const name of names) {
    if (!name.endsWith('.json')) continue
    try {
      const json = readFileSync(join(legacy, name), 'utf8')
      const kind = (JSON.parse(json) as { kind?: unknown }).kind
      const category: DocCategory = kind === 'sticker' ? 'sticker' : kind === 'motion' || !kind ? 'motion' : 'effect'
      const target = join(assetDir(category), name)
      if (existsSync(target)) continue
      await copyFile(join(legacy, name), target)
      copied += 1
    } catch (error) {
      mainLog('storage', 'warn', '旧版自定义动效迁移跳过一份', {
        name,
        detail: error instanceof Error ? error.message : String(error)
      })
    }
  }
  try {
    writeFileSync(marker, new Date().toISOString(), 'utf8')
  } catch (error) {
    // 标记写不上下次就再比对一遍，已存在的会跳过，不会重复复制
    mainLog('storage', 'warn', '迁移完成标记写不进去，下次启动会再比对一遍', {
      marker,
      detail: error instanceof Error ? error.message : String(error)
    })
  }
  if (copied) mainLog('storage', 'info', '旧版自定义动效已复制进资产目录', { 数量: copied, 目录: assetRoot() })
}

let initPromise: Promise<void> | null = null

export function initStorage(): Promise<void> {
  if (initPromise) return initPromise
  registerMediaRoot(ensureDir(assetRoot()))
  registerMediaRoot(ensureDir(cacheRoot()))
  initPromise = migrateLegacyMotionDocs()
    .catch((error) => mainError('storage', '迁移旧版自定义动效失败', error))
    .then(() => cleanupMovedCaches())
    .catch((error) => mainError('storage', '清理搬走的旧缓存失败', error))
  return initPromise
}

/** 等启动迁移跑完。读自定义文档之前要等它，否则升级后第一次启动会漏掉旧版动效。 */
export function storageReady(): Promise<void> {
  return initPromise ?? Promise.resolve()
}

registerDiagnosticsSection('缓存与资产', () =>
  [
    `当前工程目录：${activeProjectDir ?? '（未保存工程）'}`,
    `工程缓存根：${projectCacheRoot()}`,
    `总缓存目录：${cacheRoot()}（${cacheBaseInfo().source}${cacheBaseInfo().reason ? `：${cacheBaseInfo().reason}` : ''}）`,
    `资产目录：${assetRoot()}${readConfig().assetRoot ? '（用户指定）' : '（默认）'}`
  ].join('\n')
)
