import { app, dialog } from 'electron'
import { isAbsolute, join } from 'node:path'
import { mkdir, readdir, unlink, writeFile } from 'node:fs/promises'
import type { GsInfo } from '../../../../packages/project-schema/src/gsMotion'
import { readGsArchive } from './gsArchive'

const root = () => join(app.getPath('userData'), 'GSmotion')
const filters = [{ name: '剪辑高手 AI 剪辑风格', extensions: ['GSmotion'] }]
function address(key: string) {
  if (typeof key !== 'string' || !/^[a-z][a-z0-9.-]{2,79}@\d{1,6}\.\d{1,6}\.\d{1,6}$/.test(key)) throw Error('风格标识无效')
  return join(root(), 'gs-' + key + '.GSmotion')
}
export async function pickGs() {
  return (await dialog.showOpenDialog({ filters, properties: ['openFile'] })).filePaths[0] ?? null
}
export async function installGs(path: string): Promise<GsInfo> {
  if (typeof path !== 'string' || !isAbsolute(path) || !/\.gsmotion$/i.test(path)) throw Error('请选择 .GSmotion 文件')
  const { bytes, loaded: { key, manifest, digest } } = await readGsArchive(path)
  await mkdir(root(), { recursive: true })
  const dest = address(key)
  try { await writeFile(dest, bytes, { flag: 'wx' }) }
  catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'EEXIST') throw err
    if ((await loadGs(key)).digest !== digest) throw Error('此 id 和版本已存在且内容不同，请升级包版本或先移除旧包')
  }
  return { key, manifest, digest }
}
export async function loadGs(key: string, preview = false) {
  const { loaded } = await readGsArchive(address(key), preview)
  if (loaded.key !== key) throw Error('安装文件与风格标识不一致')
  return loaded
}
export async function listGs() {
  const items: GsInfo[] = [], errors: string[] = []
  await mkdir(root(), { recursive: true })
  for (const file of await readdir(root(), { withFileTypes: true })) {
    if (!file.isFile() || !file.name.startsWith('gs-') || !file.name.endsWith('.GSmotion')) continue
    try {
      const { key, manifest, digest } = await loadGs(file.name.slice(3, -9))
      items.push({ key, manifest, digest })
    } catch (err) { errors.push(file.name + ' · ' + String(err)) }
  }
  return { items: items.sort((a,b) => b.key.localeCompare(a.key, 'en', { numeric: true })), errors }
}
export async function exportGs(key: string) {
  const { bytes, loaded } = await readGsArchive(address(key))
  if (key !== loaded.key) throw Error('安装文件与风格标识不一致')
  const { filePath } = await dialog.showSaveDialog({ filters, defaultPath: 'gs-' + key + '.GSmotion' })
  if (!filePath) return false
  await writeFile(filePath, bytes, { flag: 'wx' })
  return true
}
export async function removeGs(key: string) {
  await unlink(address(key))
}
