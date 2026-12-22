import { app } from 'electron'
import { randomUUID } from 'node:crypto'
import { accessSync, constants, mkdirSync, realpathSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { normalizeProjectFilePath, projectSaveDefaultPath } from '../shared/projectFile'
import { readStorageConfig } from './storageConfig'
import { cacheRoot, defaultCacheBase } from './paths'

// 目录可能还没创建。用现有祖先的真实路径比较，防止通过符号链接、联接点重叠。
function nearest(dir: string): string {
  for (let p = dir; ; p = dirname(p)) {
    try {
      if (!statSync(p).isDirectory()) throw new Error('路径不是目录：' + p)
      return p
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'ENOENT' || dirname(p) === p) throw e
    }
  }
}

function canonical(dir: string): string {
  const full = resolve(dir)
  const parent = nearest(full)
  return resolve(realpathSync.native(parent), relative(parent, full))
}

function containsDirectory(parent: string, child: string): boolean {
  const rel = relative(parent, child)
  return !isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + sep)
}

export function insideDirectory(parent: string, child: string): boolean {
  if (containsDirectory(parent, child)) return true
  // 旧设定可能指向已拔出的盘，不能因此阻止改到可用目录。
  try { return containsDirectory(canonical(parent), canonical(child)) } catch { return false }
}

export function overlaps(a: string, b: string): boolean {
  return insideDirectory(a, b) || insideDirectory(b, a)
}

function managedCachePaths() {
  const config = readStorageConfig()
  return [cacheRoot(), config.cacheRoot || defaultCacheBase(), ...(config.cleanupAfterRestart ?? [])]
}

export function checkedPath(value: unknown, label: string): string {
  const raw = typeof value === 'string' ? value.trim() : ''
  if (!raw || !isAbsolute(raw) || /[\x00-\x1f]/.test(raw) ||
      (process.platform === 'win32' && (!/^(?:[a-z]:[\\/]|[\\/]{2}[^\\/?*]+[\\/][^\\/]+)/i.test(raw) ||
        /[<>:"|?*]|[. ](?:[\\/]|$)/.test(raw.replace(/^[a-z]:/i, ''))))) {
    throw new Error(label + '需要完整的绝对目录路径')
  }
  const dir = resolve(raw)
  const real = canonical(dir)
  const user = app.getPath('userData')
  if (dirname(real) === real || dirname(dir) === dir || overlaps(dir, user)) {
    throw new Error(label + '不能选整个磁盘，也不能与软件配置目录互相包含')
  }
  return dir
}

/** dryRun 只检查现有祖先的写权限。真正写设置或指定单次导出时再独占创建临时文件试写。 */
export function checkWritable(dir: string, dryRun: boolean): void {
  if (dryRun) {
    accessSync(nearest(dir), constants.W_OK)
    return
  }
  mkdirSync(dir, { recursive: true })
  const probe = join(dir, '.kb-probe-' + randomUUID())
  writeFileSync(probe, '', { flag: 'wx' })
  unlinkSync(probe)
}

export function singleExportDir(value: unknown): string {
  const dir = checkedPath(value, 'outputDir')
  if (managedCachePaths().some((p) => insideDirectory(p, dir))) throw new Error('单次导出目录不能放到总缓存或待清理目录里')
  checkWritable(dir, false)
  return dir
}

function safeProjectName(name: string): string {
  let stem = String(name || '').replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').trim().slice(0, 112).replace(/[. ]+$/, '')
  if (/^(?:con|prn|aux|nul|com\d|lpt\d)(?:\.|$)/i.test(stem)) stem = '_' + stem
  return stem || '未命名工程'
}

/** 已经有绝对路径的工程仍然在原位置另存。未设置目录时保留系统原行为。 */
export function suggestedProjectPath(suggested: string | undefined, name: string): string {
  const root = readStorageConfig().projectDir
  const old = projectSaveDefaultPath(suggested, name)
  if (!root || isAbsolute(old)) return old
  return join(root, normalizeProjectFilePath(safeProjectName(name)))
}

/** 每个新工程独享工程缓存。同名时独占创建带序号的子目录，避免并发覆盖。 */
export function firstProjectPath(name: string): string | null {
  const configured = readStorageConfig().projectDir
  if (!configured) return null
  const root = checkedPath(configured, '工程目录')
  const caches = managedCachePaths()
  if (caches.some((p) => insideDirectory(p, root))) throw new Error('工程目录不能放到总缓存或待清理目录里')
  mkdirSync(root, { recursive: true })
  const stem = safeProjectName(name)
  for (let i = 1; i <= 10000; i++) {
    const folder = join(root, i === 1 ? stem : stem + '-' + i)
    if (caches.some((p) => containsDirectory(folder, p))) continue
    try {
      mkdirSync(folder)
      return join(folder, normalizeProjectFilePath(basename(folder)))
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e
    }
  }
  throw new Error('同名工程过多，请明确指定 path')
}
