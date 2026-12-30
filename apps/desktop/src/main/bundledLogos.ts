import { app } from 'electron'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import type { Project } from '@kb/project-schema'
import { projectFileRefs, rewriteMediaPaths } from '../shared/projectMediaPaths'

/** 随包的 AI 公司 logo 目录（resources/mg/assets/ailogos，@lobehub/icons MIT，见同目录 NOTICE.txt）：正式版在 resourcesPath，开发版在 app 目录 */
export function ailogosDir(): string | null {
  const parts = ['mg', 'assets', 'ailogos']
  const packaged = join(process.resourcesPath ?? '', ...parts)
  const dev = [join(app.getAppPath(), 'resources', ...parts), join(__dirname, '..', '..', 'resources', ...parts)]
  for (const dir of app.isPackaged ? [packaged, ...dev] : [...dev, packaged]) {
    if (dir && existsSync(join(dir, 'index.json'))) return dir
  }
  return null
}

/** 安装位置变化后，只为缺失的随包图标找同名文件。保留有效的自定义文件。 */
export function restoreBundledLogos(project: Project): Project {
  const moved: Record<string, string> = {}
  let dir: string | null | undefined
  for (const file of projectFileRefs(project)) {
    const name = /[\\/]mg[\\/]assets[\\/]ailogos[\\/]([a-z0-9-]+\.png)$/i.exec(file)?.[1]
    if (!name || existsSync(file)) continue
    if (dir === undefined) dir = ailogosDir()
    if (!dir) break
    const local = join(dir, name)
    if (existsSync(local)) moved[file] = local
  }
  return Object.keys(moved).length ? rewriteMediaPaths(project, moved) : project
}
