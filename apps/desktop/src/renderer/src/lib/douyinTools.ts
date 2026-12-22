/**
 * 抖音助手的 AI 工具实现（说明在 shared/douyinTools.ts）。AI 剪辑的对话（agentTools.ts 转进来）和抖音助手窗口的对话共用这一份。
 * 只用 window.desktop 和 shared 里的东西（抖音助手窗口不加载编辑器包）。
 * 真正干活的在主进程：查询、方案、确认框、队列（main/douyinAssistant）。
 */
import { DOUYIN_CLI_USAGE_URL, DOUYIN_LOGIN_NOTICE, DOUYIN_SCOPE_NOTICE, DOUYIN_VISIBILITY_LABEL, type DouyinVideoItem, type DouyinVisibility } from '../../../shared/douyinCli'
import type { DaPublishJob, DaQuery, DaQueryResult } from '../../../shared/douyinAssistant'
import { DOUYIN_TOOL_NAMES } from '../../../shared/douyinTools'

export type DouyinToolFrom = 'editor' | 'assistant'
type Raw = Record<string, unknown>
type ToolOut = { content: string }

const json = (v: unknown): ToolOut => ({ content: JSON.stringify(v) })
const fail = (message: string, extra: Raw = {}): ToolOut => json({ ok: false, message, ...extra })
const s = (v: unknown): string => (typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '')

export const isDouyinTool = (name: string): boolean => DOUYIN_TOOL_NAMES.has(name) || name === 'ask_ai_editor'

const when = (ms?: number): string => (ms ? new Date(ms).toLocaleString('zh-CN', { year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '')

function videoForModel(v: DouyinVideoItem): Raw {
  return {
    作品ID: v.id,
    标题: v.title,
    ...(v.createdAt ? { 发布时间: when(v.createdAt) } : {}),
    ...(v.author ? { 作者: v.author } : {}),
    ...(v.likes !== undefined ? { 点赞: v.likes } : {}),
    ...(v.comments !== undefined ? { 评论: v.comments } : {}),
    ...(v.shares !== undefined ? { 分享: v.shares } : {}),
    ...(v.collects !== undefined ? { 收藏: v.collects } : {}),
    ...(v.plays !== undefined ? { 播放: v.plays } : {}),
    ...(v.text ? { 文稿: v.text.slice(0, 3000) } : {}),
    ...(v.url ? { 链接: v.url } : {})
  }
}

function queryFail(r: DaQueryResult): ToolOut {
  return fail(r.message, { ...(r.needsLogin ? { 要登录: true, 怎么办: '调 douyin_login 让用户扫码' } : {}), ...(r.logId ? { LogID: r.logId } : {}) })
}

function visibilityOf(v: unknown): DouyinVisibility | undefined {
  if (v === 'self' || v === 1) return 1
  if (v === 'friends' || v === 2) return 2
  if (v === 'public' || v === 0) return 0
  return undefined
}

/** 「2026-12-05 20:30」→ 毫秒（本地时区）；不对返回 null */
export function parseLocalTime(text: string): number | null {
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})[ T](\d{1,2}):(\d{2})$/.exec(text.trim())
  if (!m) return null
  const t = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5])).getTime()
  return Number.isFinite(t) ? t : null
}

const STATUS: Record<DaPublishJob['status'], string> = {
  pending: '排队中',
  running: '正在发',
  uploaded: '已上传，等用户点「发布」',
  done: '投稿已提交',
  failed: '失败',
  needsLogin: '要登录',
  needsUser: '等用户处理（结果不确定或错过定时）',
  canceled: '已取消'
}

function jobForModel(job: DaPublishJob): Raw {
  return {
    任务ID: job.id,
    文件: job.videoPath.split(/[\\/]/).pop(),
    状态: STATUS[job.status],
    ...(job.message ? { 说明: job.message } : {}),
    ...(job.scheduleAt ? { 定时: when(job.scheduleAt) } : {}),
    可见范围: DOUYIN_VISIBILITY_LABEL[job.options.visibility],
    ...(job.remote?.itemId ? { 作品ID: job.remote.itemId } : {}),
    ...(job.remote?.verified ? { 已在作品列表里: true } : {})
  }
}

async function login(args: Raw, from: DouyinToolFrom): Promise<ToolOut> {
  if (from === 'editor') {
    const r = await window.desktop.douyinAssistantShowLogin()
    return json({ ok: r.ok, message: r.ok ? '已在抖音助手窗口打开扫码登录：告诉用户到那个窗口里用抖音「扫一扫」扫码，扫好后再接着做' : r.message })
  }
  let state = await window.desktop.douyinCliState()
  if (!state.install.installed) {
    const inst = await window.desktop.douyinCliInstall()
    if (!inst.ok) return fail(`装抖音官方组件失败：${inst.message}`)
    state = await window.desktop.douyinCliState()
  }
  const step = args.check === true ? await window.desktop.douyinCliLoginComplete() : await window.desktop.douyinCliLoginBegin(args.force === true)
  if (step.status === 'success') {
    const account = await window.desktop.douyinCliRefresh()
    return json({ ok: true, 状态: '已登录', 账号: account.nickname ?? '（没取到昵称）' })
  }
  if (step.status === 'pending') {
    return json({
      ok: true,
      状态: '等用户扫码',
      qrPath: step.qrPath ?? '',
      ...(step.verificationUrl ? { verificationUrl: step.verificationUrl } : {}),
      ...(step.expiresAt ? { 二维码到期: step.expiresAt } : {}),
      提示语: DOUYIN_LOGIN_NOTICE,
      使用说明: DOUYIN_CLI_USAGE_URL,
      权限说明: DOUYIN_SCOPE_NOTICE,
      怎么办: step.qrPath
        ? '界面已经把二维码显示在这条工具结果下面了：在回复里原样说一遍提示语（含《CLI 使用说明》链接），请用户扫码后回复「已确认」，再调 douyin_login({check:true}) 核对。不要说已经登录'
        : '二维码图片没出来：把 verificationUrl 给用户（说明二维码没能显示），或者让用户到「账号」页重试'
    })
  }
  return fail(step.message)
}

async function status(): Promise<ToolOut> {
  const [cli, da] = await Promise.all([window.desktop.douyinCliState(), window.desktop.douyinAssistantState()])
  return json({
    ok: true,
    官方组件: cli.install.installed ? `已装${cli.install.version ? ` ${cli.install.version}` : ''}${cli.install.updateAvailable ? `（有新版 ${cli.install.latest}）` : ''}` : '没装（douyin_login 会先装）',
    登录: cli.account.loggedIn === true ? `已登录${cli.account.nickname ? `「${cli.account.nickname}」` : ''}` : `没登录${cli.account.reason ? `（${cli.account.reason}）` : ''}`,
    ...(cli.account.missingScopes?.length ? { 缺的权限: cli.account.missingScopes } : {}),
    最近的发布任务: da.jobs.slice(0, 5).map(jobForModel),
    ...(da.batches[0]
      ? {
        最近一份评论清单: {
          状态: da.batches[0].status === 'sending' ? '正在发' : da.batches[0].status === 'done' ? '发完了' : `停了（${da.batches[0].stopped ?? ''}）`,
          已发: da.batches[0].results.filter((r) => r.status === 'sent').length,
          共: da.batches[0].items.length
        }
      }
      : {}),
    ...(da.cliBusy ? { 官方组件正在: `${da.cliBusy.label}${da.cliBusy.waiting ? `（后面还排着 ${da.cliBusy.waiting} 条）` : ''}` } : {})
  })
}

async function query(q: DaQuery): Promise<DaQueryResult> {
  return window.desktop.douyinAssistantQuery(q)
}

async function publish(args: Raw, from: DouyinToolFrom): Promise<ToolOut> {
  if (args.step === 'confirm') {
    const planId = s(args.planId)
    if (!planId) return fail('confirm 要给 plan 返回的 planId')
    const r = await window.desktop.douyinAssistantConfirmPublish(planId)
    if (!r.ok) return fail(r.message, r.denied ? { 用户拒绝: true, 怎么办: '问用户哪里要改，改好后重新 plan' } : {})
    return json({ ok: true, message: r.message, 任务: jobForModel(r.job), 怎么办: '用 douyin_publish_status 看进度；只说「投稿已提交」，核对到了才说已发布' })
  }
  const videoPath = s(args.videoPath)
  if (!videoPath) return fail('要给 videoPath（视频文件完整路径）。AI 剪辑里先 export_video 导出，用它返回的文件路径')
  let scheduleAt: number | null = null
  if (s(args.scheduleAt)) {
    scheduleAt = parseLocalTime(s(args.scheduleAt))
    if (!scheduleAt) return fail('scheduleAt 要写成「YYYY-MM-DD HH:mm」（本地时间）')
    if (scheduleAt < Date.now() + 60_000) return fail('定时的时间要晚于现在')
  }
  const visibility = visibilityOf(args.visibility)
  const r = await window.desktop.douyinAssistantPlanPublish({
    videoPath,
    cover: s(args.coverPath) || null,
    title: s(args.title),
    description: s(args.description),
    tags: Array.isArray(args.tags) ? args.tags.map((t) => s(t)).filter(Boolean) : [],
    ...(visibility !== undefined ? { visibility } : {}),
    ...(typeof args.allowDownload === 'boolean' ? { allowDownload: args.allowDownload } : {}),
    ...(typeof args.coverSec === 'number' ? { coverSec: args.coverSec } : {}),
    scheduleAt,
    uploadOnly: args.uploadOnly === true,
    source: from === 'editor' ? 'editorChat' : 'assistantChat'
  })
  if (!r.ok) return fail(r.message, r.needsLogin ? { 要登录: true, 怎么办: '调 douyin_login 让用户扫码' } : {})
  const p = r.plan
  const d = p.draft
  return json({
    ok: true,
    planId: p.id,
    方案: {
      文件: `${p.videoName}（${(p.sizeBytes / 1048576).toFixed(1)} MB${p.durationSec ? `，${Math.round(p.durationSec)} 秒` : ''}）`,
      发到: p.account,
      作品描述: p.text,
      可见范围: DOUYIN_VISIBILITY_LABEL[d.visibility ?? 0],
      允许下载: d.allowDownload !== false,
      封面: d.cover ? d.cover.split(/[\\/]/).pop() : d.coverSec !== null && d.coverSec !== undefined ? `第 ${d.coverSec} 秒` : '平台默认',
      时间: d.scheduleAt ? `定时 ${when(d.scheduleAt)}` : '马上',
      ...(d.uploadOnly ? { 只上传: '传完停住，等用户点「发布」' } : {}),
      ...(p.notes.length ? { 提醒: p.notes } : {}),
      ...(p.duplicates.length ? { 重复: p.duplicates } : {})
    },
    怎么办: '把方案（尤其是作品描述全文）原样给用户看，问「确认按这个方案发吗？」。用户同意后 douyin_publish({step:"confirm", planId})，会弹确认框。要改就改了重新 plan'
  })
}

async function publishStatus(args: Raw): Promise<ToolOut> {
  const da = await window.desktop.douyinAssistantState()
  const id = s(args.jobId)
  const list = id ? da.jobs.filter((j) => j.id === id) : da.jobs.slice(0, 5)
  if (id && !list.length) return fail('没有这个任务')
  return json({ ok: true, 任务: list.map(jobForModel), ...(da.running ? { 正在: da.running.step } : {}) })
}

async function replyComments(args: Raw): Promise<ToolOut> {
  if (args.step === 'confirm') {
    const planId = s(args.planId)
    if (!planId) return fail('confirm 要给 plan 返回的 planId')
    const r = await window.desktop.douyinAssistantConfirmComments(planId)
    if (!r.ok) return fail(r.message, r.denied ? { 用户拒绝: true } : {})
    const done = (await window.desktop.douyinAssistantWaitBatch(r.batch.id)) ?? r.batch
    const label: Record<string, string> = { sent: '已提交', failed: '失败', unknown: '结果不确定', skipped: '没发', pending: '没发', sending: '结果不确定' }
    return json({
      ok: true,
      结果: done.items.map((item, i) => ({ 回复: item.target ?? item.commentId ?? item.videoId, 内容: item.text, 状态: label[done.results[i]?.status ?? 'pending'], ...(done.results[i]?.message ? { 说明: done.results[i].message } : {}) })),
      ...(done.stopped ? { 停下的原因: done.stopped } : {}),
      怎么办: '如实告诉用户每条的结果；「结果不确定」的让用户去抖音里看，不要自己重发；提交成功不等于已经公开可见'
    })
  }
  const items = Array.isArray(args.items) ? args.items : []
  const r = await window.desktop.douyinAssistantPlanComments(items)
  if (!r.ok) return fail(r.message, { 要改: r.problems })
  return json({
    ok: true,
    planId: r.plan.id,
    清单: r.plan.items.map((item, i) => `${i + 1}. ${item.target ? `${item.target} → ` : ''}${item.text}`),
    发送方式: `确认后一条一条发，每条间隔约 ${r.plan.intervalSec} 秒；出错就停`,
    怎么办: '把清单原样给用户看，问「确认发这些吗？」。用户同意后 douyin_reply_comments({step:"confirm", planId})，会弹确认框'
  })
}

/** 分派：不是抖音工具返回 null */
export async function runDouyinTool(name: string, args: Raw, from: DouyinToolFrom): Promise<ToolOut | null> {
  if (!isDouyinTool(name)) return null
  try {
    switch (name) {
      case 'douyin_status':
        return await status()
      case 'douyin_login':
        return await login(args, from)
      case 'douyin_my_videos': {
        const r = await query({ kind: 'myVideos', count: Number(args.count) || 20, ...(Number(args.before) > 0 ? { maxTime: Number(args.before) } : {}) })
        if (!r.ok) return queryFail(r)
        return json({ ok: true, message: r.message, 作品: (r.videos ?? []).map(videoForModel), ...(r.page?.cursor && r.page.hasMore !== false ? { nextBefore: Number(r.page.cursor) } : {}) })
      }
      case 'douyin_video': {
        const videoId = s(args.videoId)
        const detail = await query({ kind: 'videoDetail', videoId })
        if (!detail.ok) return queryFail(detail)
        const text = args.text === false ? null : await query({ kind: 'videoText', videoId })
        return json({
          ok: true,
          作品: (detail.videos ?? []).map(videoForModel)[0] ?? { 作品ID: videoId, 说明: detail.message },
          ...(text ? { 文稿: text.ok ? text.text || '（这条没有可用的文稿）' : `读不到：${text.message}` } : {})
        })
      }
      case 'douyin_comments': {
        const videoId = s(args.videoId)
        const commentId = s(args.commentId)
        const base = { videoId, ...(Number(args.pageSize) > 0 ? { pageSize: Number(args.pageSize) } : {}), ...(s(args.pageToken) ? { pageToken: s(args.pageToken) } : {}) }
        const r = await query(commentId ? { kind: 'replies', commentId, ...base } : { kind: 'comments', ...base })
        if (!r.ok) return queryFail(r)
        return json({
          ok: true,
          message: r.message,
          [commentId ? '回复' : '评论']: (r.comments ?? []).map((c) => ({ 评论ID: c.id, 内容: c.text, ...(c.user ? { 昵称: c.user } : {}), ...(c.likes !== undefined ? { 点赞: c.likes } : {}), ...(c.replies ? { 回复数: c.replies } : {}), ...(c.createdAt ? { 时间: when(c.createdAt) } : {}) })),
          ...(r.page?.cursor && r.page.hasMore ? { nextPageToken: r.page.cursor } : {})
        })
      }
      case 'douyin_search': {
        const type = args.type === 'all' || args.type === 'image-text' || args.type === 'users' ? args.type : 'video'
        const sort = args.sort === 'likes' ? 1 : args.sort === 'newest' ? 2 : 0
        const r = await query({
          kind: 'search',
          type,
          keyword: s(args.keyword),
          count: Number(args.count) || 10,
          sortType: sort,
          ...([1, 7, 180].includes(Number(args.publishTime)) ? { publishTime: Number(args.publishTime) as 1 | 7 | 180 } : {}),
          ...(['0', '1~5', '5~10000'].includes(s(args.duration)) ? { duration: s(args.duration) as '0' | '1~5' | '5~10000' } : {}),
          ...(s(args.cursor) ? { cursor: s(args.cursor) } : {}),
          ...(s(args.searchId) ? { searchId: s(args.searchId) } : {})
        })
        if (!r.ok) return queryFail(r)
        return json({
          ok: true,
          message: r.message,
          ...(r.users ? { 用户: r.users.map((u) => ({ 昵称: u.name, ...(u.followers !== undefined ? { 粉丝: u.followers } : {}), ...(u.signature ? { 简介: u.signature } : {}) })) } : { 作品: (r.videos ?? []).map(videoForModel) }),
          ...(r.page?.hasMore ? { nextCursor: r.page.cursor ?? '', searchId: r.page.searchId ?? '' } : {})
        })
      }
      case 'douyin_publish':
        return await publish(args, from)
      case 'douyin_publish_status':
        return await publishStatus(args)
      case 'douyin_reply_comments':
        return await replyComments(args)
      case 'ask_douyin_assistant': {
        if (from !== 'editor') return fail('抖音助手不能转交给自己')
        const task = s(args.task)
        if (!task) return fail('要写清楚交给抖音助手做什么')
        const r = await window.desktop.douyinAssistantAskAssistant(task)
        return json({ ok: r.ok, 抖音助手的回复: r.content })
      }
      case 'ask_ai_editor': {
        if (from !== 'assistant') return fail('AI 剪辑不能转交给自己')
        const task = s(args.task)
        if (!task) return fail('要写清楚交给 AI 剪辑做什么')
        const r = await window.desktop.douyinAssistantAskEditor(task)
        return json({ ok: r.ok, AI剪辑的回复: r.content })
      }
    }
  } catch (error) {
    return fail(`${name} 出错：${error instanceof Error ? error.message : String(error)}`)
  }
  return null
}
