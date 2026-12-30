import { forgetArticleDialogs } from '../lib/quickFlow/quickFlowTools'
import { create } from 'zustand'
import type { AgentChatMessage } from '../../../shared/agentChat'
import { runAgentTurn, type AgentRunEvent } from '../lib/agentRun'
import type { ManualUpload } from '../../../shared/manualUpload'
import { visibleEditorState } from '../store'
import { forgetUserTurns, noteUserTurn } from '../lib/agentTaint'
import type { ToolDialogLine } from '../lib/toolSession'
import { needsFallbackReply } from '../lib/agentLoopPolicy'
import { LEARN_SCENE } from '../lib/learnTools'
import { beginPreEditTurn, endPreEditTurn, clearPreEditSessions } from '../lib/preEdit/preEditSession'
import { BUILTIN_SKILLS, allSkills, findSkill, type AgentSkill } from '../lib/agentSkills'
import { subscribeCustomSkills } from '../lib/customSkills'
import { genrePreset, type GenreId } from '../lib/genrePresets'
import { agentPlanSnapshot, clearAllAgentPlans, clearAgentPlan, setAgentPlan } from '../lib/agentPlan'
import { addRunStats, runStatsLine, type AgentRunStats } from '../lib/agentRunStats'
import {
  LOCAL_MESSAGE_MAX,
  LOCAL_THINKING_MAX,
  chatsForProject,
  mergeChats,
  parseAgentProjectData,
  restorablePlanSteps,
  sanitizeChats,
  slimChats,
  type AgentProjectData
} from '../lib/agentSessionMerge'
import { persistRead, persistWrite, storeAction, storeFail, storeNoop, trackedSet } from '../lib/storeLog'

export type AgentRole = 'user' | 'assistant' | 'system' | 'tool'
/**
 * 对话窗口现在显示哪一页：chats = 对话页（左边一条触发条，鼠标移上去浮出会话列表）；
 * 其余 = 「技能与任务」页左侧选中的分页。
 * 选技能、用风格、跑一键任务、新建 / 切换会话都会把它设回 chats（= 切回对话页）。
 */
export type AgentSideTab = 'chats' | AgentHubTab
/** 「技能与任务」页的分页，恢复上次选择时也用这一份列表校验。 */
export const AGENT_HUB_TABS = ['skills', 'tools', 'styles', 'industrySkills', 'workflows', 'profile'] as const
export type AgentHubTab = (typeof AGENT_HUB_TABS)[number]
export function isAgentHubTab(value: unknown): value is AgentHubTab {
  return typeof value === 'string' && (AGENT_HUB_TABS as readonly string[]).includes(value)
}
export type AgentDockMode = 'hidden' | 'float' | 'docked'

/** 系统提示行的种类：轮数用完、被停止、工具集体失败之类的旁注。 */
export type AgentNoteKind = 'note' | 'error' | 'continue'

export type AgentMessage = {
  id: string
  role: AgentRole
  content: string
  createdAt: string
  manualUpload?: ManualUpload[]
  /** assistant 的思考内容（UI 里折叠显示） */
  thinking?: string
  /** role=tool 时的工具名 */
  toolName?: string
  /** tool 结果要回灌给模型时用 */
  toolCallId?: string
  /** assistant 消息里带的工具调用 */
  toolCalls?: Array<{ id: string; name: string; arguments: string }>
  /** role=tool：这次调用的入参（UI 里做摘要），成败，耗时 */
  toolArgs?: string
  /** role=tool：给人看的一句话结果。content 里存的是完整结果（要回灌给模型） */
  toolBrief?: string
  toolOk?: boolean
  toolMs?: number
  toolEdits?: string[]
  toolImages?: number
  /** 抽帧画面（只在内存里传给模型，持久化时丢掉） */
  images?: Array<{ mime: 'image/jpeg' | 'image/png'; data: string }>
  /**
   * 用户附的文本类附件（文档 / 代码 / 字幕 / 粘贴的长文本）。
   * content 只在内存里（持久化时剥掉，只留名字、字数、路径给界面显示和重读）。
   */
  texts?: AgentMessageText[]
  /** role=system 时的旁注类型 */
  noteKind?: AgentNoteKind
  /**
   * role=user 时这条话是谁写的：`workflow` = 一键任务的预置请求（程序写的，不是用户亲口说的）。
   *
   * 要分开是因为有的工具得知道「用户说过什么」—— 比如用户是否亲口要求 AI 生成（不能把预置工作流的话当用户授权）、
   * Vox2 的 reelSession 也会记录用户提到视频的原话供日志使用。
   */
  origin?: 'workflow'
  /** 抓帧旁注回灌给模型时用的提问语（配合 images，见 buildHistory） */
  visionNote?: string
  /** 这条消息是否还在流式写入中（UI 用来显示光标、隐藏复制按钮） */
  streaming?: boolean
  /**
   * 这一轮的用时和 token（贴在一轮的收尾回复上，界面在气泡下面显示一行）。
   *
   * 单独一个字段、不拼进 content：content 要回灌给模型、会被「复制」带走、会被历史裁剪截断，
   * 统计数字混进去这几处都不对。buildHistory 只拷固定字段，这个不会进模型的上下文。
   */
  runStats?: AgentRunStats
}

/** 对话模式：edit = 剪辑（默认）；learn = 学习复刻（看参考视频、复刻风格） */
export type AgentChatMode = 'edit' | 'learn'

export type AgentChat = {
  timelineId?: string
  providerId?: string
  modelId?: string
  id: string
  title: string
  updatedAt: string
  messages: AgentMessage[]
  /**
   * 这个会话是哪种模式。老存档没有这个字段 = 剪辑。
   *
   * 模式跟着会话走而不是全局开关：两种模式的提示词和工具清单完全不同，
   * 同一段历史换一套提示词接着聊，模型会被前面的上下文带偏（拿学习的帧当素材往时间线上放）。
   */
  mode?: AgentChatMode
  /**
   * 这个会话的题材（genrePresets 的 id）。不写 = 跟随画像里的默认题材（也可能没有）。
   * 跟着会话走：同一个用户今天剪美妆、明天剪财经，题材是这条视频的属性，不是全局设置。
   */
  genre?: GenreId
  /**
   * 这个会话最近一次模型请求的用量（输入 = 当时整段上下文有多大）。
   * 输入框右下角的上下文额度圈按它算；运行状态在一轮结束时会清空，所以单独记在会话上（跟着会话持久化）。
   */
  lastUsage?: { inputTokens?: number; outputTokens?: number; at: string }
}

/**
 * 输入框里待发送的图片（时间线合成帧 / 粘贴的截图 / 拖进来的图片）。
 *
 * 只在内存里：base64 动辄几十万字符，进 localStorage 会撑爆存储。
 * 发出去之后挂在那条用户消息的 `images` 上（同样不持久化），
 * 正文里另写一行「[附图1：来源说明]」—— 重启后图没了，模型和用户也还知道这里曾经附过什么。
 */
export type AgentDraftImage = {
  id: string
  mime: 'image/jpeg' | 'image/png'
  data: string
  /** 来源说明，例如「时间线「主时间线」00:12:05 的合成画面」 */
  label: string
  width: number
  height: number
}

/** 输入框里待发送的文件引用（视频 / 图片 / 音频文件）。只传路径，由 AI 调工具去读，不把整段视频塞进上下文。 */
export type AgentDraftFile = {
  id: string
  path: string
  name: string
  kind: 'video' | 'image' | 'audio'
  /** 从素材库拖进来的：带上 assetId，剪辑工具可以直接用，不必再导入 */
  assetId?: string
}

/**
 * 输入框里待发送的文本类附件：读出来的文档（txt / md / docx / xlsx / pdf / 代码 / 字幕…）或粘贴的长文本。
 *
 * 和图片一样只在内存里。发出去之后挂在那条用户消息的 `texts` 上，发请求前由 agentRun
 * 折叠成正文里的 <附件> 块（单独记账，不会把前面的历史挤掉）。
 */
export type AgentDraftText = {
  id: string
  /** 文件名，或「粘贴的文本」 */
  name: string
  source: 'file' | 'paste'
  /** 来自文件时的路径（内容不在上下文里了，AI 可以按路径重读） */
  path?: string
  /** 读法：text / docx / xlsx / pdf / paste */
  kind: string
  content: string
  /** 原文总字数 */
  chars: number
  /** content 是截断过的 */
  truncated: boolean
}

/** 消息上挂着的文本附件。content 不持久化（重启后只剩元信息） */
export type AgentMessageText = {
  name: string
  kind: string
  chars: number
  truncated?: boolean
  path?: string
  content?: string
}

/** 一条消息最多附几张图。再多模型也看不过来，而且每张都按固定成本占上下文预算。 */
export const MAX_DRAFT_IMAGES = 6
/** 一条消息最多附几个文件 */
export const MAX_DRAFT_FILES = 4
/** 一条消息最多附几份文本 / 文档 */
export const MAX_DRAFT_TEXTS = 6
/**
 * 单份文本附件最多带多少字进上下文。
 * 再长就截断，并在附件块里注明「后面还有多少字、可按路径重读」—— 一份几十万字的书整个塞进去，
 * 多数模型直接超上下文，少数塞得下的也会把对话本身挤得什么都不剩。
 */
export const ATTACH_TEXT_MAX_CHARS = 30_000
/**
 * 一条消息里所有文本附件加起来最多带多少字（和 agentRun 的 TEXT_BUDGET 同一个数）。
 * 附第二份、第三份时按剩下的额度截；额度用完就拒绝 —— 不然输入框里显示「都附上了」，
 * 发出去却只有前一两份进了上下文，用户不会知道。
 */
export const ATTACH_TEXT_TOTAL_MAX_CHARS = 40_000
/** 剩下的额度少于这么多就不收了（截成几百字的附件没什么用） */
const ATTACH_TEXT_MIN_ROOM = 1_000

/**
 * 工作流 = 一键任务。
 *
 * 和改造前的区别：以前 applyWorkflow 是把「1. xxx 2. xxx」拼进输入框让用户自己再按发送，
 * 模型收到的只是一段编号文字。现在点一下就是：选中对应技能 → 预置步骤清单 → 直接发起，
 * 模型会先 load_skill 拿到真正的工作流再干活。
 */
/** 程序发起的一轮（runScripted）跑完的结果：ok = 正常收尾（没报错、没被停、没用完轮数也算 ok，由调用方看工具结果判断做没做成） */
export type ScriptedTurnOutcome = { ok: boolean; content: string; aborted: boolean; chatId: string; exhausted?: boolean; halted?: string }
export type AgentWorkflow = {
  id: string
  name: string
  description: string
  /** 关联的技能 slug（决定注入哪个 <selected_skill>） */
  skillSlug: string
  /** 直接发给模型的任务陈述 */
  request: string
  /** 预置的步骤清单，点下去就出现在界面上 */
  steps: string[]
}

export type AgentRect = {
  x: number
  y: number
  width: number
  height: number
}

/** 一次运行的实时状态。全部只在内存里，不持久化。 */
export type AgentRunState = {
  running: boolean
  /** 用来算已耗时 */
  startedAt: number
  round: number
  maxRounds: number
  /** 正在拼参数 / 正在执行的工具 */
  liveTool: { name: string; partial: string } | null
  /** 已经开始流式输出正文了（用来把「思考中」切成「正在回答」） */
  answering: boolean
  /** 正在流式产出思考内容 */
  thinkingNow: boolean
  usage: { inputTokens?: number; outputTokens?: number } | null
  toolRuns: number
  toolFails: number
  /** 状态条上临时顶替阶段文字的一句话（「网络抖动，第 N 次重试…」），下一段输出一到就清掉 */
  notice?: string
}

type AgentState = {
  mode: AgentDockMode
  rect: AgentRect | null
  sideTab: AgentSideTab
  chats: AgentChat[]
  activeChatId: string
  skills: AgentSkill[]
  workflows: AgentWorkflow[]
  providerId: string
  modelId: string
  draft: string
  /** 待发送的图片附件（只在内存里） */
  draftImages: AgentDraftImage[]
  /** 待发送的文件引用（只在内存里） */
  draftFiles: AgentDraftFile[]
  /** 待发送的文本 / 文档附件（只在内存里） */
  draftTexts: AgentDraftText[]
  /** 侧栏里显式选中的技能（会注入 <selected_skill>），可为空 */
  selectedSkillId: string | null
  run: AgentRunState
  runs: Record<string, AgentRunState>
  approvals: Record<string, boolean>
  setChatApproval: (allowed: boolean) => void
  bindTimeline: (timelineId: string) => void
  /** 兼容旧代码：等价于 run.running */
  sending: boolean
  openFloat: (rect: AgentRect) => void
  dock: () => void
  hide: () => void
  setRect: (rect: AgentRect) => void
  /** 切页：chats = 对话页；别的 = 「技能与任务」页的那个分页（同时记成 hubTab） */
  setSideTab: (tab: AgentSideTab) => void
  /**
   * 「技能与任务」页上次停在哪个分页：从对话页点切换按钮时回到这里。
   * 放在 store 里并持久化：选中技能会切回对话页、把那一页卸掉，组件里的 state 留不住。
   */
  hubTab: AgentHubTab
  setDraft: (value: string) => void
  draftFor: (id: string) => DraftState | undefined
  /** 往输入框里附一张图。超过上限时拒绝并说明 */
  attachDraftImage: (image: Omit<AgentDraftImage, 'id'>, chatId?: string) => { ok: boolean; message: string }
  /** 往输入框里附一个文件引用（同一路径不重复附） */
  attachDraftFile: (file: Omit<AgentDraftFile, 'id'>, chatId?: string) => { ok: boolean; message: string }
  /** 往输入框里附一份文本 / 文档（同一路径不重复附；超长截断到 ATTACH_TEXT_MAX_CHARS） */
  attachDraftText: (text: Omit<AgentDraftText, 'id'>, chatId?: string) => { ok: boolean; message: string }
  removeDraftAttachment: (id: string) => void
  clearDraftAttachments: () => void
  setModel: (providerId: string, modelId: string) => void
  newChat: () => void
  /**
   * 切换当前会话的模式。当前会话还是空的就直接改它；已经聊过了就新开一个该模式的会话
   * （换模式等于换提示词和工具，不能接着同一段历史聊）。
   */
  setChatMode: (mode: AgentChatMode) => void
  selectChat: (id: string) => void
  deleteChat: (id: string) => void
  /** 改会话标题（空标题忽略） */
  renameChat: (id: string, title: string) => void
  /** 设当前会话的题材；null = 跟随画像默认 */
  setChatGenre: (genre: GenreId | null) => void
  /**
   * 重试：删掉最后一条用户消息之后的所有内容（回复、工具卡、旁注），用同一句话重新跑一轮。
   * 注意它**不会撤销**上一轮已经改过的时间线 —— 界面在调用前负责提醒用户先撤销。
   */
  retryLast: () => { ok: boolean; message: string }
  /**
   * 编辑某条用户消息：把它的文字和还在内存里的附件放回输入框，并删掉这条消息及其后的全部历史。
   * 用户改完按发送就是「编辑后重发」。
   */
  editMessage: (messageId: string) => { ok: boolean; message: string }
  /** 把会话导出成 Markdown 文本（界面再交给保存对话框） */
  chatMarkdown: (id: string) => string
  selectSkill: (id: string | null) => void
  /** 一键跑一个工作流：选技能 + 预置计划 + 立即发起 */
  runWorkflow: (id: string) => void
  /**
   * 程序发起的一轮（快捷工作流的 AI 步骤）：在指定会话里（没有就新开一个）选好技能、发这段话，等这一轮跑完再返回。
   * 上一轮还在跑时返回 null。不走「剪辑前先出效果图」。
   */
  runScripted: (input: { text: string; title: string; skillSlug?: string | null; chatId?: string; timelineId?: string; signal?: AbortSignal; workflowId?: string }) => Promise<ScriptedTurnOutcome | null>
  sendDraft: () => void
  /** 剪辑前先出效果图：效果预览窗口提交的意见 / 确认，以这条消息发起下一轮（不是当前会话就先切过去） */
  sendPreEditMessage: (chatId: string, text: string) => { ok: boolean; message: string }
  /** 停止当前运行 */
  stop: (chatId?: string) => void
  /** 轮数用完后继续 */
  resume: () => void
  /** 随工程保存的那份对话（没聊过任何东西返回 undefined），见 lib/agentSessionMerge.ts */
  captureForProject: () => AgentProjectData | undefined
  /**
   * 换成某个工程的对话（打开工程 / 恢复草稿 / 新建工程时由 projectSession 调）。
   * 存档里的、本机工作副本、暂存的三份按会话 id 合并；正在跑的一轮先停掉。
   */
  restoreForProject: (data: unknown, context: { reason: 'open' | 'new'; projectPath: string | null }) => void
  /** 工程保存（含另存为换了路径）之后：本机工作副本记到这个工程名下 */
  markProjectSaved: (projectPath: string) => void
}

const STORAGE_KEY = 'kb.agent.v2'
/** 老版本的键：升级时把会话搬过来，不让用户丢历史 */
const LEGACY_STORAGE_KEY = 'kb.agent.v1'
/**
 * 别的工程还没存进存档的对话（换工程、重启时从工作副本挪过来），打开那个工程时合并回去。
 * 按工程路径（小写）存，最多 {@link STASH_MAX} 个工程、{@link STASH_BUDGET} 字。
 *
 * 预算压得紧：localStorage 每个源一共约 500 万字（10 MB、按 UTF-16 计），工作副本、画布、设置都在里面；
 * 暂存只是第三道保险（存档和自动保存草稿里都有对话），超了先丢最久没碰的工程。
 */
const STASH_KEY = 'kb.agent.stash.v1'
const STASH_MAX = 4
const STASH_BUDGET = 1_500_000

type StashEntry = { chats: AgentChat[]; activeChatId: string; stashedAt: number }

function stashKey(path: string): string {
  return path.trim().replace(/\//g, '\\').toLowerCase()
}

function readStash(): Record<string, StashEntry> {
  const raw = persistRead<Record<string, StashEntry> | null>('agent', STASH_KEY, null)
  return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}
}

/**
 * 把一个工程的对话放进暂存（只放聊过的；同一个工程再放会和已有的那份合并）。
 * 返回 false = 写盘失败（localStorage 满了），调用方别把手里那份当成已经存好了。
 */
function stashChats(projectPath: string, chats: AgentChat[], activeChatId: string): boolean {
  const used = chats.filter((chat) => chat.messages.length)
  if (!used.length) return true
  const map = readStash()
  const key = stashKey(projectPath)
  const merged = mergeChats(slimChats(used, LOCAL_MESSAGE_MAX, LOCAL_THINKING_MAX), sanitizeChats(map[key]?.chats))
  map[key] = { chats: merged, activeChatId, stashedAt: Date.now() }
  // 最近的在前；超出个数 / 总量就丢最久没碰的工程
  const entries = Object.entries(map).sort((a, b) => (b[1]?.stashedAt ?? 0) - (a[1]?.stashedAt ?? 0)).slice(0, STASH_MAX)
  while (entries.length > 1 && JSON.stringify(entries).length > STASH_BUDGET) entries.pop()
  const written = persistWrite('agent', STASH_KEY, JSON.stringify(Object.fromEntries(entries)))
  storeAction('agent', 'stashChats', { 工程: projectPath, 会话数: merged.length, 暂存工程数: entries.length, 写盘: written })
  return written
}

/** 取出（并删掉）某个工程暂存的对话 */
function takeStash(projectPath: string): StashEntry | null {
  const map = readStash()
  const key = stashKey(projectPath)
  const entry = map[key]
  if (!entry) return null
  delete map[key]
  persistWrite('agent', STASH_KEY, JSON.stringify(map))
  return { ...entry, chats: sanitizeChats(entry.chats) }
}

function uid(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().slice(0, 8)}`
}

function now(): string {
  return new Date().toISOString()
}

/**
 * 会话里「用户亲口说的话 + 助手的回复」，从旧到新，交给工具判断用户说过什么（见 lib/toolSession.ts）。
 *
 * 不要的：工具卡、旁注、一键任务的预置请求（origin=workflow，程序写的）。
 * 这里不按模型窗口裁（裁的是发给模型的历史）；看最近几句由 userAskedForVideo 自己定（reelSession.ts）。
 */
function dialogOf(messages: AgentMessage[], workflowRequests: readonly string[]): ToolDialogLine[] {
  const out: ToolDialogLine[] = []
  for (const message of messages) {
    if (message.role === 'user') {
      if (message.origin || !message.content.trim()) continue
      /**
       * 正文以预置请求开头、却没有 origin 标记的：加 origin 之前开的会话，或者用户「编辑后重发」了一键任务
       * （重发是新消息，不带 origin）。去掉模板那一段，用户自己接在后面写的话照样作数；
       * 模板开头被改过就认不出来了，整段按用户的话算 —— 模板里的「我没说要视频就别用视频」「如果…实拍素材」本身不会放行视频。
       */
      const request = workflowRequests.find((item) => message.content.startsWith(item))
      const text = request ? message.content.slice(request.length).trim() : message.content
      if (text) out.push({ role: 'user', text })
    } else if (message.role === 'assistant' && message.content.trim()) out.push({ role: 'assistant', text: message.content })
  }
  return out
}

function idleRun(): AgentRunState {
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

function defaultWorkflows(): AgentWorkflow[] {
  return [
    {
      id: 'wf-ai-eval',
      name: 'AI 剪辑大测评',
      description: '多组模型使用同一段原片。采集操作录屏和成片，生成可编辑的对比时间线，或在对话中按黑框眼镜球的测评流程制作讲解片。',
      skillSlug: 'glasses-ball',
      request:
        '请做一期 AI 剪辑大测评。先确认原片、参赛模型、提示词和用户已经提供的成片或录屏。' +
        '需自动采集时先说明会占用鼠标键盘，确认后用 ai_eval_run。使用已有素材时直接读取测评目录。' +
        '按 glasses-ball 的 style2 用 make_glasses_ball_style2 预排，查看每条成片后再整理点评和分数，交给我确认。' +
        '确认后编排，抓帧核对再导出。',
      steps: ['确认原片与参赛模型', '跑测评采集', '资料卡与排行截图', '写测评稿确认', '编排落地', '抓帧自检与导出']
    },
    {
      id: 'wf-lipsync-talk',
      name: '稿子生成 AI 对口型口播',
      description: '一篇稿子 + 一段人物视频 → 配音 → 人物画面铺满 → AI 对口型 → 带声音的口播视频（可直接给 AI 剪辑大测评当主播）',
      skillSlug: 'character-host',
      request:
        '请用 make_lipsync_talk 把一篇稿子做成 AI 对口型口播（稿子和人物视频我在下面给，没给就先问我；没稿子就按我说的主题写一篇给我看）。' +
        '先 dryRun 告诉我估计时长和要多久，我点头后落地；做完 capture_preview 看几帧嘴型，没问题再 export_video。',
      steps: ['确认稿子与人物视频', '配音', '对口型', '看嘴型与导出']
    },
    {
      id: 'wf-script',
      name: '写口播稿',
      description: '拆问题查真实资料（文献 / 新闻 / 网页 / 公众号 / 书 / 视频）→ 看同题材高赞视频 → 列事实表 → 带出处写稿 → 核对数字 → 查重',
      skillSlug: 'koubo-copy',
      request:
        '请给我写一篇口播稿（主题我在下面说，没说就先问我）。按流程来，别凭记忆写，每条事实都要有真实出处：' +
        '① research_brief 把选题拆成 3–6 个问题（背景、关键数据、原因、争议和反方、最新进展、案例）一起查，' +
        '国内话题带上公众号、外国题材另拆英文问题，要细节就读正文；我给了视频链接就用 read_video 当资料读；' +
        '② find_reference_videos 看同题材里点赞高的那几条是怎么讲的（只学角度和结构）；' +
        '③ 列一张「事实 | 数字/原话 | 资料编号 | 用在哪段」的表给我看；' +
        '④ 定角度和结构后写全文（数字句末标资料编号），钩子给我 3 个候选；' +
        '⑤ verify_facts 核对数字和引语、check_originality 查重，有问题的句子改掉。定稿连同参考资料清单先给我看，我点头了再配音。',
      steps: ['拆问题查资料', '看同题材参考', '列事实表确认', '定角度写全文', '核对数字与查重', '定稿确认']
    },
    {
      id: 'wf-finance-doc',
      name: '财经时政深度解说',
      description: '16:9 横屏 15–35 分钟长片：查资料定章节 → 切横屏 → 逐句配素材（新闻 / 空镜 / 原文 / 图表）→ 按实测节奏落字幕',
      skillSlug: 'finance-doc',
      request:
        '请做一期财经 / 时政深度解说（选题我在下面说，没说就先问我）。这是横屏长视频，不是短视频，按流程来：' +
        '① research_brief 按章节要回答的问题一起查（文献、新闻、网页、公众号，财报 / 政策原文要读正文）、find_reference_videos 看同题材高赞视频的切入角度（只学结构不抄句子）；' +
        '② 给我一句话结论 + 4–6 章的划分 + 每章要回答的问题，我点头了再往下；' +
        '③ set_project_format 切 landscape（这一步别忘，忘了后面版式全得重做）；' +
        '④ 写稿（数字句末标资料编号），字数按 5.65 字/秒算；verify_facts 核对数字、check_originality 查重；' +
        '⑤ 断句落字幕，style_subtitles 传 genre="finance-doc"（自带横屏字号和位置）；' +
        '⑥ 逐句配素材：suggest_broll 传 profile="explainer"，fromSec / toSec 一章一章排，先把「台词 → 素材」表给我看；' +
        '我点头后人、事、公司、年份用 search_web_media → fetch_web_media 配真实画面（一镜 1–3 秒，一个名词一镜），' +
        '「宣布 / 报道 / 文件里写了」用 screenshot_webpage 上原文，主播只留在提问、转折、表态、打比方、总结那些句子上（约占三分之一）；' +
        '⑦ 每章挂一条 fin-chapter-axis，数字 / 地点 / 机制用图表和示意图元件讲，角落留主播圆头像，每张图表写清来源和时点；' +
        '⑧ audit_web_footage + add_source_credits 收出处，capture_preview 逐章抽帧自检，再报一下素材占比和刀数 / 分钟。',
      steps: ['查资料看参考', '定章节确认', '切横屏', '写稿查重', '落字幕套题材样式', '逐句配素材确认', '图表元件与章节轴', '出处与逐章自检']
    },
    {
      id: 'wf-cleanup',
      name: '口播清理',
      description: '去口癖、口误、重复、无意义气口，压缩长停顿',
      skillSlug: 'koubo-cleanup',
      request:
        '请对当前时间线上的口播素材做语音清理：去掉口癖、垫词、说错重来、无意义气口，压缩过长停顿。强调、笑点、思考用的停顿必须保留。剪之前把打算剪掉的内容说给我确认。',
      steps: ['读时间线', '词级转写', '读稿与间隙', '给出剪辑清单确认', '落地剪辑', '复核结果']
    },
    {
      id: 'wf-captions',
      name: '落字幕',
      description: '按转写落字幕，重点句加动能字幕，避开人脸',
      skillSlug: 'koubo-captions',
      request:
        '语音剪辑已经定稿（如果没有请先告诉我）。请把转写落成字幕，按短语断句，然后抽帧看画面定位人脸，把字幕放在安全区避开脸，重点句加一层动能字幕。最后抓合成帧确认没挡脸。',
      steps: ['读时间线', '按转写落字幕', '抽帧定人脸', '重点句加动能字幕', '抓合成帧自检']
    },
    {
      id: 'wf-visual-edit',
      name: '画面设计',
      description: '逐句排切素材 / 半屏分屏 / 圆头像 / 小窗 / 推近 / 抠像字在人后，一次落地',
      skillSlug: 'koubo-visual-edit',
      request:
        '语音剪辑和字幕已经定稿（没有的话先告诉我）。请给这条口播做画面设计，别让它一张脸讲到底：' +
        '① 看素材库，没看过画面的先 inspect_assets；抽帧 set_clip_face 标人脸；' +
        '② plan_visual_edit 出逐句方案（节奏档按题材选），你按每句在说什么审一遍：换掉不对题的手法、写好画面上的字、给缺素材的配素材（先素材库、再联网找真实的；真实的搜不到或被水印大面积挡住才 AI 出图），实在没有就改成推近或卡片；' +
        '③ 把「逐句」表和要用的素材给我看，我确认后 apply_visual_edit 落地；④ capture_preview 抓每处入场后的画面，核对素材对题、人脸在圆头像 / 半屏格子中间、字在人后读得出、字幕没被挡。',
      steps: ['摸素材与标人脸', 'plan_visual_edit 出方案', '审方案配素材', '方案确认', 'apply_visual_edit 落地', '抓帧核对']
    },
    {
      /**
       * Vox1 / Vox2 两套风格并排放：用户按名字找风格（「已经有的那个叫 Vox1，新做的叫 Vox2」）。
       * Vox1 是 MG 里早就有的纸拼贴讲解（MGKit.collage + 卡片库 vox），以前没有单独的入口，只散在 MG 技能和卡片清单里。
       */
      id: 'wf-vox-motion',
      name: 'Vox 动态纪实',
      description: '按旁白让物件、线路、像素和图表连续变化，原始档案穿插其中。适合科技、人物和商业故事。',
      skillSlug: 'koubo-mg-video',
      request: '用 Vox 动态纪实做这条片。load_skill("koubo-mg-video", ref="explainer-styles") 读动态纪实流程，横屏用 collage-vox-motion。先按旁白确定每镜主动作和变化结果，再组织资料照片、空间路线、数据拆解、物件匹配转场。保留来源，分轨配音和拟音，按原帧率逐帧渲染，检查中段动作和镜尾，不要做成标题翻页。',
      steps: ['核对资料和旁白', '拆动作与重音', '逐镜预览', '逐帧渲染', '检查运动与混音']
    },
    {
      id: 'wf-vox1-collage',
      name: '纸拼贴讲解',
      description: '人物与公司传记可用纪实照片、迁徙地图、文件摘录和数据对照。普通讲解保留米纸撕边、剪报标题、荧光笔和调查板运镜。',
      skillSlug: 'koubo-mg-video',
      request:
        '人物传记、公司史或科技调查优先用动态纪实，load_skill("koubo-mg-video", ref="explainer-styles") 按动态纪实流程核实资料、做旁白，横屏用模板 collage-vox-motion。要求安静的档案留读可用 collage-vox-story。保留来源和分轨，无需角色。此类题材跳过后面的普通拼贴配方。' +
        '其余旁白 / 文案做成纸拼贴讲解（米纸撕边、照片贴纸 + 胶带、剪报标题、荧光笔、印章、12fps 定格抖动）。按流程来：' +
        '① load_skill("koubo-mg-video", ref="explainer-styles") 看纸拼贴那一行，mg_reference topic=collage 看工具包（镜头 / 转场 / 手绘注释 / 物件动画都在里面），' +
        'mg_reference topic=example name="collage-vox-investigation" 看一整段调查板的写法、name="collage-vox-layers" 看抠像合成（字插在人后 / 破框 / 同心环 / 只留一种颜色 / 负片闪 / 乱序拼字，人像先 cutout_asset 抠好入库），mg_reference topic=cards query="纸拼贴" 看现成的纸拼贴卡片（章节 / 大数字 / 清单）；' +
        '② 按旁白拆场景：一个场景 3–5 秒 = 一个剪报标题 + 一两张照片 / 贴纸 + 一个强调动作（一个场景只划一个词），每拍写上镜头怎么走（缓推 / 推到哪张 / 推进照片换拍）和用哪种转场（换着用），场景表先给我看；' +
        '③ 我点头后：能用卡片的用 write_mg_scene({ template: 纸拼贴卡片名, params }) 填中文，其余用 MGKit.collage 的纸拼贴主题写，逐个 preview_mg_scene 看图；' +
        '④ 满意了 render_mg_scene 放上时间线、和旁白对齐，最后 capture_preview 抽帧自检。',
      steps: ['查纸拼贴风格和卡片', '拆场景表确认', '逐个写场景看图', 'render_mg_scene 上时间线', '抽帧自检']
    },
    {
      id: 'wf-reel-style',
      name: '病毒式图文片',
      description: '画面上没有主播的图文片（横屏竖屏都行），一镜一张大画布、镜头按旁白在组间摇，真实材质底、两三种大字字型，硬切为主、甩镜换段、一拍二',
      skillSlug: 'koubo-reel-style',
      request:
        '请把这段旁白 / 文案做成病毒式图文片（画面上不出现主播，Viral edits 那一路；不是纸拼贴讲解）。' +
        '画幅跟着工程走，横屏竖屏都行，别改工程画幅。按流程来：' +
        '① reel_scene_reference 先查一次（风格规矩、大画布写法、构图清单、镜头语法），按题材挑配色档和两三种大字字型，说给我确认；' +
        '② 素材**以图片为主、视频也能用**：旁白里提到的名词和形容词都要有画面（一组一个主体 + 两三个陪衬）；底不写就用程序配的真实材质照片，交代地点 / 年代的镜头找场景照片或实拍视频；' +
        '物件找抠好的透明 PNG，会动的东西（车开过、人群、屏幕录像）找视频放进照片卡或设备屏幕里；' +
        '缺的先 search_web_media 找真实的（图片 kind:"image"，物件检索词加 png / transparent；视频 kind:"video"），' +
        '换过词还是搜不到、或都被水印挡住才 generate_asset 出图（物件传 transparent=true 直接出透明 PNG）；' +
        '③ 按旁白拆镜头表：一段话一镜、讲到的每样东西一组（groups），每组先想这句话画面上是什么，写清构图（frame：满版 / 主角 / 字在人后 / 纯字 / 俯拍 / 分栏 / 特写 / 分屏，' +
        '以及扇形铺开 / 叠放 / 环绕 / 纵深队列 / 调查板 / 设备主屏 / 密集拼贴；' +
        '相邻两组不重样）、主体和它自己的动画（anim：钱扇形展开、硬币叠高、logo 扫光…）、屏幕上的字（一屏 4–8 个词，字型两三种轮着用）、讲到哪句摇过去（say）、取景（整组装下 / 推近 / 让开），' +
        '每镜的底、和上一镜怎么接（trans：前景划过 / 穿越物件 / 匹配剪 / 画中画 / 虚焦 / 推镜 / 甩镜 / 负片闪…，讲解要镜头连续）；' +
        '挑两三种「抠像与合成」当这条片子的手法（照片里的人抠出来盖在大字上 bg.front、换底人不动 bg.swap、头伸出圆框、同心环、轨道环、只留一种颜色、字里透画面…，抠像程序用 AI 抠像 / SAM 自己做）—— 镜头表先给我看；' +
        '④ 我点头后 make_reel_scene：排版检查没过（切字 / 压脸 / 字叠字 / 放不下）会直接退回，按「怎么改」改了再调；过了就看抽帧、「排版提醒」和「重样提醒」：' +
        '镜头是不是按旁白在组间摇、取景有没有变化、层级对不对、字读不读得出；不对就带 sceneId 改；' +
        '⑤ 满意了 render_mg_scene 放上时间线，和旁白对齐。' +
        '（如果我给的是已经在时间线上的实拍素材，只想补去色 / 马克笔高亮 / 底衬条，改走 plan_reel_style + apply_reel_style。）',
      steps: ['查风格和大画布写法、定配色字型', '找物件和场景照片', '拆镜头表（每镜几组、每组换构图）确认', 'make_reel_scene 过排版检查、看抽帧和提醒', '改到满意', 'render_mg_scene 上时间线']
    },
    {
      /**
       * Vox2 的第二种风格（第六版）：六条励志 / 观点口播 MG 逐帧看出来的动态排版 —— 白影棚 + 绿色强调色、一句话逐词排版、
       * 剪影 / 线稿符号 / UI 清单、形状接形状的转场（收成圆点 / 色块圆盖 / 卡片横滑 / 液体灌满）、60fps 平滑。
       */
      id: 'wf-reel-kinetic',
      name: '动态排版图文片',
      description: '励志 / 观点 / 心理口播：白影棚 + 绿色强调色，一句话逐词排版（大小词挤成一块、跟着旁白出），剪影、心跳圈、清单打勾，形状接形状的转场，60fps 平滑',
      skillSlug: 'koubo-reel-style',
      request:
        '请把这段旁白做成动态排版风格的图文片（make_reel_scene 的 look:"kinetic"：白影棚 + 绿色强调色、字是主角，不是纸拼贴讲解，也不是镜头追着字跑的「动态文字」）。' +
        '画幅跟着工程走，横屏竖屏都行，别改工程画幅。按流程来：' +
        '① reel_scene_reference 先查一次，重点看「动态排版风」那一节（什么时候用、一镜怎么拆、过渡怎么挑、示例镜头表）；get_transcript 拿旁白原话；' +
        '② 按旁白拆镜头表：一句话一镜（1.5–3.5 秒），每镜一个 phrase（**关键词** 大号强调色、*词* 大号墨色、其余小号灰字，写 say 让每个词跟着旁白出；中文逐词出要用空格隔开），' +
        '一个主体（抠像人物 / 物件，多数压成白 / 黑剪影或黑白；或心跳圈 / 钟 / 勾叉这类线稿符号、UI 清单、一个点变成的胶囊 / 卡片）、一两个装饰形状（角上的软边大绿圆点、底边泼墨、地平线的坡）；' +
        '同一镜换下一句时上一句 out:"recede" 退到后面；每镜和上一镜怎么接（dot 收成圆点 / bloom 色块圆盖 / slide 卡片横滑 / defocus / iris / liquid，不写程序轮着配）—— 镜头表先给我看；' +
        '③ 缺的抠像 / 物件先 search_web_media 找真实的（kind:"image"，检索词加 png / transparent / silhouette），找不到才 generate_asset（transparent=true）；' +
        '④ 我点头后 make_reel_scene（look:"kinetic"、startSec 写场景在时间线上的起点），看抽帧和提醒：词是不是跟着旁白出、大小词有没有挤成一块、强调色在绿底上有没有换色、形状转场接得顺不顺；不对就带 sceneId 改；' +
        '⑤ 满意了 render_mg_scene 放上时间线，和旁白对齐。',
      steps: ['查手册「动态排版风」、拿旁白原话', '拆镜头表（一句一镜：phrase + 主体 + 装饰 + 转场）确认', '找抠像 / 物件', 'make_reel_scene 看抽帧和提醒', '改到满意', 'render_mg_scene 上时间线']
    },
    {
      id: 'wf-kinetic-type',
      name: '动态文字',
      description: 'After Effects 那种镜头追着字跑的文字动画（旋转词块 / 鱼眼词流 / 文字隧道 / 一词一屏 / 升起长阶 / 拼字海报 / 词团甩镜 / 倾斜散字），口播、歌词 MV、片头都能用，横竖屏跟着工程走',
      skillSlug: 'koubo-kinetic-type',
      request:
        '请帮我做一段动态文字（Kinetic Typography）。按流程来：' +
        '① kinetic_reference 先查一次；read_timeline 看时间线上有没有转写过的口播 / 字幕，问清楚我要做哪一段（整段口播的哪几秒、歌词、还是我给的一句片头文案）；' +
        '② 按用途挑风格（讲故事 / 金句 → 旋转词块，快节奏口播 → 鱼眼词流，递进 / 科技感 → 文字隧道，钩子 / 卡点 → 一词一屏，' +
        '慢节奏金句 / 情绪 → 升起长阶，宣言 / 口号 → 拼字海报，轻快教程 / Vlog → 词团甩镜，清单 / 关键词墙 → 倾斜散字）和配色，说给我确认；' +
        '③ make_kinetic_scene（一个场景 60 秒以内，长的按段落分几次），看返回的拼图和词表：镜头是不是追到了每个词、重点词够不够显眼、有没有一闪而过的，不对就带 sceneId 改；' +
        '④ 满意了 render_mg_scene 放回时间线那一秒。画幅跟着工程走，别改工程画幅。',
      steps: ['查手册、确认做哪一段', '挑风格和配色确认', 'make_kinetic_scene 看拼图和词表', '改到满意', 'render_mg_scene 上时间线']
    },
    {
      id: 'wf-memoir',
      name: '回忆录',
      description: '一组照片做成回忆录 / 电子相册（3D 相册 / 拍立得叠放 / 胶片回放 / 时光轴 / 老照片推移 / 环形相册），每张一句手写字、片头片尾、配乐，横竖屏跟着工程走',
      skillSlug: 'koubo-memoir',
      request:
        '请把我的照片做成一段回忆录（电子相册）。按流程来：' +
        '① memoir_reference 先查一次；list_assets 看素材库里有哪些照片（只用图片），问清楚用哪几张 / 哪个文件夹、什么场合（纪念日、旅行、成长、追忆…）、片名和结尾想写什么；' +
        '② 看过照片后按场合挑风格（情侣纪念 / 婚礼 → 3D 相册，旅行生活 → 拍立得，怀旧 → 胶片或老照片推移，有日期的成长记录 → 时光轴，年会生日 → 环形相册）和配色，' +
        '给每张写一句话（4–12 个字，写这张照片里的那一刻），有日期的标上，说给我确认；' +
        '③ make_memoir_scene，看返回的拼图：每张落稳时脸有没有被裁掉（用 focus 调）、那句话读不读得出、照片糊不糊、片尾字好不好看，不对就带 sceneId 改；' +
        '④ 满意了 render_mg_scene 放上时间线（时间线上已经有我自己的歌就 music:"none"）。画幅跟着工程走，别改工程画幅。',
      steps: ['查手册、看照片、问场合', '挑风格配色、每张写一句话确认', 'make_memoir_scene 看拼图', '改到满意', 'render_mg_scene 上时间线']
    },
    {
      id: 'wf-intro',
      name: '片头',
      description: '三维真引擎做片头：取景传送带（取景器画面 + 传送带胶片）/ 取景胶片（整台老相机）/ 拼图 / 扑克牌 / 快切 / 地面大字（低模小人走过印在地上的标题）六组 141 种，图片视频都能用，插在正片最前面、后面整体顺延',
      skillSlug: 'koubo-intro',
      request:
        '请给这条视频做一个片头。按流程来：' +
        '① intro_reference 先查一次；list_assets 看素材库里有哪些图片和视频，问清楚我想要哪一组（取景传送带 / 取景胶片 / 拼图 / 扑克牌 / 快切 / 地面大字）、哪种风格、用哪几个素材（地面大字可以不用）、片头标题和一行小字；' +
        '② make_intro_scene 先不渲染，看返回的抽帧拼图：标题读不读得出、人脸有没有被裁掉（用 focus 调）、画面清不清楚、最后停在哪个素材上，说给我确认，不对就带 sceneId 改；' +
        '③ 满意了 render:true，默认插在正片最前面、后面所有内容一起顺延（口播不丢）；④ capture_preview 看片头接正片的那一下。画幅跟着工程走，别改工程画幅。',
      steps: ['查手册、看素材、问风格和标题', 'make_intro_scene 看抽帧', '改到满意', 'render:true 插在正片前面', '看接正片的那一下']
    },
    {
      id: 'wf-mahjong',
      name: '麻将',
      description: '绿色台呢上的三维麻将牌把素材一个个亮出来：平移揭幕、翻滚、翻牌、华容道、推倒胡、牌墙开门、推牌转场、一条龙等 39 种，可以插在任意时间点、后面整体顺延',
      skillSlug: 'koubo-mahjong',
      request:
        '请用麻将效果把我的素材做成一段。按流程来：' +
        '① mahjong_reference 先查一次；list_assets 看素材库里有哪些图片和视频，问清楚我想要哪种风格（单牌走位 / 翻转换面 / 多牌阵）、用哪几个素材（顺序）、放在哪（正片最前面 / 第几秒 / 盖在上面）、要不要标题；' +
        '② make_mahjong_scene 先不渲染，看返回的抽帧拼图：素材格 / 牌面里主体有没有被裁掉（用 focus 调）、最后停在哪个素材上、标题读不读得出，说给我确认，不对就带 sceneId 改；' +
        '③ 满意了 render:true（默认插在 startSec，后面所有内容一起顺延）；④ capture_preview 看接前后画面的那两下。画幅跟着工程走，别改工程画幅。',
      steps: ['查手册、看素材、问风格和放法', 'make_mahjong_scene 看抽帧', '改到满意', 'render:true 放上时间线', '看接前后画面的那两下']
    },
    {
      id: 'wf-glass',
      name: '玻璃球',
      description: '实心真折射玻璃球 + 聚光灯、没有墙：星环绕着中间的人转、球上带正对镜头的圆形画面（一对一 / 一对多）、地面星环和悬吊、隐形容器堆叠、侧面行走、穿越转场，64 种，可以插在任意时间点、后面整体顺延',
      skillSlug: 'koubo-glass',
      request:
        '请用玻璃球效果做一段。按流程来：' +
        '① glass_reference 先查一次；list_assets 看素材库里有哪些图片和视频，问清楚我想要哪种风格（环绕人像 / 平面光珠 / 地面星环 / 隐形容器 / 侧面行走 / 穿越转场）、谁站在中间、正对镜头那段和球上放哪些素材、放在哪、要不要标题；' +
        '② make_glass_scene 先不渲染（人没抠过它自己抠），看返回的抽帧拼图：人的脸有没有被球挡住、球上的画面清不清楚、标题读不读得出，说给我确认，不对就带 sceneId 改；' +
        '③ 满意了 render:true（默认插在 startSec，后面所有内容一起顺延）；④ capture_preview 看接前后画面的那两下。画幅跟着工程走，别改工程画幅。',
      steps: ['查手册、看素材、问风格和人', 'make_glass_scene 看抽帧', '改到满意', 'render:true 放上时间线', '看接前后画面的那两下']
    },
    {
      id: 'wf-porcelain',
      name: '瓷器与金属展台',
      description: '比人大的青花瓷等瓷瓶 / 金银元宝 / 金属锭配一个站在正前方的抠像人，一对对站在和地面齐平的配色圆台上：翻板 / 旋转 / 升降换下一对做变装，或者一排排开镜头逐对平移，33 种，可以插在任意时间点、后面整体顺延',
      skillSlug: 'koubo-porcelain',
      request:
        '请用瓷器与金属展台效果做一段。按流程来：' +
        '① porcelain_reference 先查一次；list_assets 看素材库里有没有全身人像，问清楚我想要哪种风格（翻转换装做变装 / 一排平移 / 转台展示 / 金银元宝）、几套造型、每套配哪件瓷器或金属、放在哪、要不要标题；' +
        '② make_porcelain_scene 先不渲染（人没抠过它自己抠），看返回的抽帧拼图：人是不是站在大瓷器正前方的台上、换的那一下看不看得清、台面颜色和瓷器配不配、标签和标题读不读得出，说给我确认，不对就带 sceneId 改；' +
        '③ 满意了 render:true（默认插在 startSec，后面所有内容一起顺延）；④ capture_preview 看接前后画面的那两下。画幅跟着工程走，别改工程画幅。',
      steps: ['查手册、看素材、问风格和出场', 'make_porcelain_scene 看抽帧', '改到满意', 'render:true 放上时间线', '看接前后画面的那两下']
    },
    {
      id: 'wf-clock',
      name: '时钟剪辑',
      description: '三维挂钟的秒针扫过露出扇形素材、镜头拉出钟外看外环图片；表盘数字换成图片跟着秒针走；表盘里秒针一扫换一张；老式拨号转轮一张张拨，57 种，可以插在任意时间点、后面整体顺延',
      skillSlug: 'koubo-clock',
      request:
        '请用时钟剪辑把我的素材做成一段。按流程来：' +
        '① clock_reference 先查一次；list_assets 看素材库里有哪些图片和视频，问清楚我想要哪一组（扫盘外环 / 数字换图 / 表盘换画 / 拨轮）、哪种风格、用哪几个素材（顺序）、放在哪（正片最前面 / 第几秒 / 盖在上面）、要不要标题；' +
        '② make_clock_scene 先不渲染，看返回的抽帧拼图：扇形 / 圆 / 方块里主体有没有被裁掉（用 focus 调）、最后停在哪个素材上、标题读不读得出，说给我确认，不对就带 sceneId 改；' +
        '③ 满意了 render:true（默认插在 startSec，后面所有内容一起顺延）；④ capture_preview 看接前后画面的那两下。画幅跟着工程走，别改工程画幅。',
      steps: ['查手册、看素材、问风格和放法', 'make_clock_scene 看抽帧', '改到满意', 'render:true 放上时间线', '看接前后画面的那两下']
    },
    {
      id: 'wf-book-intro',
      name: '书本开场',
      description: '一本真材质的书（封面印着视频标题）翻开、镜头拉远再推近，正片像印在书页上一样嵌在纸里播',
      skillSlug: 'koubo-book-intro',
      request:
        '请给这条视频做一个书本开场。按流程来：' +
        '① read_timeline 找到正片（默认第一段画面），get_transcript 读这一段讲了什么；' +
        '② 按内容拟封面标题（视频标题，我说了就用我的）、副标题、目标页章节名和图注，挑一种封面材质和结尾方式（一直在书页里 / 推满回全屏 / 合上书），说给我确认；' +
        '③ make_book_intro 落地（开头定格、整体顺延、翻页音效它会自动做）；' +
        '④ capture_preview 按返回的抓帧时间点看封面、翻开、推近到位、开播那几帧，字看不清、框被切、开播跳画面就带同一个 clipId 改。',
      steps: ['读正片内容', '拟标题和书页文字、选材质确认', 'make_book_intro 落地', '抓帧自检、改到满意']
    },
    {
      id: 'wf-match-cut-intro',
      name: '同词快切片头',
      description: '一个词叠在画面同一处，程序画的书页、报纸、网页、搜索结果、聊天记录一页页越切越快，最后只留下这个词，插在正片前面',
      skillSlug: 'koubo-match-cut-intro',
      request:
        '请给这条视频做一个同词快切片头。按流程来：' +
        '① read_timeline 找到正片，get_transcript 读口播讲了什么；' +
        '② 挑一个最核心的词（我说了就用我的），写 8–16 句都带这个词、口吻各不相同的话（书里的句子、新闻标题、聊天消息、搜索词、一句定义），' +
        '再拟结尾小标题（一般是视频标题），挑页面来源和调色，说给我确认；' +
        '③ make_match_cut_intro 落地（插在正片前面、后面顺延、切换声它会自动做）；' +
        '④ capture_preview 按返回的抓帧时间点看几帧：词叠得齐不齐、页面像不像真的、结尾清不清楚，不满意就带同一个 clipId 改。',
      steps: ['读口播、挑关键词', '写带这个词的句子、选样子确认', 'make_match_cut_intro 落地', '抓帧自检、改到满意']
    },
    {
      id: 'wf-matte-preroll',
      name: '抠像入场',
      description: '混剪 / Vlog 的剪切点上，下一段里的人 / 车 / 物件先被抠出来站进画面，到剪切点再整幅切过去，主体不跳；可接人物锁定换背景、元素卡点闪白',
      skillSlug: 'koubo-matte-preroll',
      request:
        '请给当前时间线做抠像入场。按流程来：' +
        '① read_timeline 列出剪切点和配乐；每个候选剪切点 capture_preview 抓剪切点那一帧（看下一段的主体是谁、在哪）和前半秒（看落点空不空）；' +
        '② 挑 2–5 个剪切点，每个写清抠谁（人 / 哪个物件 / 几何窗）、怎么出现（硬出现 / 白剪影先行 / 底边探出跳到位 / 分档上升 / 驶入 / 几个物件累加），相邻两处换一种，说给我确认；' +
        '③ 抠像模型没装的先告诉我要下多大；逐个 matte_preroll 落地（需要的再接 matte_lock_swap / matte_layer）；' +
        '④ 每个都按返回的抓帧时间点 capture_preview：主体切过去前后位置一样不一样、边缘干不干净、是不是卡在拍上，不对就撤销重做。',
      steps: ['读剪切点和配乐、抓帧看主体', '挑剪切点和出现方式确认', '逐个 matte_preroll 落地', '抓帧自检、改到满意']
    },
    {
      id: 'wf-wechat-chat',
      name: '微信聊天剪辑',
      description: '不露脸口播做成一屏微信聊天：字幕是左边对方的消息，插入的图片 / 视频是右边我发的消息，镜头逐条跟过去、左右换边时推近',
      skillSlug: 'koubo-wechat-chat',
      request:
        '请把这条视频做成微信聊天剪辑。按流程来：' +
        '① read_timeline 看有没有配音、字幕、插好的素材，缺哪样先补（字幕一句一条，素材的时间对着它讲到的那句话）；' +
        '② 定聊天标题（对方的名字）、两边的头像（我给了图就用，没给就写一个简洁的 SVG 头像）、浅色还是深色，说给我确认；' +
        '③ make_wechat_chat 落地（收消息、隐藏收进去的片段、提示音它会自动做）；' +
        '④ capture_preview 按返回的抓帧时间点看几帧：推近后字清不清楚、视频消息在不在播、头像和标题对不对，不满意就再调一次改。',
      steps: ['看时间线、补齐配音字幕素材', '定标题头像配色确认', 'make_wechat_chat 落地', '抓帧自检、改到满意']
    },
    {
      id: 'wf-meme-edit',
      name: '表情包剪辑',
      description: '无人出镜口播：只有录音，画面全是外部资产里的表情包、GIF 和配图，按话的意思和情绪换，几句话停在同一张上',
      skillSlug: 'koubo-meme-edit',
      request:
        '请把这条口播做成表情包剪辑（无人出镜，画面全用表情包、GIF 和配图）。按流程来：' +
        '① read_timeline 看口播录音在不在、转写了没有（没有就先转写）；make_meme_edit mode:"sentences" 读句子；' +
        'list_external_assets 看外部资产「表情包」「GIF」「图像」里有哪些素材，缺的告诉我；' +
        '② 按意思和情绪定换图点：不是一句一张，同一个意思几句话停在同一张上，情绪变了、讲到具体东西（用配图）、抖包袱时才换；' +
        'make_meme_edit 带 dryRun 出方案，把「第几秒、哪句话、换成哪张、为什么」说给我确认；' +
        '③ 确认后落地，没字幕就 add_subtitles_from_transcript；④ capture_preview 按返回的抓帧时间点看几帧：表情包有没有被字幕压住、配图清不清楚。',
      steps: ['看口播和转写、读句子', '查外部资产素材', '定换图点 dryRun 确认', 'make_meme_edit 落地 + 字幕', '抓帧自检、改到满意']
    },
    {
      id: 'wf-packaging',
      name: '加包装',
      description: '按内容语义加动效、效果、贴纸、转场、调色',
      skillSlug: 'koubo-packaging',
      request:
        '请给当前时间线加包装：先抽帧看每段画面并定位人脸，再结合这段口播在说什么选动效/效果/贴纸/调色，每段 1–3 个、避开人脸。方案先说给我听，确认后用 batch_edit 批量落地，最后抓合成帧自检。',
      steps: ['摸清能力与现状', '抽帧定人脸', '产出包装方案确认', 'batch_edit 批量落地', '抓合成帧自检']
    },
    {
      id: 'wf-genre-pack',
      name: '题材化包装',
      description: '按博主题材定配色、字幕、组件、音效和节奏',
      skillSlug: 'genre-packaging',
      request:
        '请按题材给这条口播做整套包装：会话选了题材就用它，没选就先从内容判断，给我 1 个首选 + 1 个备选。' +
        '题材确认后读稿给每句标角色，出方案卡（哪句 → 什么组件 → 什么音效；合规角标按设置，默认不加）给我确认；' +
        '确认后用 plan_packaging 出 ops、检查后 batch_edit 落地，字幕用 style_subtitles 套题材预设，最后抓合成帧自检。',
      steps: ['定题材', '取题材规格', '读稿标角色', '方案卡确认', 'plan_packaging → batch_edit', '字幕套题材样式', '抓合成帧自检']
    },
    {
      id: 'wf-punch',
      name: '推镜节奏',
      description: '在数字、转折、结论处推近画面，遮跳剪、提节奏',
      skillSlug: 'koubo-beatsync',
      request:
        '请给这条口播安排推镜（punch-in）：用 plan_punch_ins 按强调线索挑时机（间隔 ≥4 秒、每分钟 ≤8 次、焦点对人脸），' +
        '先把方案（哪句、几倍、为什么）给我看，确认后再 apply 落地，最后抓几帧确认没把脸推出画。',
      steps: ['读稿', 'plan_punch_ins 出方案', '方案确认', '落地推镜', '抓帧自检']
    },
    {
      id: 'wf-keywords',
      name: '字幕重点强调',
      description: '每条字幕挑一个重点词变色放大，全片不超过四成',
      skillSlug: 'koubo-captions',
      request:
        '字幕已经落好了（没有的话先告诉我）。请用 emphasize_keywords 给字幕挑重点词：数字、结论、反差词优先，' +
        '每条最多一个、全片不超过 40%。先把清单给我看，确认后落地，再抓几帧看强调色是否清楚。',
      steps: ['读字幕', '挑重点词', '清单确认', '落地强调', '抓帧自检']
    },
    {
      id: 'wf-highlight',
      name: '抽高光',
      description: '从长口播里抽出能独立成片的几段',
      skillSlug: 'koubo-restructure',
      request:
        '请从当前口播里抽出 3–6 段最能独立成片的高光。每段要能单独听懂（主语、铺垫、结论都在）。先把清单给我看：时间范围、一句原话、建议标题、为什么选它。确认后再落地。',
      steps: ['转写', '读完整稿', '产出高光清单确认', '落地', '对高光段再清理']
    },
    {
      id: 'wf-short',
      name: '短视频留存版',
      description: '钩子前置 + 每 2–4 秒一次视觉打断',
      skillSlug: 'koubo-restructure',
      request:
        '请把这条口播改成适合短视频的留存版：从原素材里找最强的一句做钩子提到片头 3 秒内，然后在语义边界安排视觉打断（每 2–4 秒一次，不要节拍器式均匀切）。方案先给我确认。',
      steps: ['转写并找钩子', '产出重排方案确认', '钩子前置', '设打断点', '加打断效果', '抓合成帧自检']
    },
    {
      id: 'wf-batch',
      name: '批量多条',
      description: '一个素材文件夹 = 一条时间线，并发跑',
      skillSlug: 'koubo-multi-timeline',
      request:
        '请按素材文件夹批量剪：先列出有哪些文件夹和对应时间线给我确认，然后并发跑「落主素材 → 机剪 → 落字幕」，最后逐条做精剪和包装。',
      steps: ['列文件夹清单确认', '并发跑机械流程', '逐条抽帧定人脸', '逐条加包装', '逐条自检']
    },
    {
      id: 'wf-fullauto',
      name: '一键成片',
      description: '粗剪 → 字幕 → 画面设计（插素材 / 分屏 / 抠像）→ 包装 → 自检 → 导出',
      skillSlug: 'koubo-fullauto',
      request:
        '请从头把这条口播剪成可导出的成片，不要只是把片段拼起来：语音剪辑定稿、落字幕之后，用 plan_visual_edit 做画面设计' +
        '（该切素材的切素材、该分屏 / 圆头像的分屏、开场和金句用抠像字在人后 / 人物描边，太久没变化的地方推近），再补包装、自检、导出。' +
        '每个大阶段做完停下来让我确认再继续。先把完整计划发布出来。',
      steps: ['发布计划', '语音剪辑定稿', '落字幕', '看画面定人脸', '画面设计（素材 / 分屏 / 抠像）', '补包装', '抓帧自检', '导出']
    },
    {
      id: 'wf-verify',
      name: '成片自检',
      description: '抓合成帧逐项检查，修完再导出',
      skillSlug: 'koubo-verify-export',
      request:
        '请对当前成片做自检：抓片头、每个切点、每处包装、每屏字幕、最后一帧的合成画面，逐项检查挡脸/遮字幕/出画/时机/音量；' +
        '然后用 independent_review 让没看过对话的审片模型再看一遍。把问题按 P0/P1/P2 列给我，修完 P0/P1 再抓一次确认。',
      steps: ['抓合成帧', '逐项检查', '独立审片', '列出问题', '修正', '重新抓帧确认']
    },
    {
      id: 'wf-risk',
      name: '发布前排雷',
      description: '查导流、绝对化宣传、功效承诺、隐私和缺失的免责 / 广告 / AI 标识',
      skillSlug: 'koubo-publish-check',
      request:
        '这条要发平台了，请做发布前排雷：先问我是不是商业推广（不确定的话），然后用 scan_copy_risk 扫字幕、口播和包装文字，' +
        '再抽几帧看画面里有没有二维码、证件、车牌这类隐私。报告分「建议优先处理 / 可能触发机器审核 / 需要我确认的事实」，每条带时间和原话；' +
        '强观点和口语保留。我确认后再做最小修改。',
      steps: ['确认是否商业推广', '扫文字风险', '抽帧看画面', '出风险报告', '确认后最小修改']
    },
    {
      id: 'wf-flow',
      name: '完播风险检查',
      description: '找观众可能划走的地方：开头钩子、逻辑断裂、信息重复、口播卡壳',
      skillSlug: 'koubo-copy',
      request:
        '请检查这条口播哪里会让观众划走：先用 script_signals 看开头 5 秒和整稿的机器线索，再按逻辑断裂 / 信息密度 / 口播卡壳三类分级（🔴🟡🟢）列出来，引用原话。' +
        '只改说法不改观点；能靠剪辑解决的（重复段）给剪辑方案，需要补录或加字卡的单独说明。',
      steps: ['读稿与机器线索', '开头诊断', '分段检查', '分级报告', '给出剪辑 / 改稿方案']
    }
  ]
}

function blankChat(mode: AgentChatMode = 'edit'): AgentChat {
  const created = now()
  return {
    id: uid('chat'),
    title: mode === 'learn' ? '学习复刻' : '新对话',
    updatedAt: created,
    messages: [],
    ...(mode === 'learn' ? { mode } : {})
  }
}

type PersistShape = {
  rect: AgentRect | null
  sideTab: AgentSideTab
  hubTab?: AgentHubTab
  /**
   * @deprecated 只为读老存档保留：改版前「技能」页里的二级页签（list = 技能列表，preview = 效果预览）。
   * 老存档停在效果预览上的，升级后打开「剪辑风格」分页。
   */
  skillsView?: 'list' | 'preview'
  chats: AgentChat[]
  activeChatId: string
  providerId: string
  modelId: string
  /**
   * 这份工作副本是哪个工程的对话：存档路径；null = 还没保存过的工程；
   * 不写（undefined）= 升级前的老副本，那时对话不分工程，跟着第一个打开 / 新建的工程走。
   */
  projectPath?: string | null
  /**
   * @deprecated 只为读老存档保留，不再写入。
   *
   * 选中的技能会作为 `<selected_skill>` 注入系统段，强制模型「先 load_skill 再动手」。
   * 持久化它意味着：用户上周点过一次「口播清理」，这周问「帮我加个字幕」也会被按着
   * 清理口播的工作流走 —— 而界面上那个 chip 在侧栏收起时根本看不见。技能选择是本次
   * 会话内的临时意图，重启不该继承。
   */
  selectedSkillId?: string | null
}

function loadPersist(): PersistShape | null {
  const parsed =
    persistRead<PersistShape | null>('agent', STORAGE_KEY, null) ??
    persistRead<PersistShape | null>('agent', LEGACY_STORAGE_KEY, null)
  if (parsed) {
    storeAction('agent', 'load', {
      会话数: parsed.chats?.length ?? 0,
      消息总数: (parsed.chats ?? []).reduce((sum, chat) => sum + (chat.messages?.length ?? 0), 0),
      providerId: parsed.providerId,
      modelId: parsed.modelId
    })
  }
  return parsed
}

/**
 * 本机工作副本属于哪个工程（见 PersistShape.projectPath）。打开 / 新建工程时由 restoreForProject 改，
 * 保存（另存为换路径）后由 markProjectSaved 改 —— 不能直接读编辑器的 projectFilePath：
 * 打开工程时它先于对话还原就换成了新工程的路径，那一刻手里的对话还是上一个工程的。
 */
let workingProjectPath: string | null = null

function persist(state: AgentState): void {
  // 画面（base64）与超长工具结果不进 localStorage，否则会撑爆存储（随工程保存的那份留得更全，见 agentSessionMerge）
  const payload: PersistShape = {
    rect: state.rect,
    sideTab: state.sideTab,
    hubTab: state.hubTab,
    chats: slimChats(state.chats, LOCAL_MESSAGE_MAX, LOCAL_THINKING_MAX),
    activeChatId: state.activeChatId,
    providerId: state.providerId,
    modelId: state.modelId,
    projectPath: workingProjectPath
  }
  persistWrite('agent', STORAGE_KEY, JSON.stringify(payload))
}

/**
 * 上次停在哪一页、「技能与任务」页上次停在哪个分页。
 * 改版前的存档：sideTab = skills 且停在效果预览上 → 剪辑风格分页；不认识的值回对话页。
 */
function restoredTabs(saved: PersistShape | null): { sideTab: AgentSideTab; hubTab: AgentHubTab } {
  const savedSide: unknown = saved?.sideTab
  const savedHub: unknown = saved?.hubTab
  const side = savedSide === 'skills' && saved?.skillsView === 'preview' ? 'styles' : savedSide
  const sideTab: AgentSideTab = isAgentHubTab(side) ? side : 'chats'
  const hubTab: AgentHubTab = isAgentHubTab(savedHub) ? savedHub : sideTab !== 'chats' ? sideTab : 'skills'
  return { sideTab, hubTab }
}

const saved = loadPersist()
workingProjectPath = saved?.projectPath ?? null
/**
 * 启动时编辑器里是一个空的新工程（开始页可能马上再打开 / 恢复别的）。
 * 上次那份对话属于一个已保存的工程：先收进暂存，界面从空白对话开始；打开那个工程时再合并回来 ——
 * 不能直接摆出来，否则在空工程里点「继续」，AI 会照着另一个工程的历史去改这个空时间线。
 * 没保存过的工程（null）和升级前的老副本（undefined）留着：前者多半马上恢复草稿，后者跟着第一个工程走。
 * 暂存写不进去（localStorage 满了）就照旧摆出来、仍记在那个工程名下：宁可串一下，也不能丢。
 */
const startupPath = saved && typeof saved.projectPath === 'string' ? saved.projectPath : ''
const startupStashed = Boolean(startupPath) && stashChats(startupPath, sanitizeChats(saved?.chats), saved?.activeChatId ?? '')
if (startupStashed) workingProjectPath = null
const firstChat = (!startupStashed && saved?.chats?.[0]) || blankChat()

/**
 * 流式增量的缓冲。
 *
 * 每个 token 都 setState 会让整个面板一秒重渲染上百次（长回复直接卡住主线程，
 * 而主线程同时还要跑预览引擎）。这里把增量攒在模块作用域，最多 ~60ms 提交一次，
 * 视觉上仍然是逐字出现，但 React 的提交次数降到 16 次/秒。
 */
const FLUSH_MS = 60
type DraftState = Pick<AgentState, 'draft' | 'draftImages' | 'draftTexts' | 'draftFiles' | 'selectedSkillId'>
const emptyDraft = (): DraftState => ({ draft: '', draftImages: [], draftTexts: [], draftFiles: [], selectedSkillId: null })

export const useAgent = create<AgentState>((rawSet, get) => {
  const set = trackedSet<AgentState>('agent', rawSet, get)

  /** 本轮消息该落到哪个会话（锁定的那个，没锁定就用当前的）。 */
  const controllers = new Map<string, AbortController>()
  const drafts = new Map<string, DraftState>()
  const usedSkill = new Set<string>()

  const draftFor = (id: string): DraftState | undefined => {
    const state = get()
    if (id === state.activeChatId) {
      const { draft, draftFiles, draftTexts, draftImages, selectedSkillId } = state
      return { draft, draftFiles, draftTexts, draftImages, selectedSkillId }
    }
    return state.chats.some((c) => c.id === id) ? drafts.get(id) ?? emptyDraft() : undefined
  }
  const updateDraft = (id: string, patch: Partial<DraftState>): void => {
    if (id === get().activeChatId) set(patch)
    else drafts.set(id, { ...(drafts.get(id) ?? emptyDraft()), ...patch })
  }

  // 切换视图不会转移流式输出，也不会把未发送的附件带到另一个对话。
  const activate = (id: string, chats = get().chats, initial?: DraftState): void => {
    const target = chats.find((chat) => chat.id === id)
    if (!target) return
    const state = get()
    if (id === state.activeChatId) {
      set({ chats, sideTab: 'chats' })
      return
    }
    if (chats.some((c) => c.id === state.activeChatId)) {
      const { draft, draftImages, draftFiles, draftTexts, selectedSkillId } = state
      drafts.set(state.activeChatId, { draft, draftImages, draftFiles, draftTexts, selectedSkillId })
    }
    const run = state.runs[id] ?? idleRun()
    const draft = drafts.get(id) ?? initial ?? emptyDraft()
    drafts.delete(id)
    set({
      ...draft, chats, activeChatId: id, sideTab: 'chats', run, sending: run.running,
      providerId: target.providerId ?? state.providerId, modelId: target.modelId ?? state.modelId
    })
  }

  const createTurnUI = (id: string, controller: AbortController) => {
    let pendingText = ''
    let pendingThinking = ''
    let pendingToolPartial: string | null = null
    let flushTimer: number | null = null
    const targetChatId = (): string => id
    const current = (): boolean => controllers.get(id) === controller
    const getRun = (): AgentRunState => get().runs[id] ?? idleRun()
    const flushLive = (): void => {
      if (!current()) return
      if (flushTimer !== null) {
        window.clearTimeout(flushTimer)
        flushTimer = null
      }
      const toolPartial = pendingToolPartial
      pendingToolPartial = null
      if (toolPartial !== null) {
        const live = getRun().liveTool
        if (live) patchRun({ liveTool: { name: live.name, partial: toolPartial } })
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
          // 找最后一条正在流式写入的 assistant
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

    /** 往本轮锁定的会话追加消息。 */
    const append = (...items: AgentMessage[]): void => {
      if (!items.length) return
      const chatId = targetChatId()
      set((state) => ({
        chats: state.chats.map((chat) =>
          chat.id === chatId ? { ...chat, updatedAt: now(), messages: [...chat.messages, ...items] } : chat
        )
      }))
    }

    /** 确保存在一条「正在流式写入」的 assistant 消息，没有就新建。 */
    const ensureStreamingAssistant = (): void => {
      const chatId = targetChatId()
      const chat = get().chats.find((item) => item.id === chatId)
      const last = chat?.messages[chat.messages.length - 1]
      if (last && last.role === 'assistant' && last.streaming) return
      append({ id: uid('msg'), role: 'assistant', content: '', createdAt: now(), streaming: true })
    }

    /** 收尾：把所有 streaming 标记摘掉，空消息删掉。 */
    const settleStreaming = (): void => {
      flushLive()
      const chatId = targetChatId()
      set((state) => ({
        chats: state.chats.map((chat) => {
          if (chat.id !== chatId) return chat
          const messages = chat.messages
            .map((item) => (item.streaming ? { ...item, streaming: false } : item))
            // 空气泡要清掉，但**带 toolCalls 的不能清** —— 它是后面那些 tool 结果的锚，
            // 删了下一轮历史就变成孤立 tool 消息，直接报错。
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

    const patchRun = (patch: Partial<AgentRunState>): void => {
      if (!current()) return
      set((state) => {
        const run = { ...(state.runs[id] ?? idleRun()), ...patch }
        const runs = { ...state.runs }
        if (run.running) runs[id] = run
        else delete runs[id]
        return state.activeChatId === id ? { runs, run, sending: run.running } : { runs }
      })
    }

    /**
     * 每一轮开始时把上一轮没收尾的流式气泡封口（纯文字回复之后循环又接着跑的情况：核对画面、截断续写）。
     * 这一轮的内容落进新气泡 —— 重试时要丢掉的「这次尝试的半段」才不会连带删掉上一轮说过的话。
     */
    const sealStreaming = (): void => {
      flushLive()
      const chatId = targetChatId()
      const chat = get().chats.find((item) => item.id === chatId)
      if (!chat?.messages.some((item) => item.streaming)) return
      set((state) => ({
        chats: state.chats.map((item) =>
          item.id === chatId
            ? { ...item, messages: item.messages.map((message) => (message.streaming ? { ...message, streaming: false } : message)) }
            : item
        )
      }))
    }

    /**
     * 这次尝试流出来的内容作废：网络失败后重发（会从头再流一遍）、回复被内容安全过滤拦下（那句套话不该留在界面上，
     * 更不能在下一条消息里被当成 AI 说过的话回灌）。丢掉没提交的增量，删掉这一轮的流式气泡（带工具调用的不删）。
     */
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

    /** 事件 → store 的映射。这是「AI 在干什么」变成界面的地方。 */
    const handleEvent = (event: AgentRunEvent): void => {
      if (!current()) return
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
          if (!getRun().thinkingNow) patchRun({ thinkingNow: true, notice: undefined })
          scheduleFlush()
          break
        case 'tool-input-start':
          flushLive()
          patchRun({ liveTool: { name: event.name, partial: '' }, thinkingNow: false, notice: undefined })
          break
        case 'tool-input-delta': {
          const live = getRun().liveTool
          if (!live) break
          // 参数流只用来给用户看个大概，超过 220 字没有意义。
          // 同样走 60ms 批量提交：batch_edit 的入参能有几千 token，
          // 每个 token 提交一次会让运行状态条一秒重渲染上百次。
          const base = pendingToolPartial ?? live.partial
          pendingToolPartial = (base + event.delta).slice(-220)
          scheduleFlush()
          break
        }
        case 'assistant-done': {
          flushLive()
          // 这条 assistant 带工具调用，正文已经流进去了；把 toolCalls 挂上以便回灌历史。
          //
          // 模型经常**一句话都不说直接调工具**，这时没有 text-start，也就没有流式气泡。
          // 那就必须补建一条：assistant(toolCalls) 必须排在它的 tool 结果**前面**，
          // 否则下一轮回灌历史时就是一堆孤立的 tool 消息，OpenAI 会直接报
          // 「tool call id not found」，整个会话从此发不出去。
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
          // content 存**完整**结果：下一轮 buildHistory 要把它原样回灌给模型，
          // 存摘要的话模型下一轮就丢了转写、时间线快照这些关键信息。
          // 界面上显示的是 toolBrief（解析出来的 message 字段），读起来比原始 JSON 顺。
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
            toolMs: event.ms,
            toolEdits: event.edits,
            toolImages: event.images || undefined
          })
          patchRun({
            liveTool: null,
            toolRuns: getRun().toolRuns + 1,
            toolFails: getRun().toolFails + (event.ok ? 0 : 1)
          })
          break
        }
        case 'vision':
          append({
            id: uid('msg'),
            role: 'system',
            noteKind: 'note',
            content: `已抓到 ${event.count} 张画面，交给模型看`,
            /**
             * 图必须挂到消息上。
             *
             * 本轮之内 `runAgentTurn` 是把图拼进它自己的 messages 的，模型看得到；但那份
             * 数组随本轮结束就没了，`startTurn` 也只取 `result.content`。于是**下一条**
             * 用户消息重建历史时这些图完全不存在 —— 模型会反复抽同一批帧，或者凭想象汇报画面。
             * 存在这里之后 `buildHistory` 会把它还原成一条带图的 user 消息回灌，
             * `trimHistory` 只保留最近 4 条里的图，不会无限膨胀（持久化时也会被剥掉）。
             */
            images: event.images,
            visionNote: event.note,
            createdAt: now()
          })
          break
        case 'verify-nudge':
          flushLive()
          append({
            id: uid('msg'),
            role: 'system',
            noteKind: 'note',
            content: `改了画面还没核对（${event.pending.slice(0, 4).join('、')}），让它再抓一帧看看`,
            createdAt: now()
          })
          break
        case 'usage': {
          // agentRun 报的是这次请求合并过的值（Claude 分两帧报输入 / 输出），字段缺的沿用上一帧
          const prev = getRun().usage
          const usage = {
            inputTokens: event.inputTokens ?? prev?.inputTokens,
            outputTokens: event.outputTokens ?? prev?.outputTokens
          }
          patchRun({ usage })
          // 记到会话上：一轮结束 run 会清空，输入框的上下文额度圈还要接着显示（不动 updatedAt，免得会话列表重排）
          const chatId = targetChatId()
          set((state) => ({
            chats: state.chats.map((chat) => (chat.id === chatId ? { ...chat, lastUsage: { ...usage, at: now() } } : chat))
          }))
          break
        }
        case 'max-turns':
          append({
            id: uid('msg'),
            role: 'system',
            noteKind: 'continue',
            content: String(event.rounds),
            createdAt: now()
          })
          break
        case 'retry':
          // 半段作废，状态条告诉用户在重试（不写旁注：一次抖动就多一行字，会话里全是噪音）
          discardStreaming()
          patchRun({
            notice: `网络抖动，第 ${event.attempt} 次重试…`,
            liveTool: null,
            answering: false,
            thinkingNow: false
          })
          break
        case 'nudge':
          if (event.discardText) discardStreaming()
          else flushLive()
          append({ id: uid('msg'), role: 'system', noteKind: 'note', content: event.message, createdAt: now() })
          break
        case 'halted':
          if (event.discardText) discardStreaming()
          else flushLive()
          // 和轮数用完同一种卡片（带「继续」按钮），content 直接是要显示的话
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

    /**
     * 一轮收尾：把用时 / token 贴到这一轮的最后一条正文回复上（界面在气泡下面显示一行）。
     *
     * - 贴在哪：anchorId 之后最后一条「有正文、不带工具调用」的 assistant 消息；这一轮没说话就收场的
     *   （停止 / 轮数用完 / 报错），贴到这一轮最后一条旁注上 —— 不显示，留给之后点「继续」的那一段接着累计。
     * - 累计：同一条用户消息下前面几段的统计（最近一段已经含了更早的），加上这一段。
     */

    const finish = (): void => {
      if (!current()) return
      controllers.delete(id)
      set((state) => {
        const runs = { ...state.runs }
        delete runs[id]
        return state.activeChatId === id ? { runs, run: idleRun(), sending: false } : { runs }
      })
      persist(get())
    }
    return { current, getRun, handleEvent, settleStreaming, append, patchRun, finish }
  }

  const stampRunStats = (chatId: string, anchorId: string | undefined, own: AgentRunStats): void => {
    set((state) => ({
      chats: state.chats.map((chat) => {
        if (chat.id !== chatId) return chat
        const messages = chat.messages
        const from = anchorId ? messages.findIndex((item) => item.id === anchorId) + 1 : 0
        // 锚点那条被删了（不该发生：运行中编辑 / 重试都是禁用的）：宁可不贴，也别贴错地方
        if (anchorId && from === 0) return chat
        let target = -1
        for (let index = messages.length - 1; index >= from && target < 0; index -= 1) {
          const item = messages[index]
          if (item?.role === 'assistant' && item.content.trim() && !item.toolCalls?.length) target = index
        }
        for (let index = messages.length - 1; index >= from && target < 0; index -= 1) {
          if (messages[index]?.role === 'system' && messages[index]?.noteKind) target = index
        }
        if (target < 0) return chat
        let carried: AgentRunStats | undefined
        for (let index = from - 1; index >= 0; index -= 1) {
          const item = messages[index]
          if (!item || item.role === 'user') break
          if (item.runStats) {
            carried = item.runStats
            break
          }
        }
        const next = messages.slice()
        next[target] = { ...messages[target], runStats: carried ? addRunStats(carried, own) : own } as AgentMessage
        return { ...chat, messages: next }
      })
    }))
  }

  /** 把当前会话拍成给模型的历史。 */
  const buildHistory = (chatId: string): AgentChatMessage[] =>
    (get().chats.find((chat) => chat.id === chatId)?.messages ?? [])
      /**
       * 旁注是给人看的，不能回灌给模型（会被当成用户指令）。
       * 例外是**带图的抓帧旁注**：它承载的是模型自己看过的画面，丢掉就等于让它失忆。
       * 还原成带图的 user 消息 —— 多数厂商只认 user 消息里的图。
       */
      .map((item) =>
        item.role === 'system' && item.noteKind === 'note' && item.images?.length
          ? { ...item, role: 'user' as const, noteKind: undefined, content: item.visionNote ?? item.content }
          : item
      )
      .filter((item) => !(item.role === 'system' && item.noteKind))
      .map((item) => {
        // 文本附件：只有内容还在内存里的才带上（重启后正文里那行「[附文本…路径]」提示 AI 按路径重读）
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

  /**
   * 真正发起一轮。text 为空表示「继续」（不追加用户消息）。
   *
   * `withAttachments`：把输入框里的附图 / 附件一起发出去并清空（发送按钮、一键任务走这条；
   * 「继续」不带 —— 用户刚附了一张图、还没写完话就点了继续，不该被顺手吞掉）。
   */
  const startTurn = (
    text: string,
    options?: {
      planPreview?: string[]; withAttachments?: boolean; origin?: AgentMessage['origin']; noPreEdit?: boolean
      chatId?: string; skillId?: string | null; timelineId?: string; signal?: AbortSignal; autoRun?: boolean; workflowId?: string
    }
  ): Promise<ScriptedTurnOutcome | null> => {
    const state = get()
    const chatId = options?.chatId ?? state.activeChatId
    const active = state.chats.find((item) => item.id === chatId)
    if (!active || controllers.has(chatId) || options?.signal?.aborted) return Promise.resolve(null)
    const editor = visibleEditorState()
    const timelineId = options?.timelineId ?? active.timelineId ?? editor.project.activeTimelineId
    const { projectEpoch } = editor
    if (!editor.project.timelines.some((t) => t.id === timelineId)) {
      const content = '该对话绑定的时间线已删除，请在输入框上方重新选择时间线。'
      const note: AgentMessage = { id: uid('msg'), role: 'system', noteKind: 'error', content, createdAt: now() }
      set({ chats: state.chats.map((c) => c.id === chatId ? { ...c, messages: [...c.messages, note] } : c) })
      return Promise.resolve({ ok: false, content, aborted: false, chatId })
    }
    const providerId = active.providerId ?? state.providerId
    const modelId = active.modelId ?? state.modelId
    const skillId = options?.skillId === undefined
      ? (chatId === state.activeChatId ? state.selectedSkillId : drafts.get(chatId)?.selectedSkillId ?? null)
      : options.skillId
    const abort = new AbortController()
    controllers.set(chatId, abort)
    const cancel = (): void => abort.abort()
    options?.signal?.addEventListener('abort', cancel, { once: true })
    const { current, getRun, handleEvent, settleStreaming, append, patchRun, finish } = createTurnUI(chatId, abort)
    const onTimelineChange = (id: string): void => {
      if (!current() || abort.signal.aborted) return
      set((state) => ({
        chats: state.chats.map((c) => c.id === chatId ? { ...c, timelineId: id, providerId, modelId } : c)
      }))
    }
    onTimelineChange(timelineId)
    const images = options?.withAttachments ? get().draftImages : []
    const files = options?.withAttachments ? get().draftFiles : []
    const texts = options?.withAttachments ? get().draftTexts : []
    if (text || images.length || files.length || texts.length) {
      /**
       * 附件写进正文一行一条。
       *
       * 图本身挂在 images 上给模型看；这几行文字是给「之后」用的：持久化会剥掉图片，
       * 重启后模型重读历史时至少知道这里附过一张什么图。文件只传路径 —— 视频动辄几百 MB，
       * 由 AI 调工具去读（抽帧 / 学习），不往上下文里塞。
       */
      const lines = [
        ...images.map((image, index) => `[附图${index + 1}：${image.label}]`),
        ...files.map(
          (file) =>
            `[附${file.kind === 'video' ? '视频' : file.kind === 'audio' ? '音频' : '图片'}文件：${file.name}（路径：${file.path}${file.assetId ? `；素材库 assetId：${file.assetId}` : ''}）]`
        ),
        // 文本附件的正文走 texts（发请求时折叠成 <附件> 块）；这里留一行索引，重启后正文没了也知道附过什么、去哪重读
        ...texts.map(
          (item, index) =>
            `[附文本${index + 1}：${item.name}（${item.chars} 字${item.truncated ? '，只带了前面一部分' : ''}${item.path ? `；路径：${item.path}` : ''}）]`
        )
      ]
      const content = [text, ...lines].filter(Boolean).join('\n')
      const user: AgentMessage = {
        id: uid('msg'),
        role: 'user',
        content,
        createdAt: now(),
        ...(options?.origin ? { origin: options.origin } : {}),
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
          ? `看图：${images[0]?.label ?? ''}`.slice(0, 18)
          : texts.length
            ? `文档：${texts[0]?.name ?? ''}`.slice(0, 18)
            : `文件：${files[0]?.name ?? ''}`.slice(0, 18)
      set((state) => ({
        ...(options?.withAttachments ? { draft: '', draftImages: [], draftFiles: [], draftTexts: [] } : {}),
        chats: state.chats.map((chat) =>
          chat.id === chatId
            ? {
              ...chat,
              title: chat.messages.length || options?.autoRun ? chat.title : title,
              updatedAt: now(),
              messages: [...chat.messages, user]
            }
            : chat
        )
      }))
    }
    if (options?.planPreview?.length) setAgentPlan(options.planPreview, chatId)
    noteUserTurn(chatId)
    patchRun({ ...idleRun(), running: true, startedAt: Date.now() })
    const history = buildHistory(chatId)
    if (skillId) usedSkill.add(chatId)
    const turnStartedAt = performance.now()
    /** 这一轮从哪条消息之后开始（收尾时把用时 / token 贴到这之后的最后一条回复上） */
    const runAnchorMessages = get().chats.find((chat) => chat.id === chatId)?.messages ?? []
    const runAnchorId = runAnchorMessages[runAnchorMessages.length - 1]?.id
    storeAction('agent', 'startTurn', {
      chatId,
      providerId,
      modelId,
      技能: findSkill(skillId)?.slug ?? '(未指定)',
      历史消息数: history.length,
      本轮字数: text.length,
      本轮附图: images.length,
      本轮附件: files.length,
      本轮附文本: texts.length,
      附文本字数: texts.reduce((sum, item) => sum + item.content.length, 0),
      历史图片数: history.reduce((sum, item) => sum + (item.images?.length ?? 0), 0)
    })

    // 会话是学习复刻模式就换场景（提示词 + 工具清单），循环本体是同一个
    const chatMode = get().chats.find((chat) => chat.id === chatId)?.mode ?? 'edit'
    // 剪辑前先出效果图（只管剪辑会话）：开关关着 / 方案已确认时是 null，走原流程
    // 快捷工作流的 AI 步骤不走效果图（整批不停下来等确认，确认点由工作流自己的审核点管）
    const stage = chatMode === 'edit' && !options?.noPreEdit ? beginPreEditTurn(chatId, timelineId) : null
    return runAgentTurn({
      providerId,
      modelId,
      history,
      session: {
        sessionId: chatId, timelineId: stage?.project().activeTimelineId ?? timelineId, projectEpoch,
        staging: !!stage, onTimelineChange: stage ? undefined : onTimelineChange,
        approval: () => get().approvals[chatId],
        autoRun: options?.autoRun, restrictTimeline: !!options?.workflowId, workflowId: options?.workflowId, model: { providerId, modelId }
      },
      skillId: chatMode === 'learn' ? null : skillId,
      genreId: chatMode === 'learn' ? null : (get().chats.find((chat) => chat.id === chatId)?.genre ?? null),
      dialog: dialogOf(
        get().chats.find((chat) => chat.id === chatId)?.messages ?? [],
        get().workflows.map((workflow) => workflow.request)
      ),
      signal: abort.signal,
      onEvent: handleEvent,
      ...(chatMode === 'learn' ? { scene: LEARN_SCENE } : {}),
      ...(stage ? { stage } : {})
    })
      .then((result) => {
        if (!current()) return { ok: false, content: '工程已切换', aborted: true, chatId }
        settleStreaming()
        /**
         * 收尾回复：流式已经写进气泡了，只有**这一轮**（最后一条用户消息之后）一个字都没说时才补一条。
         * 以前扫整个会话，前面随便哪轮说过话就不补 —— 这一轮以空回复收场时界面上什么都没有，
         * 用户看到的就是「AI 自己停了」。停止 / 报错 / 轮数用完 / 暂停都有自己的旁注，不补。
         */
        const chat = get().chats.find((item) => item.id === chatId)
        if (result.manualUpload?.length) {
          // 流式文字在工具收尾前已经进了气泡，必须在本轮的最后一条回复上补齐交付资料。
          const last = chat?.messages.at(-1)
          const fields = { content: result.content, manualUpload: result.manualUpload }
          if (last?.role === 'assistant' && last.id !== runAnchorId && !last.toolCalls?.length) {
            set(state => ({
              chats: state.chats.map(c => c.id !== chatId ? c : {
                ...c, messages: c.messages.map(m => m.id === last.id ? { ...m, ...fields } : m)
              })
            }))
          } else {
            append({ id: uid('msg'), role: 'assistant', ...fields, createdAt: now() })
          }
        } else if (needsFallbackReply(result, chat?.messages ?? [])) {
          append({ id: uid('msg'), role: 'assistant', content: result.content, createdAt: now() })
        }
        stampRunStats(chatId, runAnchorId, {
          ms: result.ms ?? Math.round(performance.now() - turnStartedAt),
          inputTokens: result.usage?.inputTokens ?? 0,
          outputTokens: result.usage?.outputTokens ?? 0,
          requests: result.usage?.requests ?? 0,
          missing: result.usage?.missing ?? 0,
          tools: getRun().toolRuns,
          runs: 1,
          model: `${providerId}/${modelId}`,
          ...(findSkill(skillId)?.slug ? { skill: findSkill(skillId)?.slug } : {})
        })
        storeAction('agent', 'startTurn.done', {
          chatId,
          ok: result.ok,
          aborted: Boolean(result.aborted),
          轮数用完: Boolean(result.exhausted),
          暂停: result.halted,
          工具步数: getRun().toolRuns,
          工具失败: getRun().toolFails,
          耗时ms: Math.round(performance.now() - turnStartedAt)
        })
        finish()
        const outcome: ScriptedTurnOutcome = {
          ok: result.ok !== false && !result.aborted && !result.halted,
          content: result.content,
          aborted: Boolean(result.aborted),
          chatId,
          ...(result.exhausted ? { exhausted: true } : {}),
          ...(result.halted ? { halted: result.halted } : {})
        }
        if (stage) {
          // 一轮结束出图（几秒到几十秒）。旁注按 chatId 写：这时用户可能已经切到别的会话
          void endPreEditTurn(stage, result).then((r) => {
            if (!r || projectEpoch !== visibleEditorState().projectEpoch) return
            const note: AgentMessage = { id: uid('msg'), role: 'system', noteKind: 'note', content: r.note, createdAt: now() }
            set((state) => ({
              chats: state.chats.map((chat) => (chat.id === chatId ? { ...chat, messages: [...chat.messages, note] } : chat))
            }))
            persist(get())
          })
        }
        return outcome
      })
      .catch((error): ScriptedTurnOutcome => {
        if (!current()) return { ok: false, content: '工程已切换', aborted: true, chatId }
        settleStreaming()
        storeFail('agent', 'startTurn', error, {
          chatId,
          providerId,
          modelId,
          耗时ms: Math.round(performance.now() - turnStartedAt)
        })
        append({
          id: uid('msg'),
          role: 'system',
          noteKind: 'error',
          content: error instanceof Error ? error.message : '对话失败',
          createdAt: now()
        })
        finish()
        return { ok: false, content: error instanceof Error ? error.message : '对话失败', aborted: false, chatId }
      })
      .finally(() => {
        options?.signal?.removeEventListener('abort', cancel)
        finish()
      })
  }

  return {
    mode: 'hidden',
    rect: saved?.rect ?? null,
    ...restoredTabs(saved),
    chats: !startupStashed && saved?.chats?.length ? saved.chats : [firstChat],
    activeChatId:
      !startupStashed && saved?.activeChatId && saved.chats?.some((item) => item.id === saved.activeChatId)
        ? saved.activeChatId
        : firstChat.id,
    skills: BUILTIN_SKILLS,
    workflows: defaultWorkflows(),
    providerId: saved?.providerId ?? 'qwen',
    modelId: saved?.modelId ?? '',
    draft: '',
    draftImages: [],
    draftFiles: [],
    draftTexts: [],
    // 每次启动都从「不限定技能」开始：技能只影响提示词，不影响能力，
    // 继承上次的选择只会让不相干的请求被按着错的工作流走
    selectedSkillId: null,
    run: idleRun(),
    runs: {},
    approvals: {},
    setChatApproval: (allowed) => set((state) => ({ approvals: { ...state.approvals, [state.activeChatId]: allowed } })),
    sending: false,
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
    setSideTab: (sideTab) => {
      set(sideTab === 'chats' ? { sideTab } : { sideTab, hubTab: sideTab })
      persist(get())
    },
    setDraft: (draft) => set({ draft }),
    draftFor,
    attachDraftImage: (image, id = get().activeChatId) => {
      const draft = draftFor(id)
      if (!draft) return { ok: false, message: '原对话已关闭' }
      if (draft.draftImages.length >= MAX_DRAFT_IMAGES) {
        storeNoop('agent', 'attachDraftImage', '附图已达上限', { 上限: MAX_DRAFT_IMAGES })
        return { ok: false, message: `一条消息最多附 ${MAX_DRAFT_IMAGES} 张图，先删掉几张再加` }
      }
      if (!image.data) return { ok: false, message: '图片是空的' }
      const item: AgentDraftImage = { ...image, id: uid('img') }
      storeAction('agent', 'attachDraftImage', {
        label: image.label,
        尺寸: `${image.width}x${image.height}`,
        字节: image.data.length
      })
      updateDraft(id, { draftImages: [...draft.draftImages, item] })
      return { ok: true, message: `已把${image.label}放进对话输入框` }
    },
    attachDraftFile: (file, id = get().activeChatId) => {
      const draft = draftFor(id)
      if (!draft) return { ok: false, message: '原对话已关闭' }
      const path = file.path.trim()
      if (!path) return { ok: false, message: '文件路径是空的' }
      if (draft.draftFiles.some((item) => item.path === path)) return { ok: true, message: `「${file.name}」已经在输入框里了` }
      if (draft.draftFiles.length >= MAX_DRAFT_FILES) {
        return { ok: false, message: `一条消息最多附 ${MAX_DRAFT_FILES} 个文件` }
      }
      storeAction('agent', 'attachDraftFile', { name: file.name, kind: file.kind })
      updateDraft(id, { draftFiles: [...draft.draftFiles, { ...file, path, id: uid('file') }] })
      return { ok: true, message: `已附上「${file.name}」` }
    },
    attachDraftText: (text, id = get().activeChatId) => {
      const draft = draftFor(id)
      if (!draft) return { ok: false, message: '原对话已关闭' }
      const content = text.content.trim()
      if (!content) return { ok: false, message: `「${text.name}」里没有文字` }
      const path = text.path?.trim()
      if (path && draft.draftTexts.some((item) => item.path === path)) {
        return { ok: true, message: `「${text.name}」已经在输入框里了` }
      }
      if (draft.draftTexts.length >= MAX_DRAFT_TEXTS) {
        storeNoop('agent', 'attachDraftText', '文本附件已达上限', { 上限: MAX_DRAFT_TEXTS })
        return { ok: false, message: `一条消息最多附 ${MAX_DRAFT_TEXTS} 份文档 / 文本，先删掉几份再加` }
      }
      const used = draft.draftTexts.reduce((sum, item) => sum + item.content.length, 0)
      const room = ATTACH_TEXT_TOTAL_MAX_CHARS - used
      if (room < ATTACH_TEXT_MIN_ROOM) {
        storeNoop('agent', 'attachDraftText', '文本附件总量已满', { 已用: used, 上限: ATTACH_TEXT_TOTAL_MAX_CHARS })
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
      storeAction('agent', 'attachDraftText', { name: item.name, kind: item.kind, 字数: item.chars, 截断: item.truncated })
      updateDraft(id, { draftTexts: [...draft.draftTexts, item] })
      return {
        ok: true,
        message: item.truncated
          ? `已附上「${item.name}」（共 ${item.chars} 字，太长了只带前 ${item.content.length} 字；AI 需要时可以按路径读后面的）`
          : `已附上「${item.name}」（${item.chars} 字）`
      }
    },
    removeDraftAttachment: (id) =>
      set((state) => ({
        draftImages: state.draftImages.filter((item) => item.id !== id),
        draftFiles: state.draftFiles.filter((item) => item.id !== id),
        draftTexts: state.draftTexts.filter((item) => item.id !== id)
      })),
    clearDraftAttachments: () => set({ draftImages: [], draftFiles: [], draftTexts: [] }),
    setModel: (providerId, modelId) => {
      set((state) => ({
        providerId, modelId,
        chats: state.chats.map((c) => c.id === state.activeChatId ? { ...c, providerId, modelId } : c)
      }))
      persist(get())
    },
    bindTimeline: (timelineId) => {
      const { activeChatId, chats } = get()
      if (controllers.has(activeChatId) || !visibleEditorState().project.timelines.some((t) => t.id === timelineId)) return
      clearPreEditSessions(activeChatId)
      set({ chats: chats.map((c) => c.id === activeChatId ? { ...c, timelineId } : c) })
      persist(get())
    },
    newChat: () => {
      const state = get()
      const current = state.chats.find((item) => item.id === state.activeChatId)
      const chat = { ...blankChat(current?.mode ?? 'edit'), providerId: state.providerId, modelId: state.modelId }
      const selectedSkillId = usedSkill.has(state.activeChatId) ? null : state.selectedSkillId
      activate(chat.id, [chat, ...state.chats], { ...emptyDraft(), selectedSkillId })
      persist(get())
    },
    setChatMode: (mode) => {
      if (get().run.running) {
        storeNoop('agent', 'setChatMode', '上一轮还在进行中，不能切换模式')
        return
      }
      const current = get().chats.find((item) => item.id === get().activeChatId)
      if ((current?.mode ?? 'edit') === mode) return
      storeAction('agent', 'setChatMode', { mode, 新开会话: Boolean(current?.messages.length) })
      if (current && !current.messages.length) {
        set((state) => ({
          chats: state.chats.map((chat) =>
            chat.id === current.id
              ? { ...chat, mode: mode === 'learn' ? 'learn' : undefined, title: mode === 'learn' ? '学习复刻' : '新对话' }
              : chat
          )
        }))
      } else {
        const chat = blankChat(mode)
        activate(chat.id, [chat, ...get().chats])
      }
      persist(get())
    },
    selectChat: (id) => {
      activate(id)
      persist(get())
    },
    deleteChat: (id) => {
      if (controllers.has(id)) return
      const state = get()
      const chats = state.chats.filter((item) => item.id !== id)
      if (!chats.length) chats.push(blankChat())
      drafts.delete(id)
      const approvals = { ...state.approvals }
      delete approvals[id]
      set({ approvals })
      usedSkill.delete(id)
      clearAgentPlan(id)
      clearPreEditSessions(id)
      forgetUserTurns(id)
      forgetArticleDialogs(id)
      if (state.activeChatId === id) activate(chats[0].id, chats)
      else set({ chats })
      persist(get())
    },
    renameChat: (id, title) => {
      const clean = title.trim().slice(0, 60)
      if (!clean) return
      storeAction('agent', 'renameChat', { id, title: clean })
      set((state) => ({ chats: state.chats.map((chat) => (chat.id === id ? { ...chat, title: clean } : chat)) }))
      persist(get())
    },
    setChatGenre: (genre) => {
      const chatId = get().activeChatId
      storeAction('agent', 'setChatGenre', { chatId, genre: genre ?? '(跟随画像)' })
      set((state) => ({
        chats: state.chats.map((chat) => {
          if (chat.id !== chatId) return chat
          const next = { ...chat }
          if (genre) next.genre = genre
          else delete next.genre
          return next
        })
      }))
      persist(get())
    },
    retryLast: () => {
      if (get().run.running) return { ok: false, message: '上一轮还在进行中' }
      const chatId = get().activeChatId
      const chat = get().chats.find((item) => item.id === chatId)
      const messages = chat?.messages ?? []
      let lastUser = -1
      for (let index = messages.length - 1; index >= 0; index -= 1) {
        if (messages[index]?.role === 'user') {
          lastUser = index
          break
        }
      }
      if (lastUser < 0) return { ok: false, message: '这个会话里还没有可以重试的消息' }
      const removed = messages.length - lastUser - 1
      storeAction('agent', 'retryLast', { chatId, 删掉条数: removed })
      clearAgentPlan(get().activeChatId)
      set((state) => ({
        chats: state.chats.map((item) =>
          item.id === chatId ? { ...item, updatedAt: now(), messages: item.messages.slice(0, lastUser + 1) } : item
        )
      }))
      // 空文本 = 不追加用户消息，直接用现有历史（最后一条就是那句用户消息）跑一轮
      startTurn('')
      return { ok: true, message: '已重新发起这一轮' }
    },
    editMessage: (messageId) => {
      if (get().run.running) return { ok: false, message: '上一轮还在进行中，先停止再编辑' }
      const chatId = get().activeChatId
      const chat = get().chats.find((item) => item.id === chatId)
      const index = chat?.messages.findIndex((item) => item.id === messageId) ?? -1
      const message = index >= 0 ? chat?.messages[index] : undefined
      if (!chat || !message || message.role !== 'user') return { ok: false, message: '只能编辑自己发的消息' }
      /**
       * 正文里的附件索引行（[附图1：…] / [附视频文件：…] / [附文本1：…]）要拆出来：
       * 还在内存里的附件放回输入框，索引行本身不留 —— 否则重发时会和新附件的索引行重复。
       * 文件引用只有路径，永远能恢复；图片和文本的正文重启后就没了，恢复不了的保留原行，让模型知道这里曾经附过东西。
       */
      const images: AgentDraftImage[] = []
      const files: AgentDraftFile[] = []
      const texts: AgentDraftText[] = []
      let imageIndex = 0
      let textIndex = 0
      const kept: string[] = []
      for (const line of message.content.split('\n')) {
        const imageLine = /^\[附图(\d+)：(.*)\]$/.exec(line)
        if (imageLine) {
          const data = message.images?.[imageIndex]
          imageIndex += 1
          if (data) {
            images.push({ id: uid('img'), mime: data.mime, data: data.data, label: imageLine[2] ?? '附图', width: 0, height: 0 })
            continue
          }
          kept.push(line)
          continue
        }
        const fileLine = /^\[附(视频|图片|音频)文件：(.+?)（路径：(.+?)(?:；素材库 assetId：(.+?))?）\]$/.exec(line)
        if (fileLine) {
          files.push({
            id: uid('file'),
            kind: fileLine[1] === '视频' ? 'video' : fileLine[1] === '音频' ? 'audio' : 'image',
            name: fileLine[2] ?? '',
            path: fileLine[3] ?? '',
            ...(fileLine[4] ? { assetId: fileLine[4] } : {})
          })
          continue
        }
        if (/^\[附文本\d+：/.test(line)) {
          const item = message.texts?.[textIndex]
          textIndex += 1
          if (item?.content) {
            texts.push({
              id: uid('text'),
              name: item.name,
              source: item.path ? 'file' : 'paste',
              ...(item.path ? { path: item.path } : {}),
              kind: item.kind,
              content: item.content,
              chars: item.chars,
              truncated: Boolean(item.truncated)
            })
            continue
          }
          kept.push(line)
          continue
        }
        kept.push(line)
      }
      storeAction('agent', 'editMessage', {
        chatId,
        删掉条数: chat.messages.length - index,
        恢复附图: images.length,
        恢复文件: files.length,
        恢复文本: texts.length
      })
      clearAgentPlan(get().activeChatId)
      set((state) => ({
        draft: kept.join('\n').trim(),
        draftImages: images,
        draftFiles: files,
        draftTexts: texts,
        chats: state.chats.map((item) =>
          item.id === chatId ? { ...item, updatedAt: now(), messages: item.messages.slice(0, index) } : item
        )
      }))
      persist(get())
      return { ok: true, message: '已放回输入框，改完按发送重新提问' }
    },
    chatMarkdown: (id) => {
      const chat = get().chats.find((item) => item.id === id)
      if (!chat) return ''
      const genre = genrePreset(chat.genre)
      const lines = [
        `# ${chat.title || '对话'}`,
        '',
        `- 模式：${chat.mode === 'learn' ? '学习复刻' : '剪辑'}${genre ? `｜题材：${genre.name}` : ''}`,
        `- 最后更新：${new Date(chat.updatedAt).toLocaleString()}`,
        ''
      ]
      for (const message of chat.messages) {
        if (message.role === 'user') {
          lines.push('## 你', '', message.content, '')
        } else if (message.role === 'assistant') {
          if (message.content.trim()) lines.push('## AI', '', message.content.trim(), '')
          if (message.content.trim() && message.runStats) lines.push(`> ${runStatsLine(message.runStats)}`, '')
        } else if (message.role === 'tool') {
          lines.push(`> 工具 ${message.toolName ?? ''}${message.toolOk === false ? '（失败）' : ''}${message.toolBrief ? `：${message.toolBrief}` : ''}`, '')
        } else if (message.noteKind === 'error') {
          lines.push(`> ⚠ ${message.content}`, '')
        } else if (message.noteKind === 'note') {
          lines.push(`> ${message.content}`, '')
        }
      }
      return lines.join('\n')
    },
    selectSkill: (id) => {
      if (!id) {
        storeAction('agent', 'selectSkill', { 取消选择: true })
        set({ selectedSkillId: null })
        persist(get())
        return
      }
      const skill = findSkill(id)
      if (!skill) {
        storeNoop('agent', 'selectSkill', '找不到该技能', { id })
        return
      }
      // 关键改动：不再往输入框里拼提示词。选中的技能会作为 <selected_skill>
      // 注入系统段，模型必须先 load_skill 拿到完整工作流再动手。
      storeAction('agent', 'selectSkill', { id: skill.id, slug: skill.slug, name: skill.name })
      // 刚选的还没用过：接着点「新对话」时要留着它
      usedSkill.delete(get().activeChatId)
      // 选中 = 用这个技能：切回对话页；再点一次是取消锁定，留在原来那一页（多半还在技能页里挑）
      set((state) =>
        state.selectedSkillId === skill.id ? { selectedSkillId: null } : { selectedSkillId: skill.id, sideTab: 'chats' }
      )
      persist(get())
    },
    runScripted: async ({ text, title, skillSlug, chatId, timelineId, signal, workflowId }) => {
      if (signal?.aborted) return null
      const known = chatId ? get().chats.find((c) => c.id === chatId) : undefined
      if (known && (known.mode === 'learn' || controllers.has(known.id))) return null
      const chat = known ?? {
        ...blankChat('edit'), title: title.slice(0, 36),
        providerId: get().providerId, modelId: get().modelId
      }
      if (!known) set((state) => ({ chats: [chat, ...state.chats] }))
      const skill = skillSlug ? findSkill(skillSlug) : null
      storeAction('agent', 'runScripted', { 会话: chat.id, 技能: skill?.slug ?? '(未指定)', 字数: text.length })
      return startTurn(text, {
        origin: 'workflow', noPreEdit: true, autoRun: !!workflowId, workflowId,
        chatId: chat.id, skillId: skill?.id ?? null, timelineId, signal
      })
    },
    runWorkflow: (id) => {
      const workflow = get().workflows.find((item) => item.id === id)
      if (!workflow) {
        storeNoop('agent', 'runWorkflow', '找不到该工作流', { id })
        return
      }
      if (get().run.running) {
        storeNoop('agent', 'runWorkflow', '上一轮还在进行中', { id })
        return
      }
      // 一键任务都是剪辑流程：在学习复刻会话里点，要先回到剪辑模式（必要时新开一个剪辑会话）
      if (get().chats.find((chat) => chat.id === get().activeChatId)?.mode === 'learn') get().setChatMode('edit')
      const skill = findSkill(workflow.skillSlug)
      storeAction('agent', 'runWorkflow', {
        id,
        name: workflow.name,
        技能: skill?.slug ?? workflow.skillSlug,
        步数: workflow.steps.length
      })
      set({ selectedSkillId: skill?.id ?? null, sideTab: 'chats' })
      // 一键任务：选技能 + 预置步骤清单 + 立即发起，不再让用户自己按发送。
      // 预置请求标 origin：它是程序写的，工具判断「用户亲口说过什么」时不算它（见 AgentMessage.origin）
      startTurn(workflow.request, { planPreview: workflow.steps, withAttachments: true, origin: 'workflow' })
    },
    sendDraft: () => {
      const text = get().draft.trim()
      const attached = get().draftImages.length + get().draftFiles.length + get().draftTexts.length
      if (!text && !attached) {
        storeNoop('agent', 'sendDraft', '草稿为空')
        return
      }
      // 只附了东西没写字也能发：图 → 先看图说说；文档 → 先读一遍说要点
      const fallback = get().draftImages.length
        ? '请先看附图，说说画面里有什么、有什么问题。'
        : get().draftTexts.length
          ? '请先读一下附件，说说主要内容，以及可以怎么用在这个视频里。'
          : '请看附件。'
      startTurn(text || fallback, { withAttachments: true })
    },
    sendPreEditMessage: (chatId, text) => {
      if (controllers.has(chatId)) return { ok: false, message: '上一轮还在进行中' }
      if (!get().chats.some((chat) => chat.id === chatId)) return { ok: false, message: '找不到这个会话' }
      void startTurn(text, { chatId })
      return { ok: true, message: '已发给 AI' }
    },
    stop: (id = get().activeChatId) => {
      const controller = controllers.get(id)
      if (!controller) return
      storeAction('agent', 'stop', { chatId: id, 轮次: get().runs[id]?.round, 工具步数: get().runs[id]?.toolRuns })
      controller.abort()
    },
    resume: () => {
      if (get().run.running) {
        storeNoop('agent', 'resume', '上一轮还在进行中')
        return
      }
      storeAction('agent', 'resume', {})
      startTurn('继续')
    },
    captureForProject: () => {
      const state = get()
      const chats = chatsForProject(state.chats, state.activeChatId)
      if (!chats.length) return undefined
      const plans = chats.flatMap(({ id }) => {
        const { steps } = agentPlanSnapshot(id)
        return steps.length ? [{ chatId: id, steps }] : []
      })
      const plan = agentPlanSnapshot(state.activeChatId)
      return {
        version: 1,
        chats,
        activeChatId: chats.some((chat) => chat.id === state.activeChatId) ? state.activeChatId : (chats[0] as AgentChat).id,
        ...(plans.length ? { plans } : {}),
        ...(plan.steps.length ? { plan: { chatId: state.activeChatId, steps: plan.steps } } : {})
      }
    },
    restoreForProject: (data, context) => {
      const previous = [...controllers.values()]
      controllers.clear()
      for (const controller of previous) controller.abort()
      drafts.clear()
      usedSkill.clear()
      clearAllAgentPlans()
      clearPreEditSessions()
      forgetUserTurns()
      forgetArticleDialogs()
      const state = get()
      const current = state.chats.filter((chat) => chat.messages.length)
      const fromFile = context.reason === 'open' ? parseAgentProjectData(data) : null
      const target = context.projectPath
      /**
       * 手里这份工作副本是不是就是这个工程的：
       * - 存档路径一样（重开同一个工程、恢复它的草稿）；
       * - 都是没保存过的工程，并且和草稿里的对话有同一个会话（恢复这次启动前崩掉的那个未保存工程）。
       */
      const sameProject =
        context.reason === 'open' &&
        ((typeof target === 'string' && typeof workingProjectPath === 'string' && stashKey(target) === stashKey(workingProjectPath)) ||
          (target === null && workingProjectPath === null && Boolean(fromFile?.chats.some((chat) => current.some((item) => item.id === chat.id)))))
      // 手里这份是别的已保存工程的、还没存进它的存档：先暂存，下次打开那个工程合并回去
      if (!sameProject && typeof workingProjectPath === 'string' && current.length) {
        stashChats(workingProjectPath, current, state.activeChatId)
      }
      const stashed = context.reason === 'open' && typeof target === 'string' ? takeStash(target) : null
      let chats: AgentChat[]
      let from: string
      if (context.reason === 'open' && (fromFile || sameProject || stashed)) {
        // 正文最全的存档放第一个：同一个会话一样新时取它
        chats = mergeChats(fromFile?.chats ?? [], sameProject ? current : [], stashed?.chats ?? [])
        from = [fromFile ? '存档' : '', sameProject ? '本机副本' : '', stashed ? '暂存' : ''].filter(Boolean).join(' + ')
      } else {
        chats = []
        from = '空白'
      }
      if (!chats.length) chats = [blankChat()]
      const activeChatId =
        [fromFile?.activeChatId, sameProject ? state.activeChatId : undefined, stashed?.activeChatId].find(
          (id): id is string => Boolean(id) && chats.some((chat) => chat.id === id)
        ) ?? (chats[0] as AgentChat).id
      workingProjectPath = target
      for (const plan of fromFile?.plans ?? (fromFile?.plan ? [fromFile.plan] : [])) {
        if (!chats.some((c) => c.id === plan.chatId)) continue
        const steps = restorablePlanSteps(plan.steps)
        if (steps.length) setAgentPlan(steps, plan.chatId)
      }
      storeAction('agent', 'restoreForProject', {
        原因: context.reason,
        工程: target ?? '(未保存)',
        来源: from,
        会话数: chats.length,
        消息总数: chats.reduce((sum, chat) => sum + chat.messages.length, 0)
      })
      const active = chats.find((c) => c.id === activeChatId)
      set({
        chats,
        activeChatId,
        providerId: active?.providerId ?? state.providerId,
        modelId: active?.modelId ?? state.modelId,
        runs: {}, approvals: {}, run: idleRun(), sending: false,
        draft: '',
        draftImages: [],
        draftFiles: [],
        draftTexts: [],
        selectedSkillId: null,
        sideTab: 'chats'
      })
      persist(get())
    },
    markProjectSaved: (projectPath) => {
      if (workingProjectPath === projectPath) return
      workingProjectPath = projectPath
      persist(get())
    }
  }
})

/**
 * AI 跑的时候每隔几秒把对话落一次盘（本机工作副本）。
 *
 * 以前只在一轮结束时才写：一轮跑 40 分钟、中途卡死或被关掉，这 40 分钟的对话就全没了
 * （2026-10-13 罗斯福）。写盘有成本（整份对话 JSON 化 + 同步写 localStorage），所以节流成最多每 4 秒一次，
 * 最后一次变化之后补写一次。
 */
const LIVE_PERSIST_MS = 4000
let livePersistTimer: number | null = null
let livePersistAt = 0
useAgent.subscribe((state, prev) => {
  if (state.chats === prev.chats || !Object.keys(state.runs).length) return
  if (livePersistTimer !== null) return
  const wait = Math.max(0, livePersistAt + LIVE_PERSIST_MS - Date.now())
  livePersistTimer = window.setTimeout(() => {
    livePersistTimer = null
    livePersistAt = Date.now()
    persist(useAgent.getState())
  }, wait)
})
// 关窗口 / 刷新之前补写一次：节流窗口里最后几秒的对话也别丢
if (typeof window !== 'undefined') {
  window.addEventListener('beforeunload', () => {
    if (livePersistTimer !== null) window.clearTimeout(livePersistTimer)
    livePersistTimer = null
    persist(useAgent.getState())
  })
}

// 自定义技能读盘 / 保存 / 导入 / 删除之后刷新侧栏的技能列表（模型那一侧 allSkills() 已经是新的了）
subscribeCustomSkills(() => {
  const selected = useAgent.getState().selectedSkillId
  useAgent.setState({
    skills: allSkills(),
    // 选中的自定义技能被删了 / 改名了：取消选择，别让 <selected_skill> 指向一个不存在的技能
    ...(selected && !findSkill(selected) ? { selectedSkillId: null } : {})
  })
})
