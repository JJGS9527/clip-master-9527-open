/**
 * 抖音助手的评论回复清单：出方案（查清单、核对 ID 都是查出来过的）→ 主进程弹确认框列出整份清单 → 用户确认一次 → 逐条间隔发送。
 * 发送的规矩（一条一条发、间隔、上限、同一句话不重复、出错整份停）见 main/douyinCli/core/comments.ts。
 * 同一时间只发一份清单。
 */
import { BrowserWindow, dialog } from 'electron'
import { randomUUID } from 'node:crypto'
import type { CommentDraft } from '../../shared/douyinCli'
import type { DaCommentBatch, DaCommentPlan, DaJobSource } from '../../shared/douyinAssistant'
import { COMMENT_BATCH_MAX, COMMENT_JITTER_SEC, sendCommentBatch, validateCommentBatch } from '../douyinCli/core/comments'
import { currentAccount, douyinCli, installInfo, markLoggedOut, refreshAccount } from '../douyinCli/service'
import { mainLog } from '../fileLog'
import { scriptedConfirmAnswer } from '../scriptedConfirm'
import { seenComment, seenVideo } from './query'
import { daSettings, findBatch, putBatch } from './store'

const plans = new Map<string, DaCommentPlan>()
let sending: { batchId: string; controller: AbortController } | null = null
const waiters = new Map<string, Array<(b: DaCommentBatch) => void>>()

const cleanItem = (raw: unknown): CommentDraft | null => {
  if (!raw || typeof raw !== 'object') return null
  const o = raw as Record<string, unknown>
  const s = (v: unknown): string => (typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '')
  const item: CommentDraft = { videoId: s(o.videoId), text: s(o.text).slice(0, 500) }
  if (s(o.commentId)) item.commentId = s(o.commentId)
  if (s(o.replyToReplyId)) item.replyToReplyId = s(o.replyToReplyId)
  if (s(o.target)) item.target = s(o.target).slice(0, 120)
  return item
}

export function planComments(rawItems: unknown, source: DaJobSource): { ok: true; plan: DaCommentPlan } | { ok: false; message: string; problems: string[] } {
  const items = (Array.isArray(rawItems) ? rawItems : []).map(cleanItem).filter((x): x is CommentDraft => Boolean(x))
  const problems = validateCommentBatch(items, COMMENT_BATCH_MAX)
  // ID 必须是这次运行里查出来过的（不按昵称、文案猜）
  items.forEach((item, i) => {
    const n = i + 1
    if (/^\d+$/.test(item.videoId) && !seenVideo(item.videoId)) problems.push(`第 ${n} 条：作品 ${item.videoId} 没在查询结果里出现过，先查一下这条作品（作品列表 / 详情 / 搜索）`)
    if (item.commentId && seenComment(item.videoId, item.commentId) === null) problems.push(`第 ${n} 条：评论 ${item.commentId} 没在这条作品的评论里查到过，先查评论`)
    if (item.replyToReplyId) {
      const parent = seenComment(item.videoId, item.replyToReplyId)
      if (parent === null) problems.push(`第 ${n} 条：回复 ${item.replyToReplyId} 没查到过，先查这条评论的回复`)
      else if (parent && parent !== item.commentId) problems.push(`第 ${n} 条：回复 ${item.replyToReplyId} 属于一级评论 ${parent}，commentId 要填它`)
    }
  })
  if (problems.length) return { ok: false, message: `清单要先改：${problems.length} 处`, problems }
  const plan: DaCommentPlan = { id: randomUUID(), createdAt: Date.now(), items, problems: [], intervalSec: daSettings().commentIntervalSec, source }
  plans.set(plan.id, plan)
  return { ok: true, plan }
}

function line(item: CommentDraft, i: number): string {
  const where = item.replyToReplyId ? `回复楼中楼 ${item.replyToReplyId}` : item.commentId ? `回复评论 ${item.commentId}` : `在作品 ${item.videoId} 下发评论`
  return `${i + 1}. ${item.target ? `${item.target} → ` : `${where}：`}${item.text}`
}

function finish(batch: DaCommentBatch): void {
  const list = waiters.get(batch.id) ?? []
  waiters.delete(batch.id)
  for (const fn of list) fn(batch)
}

export async function confirmComments(planId: unknown, win: BrowserWindow | null): Promise<{ ok: true; batch: DaCommentBatch; message: string } | { ok: false; message: string; denied?: boolean }> {
  const plan = typeof planId === 'string' ? plans.get(planId) : undefined
  if (!plan) return { ok: false, message: '清单过期了或者不存在：重新出一次' }
  if (sending) return { ok: false, message: '上一份清单还在发：等它发完（或者先停掉）再发新的' }
  if (!installInfo().installed) return { ok: false, message: '还没装抖音官方组件：到抖音助手的「账号」页安装并扫码' }
  // 刚启动时登录状态可能还没读过：读一次再判断
  if (currentAccount().loggedIn !== true) await refreshAccount(true)
  if (currentAccount().loggedIn !== true) return { ok: false, message: '抖音还没登录：到抖音助手的「账号」页扫码' }
  const minutes = Math.ceil(((plan.items.length - 1) * (plan.intervalSec + COMMENT_JITTER_SEC / 2)) / 60)
  const message = `确认把这 ${plan.items.length} 条发到抖音？`
  const detail = [
    `账号：${currentAccount().nickname ? `「${currentAccount().nickname}」` : '当前登录的抖音号'}`,
    `一条一条发，每条间隔约 ${plan.intervalSec}–${plan.intervalSec + COMMENT_JITTER_SEC} 秒${plan.items.length > 1 ? `，全部发完约 ${Math.max(1, minutes)} 分钟` : ''}；任何一条出错或结果不确定，后面的就不发了。`,
    '',
    ...plan.items.map(line)
  ].join('\n')
  const scripted = scriptedConfirmAnswer(message)
  const options: Electron.MessageBoxOptions = { type: 'question', title: '抖音助手 · 确认发评论', message, detail, buttons: ['确认发送', '取消'], defaultId: 1, cancelId: 1, noLink: true }
  const choice = scripted ?? (win ? await dialog.showMessageBox(win, options) : await dialog.showMessageBox(options)).response
  if (choice !== 0) return { ok: false, denied: true, message: '用户没有确认，没发' }
  plans.delete(plan.id)
  const batch: DaCommentBatch = {
    id: randomUUID(),
    createdAt: Date.now(),
    items: plan.items,
    results: plan.items.map(() => ({ status: 'pending' })),
    status: 'sending',
    intervalSec: plan.intervalSec,
    source: plan.source
  }
  putBatch(batch)
  const controller = new AbortController()
  sending = { batchId: batch.id, controller }
  mainLog('douyinAssistant', 'info', '用户确认了评论清单，开始逐条发', { batch: batch.id, 条数: batch.items.length, 间隔秒: batch.intervalSec, 来源: batch.source })
  void sendCommentBatch(douyinCli(), batch.items, {
    intervalSec: batch.intervalSec,
    jitterSec: COMMENT_JITTER_SEC,
    signal: controller.signal,
    onProgress: (i, result) => {
      batch.results[i] = result
      putBatch(batch)
    }
  })
    .then((out) => {
      batch.results = out.results
      batch.status = out.stopped ? 'stopped' : 'done'
      if (out.stopped) batch.stopped = out.stopped
      if (out.results.some((r) => r.message?.startsWith('登录过期'))) markLoggedOut('登录过期了或权限不够')
      mainLog('douyinAssistant', 'info', '评论清单发完', { batch: batch.id, 已发: out.results.filter((r) => r.status === 'sent').length, 停下: out.stopped })
    })
    .catch((error: unknown) => {
      batch.status = 'stopped'
      batch.stopped = error instanceof Error ? error.message : String(error)
    })
    .finally(() => {
      putBatch(batch)
      sending = null
      finish(batch)
    })
  return { ok: true, batch, message: `开始发：${batch.items.length} 条，一条一条来` }
}

/** 等一份清单发完（对话里的工具用：发完再回话） */
export function waitBatch(batchId: unknown): Promise<DaCommentBatch | null> {
  const batch = typeof batchId === 'string' ? findBatch(batchId) : undefined
  if (!batch) return Promise.resolve(null)
  if (batch.status !== 'sending') return Promise.resolve(batch)
  return new Promise((resolve) => {
    const list = waiters.get(batch.id) ?? []
    list.push(resolve)
    waiters.set(batch.id, list)
  })
}

export function stopBatch(batchId?: unknown): boolean {
  if (!sending || (typeof batchId === 'string' && batchId && sending.batchId !== batchId)) return false
  sending.controller.abort()
  return true
}
