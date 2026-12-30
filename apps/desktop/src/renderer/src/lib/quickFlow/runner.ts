/**
 * 快捷工作流的执行队列（主窗口里跑）：一批任务按顺序一条一条做，每条按节点顺序做。
 * - 各行按顺序执行，AI 任务绑定各自的对话和时间线；
 * - 每一步自动重试 1 次，还不行就把这条任务标失败、接着做下一条；全部做完可以「重跑失败的」（从失败那一步接着做）；
 * - 审核点：做完停下来等用户确认（可以改文稿、写意见让这一步重做）；
 * - 暂停：当前这一步做完就停；停止：掐掉正在跑的 AI 一轮；
 * - 进度存在本机（跟着工程），关软件重开后停在「暂停」，点继续从断点接着做。
 */
import type { QfBatch, QfFlow, QfNode, QfTask, QfTaskInput } from '../../../../shared/quickFlow'
import { NODE_SPECS } from '../../../../shared/quickFlow'
import { rowProblems } from '../../../../shared/quickFlowRows'
import { useEditor } from '../../store'
import { useQuickFlow } from '../../store/quickFlowStore'
import { previewLog } from '@kb/preview-engine'
import { releaseFlowData, setFlowSource } from './quickFlowTools'
import { execNode, FlowStopped, type NodeOut } from './nodes'

const sessionId = crypto.randomUUID()
let looping = false
let pauseAsked = false
let stopAsked = false
let batchAbort: AbortController | undefined
type Confirm = { text?: string; redo?: string }
const waiters = new Map<string, (c: Confirm) => void>()

export function projectKey(st = useEditor.getState()): string {
  return st.projectFilePath ?? `未保存工程-${sessionId}-${st.projectEpoch}`
}

const touch = (): void => useQuickFlow.getState().touchBatch()
const batchNow = (): QfBatch | null => useQuickFlow.getState().batch

/**
 * 每做完一步存一次工程（工程有文件路径时）：进度里记的时间线、配音片段都在工程里，
 * 关软件重开后要从工程里找回它们才接得上。没保存过的工程不存（续跑时缺的东西会重做）。
 */
async function persistProject(epoch: number): Promise<void> {
  if (!useEditor.getState().projectFilePath) return
  try {
    const { saveProject } = await import('../projectFile')
    if (useEditor.getState().projectEpoch === epoch) await saveProject()
  } catch (error) {
    previewLog.log('quickFlow', 'warn', '做完一步存工程失败', { 原因: error instanceof Error ? error.message : String(error) })
  }
}

function freshTask(input: QfTaskInput, flow: QfFlow): QfTask {
  const snapshot = structuredClone(input.flow ?? flow)
  return { ...structuredClone(input), flow: snapshot,
    steps: Object.fromEntries(snapshot.nodes.map((n) => [n.id, { status: 'pending' as const }])), ctx: {}, status: 'pending' }
}

export function startBatch(flow: QfFlow, tasks: QfTaskInput[]): string | null {
  if (looping || batchNow()?.status === 'running') return '上一批还在跑'
  const on = tasks.filter((t) => t.enabled)
  if (!on.length) return '没有要跑的任务'
  if (new Set(on.map(t => t.id)).size !== on.length) return '任务标识重复，请重新复制这一行'
  const media = useEditor.getState().project.assets.flatMap(a =>
    a.kind === 'video' || a.kind === 'audio' ? [{ id:a.id, name:a.name, kind:a.kind, durationSec:a.durationSec, hasAudio:Boolean(a.hasAudio) }] : [])
  const aspects = new Set<string>()
  for (const task of on) {
    const config = task.flow ?? flow
    const errors = rowProblems(config, task, media)
    if (errors.length) return '「' + task.name + '」' + errors[0]
    const aspect = config.nodes.find(n => n.enabled && n.kind === 'import')?.settings.aspect
    if (aspect && aspect !== 'keep') aspects.add(String(aspect))
  }
  if (aspects.size > 1) return '同一工程共用画幅，请统一画幅或分批导出'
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
    if (stopAsked) return '正在停止，请稍候'
    pauseAsked = false
    b.status = 'running'
    touch()
    return null
  }
  b.status = 'running'
  b.endedAt = undefined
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
  batchAbort?.abort()
  // 正在跑的 AI 一轮掐掉；正在等确认的放掉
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
  if (looping) return '本批还未停止'
  if (b.projectKey !== projectKey()) return '请先打开这批任务所属的工程'
  let n = 0
  for (const t of b.tasks) {
    if (t.status !== 'failed' && t.status !== 'stopped' && !(b.status === 'stopped' && t.status === 'pending')) continue
    t.status = 'pending'
    t.error = undefined
    for (const node of (t.flow ?? b.flow).nodes) {
      const st = t.steps[node.id]
      if (st && (st.status === 'failed' || st.status === 'running')) t.steps[node.id] = { status: 'pending' }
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
  if (!stopAsked) task.ctx.review = undefined
  task.status = 'running'
  useQuickFlow.getState().setLocked(true)
  return c
}

async function runTask(batch: QfBatch, task: QfTask, index: number, total: number, firstTask: boolean): Promise<'done' | 'failed' | 'paused' | 'stopped'> {
  task.status = 'running'
  touch()
  // 视频翻新 / 转文章：tidy_transcript 用的原文跟着任务走（续跑时从进度里恢复）
  setFlowSource(task.id, task.ctx.sourceText ? { text: task.ctx.sourceText, title: task.name, ...(task.link ? { url: task.link } : {}) } : null)
  const flow = task.flow ?? batch.flow
  const epoch = useEditor.getState().projectEpoch
  for (const node of flow.nodes) {
    if (stopAsked || epoch !== useEditor.getState().projectEpoch) return 'stopped'
    const step = (task.steps[node.id] ??= { status: 'pending' })
    if (!node.enabled) {
      step.status = 'skipped'
      continue
    }
    if (step.status === 'done' || step.status === 'skipped') continue
    let redo: string | undefined
    if (step.status === 'waiting') {
      // 停止或重启时，这一步已经生成了结果。恢复确认框，避免重复上轨或再次使用付费模型。
      batch.current = { taskId: task.id, nodeId: node.id }
      const reply = await waitConfirm(task, node, {message:step.message ?? '等待确认', review:task.ctx.review})
      if (stopAsked || epoch !== useEditor.getState().projectEpoch) return 'stopped'
      if (reply.text?.trim() && (node.kind === 'script' || node.kind === 'article')) task.ctx.scriptText = reply.text.trim()
      task.steps[node.id] = { ...task.steps[node.id], status: 'done' }
      touch()
      if (!reply.redo) {
        if (pauseAsked) return 'paused'
        continue
      }
      redo = reply.redo
    }
    for (; ;) {
      batch.current = { taskId: task.id, nodeId: node.id }
      task.steps[node.id] = { status: 'running', startedAt: Date.now(), attempts: 0 }
      touch()
      let out: NodeOut | null = null
      let lastError = ''
      for (let attempt = 1; attempt <= 2 && !out; attempt += 1) {
        try {
          if (stopAsked || epoch !== useEditor.getState().projectEpoch) return 'stopped'
          out = await execNode({ batch, flow, task, node, index, total, signal:batchAbort?.signal, projectEpoch:epoch, ...(redo ? { redo } : {}) })
          if (epoch !== useEditor.getState().projectEpoch) return 'stopped'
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
      await persistProject(epoch)
      if (stopAsked || epoch !== useEditor.getState().projectEpoch) return 'stopped'
      if (out.skipped || !NODE_SPECS[node.kind].checkpoint || !shouldStop(node, firstTask)) break
      const c = await waitConfirm(task, node, out)
      if (stopAsked || epoch !== useEditor.getState().projectEpoch) return 'stopped'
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
  batchAbort = new AbortController()
  pauseAsked = false
  stopAsked = false
  useQuickFlow.getState().setLocked(true)
  const batch = batchNow()
  try {
    if (!batch) return
    batch.status = 'running'
    touch()
    const order = batch.tasks.filter((t) => t.enabled !== false)
    const seen = new Set<string>()
    const epoch = useEditor.getState().projectEpoch
    for (const [i, task] of order.entries()) {
      const flow = task.flow ?? batch.flow
      const variant = JSON.stringify([flow.id, flow.nodes.map(n => [n.kind, n.enabled, n.settings, n.checkpoint])])
      const first = !seen.has(variant)
      seen.add(variant)
      if (task.status === 'done' || task.status === 'failed') continue
      if (useEditor.getState().projectEpoch !== epoch) {
        batch.status = 'paused'
        useQuickFlow.getState().setMessage('工程已更换，已暂停工作流')
        touch()
        return
      }
      const r = await runTask(batch, task, i, order.length, first)
      if (r === 'paused') {
        task.status = 'pending'
        batch.status = 'paused'
        touch()
        return
      }
      if (r === 'stopped') {
        task.status = 'stopped'
        batch.status = 'stopped'
        useQuickFlow.getState().setMessage(epoch !== useEditor.getState().projectEpoch ? '工程已更换，本批已停止' : '本批已停止，已完成的步骤会保留')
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
    const outputs = batch.tasks.filter(t => t.status === 'done' && t.ctx.exportPath).length
    const duration = Math.max(1,Math.round((batch.endedAt - batch.startedAt) / 1000))
    useQuickFlow.getState().setMessage(`已完成 ${done} 条${outputs ? '，导出 ' + outputs + ' 份成片' : ''}${failed ? '，失败 ' + failed + ' 条' : ''} · 用时 ${duration >= 60 ? Math.floor(duration / 60) + ' 分 ' : ''}${duration % 60} 秒`)
    useEditor.getState().setStatus(`快捷工作流「${batch.flow.name}」跑完了：成功 ${done} 条${failed ? `，失败 ${failed} 条` : ''}`)
    previewLog.log('quickFlow', 'info', '一批跑完', { 工作流: batch.flow.name, 成功: done, 失败: failed })
    touch()
  } catch (error) {
    previewLog.error('quickFlow', '执行队列出错', error)
    if (batch) {
      useQuickFlow.getState().setMessage('执行已暂停，' + (error instanceof Error ? error.message : String(error)))
      batch.status = 'paused'
      touch()
    }
  } finally {
    batchAbort = undefined
    looping = false
    pauseAsked = false
    stopAsked = false
    useQuickFlow.getState().setLocked(false)
    for (const task of batch?.tasks ?? []) releaseFlowData(task.id)
  }
}

export function isLooping(): boolean {
  return looping
}
