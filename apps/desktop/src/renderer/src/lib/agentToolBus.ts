/**
 * AI 工具调用的广播：哪个工具开始了、结束了（成没成、一句话结果），给界面上「看得见」的东西用（水果助手挂件）。
 *
 * - 外层调用（runAgentTool：AI 对话、MCP、插件三条来源都走它）发 start / end；
 * - 组合工具（编排工具 这类一键成片、batch_edit…）里面一步步调的子工具发 step-start / step-end（nested），
 *   界面可以让对应的角色跟着动一下，但不当成一次独立的操作。
 *
 * 广播本身是纯通知：订阅方抛错不影响工具执行；没人订阅时几乎没有开销。
 *
 * 「真的由角色来做」（{@link setAgentToolStager}）：开着水果助手时，工具真正改工程之前先等接活的角色走到要改的地方、
 * 摆好架势（before），改完再等它「下手」的那一下落定（after）—— 新片段正好出现在它脚下、刀口正好在它指着的地方。
 * 关着水果助手时没有 stager，runAgentTool 一步都不多等（连一次 await 都不加）。
 */
import { toolSignal, waitWithin } from './toolSignal'

export type AgentToolEvent =
  /** AI 这一轮回复里排好的工具调用（马上要一个个执行；界面可以提前准备、按数量调快慢） */
  | { phase: 'queue'; calls: Array<{ name: string; args: Record<string, unknown> }> }
  | { phase: 'start'; id: number; name: string; args: Record<string, unknown>; channel: string; nested: false }
  | { phase: 'end'; id: number; name: string; args: Record<string, unknown>; channel: string; nested: false; ok: boolean; message: string; ms: number }
  | { phase: 'start'; id: number; name: string; args: Record<string, unknown>; channel: string; nested: true; parent: string }
  | { phase: 'end'; id: number; name: string; args: Record<string, unknown>; channel: string; nested: true; parent: string; ok: boolean; message: string; ms: number }

type Listener = (event: AgentToolEvent) => void

const listeners = new Set<Listener>()
let seq = 0

export function onAgentTool(listener: Listener): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function hasAgentToolListeners(): boolean {
  return listeners.size > 0
}

function emit(event: AgentToolEvent): void {
  for (const listener of [...listeners]) {
    try {
      listener(event)
    } catch {
      // 订阅方（界面动画）出错不能拖垮工具执行
    }
  }
}

/** 参数（JSON 字符串）→ 对象；解不开就空对象（只给界面看，不影响工具本身） */
export function toolArgsOf(rawArgs: string): Record<string, unknown> {
  if (!listeners.size) return {}
  try {
    const value = JSON.parse(rawArgs) as unknown
    return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

/** AI 主循环：这一轮要执行的工具调用排好了（没人听时什么都不做） */
export function announceToolQueue(calls: ReadonlyArray<{ name: string; rawArgs: string }>): void {
  if (!listeners.size || !calls.length) return
  emit({ phase: 'queue', calls: calls.map((call) => ({ name: call.name, args: toolArgsOf(call.rawArgs) })) })
}

/** 结果（JSON 字符串）里的 ok / message */
export function toolOutcomeOf(content: string): { ok: boolean; message: string } {
  try {
    const value = JSON.parse(content) as { ok?: unknown; message?: unknown }
    return { ok: value.ok !== false, message: typeof value.message === 'string' ? value.message : '' }
  } catch {
    return { ok: true, message: '' }
  }
}

/** 正在执行的外层工具（栈：外层工具里再触发外层调用时也认得出来） */
const outer: string[] = []
/** runAgentTool 马上要调 runAgentToolInner 去执行自己：这一次不当子步骤 */
let selfCall: string | null = null

export function toolStarted(name: string, rawArgs: string, channel: string): { id: number; args: Record<string, unknown>; started: number } {
  const id = ++seq
  const args = toolArgsOf(rawArgs)
  outer.push(name)
  selfCall = name
  if (listeners.size) emit({ phase: 'start', id, name, args, channel, nested: false })
  return { id, args, started: performance.now() }
}

export function toolEnded(token: { id: number; args: Record<string, unknown>; started: number }, name: string, channel: string, ok: boolean, message: string): void {
  const at = outer.lastIndexOf(name)
  if (at >= 0) outer.splice(at, 1)
  if (selfCall === name) selfCall = null
  if (listeners.size) emit({ phase: 'end', id: token.id, name, args: token.args, channel, nested: false, ok, message, ms: Math.round(performance.now() - token.started) })
}

/**
 * runAgentToolInner 的入口：外层工具自己那一次（selfCall）跳过，其余的是组合工具里面的子步骤。
 * 返回 null = 不用报（没人听、或者是外层自己）。
 */
export function stepStarted(name: string, rawArgs: string): { id: number; args: Record<string, unknown>; started: number; parent: string } | null {
  if (selfCall === name) {
    selfCall = null
    return null
  }
  if (!listeners.size || !outer.length) return null
  const id = ++seq
  const args = toolArgsOf(rawArgs)
  const parent = outer[outer.length - 1] as string
  emit({ phase: 'start', id, name, args, channel: 'agent', nested: true, parent })
  return { id, args, started: performance.now(), parent }
}

export function stepEnded(token: { id: number; args: Record<string, unknown>; started: number; parent: string }, name: string, content: string): void {
  if (!listeners.size) return
  const { ok, message } = toolOutcomeOf(content)
  emit({ phase: 'end', id: token.id, name, args: token.args, channel: 'agent', nested: true, parent: token.parent, ok, message, ms: Math.round(performance.now() - token.started) })
}

// ── 角色真的去做：工具动手前等角色就位，动完手等它那一下落定 ──

/**
 * id 是 start 事件里的那个（外层 / 子步骤都是）。start 事件同步发出去以后 runAgentTool 马上来要 before(id)，
 * end 事件发出去以后马上来要 after(id)。没接这个活（角色不在、动画没拍好）直接返回已完成的 Promise。
 */
export type AgentToolStager = {
  /** 角色走到要改的地方、摆好架势了 */
  before(id: number): Promise<void>
  /** 改动落定：新片段在它脚下亮起来、它举手 / 流汗的那一下 */
  after(id: number): Promise<void>
}

let stager: AgentToolStager | null = null

/** 水果助手挂件装上 / 卸下时调用；返回卸下函数 */
export function setAgentToolStager(next: AgentToolStager): () => void {
  stager = next
  return () => {
    if (stager === next) stager = null
  }
}

/** 现在有没有角色要「真的去做」（没有 = 工具照常立刻执行） */
export function agentToolStager(): AgentToolStager | null {
  return listeners.size ? stager : null
}

/** 动手前最多等多久（走路、去素材库拿东西、摆架势都算上；超时照样执行，绝不卡住 AI） */
const STAGE_BEFORE_MAX_MS = 7000
/** 动完手最多等多久 */
const STAGE_AFTER_MAX_MS = 1500

/**
 * 等角色就位。返回 false = 等的时候用户点了停止（外层工具这时就不执行了；子步骤照常执行，只是不再等）。
 * 角色那边出错 / 超时都当就位了，照常执行。
 */
export async function stageBefore(stage: AgentToolStager, id: number): Promise<boolean> {
  const signal = toolSignal()
  let ready: Promise<boolean>
  try {
    ready = stage.before(id).then(() => true)
  } catch {
    return true
  }
  const go = await waitWithin(ready, STAGE_BEFORE_MAX_MS, signal, { timeout: () => true, stopped: () => false, error: () => true })
  return go && !signal?.aborted
}

/** 等改动落定（出错 / 超时 / 停止都直接往下走） */
export async function stageAfter(stage: AgentToolStager, id: number): Promise<void> {
  let landed: Promise<void>
  try {
    landed = stage.after(id)
  } catch {
    return
  }
  await waitWithin(landed, STAGE_AFTER_MAX_MS, toolSignal(), { timeout: () => undefined, stopped: () => undefined, error: () => undefined })
}
