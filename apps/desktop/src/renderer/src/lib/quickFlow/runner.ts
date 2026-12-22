/**
 * 快捷工作流的执行队列（主窗口里跑）：一批任务按顺序一条一条做，每条按节点顺序做。
 * - AI 步骤一条一条排队（AI 同一时间只能跑一轮，工具默认改当前时间线）；
 * - 每一步自动重试 1 次，还不行就把这条任务标失败、接着做下一条；全部做完可以「重跑失败的」（从失败那一步接着做）；
 * - 审核点：做完停下来等用户确认（可以改文稿、写意见让这一步重做）；
 * - 暂停：当前这一步做完就停；停止：掐掉正在跑的 AI 一轮；
 * - 进度存在本机（跟着工程），关软件重开后停在「暂停」，点继续从断点接着做。
 */
import type { QfBatch, QfFlow, QfNode, QfTask, QfTaskInput } from '../../../../shared/quickFlow'
import { NODE_SPECS } from '../../../../shared/quickFlow'
import { useEditor } from '../../store'
import { useAgent } from '../../store/agentStore'
import { useQuickFlow } from '../../store/quickFlowStore'
import { setForcedAutoApprove } from '../agentRun'
import { previewLog } from '@kb/preview-engine'
import { setFlowSource } from './quickFlowTools'
import { execNode, FlowStopped, type NodeOut } from './nodes'

let looping = false
let pauseAsked = false
let stopAsked = false
type Confirm = { text?: string; redo?: string }
const waiters = new Map<string, (c: Confirm) => void>()

export function projectKey(): string {
  return useEditor.getState().projectFilePath ?? '（未保存的工程）'
}

const touch = (): void => useQuickFlow.getState().touchBatch()
const batchNow = (): QfBatch | null => useQuickFlow.getState().batch

/**
 * 每做完一步存一次工程（工程有文件路径时）：进度里记的时间线、配音片段都在工程里，
 * 关软件重开后要从工程里找回它们才接得上。没保存过的工程不存（续跑时缺的东西会重做）。
 */
async function persistProject(): Promise<void> {
  if (!useEditor.getState().projectFilePath) return
  try {
    const { saveProject } = await import('../projectFile')
    await saveProject()
  } catch (error) {
    previewLog.log('quickFlow', 'warn', '做完一步存工程失败', { 原因: error instanceof Error ? error.message : String(error) })
  }
}

function freshTask(input: QfTaskInput, flow: QfFlow): QfTask {
  return { ...input, steps: Object.fromEntries(flow.nodes.map((n) => [n.id, { status: 'pending' as const }])), ctx: {}, status: 'pending' }
}

export function startBatch(flow: QfFlow, tasks: QfTaskInput[]): string | null {
  if (looping || batchNow()?.status === 'running') return '上一批还在跑'
  if (useAgent.getState().run.running) return 'AI 对话正在跑一轮，等它停了再开始'
  const on = tasks.filter((t) => t.enabled)
  if (!on.length) return '没有要跑的任务'
  const batch: QfBatch = {
    id: `qb-${Date.now().toString(36)}`,
    flow: JSON.parse(JSON.stringify(flow)) as QfFlow,
    tasks: on.map((t) => freshTask(t, flow)),
    status: 'running',
    startedAt: Date.now(),
    projectKey: projectKey()
  }
  useQuickFlow.getState().setBatch(batch)
  useQuickFlow.getState().setDraft(null)
  previewLog.log('quickFlow', 'info', '开始一批', { 工作流: flow.name, 条数: on.length })
  void loop()
  return null
}

export function resumeBatch(): string | null {
  const b = batchNow()
  if (!b) return '没有要继续的一批'
  if (b.projectKey !== projectKey()) return `这一批是在别的工程里开的（${b.projectKey}）：先打开那个工程`
  if (looping) {
    pauseAsked = false
    return null
  }
  b.status = 'running'
  touch()
  void loop()
  return null
}

export function pauseBatch(): void {
  const b = batchNow()
  if (!b || !looping) return
  pauseAsked = true
  b.status = 'pausing'
  touch()
}

export function stopBatch(): void {
  const b = batchNow()
  if (!b) return
  stopAsked = true
  // 正在跑的 AI 一轮掐掉；正在等确认的放掉
  if (useAgent.getState().run.running) useAgent.getState().stop()
  for (const [, resolve] of waiters) resolve({})
  waiters.clear()
  if (!looping) {
    b.status = 'stopped'
    b.endedAt = Date.now()
    touch()
  }
}

export function retryFailed(): string | null {
  const b = batchNow()
  if (!b) return '没有这一批'
  let n = 0
  for (const t of b.tasks) {
    if (t.status !== 'failed' && t.status !== 'stopped') continue
    t.status = 'pending'
    t.error = undefined
    for (const node of b.flow.nodes) {
      const st = t.steps[node.id]
      if (st && (st.status === 'failed' || st.status === 'running' || st.status === 'waiting')) t.steps[node.id] = { status: 'pending' }
    }
    n += 1
  }
  if (!n) return '没有失败的任务'
  return resumeBatch()
}

export function confirmStep(taskId: string, nodeId: string, c: Confirm): boolean {
  const key = `${taskId}:${nodeId}`
  const resolve = waiters.get(key)
  if (!resolve) return false
  waiters.delete(key)
  resolve(c)
  return true
}

/** 这一步做完要不要停下来等确认 */
function shouldStop(node: QfNode, firstTask: boolean): boolean {
  return node.checkpoint === 'all' || (node.checkpoint === 'first' && firstTask)
}

async function waitConfirm(task: QfTask, node: QfNode, out: NodeOut): Promise<Confirm> {
  task.steps[node.id] = { ...task.steps[node.id], status: 'waiting', message: out.message }
  task.status = 'waiting'
  task.ctx.review = out.review ?? { title: NODE_SPECS[node.kind].label, text: out.message }
  useQuickFlow.getState().setLocked(false)
  touch()
  void window.desktop.quickFlowOpen?.()
  const c = await new Promise<Confirm>((resolve) => waiters.set(`${task.id}:${node.id}`, resolve))
  task.ctx.review = undefined
  task.status = 'running'
  useQuickFlow.getState().setLocked(true)
  return c
}

async function runTask(batch: QfBatch, task: QfTask, index: number, total: number, firstTask: boolean): Promise<'done' | 'failed' | 'paused' | 'stopped'> {
  task.status = 'running'
  touch()
  // 视频翻新 / 转文章：tidy_transcript 用的原文跟着任务走（续跑时从进度里恢复）
  setFlowSource(task.ctx.sourceText ? { text: task.ctx.sourceText, title: task.name, ...(task.link ? { url: task.link } : {}) } : null)
  for (const node of batch.flow.nodes) {
    const step = (task.steps[node.id] ??= { status: 'pending' })
    if (!node.enabled) {
      step.status = 'skipped'
      continue
    }
    if (step.status === 'done' || step.status === 'skipped') continue
    let redo: string | undefined
    for (; ;) {
      batch.current = { taskId: task.id, nodeId: node.id }
      task.steps[node.id] = { status: 'running', startedAt: Date.now(), attempts: 0 }
      touch()
      let out: NodeOut | null = null
      let lastError = ''
      for (let attempt = 1; attempt <= 2 && !out; attempt += 1) {
        try {
          out = await execNode({ batch, flow: batch.flow, task, node, index, total, ...(redo ? { redo } : {}) })
        } catch (error) {
          if (error instanceof FlowStopped || stopAsked) return 'stopped'
          lastError = error instanceof Error ? error.message : String(error)
          task.steps[node.id] = { ...task.steps[node.id], attempts: attempt, message: `第 ${attempt} 次没做成：${lastError}` }
          previewLog.log('quickFlow', 'warn', '一步没做成', { 任务: task.name, 节点: NODE_SPECS[node.kind].label, 第几次: attempt, 原因: lastError })
          touch()
        }
      }
      if (!out) {
        task.steps[node.id] = { ...task.steps[node.id], status: 'failed', endedAt: Date.now(), message: lastError }
        task.status = 'failed'
        task.error = `${NODE_SPECS[node.kind].label}：${lastError}`
        touch()
        return 'failed'
      }
      task.steps[node.id] = { ...task.steps[node.id], status: out.skipped ? 'skipped' : 'done', endedAt: Date.now(), message: out.message }
      touch()
      await persistProject()
      if (stopAsked) return 'stopped'
      if (out.skipped || !NODE_SPECS[node.kind].checkpoint || !shouldStop(node, firstTask)) break
      const c = await waitConfirm(task, node, out)
      if (stopAsked) return 'stopped'
      if (typeof c.text === 'string' && c.text.trim() && (node.kind === 'script' || node.kind === 'article')) task.ctx.scriptText = c.text.trim()
      task.steps[node.id] = { ...task.steps[node.id], status: 'done' }
      if (!c.redo) break
      redo = c.redo
    }
    if (pauseAsked) return 'paused'
  }
  task.status = 'done'
  task.ctx.review = undefined
  touch()
  return 'done'
}

async function loop(): Promise<void> {
  if (looping) return
  looping = true
  pauseAsked = false
  stopAsked = false
  setForcedAutoApprove(true)
  useQuickFlow.getState().setLocked(true)
  const batch = batchNow()
  try {
    if (!batch) return
    batch.status = 'running'
    touch()
    const order = batch.tasks.filter((t) => t.enabled !== false)
    const first = order[0]?.id
    for (const [i, task] of order.entries()) {
      if (task.status === 'done' || task.status === 'failed') continue
      const r = await runTask(batch, task, i, order.length, task.id === first)
      if (r === 'paused') {
        task.status = 'pending'
        batch.status = 'paused'
        touch()
        return
      }
      if (r === 'stopped') {
        task.status = 'stopped'
        batch.status = 'stopped'
        batch.endedAt = Date.now()
        touch()
        return
      }
      if (pauseAsked) {
        batch.status = 'paused'
        touch()
        return
      }
    }
    batch.status = 'done'
    batch.endedAt = Date.now()
    batch.current = undefined
    const done = batch.tasks.filter((t) => t.status === 'done').length
    const failed = batch.tasks.filter((t) => t.status === 'failed').length
    useEditor.getState().setStatus(`快捷工作流「${batch.flow.name}」跑完了：成功 ${done} 条${failed ? `，失败 ${failed} 条` : ''}`)
    previewLog.log('quickFlow', 'info', '一批跑完', { 工作流: batch.flow.name, 成功: done, 失败: failed })
    touch()
  } catch (error) {
    previewLog.error('quickFlow', '执行队列出错', error)
    if (batch) {
      batch.status = 'paused'
      touch()
    }
  } finally {
    looping = false
    pauseAsked = false
    stopAsked = false
    setForcedAutoApprove(false)
    useQuickFlow.getState().setLocked(false)
    setFlowSource(null)
  }
}

export function isLooping(): boolean {
  return looping
}
