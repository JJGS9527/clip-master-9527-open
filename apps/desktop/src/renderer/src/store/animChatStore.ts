import { create } from 'zustand'
import type { AgentChatMessage } from '../../../shared/agentChat'
import { runAgentTurn, type AgentRunEvent } from '../lib/agentRun'
import { needsFallbackReply } from '../lib/agentLoopPolicy'
import { animScene } from '../lib/animTools'
import { persistRead, persistWrite, storeAction, storeFail, storeNoop, trackedSet } from '../lib/storeLog'

/**
 * 「手绘动画」窗口里的 AI 对话。
 *
 * 结构照着钢琴卷帘的 AI 编曲对话（rollChatStore：同一套流式批量提交、同一把会话锁、同一种事件处理），
 * 会话、草稿、运行状态按窗口分开。场景是 animScene：提示词 + 画布工具，改的是 animStudioStore 里的那份动画。
 */

export type AnimChatRole = 'user' | 'assistant' | 'system' | 'tool'

export type AnimChatMessage = {
  id: string
  role: AnimChatRole
  content: string
  createdAt: string
  thinking?: string
  toolName?: string
  toolCallId?: string
  toolCalls?: Array<{ id: string; name: string; arguments: string }>
  toolArgs?: string
  toolBrief?: string
  toolOk?: boolean
  toolMs?: number
  noteKind?: 'note' | 'error' | 'continue'
  streaming?: boolean
}

export type AnimChat = { id: string; title: string; updatedAt: string; messages: AnimChatMessage[] }

export type AnimRunState = {
  running: boolean
  startedAt: number
  round: number
  maxRounds: number
  liveTool: { name: string; partial: string } | null
  answering: boolean
  thinkingNow: boolean
  usage: { inputTokens?: number; outputTokens?: number } | null
  toolRuns: number
  toolFails: number
  notice?: string
}

type AnimChatState = {
  chats: AnimChat[]
  activeChatId: string
  providerId: string
  modelId: string
  draft: string
  run: AnimRunState
  sending: boolean
  setDraft: (value: string) => void
  setModel: (providerId: string, modelId: string) => void
  newChat: () => void
  selectChat: (id: string) => void
  sendDraft: () => void
  send: (text: string) => void
  stop: () => void
  resume: () => void
}

const STORAGE_KEY = 'kb.animStudio.chat.v1'
const FLUSH_MS = 60

const uid = (prefix: string): string => `${prefix}-${crypto.randomUUID().slice(0, 8)}`
const now = (): string => new Date().toISOString()

function idleRun(): AnimRunState {
  return { running: false, startedAt: 0, round: 0, maxRounds: 0, liveTool: null, answering: false, thinkingNow: false, usage: null, toolRuns: 0, toolFails: 0 }
}

function blankChat(): AnimChat {
  return { id: uid('achat'), title: '新对话', updatedAt: now(), messages: [] }
}

type PersistShape = { chats: AnimChat[]; activeChatId: string; providerId: string; modelId: string }

function persist(state: AnimChatState): void {
  // 工具入参是一串串点列，能有好几千字：存档时截断（下一轮模型从 <anim_state> / get_anim 重新拿现状）
  const chats = state.chats.slice(0, 30).map((chat) => ({
    ...chat,
    messages: chat.messages.slice(-160).map(({ streaming: _streaming, ...rest }) => ({
      ...rest,
      content: rest.content.length > 3000 ? `${rest.content.slice(0, 3000)}…（已截断）` : rest.content,
      thinking: rest.thinking && rest.thinking.length > 1500 ? `${rest.thinking.slice(0, 1500)}…（已截断）` : rest.thinking,
      toolArgs: rest.toolArgs && rest.toolArgs.length > 1500 ? `${rest.toolArgs.slice(0, 1500)}…（已截断）` : rest.toolArgs,
      toolCalls: rest.toolCalls?.map((call) => (call.arguments.length > 4000 ? { ...call, arguments: '{"说明":"参数太长，存档时省略"}' } : call))
    }))
  }))
  persistWrite('animChat', STORAGE_KEY, JSON.stringify({ chats, activeChatId: state.activeChatId, providerId: state.providerId, modelId: state.modelId } satisfies PersistShape))
}

const saved = persistRead<PersistShape | null>('animChat', STORAGE_KEY, null)
const firstChat = saved?.chats?.[0] ?? blankChat()

let pendingText = ''
let pendingThinking = ''
let pendingToolPartial: string | null = null
let flushTimer: number | null = null
let activeAbort: AbortController | null = null
let activeChatIdForRun: string | null = null

export const useAnimChat = create<AnimChatState>((rawSet, get) => {
  const set = trackedSet<AnimChatState>('animChat', rawSet, get)
  const targetChatId = (): string => activeChatIdForRun ?? get().activeChatId

  const mapChat = (fn: (chat: AnimChat) => AnimChat): void => {
    const chatId = targetChatId()
    set((state) => ({ chats: state.chats.map((chat) => (chat.id === chatId ? fn(chat) : chat)) }))
  }

  const flushLive = (): void => {
    if (flushTimer !== null) {
      window.clearTimeout(flushTimer)
      flushTimer = null
    }
    const toolPartial = pendingToolPartial
    pendingToolPartial = null
    if (toolPartial !== null) {
      const live = get().run.liveTool
      if (live) set((state) => ({ run: { ...state.run, liveTool: { name: live.name, partial: toolPartial } } }))
    }
    const text = pendingText
    const thinking = pendingThinking
    if (!text && !thinking) return
    pendingText = ''
    pendingThinking = ''
    mapChat((chat) => {
      const messages = chat.messages.slice()
      for (let index = messages.length - 1; index >= 0; index -= 1) {
        const item = messages[index]
        if (item.role === 'assistant' && item.streaming) {
          messages[index] = { ...item, content: item.content + text, thinking: thinking ? (item.thinking ?? '') + thinking : item.thinking }
          return { ...chat, messages }
        }
      }
      return chat
    })
  }

  const scheduleFlush = (): void => {
    if (flushTimer !== null) return
    flushTimer = window.setTimeout(() => {
      flushTimer = null
      flushLive()
    }, FLUSH_MS)
  }

  const append = (...items: AnimChatMessage[]): void => {
    if (items.length) mapChat((chat) => ({ ...chat, updatedAt: now(), messages: [...chat.messages, ...items] }))
  }

  const ensureStreamingAssistant = (): void => {
    const chat = get().chats.find((item) => item.id === targetChatId())
    const last = chat?.messages[chat.messages.length - 1]
    if (last && last.role === 'assistant' && last.streaming) return
    append({ id: uid('msg'), role: 'assistant', content: '', createdAt: now(), streaming: true })
  }

  const settleStreaming = (): void => {
    flushLive()
    mapChat((chat) => ({
      ...chat,
      messages: chat.messages
        .map((item) => (item.streaming ? { ...item, streaming: false } : item))
        .filter((item) => !(item.role === 'assistant' && !item.content.trim() && !item.thinking?.trim() && !item.toolCalls?.length))
    }))
  }

  const sealStreaming = (): void => {
    flushLive()
    const chat = get().chats.find((item) => item.id === targetChatId())
    if (!chat?.messages.some((item) => item.streaming)) return
    mapChat((c) => ({ ...c, messages: c.messages.map((item) => (item.streaming ? { ...item, streaming: false } : item)) }))
  }

  const discardStreaming = (): void => {
    if (flushTimer !== null) {
      window.clearTimeout(flushTimer)
      flushTimer = null
    }
    pendingText = ''
    pendingThinking = ''
    pendingToolPartial = null
    mapChat((chat) => {
      const last = chat.messages[chat.messages.length - 1]
      if (!last || last.role !== 'assistant' || !last.streaming || last.toolCalls?.length) return chat
      return { ...chat, messages: chat.messages.slice(0, -1) }
    })
  }

  const patchRun = (patch: Partial<AnimRunState>): void => {
    set((state) => ({ run: { ...state.run, ...patch }, sending: patch.running ?? state.sending }))
  }

  const handleEvent = (event: AgentRunEvent): void => {
    switch (event.type) {
      case 'round':
        sealStreaming()
        patchRun({ round: event.round, maxRounds: event.maxRounds, liveTool: null, answering: false, notice: undefined })
        break
      case 'text-start':
        flushLive()
        ensureStreamingAssistant()
        patchRun({ answering: true, thinkingNow: false, liveTool: null, notice: undefined })
        break
      case 'text-delta':
        ensureStreamingAssistant()
        pendingText += event.delta
        scheduleFlush()
        break
      case 'thinking-delta':
        ensureStreamingAssistant()
        pendingThinking += event.delta
        if (!get().run.thinkingNow) patchRun({ thinkingNow: true, notice: undefined })
        scheduleFlush()
        break
      case 'tool-input-start':
        flushLive()
        patchRun({ liveTool: { name: event.name, partial: '' }, thinkingNow: false, notice: undefined })
        break
      case 'tool-input-delta': {
        const live = get().run.liveTool
        if (!live) break
        // 画笔的入参是一长串坐标：批量提交，状态条只留最后一截
        pendingToolPartial = ((pendingToolPartial ?? live.partial) + event.delta).slice(-220)
        scheduleFlush()
        break
      }
      case 'assistant-done': {
        flushLive()
        let attached = false
        mapChat((chat) => {
          const messages = chat.messages.slice()
          for (let index = messages.length - 1; index >= 0; index -= 1) {
            const item = messages[index]
            if (item.role === 'assistant' && item.streaming) {
              messages[index] = { ...item, streaming: false, toolCalls: event.toolCalls }
              attached = true
              return { ...chat, messages }
            }
          }
          return chat
        })
        if (!attached) append({ id: uid('msg'), role: 'assistant', content: event.content, createdAt: now(), thinking: event.thinking || undefined, toolCalls: event.toolCalls })
        break
      }
      case 'tool-start':
        patchRun({ liveTool: { name: event.name, partial: '' }, answering: false, thinkingNow: false, notice: undefined })
        break
      case 'tool-end': {
        let brief = ''
        try {
          brief = (JSON.parse(event.content) as { message?: string }).message ?? ''
        } catch {
          brief = ''
        }
        append({ id: uid('msg'), role: 'tool', content: event.content, createdAt: now(), toolName: event.name, toolCallId: event.id, toolArgs: event.args, toolBrief: brief, toolOk: event.ok, toolMs: event.ms })
        patchRun({ liveTool: null, toolRuns: get().run.toolRuns + 1, toolFails: get().run.toolFails + (event.ok ? 0 : 1) })
        break
      }
      case 'usage':
        patchRun({ usage: { inputTokens: event.inputTokens, outputTokens: event.outputTokens } })
        break
      case 'max-turns':
        append({ id: uid('msg'), role: 'system', noteKind: 'continue', content: String(event.rounds), createdAt: now() })
        break
      case 'retry':
        discardStreaming()
        patchRun({ notice: `网络抖动，第 ${event.attempt} 次重试…`, liveTool: null, answering: false, thinkingNow: false })
        break
      case 'nudge':
        if (event.discardText) discardStreaming()
        else flushLive()
        append({ id: uid('msg'), role: 'system', noteKind: 'note', content: event.message, createdAt: now() })
        break
      case 'halted':
        if (event.discardText) discardStreaming()
        else flushLive()
        append({ id: uid('msg'), role: 'system', noteKind: 'continue', content: event.message, createdAt: now() })
        break
      case 'error':
        flushLive()
        append({ id: uid('msg'), role: 'system', noteKind: 'error', content: event.message, createdAt: now() })
        break
      case 'aborted':
        flushLive()
        append({ id: uid('msg'), role: 'system', noteKind: 'note', content: '已停止', createdAt: now() })
        break
      default:
        break
    }
  }

  const buildHistory = (chatId: string): AgentChatMessage[] =>
    (get().chats.find((chat) => chat.id === chatId)?.messages ?? [])
      .filter((item) => !(item.role === 'system' && item.noteKind))
      .map((item) => ({ role: item.role, content: item.content, name: item.toolName, toolCallId: item.toolCallId, toolCalls: item.toolCalls }))

  const startTurn = (text: string): void => {
    if (get().run.running) {
      storeNoop('animChat', 'startTurn', '上一轮还在进行中')
      return
    }
    const chatId = get().activeChatId
    if (text) {
      const user: AnimChatMessage = { id: uid('msg'), role: 'user', content: text, createdAt: now() }
      set((state) => ({
        draft: '',
        chats: state.chats.map((chat) =>
          chat.id === chatId ? { ...chat, title: chat.messages.length ? chat.title : text.slice(0, 18), updatedAt: now(), messages: [...chat.messages, user] } : chat
        )
      }))
    }
    pendingText = ''
    pendingThinking = ''
    pendingToolPartial = null
    activeChatIdForRun = chatId
    const abort = new AbortController()
    activeAbort = abort
    set({ run: { ...idleRun(), running: true, startedAt: Date.now() }, sending: true })
    const history = buildHistory(chatId)
    const started = performance.now()
    storeAction('animChat', 'startTurn', { chatId, providerId: get().providerId, modelId: get().modelId, 历史消息数: history.length })
    const finish = (): void => {
      set({ run: idleRun(), sending: false })
      activeAbort = null
      activeChatIdForRun = null
      persist(get())
    }
    void runAgentTurn({ providerId: get().providerId, modelId: get().modelId, history, signal: abort.signal, onEvent: handleEvent, scene: animScene() })
      .then((result) => {
        settleStreaming()
        const chat = get().chats.find((item) => item.id === chatId)
        if (needsFallbackReply(result, chat?.messages ?? [])) append({ id: uid('msg'), role: 'assistant', content: result.content, createdAt: now() })
        storeAction('animChat', 'startTurn.done', { chatId, ok: result.ok, aborted: Boolean(result.aborted), 工具步数: get().run.toolRuns, 工具失败: get().run.toolFails, 耗时ms: Math.round(performance.now() - started) })
        finish()
      })
      .catch((error: unknown) => {
        settleStreaming()
        storeFail('animChat', 'startTurn', error, { chatId })
        append({ id: uid('msg'), role: 'system', noteKind: 'error', content: error instanceof Error ? error.message : '对话失败', createdAt: now() })
        finish()
      })
  }

  return {
    chats: saved?.chats?.length ? saved.chats : [firstChat],
    activeChatId: saved?.activeChatId && saved.chats?.some((c) => c.id === saved.activeChatId) ? saved.activeChatId : firstChat.id,
    providerId: saved?.providerId ?? 'qwen',
    modelId: saved?.modelId ?? '',
    draft: '',
    run: idleRun(),
    sending: false,
    setDraft: (draft) => set({ draft }),
    setModel: (providerId, modelId) => {
      set({ providerId, modelId })
      persist(get())
    },
    newChat: () => {
      if (get().run.running) return
      const chat = blankChat()
      set((state) => ({ chats: [chat, ...state.chats], activeChatId: chat.id, draft: '' }))
      persist(get())
    },
    selectChat: (id) => {
      if (get().run.running) return
      set({ activeChatId: id })
      persist(get())
    },
    sendDraft: () => {
      const text = get().draft.trim()
      if (!text) {
        storeNoop('animChat', 'sendDraft', '草稿为空')
        return
      }
      startTurn(text)
    },
    send: (text) => {
      if (text.trim()) startTurn(text.trim())
    },
    stop: () => {
      if (!activeAbort) return
      storeAction('animChat', 'stop', { 轮次: get().run.round })
      activeAbort.abort()
    },
    resume: () => {
      if (!get().run.running) startTurn('继续')
    }
  }
})
