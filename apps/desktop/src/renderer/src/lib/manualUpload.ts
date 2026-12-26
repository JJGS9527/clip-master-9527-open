import type { Project } from '@kb/project-schema'
import type { ExportCopy, ManualUpload } from '../../../shared/manualUpload'
import { cleanPublishCopy, cleanPublishText } from '../../../shared/publishText'
import { isExperimentalOn } from './experimental'
import { exportAutoCoverSidecars } from './coverAuto'

export function readPublishCopies(args: Record<string, unknown>, ids: string[]): Map<string, ExportCopy> {
  const result = new Map<string, ExportCopy>()
  const title = String(args.publishTitle ?? '').trim()
  const description = String(args.publishDescription ?? '').trim()
  if ((title || description) && (ids.length !== 1 || args.publishCopies !== undefined)) {
    throw new Error('批量导出请按 timelineId 分别填写 publishCopies，不能把一份发布文案用于多条视频。')
  }
  const drafts = args.publishCopies ?? (title || description ? [{ timelineId: ids[0], title, description }] : [])
  if (!Array.isArray(drafts)) throw new Error('publishCopies 应为逐条填写的发布资料数组')
  for (const draft of drafts) {
    const id = draft?.timelineId
    if (!ids.includes(id) || result.has(id)) throw new Error('发布资料中的时间线不存在或重复')
    if (typeof draft.title !== 'string' || !draft.title.trim() || typeof draft.description !== 'string') {
      throw new Error('请填写发布标题和简介。')
    }
    const clean = cleanPublishCopy({ title: draft.title, description: draft.description })
    if ([...clean.title].length > 30 || clean.description.length > 1000) {
      throw new Error('请填写 1 至 30 字的发布标题和最多 1000 字的简介。')
    }
    result.set(id, clean)
  }
  return result
}

/** 模型漏填的部分只取当前时间线的可见内容，不用历史对话或其他视频的文案。 */
export function copyForTimeline(project: Project, id: string, draft?: ExportCopy): ExportCopy {
  const copy = draft && cleanPublishCopy(draft)
  if (copy?.title && copy.description) return copy
  const timeline = project.timelines.find(t => t.id === id)
  const name = cleanPublishText(timeline?.name ?? '') || cleanPublishText(project.name) || '剪辑作品'
  const title = copy?.title || [...name].slice(0, 30).join('')
  if (copy?.description) return { title, description: copy.description }
  const lines: string[] = []
  if (timeline) {
    const subtitles = new Map(project.assets.filter(a => a.kind === 'subtitle').map(a => [a.id, a.name]))
    const visible = new Set(timeline.tracks.filter(t => !t.fxHidden).map(t => t.id))
    const clips = timeline.clips.filter(c => !c.hidden && visible.has(c.trackId) && subtitles.has(c.assetId))
      .sort((a, b) => a.startFrame - b.startFrame)
    for (const clip of clips) {
      const line = cleanPublishText(subtitles.get(clip.assetId) ?? '').replace(/\s+/g, ' ')
      if (!line || line === title || lines.includes(line)) continue
      lines.push(line)
      if (lines.length === 3 || lines.join('').length >= 60) break
    }
  }
  const excerpt = [...lines.join('\n')]
  const description = excerpt.length ? excerpt.slice(0, 140).join('') + (excerpt.length > 140 ? '…' : '') : '《' + name.slice(0, 500) + '》'
  return { title, description }
}

export async function receiveIfEnabled(paths: string[]): Promise<unknown> {
  if (!paths.length || !isExperimentalOn('accountDesk')) return undefined
  try { return await window.desktop.accountDesk.exports(paths) }
  catch (e) { return { message: '成片已导出，账号管理未收录。' + String(e) } }
}

export async function prepareHandoff(
  project: Project, ids: string[], outputs: string[], copies: Map<string, ExportCopy>, skipCover: boolean
): Promise<{ manualUpload: ManualUpload[]; 封面?: string; accountDesk?: unknown }> {
  if (!outputs.length) return { manualUpload: [] }
  let coverNote = ''
  if (!skipCover) {
    try { coverNote = await exportAutoCoverSidecars(outputs) }
    catch { coverNote = '设计封面未能完整导出，请核对下列实际封面。' }
  }
  const manualUpload: ManualUpload[] = []
  for (const [i, videoPath] of outputs.entries()) {
    const id = ids[i]
    const copy = copyForTimeline(project, id, copies.get(id))
    try {
      manualUpload.push(await window.desktop.prepareManualUpload({
        ...copy, videoPath, cover: skipCover ? 'skip' : 'frameIfMissing'
      }))
    } catch (error) {
      manualUpload.push({ ...copy, videoPath, covers: [], coverNote: '未能核实封面地址', warning: String(error) })
    }
  }
  const accountDesk = await receiveIfEnabled(outputs)
  return { manualUpload, ...(coverNote ? { 封面: coverNote } : {}), ...(accountDesk !== undefined ? { accountDesk } : {}) }
}
