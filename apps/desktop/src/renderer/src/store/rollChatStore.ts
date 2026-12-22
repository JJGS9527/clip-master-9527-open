import { create } from 'zustand'
import type { AgentChatMessage } from '../../../shared/agentChat'
import { runAgentTurn, type AgentRunEvent } from '../lib/agentRun'
import { needsFallbackReply } from '../lib/agentLoopPolicy'
import { rollScene } from '../lib/music/rollTools'
import { persistRead, persistWrite, storeAction, storeFail, storeNoop, trackedSet } from '../lib/storeLog'
import { usePianoRoll } from './pianoRollStore'

/**
 * 钢琴卷帘里的 AI 编曲对话。
 *
 * 结构照着动效设计窗口的 store（同一套流式批量提交、同一把会话锁、同一种事件处理），
 * 会话、草稿、运行状态按窗口分开 —— 共用剪辑窗口的对话会让两边的话串到一起。
 * 场景是 rollScene：提示词 + 编曲工具，读写的是钢琴卷帘 store 里的曲子。
 * 每一轮开始时把「当前曲子」锁定下来：用户中途切去看别的曲子，AI 的修改也只落在原来那首上。
 */

export type RollChatRole = 'user' | 'assistant' | 'system' | 'tool'
export type RollChatNoteKind = 'note' | 'error' | 'continue'

export type RollChatMessage = {
  id: string
  role: RollChatRole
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
  noteKind?: RollChatNoteKind
  streaming?: boolean
}

export type RollChat = { id: string; title: string; updatedAt: string; messages: RollChatMessage[] }

export type RollRunState = {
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
  /** 状态条上临时顶替阶段文字的一句话（「网络抖动，第 N 次重试…」） */
  notice?: string
}

type RollChatState = {
  chats: RollChat[]
  activeChatId: string
  providerId: string
  modelId: string
  draft: string
  run: RollRunState
  sending: boolean
  setDraft: (value: string) => void
  setModel: (providerId: string, modelId: string) => void
  newChat: () => void
  selectChat: (id: string) => void
  deleteChat: (id: string) => void
  sendDraft: () => void
  /** 直接发一句（快捷提示按钮用） */
  send: (text: string) => void
  stop: () => void
  resume: () => void
}

const STORAGE_KEY = 'kb.pianoroll.chat.v1'
const FLUSH_MS = 60

const uid = (prefix: string): string => `${prefix}-${crypto.randomUUID().slice(0, 8)}`
const now = (): string => new Date().toISOString()

function idleRun(): RollRunState {
  return { running: false, startedAt: 0, round: 0, maxRounds: 0, liveTool: null, answering: false, thinkingNow: false, usage: null, toolRuns: 0, toolFails: 0 }
}

function blankChat(): RollChat {
  return { id: uid('rchat'), title: '新对话', updatedAt: now(), messages: [] }
}

type PersistShape = { chats: RollChat[]; activeChatId: string; providerId: string; modelId: string }

function persist(state: RollChatState): void {
  // 工具结果（整首曲子的音符表）可能很长：存档时截断，下一轮模型会从 <song_state> / get_song 重新拿到现状
  const chats = state.chats.slice(0, 30).map((chat) => ({
    ...chat,
    messages: chat.messages.slice(-160).map(({ streaming: _streaming, ...rest }) => ({
      ...rest,
      content: rest.content.length > 3000 ? `${rest.content.slice(0, 3000)}…（已截断）` : rest.content,
      thinking: rest.thinking && rest.thinking.length > 1500 ? `${rest.thinking.slice(0, 1500)}…（已截断）` : rest.thinking
    }))
  }))
  const body: PersistShape = { chats, activeChatId: state.activeChatId, providerId: state.providerId, modelId: state.modelId }
  persistWrite('rollChat', STORAGE_KEY, JSON.stringify(body))
}

const saved = persistRead<PersistShape | null>('rollChat', STORAGE_KEY, null)
const firstChat = saved?.chats?.[0] ?? blankChat()

let pendingText = ''
let pendingThinking = ''
let pendingToolPartial: string | null = null
let flushTimer: number | null = null
let activeAbort: AbortController | null = null
/** 本轮锁定的会话（流式回调里不能读 activeChatId：用户中途切会话会把增量写错地方） */
let activeChatIdForRun: string | null = null

export const useRollChat = create<RollChatState>((rawSet, get) => {
  const set = trackedSet<RollChatState>('rollChat', rawSet, get)
  const targetChatId = (): string => activeChatIdForRun ?? get().activeChatId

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
    const chatId = targetChatId()
    set((state) => ({
      chats: state.chats.map((chat) => {
        if (chat.id !== chatId) return chat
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
    }))
  }

  const scheduleFlush = (): void => {
    if (flushTimer !== null) return
    flushTimer = window.setTimeout(() => {
      flushTimer = null
      flushLive()
    }, FLUSH_MS)
  }

  const append = (...items: RollChatMessage[]): void => {
    if (!items.length) return
    const chatId = targetChatId()
    set((state) => ({
      chats: state.chats.map((chat) => (chat.id === chatId ? { ...chat, updatedAt: now(), messages: [...chat.messages, ...items] } : chat))
    }))
  }

  const ensureStreamingAssistant = (): void => {
    const chat = get().chats.find((item) => item.id === targetChatId())
    const last = chat?.messages[chat.messages.length - 1]
    if (last && last.role === 'assistant' && last.streaming) return
    append({ id: uid('msg'), role: 'assistant', content: '', createdAt: now(), streaming: true })
  }

  const settleStreaming = (): void => {
    flushLive()
    const chatId = targetChatId()
    set((state) => ({
      chats: state.chats.map((chat) => {
        if (chat.id !== chatId) return chat
        const messages = chat.messages
          .map((item) => (item.streaming ? { ...item, streaming: false } : item))
          // 空气泡清掉；带 toolCalls 的不能清 —— 它是后面 tool 结果的锚，删了下一轮就是孤立的 tool 消息
          .filter((item) => !(item.role === 'assistant' && !item.content.trim() && !item.thinking?.trim() && !item.toolCalls?.length))
        return { ...chat, messages }
      })
    }))
  }

  const patchRun = (patch: Partial<RollRunState>): void => {
    set((state) => ({ run: { ...state.run, ...patch }, sending: patch.running ?? state.sending }))
  }

  /** 每轮开始把上一轮没收尾的流式气泡封口，重试时丢半段才不会连带删掉上一轮的话（同 agentStore） */
  const sealStreaming = (): void => {
    flushLive()
    const chatId = targetChatId()
    if (!get().chats.find((item) => item.id === chatId)?.messages.some((item) => item.streaming)) return
    set((state) => ({
      chats: state.chats.map((chat) =>
        chat.id === chatId ? { ...chat, messages: chat.messages.map((item) => (item.streaming ? { ...item, streaming: false } : item)) } : chat
      )
    }))
  }

  /** 这次尝试流出来的内容作废（网络重发 / 被内容安全过滤拦下）：删掉这一轮的流式气泡（同 agentStore） */
  const discardStreaming = (): void => {
    if (flushTimer !== null) {
      window.clearTimeout(flushTimer)
      flushTimer = null
    }
    pendingText = ''
    pendingThinking = ''
    pendingToolPartial = null
    const chatId = targetChatId()
    set((state) => ({
      chats: state.chats.map((chat) => {
        if (chat.id !== chatId) return chat
        const last = chat.messages[chat.messages.length - 1]
        if (!last || last.role !== 'assistant' || !last.streaming || last.toolCalls?.length) return chat
        return { ...chat, messages: chat.messages.slice(0, -1) }
      })
    }))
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
        // write_notes 的入参是一整串音符，能有几千字符：同样批量提交，别让状态条一秒重渲染上百次
        pendingToolPartial = ((pendingToolPartial ?? live.partial) + event.delta).slice(-220)
        scheduleFlush()
        break
      }
      case 'assistant-done': {
        flushLive()
        const chatId = targetChatId()
        let attached = false
        set((state) => ({
          chats: state.chats.map((chat) => {
            if (chat.id !== chatId) return chat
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
        }))
        if (!attached) {
          // 一句话不说直接调工具：没有流式气泡，得补一条（assistant(toolCalls) 必须排在它的 tool 结果前面）
          append({ id: uid('msg'), role: 'assistant', content: event.content, createdAt: now(), thinking: event.thinking || undefined, toolCalls: event.toolCalls })
        }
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
        append({
          id: uid('msg'),
          role: 'tool',
          content: event.content,
          createdAt: now(),
          toolName: event.name,
          toolCallId: event.id,
          toolArgs: event.args,
          toolBrief: brief,
          toolOk: event.ok,
          toolMs: event.ms
        })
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
      // 旁注是给人看的，回灌给模型会被当成指令
      .filter((item) => !(item.role === 'system' && item.noteKind))
      .map((item) => ({ role: item.role, content: item.content, name: item.toolName, toolCallId: item.toolCallId, toolCalls: item.toolCalls }))

  const startTurn = (text: string): void => {
    if (get().run.running) {
      storeNoop('rollChat', 'startTurn', '上一轮还在进行中')
      return
    }
    const chatId = get().activeChatId
    if (text) {
      const user: RollChatMessage = { id: uid('msg'), role: 'user', content: text, createdAt: now() }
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
    const roll = usePianoRoll.getState()
    const songId = roll.activeId
    const started = performance.now()
    storeAction('rollChat', 'startTurn', { chatId, providerId: get().providerId, modelId: get().modelId, 历史消息数: history.length, 曲子: songId })

    const finish = (): void => {
      set({ run: idleRun(), sending: false })
      activeAbort = null
      activeChatIdForRun = null
      persist(get())
    }
    void runAgentTurn({
      providerId: get().providerId,
      modelId: get().modelId,
      history,
      signal: abort.signal,
      onEvent: handleEvent,
      scene: rollScene(roll.host(songId))
    })
      .then((result) => {
        settleStreaming()
        // 只看这一轮有没有正文（以前扫整个会话，这一轮空着收场时兜底回复永远补不上）
        const chat = get().chats.find((item) => item.id === chatId)
        if (needsFallbackReply(result, chat?.messages ?? [])) append({ id: uid('msg'), role: 'assistant', content: result.content, createdAt: now() })
        storeAction('rollChat', 'startTurn.done', {
          chatId,
          ok: result.ok,
          aborted: Boolean(result.aborted),
          轮数用完: Boolean(result.exhausted),
          工具步数: get().run.toolRuns,
          工具失败: get().run.toolFails,
          耗时ms: Math.round(performance.now() - started)
        })
        finish()
      })
      .catch((error: unknown) => {
        settleStreaming()
        storeFail('rollChat', 'startTurn', error, { chatId, providerId: get().providerId })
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
    deleteChat: (id) => {
      if (get().run.running && id === activeChatIdForRun) return
      set((state) => {
        const chats = state.chats.filter((c) => c.id !== id)
        const next = chats.length ? chats : [blankChat()]
        return { chats: next, activeChatId: state.activeChatId === id ? next[0].id : state.activeChatId }
      })
      persist(get())
    },
    sendDraft: () => {
      const text = get().draft.trim()
      if (!text) {
        storeNoop('rollChat', 'sendDraft', '草稿为空')
        return
      }
      startTurn(text)
    },
    send: (text) => {
      if (text.trim()) startTurn(text.trim())
    },
    stop: () => {
      if (!activeAbort) {
        storeNoop('rollChat', 'stop', '当前没有在运行的请求')
        return
      }
      storeAction('rollChat', 'stop', { 轮次: get().run.round, 工具步数: get().run.toolRuns })
      activeAbort.abort()
    },
    resume: () => {
      if (get().run.running) return
      startTurn('继续')
    }
  }
})
