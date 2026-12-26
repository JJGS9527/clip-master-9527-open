import { createHash, randomUUID } from 'node:crypto'
import { createReadStream, existsSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs'
import { basename, extname, isAbsolute } from 'node:path'
import type { ExportCopy } from '../shared/manualUpload'

export const videoExt = /^\.(mp4|mov|mkv|webm|m4v)$/i
export const timeKey = (file: string): string => {
  const s = statSync(file, { throwIfNoEntry: false })
  return s?.isFile() && s.size ? [s.size, s.mtimeMs, s.ctimeMs, s.ino].join('/') : ''
}
export async function digest(path: string, pattern: RegExp): Promise<string> {
  if (!isAbsolute(path) || !pattern.test(extname(path))) throw new Error('不支持的文件类型')
  const stamp = timeKey(path)
  if (!stamp) throw new Error('文件不存在或为空，请检查 ' + basename(path))
  const h = createHash('sha256')
  // 长视频仍做完整内容校验，用较大读取块减少跨磁盘的读请求次数。
  for await (const chunk of createReadStream(path, { highWaterMark: 1024 * 1024 })) h.update(chunk)
  if (timeKey(path) !== stamp) throw new Error('文件正在写入，请稍后刷新')
  return h.digest('hex')
}

// 只写入导出目录旁的同名资料，原视频被替换时不会误读旧文案。
export async function saveExportCopy(path: string, copy: ExportCopy): Promise<string> {
  const title = copy.title.trim()
  const description = copy.description.trim()
  if (!title || description.length > 1000) throw new Error('请填写发布标题，简介最多 1000 字')
  if ([...title].length > 30) throw new Error('发布标题上限为 30 字')
  const hash = await digest(path, videoExt)
  const file = path.slice(0, -extname(path).length) + '.publish.json'
  if (existsSync(file) && (statSync(file).size > 32_768 ||
    JSON.parse(readFileSync(file, 'utf8')).format !== 'kb-publish-copy/1')) throw new Error('已有其他同名资料，未覆盖')
  const tmp = file + '.' + randomUUID() + '.tmp'
  writeFileSync(tmp, JSON.stringify({ format: 'kb-publish-copy/1', hash, title, description }, null, 2), { flag: 'wx' })
  renameSync(tmp, file)
  return file
}
