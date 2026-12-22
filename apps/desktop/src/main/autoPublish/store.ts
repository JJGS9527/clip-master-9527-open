/**
 * 自动发布任务的持久化：userData\auto-publish\jobs.json（先写临时文件再改名，写一半断电也不坏）。
 * 状态一变就推给所有窗口（发布窗口、主窗口），见 PUBLISH_STATE_CHANNEL。
 */
import { BrowserWindow } from 'electron'
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  PUBLISH_STATE_CHANNEL,
  isPublishPlatformId,
  type PublishBrowserKind,
  type PublishJob,
  type PublishLoginState,
  type PublishPlatformId,
  type PublishSettings,
  type PublishState,
  type PublishTarget
} from '../../shared/autoPublish'
import { DEFAULT_DOUYIN_AI_NOTE } from '../../shared/douyinCli'
import { mainError } from '../fileLog'
import { browserInfos, findBrowser } from './browser'
import { publishDir } from './dir'

export { publishDir }

const jobsFile = (): string => join(publishDir(), 'jobs.json')
const settingsFile = (): string => join(publishDir(), 'settings.json')

let settings: PublishSettings | null = null

const isKind = (v: unknown): v is PublishBrowserKind => v === 'edge' || v === 'chrome'

/** 发布设置（默认浏览器：装了 Edge 用 Edge —— Windows 自带；没有就 Chrome） */
export function publishSettings(): PublishSettings {
  if (settings) return settings
  let raw: Partial<PublishSettings> = {}
  try {
    if (existsSync(settingsFile())) raw = JSON.parse(readFileSync(settingsFile(), 'utf8')) as Partial<PublishSettings>
  } catch {
    raw = {}
  }
  const fallback: PublishBrowserKind = findBrowser('edge') ? 'edge' : 'chrome'
  const per: PublishSettings['platformBrowsers'] = {}
  for (const [id, kind] of Object.entries(raw.platformBrowsers ?? {})) if (isPublishPlatformId(id) && isKind(kind)) per[id] = kind
  settings = {
    browser: isKind(raw.browser) ? raw.browser : fallback,
    platformBrowsers: per,
    // 旧设置文件没有这两项：抖音走官方接口、带默认 AI 声明
    douyinMode: raw.douyinMode === 'web' || raw.douyinMode === 'desktop' ? raw.douyinMode : 'official',
    aiNote: typeof raw.aiNote === 'string' ? cleanAiNote(raw.aiNote) : DEFAULT_DOUYIN_AI_NOTE
  }
  return settings
}

const cleanAiNote = (text: string): string => text.replace(/\s+/g, ' ').trim().slice(0, 60)

export function setPublishSettings(patch: Partial<PublishSettings>): void {
  const next = { ...publishSettings() }
  if (isKind(patch.browser)) next.browser = patch.browser
  if (patch.platformBrowsers && typeof patch.platformBrowsers === 'object') {
    const per: PublishSettings['platformBrowsers'] = {}
    for (const [id, kind] of Object.entries(patch.platformBrowsers)) if (isPublishPlatformId(id) && isKind(kind)) per[id] = kind
    next.platformBrowsers = per
  }
  if (patch.douyinMode === 'official' || patch.douyinMode === 'web' || patch.douyinMode === 'desktop') next.douyinMode = patch.douyinMode
  if (typeof patch.aiNote === 'string') next.aiNote = cleanAiNote(patch.aiNote)
  settings = next
  try {
    writeFileSync(settingsFile(), JSON.stringify(next, null, 2), 'utf8')
  } catch (error) {
    mainError('autoPublish', '保存发布设置失败', error)
  }
  broadcast()
}

let jobs: PublishJob[] | null = null
let running: PublishState['running'] = null
const logins = new Map<PublishPlatformId, PublishLoginState>()

function sanitizeTarget(raw: unknown, desktop: boolean): PublishTarget | null {
  if (!raw || typeof raw !== 'object') return null
  const t = raw as PublishTarget
  if (!isPublishPlatformId(t.platform)) return null
  if (desktop && t.platform === 'douyin' && (t.status === 'running' || (t.status === 'pending' && t.desktopReview))) {
    return { ...t, status: 'needsUser', startedAt: t.startedAt ?? Date.now(), desktopReview: true, message: '上次抖音窗口任务中断，请先到抖音核对投稿结果' }
  }
  // 上次关软件时正在跑的：算没跑完，回到待发
  const status = t.status === 'running' ? 'pending' : t.status
  return { ...t, status: status ?? 'pending' }
}

function load(): PublishJob[] {
  if (jobs) return jobs
  try {
    const raw = existsSync(jobsFile()) ? (JSON.parse(readFileSync(jobsFile(), 'utf8')) as unknown) : []
    jobs = Array.isArray(raw)
      ? raw.flatMap((item): PublishJob[] => {
        if (!item || typeof item !== 'object' || typeof (item as PublishJob).id !== 'string') return []
        const job = item as PublishJob
        const targets = (Array.isArray(job.targets) ? job.targets : []).map(t => sanitizeTarget(t, job.douyinMode === 'desktop' || job.douyinMode === 'web')).filter((t): t is PublishTarget => Boolean(t))
        const dy = targets.find(t => t.platform === 'douyin')
        const douyinMode = job.douyinMode ?? (dy?.remote ? 'official' : publishSettings().douyinMode === 'web' ? 'web' : 'official')
        return [{ ...job, douyinMode, targets }]
      })
      : []
  } catch (error) {
    mainError('autoPublish', '读发布任务失败，按空列表开始', error)
    jobs = []
  }
  return jobs
}

function persist(): boolean {
  try {
    const file = jobsFile()
    writeFileSync(`${file}.tmp`, JSON.stringify(load(), null, 2), 'utf8')
    renameSync(`${file}.tmp`, file)
    return true
  } catch (error) {
    mainError('autoPublish', '保存发布任务失败', error)
    return false
  }
}

export function publishState(): PublishState {
  return { jobs: load(), running, logins: [...logins.values()], settings: publishSettings(), browsers: browserInfos() }
}

export function broadcast(): void {
  const state = publishState()
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) win.webContents.send(PUBLISH_STATE_CHANNEL, state)
  }
}

export function allJobs(): PublishJob[] {
  return load()
}

export function findJob(id: string): PublishJob | undefined {
  return load().find((job) => job.id === id)
}

export function putJob(job: PublishJob): void {
  const list = load()
  const index = list.findIndex((item) => item.id === job.id)
  if (index >= 0) list[index] = job
  else list.unshift(job)
  persist()
  broadcast()
}

/** 系列课一次入队，整批校验完成后才广播和唤醒调度器。 */
export function addCourses(batch: PublishJob[]): boolean {
  const before = load()
  jobs = [...batch].reverse().concat(before)
  if (!persist()) {
    jobs = before
    return false
  }
  broadcast()
  return true
}

export function removeJob(id: string): void {
  jobs = load().filter((job) => job.id !== id)
  persist()
  broadcast()
}

export function patchTarget(jobId: string, platform: PublishPlatformId, patch: Partial<PublishTarget>): boolean {
  const job = findJob(jobId)
  const target = job?.targets.find((item) => item.platform === platform)
  if (!job || !target) return false
  Object.assign(target, patch)
  const saved = persist()
  broadcast()
  return saved
}

export function setRunning(next: PublishState['running']): void {
  running = next
  broadcast()
}

export function setLogin(platform: PublishPlatformId, loggedIn: boolean | null): void {
  logins.set(platform, { platform, loggedIn, checkedAt: Date.now() })
  broadcast()
}
