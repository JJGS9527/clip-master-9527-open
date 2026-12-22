import { app } from 'electron'
import { existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'

/** 自动发布的数据目录：userData\auto-publish（任务、设置、失败截图、浏览器的发布专用资料夹） */
export function publishDir(): string {
  const dir = join(app.getPath('userData'), 'auto-publish')
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  return dir
}
