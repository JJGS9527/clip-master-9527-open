/**
 * 评论回复清单（不依赖 electron）：AI 起草、用户把整份清单确认一次，然后按下面的规矩一条条发。
 *
 * 官方《使用说明》禁止「批量营销与骚扰、刷量刷评」，官方 Skill 要求每条都核对真实的作品 ID / 评论 ID、
 * 结果不确定不自动重发。官方没给具体频率，下面的数是本软件定的保守值（设置里能改，有下限）：
 * - 一次只发一条，发完一条再发下一条，每条之间默认等 15 秒，再加 0–5 秒随机；
 * - 一份清单最多 20 条；
 * - 同一句话不能回给多条评论（去掉空白和标点后比较），必须改写；
 * - 遇到任何错误、限频、结果不确定：整份清单停下，不自动重发，没发的留着给用户看。
 */
import { DOUYIN_LOGIN_CODES, DOUYIN_UNKNOWN_CODES, type CommentDraft, type CommentItemResult, type CommentItemStatus } from '../../../shared/douyinCli'
import type { CliRunner } from './runner'

export const COMMENT_BATCH_MAX = 20
export const COMMENT_INTERVAL_MIN_SEC = 10
export const COMMENT_INTERVAL_DEFAULT_SEC = 15
export const COMMENT_JITTER_SEC = 5
/** 一条评论最多多少字（抖音 App 里评论框的上限；接口没写，按 App 的来） */
export const COMMENT_TEXT_MAX = 100

export type { CommentDraft, CommentItemResult, CommentItemStatus }

const isId = (s: string | undefined): boolean => typeof s === 'string' && /^\d{1,30}$/.test(s)
const norm = (s: string): string => s.replace(/[\s\p{P}\p{S}]+/gu, '').toLowerCase()

/** 发之前查一遍清单：返回要改的地方（空 = 可以发） */
export function validateCommentBatch(items: readonly CommentDraft[], max = COMMENT_BATCH_MAX): string[] {
  const problems: string[] = []
  if (!items.length) problems.push('清单是空的')
  if (items.length > max) problems.push(`一份清单最多 ${max} 条（这份 ${items.length} 条）：分成几份，隔一段时间再发`)
  const seen = new Map<string, number>()
  items.forEach((item, i) => {
    const n = i + 1
    if (!isId(item.videoId)) problems.push(`第 ${n} 条：作品 ID 不对（要用查出来的真实作品 ID）`)
    if (item.commentId !== undefined && item.commentId !== '' && !isId(item.commentId)) problems.push(`第 ${n} 条：评论 ID 不对（要用查出来的真实评论 ID）`)
    if (item.replyToReplyId && !isId(item.replyToReplyId)) problems.push(`第 ${n} 条：被回复的回复 ID 不对`)
    if (item.replyToReplyId && !item.commentId) problems.push(`第 ${n} 条：回复一条回复时还要给它所在的一级评论 ID`)
    const text = item.text.trim()
    if (!text) problems.push(`第 ${n} 条：内容是空的`)
    if ([...text].length > COMMENT_TEXT_MAX) problems.push(`第 ${n} 条：超过 ${COMMENT_TEXT_MAX} 字`)
    const key = norm(text)
    if (key) {
      const first = seen.get(key)
      if (first !== undefined) problems.push(`第 ${n} 条和第 ${first} 条是同一句话：同一句话不能回给多条评论，改写一下`)
      else seen.set(key, n)
    }
  })
  // 同一条评论回两次
  const targets = new Map<string, number>()
  items.forEach((item, i) => {
    const key = `${item.videoId}:${item.replyToReplyId || item.commentId || ''}`
    if (!item.commentId && !item.replyToReplyId) return
    const first = targets.get(key)
    if (first !== undefined) problems.push(`第 ${i + 1} 条和第 ${first} 条回的是同一条评论`)
    else targets.set(key, i + 1)
  })
  return problems
}

/** 一条要发的评论 → CLI 参数（楼中楼要带 19 位整数 ID，只能拼 JSON 原文） */
export function commentArgs(item: CommentDraft): { args: string[]; dataText?: string } {
  const text = item.text.trim()
  // 下面要把 ID 原样拼进 JSON：不是纯数字的一律拒绝（防止拼出别的字段）
  if (!isId(item.videoId) || (item.commentId && !isId(item.commentId)) || (item.replyToReplyId && !isId(item.replyToReplyId))) throw new Error('作品 / 评论 ID 不是纯数字')
  if (item.replyToReplyId && item.commentId) {
    return {
      args: ['comment', 'reply', '--yes'],
      dataText: `{"ItemId":${item.videoId},"ReplyId":${item.commentId},"ReplyToReplyId":${item.replyToReplyId},"Text":${JSON.stringify(text)}}`
    }
  }
  if (item.commentId) return { args: ['comment', 'reply', '--video-id', item.videoId, '--comment-id', item.commentId, '--text', text, '--yes'] }
  return { args: ['comment', 'create', '--video-id', item.videoId, '--text', text, '--yes'] }
}

export type CommentBatchOptions = {
  intervalSec: number
  jitterSec?: number
  signal?: AbortSignal
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>
  random?: () => number
  onProgress: (index: number, result: CommentItemResult) => void
}

function defaultSleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal?.aborted) return resolve()
    const timer = setTimeout(resolve, ms)
    signal?.addEventListener(
      'abort',
      () => {
        clearTimeout(timer)
        resolve()
      },
      { once: true }
    )
  })
}

/** 按规矩逐条发。返回每条的结果；停下时后面的标「skipped」 */
export async function sendCommentBatch(cli: CliRunner, items: readonly CommentDraft[], options: CommentBatchOptions): Promise<{ results: CommentItemResult[]; stopped?: string }> {
  const sleep = options.sleep ?? defaultSleep
  const random = options.random ?? Math.random
  const interval = Math.max(COMMENT_INTERVAL_MIN_SEC, options.intervalSec) * 1000
  const jitter = Math.max(0, options.jitterSec ?? COMMENT_JITTER_SEC) * 1000
  const results: CommentItemResult[] = items.map(() => ({ status: 'pending' }))
  let stopped: string | undefined
  const skipRest = (from: number, why: string): void => {
    for (let j = from; j < items.length; j += 1) {
      results[j] = { status: 'skipped', message: why }
      options.onProgress(j, results[j])
    }
  }
  for (let i = 0; i < items.length; i += 1) {
    if (options.signal?.aborted) {
      stopped = '用户停止了'
      skipRest(i, '没发（停止了）')
      break
    }
    if (i > 0) {
      await sleep(interval + Math.round(random() * jitter), options.signal)
      if (options.signal?.aborted) {
        stopped = '用户停止了'
        skipRest(i, '没发（停止了）')
        break
      }
    }
    results[i] = { status: 'sending' }
    options.onProgress(i, results[i])
    let built: ReturnType<typeof commentArgs>
    try {
      built = commentArgs(items[i])
    } catch (error) {
      results[i] = { status: 'failed', message: error instanceof Error ? error.message : String(error) }
      options.onProgress(i, results[i])
      stopped = '清单里有不对的 ID'
      skipRest(i + 1, `没发（${stopped}）`)
      break
    }
    const { args, dataText } = built
    const r = await cli.run(args, { timeoutMs: 60_000, label: `发评论 ${i + 1}/${items.length}`, ...(dataText ? { dataText } : {}), ...(options.signal ? { signal: options.signal } : {}) })
    if (r.ok) {
      results[i] = { status: 'sent', at: Date.now(), ...(r.logId ? { logId: r.logId } : {}) }
      options.onProgress(i, results[i])
      continue
    }
    const code = r.error.code
    const unknown = DOUYIN_UNKNOWN_CODES.has(code)
    const login = DOUYIN_LOGIN_CODES.has(code)
    results[i] = {
      status: unknown ? 'unknown' : code === 'KB_CANCELED' ? 'skipped' : 'failed',
      message: login ? '登录过期了或权限不够：重新扫码后再发剩下的' : unknown ? `结果不确定（${r.error.message}）：先到抖音里看这条有没有发出去，不会自动重发` : r.error.message,
      ...(r.logId ? { logId: r.logId } : {})
    }
    options.onProgress(i, results[i])
    stopped = login ? '登录过期' : unknown ? '有一条结果不确定' : code === 'KB_CANCELED' ? '用户停止了' : '有一条没发成功（可能被限频）'
    skipRest(i + 1, `没发（${stopped}，整份清单停下了）`)
    break
  }
  return { results, ...(stopped ? { stopped } : {}) }
}
