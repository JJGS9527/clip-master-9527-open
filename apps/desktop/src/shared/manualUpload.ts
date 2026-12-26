import { cleanPublishCopy, PUBLISH_TEXT_RULE } from './publishText'

/** 每一条真实导出对应一份可复制的本地资料。这里不包含账号或发布动作。 */
export type ExportCopy = { title: string; description: string }
export type UploadCover = { path: string; ratio?: string; frame?: boolean }
export type ManualUpload = ExportCopy & {
  videoPath: string
  covers: UploadCover[]
  copyPath?: string
  coverNote?: string
  warning?: string
}
export type UploadRequest = ExportCopy & {
  videoPath: string
  cover: 'skip' | 'existing' | 'frameIfMissing'
}
export const MANUAL_UPLOAD_INSTRUCTION =
  '成片交给用户手动上传。导出时按实际内容撰写 publishTitle 和 publishDescription。交付回复逐条列出 manualUpload 中的标题、简介、所有封面地址（带比例）和视频地址。' +
  PUBLISH_TEXT_RULE +
  '封面和视频地址使用返回的完整本地路径，每个值单独一行，可直接粘贴到文件选择框。没有封面要说明原因。禁止编造路径、自动上传、代发或把导出说成已发布。账号管理默认关闭，未启用时不能调用或绕过它。'

export function uploadFields(item: ManualUpload): Array<{ label: string; value: string }> {
  return fields(cleanPublishCopy(item))
}

function fields(item: ManualUpload): Array<{ label: string; value: string }> {
  return [
    { label: '标题', value: item.title },
    { label: '简介', value: item.description },
    ...item.covers.map(({ path, ratio, frame }) => ({
      label: frame ? '封面地址（成片截帧）' : ratio ? '封面地址（' + ratio + '）' : '封面地址',
      value: path
    })),
    { label: '视频地址', value: item.videoPath }
  ]
}

export function formatManualUploads(items: readonly ManualUpload[]): string {
  return formatFields(items.map(cleanPublishCopy))
}

function formatFields(items: readonly ManualUpload[]): string {
  return items.map((item, i) => [
    '手动发布资料' + (items.length > 1 ? ' · ' + (i + 1) + '/' + items.length : ''),
    ...fields(item).map(({ label, value }) => label + '\n' + value),
    item.coverNote, item.warning
  ].filter(Boolean).join('\n\n')).join('\n\n')
}

/** 只读本轮 export_video 的已落盘输出。中途取消只认已完成的部分，同路径重新导出用最后一份。 */
export function uploadsFromSteps(steps: readonly { role: string; name?: string; content: string }[]): ManualUpload[] {
  const videos = new Map<string, ManualUpload>()
  for (const step of steps) {
    if (step.role !== 'tool' || step.name !== 'export_video') continue
    try {
      const result = JSON.parse(step.content)
      if ((!result?.ok && !result?.canceled) || !Array.isArray(result.manualUpload)) continue
      const outputs = new Set(Array.isArray(result.outputs) ? result.outputs : [result.outputPath])
      for (const item of result.manualUpload as ManualUpload[]) {
        if (!item?.videoPath || !outputs.has(item.videoPath) || typeof item.title !== 'string' ||
            typeof item.description !== 'string' || !Array.isArray(item.covers) ||
            !item.covers.every(c => typeof c?.path === 'string' && c.path.length)) continue
        videos.set(item.videoPath, cleanPublishCopy(item))
      }
    } catch { /* 工具报错或旧版本结果没有可交付的文件 */ }
  }
  return [...videos.values()]
}

/** 历史气泡末尾可能是旧版带网址的原文。显示或整条复制时只保留一份新资料。 */
export function manualUploadSummary(reply: string, items: readonly ManualUpload[]): string {
  const body = reply.trimEnd()
  const original = formatFields(items)
  if (original && body.endsWith(original)) return body.slice(0, -original.length).trimEnd()
  const current = formatManualUploads(items)
  return current && body.endsWith(current) ? body.slice(0, -current.length).trimEnd() : reply
}

export function appendManualUploads(reply: string, items: readonly ManualUpload[]): string {
  if (!items.length) return reply
  const summary = manualUploadSummary(reply, items)
  return [summary.trimEnd(), formatManualUploads(items)].filter(Boolean).join('\n\n')
}
