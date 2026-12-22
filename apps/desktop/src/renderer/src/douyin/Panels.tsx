/**
 * 抖音助手右边的几页：作品（复盘）、评论（起草 / 清单确认 / 逐条发）、搜索、设置。
 * 「让 AI …」的按钮把一句话发到左边的对话框里，由 AI 用 douyin_* 工具去做。
 */
import { useState, type ReactElement } from 'react'
import { DOUYIN_VISIBILITY_LABEL, type CommentDraft, type DouyinComment, type DouyinVideoItem, type DouyinVisibility } from '../../../shared/douyinCli'
import type { DaSearchType, DaState } from '../../../shared/douyinAssistant'

type Ask = (text: string) => void
type Notice = (text: string) => void

const when = (ms?: number): string => (ms ? new Date(ms).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '')

function Stats({ v }: { v: DouyinVideoItem }): ReactElement {
  return (
    <div className="da-stats">
      {v.createdAt ? <span>{when(v.createdAt)}</span> : null}
      {v.author ? <span>@{v.author}</span> : null}
      {v.likes !== undefined ? <span>赞 {v.likes}</span> : null}
      {v.comments !== undefined ? <span>评 {v.comments}</span> : null}
      {v.shares !== undefined ? <span>转 {v.shares}</span> : null}
      {v.collects !== undefined ? <span>藏 {v.collects}</span> : null}
      {v.plays !== undefined ? <span>播 {v.plays}</span> : null}
    </div>
  )
}

function VideoCard({ v, on, onPick }: { v: DouyinVideoItem; on?: boolean; onPick?: () => void }): ReactElement {
  return (
    <div className={`da-card da-video${onPick ? ' da-card--pick' : ''}${on ? ' is-on' : ''}`} onClick={onPick}>
      {v.cover ? <img src={v.cover} alt="" referrerPolicy="no-referrer" /> : null}
      <div style={{ minWidth: 0 }}>
        <div className="da-video__title">{v.title || '（没有标题）'}</div>
        <Stats v={v} />
        {v.text ? <div className="da-muted da-video__title">文稿：{v.text}</div> : null}
      </div>
    </div>
  )
}

// ── 作品 ─────────────────────────────────────────────

export function VideosPanel({ ask, onNotice, openComments }: { ask: Ask; onNotice: Notice; openComments: (videoId: string, title: string) => void }): ReactElement {
  const [videos, setVideos] = useState<DouyinVideoItem[]>([])
  const [picked, setPicked] = useState<DouyinVideoItem | null>(null)
  const [text, setText] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const load = async (): Promise<void> => {
    setBusy(true)
    try {
      const r = await window.desktop.douyinAssistantQuery({ kind: 'myVideos', count: 30 })
      onNotice(r.message)
      if (r.ok) setVideos(r.videos ?? [])
    } finally {
      setBusy(false)
    }
  }
  const readText = async (v: DouyinVideoItem): Promise<void> => {
    setBusy(true)
    try {
      const r = await window.desktop.douyinAssistantQuery({ kind: 'videoText', videoId: v.id })
      setText(r.ok ? r.text || '（这条作品没有可用的文稿）' : r.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <div className="da-row" style={{ marginBottom: 10 }}>
        <button type="button" className="da-btn da-btn--primary" disabled={busy} onClick={() => void load()}>
          查我最近的作品
        </button>
        <button type="button" className="da-btn" onClick={() => ask('帮我复盘最近发的抖音作品：哪几条表现好、为什么，对比开头和标题，给我 3 个下一条的具体选题。')}>
          让 AI 复盘最近的作品
        </button>
      </div>
      <p className="da-muted">官方接口只给自己的作品；数据以官方返回为准（有的字段官方不给，比如播放量）。</p>
      {picked ? (
        <div className="da-plan">
          <VideoCard v={picked} />
          <div className="da-row">
            <button type="button" className="da-btn" disabled={busy} onClick={() => void readText(picked)}>
              读口播文稿
            </button>
            <button type="button" className="da-btn" onClick={() => openComments(picked.id, picked.title)}>
              看评论
            </button>
            <button type="button" className="da-btn" onClick={() => ask(`复盘我这条抖音作品（作品 ID ${picked.id}，「${picked.title.slice(0, 40)}」）：读文稿，对比它和我其他作品的数据，说说好在哪、差在哪，下一条怎么改。`)}>
              让 AI 复盘这条
            </button>
            {picked.url ? (
              <button type="button" className="da-btn" onClick={() => void window.desktop.openExternal(picked.url as string)}>
                在浏览器里打开
              </button>
            ) : null}
          </div>
          {text !== null ? <div className="da-text" style={{ marginTop: 6 }}>{text}</div> : null}
        </div>
      ) : null}
      {videos.map((v) => (
        <VideoCard
          key={v.id}
          v={v}
          on={picked?.id === v.id}
          onPick={() => {
            setPicked(v)
            setText(null)
          }}
        />
      ))}
    </div>
  )
}

// ── 评论 ─────────────────────────────────────────────

type Draft = { comment: DouyinComment; text: string; on: boolean }

export function CommentsPanel({ state, ask, onNotice, videoId, setVideoId, videoTitle }: { state: DaState; ask: Ask; onNotice: Notice; videoId: string; setVideoId: (id: string) => void; videoTitle: string }): ReactElement {
  const [drafts, setDrafts] = useState<Draft[]>([])
  const [replies, setReplies] = useState<Record<string, DouyinComment[]>>({})
  const [planId, setPlanId] = useState<string | null>(null)
  const [problems, setProblems] = useState<string[]>([])
  const [busy, setBusy] = useState(false)

  const load = async (): Promise<void> => {
    if (!/^\d+$/.test(videoId.trim())) return onNotice('作品 ID 要纯数字（在「作品」页点一条作品再点「看评论」最省事）')
    setBusy(true)
    try {
      const r = await window.desktop.douyinAssistantQuery({ kind: 'comments', videoId: videoId.trim(), pageSize: 50 })
      onNotice(r.message)
      if (r.ok) setDrafts((r.comments ?? []).map((c) => ({ comment: c, text: '', on: false })))
      setPlanId(null)
    } finally {
      setBusy(false)
    }
  }
  const loadReplies = async (c: DouyinComment): Promise<void> => {
    const r = await window.desktop.douyinAssistantQuery({ kind: 'replies', videoId: videoId.trim(), commentId: c.id })
    if (r.ok) setReplies((m) => ({ ...m, [c.id]: r.comments ?? [] }))
    else onNotice(r.message)
  }
  const patch = (id: string, p: Partial<Draft>): void => {
    setPlanId(null)
    setDrafts((list) => list.map((d) => (d.comment.id === id ? { ...d, ...p } : d)))
  }

  const chosen = drafts.filter((d) => d.on)
  const makePlan = async (): Promise<void> => {
    const items: CommentDraft[] = chosen.map((d) => ({ videoId: videoId.trim(), commentId: d.comment.id, text: d.text, target: `回 @${d.comment.user ?? '用户'}「${d.comment.text.slice(0, 20)}」` }))
    setBusy(true)
    try {
      const r = await window.desktop.douyinAssistantPlanComments(items)
      if (!r.ok) {
        setProblems(r.problems)
        return onNotice(r.message)
      }
      setProblems([])
      setPlanId(r.plan.id)
      onNotice(`清单好了：${r.plan.items.length} 条，确认后每条间隔约 ${r.plan.intervalSec} 秒一条条发`)
    } finally {
      setBusy(false)
    }
  }
  const send = async (): Promise<void> => {
    if (!planId) return
    const r = await window.desktop.douyinAssistantConfirmComments(planId)
    onNotice(r.message)
    if (r.ok) setPlanId(null)
  }

  const batch = state.batches[0]
  const LABEL: Record<string, string> = { pending: '等着', sending: '发送中', sent: '已提交', failed: '失败', unknown: '不确定', skipped: '没发' }

  return (
    <div>
      <div className="da-row" style={{ marginBottom: 6 }}>
        <input value={videoId} placeholder="作品 ID" onChange={(event) => setVideoId(event.target.value.replace(/\D/g, ''))} />
        <button type="button" className="da-btn da-btn--primary" disabled={busy} onClick={() => void load()}>
          查评论
        </button>
        <button type="button" className="da-btn" disabled={!videoId} onClick={() => ask(`把作品 ${videoId}${videoTitle ? `（「${videoTitle.slice(0, 30)}」）` : ''}下面的评论拉出来，挑出值得回的，用我的口吻起草回复，先给我看清单。`)}>
          让 AI 起草回复
        </button>
      </div>
      <p className="da-muted">勾上要回的评论、写好回复，点「出清单」；确认后一条一条发（每条间隔约 {state.settings.commentIntervalSec} 秒，一份最多 20 条，同一句话不能回给多条，出错就停）。</p>
      {batch ? (
        <div className="da-card">
          <div className="da-row">
            <strong>最近一份清单</strong>
            <span className="da-muted">
              {batch.status === 'sending' ? '正在发' : batch.status === 'done' ? '发完了' : `停了：${batch.stopped ?? ''}`} · 已提交 {batch.results.filter((r) => r.status === 'sent').length}/{batch.items.length}
            </span>
            {batch.status === 'sending' ? (
              <button type="button" className="da-btn da-btn--mini" onClick={() => void window.desktop.douyinAssistantStopBatch(batch.id)}>
                停止
              </button>
            ) : null}
          </div>
          {batch.items.map((item, i) => (
            <div key={`${item.commentId ?? ''}-${i}`} className="da-row" style={{ fontSize: 12 }}>
              <span className={`da-chip is-${batch.results[i]?.status ?? 'pending'}`}>{LABEL[batch.results[i]?.status ?? 'pending']}</span>
              <span>{item.target ? `${item.target} → ` : ''}{item.text}</span>
              {batch.results[i]?.message ? <span className="da-muted">{batch.results[i].message}</span> : null}
            </div>
          ))}
        </div>
      ) : null}
      {problems.map((p) => (
        <div key={p} className="da-warn">
          {p}
        </div>
      ))}
      {chosen.length ? (
        <div className="da-row" style={{ margin: '6px 0 10px' }}>
          <button type="button" className="da-btn da-btn--primary" disabled={busy || chosen.some((d) => !d.text.trim())} onClick={() => void makePlan()}>
            出清单（{chosen.length} 条）
          </button>
          {planId ? (
            <button type="button" className="da-btn da-btn--primary" onClick={() => void send()}>
              确认发送
            </button>
          ) : null}
        </div>
      ) : null}
      {drafts.map((d) => (
        <div key={d.comment.id} className="da-card">
          <div className="da-comment">
            <input type="checkbox" checked={d.on} onChange={(event) => patch(d.comment.id, { on: event.target.checked })} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div>
                <strong>{d.comment.user ?? '用户'}</strong>：{d.comment.text}
              </div>
              <div className="da-stats">
                {d.comment.createdAt ? <span>{when(d.comment.createdAt)}</span> : null}
                {d.comment.likes !== undefined ? <span>赞 {d.comment.likes}</span> : null}
                {d.comment.replies ? (
                  <a
                    href="#"
                    onClick={(event) => {
                      event.preventDefault()
                      void loadReplies(d.comment)
                    }}
                  >
                    {d.comment.replies} 条回复
                  </a>
                ) : null}
              </div>
              {(replies[d.comment.id] ?? []).map((r) => (
                <div key={r.id} className="da-muted" style={{ paddingLeft: 10 }}>
                  ↳ {r.user ?? '用户'}：{r.text}
                </div>
              ))}
              {d.on ? <textarea rows={2} maxLength={100} value={d.text} placeholder="你的回复（100 字以内）" onChange={(event) => patch(d.comment.id, { text: event.target.value })} /> : null}
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}

// ── 搜索 ─────────────────────────────────────────────

export function SearchPanel({ ask, onNotice }: { ask: Ask; onNotice: Notice }): ReactElement {
  const [keyword, setKeyword] = useState('')
  const [type, setType] = useState<DaSearchType>('video')
  const [sort, setSort] = useState<0 | 1 | 2>(1)
  const [publishTime, setPublishTime] = useState<0 | 1 | 7 | 180>(0)
  const [videos, setVideos] = useState<DouyinVideoItem[]>([])
  const [users, setUsers] = useState<Array<{ name: string; followers?: number; signature?: string; avatar?: string }>>([])
  const [busy, setBusy] = useState(false)

  const run = async (): Promise<void> => {
    if (!keyword.trim()) return onNotice('写个关键词')
    setBusy(true)
    try {
      const r = await window.desktop.douyinAssistantQuery({ kind: 'search', type, keyword, count: 20, sortType: sort, ...(publishTime ? { publishTime } : {}) })
      onNotice(r.message)
      setVideos(r.videos ?? [])
      setUsers(r.users ?? [])
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <div className="da-row" style={{ marginBottom: 6 }}>
        <input value={keyword} placeholder="关键词" onChange={(event) => setKeyword(event.target.value)} onKeyDown={(event) => event.key === 'Enter' && void run()} />
        <button type="button" className="da-btn da-btn--primary" disabled={busy} onClick={() => void run()}>
          搜索
        </button>
      </div>
      <div className="da-row" style={{ marginBottom: 10 }}>
        <select value={type} onChange={(event) => setType(event.target.value as DaSearchType)}>
          <option value="video">视频</option>
          <option value="all">综合</option>
          <option value="image-text">图文</option>
          <option value="users">用户</option>
        </select>
        <select value={sort} disabled={type === 'users'} onChange={(event) => setSort(Number(event.target.value) as 0 | 1 | 2)}>
          <option value={0}>综合排序</option>
          <option value={1}>点赞最多</option>
          <option value={2}>最新发布</option>
        </select>
        <select value={publishTime} disabled={type === 'users' || type === 'image-text'} onChange={(event) => setPublishTime(Number(event.target.value) as 0 | 1 | 7 | 180)}>
          <option value={0}>不限时间</option>
          <option value={1}>一天内</option>
          <option value={7}>七天内</option>
          <option value={180}>半年内</option>
        </select>
        <button type="button" className="da-btn" disabled={!keyword.trim()} onClick={() => ask(`在抖音搜「${keyword.trim()}」最近点赞多的视频，读它们的文稿，总结开头、结构、标题套路，给我这个题材的 3 个选题和开头写法（不要照抄）。`)}>
          让 AI 拆解这类爆款
        </button>
      </div>
      <p className="da-muted">以图搜图要真实手机的设备参数，官方组件在电脑上用不了，这里没做。</p>
      {users.map((u) => (
        <div key={u.name} className="da-card da-row">
          {u.avatar ? <img src={u.avatar} alt="" referrerPolicy="no-referrer" style={{ width: 32, height: 32, borderRadius: '50%' }} /> : null}
          <strong>{u.name}</strong>
          {u.followers !== undefined ? <span className="da-muted">粉丝 {u.followers}</span> : null}
          {u.signature ? <span className="da-muted">{u.signature}</span> : null}
        </div>
      ))}
      {videos.map((v) => (
        <VideoCard key={v.id} v={v} onPick={() => v.url && void window.desktop.openExternal(v.url)} />
      ))}
    </div>
  )
}

// ── 设置 ─────────────────────────────────────────────

export function SettingsPanel({ state }: { state: DaState }): ReactElement {
  const s = state.settings
  const set = (patch: Partial<DaState['settings']>): void => void window.desktop.douyinAssistantSettings(patch)
  return (
    <div>
      <label className="da-field">
        <span>作品描述末尾自动加的 AI 声明（空 = 不加；60 字以内）</span>
        <input defaultValue={s.aiNote} maxLength={60} onBlur={(event) => set({ aiNote: event.target.value })} />
      </label>
      <p className="da-muted">官方《使用说明》要求：发布到抖音的内容如果是生成式模型生成的，要按法规标识。接口没有单独的 AI 标识字段，所以写在描述里。</p>
      <label className="da-field">
        <span>评论之间至少等几秒（10–600）</span>
        <input type="number" min={10} max={600} defaultValue={s.commentIntervalSec} onBlur={(event) => set({ commentIntervalSec: Number(event.target.value) })} />
      </label>
      <div className="da-field">
        <span>发布的默认可见范围</span>
        <div className="da-row">
          {([0, 1, 2] as DouyinVisibility[]).map((v) => (
            <label key={v}>
              <input type="radio" checked={s.defaultVisibility === v} onChange={() => set({ defaultVisibility: v })} /> {DOUYIN_VISIBILITY_LABEL[v]}
            </label>
          ))}
        </div>
      </div>
      <label className="da-row">
        <input type="checkbox" checked={s.allowDownload} onChange={(event) => set({ allowDownload: event.target.checked })} />
        <span>默认允许别人下载作品</span>
      </label>
    </div>
  )
}
