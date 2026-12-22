/**
 * 抖音助手「发布」页：选视频和封面、写标题 / 简介 / 话题（可以让 AI 写）、可见范围、定时、只上传 →
 * 「出方案」→ 看一眼最终描述 →「确认发布」（主进程弹确认框）。下面是任务列表和进度。
 */
import { useEffect, useState, type ReactElement } from 'react'
import { buildDouyinText, DOUYIN_VISIBILITY_LABEL, type DouyinVisibility } from '../../../shared/douyinCli'
import type { DaPublishJob, DaPublishPlan, DaState } from '../../../shared/douyinAssistant'
import { writePublishCopy } from '../publish/publishAi'

type Recent = { path: string; name: string; size: number; modifiedAt: number; cover?: string }

const STATUS: Record<DaPublishJob['status'], string> = {
  pending: '排队中',
  running: '正在发',
  uploaded: '已上传，待发布',
  done: '已提交',
  failed: '失败',
  needsLogin: '要登录',
  needsUser: '等你处理',
  canceled: '已取消'
}

const splitTags = (text: string): string[] =>
  text
    .split(/[\s,，、#]+/)
    .map((t) => t.trim())
    .filter(Boolean)

function toLocalInput(ms: number): string {
  const d = new Date(ms - new Date().getTimezoneOffset() * 60_000)
  return d.toISOString().slice(0, 16)
}

const fileName = (p: string): string => p.split(/[\\/]/).pop() ?? p

export function PublishPanel({ state, onNotice }: { state: DaState; onNotice: (text: string) => void }): ReactElement {
  const [recent, setRecent] = useState<Recent[]>([])
  const [video, setVideo] = useState('')
  const [cover, setCover] = useState<string | null>(null)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [tagText, setTagText] = useState('')
  const [brief, setBrief] = useState('')
  const [visibility, setVisibility] = useState<DouyinVisibility>(state.settings.defaultVisibility)
  const [allowDownload, setAllowDownload] = useState(state.settings.allowDownload)
  const [coverSec, setCoverSec] = useState('')
  const [scheduled, setScheduled] = useState(false)
  const [scheduleText, setScheduleText] = useState(() => toLocalInput(Date.now() + 3600_000))
  const [uploadOnly, setUploadOnly] = useState(false)
  const [plan, setPlan] = useState<DaPublishPlan | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    void window.desktop.douyinAssistantRecentVideos().then((list) => {
      setRecent(list)
      if (list[0]) {
        setVideo((v) => v || list[0].path)
        setCover((c) => c ?? list[0].cover ?? null)
      }
    })
  }, [])

  // 改了任何一项，之前出的方案就作废
  useEffect(() => setPlan(null), [video, cover, title, description, tagText, visibility, allowDownload, coverSec, scheduled, scheduleText, uploadOnly])

  const pickVideo = async (): Promise<void> => {
    const path = await window.desktop.douyinAssistantPickFile('video')
    if (!path) return
    setRecent((list) => [{ path, name: fileName(path), size: 0, modifiedAt: Date.now() }, ...list.filter((v) => v.path !== path)])
    setVideo(path)
  }
  const pickCover = async (): Promise<void> => {
    const path = await window.desktop.douyinAssistantPickFile('image')
    if (path) setCover(path)
  }
  const chooseRecent = (path: string): void => {
    setVideo(path)
    const hit = recent.find((v) => v.path === path)
    if (hit?.cover) setCover(hit.cover)
  }

  const aiWrite = async (): Promise<void> => {
    setBusy(true)
    onNotice('AI 正在写标题和话题…')
    try {
      const r = await writePublishCopy({ brief, videoName: fileName(video), platforms: ['douyin'] })
      if (!r.ok) return onNotice(r.message)
      const c = r.perPlatform.douyin ?? r.common
      setTitle(c.title)
      setDescription(c.description)
      setTagText(c.tags.join(' '))
      onNotice('写好了：看一眼，不满意就改')
    } finally {
      setBusy(false)
    }
  }

  const makePlan = async (): Promise<void> => {
    if (!video) return onNotice('先选一个视频')
    const scheduleAt = scheduled ? new Date(scheduleText).getTime() : null
    if (scheduled && (!Number.isFinite(scheduleAt) || (scheduleAt ?? 0) < Date.now() + 60_000)) return onNotice('定时的时间要晚于现在')
    setBusy(true)
    try {
      const sec = coverSec.trim() === '' ? null : Number(coverSec)
      const r = await window.desktop.douyinAssistantPlanPublish({
        videoPath: video,
        cover,
        title,
        description,
        tags: splitTags(tagText),
        visibility,
        allowDownload,
        coverSec: sec !== null && Number.isFinite(sec) && sec >= 0 ? sec : null,
        scheduleAt,
        uploadOnly,
        source: 'window'
      })
      if (!r.ok) return onNotice(r.message)
      setPlan(r.plan)
      onNotice('方案出好了：看下面的最终描述，没问题点「确认发布」')
    } finally {
      setBusy(false)
    }
  }

  const confirm = async (): Promise<void> => {
    if (!plan) return
    setBusy(true)
    try {
      const r = await window.desktop.douyinAssistantConfirmPublish(plan.id)
      onNotice(r.message)
      if (r.ok) {
        setPlan(null)
        setTitle('')
        setDescription('')
        setTagText('')
        setBrief('')
      }
    } finally {
      setBusy(false)
    }
  }

  const act = async (id: string, action: 'cancel' | 'remove' | 'publish' | 'resubmit' | 'retry'): Promise<void> => {
    const r = await window.desktop.douyinAssistantJobAct(id, action)
    onNotice(r.message)
  }

  const preview = buildDouyinText({ title, description, tags: splitTags(tagText) }, state.settings.aiNote).text
  const loggedOut = state.jobs.some((j) => j.status === 'needsLogin')

  return (
    <div>
      <h2>发到抖音</h2>
      <label className="da-field">
        <span>视频</span>
        <div className="da-row">
          <select value={video} onChange={(event) => chooseRecent(event.target.value)}>
            {!recent.length ? <option value="">（导出目录里还没有视频）</option> : null}
            {recent.map((v) => (
              <option key={v.path} value={v.path}>
                {v.name}
              </option>
            ))}
          </select>
          <button type="button" className="da-btn" onClick={() => void pickVideo()}>
            选文件…
          </button>
        </div>
      </label>
      <div className="da-field">
        <span>封面（竖屏用 3:4 或 9:16；同名封面自动带上）</span>
        <div className="da-row">
          {cover ? <img src={window.desktop.toMediaUrl(cover)} alt="" style={{ height: 72, borderRadius: 4 }} /> : <span className="da-muted">没有封面图</span>}
          <button type="button" className="da-btn" onClick={() => void pickCover()}>
            选封面…
          </button>
          {cover ? (
            <button type="button" className="da-btn" onClick={() => setCover(null)}>
              去掉
            </button>
          ) : (
            <label className="da-row" style={{ flex: 1 }}>
              <span className="da-muted">用第几秒当封面</span>
              <input value={coverSec} placeholder="平台默认" style={{ width: 80, flex: 'none' }} onChange={(event) => setCoverSec(event.target.value.replace(/[^\d.]/g, ''))} />
            </label>
          )}
        </div>
      </div>
      <label className="da-field">
        <span>视频讲了什么（给 AI 写文案用，几句话就行）</span>
        <textarea rows={2} value={brief} onChange={(event) => setBrief(event.target.value)} />
      </label>
      <div className="da-row" style={{ marginBottom: 10 }}>
        <button type="button" className="da-btn" disabled={busy} onClick={() => void aiWrite()}>
          AI 写标题和话题
        </button>
      </div>
      <label className="da-field">
        <span>标题</span>
        <input value={title} maxLength={120} onChange={(event) => setTitle(event.target.value)} />
      </label>
      <label className="da-field">
        <span>简介</span>
        <textarea rows={2} value={description} onChange={(event) => setDescription(event.target.value)} />
      </label>
      <label className="da-field">
        <span>话题（空格或逗号隔开，不用写 #）</span>
        <input value={tagText} onChange={(event) => setTagText(event.target.value)} />
      </label>
      <div className="da-field">
        <span>作品描述预览（标题 / 简介 / #话题 / AI 声明 各一行，最多 1000 字；AI 声明在「设置」页改）</span>
        <div className="da-text">{preview || '（还没写）'}</div>
      </div>
      <div className="da-row" style={{ marginBottom: 8 }}>
        {([0, 1, 2] as DouyinVisibility[]).map((v) => (
          <label key={v}>
            <input type="radio" checked={visibility === v} onChange={() => setVisibility(v)} /> {DOUYIN_VISIBILITY_LABEL[v]}
          </label>
        ))}
        <label>
          <input type="checkbox" checked={allowDownload} onChange={(event) => setAllowDownload(event.target.checked)} /> 允许下载
        </label>
      </div>
      <div className="da-row" style={{ marginBottom: 8 }}>
        <label>
          <input type="radio" checked={!scheduled} onChange={() => setScheduled(false)} /> 马上
        </label>
        <label>
          <input type="radio" checked={scheduled} onChange={() => setScheduled(true)} /> 定时
        </label>
        <input type="datetime-local" value={scheduleText} disabled={!scheduled} onChange={(event) => setScheduleText(event.target.value)} style={{ width: 200, flex: 'none' }} />
        <span className="da-muted">软件要开着才会到点发</span>
      </div>
      <label className="da-row" style={{ marginBottom: 10 }}>
        <input type="checkbox" checked={uploadOnly} onChange={(event) => setUploadOnly(event.target.checked)} />
        <span>只上传，先不发布（传完停住，你在下面点「发布」才投稿）</span>
      </label>
      <div className="da-row" style={{ marginBottom: 10 }}>
        <button type="button" className="da-btn da-btn--primary" disabled={busy || !video} onClick={() => void makePlan()}>
          出方案
        </button>
      </div>
      {plan ? (
        <div className="da-plan">
          <strong>确认这个方案</strong>
          <div className="da-muted">
            {plan.videoName}（{(plan.sizeBytes / 1048576).toFixed(1)} MB{plan.durationSec ? `，${Math.round(plan.durationSec)} 秒` : ''}）→ {plan.account} · {DOUYIN_VISIBILITY_LABEL[plan.draft.visibility ?? 0]}
            {plan.draft.scheduleAt ? ` · 定时 ${new Date(plan.draft.scheduleAt).toLocaleString()}` : ''}
            {plan.draft.uploadOnly ? ' · 只上传' : ''}
          </div>
          <pre>{plan.text}</pre>
          {[...plan.notes, ...plan.duplicates].map((n) => (
            <div key={n} className="da-warn">
              {n}
            </div>
          ))}
          <div className="da-row">
            <button type="button" className="da-btn da-btn--primary" disabled={busy} onClick={() => void confirm()}>
              {plan.draft.uploadOnly ? '确认上传' : '确认发布'}
            </button>
            <button type="button" className="da-btn" onClick={() => setPlan(null)}>
              再改改
            </button>
          </div>
        </div>
      ) : null}

      <h2 style={{ marginTop: 16 }}>发布任务</h2>
      {loggedOut ? <div className="da-warn">有任务停在「要登录」：到「账号」页扫码后点「重试」</div> : null}
      {state.running ? (
        <div className="da-notice">
          正在发：{state.running.step}
          <button type="button" className="da-btn da-btn--mini" style={{ marginLeft: 8 }} onClick={() => void act(state.running?.jobId ?? '', 'cancel')}>
            停止
          </button>
        </div>
      ) : null}
      {!state.jobs.length ? <p className="da-muted">还没有任务。</p> : null}
      {state.jobs.slice(0, 30).map((job) => (
        <div key={job.id} className="da-card">
          <div className="da-row">
            <span className={`da-chip is-${job.status}`}>{STATUS[job.status]}</span>
            <strong title={job.videoPath}>{fileName(job.videoPath)}</strong>
            <span className="da-muted">
              {job.scheduleAt ? `定时 ${new Date(job.scheduleAt).toLocaleString()}` : new Date(job.createdAt).toLocaleString()}
              {job.source !== 'window' ? ` · ${job.source === 'editorChat' ? 'AI 剪辑发起' : '对话发起'}` : ''}
            </span>
          </div>
          <div className="da-muted" style={{ whiteSpace: 'pre-wrap' }}>
            {job.text.split('\n')[0]}
          </div>
          {job.message ? <div style={{ fontSize: 12 }}>{job.message}</div> : null}
          <div className="da-row" style={{ marginTop: 4 }}>
            {job.status === 'uploaded' ? (
              <button type="button" className="da-btn da-btn--mini da-btn--primary" onClick={() => void act(job.id, 'publish')}>
                发布
              </button>
            ) : null}
            {job.status === 'needsUser' && job.remote?.submittedAt && !job.remote.itemId ? (
              <button type="button" className="da-btn da-btn--mini" title="确认抖音里没有这条作品后再点，否则会重复" onClick={() => void act(job.id, 'resubmit')}>
                重新投稿
              </button>
            ) : null}
            {job.status === 'failed' || job.status === 'needsLogin' || job.status === 'needsUser' || job.status === 'canceled' ? (
              <button type="button" className="da-btn da-btn--mini" onClick={() => void act(job.id, 'retry')}>
                重试
              </button>
            ) : null}
            {job.status === 'running' ? (
              <button type="button" className="da-btn da-btn--mini" onClick={() => void act(job.id, 'cancel')}>
                停止
              </button>
            ) : (
              <button type="button" className="da-btn da-btn--mini da-btn--danger" onClick={() => void act(job.id, 'remove')}>
                删除
              </button>
            )}
          </div>
        </div>
      ))}
    </div>
  )
}
