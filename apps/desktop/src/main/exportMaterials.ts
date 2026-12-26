import { randomUUID } from 'node:crypto'
import { readFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import type { WebContents } from 'electron'
import type { ManualUpload, UploadRequest } from '../shared/manualUpload'
import { finishedExport, writeCoverOutput } from './coverFiles'
import { saveExportCopy, timeKey } from './exportCopyFile'
import { runFfmpeg } from './ffmpeg'
import { tempWorkDir } from './paths'

let editor: WebContents | undefined

export function bindExportEditor(contents: WebContents): void {
  editor = contents
  contents.once('destroyed', () => { if (editor === contents) editor = undefined })
}

/** 没有设计稿时选用开头一组画面中的代表帧。显式跳过封面时不会来到这里。 */
async function frameCover(videoPath: string): Promise<string> {
  const dir = tempWorkDir('kb-upload-cover', randomUUID())
  try {
    const file = join(dir, 'cover.jpg')
    await runFfmpeg([
      '-y', '-i', videoPath, '-an', '-vf', "scale='min(1440,iw)':-2,thumbnail=15",
      '-frames:v', '1', '-q:v', '2', file
    ])
    const saved = await writeCoverOutput({
      target: { kind: 'sidecar', videoPath }, format: 'jpg', dataBase64: (await readFile(file)).toString('base64')
    })
    if (!saved.ok || !saved.path) throw new Error(saved.message)
    return saved.path
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => undefined)
  }
}

/** 只接受编辑器刚刚成功导出的真实文件，含单次指定的 outputDir。和账号台账、发布队列无关。 */
export async function prepareManualUpload(sender: WebContents, request: UploadRequest): Promise<ManualUpload> {
  if (!editor || sender !== editor) throw new Error('请从剪辑窗口获取导出资料')
  const output = finishedExport(request.videoPath)
  if (!output) throw new Error('成片已移动、更改或未导出完成')
  const title = request.title.trim()
  const description = request.description.trim()
  const videoPath = output.path
  const covers = request.cover === 'skip' ? [] : [...output.covers.values()].filter(c => timeKey(c.path))
  const result: ManualUpload = { title, description, videoPath, covers }
  if (request.cover === 'skip') result.coverNote = '封面已按要求跳过'
  else if (!covers.length && request.cover === 'frameIfMissing') {
    try {
      const path = await frameCover(videoPath)
      covers.push({ path, frame: true })
    } catch {
      result.coverNote = '封面未生成，可在上传时从成片选择一帧'
    }
  }
  if (!covers.length && !result.coverNote) result.coverNote = '本次没有导出封面'
  if (finishedExport(videoPath) !== output) throw new Error('成片已变化，请重新核对')
  try {
    result.copyPath = await saveExportCopy(videoPath, { title, description })
  } catch (error) {
    result.warning = '发布文案未写入文件，可直接复制本条回复。' + (error instanceof Error ? error.message : String(error))
  }
  return result
}
