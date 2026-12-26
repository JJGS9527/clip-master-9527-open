/**
 * 自动发布的 IPC：发布窗口和主窗口都走这里。
 *
 * 任务里的文件路径来自渲染进程：保存时逐个校验（文件在、扩展名是视频 / 图片），
 * 因为发布脚本会把这些文件交给网页上传 —— 不能让一个路径把磁盘上别的文件传出去。
 */
import { BrowserWindow, dialog, nativeImage, type WebContents } from 'electron'
import { randomUUID } from 'node:crypto'
import { existsSync, statSync } from 'node:fs'
import { readdir, stat } from 'node:fs/promises'
import { basename, dirname, extname, join } from 'node:path'
import {
  PUBLISH_PLATFORMS,
  browserFor,
  desktopCourse,
  isPublishPlatformId,
  publishCoverSuffix,
  publishPlatform,
  type PublishSettings,
  type PublishCopy,
  type PublishCoverRatio,
  type PublishJob,
  type PublishJobDraft,
  type PublishPlatformId,
  type PublishTarget,
  type PublishVideoCandidate
} from '../../shared/autoPublish'
import { cleanDouyinOptions } from '../../shared/douyinCli'
import { registerDouyinCliIpc } from '../douyinCli/ipc'
import { exportDirInfo } from '../exportDir'
import { mainLog } from '../fileLog'
import { handleLogged as registerHandler } from '../ipcLog'
import { registerMediaFiles } from '../paths'
import { cancelCurrentPublish, kickScheduler, startPublishScheduler, stopPublishScheduler } from './runner'
import { openTab } from './browser'
import { addCourses, allJobs, findJob, publishSettings, publishState, putJob, removeJob, setLogin, setPublishSettings } from './store'
import { checkDesktop, checkEdgeEntry, desktopTask } from './douyinDesktop'
import { closeAllPublishWindows, openControlWindow } from './windows'

const VIDEO_EXT = new Set(['.mp4', '.mov', '.webm', '.mkv', '.m4v'])
const IMAGE_EXT = new Set(['.png', '.jpg', '.jpeg', '.webp'])
const RATIOS: Array<{ id: PublishCoverRatio; value: number }> = [
  { id: '9:16', value: 9 / 16 },
  { id: '3:4', value: 3 / 4 },
  { id: '1:1', value: 1 },
  { id: '4:3', value: 4 / 3 },
  { id: '16:9', value: 16 / 9 }
]

function isFile(path: string, exts: Set<string>): boolean {
  try {
    return typeof path === 'string' && exts.has(extname(path).toLowerCase()) && existsSync(path) && statSync(path).isFile()
  } catch {
    return false
  }
}

/** 图片按像素算比例（误差 4% 以内才认） */
function imageRatio(path: string): PublishCoverRatio | null {
  try {
    const { width, height } = nativeImage.createFromPath(path).getSize()
    if (!width || !height) return null
    const r = width / height
    const best = RATIOS.reduce((a, b) => (Math.abs(Math.log(b.value / r)) < Math.abs(Math.log(a.value / r)) ? b : a))
    return Math.abs(Math.log(best.value / r)) < 0.04 ? best.id : null
  } catch {
    return null
  }
}

/** 视频旁边的同名封面：视频名.png（按像素认比例）、视频名-4x3.png（随视频导出的比例版本） */
function sidecarCovers(videoPath: string): PublishVideoCandidate['covers'] {
  const stem = join(dirname(videoPath), basename(videoPath, extname(videoPath)))
  const covers: PublishVideoCandidate['covers'] = {}
  for (const ext of ['.png', '.jpg']) {
    for (const ratio of RATIOS) {
      const path = `${stem}${publishCoverSuffix(ratio.id)}${ext}`
      if (!covers[ratio.id] && existsSync(path)) covers[ratio.id] = path
    }
    for (const path of [`${stem}${ext}`, `${stem}-封面${ext}`]) {
      if (!existsSync(path)) continue
      const ratio = imageRatio(path)
      if (ratio && !covers[ratio]) covers[ratio] = path
    }
  }
  // 宣传展示 的系列课把横竖版分目录存放，文件名与课程视频完全一致。
  if (basename(dirname(videoPath)) === '课程') {
    for (const [ratio, folder] of [['4:3', '4x3 横版'], ['3:4', '3x4 竖版']] as const) {
      const path = join(dirname(dirname(videoPath)), '课程封面', folder, basename(stem) + '.png')
      if (!covers[ratio] && isFile(path, IMAGE_EXT)) covers[ratio] = path
    }
  }
  registerMediaFiles(Object.values(covers).filter((item): item is string => Boolean(item)))
  return covers
}

async function candidate(path: string): Promise<PublishVideoCandidate | null> {
  try {
    const info = await stat(path)
    if (!info.isFile()) return null
    return { path, name: basename(path), size: info.size, modifiedAt: info.mtimeMs, covers: sidecarCovers(path) }
  } catch {
    return null
  }
}

/** 导出目录里最近的视频（最新的 30 个） */
async function recentVideos(): Promise<PublishVideoCandidate[]> {
  const dir = exportDirInfo().dir
  const names = await readdir(dir).catch(() => [] as string[])
  const list = (await Promise.all(names.filter((name) => VIDEO_EXT.has(extname(name).toLowerCase())).map((name) => candidate(join(dir, name))))).filter(
    (item): item is PublishVideoCandidate => Boolean(item)
  )
  return list.sort((a, b) => b.modifiedAt - a.modifiedAt).slice(0, 30)
}

function cleanCopy(raw: unknown): PublishCopy {
  const c = (raw && typeof raw === 'object' ? raw : {}) as Partial<PublishCopy>
  return {
    title: String(c.title ?? '').slice(0, 200),
    description: String(c.description ?? '').slice(0, 5000),
    tags: Array.isArray(c.tags) ? c.tags.map((tag) => String(tag).slice(0, 40)).slice(0, 40) : []
  }
}

function saveDraft(raw: PublishJobDraft, stageOnly = false): { ok: true; job: PublishJob } | { ok: false; message: string } {
  if (!raw || typeof raw !== 'object') return { ok: false, message: '任务内容不对' }
  if (!isFile(raw.videoPath, VIDEO_EXT)) return { ok: false, message: '视频文件不在了，或者不是视频（mp4 / mov / webm / mkv）' }
  const covers: PublishJob['covers'] = {}
  for (const ratio of RATIOS) {
    const path = raw.covers?.[ratio.id]
    if (path && isFile(path, IMAGE_EXT)) covers[ratio.id] = path
  }
  const platforms = (Array.isArray(raw.targets) ? raw.targets : []).filter((item) => isPublishPlatformId(item?.platform))
  if (!platforms.length) return { ok: false, message: '至少勾一个平台' }
  const scheduleAt = typeof raw.scheduleAt === 'number' && Number.isFinite(raw.scheduleAt) ? raw.scheduleAt : null
  const old = raw.id ? findJob(raw.id) : undefined
  if (raw.id && !old) return { ok: false, message: '原任务已删除，请新建任务' }
  if (old?.targets.some(t => t.status === 'running' || t.desktopReview)) return { ok: false, message: '请先停止任务或核对桌面投稿结果' }
  const mode = old?.douyinMode ?? publishSettings().douyinMode
  if (raw.douyinMode && raw.douyinMode !== mode) return { ok: false, message: '抖音通道已变化，请重新检查任务' }
  const desktop = (mode === 'desktop' || mode === 'web') && platforms.some(t => t.platform === 'douyin')
  const opts = raw.douyinDesktop
  if (desktop && (!opts || typeof opts.declareAi !== 'boolean' || !raw.douyin)) return { ok: false, message: '请检查抖音账号与发布设置' }
  const sameVideo = old?.videoPath === raw.videoPath
  const sameCovers = JSON.stringify(old?.covers ?? {}) === JSON.stringify(covers)
  /**
   * 抖音（官方接口）已经传上去的视频 / 封面：视频没换就留着（改文案后点发布不用再传一遍）；封面换了就重传封面。
   * 「可能已经投过稿」（submittedAt）的标记一直留着：防止改完文案又投一条重复的。
   */
  const carryRemote = (before: PublishTarget | undefined): Pick<PublishTarget, 'remote'> => {
    const remote = before?.remote
    if (!remote || !sameVideo) return {}
    const next = { ...remote }
    if (!sameCovers) {
      delete next.imageId
      delete next.coverFailed
    }
    return { remote: next }
  }
  const job: PublishJob = {
    id: old?.id ?? randomUUID(),
    createdAt: old?.createdAt ?? Date.now(),
    videoPath: raw.videoPath,
    covers,
    copy: cleanCopy(raw.copy),
    scheduleAt,
    autoSubmit: desktop ? raw.autoSubmit === true : raw.autoSubmit !== false,
    douyin: cleanDouyinOptions(raw.douyin),
    douyinMode: mode,
    ...(desktop && opts ? { douyinDesktop: {
      account: String(opts.account ?? '').trim().slice(0, 80),
      collection: String(opts.collection ?? '').trim().slice(0, 100),
      declareAi: opts.declareAi,
      episode: Number.isSafeInteger(opts.episode) && Number(opts.episode) > 0 ? opts.episode : undefined
    } } : {}),
    // 改任务：已经发掉的平台保留状态，其余回到待发
    targets: platforms.map((item) => {
      const before = old?.targets.find((t) => t.platform === item.platform)
      const keep = before && (before.status === 'done' || before.status === 'running')
      return keep
        ? { ...before, copy: item.copy ? cleanCopy(item.copy) : before.copy }
        : { platform: item.platform, status: 'pending' as const, ...(item.copy ? { copy: cleanCopy(item.copy) } : {}), ...carryRemote(before) }
    })
  }
  if (desktop) {
    const dy = job.targets.find(t => t.platform === 'douyin')
    if (dy && dy.status !== 'done') {
      try {
        if (mode === 'web' && job.autoSubmit && (!job.covers['4:3'] || !job.covers['3:4'])) throw new Error('网页直发需要横竖双封面')
        desktopTask(mode === 'web' ? {...job,autoSubmit:false} : job, dy, mode === 'web')
      } catch (err) { return { ok: false, message: err instanceof Error ? err.message : String(err) } }
      if (allJobs().some(j => j.id !== job.id && j.videoPath.toLowerCase() === job.videoPath.toLowerCase() &&
        j.targets.some(t => t.platform === 'douyin' && (t.status !== 'canceled' || t.desktopReview))))
        return { ok: false, message: '该视频已有抖音任务，请核对原任务，避免重复上传' }
    }
  }
  if (stageOnly) return { ok: true, job }
  putJob(job)
  mainLog('autoPublish', 'info', old ? '改了发布任务' : '新建发布任务', {
    id: job.id,
    平台: job.targets.map((t) => t.platform),
    定时: scheduleAt ? new Date(scheduleAt).toISOString() : '马上',
    自动点发布: job.autoSubmit
  })
  kickScheduler()
  return { ok: true, job }
}

function retry(id: string, platform?: PublishPlatformId): { ok: boolean; message: string } {
  const job = findJob(id)
  if (!job) return { ok: false, message: '任务不在了' }
  if (job.targets.some(t => (!platform || t.platform === platform) && t.desktopReview))
    return { ok: false, message: '请先到抖音内容管理核对这条作品' }
  for (const target of job.targets) {
    if (platform && target.platform !== platform) continue
    if (target.status === 'done' || target.status === 'running') continue
    target.status = 'pending'
    target.message = undefined
  }
  // 整个任务「立即发布」：不等定时；单个平台重试：定时还没到就照旧等定时（到点了马上跑）
  putJob({ ...job, scheduleAt: platform ? job.scheduleAt : null })
  kickScheduler()
  return { ok: true, message: '已排进队列' }
}

/**
 * 抖音（官方接口）任务上的两个按钮：
 * - publish：「只上传不发布」的任务，用户看过后点「发布」→ 用已传的视频投稿；
 * - resubmit：上次投稿结果不确定、列表里也没找到，用户确认没发出去后点「重新投稿」。
 * 定时还没到就照旧等定时。
 */
function douyinAct(id: string, action: 'publish' | 'resubmit' | 'verified' | 'notPosted'): { ok: boolean; message: string } {
  const job = findJob(id)
  const target = job?.targets.find((t) => t.platform === 'douyin')
  if (!job || !target) return { ok: false, message: '任务不在了' }
  if (target.status === 'running') return { ok: false, message: '正在发，等它停下' }
  if (target.status === 'done') return { ok: false, message: '这条已经发过了' }
  if ((job.douyinMode === 'desktop' || job.douyinMode === 'web') && (action === 'verified' || action === 'notPosted') && target.startedAt) {
    const done = action === 'verified'
    if (!done && !target.desktopReview) return { ok: false, message: '请在原任务中重试' }
    target.desktopReview = false
    target.status = done ? 'done' : 'pending'
    target.message = done ? '已手动核实发布' : '已确认未发布，重新排队'
    putJob({ ...job })
    kickScheduler()
    return { ok: true, message: target.message }
  }
  if (job.douyinMode !== 'official' || action === 'verified' || action === 'notPosted') return { ok: false, message: '通道不匹配' }
  if (action === 'publish' && !target.remote?.videoId) return { ok: false, message: '视频还没传上去：先点「重试」' }
  target.status = 'pending'
  target.message = undefined
  if (action === 'publish') target.confirmPublish = true
  else target.resubmit = true
  putJob({ ...job })
  kickScheduler()
  return { ok: true, message: action === 'publish' ? '已排进队列：用已经传上去的视频投稿' : '已排进队列：重新投稿' }
}

function saveCourses(drafts: PublishJobDraft[]): { ok: boolean; message: string } {
  if (!Array.isArray(drafts) || !drafts.length || drafts.length > 100) return { ok: false, message: '一次请选择 1 到 100 课' }
  const batch: PublishJob[] = []
  for (const draft of drafts) {
    if (!draft || draft.id || draft.douyinMode !== 'desktop' || draft.targets?.length !== 1 || draft.targets[0]?.platform !== 'douyin')
      return { ok: false, message: '批量导入仅用于新建抖音桌面任务' }
    const result = saveDraft(draft, true)
    if (!result.ok) return { ok: false, message: (draft.copy?.title || '系列课') + ' · ' + result.message }
    const job = result.job
    const course = desktopCourse(basename(job.videoPath))
    if (!course || !job.douyinDesktop?.collection || course.episode !== job.douyinDesktop.episode)
      return { ok: false, message: '系列课需要选择合集并核对文件名中的课号' }
    const previous = batch.at(-1)?.douyinDesktop?.episode
    if (previous && previous + 1 !== course.episode) return { ok: false, message: '课号重复或不连续，请重新选择' }
    batch.push(job)
  }
  if (!addCourses(batch)) return { ok: false, message: '保存队列失败，未启动上传' }
  kickScheduler()
  return { ok: true, message: '已按课号加入 ' + batch.length + ' 条桌面发布任务' }
}

let editor: WebContents | undefined
let enabled = false

function disablePublishing(): void {
  enabled = false
  stopPublishScheduler()
  closeAllPublishWindows()
}

export function attachPublishEditor(contents: WebContents): void {
  if (editor !== contents) disablePublishing()
  editor = contents
  contents.once('destroyed', () => {
    if (editor === contents) {
      editor = undefined
      disablePublishing()
    }
  })
}

export function registerAutoPublishIpc(): void {
  registerDouyinCliIpc()
  registerHandler('autoPublish:enable', (event, on: boolean) => {
    if (event.sender !== editor) throw new Error('请在编辑器设置中更改自动发布')
    if (on !== true) return disablePublishing()
    enabled = true
    startPublishScheduler()
  })
  const handleLogged: typeof registerHandler = (channel, handler) => registerHandler(channel, (event, ...args) => {
    if (!enabled) throw new Error('自动发布未开启，请手动上传')
    return handler(event, ...args)
  })
  handleLogged('autoPublish:open', () => {
    openControlWindow()
    return true
  })
  handleLogged('autoPublish:state', () => {
    const state = publishState()
    // 重启后发布窗口要显示任务里的封面缩略图：kb-media 的放行名单只活在内存里，这里补上
    registerMediaFiles(state.jobs.flatMap((job) => Object.values(job.covers).filter((path): path is string => Boolean(path) && existsSync(path as string))))
    return state
  })
  handleLogged('autoPublish:save', (_event, draft: PublishJobDraft) => saveDraft(draft))
  handleLogged('autoPublish:saveCourses', (_event, drafts: PublishJobDraft[]) => saveCourses(drafts))
  handleLogged('autoPublish:remove', (_event, id: unknown) => {
    if (typeof id === 'string' && !findJob(id)?.targets.some(t => t.status === 'running')) {
      removeJob(id)
      kickScheduler()
    }
    return publishState()
  })
  handleLogged('autoPublish:retry', (_event, id: unknown, platform: unknown) =>
    typeof id === 'string' ? retry(id, isPublishPlatformId(platform) ? platform : undefined) : { ok: false, message: '任务 id 不对' }
  )
  handleLogged('autoPublish:cancel', () => cancelCurrentPublish())
  handleLogged('autoPublish:douyinAct', (_event, id: unknown, action: unknown) =>
    typeof id === 'string' && (action === 'publish' || action === 'resubmit' || action === 'verified' || action === 'notPosted') ? douyinAct(id, action) : { ok: false, message: '参数不对' }
  )
  handleLogged('autoPublish:checkDesktop', () => checkDesktop())
  // 登录：在电脑上的 Edge / Chrome（发布专用资料夹）里开一个标签页到平台登录页，用户自己登
  handleLogged('autoPublish:login', async (_event, platform: unknown) => {
    if (!isPublishPlatformId(platform)) return { ok: false, message: '不认识的平台' }
    if (platform === 'douyin') {
      const mode = publishSettings().douyinMode
      if (mode === 'desktop') return checkDesktop()
      if (mode === 'web') return checkEdgeEntry()
      return { ok: false, message: '抖音官方接口请使用「扫码登录」' }
    }
    const kind = browserFor(publishSettings(), platform)
    try {
      await openTab(kind, publishPlatform(platform).loginUrl)
      // 登没登上要等下次发布时才知道（各平台判断方式不同），先标成「不确定」
      setLogin(platform, null)
      return { ok: true, message: `已在 ${kind === 'edge' ? 'Edge' : 'Chrome'} 里打开${publishPlatform(platform).name}的登录页：登好之后回来发布即可（登录会一直记着）` }
    } catch (error) {
      return { ok: false, message: error instanceof Error ? error.message : String(error) }
    }
  })
  handleLogged('autoPublish:settings', (_event, patch: unknown) => {
    if (patch && typeof patch === 'object') setPublishSettings(patch as Partial<PublishSettings>)
    return publishState()
  })
  handleLogged('autoPublish:videos', () => recentVideos())
  handleLogged('autoPublish:pickVideo', async (event, multi?: boolean) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    const options: Electron.OpenDialogOptions = {
      title: multi ? '按课号多选系列课视频' : '选要发布的视频',
      defaultPath: exportDirInfo().dir,
      properties: multi ? ['openFile', 'multiSelections'] : ['openFile'],
      filters: [{ name: '视频', extensions: [...VIDEO_EXT].map((ext) => ext.slice(1)) }]
    }
    const picked = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options)
    if (multi) {
      if (picked.canceled) return []
      const videos = await Promise.all(picked.filePaths.map(candidate))
      if (videos.some(v => !v)) return []
      return (videos as PublishVideoCandidate[]).sort((a, b) => (desktopCourse(a.name)?.episode ?? 0) - (desktopCourse(b.name)?.episode ?? 0))
    }
    if (picked.canceled || !picked.filePaths[0]) return null
    return candidate(picked.filePaths[0])
  })
  handleLogged('autoPublish:pickCover', async (event) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    const options: Electron.OpenDialogOptions = {
      title: '选封面图',
      properties: ['openFile'],
      filters: [{ name: '图片', extensions: [...IMAGE_EXT].map((ext) => ext.slice(1)) }]
    }
    const picked = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options)
    const path = picked.canceled ? '' : picked.filePaths[0]
    if (!path) return null
    registerMediaFiles([path])
    return { path, ratio: imageRatio(path) }
  })
  mainLog('autoPublish', 'info', '已注册发布接口，等待用户开启实验功能', { 平台: PUBLISH_PLATFORMS.map((item) => item.id) })
}

export { closeAllPublishWindows }
