/**
 * 实验功能「抖音助手」的共享类型（主进程 main/douyinAssistant/*、抖音助手窗口 douyin.html、主窗口的 AI 剪辑、preload 共用）。
 *
 * 和「自动发布」是两个独立的实验功能：各自的开关、窗口、任务列表和数据目录（userData\douyin-assistant）。
 * 只共用最底下那层抖音官方组件（main/douyinCli）—— 官方组件一台电脑只有一份登录，所以两边登录的是同一个抖音号。
 *
 * ## 能做什么（全部走抖音官方接口 douyin-open-cli）
 * - 发布：只发抖音；上传 → 封面 → 投稿 → 核对作品列表；能定时、能「只上传不发布」；
 * - 作品复盘：自己的作品列表、详情、口播文稿，交给 AI 分析；
 * - 评论：拉评论和回复，AI 起草，整份清单确认一次后逐条间隔发送（规矩见 main/douyinCli/core/comments.ts）；
 * - 搜索：综合、视频、图文、用户（以图搜图要真实手机设备参数，官方 CLI 在电脑上用不了，不做）；
 * - 对话：窗口里自己的 AI 对话框，和 AI 剪辑的对话框互相调用（见下面「互相调用」）。
 *
 * ## 写操作的确认
 * 发布、发评论都分两步：先出方案（plan），再确认（confirm）。确认框由**主进程**弹在发起的那个窗口上，
 * 列出实际文件、账号、最终文案 / 每条回复 —— 用户点了「确认」才执行。界面和 AI 都绕不过去。
 *
 * ## 互相调用
 * - 直接调工具：AI 剪辑对话能调 douyin_* 工具；抖音助手对话能调四个剪辑功能（导出当前工程、读时间线、读字幕、查素材库），
 *   由主进程转给主窗口执行（EDITOR_TOOLS_FOR_ASSISTANT）。
 * - 转交任务：AI 剪辑用 ask_douyin_assistant 把整件事交给抖音助手（在抖音助手窗口的对话里做完，结果传回来）；
 *   抖音助手用 ask_ai_editor 交给 AI 剪辑。正在转交中的那一方不能再转交回去（防止来回套娃卡死）。
 */
import type { CommentDraft, CommentItemResult, DouyinComment, DouyinCopyParts, DouyinPublishOptions, DouyinRemote, DouyinUserItem, DouyinVideoItem } from './douyinCli'
import type { AgentToolDef } from './agentChat'

export type { CommentDraft, CommentItemResult, DouyinComment, DouyinUserItem, DouyinVideoItem }

export type DaJobStatus = 'pending' | 'running' | 'uploaded' | 'done' | 'failed' | 'needsLogin' | 'needsUser' | 'canceled'

export type DaJobSource = 'window' | 'assistantChat' | 'editorChat'

export type DaPublishJob = {
  id: string
  createdAt: number
  videoPath: string
  cover: string | null
  copy: DouyinCopyParts
  /** 按「甲」拼好的作品描述（确认框里给用户看过的就是这一份） */
  text: string
  options: DouyinPublishOptions
  /** null = 马上发 */
  scheduleAt: number | null
  /** 只上传视频和封面，停在投稿前（等用户点「发布」） */
  uploadOnly: boolean
  source: DaJobSource
  status: DaJobStatus
  message?: string
  remote?: DouyinRemote
  confirmPublish?: boolean
  resubmit?: boolean
  startedAt?: number
  finishedAt?: number
}

export type DaCommentBatch = {
  id: string
  createdAt: number
  items: CommentDraft[]
  results: CommentItemResult[]
  status: 'sending' | 'done' | 'stopped'
  stopped?: string
  intervalSec: number
  source: DaJobSource
}

export type DaSettings = {
  /** 作品描述末尾的 AI 声明（空 = 不加） */
  aiNote: string
  /** 评论之间至少等几秒（下限 10） */
  commentIntervalSec: number
  defaultVisibility: DouyinPublishOptions['visibility']
  allowDownload: boolean
}

/** 主窗口报给抖音助手的信息 */
export type DaEditorInfo = {
  /** 「抖音助手」实验功能开着没有（主窗口的设置说了算） */
  enabled: boolean
  /** AI 剪辑对话里选的模型（抖音助手对话默认用同一个） */
  providerId?: string
  modelId?: string
  projectName?: string
  /** 抖音助手能调的那几个剪辑工具的说明（由主窗口给，和 AI 剪辑里的完全一致） */
  editorTools: AgentToolDef[]
}

export type DaTab = 'chat' | 'account' | 'publish' | 'videos' | 'comments' | 'search' | 'settings'

export type DaState = {
  jobs: DaPublishJob[]
  running: { jobId: string; step: string } | null
  batches: DaCommentBatch[]
  settings: DaSettings
  /** 主窗口连着没有、它报来的信息 */
  editor: (DaEditorInfo & { connected: true }) | { connected: false; enabled?: boolean; editorTools: AgentToolDef[] }
  /** 官方组件现在在做什么（排队时界面上显示） */
  cliBusy: { label: string; since: number; waiting: number } | null
}

// ── 发布方案 ─────────────────────────────────────────────

export type DaPublishDraft = {
  videoPath: string
  cover?: string | null
  title: string
  description: string
  tags: string[]
  visibility?: DouyinPublishOptions['visibility']
  allowDownload?: boolean
  coverSec?: number | null
  /** 毫秒时间戳；不给 = 马上 */
  scheduleAt?: number | null
  uploadOnly?: boolean
  source: DaJobSource
}

export type DaPublishPlan = {
  id: string
  createdAt: number
  draft: DaPublishDraft
  videoName: string
  sizeBytes: number
  durationSec?: number
  text: string
  notes: string[]
  account: string
  /** 同一个文件最近发过 / 正在发 */
  duplicates: string[]
}

// ── 查询 ────────────────────────────────────────────────

export type DaSearchType = 'all' | 'video' | 'image-text' | 'users'

export type DaQuery =
  | { kind: 'myVideos'; count?: number; maxTime?: number }
  | { kind: 'videoDetail'; videoId: string }
  | { kind: 'videoText'; videoId: string }
  | { kind: 'comments'; videoId: string; pageSize?: number; pageToken?: string }
  | { kind: 'replies'; videoId: string; commentId: string; pageSize?: number; pageToken?: string }
  | { kind: 'search'; type: DaSearchType; keyword: string; count?: number; sortType?: 0 | 1 | 2; publishTime?: 0 | 1 | 7 | 180; duration?: '' | '0' | '1~5' | '5~10000'; cursor?: string; searchId?: string }

export type DaQueryResult = {
  ok: boolean
  message: string
  videos?: DouyinVideoItem[]
  comments?: DouyinComment[]
  users?: DouyinUserItem[]
  /** 作品文稿 */
  text?: string
  page?: { cursor?: string; searchId?: string; hasMore?: boolean }
  /** 精简过的原始返回（给 AI 看；去掉头像、长链接） */
  raw?: unknown
  needsLogin?: boolean
  logId?: string
}

// ── 评论方案 ─────────────────────────────────────────────

export type DaCommentPlan = { id: string; createdAt: number; items: CommentDraft[]; problems: string[]; intervalSec: number; source: DaJobSource }

// ── 主进程 ↔ 窗口的通道 ─────────────────────────────────

export const DA_STATE_CHANNEL = 'douyinAssistant:stateChanged'
/** 主进程 → 抖音助手窗口：切到某一页（AI 剪辑要扫码登录时打开账号页） */
export const DA_NAVIGATE_CHANNEL = 'douyinAssistant:navigate'
/** 主进程 → 抖音助手窗口：AI 剪辑转交来的任务 */
export const DA_TASK_CHANNEL = 'douyinAssistant:task'
/** 主进程 → 主窗口：抖音助手要调剪辑工具 / 转交任务给 AI 剪辑 */
export const DA_EDITOR_REQUEST_CHANNEL = 'douyinAssistant:editorRequest'

export type DaNavigate = { tab: DaTab; startLogin?: boolean }
export type DaTaskRequest = { reqId: string; text: string }
export type DaTaskReply = { ok: boolean; content: string }
export type DaEditorRequestBody = { kind: 'tool'; name: string; args: string } | { kind: 'task'; text: string }
export type DaEditorRequest = DaEditorRequestBody & { reqId: string }

/** 抖音助手能直接调的剪辑工具（只开放这几个：导出当前工程、读时间线、读字幕、查素材库） */
export const EDITOR_TOOLS_FOR_ASSISTANT = ['export_video', 'read_timeline', 'get_transcript', 'list_assets'] as const
export type EditorToolForAssistant = (typeof EDITOR_TOOLS_FOR_ASSISTANT)[number]

export function isEditorToolForAssistant(name: string): name is EditorToolForAssistant {
  return (EDITOR_TOOLS_FOR_ASSISTANT as readonly string[]).includes(name)
}

export const DEFAULT_DA_SETTINGS: DaSettings = { aiNote: '本视频含 AI 生成内容', commentIntervalSec: 15, defaultVisibility: 0, allowDownload: true }

/** 转交任务时消息开头的标记（收到的一方据此知道这是另一边交来的、做完要汇报结果） */
export const FROM_EDITOR_MARK = '【AI 剪辑转交】'
export const FROM_ASSISTANT_MARK = '【抖音助手转交】'
