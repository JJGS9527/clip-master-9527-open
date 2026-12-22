/**
 * 用官方接口发一条抖音视频（不依赖 electron）。「自动发布」的抖音（官方接口）和「抖音助手」的发布都走这里。
 *
 * 1. 上传视频：video upload → 加密的 video_id（不是作品 ID），**马上存进任务**：重试、改文案都不用再传一遍；
 * 2. 封面：有封面图就 video upload-image → image_id；失败只记提醒，改用 cover_tsp（第几秒当封面）；
 * 3. 「只上传不发布」的任务到这里停下，等用户点「发布」；
 * 4. 投稿：video publish --data @文件 --yes。发出前先把 submittedAt 存进任务：万一中途断电 / 超时，下次知道「可能已经发了」；
 * 5. 核对：video list 找刚发的这条。
 *
 * 官方规矩：结果不确定（超时、WRITE_OUTCOME_UNKNOWN）**不自动重发**，先核对；只有用户点了「重新投稿」才再投一次。
 */
import { DOUYIN_LOGIN_CODES, DOUYIN_UNKNOWN_CODES, douyinVideoUrl, type DouyinCliResult, type DouyinRemote, type DouyinVisibility } from '../../../shared/douyinCli'
import { deepString, idOf, deepPick, videoItemsOf } from './extract'
import type { CliRunner } from './runner'

export type { DouyinRemote }

export type DouyinPublishInput = {
  video: string
  cover: string | null
  /** 没有封面图时用第几秒当封面（null = 平台默认） */
  coverSec: number | null
  text: string
  visibility: DouyinVisibility
  allowDownload: boolean
  /** true = 只上传视频和封面，停在投稿前 */
  stopBeforePublish: boolean
  /** 用户点了「重新投稿」：上次结果不确定、列表里也没找到时，允许再投一次 */
  allowResubmit: boolean
  signal?: AbortSignal
}

export type DouyinPublishHooks = {
  step: (label: string) => void
  /** 远端状态变了：调用方立刻存盘 */
  saveRemote: (remote: DouyinRemote) => void
  /** 写操作之间的等待（测试时可以换成不等） */
  sleep?: (ms: number) => Promise<void>
}

export type DouyinPublishOutcome = {
  kind: 'published' | 'uploaded'
  message: string
  notes: string[]
  remote: DouyinRemote
  itemId?: string
  url?: string
}

export type DouyinFlowKind = 'needsLogin' | 'unknown' | 'failed' | 'canceled'

export class DouyinFlowError extends Error {
  readonly kind: DouyinFlowKind
  readonly logId?: string
  readonly code?: string
  constructor(kind: DouyinFlowKind, message: string, extra: { logId?: string; code?: string } = {}) {
    super(message)
    this.name = 'DouyinFlowError'
    this.kind = kind
    if (extra.logId) this.logId = extra.logId
    if (extra.code) this.code = extra.code
  }
}

const UPLOAD_TIMEOUT = 40 * 60_000
const COVER_TIMEOUT = 5 * 60_000
const PUBLISH_TIMEOUT = 3 * 60_000

/** 一次失败的结果 → 该怎么停 */
export function flowErrorOf(r: Extract<DouyinCliResult, { ok: false }>, what: string, wrote: boolean): DouyinFlowError {
  const { code, message } = r.error
  const tail = r.logId ? `（LogID ${r.logId}）` : ''
  const extra = { ...(r.logId ? { logId: r.logId } : {}), code }
  if (DOUYIN_LOGIN_CODES.has(code)) return new DouyinFlowError('needsLogin', `抖音登录过期了或权限不够（${what}没做）：重新扫码登录后再试`, extra)
  if (code === 'KB_CANCELED') return new DouyinFlowError('canceled', `已取消（${what}没做）`, extra)
  if (wrote && DOUYIN_UNKNOWN_CODES.has(code)) {
    return new DouyinFlowError('unknown', `${what}的结果不确定：${message}${tail}。不会自动重做，先到抖音作品列表里核对`, extra)
  }
  if (code === 'AUTH_REFRESH_FAILED') return new DouyinFlowError('failed', `登录续期没成功（${what}没做，请求没发出）：${message}。稍后再试`, extra)
  return new DouyinFlowError('failed', `${what}失败：${message}${tail}`, extra)
}

/** 作品描述的前 20 个字（核对列表时比对用：平台可能把换行、话题改写，只比开头） */
const head = (text: string): string => text.replace(/\s+/g, '').slice(0, 20)

/** 在自己的作品列表里找刚发的那条：有作品 ID 按 ID，没有就按描述开头 + 发布时间 */
export async function findPublished(cli: CliRunner, text: string, itemId: string | undefined, since: number, signal?: AbortSignal): Promise<{ found: boolean; itemId?: string; checked: boolean }> {
  const r = await cli.run(['video', 'list', '--count', '10'], { timeoutMs: 60_000, ...(signal ? { signal } : {}), label: '核对作品列表' })
  if (!r.ok) return { found: false, checked: false }
  const items = videoItemsOf(r.data)
  if (itemId) {
    const hit = items.find((item) => item.id === itemId)
    return { found: Boolean(hit), ...(hit ? { itemId: hit.id } : {}), checked: true }
  }
  const want = head(text)
  const hit = items.find((item) => want && head(item.title) === want && (!item.createdAt || item.createdAt >= since - 10 * 60_000))
  return { found: Boolean(hit), ...(hit ? { itemId: hit.id } : {}), checked: true }
}

export async function publishToDouyin(cli: CliRunner, input: DouyinPublishInput, remoteIn: DouyinRemote, hooks: DouyinPublishHooks): Promise<DouyinPublishOutcome> {
  const remote: DouyinRemote = { ...remoteIn }
  const notes: string[] = []
  const signal = input.signal
  const save = (): void => hooks.saveRemote({ ...remote })
  const opts = (timeoutMs: number, label: string): { timeoutMs: number; label: string; signal?: AbortSignal } => ({ timeoutMs, label, ...(signal ? { signal } : {}) })

  // 上次投稿发出去了但没拿到结果：先核对，别直接再投
  if (remote.submittedAt && !remote.itemId) {
    hooks.step('核对上次投稿')
    const check = await findPublished(cli, input.text, undefined, remote.submittedAt, signal)
    if (check.found && check.itemId) {
      remote.itemId = check.itemId
      remote.verified = true
      save()
      const url = douyinVideoUrl(check.itemId)
      return { kind: 'published', message: '上次的投稿已经在作品列表里了（没有重复投稿）', notes, remote, itemId: check.itemId, ...(url ? { url } : {}) }
    }
    if (!input.allowResubmit) {
      throw new DouyinFlowError(
        'unknown',
        check.checked
          ? '上次投稿的结果不确定，作品列表的前 10 条里没找到它（可能还在处理）。确认没发出去的话点「重新投稿」'
          : '上次投稿的结果不确定，这次也没查到作品列表。先到抖音 App 里看一眼，确认没发出去再点「重新投稿」'
      )
    }
    notes.push('上次投稿结果不确定、列表里没找到，按你的要求重新投稿')
    remote.submittedAt = undefined
    save()
  }
  if (remote.itemId) {
    const url = douyinVideoUrl(remote.itemId)
    return { kind: 'published', message: '这条已经投过稿了（没有重复投稿）', notes, remote, itemId: remote.itemId, ...(url ? { url } : {}) }
  }

  // 1. 上传视频
  if (!remote.videoId) {
    hooks.step('上传视频')
    const r = await cli.run(['video', 'upload', '--file', input.video, '--retries', '2', '--yes'], opts(UPLOAD_TIMEOUT, '上传视频'))
    if (!r.ok) throw flowErrorOf(r, '上传视频', true)
    const videoId = deepString(r.data, ['video_id', 'VideoId', 'encrypted_video_id'])
    if (!videoId) throw new DouyinFlowError('failed', `上传返回里没有 video_id，没法投稿${r.logId ? `（LogID ${r.logId}）` : ''}`)
    remote.videoId = videoId
    remote.uploadedAt = Date.now()
    save()
  } else notes.push('视频之前已经传过了，这次没有重传')

  // 2. 封面
  if (input.cover && !remote.imageId && !remote.coverFailed) {
    hooks.step('上传封面')
    const r = await cli.run(['video', 'upload-image', '--file', input.cover, '--yes'], opts(COVER_TIMEOUT, '上传封面'))
    if (r.ok) {
      const imageId = deepString(r.data, ['image_id', 'ImageId'])
      if (imageId) remote.imageId = imageId
      else remote.coverFailed = '上传返回里没有 image_id'
    } else {
      const e = flowErrorOf(r, '上传封面', true)
      if (e.kind === 'needsLogin' || e.kind === 'canceled') throw e
      remote.coverFailed = e.message
    }
    save()
  }
  if (input.cover && remote.coverFailed) notes.push(`封面没传上（${remote.coverFailed}），${input.coverSec !== null ? `用第 ${input.coverSec} 秒的画面当封面` : '用平台默认封面'}`)

  if (input.stopBeforePublish) {
    return { kind: 'uploaded', message: '视频已上传，停在投稿前：确认没问题后点「发布」', notes, remote }
  }

  // 3. 投稿
  hooks.step('投稿')
  const data: Record<string, unknown> = {
    video_id: remote.videoId,
    text: input.text,
    private_status: input.visibility,
    download_type: input.allowDownload ? 0 : 1
  }
  if (remote.imageId) data.custom_cover_image_url = remote.imageId
  else if (input.coverSec !== null && input.coverSec >= 0) data.cover_tsp = Math.round(input.coverSec * 10) / 10
  const since = Date.now()
  remote.submittedAt = since
  save()
  const r = await cli.run(['video', 'publish', '--yes'], { ...opts(PUBLISH_TIMEOUT, '投稿'), data })
  if (!r.ok) {
    const e = flowErrorOf(r, '投稿', true)
    // 明确没发出去 / 被服务端明确拒绝：清掉「可能已发」的标记，下次可以直接重投
    if (e.kind !== 'unknown') {
      remote.submittedAt = undefined
      save()
    }
    throw e
  }
  const itemId = idOf(deepPick(r.data, ['item_id', 'ItemId', 'aweme_id', 'AwemeId'])) || undefined
  if (itemId) remote.itemId = itemId
  save()

  // 4. 核对
  hooks.step('核对作品列表')
  if (hooks.sleep) await hooks.sleep(3000)
  const check = await findPublished(cli, input.text, itemId, since, signal).catch(() => ({ found: false, checked: false }) as { found: boolean; itemId?: string; checked: boolean })
  if (check.found) {
    remote.verified = true
    if (!remote.itemId && check.itemId) remote.itemId = check.itemId
    save()
  } else notes.push(check.checked ? '作品列表里暂时还没看到它（审核中或者还在处理），过一会儿在抖音里确认' : '投稿已提交，但这次没查到作品列表，过一会儿在抖音里确认')
  const finalId = remote.itemId
  const url = finalId ? douyinVideoUrl(finalId) : ''
  return {
    kind: 'published',
    message: `投稿已提交${check.found ? '（已在作品列表里，审核通过后公开）' : ''}`,
    notes,
    remote,
    ...(finalId ? { itemId: finalId } : {}),
    ...(url ? { url } : {})
  }
}
