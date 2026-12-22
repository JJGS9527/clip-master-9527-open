/**
 * 实验功能「自动发布」的共享类型：主进程 main/autoPublish/*、发布窗口（renderer/publish.html）、preload 共用。
 *
 * ## 怎么发
 * 用**电脑上装的 Microsoft Edge 或 Google Chrome**（不是软件里的内嵌浏览器）：以一个发布专用的浏览器资料夹启动它，
 * 第一次要用户在这个浏览器窗口里自己扫码 / 输密码登录各平台，之后一直记着（见 main/autoPublish/browser.ts）。
 * 每次发布开一个标签页，打开平台的创作者后台上传页，然后按脚本（main/autoPublish/platforms.ts）**模拟鼠标和键盘**一步步操作：
 * 点按钮、在输入框里打字、按回车；选文件那一步走浏览器调试协议直接把文件交给上传框（系统的「打开文件」对话框没法点）。
 * 用的是 Chromium 调试协议的 Input 域（Input.dispatchMouseEvent / insertText / dispatchKeyEvent），
 * 网页收到的是和真人操作一样的可信事件；不动系统真实的鼠标指针，发布的时候你照样能用电脑。
 *
 * ## 抖音：默认走官方接口（2026-12-04 起）
 * 抖音开放平台出了官方命令行组件 douyin-open-cli（见 shared/douyinCli.ts、main/douyinCli）：扫码登录后用官方接口上传、投稿，
 * 「抖音怎么发」还可选择网页脚本或 Windows 桌面版。桌面版连接抖音进程内的创作者中心，
 * 通过系统辅助功能操作控件和选文件窗口，需要前台的鼠标键盘。其余 6 个平台照旧走浏览器。
 *
 * ## 边界
 * - 只登录、只发布用户自己的账号；不绕验证码、不改浏览器指纹。碰到验证码 / 短信验证 / 风控弹窗就停下来，把窗口留给用户处理。
 * - 平台改版会让脚本失效：每一步都限时，失败时截图存进日志目录，任务标成「失败」并写清停在哪一步。
 */
import type { DouyinPublishOptions, DouyinRemote } from './douyinCli'

export type PublishPlatformId = 'douyin' | 'bilibili' | 'youtube' | 'instagram' | 'x' | 'kuaishou' | 'wechat'

/** 平台封面最想要的比例（按顺序挑：发布任务里有哪个比例的封面就用哪个） */
export type PublishCoverRatio = '9:16' | '3:4' | '4:3' | '16:9' | '1:1'

export type PublishPlatformMeta = {
  id: PublishPlatformId
  name: string
  /** 登录页（「登录」按钮打开这里） */
  loginUrl: string
  /** 上传 / 发布页 */
  uploadUrl: string
  /** 标题最多几个字（超了自动截断并提醒）；0 = 这个平台没有单独的标题框（标题并进正文） */
  titleMax: number
  /** 正文 / 简介最多几个字 */
  descMax: number
  /** 最多几个话题 */
  tagMax: number
  /** 话题怎么写：hash = 在正文里写 #话题；field = 有单独的标签框（输一个回车一个） */
  tagStyle: 'hash' | 'field'
  /** 能不能自动上传封面 */
  cover: boolean
  coverRatios: PublishCoverRatio[]
  /** 能不能在平台上设定时发布（不能的话由本软件到点再发） */
  note: string
}

export const PUBLISH_PLATFORMS: readonly PublishPlatformMeta[] = [
  {
    id: 'douyin',
    name: '抖音',
    loginUrl: 'https://creator.douyin.com/',
    uploadUrl: 'https://creator.douyin.com/creator-micro/content/upload',
    titleMax: 30,
    descMax: 1000,
    tagMax: 5,
    tagStyle: 'hash',
    cover: true,
    coverRatios: ['3:4', '9:16', '4:3'],
    note: '支持官方接口、抖音桌面版和创作者中心网页。桌面版可分别设置横竖封面、合集和自主声明。'
  },
  {
    id: 'bilibili',
    name: 'B站',
    loginUrl: 'https://passport.bilibili.com/login',
    uploadUrl: 'https://member.bilibili.com/platform/upload/video/frame',
    titleMax: 80,
    descMax: 2000,
    tagMax: 10,
    tagStyle: 'field',
    cover: true,
    coverRatios: ['4:3', '16:9'],
    note: 'B站创作中心网页版：上传视频 → 标题、标签（输一个回车一个）、简介 → 封面 → 立即投稿'
  },
  {
    id: 'youtube',
    name: 'YouTube',
    loginUrl: 'https://accounts.google.com/ServiceLogin?service=youtube&continue=https%3A%2F%2Fstudio.youtube.com%2F',
    uploadUrl: 'https://studio.youtube.com/',
    titleMax: 100,
    descMax: 5000,
    tagMax: 15,
    tagStyle: 'hash',
    cover: true,
    coverRatios: ['16:9', '4:3'],
    note: 'YouTube Studio：上传 → 标题 / 说明（#话题写在说明里）→ 自定义缩略图（频道要验证过才能传）→ 不是面向儿童 → 公开 → 发布'
  },
  {
    id: 'instagram',
    name: 'Instagram',
    loginUrl: 'https://www.instagram.com/accounts/login/',
    uploadUrl: 'https://www.instagram.com/',
    titleMax: 0,
    descMax: 2200,
    tagMax: 30,
    tagStyle: 'hash',
    cover: false,
    coverRatios: ['3:4', '1:1'],
    note: 'Instagram 网页版：新建帖子 → 选视频 → 下一步 → 写说明（#话题）→ 分享。网页版不能单独传封面，用视频首帧'
  },
  {
    id: 'x',
    name: 'X',
    loginUrl: 'https://x.com/i/flow/login',
    uploadUrl: 'https://x.com/compose/post',
    titleMax: 0,
    descMax: 280,
    tagMax: 5,
    tagStyle: 'hash',
    cover: false,
    coverRatios: [],
    note: 'X（推特）：发帖框写文字（#话题）→ 附视频 → 发布。没有封面位；免费账号单条 280 字、视频 2 分 20 秒以内'
  },
  {
    id: 'kuaishou',
    name: '快手',
    loginUrl: 'https://cp.kuaishou.com/',
    uploadUrl: 'https://cp.kuaishou.com/article/publish/video',
    titleMax: 0,
    descMax: 500,
    tagMax: 4,
    tagStyle: 'hash',
    cover: true,
    coverRatios: ['3:4', '9:16'],
    note: '快手创作者服务平台：上传视频 → 作品描述（#话题）→ 封面 → 发布'
  },
  {
    id: 'wechat',
    name: '公众号',
    loginUrl: 'https://mp.weixin.qq.com/',
    uploadUrl: 'https://mp.weixin.qq.com/',
    titleMax: 64,
    descMax: 120,
    tagMax: 0,
    tagStyle: 'hash',
    cover: true,
    coverRatios: ['16:9', '4:3', '1:1'],
    note: '微信公众平台：每次都要扫码登录（会话很快失效）。自动做到「素材库上传视频 + 填标题和介绍 + 封面」，群发 / 发表这一步需要管理员微信扫码确认，留给你点'
  }
]

export function publishPlatform(id: PublishPlatformId): PublishPlatformMeta {
  return PUBLISH_PLATFORMS.find((item) => item.id === id) ?? PUBLISH_PLATFORMS[0]
}

export function isPublishPlatformId(value: unknown): value is PublishPlatformId {
  return typeof value === 'string' && PUBLISH_PLATFORMS.some((item) => item.id === value)
}

/** 一个平台这次发什么（不写就用任务的通用文案） */
export type PublishCopy = {
  title: string
  /** 正文 / 简介（不含话题） */
  description: string
  /** 话题，不带 # */
  tags: string[]
}

export type PublishTargetStatus = 'pending' | 'running' | 'done' | 'failed' | 'needsLogin' | 'needsUser' | 'canceled'

export type PublishTarget = {
  platform: PublishPlatformId
  /** 这个平台单独改过的文案（AI 按平台写的、或用户手改的）；没有就用任务的通用文案 */
  copy?: PublishCopy
  status: PublishTargetStatus
  /** 最近一次的说明（停在哪一步、为什么） */
  message?: string
  /** 失败时的截图（日志目录里） */
  screenshot?: string
  startedAt?: number
  finishedAt?: number
  /** 抖音走官方接口时：已上传的视频 / 封面 / 作品 ID（重试不重传，结果不确定时不重投） */
  remote?: DouyinRemote
  /** 「只上传不发布」的抖音任务：用户点了「发布」 */
  confirmPublish?: boolean
  /** 上次投稿结果不确定、列表里也没找到：用户点了「重新投稿」 */
  resubmit?: boolean
  /** 已交给桌面端确认发布或交给用户手动操作，不能自动重投。 */
  desktopReview?: boolean
}

export type PublishJob = {
  id: string
  createdAt: number
  /** 视频文件（绝对路径） */
  videoPath: string
  /** 按比例的封面图（绝对路径）；平台按自己的 coverRatios 挑 */
  covers: Partial<Record<PublishCoverRatio, string>>
  copy: PublishCopy
  targets: PublishTarget[]
  /** 什么时候发（毫秒时间戳）；null = 马上发 */
  scheduleAt: number | null
  /**
   * true（默认）= 填完点「发布」；false = 只上传、填好，停在发布按钮前，窗口留着给你看过再自己点
   * （第一次用某个平台建议先这样试一次）
   * 抖音走官方接口时：false = 只上传视频和封面，停在投稿前，等你点「发布」
   */
  autoSubmit: boolean
  /** 抖音（官方接口）的发布选项：可见范围、允许下载、封面帧。旧任务没有就按默认（所有人可见、允许下载） */
  douyin?: DouyinPublishOptions
  /** 加入队列时的抖音通道，切换新任务的设置不改变已排队任务。 */
  douyinMode?: DouyinPublishMode
  douyinDesktop?: DouyinDesktopOptions
}

/** 发布窗口新建 / 改任务时传的（id、createdAt、状态由主进程定） */
export type PublishJobDraft = Omit<PublishJob, 'id' | 'createdAt' | 'targets'> & {
  id?: string
  targets: Array<{ platform: PublishPlatformId; copy?: PublishCopy }>
}

export type PublishLoginState = { platform: PublishPlatformId; loggedIn: boolean | null; checkedAt?: number }

/** 用电脑上的哪个浏览器发：Microsoft Edge / Google Chrome */
export type PublishBrowserKind = 'edge' | 'chrome'

export type PublishBrowserInfo = { kind: PublishBrowserKind; name: string; installed: boolean; path?: string }

export type DouyinPublishMode = 'official' | 'desktop' | 'web'

export type DouyinDesktopOptions = {
  account: string
  collection: string
  declareAi: boolean
  /** 系列课要核对抖音给出的集数，避免跳集、重复投稿。 */
  episode?: number
}

export function desktopCourse(name: string): { title: string; episode: number } | null {
  const match = /^(?:第)?(\d{1,4})(?:课|集)?[\s：:、._-]+(.+)$/.exec(name.replace(/\.[^.]+$/, ''))
  if (!match || Number(match[1]) < 1) return null
  const episode = Number(match[1])
  return { episode, title: `第${episode}课：${match[2].trim()}` }
}

export type PublishSettings = {
  /** 默认用哪个浏览器 */
  browser: PublishBrowserKind
  /** 个别平台换一个浏览器（比如 YouTube 用 Chrome 登 Google 账号） */
  platformBrowsers: Partial<Record<PublishPlatformId, PublishBrowserKind>>
  /** 抖音发布方式（旧设置文件没有这项 = 官方接口） */
  douyinMode: DouyinPublishMode
  /** 抖音（官方接口）作品描述末尾自动加的 AI 声明；空 = 不加 */
  aiNote: string
}

export type PublishState = {
  jobs: PublishJob[]
  /** 正在跑的任务 / 平台 */
  running: { jobId: string; platform: PublishPlatformId; step: string } | null
  logins: PublishLoginState[]
  settings: PublishSettings
  /** 这台电脑上装了哪些浏览器 */
  browsers: PublishBrowserInfo[]
}

export function browserFor(settings: PublishSettings, platform: PublishPlatformId): PublishBrowserKind {
  return settings.platformBrowsers[platform] ?? settings.browser
}

/** 这个平台这次走抖音官方接口吗 */
export function usesDouyinOfficial(settings: Pick<PublishSettings, 'douyinMode'>, platform: PublishPlatformId): boolean {
  return platform === 'douyin' && settings.douyinMode === 'official'
}

/** 最近导出的视频（发布窗口「选视频」列表），带上旁边找到的同名封面 */
export type PublishVideoCandidate = {
  path: string
  name: string
  size: number
  modifiedAt: number
  covers: Partial<Record<PublishCoverRatio, string>>
}

export const PUBLISH_STATE_CHANNEL = 'autoPublish:state'

/** 封面比例 → 文件名后缀（和随视频导出的同名封面一致：视频名-4x3.png） */
export function publishCoverSuffix(ratio: PublishCoverRatio): string {
  return `-${ratio.replace(':', 'x')}`
}

/** 这个平台这次该用哪张封面：按平台的偏好顺序找任务里有的 */
export function pickPublishCover(platform: PublishPlatformMeta, covers: PublishJob['covers']): string | null {
  for (const ratio of platform.coverRatios) {
    const path = covers[ratio]
    if (path) return path
  }
  return null
}

/** 话题清洗：去 #、去空白和标点，去重，按平台上限截断 */
export function cleanTags(tags: string[], max: number): string[] {
  const out: string[] = []
  for (const raw of tags) {
    const tag = String(raw).replace(/^#+/, '').replace(/[\s#,，、。.!！?？]+/g, '').slice(0, 30)
    if (tag && !out.includes(tag)) out.push(tag)
  }
  return max > 0 ? out.slice(0, max) : []
}
