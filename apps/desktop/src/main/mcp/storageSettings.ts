import { relative } from 'node:path'
import { DIRECTORY_KEYS, DIRECTORY_LABELS, type DirectoryConfig, type DirectoryKey } from '../../shared/storageDirectories'
import { checkedPath, checkWritable, insideDirectory, overlaps } from '../directoryPaths'
import { defaultExportDir, exportDirInfo } from '../exportDir'
import { freeMusicDirectory } from '../freeMusic'
import { freeSfxDirectory } from '../freeSfx'
import { cacheBaseInfo, defaultCacheBase, registerMediaRoot, tempRoot } from '../paths'
import { activeProjectDirectory, assetRoot, defaultAssetRoot, pendingCacheRoot, projectCacheRoot, unsavedProjectCacheRoot } from '../storage'
import { readStorageConfig, writeStorageConfig } from '../storageConfig'

const libraries = { freeMusicDir: freeMusicDirectory, freeSfxDir: freeSfxDirectory }
const known = (key: unknown): key is DirectoryKey => typeof key === 'string' && Object.hasOwn(DIRECTORY_LABELS, key)
const isLibrary = (key: DirectoryKey): key is keyof typeof libraries => key === 'freeMusicDir' || key === 'freeSfxDir'

function defaults() {
  return {
    exportDir: defaultExportDir(), projectDir: null, cacheRoot: defaultCacheBase(), assetRoot: defaultAssetRoot(),
    freeMusicDir: freeMusicDirectory.locate('')?.dir ?? null,
    freeSfxDir: freeSfxDirectory.locate('')?.dir ?? null
  }
}

function configured(config: DirectoryConfig) {
  return Object.fromEntries(DIRECTORY_KEYS.map((key) => [key, config[key] || null]))
}

export function getStorageSettings() {
  const config = readStorageConfig()
  const base = cacheBaseInfo()
  const nextCacheRoot = pendingCacheRoot(config.cacheRoot || '', base) || null
  const fallback = defaults()
  const out = exportDirInfo(true)
  const music = freeMusicDirectory.locate()
  const sfx = freeSfxDirectory.locate()
  return {
    ok: true,
    current: {
      exportDir: out.dir, projectDir: config.projectDir || null, cacheRoot: base.dir,
      assetRoot: assetRoot(),
      freeMusicDir: music?.dir ?? null, freeSfxDir: sfx?.dir ?? null
    },
    configured: configured(config),
    defaults: fallback,
    sources: {
      cacheRoot: base.source, exportDir: out.source,
      freeMusicDir: music?.source ?? 'missing', freeSfxDir: sfx?.source ?? 'missing'
    },
    warnings: [
      base.reason, out.reason,
      config.freeMusicDir && music?.source !== 'custom' ? '音乐库位置被环境变量覆盖或不可用，请看 current' : null,
      config.freeSfxDir && sfx?.source !== 'custom' ? '音效库位置被环境变量覆盖或不可用，请看 current' : null
    ].filter(Boolean),
    activeProjectDir: activeProjectDirectory(),
    projectCache: projectCacheRoot(),
    unsavedProjectCache: unsavedProjectCacheRoot(),
    tempDir: tempRoot(),
    pendingCacheRoot: nextCacheRoot,
    restartRequired: !!nextCacheRoot,
    note: 'current 为现用目录，configured 为持久设置。null 沿用默认规则。未指定工程根目录时首次 save_project 仍需 path。总缓存更改须重启，已保存工程的缓存仍跟随工程。'
  }
}

/** 只变更位置，不迁移、不清空、不重启。先检查整批目标，再一次落盘。 */
export function setStorageSettings(args: Record<string, unknown>) {
  const before = readStorageConfig()
  const next = { ...before }
  const touched = new Set<DirectoryKey>()
  if ('dryRun' in args && typeof args.dryRun !== 'boolean') throw new Error('dryRun 应为布尔值')
  const dryRun = args.dryRun === true
  const reset = args.reset === undefined ? [] : args.reset
  if (!Array.isArray(reset)) throw new Error('reset 应为目录字段名数组')
  for (const key of reset) {
    if (!known(key) || Object.hasOwn(args, key)) throw new Error('reset 中包含未知或同时指定的字段：' + String(key))
    delete next[key]
    touched.add(key)
  }
  for (const [key, value] of Object.entries(args)) {
    if (key === 'reset' || key === 'dryRun') continue
    if (!known(key)) throw new Error('未知的目录设置：' + key)
    const dir = checkedPath(value, DIRECTORY_LABELS[key])
    next[key] = isLibrary(key) ? checkedPath(libraries[key].resolveCatalog(dir), key) : dir
    touched.add(key)
  }
  if (!touched.size) throw new Error('至少指定一个目录或 reset。只读查询请用 get_storage_settings')
  const changed = Array.from(touched).filter((key) => next[key] !== before[key])
  const base = cacheBaseInfo()
  const fallback = defaults()
  const cache = next.cacheRoot || fallback.cacheRoot
  const asset = next.assetRoot || fallback.assetRoot
  // 工程、导出根目录允许在总缓存的上层，如 工作区/缓存；各类库须与缓存完全分开。
  const folders = { ...fallback, ...next, cacheRoot: cache, assetRoot: asset }
  const targets = new Set<string>()
  const distinct = (a: string, b: string) => relative(a, b) !== '' && overlaps(a, b)
  if (changed.includes('cacheRoot') && distinct(cache, base.dir)) throw new Error('新旧总缓存目录不能互相包含')
  if (changed.includes('assetRoot') && distinct(asset, before.assetRoot || fallback.assetRoot)) throw new Error('新旧资产目录不能互相包含')
  for (const key of DIRECTORY_KEYS) {
    const dir = folders[key]
    if (!dir) continue
    if (touched.has(key)) {
      if ((before.cleanupAfterRestart ?? []).some((old) => overlaps(dir, old))) {
        throw new Error(DIRECTORY_LABELS[key] + '与待清理的旧缓存重叠')
      }
      if (!isLibrary(key) && next[key]) targets.add(dir)
    }
    if (key === 'cacheRoot' || (!touched.has('cacheRoot') && !touched.has(key))) continue
    const conflicts = key === 'projectDir' || key === 'exportDir' ? insideDirectory : overlaps
    if (conflicts(cache, dir) || (touched.has(key) && conflicts(base.dir, dir))) {
      throw new Error(DIRECTORY_LABELS[key] + '不能与当前或计划使用的总缓存目录重叠')
    }
  }
  for (const dir of targets) checkWritable(dir, true)
  const pending = pendingCacheRoot(next.cacheRoot || '', base) || null
  if (dryRun) return {
    ok: true, dryRun: true, changed, proposed: configured(next),
    pendingCacheRoot: pending, restartRequired: !!pending, message: '只检查路径及现有父目录，未创建目录或写入设置。'
  }
  if (changed.length) {
    for (const dir of targets) checkWritable(dir, false)
    if (!writeStorageConfig(next, true)) throw new Error('保存失败，已保留原设置')
    if (changed.includes('assetRoot')) registerMediaRoot(asset)
  }
  return { ...getStorageSettings(), changed, dryRun: false,
    message: !changed.length ? '目录设置没有变化' : pending ? '设置已保存。总缓存需要重启软件后才能切换。' : '目录设置已保存，已有文件留在原位。' }
}
