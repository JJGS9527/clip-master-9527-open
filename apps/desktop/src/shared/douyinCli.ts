/**
 * 抖音官方命令行客户端（douyin-open-cli，抖音开放平台出的）的共享类型和常量。
 * 主进程 main/douyinCli/*、实验功能「自动发布」（抖音走官方接口）和实验功能「抖音助手」共用。
 *
 * ## 来源
 * 只从官方渠道取：版本号问 open.douyin.com 的版本接口，安装包和校验文件从官方 CDN 下（见 main/douyinCli/install.ts）。
 * 官方《抖音CLI开放接口使用说明》要求「仅从我们公布的官方渠道获取本接口及安装包」，所以不打进本软件的安装包。
 *
 * ## 一台电脑一份登录
 * CLI 的登录凭据存在 Windows 注册表（DPAPI 加密）里，按系统用户算：自动发布和抖音助手登录的一定是同一个抖音号。
 */

/** 官方发行目录（安装包、校验文件、安装指南都在这里） */
export const DOUYIN_CLI_BASE = 'https://lf-aihub.douyinpic.com/obj/developer/douyin-open-cli/'
/** 官方版本接口：{"data":{"latest_version":"1.0.6"},"err_no":0} */
export const DOUYIN_CLI_VERSION_URL = 'https://open.douyin.com/api/douyin/v1/cli/version/'
/** 官方《抖音CLI开放接口使用说明》：展示登录二维码时必须一起给 */
export const DOUYIN_CLI_USAGE_URL = 'https://lf3-cdn-tos.draftstatic.com/obj/ies-hotsoon-draft/microapp/86028a46-aa98-44d8-96eb-7b6add11cbe9.html'
/** 官方 Skill 规定的扫码提示语（和二维码放在同一处给用户看） */
export const DOUYIN_LOGIN_NOTICE = '请用抖音「扫一扫」扫描下方二维码，完成登录。在使用前请阅读 CLI 使用说明并知悉可能风险。'
/** 登录时官方一次申请的权限比本软件用到的多：界面上要说清楚 */
export const DOUYIN_SCOPE_NOTICE =
  '官方组件登录时会一次申请全部默认权限（共 23 项，含观看历史、喜欢、收藏、AI 分身管理），不能只选一部分。本软件只用：发布作品、查自己的作品和评论、回复评论、搜索、账号资料。可以随时在抖音「设置 → 授权管理」里撤回。'

/** 抖音作品描述（接口字段 text）最多多少字 */
export const DOUYIN_TEXT_MAX = 1000
/** 文案末尾默认加的 AI 声明（设置里能改；空 = 不加） */
export const DEFAULT_DOUYIN_AI_NOTE = '本视频含 AI 生成内容'

export type DouyinCliError = {
  /** CLI 的错误码（AUTH_REQUIRED、REQUEST_TIMEOUT、WRITE_OUTCOME_UNKNOWN…），本软件自己的错误用 KB_ 开头 */
  code: string
  message: string
  retryable?: boolean
  /** CLI 给的诊断（原因、请求阶段、已用时间、有没有收到响应），不含凭据 */
  details?: unknown
}

export type DouyinCliResult<T = unknown> =
  | { ok: true; data: T; logId?: string }
  | { ok: false; error: DouyinCliError; data?: unknown; logId?: string }

/** 结果不确定（写请求发出去了但不知道成没成）：不能自动重发，要先核对 */
export const DOUYIN_UNKNOWN_CODES: ReadonlySet<string> = new Set(['WRITE_OUTCOME_UNKNOWN', 'REQUEST_TIMEOUT', 'REQUEST_CANCELED', 'KB_TIMEOUT', 'KB_CANCELED_IN_FLIGHT'])
/** 要重新扫码 */
export const DOUYIN_LOGIN_CODES: ReadonlySet<string> = new Set(['AUTH_REQUIRED', 'AUTH_SCOPE_INSUFFICIENT', 'SCOPE_INSUFFICIENT'])

export type DouyinCliSource = 'custom' | 'managed' | 'official'

export type DouyinInstallInfo = {
  installed: boolean
  version?: string
  exe?: string
  /** custom = 设置里填的路径；managed = 本软件从官方 CDN 下载的；official = 官方安装脚本装的（%LOCALAPPDATA%\douyin-open-cli\bin） */
  source?: DouyinCliSource
  /** 官方最新版本（查过才有） */
  latest?: string
  updateAvailable?: boolean
  checkedAt?: number
  /** 正在下载 / 安装 */
  installing?: boolean
  message?: string
}

export type DouyinAccount = {
  /** null = 还没查过 */
  loggedIn: boolean | null
  nickname?: string
  avatar?: string
  /** 登录票据到期时间（CLI 给的原样字符串） */
  expiresAt?: string
  tokenExpired?: boolean
  /** 本软件要用、但这次登录没给的权限 */
  missingScopes?: string[]
  /** 要重新扫码的原因（中文） */
  reason?: string
  checkedAt?: number
}

export type DouyinLoginStep = {
  /** success = 已登录（复用了已有登录或扫码完成）；pending = 等扫码；failed = 出错 */
  status: 'success' | 'pending' | 'failed'
  /** 二维码 PNG 的本地路径（已放行给界面读） */
  qrPath?: string
  expiresAt?: string
  retryAfterSec?: number
  /** 二维码图片显示不了时的兜底链接 */
  verificationUrl?: string
  message: string
}

export type DouyinInstallProgress = {
  stage: 'check' | 'download' | 'verify' | 'extract' | 'done' | 'error'
  received?: number
  total?: number
  message: string
}

export type DouyinCliState = { install: DouyinInstallInfo; account: DouyinAccount }

export const DOUYIN_CLI_STATE_CHANNEL = 'douyinCli:state'
export const DOUYIN_CLI_PROGRESS_CHANNEL = 'douyinCli:installProgress'

/** 可见范围：0 所有人 / 1 仅自己 / 2 好友（接口字段 private_status） */
export type DouyinVisibility = 0 | 1 | 2
export const DOUYIN_VISIBILITY_LABEL: Record<DouyinVisibility, string> = { 0: '所有人可见', 1: '仅自己可见', 2: '好友可见' }

export function isDouyinVisibility(value: unknown): value is DouyinVisibility {
  return value === 0 || value === 1 || value === 2
}

/** 发布到抖音的那段文字的组成：标题、简介、话题（不带 #） */
export type DouyinCopyParts = { title: string; description: string; tags: string[] }

const chars = (s: string): string[] => [...s]
const cut = (s: string, n: number): string => chars(s).slice(0, Math.max(0, n)).join('')

/** 话题清洗：去掉 #、空白和标点，去重，最多 maxTags 个 */
export function cleanDouyinTags(tags: readonly string[], maxTags = 10): string[] {
  const out: string[] = []
  for (const raw of tags) {
    const tag = String(raw).replace(/^#+/, '').replace(/[\s#,，、。.!！?？]+/g, '').slice(0, 30)
    if (tag && !out.includes(tag)) out.push(tag)
  }
  return out.slice(0, maxTags)
}

/**
 * 拼成抖音的作品描述（用户 2026-12-04 定的「甲」）：标题、简介、话题、AI 声明各占一行，空的那行不要。
 *
 *     三分钟看懂多哥的历史
 *     被一刀切开的「模范殖民地」，背后是一条铁路的故事。
 *     #历史 #非洲 #冷知识
 *     本视频含 AI 生成内容
 *
 * 超过 1000 字先截简介，还超就截标题；话题和 AI 声明不截（话题最多 10 个、AI 声明设置里限 60 字）。
 */
export function buildDouyinText(parts: DouyinCopyParts, aiNote: string, maxTags = 10): { text: string; notes: string[] } {
  const notes: string[] = []
  let title = parts.title.replace(/\s+/g, ' ').trim()
  let description = parts.description.replace(/\r\n/g, '\n').trim()
  const tags = cleanDouyinTags(parts.tags, maxTags)
  if (parts.tags.length > tags.length && parts.tags.filter((t) => String(t).replace(/^#+/, '').trim()).length > maxTags) notes.push(`话题最多 ${maxTags} 个，多的没加`)
  const tagLine = tags.map((tag) => `#${tag}`).join(' ')
  const note = cut(aiNote.replace(/\s+/g, ' ').trim(), 60)
  const join = (): string => [title, description, tagLine, note].filter(Boolean).join('\n')
  let text = join()
  if (chars(text).length > DOUYIN_TEXT_MAX) {
    const over = chars(text).length - DOUYIN_TEXT_MAX
    const keep = chars(description).length - over
    description = keep > 0 ? `${cut(description, keep - 1)}…` : ''
    notes.push(`描述超过 ${DOUYIN_TEXT_MAX} 字，简介截短了`)
    text = join()
  }
  if (chars(text).length > DOUYIN_TEXT_MAX) {
    const over = chars(text).length - DOUYIN_TEXT_MAX
    title = cut(title, chars(title).length - over)
    notes.push('标题也截短了')
    text = join()
  }
  return { text, notes }
}

/** 从官方返回里整理出来的一条作品（字段取不到就留空，见 main/douyinCli/core/extract.ts） */
export type DouyinVideoItem = {
  id: string
  title: string
  createdAt?: number
  cover?: string
  author?: string
  url?: string
  likes?: number
  comments?: number
  shares?: number
  plays?: number
  collects?: number
  /** 搜索结果里自带的作品文稿（high_quality_text） */
  text?: string
  /** 状态 / 可见范围（原样） */
  status?: string
}

export type DouyinComment = {
  id: string
  text: string
  user?: string
  createdAt?: number
  likes?: number
  replies?: number
  /** 这条是回复：它回复的那条一级评论 */
  parentId?: string
  top?: boolean
}

export type DouyinUserItem = { name: string; avatar?: string; followers?: number; signature?: string; uniqueId?: string }

/** 评论回复清单里的一条（见 main/douyinCli/core/comments.ts） */
export type CommentDraft = {
  /** 作品 ID（数字字符串，来自真实查询） */
  videoId: string
  /** 回复哪条一级评论；不填 = 在作品下发一条新评论 */
  commentId?: string
  /** 回复的是一条回复（楼中楼）：被回复的那条回复的 ID；commentId 填它所在的一级评论 */
  replyToReplyId?: string
  text: string
  /** 给用户看的「回给谁、原评论说了什么」 */
  target?: string
}

export type CommentItemStatus = 'pending' | 'sending' | 'sent' | 'failed' | 'unknown' | 'skipped'

export type CommentItemResult = { status: CommentItemStatus; message?: string; logId?: string; at?: number }

/** 一条抖音发布任务记着的远端状态（存在任务文件里；见 main/douyinCli/core/publish.ts） */
export type DouyinRemote = {
  /** 上传视频返回的加密 video_id（不是作品 ID） */
  videoId?: string
  uploadedAt?: number
  /** 封面图上传返回的 image_id */
  imageId?: string
  /** 封面没传上的原因（不再重试） */
  coverFailed?: string
  /** 投稿请求发出的时间（发出去了但还没拿到结果 = 结果不确定） */
  submittedAt?: number
  /** 投稿成功返回的作品 ID */
  itemId?: string
  /** 核对时在作品列表里找到了 */
  verified?: boolean
}

/** 一条抖音任务的发布选项 */
export type DouyinPublishOptions = {
  visibility: DouyinVisibility
  allowDownload: boolean
  /** 没有封面图时用第几秒的画面当封面（null = 平台默认） */
  coverSec: number | null
}

export const DEFAULT_DOUYIN_OPTIONS: DouyinPublishOptions = { visibility: 0, allowDownload: true, coverSec: null }

export function cleanDouyinOptions(raw: unknown): DouyinPublishOptions {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Partial<DouyinPublishOptions>
  const sec = typeof o.coverSec === 'number' && Number.isFinite(o.coverSec) && o.coverSec >= 0 ? Math.min(3600, o.coverSec) : null
  return { visibility: isDouyinVisibility(o.visibility) ? o.visibility : 0, allowDownload: o.allowDownload !== false, coverSec: sec }
}

/** 抖音作品链接（作品 ID 是数字字符串） */
export function douyinVideoUrl(itemId: string): string {
  return /^\d{6,30}$/.test(itemId) ? `https://www.douyin.com/video/${itemId}` : ''
}
