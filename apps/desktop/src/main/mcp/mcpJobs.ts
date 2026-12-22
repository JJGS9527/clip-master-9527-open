import { randomUUID } from 'node:crypto'
import type { McpCallToolResult, McpJobInfo } from '../../shared/mcp'

/**
 * 转到后台的长任务（MCP 工具调用跑太久时）。
 *
 * 2026-12-06 豆包实测：豆包电脑版（rmcp 客户端）一次工具调用最多等 60 秒，到点就报
 * 「TIMEOUT: tool call timed out after 60000 milliseconds」当成失败 —— 其实导出还在软件里跑，75 秒后成片就写好了。
 * 豆包三次导出全是这样，只能 sleep 之后自己去导出目录里翻文件。配音、渲染 MG、风格编排工具也常常要几分钟。
 *
 * 做法：调用超过设置里的「长任务转后台」秒数还没跑完，先回 { running: true, jobId }，工具接着在软件里跑；
 * 跑完的结果存在这里，客户端用 wait_job 取（主进程直接回，不进界面那边的执行队列）。跑完 30 分钟还没人取就丢掉。
 * 没超时就跑完的调用不留记录（照原样回结果）。
 */

export type McpJob = {
  id: string
  tool: string
  client?: string
  startedAt: number
  /** 转到后台的那一刻（之前客户端还在等原来那次调用，跑完就直接回给它） */
  detachedAt?: number
  progress?: string
  result?: McpCallToolResult
  finishedAt?: number
  waiters: Set<() => void>
}

/** 跑完的任务留多久等客户端来取 */
const KEEP_DONE_MS = 30 * 60_000
/** 最多留多少个（跑完的从最旧的丢） */
const MAX_JOBS = 50

const jobs = new Map<string, McpJob>()
let changed: () => void = () => undefined

/** 任务进出（转后台 / 跑完 / 丢掉）时通知服务层刷新设置页的状态 */
export function onJobsChange(listener: () => void): void {
  changed = listener
}

function prune(now = Date.now()): void {
  for (const [id, job] of jobs) {
    if (job.finishedAt !== undefined && now - job.finishedAt > KEEP_DONE_MS) jobs.delete(id)
  }
  if (jobs.size <= MAX_JOBS) return
  const done = [...jobs.values()].filter((job) => job.finishedAt !== undefined).sort((a, b) => (a.finishedAt ?? 0) - (b.finishedAt ?? 0))
  for (const job of done) {
    if (jobs.size <= MAX_JOBS) break
    jobs.delete(job.id)
  }
}

/** 一次工具调用开始时开一个（还不算后台任务，只是先记下进度；超时了才 detach） */
export function openJob(tool: string, client?: string): McpJob {
  return { id: randomUUID().slice(0, 8), tool, client, startedAt: Date.now(), waiters: new Set() }
}

export function jobProgress(job: McpJob, message: string): void {
  if (message) job.progress = message.slice(0, 200)
}

/** 超时了：登记成后台任务 */
export function detachJob(job: McpJob): void {
  prune()
  job.detachedAt = Date.now()
  jobs.set(job.id, job)
  changed()
}

/** 工具真的跑完了（转到后台的才会走到这里） */
export function finishJob(job: McpJob, result: McpCallToolResult): void {
  job.result = result
  job.finishedAt = Date.now()
  for (const wake of [...job.waiters]) wake()
  job.waiters.clear()
  changed()
}

export function findJob(id: string): McpJob | undefined {
  prune()
  return jobs.get(id)
}

/** 等这个任务跑完，最多等 ms 毫秒（客户端取消了就提前回）。返回时 job.result 有没有就是跑没跑完 */
export function waitForJob(job: McpJob, ms: number, signal: AbortSignal): Promise<void> {
  if (job.result || signal.aborted || ms <= 0) return Promise.resolve()
  return new Promise((resolve) => {
    const done = (): void => {
      clearTimeout(timer)
      job.waiters.delete(done)
      signal.removeEventListener('abort', done)
      resolve()
    }
    const timer = setTimeout(done, ms)
    job.waiters.add(done)
    signal.addEventListener('abort', done, { once: true })
  })
}

export function jobInfo(job: McpJob): McpJobInfo {
  return {
    id: job.id,
    tool: job.tool,
    startedAt: job.startedAt,
    done: job.result !== undefined,
    ...(job.result ? { ok: !job.result.isError } : {}),
    ...(job.progress ? { progress: job.progress } : {}),
    ...(job.client ? { client: job.client } : {})
  }
}

export function listJobs(): McpJobInfo[] {
  prune()
  return [...jobs.values()].sort((a, b) => b.startedAt - a.startedAt).map(jobInfo)
}

/** 给模型看的一行：「export_video 还在跑（已 75 秒，导出 1200/2241 帧）」 */
export function jobLine(job: McpJob, now = Date.now()): Record<string, unknown> {
  const sec = Math.round(((job.finishedAt ?? now) - job.startedAt) / 1000)
  return {
    jobId: job.id,
    工具: job.tool,
    状态: job.result ? (job.result.isError ? '跑完了（失败）' : '跑完了') : '还在跑',
    [job.result ? '用时秒' : '已运行秒']: sec,
    ...(job.progress && !job.result ? { 进度: job.progress } : {})
  }
}
