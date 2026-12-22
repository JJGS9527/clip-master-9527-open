/**
 * 实验功能「自动发布」的控制窗口：左边新建 / 修改任务（视频、封面、平台、文案、定时），右边任务列表和进度。
 * 真正的发布在主进程（main/autoPublish）：这里只把任务交过去，状态通过 onAutoPublishState 推回来。
 */
import { useEffect, useMemo, useState, type ReactElement } from 'react'
import {
  PUBLISH_PLATFORMS,
  desktopCourse,
  type PublishBrowserKind,
  type PublishCopy,
  type PublishCoverRatio,
  type PublishJob,
  type PublishPlatformId,
  type PublishState,
  type PublishVideoCandidate
} from '../../../shared/autoPublish'
import { buildDouyinText, DOUYIN_VISIBILITY_LABEL, type DouyinVisibility } from '../../../shared/douyinCli'
import { LoginBox, useDouyinCli } from '../douyin/LoginBox'
import { JobList } from './JobList'
import { writePublishCopy } from './publishAi'

const RATIOS: PublishCoverRatio[] = ['9:16', '3:4', '1:1', '4:3', '16:9']
const EMPTY_COPY: PublishCopy = { title: '', description: '', tags: [] }
const PLATFORM_KEY = 'kb.publish.platforms.v1'

const splitTags = (text: string): string[] =>
  text
    .split(/[\s,，、#]+/)
    .map((tag) => tag.trim())
    .filter(Boolean)

/** datetime-local 的值 ↔ 时间戳（本地时区） */
function toLocalInput(ms: number): string {
  const d = new Date(ms - new Date().getTimezoneOffset() * 60_000)
  return d.toISOString().slice(0, 16)
}

function savedPlatforms(): PublishPlatformId[] {
  try {
    const raw = JSON.parse(localStorage.getItem(PLATFORM_KEY) ?? '[]') as unknown
    return Array.isArray(raw) ? (raw.filter((id) => PUBLISH_PLATFORMS.some((p) => p.id === id)) as PublishPlatformId[]) : []
  } catch {
    return []
  }
}

export function PublishApp(): ReactElement {
  const [state, setState] = useState<PublishState>({ jobs: [], running: null, logins: [], settings: { browser: 'edge', platformBrowsers: {}, douyinMode: 'official', aiNote: '' }, browsers: [] })
  // 抖音走官方接口时：扫码登录框、可见范围、允许下载
  const douyinCli = useDouyinCli()
  const [douyinLogin, setDouyinLogin] = useState(false)
  const [douyinVisibility, setDouyinVisibility] = useState<DouyinVisibility>(0)
  const [douyinDownload, setDouyinDownload] = useState(true)
  const [editingId, setEditingId] = useState<string | null>(null)
  const mode = state.jobs.find(j => j.id === editingId)?.douyinMode ?? state.settings.douyinMode
  const douyinOfficial = mode === 'official'
  const desktop = mode === 'desktop'
  const [account, setAccount] = useState(() => localStorage.getItem('kb.publish.' + mode + '.nickname') ?? '')
  const [collection, setCollection] = useState('')
  const [declareAi, setDeclareAi] = useState(false)
  const [desktopAllow, setDesktopAllow] = useState(false)
  const [desktopSubmit, setDesktopSubmit] = useState(false)
  const [courses, setCourses] = useState<PublishVideoCandidate[]>([])
  const [checking, setChecking] = useState(false)
  const batch = courses.length > 0
  const [videos, setVideos] = useState<PublishVideoCandidate[]>([])
  const [video, setVideo] = useState<PublishVideoCandidate | null>(null)
  const [covers, setCovers] = useState<Partial<Record<PublishCoverRatio, string>>>({})
  const [platforms, setPlatforms] = useState<PublishPlatformId[]>(() => savedPlatforms())
  const [brief, setBrief] = useState('')
  const [copy, setCopy] = useState<PublishCopy>(EMPTY_COPY)
  const [tagText, setTagText] = useState('')
  const [perPlatform, setPerPlatform] = useState<Partial<Record<PublishPlatformId, PublishCopy>>>({})
  const [scheduled, setScheduled] = useState(false)
  const [scheduleText, setScheduleText] = useState(() => toLocalInput(Date.now() + 3600_000))
  const [autoSubmit, setAutoSubmit] = useState(true)
  const forDesktop = (desktop || mode === 'web') && platforms.includes('douyin')
  const auto = forDesktop ? desktopSubmit : autoSubmit
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')

  useEffect(() => {
    void window.desktop.autoPublishState().then(setState)
    void window.desktop.autoPublishVideos().then((list) => {
      setVideos(list)
      setVideo((current) => current ?? list[0] ?? null)
    })
    return window.desktop.onAutoPublishState(setState)
  }, [])
  useEffect(() => {
    localStorage.setItem(PLATFORM_KEY, JSON.stringify(platforms))
  }, [platforms])
  // 换了视频：封面换成那个视频旁边找到的同名封面
  useEffect(() => {
    if (video && !editingId) setCovers(video.covers)
  }, [video, editingId])

  const loginOf = useMemo(() => new Map(state.logins.map((item) => [item.platform, item.loggedIn])), [state.logins])

  const openLogin = async (id: PublishPlatformId): Promise<void> => {
    if (id === 'douyin' && desktop) {
      setChecking(true)
      setNotice('正在检测抖音桌面版…')
      try {
        setNotice((await window.desktop.autoPublishCheckDesktop()).message)
      } finally {
        setChecking(false)
      }
      return
    }
    // 抖音走官方接口：扫码登录（不开浏览器）
    if (id === 'douyin' && douyinOfficial) {
      setDouyinLogin(true)
      return
    }
    setChecking(true)
    try {
      const result = await window.desktop.autoPublishLogin(id)
      setNotice(result.message)
    } finally { setChecking(false) }
  }
  const installed = (kind: PublishBrowserKind): boolean => state.browsers.find((item) => item.kind === kind)?.installed === true
  const setPlatformBrowser = (id: PublishPlatformId, value: string): void => {
    const next = { ...state.settings.platformBrowsers }
    if (value === 'edge' || value === 'chrome') next[id] = value
    else delete next[id]
    void window.desktop.autoPublishSettings({ platformBrowsers: next }).then(setState)
  }

  const togglePlatform = (id: PublishPlatformId): void =>
    setPlatforms((list) => (list.includes(id) ? list.filter((item) => item !== id) : [...list, id]))

  const pickVideo = async (): Promise<void> => {
    const picked = await window.desktop.autoPublishPickVideo()
    if (!picked) return
    setVideos((list) => [picked, ...list.filter((item) => item.path !== picked.path)])
    setVideo(picked)
  }

  const pickCourses = async (): Promise<void> => {
    const chosen = await window.desktop.autoPublishPickCourses()
    if (!chosen.length) return
    const bad = chosen.find(v => !desktopCourse(v.name) || !v.covers['4:3'] || !v.covers['3:4'])
    if (bad) {
      setNotice(bad.name + ' 缺少课号或横竖双封面，请检查后重选')
      return
    }
    setCourses(chosen)
    setVideo(chosen[0])
    setVideos(prev => [...chosen, ...prev.filter(v => !chosen.some(c => c.path === v.path))])
    setPlatforms(['douyin'])
    setCollection('教程')
    setDeclareAi(true)
    setDouyinVisibility(0)
    setDesktopAllow(false)
    setDesktopSubmit(false)
    setCopy(EMPTY_COPY)
    setPerPlatform({})
    setTagText('教程 剪辑教程 剪辑高手')
    setNotice('已按课号排序。可切换视频检查对应双封面，加入队列前请核对账号和发布方式。')
  }

  const addCover = async (): Promise<void> => {
    const picked = await window.desktop.autoPublishPickCover()
    if (!picked) return
    if (!picked.ratio) {
      setNotice('这张图的比例不是 9:16 / 3:4 / 1:1 / 4:3 / 16:9 之一，平台多半会裁掉一部分；先在封面窗口出一张标准比例的')
      return
    }
    setCovers((map) => ({ ...map, [picked.ratio as PublishCoverRatio]: picked.path }))
  }

  const aiWrite = async (): Promise<void> => {
    if (!platforms.length) {
      setNotice('先勾要发的平台，AI 按平台各写一套')
      return
    }
    setBusy(true)
    setNotice('AI 正在按平台写标题和话题…')
    try {
      const result = await writePublishCopy({ brief, videoName: video?.name ?? '', platforms })
      if (!result.ok) {
        setNotice(result.message)
        return
      }
      setCopy(result.common)
      setTagText(result.common.tags.join(' '))
      setPerPlatform(result.perPlatform)
      setNotice('写好了：下面每个平台都能再改；不改就按它发')
    } finally {
      setBusy(false)
    }
  }

  const reset = (): void => {
    setCourses([])
    setDesktopSubmit(false)
    setCollection('')
    setDeclareAi(false)
    setDesktopAllow(false)
    setEditingId(null)
    setCopy(EMPTY_COPY)
    setTagText('')
    setPerPlatform({})
    setBrief('')
    setScheduled(false)
    setAutoSubmit(true)
    setDouyinVisibility(0)
    setDouyinDownload(true)
    if (video) setCovers(video.covers)
  }

  const edit = (job: PublishJob): void => {
    setCourses([])
    setDesktopSubmit((job.douyinMode === 'desktop'||job.douyinMode === 'web') && job.autoSubmit)
    setDesktopAllow((job.douyinMode === 'desktop'||job.douyinMode === 'web') && job.douyin?.allowDownload === true)
    setCollection(job.douyinDesktop?.collection ?? '')
    setDeclareAi(job.douyinDesktop?.declareAi ?? false)
    if (job.douyinDesktop) setAccount(job.douyinDesktop.account)
    setEditingId(job.id)
    const existing = videos.find((item) => item.path === job.videoPath)
    const candidate = existing ?? { path: job.videoPath, name: job.videoPath.split(/[\\/]/).pop() ?? '', size: 0, modifiedAt: 0, covers: job.covers }
    if (!existing) setVideos((list) => [candidate, ...list])
    setVideo(candidate)
    setCovers(job.covers)
    setPlatforms(job.targets.map((t) => t.platform))
    setCopy(job.copy)
    setTagText(job.copy.tags.join(' '))
    setPerPlatform(Object.fromEntries(job.targets.filter((t) => t.copy).map((t) => [t.platform, t.copy as PublishCopy])))
    setScheduled(job.scheduleAt !== null)
    if (job.scheduleAt) setScheduleText(toLocalInput(job.scheduleAt))
    setAutoSubmit(job.autoSubmit)
    setDouyinVisibility(job.douyin?.visibility ?? 0)
    setDouyinDownload(job.douyin?.allowDownload !== false)
    setNotice('正在改这个任务：已经发掉的平台不会再发')
  }

  const submit = async (): Promise<void> => {
    if (!video) {
      setNotice('先选一个视频')
      return
    }
    const scheduleAt = scheduled ? new Date(scheduleText).getTime() : null
    if (scheduled && (!Number.isFinite(scheduleAt) || (scheduleAt ?? 0) < Date.now() - 60_000)) {
      setNotice('定时的时间不对（要晚于现在）')
      return
    }
    setBusy(true)
    try {
      if (forDesktop) localStorage.setItem('kb.publish.' + mode + '.nickname', account.trim())
      if (batch) {
        const result = await window.desktop.autoPublishSaveCourses(courses.map(item => {
          const course = desktopCourse(item.name)!
          return {
            videoPath: item.path, covers: item.covers, scheduleAt, autoSubmit: desktopSubmit,
            copy: { ...copy, title: course.title, tags: splitTags(tagText) },
            douyinMode: 'desktop', targets: [{ platform: 'douyin' }],
            douyin: { visibility: douyinVisibility, allowDownload: desktopAllow, coverSec: null },
            douyinDesktop: { account, collection, declareAi, episode: course.episode }
          }
        }))
        setNotice(result.message)
        if (result.ok) reset()
        return
      }
      const result = await window.desktop.autoPublishSave({
        ...(editingId ? { id: editingId } : {}),
        videoPath: video.path,
        covers,
        copy: { ...copy, tags: splitTags(tagText) },
        scheduleAt,
        autoSubmit: auto,
        douyinMode: mode,
        douyinDesktop: forDesktop ? { account, collection, declareAi, episode: state.jobs.find(j => j.id === editingId)?.douyinDesktop?.episode } : undefined,
        douyin: { visibility: douyinVisibility, allowDownload: forDesktop ? desktopAllow : douyinDownload, coverSec: null },
        targets: platforms.map((platform) => ({ platform, ...(perPlatform[platform] ? { copy: perPlatform[platform] } : {}) }))
      })
      if (!result.ok) {
        setNotice(result.message)
        return
      }
      setNotice(scheduleAt ? `已排上：${new Date(scheduleAt).toLocaleString()} 发（软件要开着）` : '已加入队列，马上开始发')
      reset()
    } finally {
      setBusy(false)
    }
  }

  const setPlatformCopy = (id: PublishPlatformId, patch: Partial<PublishCopy>): void =>
    setPerPlatform((map) => ({ ...map, [id]: { ...(map[id] ?? { ...copy, tags: splitTags(tagText) }), ...patch } }))

  return (
    <div className="pub">
      <header className="pub-head">
        <h1>自动发布</h1>
        <span className="pub-badge">实验</span>
        <span className="pub-muted">
          选择视频、封面和平台后加入队列。首次使用建议先关闭自动发布，检查填写结果。
        </span>
      </header>
      {(douyinOfficial || platforms.some(id => id !== 'douyin')) && <div className="pub-browser">
        <span>用哪个浏览器</span>
        {state.browsers.map((item) => (
          <label key={item.kind} className={item.installed ? '' : 'is-off'} title={item.installed ? item.path : '这台电脑上没找到'}>
            <input
              type="radio"
              name="pub-browser"
              disabled={!item.installed}
              checked={state.settings.browser === item.kind}
              onChange={() => void window.desktop.autoPublishSettings({ browser: item.kind }).then(setState)}
            />
            {item.name}
            {item.installed ? '' : '（没装）'}
          </label>
        ))}
        <span className="pub-muted">
          抖音网页版沿用当前 Edge 窗口。其他网页平台使用发布专用的浏览器资料夹，首次使用时需要分别登录。
        </span>
      </div>}
      <div className="pub-browser">
        <span>抖音怎么发</span>
        <label>
          <input type="radio" name="pub-douyin-mode" disabled={!!editingId || batch} checked={douyinOfficial} onChange={() => void window.desktop.autoPublishSettings({ douyinMode: 'official' }).then(setState)} />
          抖音官方接口（推荐，扫码登录）
        </label>
        <label>
          <input type="radio" name="pub-douyin-mode" disabled={!!editingId || batch} checked={desktop} onChange={() => {
            setDouyinLogin(false)
            setAccount(localStorage.getItem('kb.publish.desktop.nickname') ?? '')
            setCollection(''); setDesktopSubmit(false)
            void window.desktop.autoPublishSettings({ douyinMode: 'desktop' }).then(setState)
          }} />
          抖音桌面版
        </label>
        <label>
          <input type="radio" name="pub-douyin-mode" disabled={!!editingId || batch} checked={mode === 'web'} onChange={() => {
            setAccount(localStorage.getItem('kb.publish.web.nickname') ?? '')
            setCollection(''); setDesktopSubmit(false)
            void window.desktop.autoPublishSettings({ douyinMode: 'web' }).then(setState)
          }} />
          抖音网页版 · 现有 Edge
        </label>
        {desktop && (
          <button type="button" className="pub-btn" disabled={checking || !!state.running} onClick={() => void openLogin('douyin')}>
            {checking ? '检测中…' : '检测桌面版'}
          </button>
        )}
        {douyinOfficial ? (
          <label className="pub-row" style={{ flex: 1 }}>
            <span style={{ whiteSpace: 'nowrap' }}>描述末尾的 AI 声明</span>
            <input
              key={state.settings.aiNote}
              defaultValue={state.settings.aiNote}
              maxLength={60}
              placeholder="空 = 不加"
              onBlur={(event) => void window.desktop.autoPublishSettings({ aiNote: event.target.value }).then(setState)}
            />
          </label>
        ) : null}
      </div>
      {douyinLogin ? (
        <div className="pub-notice" role="dialog" aria-label="抖音扫码登录" style={{ display: 'block' }}>
          <div className="pub-row" style={{ justifyContent: 'space-between' }}>
            <strong>抖音官方接口 · 扫码登录</strong>
            <button type="button" aria-label="关掉" onClick={() => setDouyinLogin(false)}>
              ×
            </button>
          </div>
          <LoginBox autoStart />
        </div>
      ) : null}
      {notice ? (
        <div className="pub-notice" role="status">
          {notice}
          <button type="button" aria-label="关掉提示" onClick={() => setNotice('')}>
            ×
          </button>
        </div>
      ) : null}
      <div className="pub-body">
        <section className="pub-form">
          <h2>{editingId ? '改任务' : batch ? '系列课 · 共 ' + courses.length + ' 条' : '新建任务'}</h2>
          {desktop && (
            <div className="pub-desktop">
              <strong>抖音桌面版 · Windows</strong>
              <span>请先登录抖音电脑版。运行时请保持解锁，留出鼠标和键盘。每条需配齐 4:3 横封面和 3:4 竖封面。</span>
              {!editingId && <div className="pub-row">
                <button type="button" className="pub-btn" onClick={() => void pickCourses()}>{batch ? '重选系列课' : '批量选择系列课…'}</button>
                {batch && <button type="button" className="pub-btn" onClick={reset}>退出批量</button>}
              </div>}
              {batch && <span>第 {desktopCourse(courses[0].name)?.episode} 至 {desktopCourse(courses[courses.length - 1].name)?.episode} 课 · 仅发抖音 · 每课按文件名生成标题并核对合集集数</span>}
            </div>
          )}
          <label className="pub-field">
            <span>视频</span>
            <div className="pub-row">
              <select value={video?.path ?? ''} onChange={(event) => setVideo(videos.find((item) => item.path === event.target.value) ?? null)}>
                {!videos.length ? <option value="">（导出目录里还没有视频）</option> : null}
                {(batch ? courses : videos).map((item) => (
                  <option key={item.path} value={item.path}>
                    {item.name}
                  </option>
                ))}
              </select>
              <button type="button" hidden={batch} className="pub-btn" onClick={() => void pickVideo()}>
                选文件…
              </button>
            </div>
          </label>
          <div className="pub-field">
            <span>{forDesktop ? '横竖双封面 · 4:3 和 3:4 分别上传' : '封面（同名封面自动带上，按平台选择合适的比例）'}</span>
            <div className="pub-covers">
              {RATIOS.filter((ratio) => covers[ratio]).map((ratio) => (
                <figure key={ratio} className="pub-cover">
                  <img src={window.desktop.toMediaUrl(covers[ratio] as string)} alt="" style={{ aspectRatio: ratio.replace(':', ' / ') }} />
                  <figcaption>
                    {ratio}
                    <button type="button" hidden={batch} aria-label={`去掉 ${ratio} 封面`} onClick={() => setCovers((map) => ({ ...map, [ratio]: undefined }))}>
                      ×
                    </button>
                  </figcaption>
                </figure>
              ))}
              <button type="button" hidden={batch} className="pub-btn" onClick={() => void addCover()}>
                ＋ 封面…
              </button>
            </div>
          </div>
          <div className="pub-field">
            <span>平台</span>
            <div className="pub-platforms">
              {PUBLISH_PLATFORMS.map((meta) => {
                const official = meta.id === 'douyin' && douyinOfficial
                const native = meta.id === 'douyin' && (desktop || mode === 'web')
                const login = official ? douyinCli?.account.loggedIn : loginOf.get(meta.id)
                return (
                  <div key={meta.id} className={`pub-platform${platforms.includes(meta.id) ? ' is-on' : ''}`} title={meta.note}>
                    <label>
                      <input type="checkbox" disabled={batch} checked={platforms.includes(meta.id)} onChange={() => togglePlatform(meta.id)} />
                      <span>{meta.name}</span>
                    </label>
                    <em>
                      {native ? (desktop ? '桌面版' : '当前 Edge 窗口') : official
                        ? login === true
                          ? `官方接口 · ${douyinCli?.account.nickname ?? '已登录'}`
                          : douyinCli?.install.installed
                            ? '官方接口 · 没登录'
                            : '官方接口 · 没装'
                        : login === true
                          ? '已登录'
                          : login === false
                            ? '没登录'
                            : ''}
                    </em>
                    {native && !desktop ? (
                      <button type="button" className="pub-btn pub-btn--mini" disabled={checking || !!state.running || !!editingId} onClick={() => void openLogin(meta.id)}>搜索抖音</button>
                    ) : official ? (
                      <button type="button" className="pub-btn pub-btn--mini" onClick={() => void openLogin(meta.id)}>
                        {login === true ? '账号' : '扫码登录'}
                      </button>
                    ) : null}
                    <select
                      hidden={official || native}
                      className="pub-platform__browser"
                      value={state.settings.platformBrowsers[meta.id] ?? ''}
                      title="这个平台用哪个浏览器（默认跟上面选的）"
                      onChange={(event) => setPlatformBrowser(meta.id, event.target.value)}
                    >
                      <option value="">默认</option>
                      <option value="edge" disabled={!installed('edge')}>
                        Edge
                      </option>
                      <option value="chrome" disabled={!installed('chrome')}>
                        Chrome
                      </option>
                    </select>
                    {official || native ? null : (
                      <button type="button" className="pub-btn pub-btn--mini" onClick={() => void openLogin(meta.id)}>
                        登录
                      </button>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
          {forDesktop && (
            <div className="pub-field">
              <span>{desktop ? '桌面账号与合集' : 'Edge 网页账号与合集 · 昵称必填'}</span>
              {!desktop && <small>保留一个 Edge 窗口。软件从搜索结果进入抖音并核对账号。网页直发需配齐横竖双封面。</small>}
              <div className="pub-row">
                <input aria-label="抖音昵称" value={account} maxLength={80} onChange={e => setAccount(e.target.value)} placeholder="核对抖音昵称（自动发布必填）" />
                <input aria-label="合集名称" value={collection} maxLength={100} onChange={e => setCollection(e.target.value)} placeholder={batch ? '合集名称（必填）' : '合集名称（选填）'} />
              </div>
              <div className="pub-row pub-options">
                <label><input type="checkbox" checked={declareAi} onChange={e => setDeclareAi(e.target.checked)} />声明「内容由AI生成」</label>
                <label><input type="checkbox" checked={desktopAllow} onChange={e => setDesktopAllow(e.target.checked)} />允许下载</label>
              </div>
            </div>
          )}
          {platforms.includes('douyin') && (douyinOfficial || forDesktop) ? (
            <div className="pub-field">
              <span>{forDesktop ? '可见范围（合集作品需公开）' : '抖音（官方接口）'}</span>
              <div className="pub-row pub-options">
                {([0, 1, 2] as DouyinVisibility[]).map((v) => (
                  <label key={v}>
                    <input type="radio" name="pub-douyin-vis" checked={douyinVisibility === v} onChange={() => setDouyinVisibility(v)} /> {DOUYIN_VISIBILITY_LABEL[v]}
                  </label>
                ))}
                {douyinOfficial && <label>
                  <input type="checkbox" checked={douyinDownload} onChange={(event) => setDouyinDownload(event.target.checked)} /> 允许下载
                </label>}
              </div>
              {douyinOfficial && <>
              <span>作品描述预览（标题 / 简介 / #话题 / AI 声明 各一行）</span>
              <pre className="pub-douyin-preview" style={{ margin: 0, padding: '6px 8px', whiteSpace: 'pre-wrap', background: 'var(--panel-2)', borderRadius: 4 }}>
                {buildDouyinText(perPlatform.douyin ?? { ...copy, tags: splitTags(tagText) }, state.settings.aiNote).text || '（还没写）'}
              </pre>
              </>}
            </div>
          ) : null}
          {!batch && <><label className="pub-field">
            <span>视频讲了什么（给 AI 写文案用，几句话就行）</span>
            <textarea rows={3} value={brief} onChange={(event) => setBrief(event.target.value)} placeholder="例如：苏伊士运河为什么修、谁修的、后来为什么被埃及收归国有" />
          </label>
          <div className="pub-row">
            <button type="button" className="pub-btn pub-btn--primary" disabled={busy} onClick={() => void aiWrite()}>
              AI 按平台写标题和话题
            </button>
          </div>
          </>}
          <label className="pub-field">
            <span>{batch ? '当前课程标题预览' : '通用标题'}</span>
            <input readOnly={batch} value={batch ? desktopCourse(video?.name ?? '')?.title ?? '' : copy.title} onChange={(event) => setCopy({ ...copy, title: event.target.value })} maxLength={120} />
          </label>
          <label className="pub-field">
            <span>通用正文 / 简介</span>
            <textarea rows={3} value={copy.description} onChange={(event) => setCopy({ ...copy, description: event.target.value })} />
          </label>
          <label className="pub-field">
            <span>话题（空格或逗号隔开，不用写 #）</span>
            <input value={tagText} onChange={(event) => setTagText(event.target.value)} />
          </label>
          {platforms.filter((id) => perPlatform[id]).map((id) => {
            const meta = PUBLISH_PLATFORMS.find((item) => item.id === id)
            const one = perPlatform[id] as PublishCopy
            return (
              <details key={id} className="pub-per">
                <summary>
                  {meta?.name} 的文案：{one.title || one.description.slice(0, 20)}
                </summary>
                {meta?.titleMax ? (
                  <input value={one.title} maxLength={meta.titleMax} onChange={(event) => setPlatformCopy(id, { title: event.target.value })} />
                ) : null}
                <textarea rows={3} value={one.description} onChange={(event) => setPlatformCopy(id, { description: event.target.value })} />
                <input value={one.tags.join(' ')} onChange={(event) => setPlatformCopy(id, { tags: splitTags(event.target.value) })} />
              </details>
            )
          })}
          <div className="pub-field">
            <span>什么时候发</span>
            <div className="pub-row">
              <label>
                <input type="radio" checked={!scheduled} onChange={() => setScheduled(false)} /> 马上
              </label>
              <label>
                <input type="radio" checked={scheduled} onChange={() => setScheduled(true)} /> 定时
              </label>
              <input type="datetime-local" value={scheduleText} disabled={!scheduled} onChange={(event) => setScheduleText(event.target.value)} />
            </div>
          </div>
          <label className="pub-check">
            <input type="checkbox" checked={auto} onChange={(event) => forDesktop ? setDesktopSubmit(event.target.checked) : setAutoSubmit(event.target.checked)} />
            <span>{forDesktop ? '核对通过后自动点发布。关闭时停在发布前，手动处理并核实后再继续下一条。' : '填完自动点发布。关闭后停在投稿前，抖音官方接口可在任务中点「发布」。'}</span>
          </label>
          <div className="pub-row">
            <button type="button" className="pub-btn pub-btn--primary" disabled={busy || !video || !platforms.length} onClick={() => void submit()}>
              {editingId ? '保存修改' : forDesktop ? (auto ? '加入队列并自动发布' : '加入队列 · 只填不发') + (batch ? ' ' + courses.length + ' 条' : '') : '加入发布队列'}
            </button>
            {editingId ? (
              <button type="button" className="pub-btn" onClick={reset}>
                取消修改
              </button>
            ) : null}
          </div>
        </section>
        <JobList state={state} onEdit={edit} setNotice={setNotice} onDouyinLogin={() => setDouyinLogin(true)} />
      </div>
    </div>
  )
}
