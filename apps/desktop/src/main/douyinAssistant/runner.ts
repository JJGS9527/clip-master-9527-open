/**
 * 抖音助手的发布调度（和「自动发布」的调度各跑各的）：每 20 秒看一次有没有到点的任务，一次只发一条。
 * 软件得开着才会到点发；关着时错过的，下次启动后 12 小时以内的照发，超过的标「等你处理」。
 * 发的时候挡住系统睡眠。真正的上传 / 投稿 / 核对见 main/douyinCli/core/publish.ts。
 */
import { powerSaveBlocker } from 'electron'
import { existsSync } from 'node:fs'
import { DOUYIN_VISIBILITY_LABEL } from '../../shared/douyinCli'
import type { DaPublishJob } from '../../shared/douyinAssistant'
import { mainError, mainLog } from '../fileLog'
import { DouyinFlowError, publishToDouyin } from '../douyinCli/core/publish'
import { douyinCli, installInfo, markLoggedOut } from '../douyinCli/service'
import { allDaJobs, patchDaJob } from './store'

const TICK_MS = 20_000
const MISSED_MS = 12 * 3600_000

let timer: ReturnType<typeof setInterval> | null = null
let busy = false
let firstTick = true
let current: { jobId: string; controller: AbortController } | null = null
let running: { jobId: string; step: string } | null = null
let onRunning: (() => void) | null = null

export function setDaRunningListener(fn: () => void): void {
  onRunning = fn
}

export function daRunning(): { jobId: string; step: string } | null {
  return running
}

const setRunning = (next: { jobId: string; step: string } | null): void => {
  running = next
  onRunning?.()
}

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

function nextJob(now: number): DaPublishJob | null {
  const due = allDaJobs()
    .filter((job) => job.status === 'pending' && (job.scheduleAt === null || job.scheduleAt <= now))
    .sort((a, b) => (a.scheduleAt ?? a.createdAt) - (b.scheduleAt ?? b.createdAt))
  return due[0] ?? null
}

function markMissed(now: number): void {
  for (const job of allDaJobs()) {
    if (job.status !== 'pending' || job.scheduleAt === null || now - job.scheduleAt < MISSED_MS) continue
    patchDaJob(job.id, { status: 'needsUser', message: `错过了定时（${new Date(job.scheduleAt).toLocaleString()}，当时软件没开）：要发的话点「重试」` })
  }
}

async function runJob(job: DaPublishJob): Promise<void> {
  const controller = new AbortController()
  current = { jobId: job.id, controller }
  const blocker = powerSaveBlocker.start('prevent-app-suspension')
  const step = (label: string): void => setRunning({ jobId: job.id, step: label })
  patchDaJob(job.id, { status: 'running', message: '开始', startedAt: Date.now(), finishedAt: undefined })
  step('准备')
  try {
    if (!existsSync(job.videoPath)) throw new Error(`视频文件不在了：${job.videoPath}`)
    if (!installInfo().installed) {
      patchDaJob(job.id, { status: 'needsLogin', message: '还没装抖音官方组件：到「账号」页安装并扫码登录', finishedAt: Date.now() })
      return
    }
    const out = await publishToDouyin(
      douyinCli(),
      {
        video: job.videoPath,
        cover: job.cover && existsSync(job.cover) ? job.cover : null,
        coverSec: job.options.coverSec,
        text: job.text,
        visibility: job.options.visibility,
        allowDownload: job.options.allowDownload,
        stopBeforePublish: job.uploadOnly && job.confirmPublish !== true,
        allowResubmit: job.resubmit === true,
        signal: controller.signal
      },
      job.remote ?? {},
      { step, saveRemote: (remote) => patchDaJob(job.id, { remote }), sleep }
    )
    const visibility = DOUYIN_VISIBILITY_LABEL[job.options.visibility]
    patchDaJob(job.id, {
      status: out.kind === 'uploaded' ? 'uploaded' : 'done',
      remote: out.remote,
      confirmPublish: false,
      resubmit: false,
      message: [out.message, out.url ? `作品：${out.url}` : '', `可见范围：${visibility}`, ...out.notes].filter(Boolean).join('；'),
      finishedAt: Date.now()
    })
    mainLog('douyinAssistant', 'info', '抖音发布结束', { job: job.id, 结果: out.kind, 作品: out.itemId, 核对到: out.remote.verified === true })
  } catch (error) {
    const flow = error instanceof DouyinFlowError ? error : null
    const message = error instanceof Error ? error.message : String(error)
    const status: DaPublishJob['status'] = flow ? (flow.kind === 'needsLogin' ? 'needsLogin' : flow.kind === 'unknown' ? 'needsUser' : flow.kind === 'canceled' ? 'canceled' : 'failed') : 'failed'
    if (status === 'needsLogin') markLoggedOut('登录过期了或权限不够')
    patchDaJob(job.id, { status, resubmit: false, message, finishedAt: Date.now() })
    if (status === 'failed') mainError('douyinAssistant', '抖音发布失败', error, { job: job.id, 错误码: flow?.code, LogID: flow?.logId })
    else mainLog('douyinAssistant', 'info', '抖音发布停下', { job: job.id, status, 错误码: flow?.code })
  } finally {
    powerSaveBlocker.stop(blocker)
    current = null
    setRunning(null)
  }
}

async function tick(): Promise<void> {
  if (busy) return
  busy = true
  try {
    if (firstTick) {
      firstTick = false
      markMissed(Date.now())
    }
    for (; ;) {
      const job = nextJob(Date.now())
      if (!job) break
      await runJob(job)
    }
  } catch (error) {
    mainError('douyinAssistant', '调度出错', error)
  } finally {
    busy = false
  }
}

export function startDaScheduler(): void {
  if (timer) return
  timer = setInterval(() => void tick(), TICK_MS)
  setTimeout(() => void tick(), 10_000)
}

export function kickDaScheduler(): void {
  setTimeout(() => void tick(), 300)
}

/** 停掉正在发的那条（已经在上传 / 投稿的写请求结果可能不确定，任务里会写清） */
export function cancelDaJob(jobId?: string): boolean {
  if (!current || (jobId && current.jobId !== jobId)) return false
  current.controller.abort()
  return true
}

export function stopDaScheduler(): void {
  if (timer) clearInterval(timer)
  timer = null
  current?.controller.abort()
}
