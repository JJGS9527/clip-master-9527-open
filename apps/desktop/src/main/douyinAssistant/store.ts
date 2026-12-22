/**
 * 抖音助手自己的数据（和「自动发布」分开）：userData\douyin-assistant\ 下的 jobs.json（发布任务）、
 * comments.json（最近 30 份评论清单的发送记录）、settings.json。先写临时文件再改名，写一半断电也不坏。
 */
import { app } from 'electron'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { cleanDouyinOptions, isDouyinVisibility } from '../../shared/douyinCli'
import { DEFAULT_DA_SETTINGS, type DaCommentBatch, type DaPublishJob, type DaSettings } from '../../shared/douyinAssistant'
import { COMMENT_INTERVAL_MIN_SEC } from '../douyinCli/core/comments'
import { mainError } from '../fileLog'

export function daDir(): string {
  const dir = join(app.getPath('userData'), 'douyin-assistant')
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  return dir
}

function readJson<T>(name: string, fallback: T): T {
  try {
    const file = join(daDir(), name)
    return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as T) : fallback
  } catch (error) {
    mainError('douyinAssistant', `读 ${name} 失败，按空的开始`, error)
    return fallback
  }
}

function writeJson(name: string, value: unknown): void {
  try {
    const file = join(daDir(), name)
    writeFileSync(`${file}.tmp`, JSON.stringify(value, null, 2), 'utf8')
    renameSync(`${file}.tmp`, file)
  } catch (error) {
    mainError('douyinAssistant', `保存 ${name} 失败`, error)
  }
}

let onChange: (() => void) | null = null
/** 数据一变就调（ipc.ts 接上推给窗口） */
export function setDaChangeListener(fn: () => void): void {
  onChange = fn
}
const changed = (): void => onChange?.()

// ── 发布任务 ─────────────────────────────────────────────

let jobs: DaPublishJob[] | null = null

function loadJobs(): DaPublishJob[] {
  if (jobs) return jobs
  const raw = readJson<unknown>('jobs.json', [])
  jobs = (Array.isArray(raw) ? raw : []).flatMap((item): DaPublishJob[] => {
    if (!item || typeof item !== 'object' || typeof (item as DaPublishJob).id !== 'string') return []
    const job = item as DaPublishJob
    // 上次关软件时正在跑的：算没跑完，回到待发（已传的视频、可能已投的标记都在 remote 里，不会重复）
    return [{ ...job, options: cleanDouyinOptions(job.options), status: job.status === 'running' ? 'pending' : job.status }]
  })
  return jobs
}

export const allDaJobs = (): DaPublishJob[] => loadJobs()
export const findDaJob = (id: string): DaPublishJob | undefined => loadJobs().find((job) => job.id === id)

export function putDaJob(job: DaPublishJob): void {
  const list = loadJobs()
  const i = list.findIndex((item) => item.id === job.id)
  if (i >= 0) list[i] = job
  else list.unshift(job)
  // 只留最近 200 条
  if (list.length > 200) list.length = 200
  writeJson('jobs.json', list)
  changed()
}

export function patchDaJob(id: string, patch: Partial<DaPublishJob>): DaPublishJob | undefined {
  const job = findDaJob(id)
  if (!job) return undefined
  Object.assign(job, patch)
  writeJson('jobs.json', loadJobs())
  changed()
  return job
}

export function removeDaJob(id: string): void {
  jobs = loadJobs().filter((job) => job.id !== id)
  writeJson('jobs.json', jobs)
  changed()
}

// ── 评论清单 ─────────────────────────────────────────────

let batches: DaCommentBatch[] | null = null

function loadBatches(): DaCommentBatch[] {
  if (batches) return batches
  const raw = readJson<unknown>('comments.json', [])
  batches = (Array.isArray(raw) ? raw : []).filter((b): b is DaCommentBatch => Boolean(b) && typeof (b as DaCommentBatch).id === 'string')
  // 上次关软件时还在发的：停下（不自动接着发）
  for (const b of batches) {
    if (b.status === 'sending') {
      b.status = 'stopped'
      b.stopped = '软件关了，没发完的不会自动接着发'
      b.results = b.results.map((r) => (r.status === 'pending' || r.status === 'sending' ? { status: r.status === 'sending' ? 'unknown' : 'skipped', message: r.status === 'sending' ? '发送中软件关了：结果不确定，先到抖音里看' : '没发' } : r))
    }
  }
  return batches
}

export const allBatches = (): DaCommentBatch[] => loadBatches()
export const findBatch = (id: string): DaCommentBatch | undefined => loadBatches().find((b) => b.id === id)

export function putBatch(batch: DaCommentBatch): void {
  const list = loadBatches()
  const i = list.findIndex((b) => b.id === batch.id)
  if (i >= 0) list[i] = batch
  else list.unshift(batch)
  if (list.length > 30) list.length = 30
  writeJson('comments.json', list)
  changed()
}

// ── 设置 ────────────────────────────────────────────────

let settings: DaSettings | null = null

export function daSettings(): DaSettings {
  if (settings) return settings
  const raw = readJson<Partial<DaSettings>>('settings.json', {})
  settings = {
    aiNote: typeof raw.aiNote === 'string' ? raw.aiNote.replace(/\s+/g, ' ').trim().slice(0, 60) : DEFAULT_DA_SETTINGS.aiNote,
    commentIntervalSec: Math.max(COMMENT_INTERVAL_MIN_SEC, Math.min(600, Number(raw.commentIntervalSec) || DEFAULT_DA_SETTINGS.commentIntervalSec)),
    defaultVisibility: isDouyinVisibility(raw.defaultVisibility) ? raw.defaultVisibility : DEFAULT_DA_SETTINGS.defaultVisibility,
    allowDownload: raw.allowDownload !== false
  }
  return settings
}

export function setDaSettings(patch: Partial<DaSettings>): DaSettings {
  const next = { ...daSettings() }
  if (typeof patch.aiNote === 'string') next.aiNote = patch.aiNote.replace(/\s+/g, ' ').trim().slice(0, 60)
  if (patch.commentIntervalSec !== undefined) next.commentIntervalSec = Math.max(COMMENT_INTERVAL_MIN_SEC, Math.min(600, Number(patch.commentIntervalSec) || next.commentIntervalSec))
  if (isDouyinVisibility(patch.defaultVisibility)) next.defaultVisibility = patch.defaultVisibility
  if (typeof patch.allowDownload === 'boolean') next.allowDownload = patch.allowDownload
  settings = next
  writeJson('settings.json', next)
  changed()
  return next
}
