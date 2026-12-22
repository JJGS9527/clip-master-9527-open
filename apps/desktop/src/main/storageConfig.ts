import { randomUUID } from 'node:crypto'
import type { DirectoryConfig } from '../shared/storageDirectories'
import { readFileSync, writeFileSync, renameSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'
import { app } from 'electron'
import { mainError } from './fileLog'

/**
 * 「设置 → 缓存与资产」里能改的几个目录，存在 `userData\storage-settings.json`。
 *
 * 单独成一个文件：paths.ts（总缓存目录）和 storage.ts（资产目录）都要读它，
 * 而 storage.ts 依赖 paths.ts —— 放进任何一边都会成环。这里只依赖 electron 和日志。
 *
 * 设置文件本身**必须**留在 userData：它决定了缓存放哪，不能放进缓存目录里。
 */
export type StorageConfig = DirectoryConfig & {
  /** 用户单独选定的参考片目录，不参与素材库、导出或缓存搬迁。 */
  douyinReferenceDir?: string
  /**
   * 换总缓存目录时选了「把现有缓存搬过去」：复制在换的那一刻就做完了，
   * 旧目录要等**下次启动**再删 —— 当前进程里预览还开着旧位置的代理文件，Windows 下删不掉正在读的文件。
   */
  cleanupAfterRestart?: string[]
}

function configFile(): string {
  return join(app.getPath('userData'), 'storage-settings.json')
}

let configCache: StorageConfig | null = null

export function readStorageConfig(): StorageConfig {
  if (configCache) return configCache
  try {
    const raw = readFileSync(configFile(), 'utf8')
    const parsed = JSON.parse(raw) as StorageConfig
    configCache = parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    // 没有配置文件 = 全部用默认值，正常
    configCache = {}
  }
  return configCache
}

// 先在同一目录写好，再替换。MCP 批量设置必须落盘成功才更新内存，界面保留原来的本次会话兜底。
export function writeStorageConfig(next: StorageConfig, requirePersist = false): boolean {
  const target = configFile()
  const temp = target + '.' + randomUUID() + '.tmp'
  try {
    writeFileSync(temp, JSON.stringify(next, null, 2), { encoding: 'utf8', flag: 'wx' })
    renameSync(temp, target)
    configCache = next
    return true
  } catch (error) {
    try { unlinkSync(temp) } catch { /* 未建成临时文件 */ }
    if (!requirePersist) configCache = next
    mainError('storage', requirePersist ? '存储设置写盘失败，保留原设置' : '存储设置写盘失败，仅本次会话生效', error)
    return false
  }
}
