import { create } from 'zustand'
import {
  allMotionAssets,
  allStickerAssets,
  motionAssetById,
  registerMotionDoc,
  stickerAssetById,
  unregisterMotionDoc
} from '@kb/preview-engine'
import type { AgentChatMessage } from '../../../shared/agentChat'
import { runAgentTurn, type AgentRunEvent } from '../lib/agentRun'
// 只拿类型：agentStore → learnTools → 本文件已经是一条引用链，再运行时反向 import 就成环了
import type { AgentDraftImage, AgentDraftText, AgentMessageText } from './agentStore'
import type { ChatAttachSink } from '../lib/chatAttach'
import { needsFallbackReply } from '../lib/agentLoopPolicy'
import { motionDesignScene } from '../lib/motionDesignTools'
import { blankDocText, DOC_TEXT_LIMIT, formatDoc, inspectDocText, isBlankDocText, type DocStatus } from '../lib/motionDocText'
import { persistRead, persistWrite, storeAction, storeFail, storeNoop, trackedSet } from '../lib/storeLog'
import { customDocInfo, customDocJson, noteCustomDoc, saveCustomDocAsAsset } from '../lib/customAssets'
import { useEditor } from '../store'

/**
 * 动效设计窗口的 store。
 *
 * 结构照着 `agentStore.ts` 来（同一套三态浮层、同一套流式批量提交、同一把会话锁），
 * 差别在两头：
 * - 去掉了技能、工作流、侧栏页签 —— 这个窗口只做一件事，不需要那些
 * - 多了 `docText`：编辑区里那段 JSON 是**单一真相**，AI 写它、用户改它、预览读它
 *
 * 为什么不复用 agentStore：会话历史、运行状态、草稿全都得按窗口分开，
 * 复用就等于两个窗口共享一个对话，用户在设计窗口发的话会出现在剪辑窗口里。
 */

export type MotionDesignRole = 'user' | 'assistant' | 'system' | 'tool'
export type MotionDesignDockMode = 'hidden' | 'float' | 'docked'
export type MotionDesignNoteKind = 'note' | 'error' | 'continue'

export type MotionDesignMessage = {
  id: string
  role: MotionDesignRole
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
  /**
   * 图片：渲染出来的预览图、用户附的图（只在内存里传给模型，持久化时丢掉）。
   * 用户附的图另在正文里写一行「[附图N：…]」，重开窗口后人和模型都还知道这里给过什么、能引用哪个文件。
   */
  images?: Array<{ mime: 'image/jpeg' | 'image/png'; data: string }>
  /** 用户附的文档 / 文本。content 只在内存里（持久化时剥掉，只留名字、字数、路径），同 agentStore */
  texts?: AgentMessageText[]
  noteKind?: MotionDesignNoteKind
  streaming?: boolean
}

/**
 * 输入框里待发送的图（只在内存里，理由同 agentStore 的 AgentDraftImage）。
 * `sourcePath`：能直接写进 image 图层 src 的文件（见 lib/chatAttach.ts 的 keepImageFile）；
 * 视频抽出来的帧没有文件，只能当参考。
 */
export type MotionDraftImage = AgentDraftImage & { sourcePath?: string }

/**
 * 附件额度，和剪辑对话（agentStore）同一套数：一条消息最多 6 张图、6 份文档，
 * 单份文档最多带 3 万字、一条消息的文档加起来 4 万字。数字照抄而不是 import：见文件顶部 import 的说明。
 */
export const MOTION_MAX_DRAFT_IMAGES = 6
export const MOTION_MAX_DRAFT_TEXTS = 6
const ATTACH_TEXT_MAX_CHARS = 30_000
const ATTACH_TEXT_TOTAL_MAX_CHARS = 40_000
const ATTACH_TEXT_MIN_ROOM = 1_000

export type MotionDesignChat = {
  id: string
  title: string
  updatedAt: string
  messages: MotionDesignMessage[]
}

export type MotionDesignRect = { x: number; y: number; width: number; height: number }

export type MotionDesignRunState = {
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

type MotionDesignState = {
  mode: MotionDesignDockMode
  rect: MotionDesignRect | null
  chats: MotionDesignChat[]
  activeChatId: string
  providerId: string
  modelId: string
  draft: string
  /** 待发送的附图（只在内存里） */
  draftImages: MotionDraftImage[]
  /** 待发送的文档 / 文本（只在内存里） */
  draftTexts: AgentDraftText[]
  run: MotionDesignRunState
  sending: boolean
  /** 编辑区里的 JSON 原文。**这是文档的唯一真相。** */
  docText: string
  /** `docText` 的校验结果。跟着 docText 一起更新，UI 与预览都读它，不各自再 parse 一遍 */
  status: DocStatus
  /** 预览的进度点 0..1 */
  previewProgress: number
  /** 预览是否在循环播放 */
  playing: boolean
  /**
   * 当前这份设计**上一次存下来**的 id。只用来决定「更新」按钮更新谁。
   *
   * 「新设计」和「重置」都会清掉它 —— 以前 newChat 不清，于是下一个设计一保存就把
   * 上一个作品顶掉了（这是用户报的「保存是一次性的，下次设计会覆盖之前的」）。
   */
  savedId: string | null
  /** 上一次存在哪：工程缓存还是资产 */
  savedScope: 'cache' | 'asset' | null
  /** 保存目标：动效面板「自定义」还是贴纸动画面板「自定义」 */
  saveTarget: MotionSaveTarget
  /** 保存时直接存成资产（所有工程通用、清缓存不丢）。默认存工程缓存 */
  saveAsAsset: boolean
  setSaveTarget: (target: MotionSaveTarget) => void
  setSaveAsAsset: (on: boolean) => void
  openFloat: (rect: MotionDesignRect) => void
  dock: () => void
  hide: () => void
  setRect: (rect: MotionDesignRect) => void
  setDraft: (value: string) => void
  /** 往输入框里附一张图。超过上限时拒绝并说明 */
  attachDraftImage: (image: Omit<MotionDraftImage, 'id'>) => { ok: boolean; message: string }
  /** 往输入框里附一份文档 / 文本（同一路径不重复附；超长截断） */
  attachDraftText: (text: Omit<AgentDraftText, 'id'>) => { ok: boolean; message: string }
  removeDraftAttachment: (id: string) => void
  /** 清空附件。onlyImages：只去掉附图（当前模型不能看图时「去掉附图再发」） */
  clearDraftAttachments: (options?: { onlyImages?: boolean }) => void
  setModel: (providerId: string, modelId: string) => void
  newChat: () => void
  selectChat: (id: string) => void
  deleteChat: (id: string) => void
  sendDraft: () => void
  stop: () => void
  resume: () => void
  /** 改编辑区内容（用户手敲、AI 写入、载入现有资产都走这里） */
  setDocText: (text: string) => void
  /** 重置成一份能跑的空白模板 */
  resetDoc: () => void
  setPreviewProgress: (progress: number) => void
  setPlaying: (playing: boolean) => void
  /**
   * 保存。返回结果给调用方（按钮显示提示、工具回给模型）。
   *
   * - mode 'new'（默认，除非明确在改上一次存的那份）：分配一个新 id，**永不覆盖**已有作品
   * - mode 'update'：覆盖上一次存的那份（savedId）
   * - target：进动效面板还是贴纸动画面板的「自定义」
   * - asAsset：存成资产（所有工程通用），否则存当前工程缓存
   */
  saveDoc: (options?: MotionSaveOptions) => Promise<{ ok: boolean; message: string; id?: string }>
  /** 把上一次存在工程缓存里的那份转成资产 */
  promoteSavedToAsset: () => Promise<{ ok: boolean; message: string }>
  /**
   * 把一份已存的自定义动效 / 贴纸载回编辑区继续改（之后「更新」改的就是它）。
   *
   * 编辑区里有**没保存的改动**、或者动效设计的 AI 正在跑时默认拒绝（返回 busy / dirty），
   * 免得把用户手上的设计冲掉；用户确认过要替换时传 force。
   */
  loadSavedDoc: (id: string, options?: { force?: boolean }) => { ok: boolean; message: string; dirty?: boolean; busy?: boolean }
  /** 编辑区里的内容有没有没保存的改动（和上一次存的那份不同；没存过时 = 不是空白模板） */
  hasUnsavedDesign: () => boolean
}

export type MotionSaveTarget = 'motion' | 'sticker'

export type MotionSaveOptions = {
  mode?: 'new' | 'update'
  target?: MotionSaveTarget
  name?: string
  asAsset?: boolean
}

const STORAGE_KEY = 'kb.motionDesign.v1'

function uid(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().slice(0, 8)}`
}

function now(): string {
  return new Date().toISOString()
}

function idleRun(): MotionDesignRunState {
  return {
    running: false,
    startedAt: 0,
    round: 0,
    maxRounds: 0,
    liveTool: null,
    answering: false,
    thinkingNow: false,
    usage: null,
    toolRuns: 0,
    toolFails: 0
  }
}

function blankChat(): MotionDesignChat {
  return { id: uid('mdchat'), title: '新设计', updatedAt: now(), messages: [] }
}

type PersistShape = {
  rect: MotionDesignRect | null
  chats: MotionDesignChat[]
  activeChatId: string
  providerId: string
  modelId: string
  docText: string
  savedId: string | null
  savedScope?: 'cache' | 'asset' | null
  saveTarget?: MotionSaveTarget
  saveAsAsset?: boolean
}

function loadPersist(): PersistShape | null {
  const parsed = persistRead<PersistShape | null>('motionDesign', STORAGE_KEY, null)
  if (parsed) {
    storeAction('motionDesign', 'load', {
      会话数: parsed.chats?.length ?? 0,
      文档字数: parsed.docText?.length ?? 0,
      savedId: parsed.savedId ?? '(未保存)'
    })
  }
  return parsed
}

function persist(state: MotionDesignState): void {
  const chats = state.chats.map((chat) => ({
    ...chat,
    messages: chat.messages.map((message) => {
      const { images: _images, streaming: _streaming, texts, ...rest } = message
      return {
        ...rest,
        // 文档正文不进本地存储（一份就能几万字）；名字、字数、路径留着给气泡显示，正文里那行「[附文本…]」记着附过什么
        ...(texts?.length ? { texts: texts.map(({ content: _content, ...meta }) => meta) } : {}),
        content: message.content.length > 4000 ? `${message.content.slice(0, 4000)}…（已截断）` : message.content,
        thinking:
          message.thinking && message.thinking.length > 2000
            ? `${message.thinking.slice(0, 2000)}…（已截断）`
            : message.thinking
      }
    })
  }))
  /**
   * `docText` **不截断**。
   *
   * 消息可以截（模型下一轮会重新拿到当前文档），但文档本身截一刀就是毁掉用户的成果。
   * 超长的宁可整个不存并留一条警告，也不要存一份打开后 JSON 语法就错的半截文档。
   */
  const tooLong = state.docText.length > DOC_TEXT_LIMIT
  if (tooLong) {
    storeNoop('motionDesign', 'persist.docText', '文档超过长度上限，本次不写入本地存储', {
      字数: state.docText.length,
      上限: DOC_TEXT_LIMIT
    })
  }
  const payload: PersistShape = {
    rect: state.rect,
    chats,
    activeChatId: state.activeChatId,
    providerId: state.providerId,
    modelId: state.modelId,
    docText: tooLong ? '' : state.docText,
    savedId: state.savedId,
    savedScope: state.savedScope,
    saveTarget: state.saveTarget,
    saveAsAsset: state.saveAsAsset
  }
  persistWrite('motionDesign', STORAGE_KEY, JSON.stringify(payload))
}

/** 分配一个没人用过的文档 id：内置、自定义（动效 / 贴纸 / 效果）都不能撞。 */
function freshDocId(): string {
  for (let i = 0; i < 50; i += 1) {
    const id = `mg-${crypto.randomUUID().slice(0, 8)}`
    if (!motionAssetById(id) && !stickerAssetById(id) && !customDocInfo(id)) return id
  }
  return `mg-${Date.now().toString(36)}`
}

/** 同一个面板的「自定义」里撞名就加序号：同名本身不冲突，但用户分不清哪个是哪个。 */
function uniqueDocName(name: string, target: MotionSaveTarget, selfId: string | null): string {
  const taken = new Set(
    (target === 'sticker' ? allStickerAssets() : allMotionAssets())
      .filter((item) => item.category === 'custom' && item.id !== selfId)
      .map((item) => item.name)
  )
  if (!taken.has(name)) return name
  // 已经带着序号的（上一次另存回写到编辑区的「标题条 (2)」）先去掉再编号，别叠成「标题条 (2) (2)」
  const base = name.replace(/\s\(\d+\)$/, '') || name
  if (!taken.has(base)) return base
  for (let index = 2; index < 1000; index += 1) {
    const next = `${base} (${index})`
    if (!taken.has(next)) return next
  }
  return `${base} (${Date.now().toString(36)})`
}

const saved = loadPersist()
const firstChat = saved?.chats?.[0] ?? blankChat()
const initialDoc = saved?.docText && saved.docText.trim() ? saved.docText : blankDocText()

/** 流式增量缓冲，理由同 agentStore：每个 token 一次 setState 会卡住主线程。 */
const FLUSH_MS = 60
let pendingText = ''
let pendingThinking = ''
let pendingToolPartial: string | null = null
let flushTimer: number | null = null
let activeAbort: AbortController | null = null
/** 本轮锁定的会话。不能在流式回调里读 activeChatId，用户中途切会话会把增量写错地方。 */
let activeChatIdForRun: string | null = null

export const useMotionDesign = create<MotionDesignState>((rawSet, get) => {
  const set = trackedSet<MotionDesignState>('motionDesign', rawSet, get)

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
            messages[index] = {
              ...item,
              content: item.content + text,
              thinking: thinking ? (item.thinking ?? '') + thinking : item.thinking
            }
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

  const append = (...items: MotionDesignMessage[]): void => {
    if (!items.length) return
    const chatId = targetChatId()
    set((state) => ({
      chats: state.chats.map((chat) =>
        chat.id === chatId ? { ...chat, updatedAt: now(), messages: [...chat.messages, ...items] } : chat
      )
    }))
  }

  const ensureStreamingAssistant = (): void => {
    const chatId = targetChatId()
    const chat = get().chats.find((item) => item.id === chatId)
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
          // 空气泡清掉，但带 toolCalls 的不能清：它是后面那些 tool 结果的锚，
          // 删了下一轮历史就变成孤立 tool 消息，请求会直接被厂商拒掉
          .filter(
            (item) =>
              !(
                item.role === 'assistant' &&
                !item.content.trim() &&
                !item.thinking?.trim() &&
                !item.toolCalls?.length
              )
          )
        return { ...chat, messages }
      })
    }))
  }

  const patchRun = (patch: Partial<MotionDesignRunState>): void => {
    set((state) => ({ run: { ...state.run, ...patch }, sending: patch.running ?? state.sending }))
  }

  /** 每轮开始把上一轮没收尾的流式气泡封口，重试时丢半段才不会连带删掉上一轮的话（同 agentStore） */
  const sealStreaming = (): void => {
    flushLive()
    const chatId = targetChatId()
    if (!get().chats.find((item) => item.id === chatId)?.messages.some((item) => item.streaming)) return
    set((state) => ({
      chats: state.chats.map((chat) =>
        chat.id === chatId
          ? { ...chat, messages: chat.messages.map((item) => (item.streaming ? { ...item, streaming: false } : item)) }
          : chat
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
        // write_motion_doc 的入参就是整份 JSON，能有几千字符。
        // 同样走批量提交，否则状态条一秒重渲染上百次
        const base = pendingToolPartial ?? live.partial
        pendingToolPartial = (base + event.delta).slice(-220)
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
          // 模型一句话不说直接调工具时没有流式气泡，必须补一条 —— assistant(toolCalls)
          // 必须排在它的 tool 结果前面，否则下一轮回灌就是一堆孤立 tool 消息
          append({
            id: uid('msg'),
            role: 'assistant',
            content: event.content,
            createdAt: now(),
            thinking: event.thinking || undefined,
            toolCalls: event.toolCalls
          })
        }
        break
      }
      case 'tool-start':
        patchRun({ liveTool: { name: event.name, partial: '' }, answering: false, thinkingNow: false, notice: undefined })
        break
      case 'tool-end': {
        const brief = ((): string => {
          try {
            const parsed = JSON.parse(event.content) as { message?: string }
            return parsed.message ?? ''
          } catch {
            return ''
          }
        })()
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
        patchRun({
          liveTool: null,
          toolRuns: get().run.toolRuns + 1,
          toolFails: get().run.toolFails + (event.ok ? 0 : 1)
        })
        break
      }
      case 'vision':
        append({
          id: uid('msg'),
          role: 'system',
          noteKind: 'note',
          content: `已渲染 ${event.count} 张预览，交给模型看`,
          createdAt: now()
        })
        break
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
      .map((item) => {
        // 文本附件：只有正文还在内存里的才带上（和剪辑对话同一套，agentRun 发请求前折叠成 <附件> 块）
        const texts = (item.texts ?? []).flatMap((text) =>
          text.content
            ? [{ name: text.name, content: text.content, chars: text.chars, truncated: text.truncated, path: text.path }]
            : []
        )
        return {
          role: item.role === 'system' ? 'system' : item.role,
          content: item.content,
          name: item.toolName,
          toolCallId: item.toolCallId,
          toolCalls: item.toolCalls,
          images: item.images,
          ...(texts.length ? { texts } : {})
        }
      })

  /** 把 store 的读写能力包成工具层要的 host。每轮现做，拿到的都是最新状态。 */
  const docHost = (): Parameters<typeof motionDesignScene>[0] => ({
    read: () => get().docText,
    write: (text) => get().setDocText(text),
    save: (options) => get().saveDoc(options),
    saved: () => ({
      id: get().savedId,
      scope: get().savedScope,
      target: get().saveTarget,
      asAsset: get().saveAsAsset
    }),
    projectSize: () => {
      const project = useEditor.getState().project
      return { width: project.width, height: project.height }
    }
  })

  /**
   * 真正发起一轮。
   *
   * `withAttachments`：把输入框里的附图 / 文档一起发出去并清空（发送按钮走这条；「继续」不带 ——
   * 用户刚附了一张图、还没写完话就点了继续，不该被顺手吞掉）。
   */
  const startTurn = (text: string, options?: { withAttachments?: boolean }): void => {
    if (get().run.running) {
      storeNoop('motionDesign', 'startTurn', '上一轮还在进行中', { running: true })
      return
    }
    const chatId = get().activeChatId
    const images = options?.withAttachments ? get().draftImages : []
    const texts = options?.withAttachments ? get().draftTexts : []
    if (text || images.length || texts.length) {
      /**
       * 附件在正文里一行一条：图本身挂在 images 上给模型看，持久化会剥掉图片，
       * 这几行是给「之后」用的 —— 重开窗口后人和模型都还知道这里附过什么。
       * 能直接用进动效的图（sourcePath）把路径写清楚：模型写 image 图层时 src 就填它。
       */
      const lines = [
        ...images.map(
          (image, index) =>
            `[附图${index + 1}：${image.label}${image.sourcePath ? `；可直接用进动效，image 图层 src 填：${image.sourcePath}` : '；只能当参考'}]`
        ),
        ...texts.map(
          (item, index) =>
            `[附文本${index + 1}：${item.name}（${item.chars} 字${item.truncated ? '，只带了前面一部分' : ''}${item.path ? `；路径：${item.path}` : ''}）]`
        )
      ]
      const content = [text, ...lines].filter(Boolean).join('\n')
      const user: MotionDesignMessage = {
        id: uid('msg'),
        role: 'user',
        content,
        createdAt: now(),
        ...(images.length ? { images: images.map((image) => ({ mime: image.mime, data: image.data })) } : {}),
        ...(texts.length
          ? {
            texts: texts.map((item) => ({
              name: item.name,
              kind: item.kind,
              chars: item.chars,
              truncated: item.truncated,
              ...(item.path ? { path: item.path } : {}),
              content: item.content
            }))
          }
          : {})
      }
      const title = text
        ? text.slice(0, 18)
        : images.length
          ? `参考图：${images[0]?.label ?? ''}`.slice(0, 18)
          : `文档：${texts[0]?.name ?? ''}`.slice(0, 18)
      set((state) => ({
        draft: '',
        ...(options?.withAttachments ? { draftImages: [], draftTexts: [] } : {}),
        chats: state.chats.map((chat) =>
          chat.id === chatId
            ? {
              ...chat,
              title: chat.messages.length ? chat.title : title,
              updatedAt: now(),
              messages: [...chat.messages, user]
            }
            : chat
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
    const turnStartedAt = performance.now()
    storeAction('motionDesign', 'startTurn', {
      chatId,
      providerId: get().providerId,
      modelId: get().modelId,
      历史消息数: history.length,
      本轮字数: text.length,
      附图: images.length || undefined,
      附文本: texts.length || undefined,
      文档状态: get().status.kind
    })

    void runAgentTurn({
      providerId: get().providerId,
      modelId: get().modelId,
      history,
      signal: abort.signal,
      onEvent: handleEvent,
      scene: motionDesignScene(docHost())
    })
      .then((result) => {
        settleStreaming()
        // 只看这一轮有没有正文（以前扫整个会话，这一轮空着收场时兜底回复永远补不上）
        const chat = get().chats.find((item) => item.id === chatId)
        if (needsFallbackReply(result, chat?.messages ?? [])) {
          append({ id: uid('msg'), role: 'assistant', content: result.content, createdAt: now() })
        }
        storeAction('motionDesign', 'startTurn.done', {
          chatId,
          ok: result.ok,
          aborted: Boolean(result.aborted),
          轮数用完: Boolean(result.exhausted),
          工具步数: get().run.toolRuns,
          工具失败: get().run.toolFails,
          文档状态: get().status.kind,
          耗时ms: Math.round(performance.now() - turnStartedAt)
        })
        set({ run: idleRun(), sending: false })
        activeAbort = null
        activeChatIdForRun = null
        persist(get())
      })
      .catch((error) => {
        settleStreaming()
        storeFail('motionDesign', 'startTurn', error, {
          chatId,
          providerId: get().providerId,
          耗时ms: Math.round(performance.now() - turnStartedAt)
        })
        append({
          id: uid('msg'),
          role: 'system',
          noteKind: 'error',
          content: error instanceof Error ? error.message : '对话失败',
          createdAt: now()
        })
        set({ run: idleRun(), sending: false })
        activeAbort = null
        activeChatIdForRun = null
        persist(get())
      })
  }

  return {
    mode: 'hidden',
    rect: saved?.rect ?? null,
    chats: saved?.chats?.length ? saved.chats : [firstChat],
    activeChatId:
      saved?.activeChatId && saved.chats?.some((item) => item.id === saved.activeChatId)
        ? saved.activeChatId
        : firstChat.id,
    providerId: saved?.providerId ?? 'qwen',
    modelId: saved?.modelId ?? '',
    draft: '',
    draftImages: [],
    draftTexts: [],
    run: idleRun(),
    sending: false,
    docText: initialDoc,
    status: inspectDocText(initialDoc),
    previewProgress: 0,
    playing: true,
    savedId: saved?.savedId ?? null,
    savedScope: saved?.savedScope ?? null,
    saveTarget:
      saved?.saveTarget === 'sticker' || saved?.saveTarget === 'motion'
        ? saved.saveTarget
        : (() => {
          const status = inspectDocText(initialDoc)
          return status.kind === 'ok' && status.doc.kind === 'sticker' ? 'sticker' : 'motion'
        })(),
    saveAsAsset: Boolean(saved?.saveAsAsset),
    setSaveTarget: (saveTarget) => {
      storeAction('motionDesign', 'setSaveTarget', { saveTarget })
      set({ saveTarget })
      persist(get())
    },
    setSaveAsAsset: (saveAsAsset) => {
      set({ saveAsAsset })
      persist(get())
    },
    openFloat: (rect) => {
      set({ mode: 'float', rect })
      persist(get())
    },
    dock: () => {
      set({ mode: 'docked' })
      persist(get())
    },
    hide: () => {
      set({ mode: 'hidden' })
      persist(get())
    },
    setRect: (rect) => {
      set({ rect })
      persist(get())
    },
    setDraft: (draft) => set({ draft }),
    attachDraftImage: (image) => {
      if (get().draftImages.length >= MOTION_MAX_DRAFT_IMAGES) {
        storeNoop('motionDesign', 'attachDraftImage', '附图已达上限', { 上限: MOTION_MAX_DRAFT_IMAGES })
        return { ok: false, message: `一条消息最多附 ${MOTION_MAX_DRAFT_IMAGES} 张图，先删掉几张再加` }
      }
      if (!image.data) return { ok: false, message: '图片是空的' }
      const item: MotionDraftImage = { ...image, id: uid('img') }
      storeAction('motionDesign', 'attachDraftImage', {
        label: image.label,
        尺寸: `${image.width}x${image.height}`,
        字节: image.data.length,
        可用进动效: Boolean(image.sourcePath)
      })
      set((state) => ({ draftImages: [...state.draftImages, item] }))
      return { ok: true, message: `已把${image.label}放进动效设计输入框` }
    },
    attachDraftText: (text) => {
      // 规则和剪辑对话（agentStore.attachDraftText）一致：同一路径不重复附、单份 / 总量都有上限
      const content = text.content.trim()
      if (!content) return { ok: false, message: `「${text.name}」里没有文字` }
      const path = text.path?.trim()
      if (path && get().draftTexts.some((item) => item.path === path)) {
        return { ok: true, message: `「${text.name}」已经在输入框里了` }
      }
      if (get().draftTexts.length >= MOTION_MAX_DRAFT_TEXTS) {
        return { ok: false, message: `一条消息最多附 ${MOTION_MAX_DRAFT_TEXTS} 份文档 / 文本，先删掉几份再加` }
      }
      const used = get().draftTexts.reduce((sum, item) => sum + item.content.length, 0)
      const room = ATTACH_TEXT_TOTAL_MAX_CHARS - used
      if (room < ATTACH_TEXT_MIN_ROOM) {
        return {
          ok: false,
          message: `这条消息里的文档加起来已经有 ${used} 字，再附就超出能带进对话的量了。先发出去，下一条再附「${text.name}」`
        }
      }
      const limit = Math.min(ATTACH_TEXT_MAX_CHARS, room)
      const clipped = content.length > limit
      const item: AgentDraftText = {
        ...text,
        ...(path ? { path } : {}),
        id: uid('text'),
        content: clipped ? content.slice(0, limit) : content,
        chars: Math.max(text.chars, content.length),
        truncated: text.truncated || clipped
      }
      storeAction('motionDesign', 'attachDraftText', { name: item.name, kind: item.kind, 字数: item.chars, 截断: item.truncated })
      set((state) => ({ draftTexts: [...state.draftTexts, item] }))
      return {
        ok: true,
        message: item.truncated
          ? `已附上「${item.name}」（共 ${item.chars} 字，太长了只带前 ${item.content.length} 字）`
          : `已附上「${item.name}」（${item.chars} 字）`
      }
    },
    removeDraftAttachment: (id) =>
      set((state) => ({
        draftImages: state.draftImages.filter((item) => item.id !== id),
        draftTexts: state.draftTexts.filter((item) => item.id !== id)
      })),
    clearDraftAttachments: (options) =>
      set(options?.onlyImages ? { draftImages: [] } : { draftImages: [], draftTexts: [] }),
    setModel: (providerId, modelId) => {
      set({ providerId, modelId })
      persist(get())
    },
    newChat: () => {
      const chat = blankChat()
      /**
       * 新设计 = 和上一个作品脱钩：清掉 savedId，下一次保存一定是「新的」。
       *
       * 以前这里不清，于是第二个设计一保存就按「更新」把第一个顶掉 —— 用户看到的就是
       * 「保存是一次性的，下次设计的会覆盖之前的」。编辑区内容保留（可能想在上一个的基础上改），
       * 但它已经不再指向那份存档了。
       */
      set((state) => ({
        chats: [chat, ...state.chats],
        activeChatId: chat.id,
        draft: '',
        savedId: null,
        savedScope: null
      }))
      persist(get())
    },
    selectChat: (id) => set({ activeChatId: id }),
    deleteChat: (id) => {
      set((state) => {
        const chats = state.chats.filter((item) => item.id !== id)
        const next = chats.length ? chats : [blankChat()]
        const activeChatId = state.activeChatId === id ? next[0].id : state.activeChatId
        return { chats: next, activeChatId }
      })
      persist(get())
    },
    sendDraft: () => {
      const text = get().draft.trim()
      const attached = get().draftImages.length + get().draftTexts.length
      if (!text && !attached) {
        storeNoop('motionDesign', 'sendDraft', '草稿为空')
        return
      }
      // 只附了东西没写字也能发：附图 → 按图做；文档 → 按文档里的内容做
      const fallback = get().draftImages.length
        ? '参考附图做一个动效：先说说你从图里看到的版式、配色和元素，再动手写文档。'
        : '按附件里的内容做一个动效：先说说打算怎么设计，再动手写文档。'
      startTurn(text || fallback, { withAttachments: true })
    },
    stop: () => {
      if (!activeAbort) {
        storeNoop('motionDesign', 'stop', '当前没有在运行的请求')
        return
      }
      storeAction('motionDesign', 'stop', { 轮次: get().run.round, 工具步数: get().run.toolRuns })
      activeAbort.abort()
    },
    resume: () => {
      if (get().run.running) {
        storeNoop('motionDesign', 'resume', '上一轮还在进行中')
        return
      }
      storeAction('motionDesign', 'resume', {})
      startTurn('继续')
    },
    setDocText: (text) => {
      // 校验和文本一起更新：分开存就会出现「文本已改、状态还是旧的」的一瞬间，
      // 而预览正好在那一瞬间读到不一致的两半
      const status = inspectDocText(text)
      // 还没存过时，保存目标跟着文档的 kind 走（AI 写了 kind:"sticker" 就该默认进贴纸面板）
      const follow =
        !get().savedId && status.kind === 'ok' ? { saveTarget: (status.doc.kind === 'sticker' ? 'sticker' : 'motion') as MotionSaveTarget } : {}
      set({ docText: text, status, ...follow })
      persist(get())
    },
    resetDoc: () => {
      const text = blankDocText()
      storeAction('motionDesign', 'resetDoc', {})
      set({ docText: text, status: inspectDocText(text), savedId: null, savedScope: null, previewProgress: 0 })
      persist(get())
    },
    setPreviewProgress: (progress) => set({ previewProgress: Math.min(1, Math.max(0, progress)) }),
    setPlaying: (playing) => set({ playing }),
    saveDoc: async (options = {}) => {
      const status = get().status
      if (status.kind !== 'ok') {
        const why =
          status.kind === 'empty'
            ? '编辑区是空的'
            : status.kind === 'syntax'
              ? `JSON 语法错误${status.line ? `（第 ${status.line} 行）` : ''}：${status.message}`
              : status.message
        storeNoop('motionDesign', 'saveDoc', why)
        return { ok: false, message: `保存失败：${why}` }
      }
      const doc = status.doc
      const target: MotionSaveTarget = options.target ?? get().saveTarget
      const savedId = get().savedId
      const savedInfo = savedId ? customDocInfo(savedId) : null
      const savedAlive = Boolean(savedId && (savedInfo || motionAssetById(savedId) || stickerAssetById(savedId)))
      /**
       * 默认「保存为新的」—— **永不覆盖**已有作品。只有明确传 mode:'update' 才覆盖上一次存的那一份
       * （界面上的「更新」按钮、AI 明确说要改这一个）。不按「id 没变」去推断：
       * 编辑区里的文档几乎总是保留着上一次的 id，推断的结果就是「再做一个」也会把上一个顶掉。
       */
      const mode = options.mode ?? 'new'
      if (mode === 'update' && (!savedId || !savedAlive)) {
        return { ok: false, message: '这份设计还没存过（或存档已被清理），请用「保存为新的」' }
      }
      const wantAsset = options.asAsset ?? get().saveAsAsset
      let id = mode === 'update' ? (savedId as string) : freshDocId()
      if (mode === 'update' && savedInfo?.scope === 'asset' && savedInfo.category !== target) {
        return {
          ok: false,
          message: '这份已经是资产，资产的分类不能在软件里改（资产只能手动删除）。想换到另一个面板请「保存为新的」'
        }
      }
      const scope: 'cache' | 'asset' = mode === 'update' && savedInfo?.scope === 'asset' ? 'asset' : wantAsset ? 'asset' : 'cache'
      const name = uniqueDocName((options.name ?? doc.name).trim() || '未命名设计', target, mode === 'update' ? id : null)

      const register = (docId: string): ReturnType<typeof registerMotionDoc> => {
        const next = { ...doc, id: docId, kind: target, name }
        // 编辑区回写成实际存下的样子：AI 和用户接下来看到的就是真实的 id / kind / 名字
        const text = formatDoc(next)
        set({ docText: text, status: inspectDocText(text) })
        // 同 id 旧注册先撤（update 时 kind 可能变了：动效 → 贴纸）
        unregisterMotionDoc(docId)
        return registerMotionDoc(next)
      }

      let registered = register(id)
      if (!registered.ok) {
        storeNoop('motionDesign', 'saveDoc', registered.message, { id })
        return { ok: false, message: `保存失败：${registered.message}` }
      }
      // 落盘。写不进去也不回滚内存里的注册 —— 本次会话里用户还能用上，
      // 只是下次启动会丢；把这个差别明确告诉他，比假装成功好
      let persisted = false
      let diskMessage = ''
      let diskPath = ''
      for (let attempt = 0; attempt < 2; attempt += 1) {
        try {
          const json = formatDoc({ ...doc, id, kind: target, name })
          const result = await window.desktop.saveMotionDoc(id, json, {
            scope,
            category: target,
            noOverwrite: mode === 'new'
          })
          if (!result.ok && result.exists && mode === 'new' && attempt === 0) {
            // 极小概率撞上磁盘上已有的 id（别的工程缓存带过来的）：换一个 id 重来，绝不覆盖
            unregisterMotionDoc(id)
            id = freshDocId()
            registered = register(id)
            continue
          }
          persisted = result.ok
          diskMessage = result.message
          diskPath = result.path ?? ''
          if (result.ok) noteCustomDoc(id, { scope, category: target, path: diskPath }, json)
        } catch (error) {
          persisted = false
          diskMessage = error instanceof Error ? error.message : '写文件失败'
        }
        break
      }
      set({ savedId: id, savedScope: persisted ? scope : null, saveTarget: target })
      // 面板的列表是 useMemo 算的，不敲一下版本号不会刷新；再发一个定位信号让面板切到「自定义」
      useEditor.getState().bumpCustomAssets()
      useEditor.getState().focusCustomAsset(target, id)
      persist(get())
      const where = target === 'sticker' ? '贴纸动画' : '动效'
      const place = scope === 'asset' ? '资产（所有工程通用，只能在资产目录手动删除）' : '当前工程缓存'
      storeAction('motionDesign', 'saveDoc', { id, mode, target, scope, 落盘: persisted })
      return {
        ok: true,
        id,
        message: persisted
          ? `已${mode === 'update' ? '更新' : '保存'}「${name}」到${where}面板的「自定义」（存在${place}）`
          : `已加入${where}面板，但写文件失败（${diskMessage}）—— 本次会话可用，重启后会丢`
      }
    },

    promoteSavedToAsset: async () => {
      const id = get().savedId
      if (!id) return { ok: false, message: '这份设计还没保存过' }
      if (get().savedScope === 'asset') return { ok: true, message: '已经是资产了' }
      const result = await saveCustomDocAsAsset(id)
      if (result.ok) {
        set({ savedScope: 'asset' })
        persist(get())
      }
      storeAction('motionDesign', 'promoteSavedToAsset', { id, ok: result.ok })
      return result
    },

    hasUnsavedDesign: () => {
      const text = get().docText.trim()
      if (!text) return false
      const savedId = get().savedId
      const savedJson = savedId ? customDocJson(savedId) : null
      if (savedJson) {
        try {
          return formatDoc(JSON.parse(savedJson)).trim() !== text
        } catch {
          return true
        }
      }
      // 起点模板的 id 每次随机：换掉 id 再比，没动过的空白模板不算没保存的设计
      return !isBlankDocText(text)
    },

    loadSavedDoc: (id, options = {}) => {
      if (get().run.running) {
        storeNoop('motionDesign', 'loadSavedDoc', '动效设计的 AI 正在运行', { id })
        return { ok: false, busy: true, message: '动效设计窗口的 AI 正在干活，等它这一轮做完（或停止）再载入' }
      }
      if (!options.force && get().hasUnsavedDesign()) {
        storeNoop('motionDesign', 'loadSavedDoc', '编辑区有没保存的设计', { id })
        return {
          ok: false,
          dirty: true,
          message: '动效设计窗口里有还没保存的设计，载入会把它替换掉。先在那边「保存为新的」，或确认替换后再载入'
        }
      }
      const json = customDocJson(id)
      const info = customDocInfo(id)
      if (!json || !info) {
        storeNoop('motionDesign', 'loadSavedDoc', '找不到这份文档的原文', { id })
        return { ok: false, message: '找不到这份文档的原文（可能不是在动效设计里做的）' }
      }
      if (info.category === 'effect') {
        return { ok: false, message: '这是自定义效果（分屏 / 花字…），请在 AI 对话里修改它' }
      }
      let text = json
      try {
        text = formatDoc(JSON.parse(json))
      } catch {
        // 原文坏了就原样放进去，编辑区会标出语法错误
      }
      const chat = blankChat()
      const status = inspectDocText(text)
      set((state) => ({
        chats: [{ ...chat, title: `编辑：${status.kind === 'ok' ? status.doc.name : id}` }, ...state.chats],
        activeChatId: chat.id,
        docText: text,
        status,
        // 插件提供的文档是只读的（改的是插件目录里的文件）：载入后只能「保存为新的」
        savedId: info.scope === 'plugin' ? null : id,
        savedScope: info.scope === 'plugin' ? null : info.scope,
        saveTarget: info.category === 'sticker' ? 'sticker' : 'motion',
        previewProgress: 0
      }))
      storeAction('motionDesign', 'loadSavedDoc', { id, scope: info.scope })
      persist(get())
      return { ok: true, message: '已载入，改完点「更新」覆盖这一份，或「保存为新的」另存一份' }
    }
  }
})

/**
 * 动效设计输入框的附件落点（lib/chatAttach.ts 的 ChatAttachSink）：读文件、缩图、读文档的规则和剪辑对话共用，
 * 差别见 chatAttach.ts 文件头 ——
 * - 没有抽帧工具：不给 attachVideoPath，视频在附件阶段均匀抽几帧当图附上；
 * - 附图要能直接用进动效：keepImageFiles，图片存一份到工程缓存，把可引用的路径交给模型；
 * - 附件就是在这个窗口里附的：不给 reveal，不去打开剪辑对话窗口。
 */
export const motionAttachSink: ChatAttachSink = {
  where: '动效设计输入框',
  maxImages: MOTION_MAX_DRAFT_IMAGES,
  maxTexts: MOTION_MAX_DRAFT_TEXTS,
  imageCount: () => useMotionDesign.getState().draftImages.length,
  textCount: () => useMotionDesign.getState().draftTexts.length,
  attachImage: (image) => useMotionDesign.getState().attachDraftImage(image),
  attachText: (text) => useMotionDesign.getState().attachDraftText(text),
  keepImageFiles: true
}
