import { toolSession } from './toolSession'
import { previewLog } from '@kb/preview-engine'

/**
 * Agent 的步骤计划。
 *
 * 独立成一个极小的可订阅仓库，而不是塞进 agentStore：agentStore → agentRun → agentTools
 * 已经是一条单向依赖链，工具实现里再去 import agentStore 就成环了。
 *
 * 作用是让「AI 到底打算干几步、现在在第几步」变成界面上看得见的东西。
 * 以前用户只能看到一个转圈，跑了 12 轮工具也不知道进行到哪。
 */

export type AgentPlanStatus = 'pending' | 'running' | 'done' | 'skipped' | 'failed'

export type AgentPlanStep = {
  title: string
  status: AgentPlanStatus
  /** 这一步为什么跳过 / 为什么失败 */
  note?: string
}

export type AgentPlan = {
  steps: AgentPlanStep[]
  updatedAt: number
}

const EMPTY: AgentPlan = { steps: [], updatedAt: 0 }

const plans = new Map<string, AgentPlan>()
const listeners = new Set<() => void>()

function emit(): void {
  for (const listener of listeners) {
    try {
      listener()
    } catch (error) {
      previewLog.error('agent', '计划订阅回调抛异常', error)
    }
  }
}

export function subscribeAgentPlan(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** useSyncExternalStore 要求快照是稳定引用，所以这里直接返回内部对象。 */
export function agentPlanSnapshot(chatId = toolSession()?.sessionId ?? ''): AgentPlan {
  return plans.get(chatId) ?? EMPTY
}

export function clearAgentPlan(chatId = toolSession()?.sessionId ?? ''): void {
  if (plans.delete(chatId)) emit()
}

export function clearAllAgentPlans(): void {
  plans.clear()
  emit()
}

const STATUSES: AgentPlanStatus[] = ['pending', 'running', 'done', 'skipped', 'failed']

function normalizeStatus(value: unknown): AgentPlanStatus {
  const text = typeof value === 'string' ? value.trim().toLowerCase() : ''
  return (STATUSES as string[]).includes(text) ? (text as AgentPlanStatus) : 'pending'
}

/**
 * 写入/更新计划。
 *
 * 允许模型只传标题数组（第一次列计划），也允许传带 status 的对象数组（推进状态）。
 * 只传标题时保留同名步骤已有的状态，这样模型重复列计划不会把进度清掉。
 */
export function setAgentPlan(rawSteps: unknown[], chatId = toolSession()?.sessionId ?? ''): AgentPlan {
  const current = agentPlanSnapshot(chatId)
  const previous = new Map(current.steps.map((step) => [step.title, step]))
  const steps: AgentPlanStep[] = []
  for (const item of rawSteps) {
    if (typeof item === 'string') {
      const title = item.trim()
      if (!title) continue
      steps.push(previous.get(title) ?? { title, status: 'pending' })
      continue
    }
    const record = item && typeof item === 'object' ? (item as Record<string, unknown>) : null
    if (!record) continue
    const title = String(record.title ?? record.step ?? '').trim()
    if (!title) continue
    const hasStatus = 'status' in record
    steps.push({
      title,
      status: hasStatus ? normalizeStatus(record.status) : (previous.get(title)?.status ?? 'pending'),
      note: typeof record.note === 'string' && record.note.trim() ? record.note.trim() : undefined
    })
  }
  if (steps.length > 24) steps.length = 24
  const next = { steps, updatedAt: Date.now() }
  plans.set(chatId, next)
  previewLog.log('agent', 'info', '计划已更新', {
    步数: steps.length,
    进行中: steps.find((step) => step.status === 'running')?.title,
    已完成: steps.filter((step) => step.status === 'done').length
  })
  emit()
  return next
}

/** 一轮结束时把「进行中」标记成完成，避免计划永远卡在 running。 */
export function settleRunningStep(ok: boolean, note?: string, chatId = toolSession()?.sessionId ?? ''): void {
  const current = agentPlanSnapshot(chatId)
  const index = current.steps.findIndex((step) => step.status === 'running')
  if (index < 0) return
  const steps = current.steps.slice()
  steps[index] = { ...steps[index], status: ok ? 'done' : 'failed', note: note ?? steps[index].note }
  plans.set(chatId, { steps, updatedAt: Date.now() })
  emit()
}
