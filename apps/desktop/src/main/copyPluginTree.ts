import { copyFileSync, mkdirSync, readdirSync, readlinkSync, statSync, symlinkSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

/** Electron 38 的 fs.cpSync 在 Windows 中文目标路径下可能静默漏文件。 */
export function copyPluginTree(source: string, target: string, include: (path: string) => boolean = () => true): void {
  mkdirSync(target, { recursive: true })
  for (const entry of readdirSync(source, { withFileTypes: true })) {
    const from = join(source, entry.name)
    if (!include(from)) continue
    const to = join(target, entry.name)
    if (entry.isDirectory()) copyPluginTree(from, to, include)
    else if (entry.isSymbolicLink()) {
      const link = resolve(dirname(from), readlinkSync(from))
      let type: 'file' | 'dir' = 'file'
      if (process.platform === 'win32' && statSync(from, { throwIfNoEntry: false })?.isDirectory()) type = 'dir'
      symlinkSync(link, to, type)
    } else if (entry.isFile()) copyFileSync(from, to)
    else throw new Error(`无法复制插件中的特殊文件：${from}`)
  }
}
