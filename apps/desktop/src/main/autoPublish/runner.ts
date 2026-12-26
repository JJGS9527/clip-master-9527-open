/**
 * 自动发布的调度：每 20 秒看一次有没有到点的任务，一次只跑一个平台（同时开几个上传页既慢又容易被平台风控）。
 *
 * 软件得开着才会到点发；关着的时候错过的任务，下次启动后 12 小时以内的照发，超过 12 小时的标成「错过了」等用户决定。
 * 跑的时候挡住系统睡眠（powerSaveBlocker），跑完放开。
 */
import { powerSaveBlocker } from 'electron'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { browserFor, cleanTags, pickPublishCover, publishPlatform, type PublishJob, type PublishTarget } from '../../shared/autoPublish'
import { runDouyinOfficial } from './douyinOfficial'
import { runDouyinDesktop } from './douyinDesktop'
import { mainError, mainLog } from '../fileLog'
import { closeTab, connectTab, openTab } from './browser'
import { PageDriver, PublishAbort, PublishNeedsLogin, PublishNeedsUser, type CdpTransport } from './driver'
import { checkBlockers, platformScript } from './platforms'
import { allJobs, patchTarget, publishDir, publishSettings, setLogin, setRunning } from './store'

const TICK_MS = 20_000
const MISSED_MS = 12 * 3600_000

let timer: ReturnType<typeof setInterval> | null = null
let busy = false
let current: AbortController | null = null
let firstTick = true

function due(job: PublishJob, now: number): boolean {
  return job.scheduleAt === null || job.scheduleAt <= now
}

/** 下一个该跑的（任务按定时先后，同一任务按勾选顺序） */
function nextTarget(now: number): { job: PublishJob; target: PublishTarget } | null {
  const jobs = [...allJobs()].reverse().sort((a, b) => (a.scheduleAt ?? 0) - (b.scheduleAt ?? 0) || a.createdAt - b.createdAt)
  // 一个桌面端只有一份当前稿件。用户手动检查、取消或出现异常时先暂停后续桌面任务。
  const paused = new Set(jobs.filter(job => (job.douyinMode === 'desktop' || job.douyinMode === 'web') && job.targets.some(t =>
    t.platform === 'douyin' && t.startedAt && t.status !== 'pending' && t.status !== 'done')).map(job=>job.douyinMode))
  for (const job of jobs) {
    if (!due(job, now)) continue
    const target = job.targets.find(item => item.status === 'pending' &&
      !(item.platform === 'douyin' && paused.has(job.douyinMode)))
    if (target) return { job, target }
  }
  return null
}

/** 启动后第一次：错过太久的不自动发 */
function markMissed(now: number): void {
  for (const job of allJobs()) {
    if (job.scheduleAt === null || now - job.scheduleAt < MISSED_MS) continue
    for (const target of job.targets) {
      if (target.status !== 'pending') continue
      patchTarget(job.id, target.platform, {
        status: 'needsUser',
        message: `错过了定时（${new Date(job.scheduleAt).toLocaleString()}，当时软件没开）：要发的话点「立即发布」`
      })
    }
  }
}

/** 这个平台这次发的文案：平台单独写的优先，按平台的字数 / 话题上限收一下 */
function copyFor(job: PublishJob, target: PublishTarget): { copy: PublishJob['copy']; notes: string[] } {
  const meta = publishPlatform(target.platform)
  const base = target.copy ?? job.copy
  const notes: string[] = []
  let title = base.title.trim()
  if (meta.titleMax > 0 && [...title].length > meta.titleMax) {
    title = [...title].slice(0, meta.titleMax).join('')
    notes.push(`标题超过 ${meta.titleMax} 字，截成了「${title}」`)
  }
  const tags = cleanTags(base.tags, meta.tagMax)
  if (base.tags.length > tags.length && meta.tagMax > 0) notes.push(`话题最多 ${meta.tagMax} 个，多的没加`)
  // 没有标题框的平台（快手 / IG / X）：标题由脚本并进正文
  let description = base.description.trim()
  if (meta.titleMax === 0 && target.platform !== 'kuaishou' && title) description = description ? `${title}\n${description}` : title
  const tagChars = tags.reduce((sum, tag) => sum + tag.length + 2, 0)
  if ([...description].length + tagChars > meta.descMax) {
    description = [...description].slice(0, Math.max(0, meta.descMax - tagChars - 1)).join('')
    notes.push(`正文超过 ${meta.descMax} 字（含话题），截短了`)
  }
  return { copy: { title, description, tags }, notes }
}

async function runTarget(job: PublishJob, target: PublishTarget): Promise<void> {
  const meta = publishPlatform(target.platform)
  const controller = new AbortController()
  current = controller
  const blocker = powerSaveBlocker.start('prevent-app-suspension')
  const notes: string[] = []
  const step = (label: string): void => {
    steps.set(job.id, label)
    setRunning({ jobId: job.id, platform: target.platform, step: label })
  }
  patchTarget(job.id, target.platform, { status: 'running', message: '开始', startedAt: Date.now(), finishedAt: undefined, screenshot: undefined })
  // 抖音默认走官方接口（douyin-open-cli）：不开浏览器（见 douyinOfficial.ts）
  const mode = job.douyinMode ?? publishSettings().douyinMode
  if (target.platform === 'douyin') {
    try {
      if (mode === 'desktop' || mode === 'web') await runDouyinDesktop(job, target, controller.signal, step, mode === 'web')
      else await runDouyinOfficial(job, target, controller.signal, step)
    } finally {
      powerSaveBlocker.stop(blocker)
      if (current === controller) current = null
      steps.delete(job.id)
      setRunning(null)
    }
    return
  }
  const kind = browserFor(publishSettings(), target.platform)
  step(`打开${kind === 'edge' ? ' Edge' : ' Chrome'} 的上传页`)
  // 连接还没建起来时（浏览器没装 / 启动不了）driver 用一个已经关掉的空连接，失败处理走同一条路
  let cdp: CdpTransport = { send: () => Promise.reject(new Error('浏览器没连上')), closed: () => true, close: () => undefined }
  let tabId = ''
  let d = new PageDriver(cdp, controller.signal, step)
  try {
    if (!existsSync(job.videoPath)) throw new Error(`视频文件不在了：${job.videoPath}`)
    const prepared = copyFor(job, target)
    notes.push(...prepared.notes)
    const opened = await openTab(kind, 'about:blank')
    tabId = opened.tab.id
    cdp = await connectTab(opened.tab.webSocketDebuggerUrl as string)
    d = new PageDriver(cdp, controller.signal, step)
    await d.attach()
    await d.goto(meta.uploadUrl, 3500)
    const script = platformScript(target.platform)
    if (await script.loggedOut(d)) throw new PublishNeedsLogin(`${meta.name}还没登录（或登录过期了）`)
    setLogin(target.platform, true)
    await checkBlockers(d)
    const cover = meta.cover ? pickPublishCover(meta, job.covers) : null
    const result = await script.run({
      d,
      meta,
      video: job.videoPath,
      cover: cover && existsSync(cover) ? cover : null,
      copy: prepared.copy,
      autoSubmit: job.autoSubmit,
      note: (message) => notes.push(message)
    })
    const stopped = !job.autoSubmit
    patchTarget(job.id, target.platform, {
      status: stopped ? 'needsUser' : 'done',
      message: [result, ...notes].join('；'),
      finishedAt: Date.now()
    })
    mainLog('autoPublish', 'info', '平台发布结束', { job: job.id, platform: target.platform, result, notes })
    // 发完了标签页就关（登录还在浏览器的发布专用资料夹里）；停在发布前的留着给用户看
    if (!stopped && tabId) {
      const id = tabId
      setTimeout(() => void closeTab(kind, id), 4000)
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    const shot = error instanceof PublishAbort ? null : await d.screenshot(join(publishDir(), `fail-${target.platform}-${Date.now()}.png`))
    const status: PublishTarget['status'] =
      error instanceof PublishAbort ? 'canceled' : error instanceof PublishNeedsLogin ? 'needsLogin' : error instanceof PublishNeedsUser ? 'needsUser' : 'failed'
    if (status === 'needsLogin') setLogin(target.platform, false)
    patchTarget(job.id, target.platform, {
      status,
      message:
        status === 'needsLogin'
          ? `${message}：点这个平台的「登录」，在打开的 ${kind === 'edge' ? 'Edge' : 'Chrome'} 标签页里登录，登好后点「重试」`
          : [status === 'failed' ? `停在「${lastStep(job.id)}」：${message}` : message, ...notes].join('；'),
      ...(shot ? { screenshot: shot } : {}),
      finishedAt: Date.now()
    })
    if (status === 'failed') mainError('autoPublish', '平台发布失败', error, { job: job.id, platform: target.platform, screenshot: shot })
    else mainLog('autoPublish', 'info', '平台发布停下', { job: job.id, platform: target.platform, status, message })
  } finally {
    d.detach()
    powerSaveBlocker.stop(blocker)
    if (current === controller) current = null
    steps.delete(job.id)
    setRunning(null)
  }
}

const steps = new Map<string, string>()
function lastStep(jobId: string): string {
  return steps.get(jobId) ?? '开始'
}

async function tick(): Promise<void> {
  if (!timer || busy) return
  busy = true
  try {
    const now = Date.now()
    if (firstTick) {
      firstTick = false
      markMissed(now)
    }
    while (timer && !current?.signal.aborted) {
      const next = nextTarget(Date.now())
      if (!next) break
      await runTarget(next.job, next.target)
    }
  } catch (error) {
    mainError('autoPublish', '调度出错', error)
  } finally {
    busy = false
  }
}

export function startPublishScheduler(): void {
  if (timer) return
  firstTick = true
  timer = setInterval(() => void tick(), TICK_MS)
  // 启动后稍等一会儿再看第一次（别和主窗口抢启动）
  setTimeout(() => void tick(), 8000)
}

/** 有新任务 / 立即发布：马上看一次 */
export function kickScheduler(): void {
  if (timer) setTimeout(() => void tick(), 300)
}

export function cancelCurrentPublish(): boolean {
  if (!current) return false
  current.abort()
  return true
}

export function stopPublishScheduler(): void {
  if (timer) clearInterval(timer)
  timer = null
  current?.abort()
}
