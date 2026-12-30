import type { AgentChat, AgentMessage } from '../store/agentStore'
import type { AgentPlanStep } from './agentPlan'

/**
 * AI 对话随工程保存 / 恢复用到的纯函数（不碰 store，方便单测）。
 *
 * 对话现在有三份：
 * - **工程存档里的**（kbSession.parts.agent）：保存 / 自动保存时写进去，正文留得最全；
 * - **本机工作副本**（localStorage kb.agent.v2）：当前工程的对话，AI 跑的时候每几秒落一次盘，
 *   软件卡死 / 被关掉也丢不了多少；
 * - **暂存**（localStorage kb.agent.stash.v1）：换工程、重启时，上一个工程还没存进存档的那份先放这里，
 *   下次打开那个工程再合并回来。
 * 打开工程时三份按会话 id 合并（{@link mergeChats}）。
 */

/** 随工程保存时每条消息正文最多留多少字（工具结果要回灌给模型，比本机副本的 4000 留得多） */
export const PROJECT_MESSAGE_MAX = 20_000
export const PROJECT_THINKING_MAX = 4_000
/** 本机副本 / 暂存里每条消息留多少字（localStorage 有总量上限） */
export const LOCAL_MESSAGE_MAX = 4_000
export const LOCAL_THINKING_MAX = 2_000
/** 随工程保存的整份对话上限（字符数）：超了先把不在看的会话压短，再丢最旧的会话 */
export const PROJECT_CHATS_BUDGET = 6_000_000
/** 随工程保存最多几个会话 */
export const PROJECT_CHATS_MAX = 40

export type AgentProjectData = {
  version: 1
  chats: AgentChat[]
  activeChatId: string
  /** 当前会话的步骤计划（只在它属于 activeChatId 时还原） */
  plan?: { chatId: string; steps: AgentPlanStep[] }
  plans?: Array<{ chatId: string; steps: AgentPlanStep[] }>
}

function cut(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max)}…（已截断）` : text
}

/** 去掉图片 / 流式标记 / 附件正文，正文和思考截到上限（和以前 persist 的口径一样，只是上限可调） */
export function slimMessage(message: AgentMessage, contentMax: number, thinkingMax: number): AgentMessage {
  const { images: _images, streaming: _streaming, texts, ...rest } = message
  return {
    ...rest,
    // 文本附件只留元信息（名字、字数、路径）：正文动辄几万字，路径还在，需要时让 AI 重读
    ...(texts?.length ? { texts: texts.map(({ content: _content, ...meta }) => meta) } : {}),
    content: cut(message.content ?? '', contentMax),
    ...(message.thinking ? { thinking: cut(message.thinking, thinkingMax) } : {})
  }
}

export function slimChats(chats: AgentChat[], contentMax: number, thinkingMax: number): AgentChat[] {
  return chats.map((chat) => ({
    ...chat,
    messages: chat.messages.map((message) => slimMessage(message, Math.min(contentMax, capFor(message)), thinkingMax))
  }))
}

/**
 * 查资料类工具的结果里是文章正文、视频字幕的摘录：和以前本机副本一样只留 4000 字，不因为随工程保存就多存 ——
 * 版权材料只进上下文供分析、不落盘（researchTools 的合规约定）。
 */
const RESEARCH_TOOLS = new Set(['research_topic', 'research_brief', 'read_article', 'read_video', 'find_reference_videos', 'check_originality', 'web_search'])

function capFor(message: AgentMessage): number {
  return message.role === 'tool' && message.toolName && RESEARCH_TOOLS.has(message.toolName) ? LOCAL_MESSAGE_MAX : Number.POSITIVE_INFINITY
}

const sizeOf = (value: unknown): number => JSON.stringify(value).length

/**
 * 随工程保存的那份：只存聊过的会话（空白的不存），最近的在前、最多 {@link PROJECT_CHATS_MAX} 个；
 * 总量超了先把不在看的会话压到本机副本的口径，还超就从最旧的开始丢（当前会话永远留着）。
 */
export function chatsForProject(chats: AgentChat[], activeChatId: string): AgentChat[] {
  const used = chats
    .filter((chat) => chat.messages.length)
    .sort((a, b) => (Date.parse(b.updatedAt) || 0) - (Date.parse(a.updatedAt) || 0))
    .slice(0, PROJECT_CHATS_MAX)
  let out = slimChats(used, PROJECT_MESSAGE_MAX, PROJECT_THINKING_MAX)
  if (sizeOf(out) <= PROJECT_CHATS_BUDGET) return out
  out = out.map((chat, index) =>
    chat.id === activeChatId ? chat : slimChats([used[index] as AgentChat], LOCAL_MESSAGE_MAX, LOCAL_THINKING_MAX)[0] as AgentChat
  )
  while (out.length > 1 && sizeOf(out) > PROJECT_CHATS_BUDGET) {
    const drop = [...out].reverse().find((chat) => chat.id !== activeChatId)
    if (!drop) break
    out = out.filter((chat) => chat !== drop)
  }
  return out
}

/**
 * 按会话 id 合并几份对话：同一个会话取更新的那份（updatedAt 晚的；一样新就取消息多的；再一样取排在前面的那份，
 * 调用方把正文最全的工程存档放第一个）。结果按最近更新排序。
 */
export function mergeChats(...lists: AgentChat[][]): AgentChat[] {
  const byId = new Map<string, AgentChat>()
  for (const list of lists) {
    for (const chat of list) {
      if (!chat?.id) continue
      const existing = byId.get(chat.id)
      if (!existing) {
        byId.set(chat.id, chat)
        continue
      }
      const newer = (Date.parse(chat.updatedAt) || 0) - (Date.parse(existing.updatedAt) || 0)
      if (newer > 0 || (newer === 0 && chat.messages.length > existing.messages.length)) byId.set(chat.id, chat)
    }
  }
  return [...byId.values()].sort((a, b) => (Date.parse(b.updatedAt) || 0) - (Date.parse(a.updatedAt) || 0))
}

const ROLES = new Set(['user', 'assistant', 'system', 'tool'])

/** 存档 / 暂存里读出来的会话：文件可能被手改过，形状不对的会话、消息直接丢掉 */
export function sanitizeChats(raw: unknown): AgentChat[] {
  if (!Array.isArray(raw)) return []
  const out: AgentChat[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const chat = item as Partial<AgentChat>
    if (typeof chat.id !== 'string' || !chat.id || !Array.isArray(chat.messages)) continue
    if (Object.hasOwn(Object.prototype, chat.id) || out.some((c) => c.id === chat.id)) continue
    const messages = chat.messages.filter(
      (message): message is AgentMessage =>
        Boolean(message) &&
        typeof message === 'object' &&
        typeof (message as AgentMessage).id === 'string' &&
        ROLES.has((message as AgentMessage).role) &&
        typeof (message as AgentMessage).content === 'string'
    )
    out.push({
      ...(chat as AgentChat),
      timelineId: typeof chat.timelineId === 'string' && chat.timelineId ? chat.timelineId : undefined,
      providerId: typeof chat.providerId === 'string' && chat.providerId ? chat.providerId : undefined,
      modelId: typeof chat.modelId === 'string' ? chat.modelId : undefined,
      title: typeof chat.title === 'string' && chat.title ? chat.title : '对话',
      updatedAt: typeof chat.updatedAt === 'string' ? chat.updatedAt : new Date(0).toISOString(),
      messages
    })
  }
  return out
}

/** 工程存档里的对话部分（kbSession.parts.agent） */
export function parseAgentProjectData(raw: unknown): AgentProjectData | null {
  if (!raw || typeof raw !== 'object') return null
  const record = raw as Record<string, unknown>
  const chats = sanitizeChats(record.chats)
  if (!chats.length) return null
  const activeChatId = typeof record.activeChatId === 'string' ? record.activeChatId : ''
  const planRecord = record.plan && typeof record.plan === 'object' ? (record.plan as Record<string, unknown>) : null
  const plan =
    planRecord && typeof planRecord.chatId === 'string' && Array.isArray(planRecord.steps)
      ? { chatId: planRecord.chatId, steps: planRecord.steps as AgentPlanStep[] }
      : undefined
  const plans = Array.isArray(record.plans) ? record.plans.slice(0, PROJECT_CHATS_MAX).flatMap((item) => {
    if (!item || typeof item.chatId !== 'string' || !chats.some((c) => c.id === item.chatId) || !Array.isArray(item.steps)) return []
    return [{ chatId: item.chatId as string, steps: item.steps.slice(0, 24) as AgentPlanStep[] }]
  }) : []
  return { version: 1, chats, activeChatId, ...(plan ? { plan } : {}), ...(plans.length ? { plans } : {}) }
}

/**
 * 还原时计划里「进行中」的那步改回「待做」：保存时 AI 正在跑（或者跑到一半软件被关），
 * 这一步其实没做完，显示成进行中会让人以为它还在干活。
 */
export function restorablePlanSteps(steps: AgentPlanStep[]): AgentPlanStep[] {
  return steps
    .filter((step) => step && typeof step.title === 'string' && step.title.trim())
    .map((step): AgentPlanStep => (step.status === 'running' ? { ...step, status: 'pending', note: step.note ?? '上次没做完' } : step))
}
