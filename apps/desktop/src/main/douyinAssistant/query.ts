/**
 * 抖音助手的只读查询：自己的作品、作品详情和文稿、评论和回复、搜索。抖音助手窗口、两边的 AI 对话都走这里。
 *
 * 查到的作品 ID、评论 ID 记下来（seenVideo / seenComment）：发评论时只认这里查出来过的 ID ——
 * 官方 Skill 要求「使用实际作品 ID，不根据昵称或相似文案猜测目标」。
 */
import { DOUYIN_LOGIN_CODES } from '../../shared/douyinCli'
import type { DaQuery, DaQueryResult } from '../../shared/douyinAssistant'
import { commentsOf, compactForModel, deepString, pageOf, usersOf, videoItemsOf } from '../douyinCli/core/extract'
import { douyinCli, installInfo, markLoggedOut } from '../douyinCli/service'

const seenVideos = new Set<string>()
/** 作品 ID → 查到过的评论 ID → 它的一级评论（一级评论自己是 ''） */
const seenComments = new Map<string, Map<string, string>>()

export function seenVideo(id: string): boolean {
  return seenVideos.has(id)
}

/** 这条评论查到过吗；查到过的话返回它所在的一级评论（一级评论自己返回 ''） */
export function seenComment(videoId: string, commentId: string): string | null {
  const m = seenComments.get(videoId)
  return m && m.has(commentId) ? (m.get(commentId) as string) : null
}

const isId = (s: unknown): s is string => typeof s === 'string' && /^\d{1,30}$/.test(s)
const clamp = (n: unknown, lo: number, hi: number, dflt: number): number => {
  const v = Math.round(Number(n))
  return Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : dflt
}

function argsOf(q: DaQuery): string[] | string {
  switch (q.kind) {
    case 'myVideos':
      return ['video', 'list', '--count', String(clamp(q.count, 1, 30, 20)), ...(q.maxTime && q.maxTime > 0 ? ['--max-time', String(Math.round(q.maxTime))] : [])]
    case 'videoDetail':
      return isId(q.videoId) ? ['video', 'get', '--video-id', q.videoId] : '作品 ID 不对（要纯数字）'
    case 'videoText':
      return isId(q.videoId) ? ['video', 'text', '--video-id', q.videoId] : '作品 ID 不对（要纯数字）'
    case 'comments':
      if (!isId(q.videoId)) return '作品 ID 不对（要纯数字）'
      return ['comment', 'list', '--video-id', q.videoId, '--page-size', String(clamp(q.pageSize, 1, 50, 20)), '--page-token', /^\d{1,30}$/.test(q.pageToken ?? '') ? (q.pageToken as string) : '0']
    case 'replies':
      if (!isId(q.videoId) || !isId(q.commentId)) return '作品 / 评论 ID 不对（要纯数字）'
      return ['comment', 'reply-list', '--video-id', q.videoId, '--comment-id', q.commentId, '--page-size', String(clamp(q.pageSize, 1, 50, 20)), '--page-token', /^\d{1,30}$/.test(q.pageToken ?? '') ? (q.pageToken as string) : '0']
    case 'search': {
      const keyword = String(q.keyword ?? '').trim().slice(0, 100)
      if (!keyword) return '要给搜索关键词'
      const type = q.type === 'video' || q.type === 'image-text' || q.type === 'users' ? q.type : 'all'
      const args = ['search', type, '--keyword', keyword, '--count', String(clamp(q.count, 1, 20, 10))]
      if (type !== 'users' && (q.sortType === 1 || q.sortType === 2)) args.push('--sort-type', String(q.sortType))
      if ((type === 'all' || type === 'video') && [1, 7, 180].includes(Number(q.publishTime))) args.push('--publish-time', String(q.publishTime))
      if (type === 'all' && q.duration && ['0', '1~5', '5~10000'].includes(q.duration)) args.push('--duration', q.duration)
      if (q.cursor && /^\d{1,20}$/.test(q.cursor)) args.push('--cursor', q.cursor)
      if (q.searchId && /^[\w-]{1,80}$/.test(q.searchId)) args.push('--search-id', q.searchId)
      return args
    }
  }
}

const LABEL: Record<DaQuery['kind'], string> = {
  myVideos: '查自己的作品',
  videoDetail: '查作品详情',
  videoText: '读作品文稿',
  comments: '查评论',
  replies: '查回复',
  search: '搜索'
}

export async function runQuery(q: DaQuery): Promise<DaQueryResult> {
  if (!q || typeof q !== 'object') return { ok: false, message: '查询参数不对' }
  if (!installInfo().installed) return { ok: false, needsLogin: true, message: '还没装抖音官方组件：到抖音助手的「账号」页安装并扫码登录' }
  const args = argsOf(q)
  if (typeof args === 'string') return { ok: false, message: args }
  const r = await douyinCli().run(args, { timeoutMs: 90_000, label: LABEL[q.kind] })
  if (!r.ok) {
    const login = DOUYIN_LOGIN_CODES.has(r.error.code)
    if (login) markLoggedOut('登录过期了或权限不够')
    return {
      ok: false,
      message: login ? '抖音登录过期了或权限不够：到抖音助手的「账号」页重新扫码' : `${LABEL[q.kind]}失败：${r.error.message}`,
      ...(login ? { needsLogin: true } : {}),
      ...(r.logId ? { logId: r.logId } : {})
    }
  }
  const data = r.data
  const out: DaQueryResult = { ok: true, message: '', raw: compactForModel(data), ...(r.logId ? { logId: r.logId } : {}) }
  const page = pageOf(data)
  if (Object.keys(page).length) out.page = page
  switch (q.kind) {
    case 'myVideos':
    case 'videoDetail': {
      out.videos = videoItemsOf(data)
      for (const v of out.videos) seenVideos.add(v.id)
      if (q.kind === 'videoDetail') seenVideos.add(q.videoId)
      out.message = out.videos.length ? `查到 ${out.videos.length} 条作品` : q.kind === 'myVideos' ? '没查到作品（这个时间范围里没有，或者还没发过）' : '没查到这条作品（不存在或不可见）'
      break
    }
    case 'videoText': {
      out.text = deepString(data, ['high_quality_text', 'HighQualityText', 'text', 'Text']).slice(0, 30_000)
      seenVideos.add(q.videoId)
      out.message = out.text ? `读到文稿 ${out.text.length} 字` : '这条作品没有可用的文稿'
      break
    }
    case 'comments':
    case 'replies': {
      const parent = q.kind === 'replies' ? q.commentId : undefined
      out.comments = commentsOf(data, parent)
      seenVideos.add(q.videoId)
      const m = seenComments.get(q.videoId) ?? new Map<string, string>()
      for (const c of out.comments) m.set(c.id, parent ?? '')
      if (parent && !m.has(parent)) m.set(parent, '')
      seenComments.set(q.videoId, m)
      out.message = out.comments.length ? `查到 ${out.comments.length} 条${parent ? '回复' : '评论'}` : `没有${parent ? '回复' : '评论'}`
      break
    }
    case 'search': {
      if (q.type === 'users') {
        out.users = usersOf(data)
        out.message = out.users.length ? `搜到 ${out.users.length} 个用户` : '没搜到用户'
      } else {
        out.videos = videoItemsOf(data)
        for (const v of out.videos) seenVideos.add(v.id)
        out.message = out.videos.length ? `搜到 ${out.videos.length} 条作品` : '没搜到作品'
      }
      break
    }
  }
  return out
}
