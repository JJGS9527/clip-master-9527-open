/**
 * MG 场景的后台渲染：`render_mg_scene({ wait:false })` 排进后台就返回，模型接着写下一个场景、找素材、排包装；
 * `wait_mg_renders` 等它们全部做完，拿回每一条的结果（渲染完照样按 place 放上时间线、配好声音，和同步渲染一模一样）。
 *
 * ## 为什么不是「多开几个子 agent 去渲染」
 *
 * 渲染是显卡和截图管线的活，不是模型的活：子 agent 只是多几路模型请求，渲染一帧还是那么久。
 * 真正浪费的是**等**：以前每次 render_mg_scene 都把整个对话循环卡住半分钟到一分钟（2026-10-12 那支片子 22 次、合计 16 分钟），
 * 这段时间模型什么也干不了。放进后台以后，渲染和模型「写下一个场景」同时进行，16 分钟基本被模型的时间盖住。
 *
 * ## 为什么后台也是一个接一个渲染
 *
 * 主进程的渲染队列（main/mgScene.ts）同一时间只跑一个场景：几个 WebGL 场景同时抢一张显卡只会一起变慢。
 * 单个场景内部已经是 2 路并行截帧（实测比 1 路快 19%–28%，3 路不再变快）。
 */
import type { AgentToolResult } from './agentTools'

export type RenderJob = {
  id: number
  sceneId: string
  name: string
  startedAt: number
  finishedAt?: number
  result?: AgentToolResult
}

const jobs: RenderJob[] = []
const running = new Map<number, Promise<AgentToolResult>>()
let seq = 0

/** 还没取走结果的任务（排队中 / 渲染中 / 已完成但还没 wait） */
export function renderJobs(): RenderJob[] {
  return [...jobs]
}

export function pendingRenderCount(): number {
  return jobs.filter((job) => !job.finishedAt).length
}

/** 排进后台。run 就是同步那条路（renderScene），完成后结果留在任务上等 wait_mg_renders 来取 */
export function startRenderJob(sceneId: string, name: string, run: () => Promise<AgentToolResult>): RenderJob {
  seq += 1
  const job: RenderJob = { id: seq, sceneId, name, startedAt: Date.now() }
  jobs.push(job)
  const promise = run()
    .catch((error: unknown): AgentToolResult => ({ content: JSON.stringify({ ok: false, message: `后台渲染出错：${error instanceof Error ? error.message : String(error)}` }) }))
    .then((result) => {
      job.result = result
      job.finishedAt = Date.now()
      running.delete(job.id)
      return result
    })
  running.set(job.id, promise)
  return job
}

/**
 * 等后台渲染：全部做完（或到点）就返回已完成的那些（取走后从清单里删掉），没做完的照样在后台跑。
 * timeoutMs 到点时没完成的留在清单里，下次再 wait。
 */
export async function waitRenderJobs(timeoutMs: number, onTick?: (done: number, total: number) => void): Promise<{ finished: RenderJob[]; pending: RenderJob[] }> {
  const deadline = Date.now() + timeoutMs
  const total = jobs.length
  while (running.size && Date.now() < deadline) {
    onTick?.(jobs.filter((job) => job.finishedAt).length, total)
    const left = deadline - Date.now()
    await Promise.race([Promise.race([...running.values()]), new Promise((resolve) => setTimeout(resolve, Math.min(left, 15_000)))])
  }
  const finished = jobs.filter((job) => job.finishedAt)
  const pending = jobs.filter((job) => !job.finishedAt)
  jobs.splice(0, jobs.length, ...pending)
  return { finished, pending }
}
