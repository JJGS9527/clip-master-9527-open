/**
 * 实验功能「抖音助手」窗口（douyin.html）：左边自己的 AI 对话框，右边账号 / 发布 / 作品 / 评论 / 搜索 / 设置。
 * AI 剪辑转交来的任务也在左边的对话框里跑，跑完把最后的回复交回去。
 */
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactElement } from 'react'
import { FROM_EDITOR_MARK, type DaNavigate, type DaState, type DaTab } from '../../../shared/douyinAssistant'
import { DouyinChat, type ChatItem } from './chat'
import { LoginBox, useDouyinCli } from './LoginBox'
import { CommentsPanel, SearchPanel, SettingsPanel, VideosPanel } from './Panels'
import { PublishPanel } from './PublishPanel'

const TABS: Array<{ id: Exclude<DaTab, 'chat'>; label: string }> = [
  { id: 'account', label: '账号' },
  { id: 'publish', label: '发布' },
  { id: 'videos', label: '作品' },
  { id: 'comments', label: '评论' },
  { id: 'search', label: '搜索' },
  { id: 'settings', label: '设置' }
]

const EMPTY: DaState = {
  jobs: [],
  running: null,
  batches: [],
  settings: { aiNote: '', commentIntervalSec: 15, defaultVisibility: 0, allowDownload: true },
  editor: { connected: false, editorTools: [] },
  cliBusy: null
}

/** 把回复里的链接变成能点的（用外部浏览器打开） */
function Linked({ text }: { text: string }): ReactElement {
  const parts = text.split(/(https?:\/\/[^\s<>"'）)】」]+)/g)
  return (
    <>
      {parts.map((part, i) =>
        /^https?:\/\//.test(part) ? (
          <a
            key={i}
            href={part}
            onClick={(event) => {
              event.preventDefault()
              void window.desktop.openExternal(part)
            }}
          >
            {part}
          </a>
        ) : (
          <span key={i}>{part}</span>
        )
      )}
    </>
  )
}

function ToolItem({ item }: { item: Extract<ChatItem, { kind: 'tool' }> }): ReactElement {
  let parsed: Record<string, unknown> | null = null
  try {
    parsed = item.result ? (JSON.parse(item.result) as Record<string, unknown>) : null
  } catch {
    parsed = null
  }
  const qr = item.name === 'douyin_login' && parsed && typeof parsed.qrPath === 'string' && parsed.qrPath ? parsed.qrPath : ''
  const ok = parsed ? parsed.ok !== false : true
  return (
    <div className="da-tool">
      {qr ? (
        <div className="da-qr">
          <img src={window.desktop.toMediaUrl(qr)} alt="抖音登录二维码" />
          <div>
            <p style={{ margin: 0 }}>{String(parsed?.提示语 ?? '')}</p>
            <a
              href={String(parsed?.使用说明 ?? '')}
              onClick={(event) => {
                event.preventDefault()
                void window.desktop.openExternal(String(parsed?.使用说明 ?? ''))
              }}
            >
              《CLI 使用说明》
            </a>
            <p className="da-muted">扫好后在下面回复「已确认」</p>
          </div>
        </div>
      ) : null}
      <details>
        <summary>
          {item.running ? '⏳' : ok ? '✓' : '✗'} {item.name}
          {parsed && typeof parsed.message === 'string' ? ` · ${parsed.message.slice(0, 80)}` : ''}
        </summary>
        <pre>参数：{item.args || '{}'}</pre>
        {item.result ? <pre>{item.result.length > 6000 ? `${item.result.slice(0, 6000)}…` : item.result}</pre> : null}
      </details>
    </div>
  )
}

export function DouyinApp(): ReactElement {
  const [state, setState] = useState<DaState>(EMPTY)
  const stateRef = useRef<DaState>(EMPTY)
  stateRef.current = state
  const chat = useMemo(() => new DouyinChat(() => stateRef.current), [])
  const snap = useSyncExternalStore(
    (fn) => chat.subscribe(fn),
    () => chat.items
  )
  const running = useSyncExternalStore(
    (fn) => chat.subscribe(fn),
    () => chat.isRunning()
  )
  const status = useSyncExternalStore(
    (fn) => chat.subscribe(fn),
    () => chat.snapshot('').status
  )
  const [tab, setTab] = useState<Exclude<DaTab, 'chat'>>('account')
  const [autoLogin, setAutoLogin] = useState(0)
  const [notice, setNotice] = useState('')
  const [draft, setDraft] = useState('')
  const [model, setModel] = useState('')
  const [commentVideo, setCommentVideo] = useState('')
  const [commentTitle, setCommentTitle] = useState('')
  const cli = useDouyinCli()
  const listRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    void window.desktop.douyinAssistantReady().then((s) => {
      if (s) setState(s)
    })
    const offs = [
      window.desktop.onDouyinAssistantState(setState),
      window.desktop.onDouyinAssistantNavigate((nav: DaNavigate) => {
        if (nav.tab !== 'chat') setTab(nav.tab)
        if (nav.startLogin) setAutoLogin((n) => n + 1)
      }),
      // AI 剪辑转交来的任务：在这里的对话框里跑，跑完把回复交回去
      window.desktop.onDouyinAssistantTask((task) => {
        if (chat.isRunning()) {
          void window.desktop.douyinAssistantTaskReply(task.reqId, { ok: false, content: '抖音助手正在忙上一件事，等它做完再转交' })
          return
        }
        void chat.send(`${FROM_EDITOR_MARK}\n${task.text}`, { fromEditor: true }).then((r) => window.desktop.douyinAssistantTaskReply(task.reqId, r))
      })
    ]
    return () => {
      for (const off of offs) off()
    }
  }, [chat])

  useEffect(() => {
    void chat.modelLabel().then(setModel)
  }, [chat, state.editor])

  useEffect(() => {
    const el = listRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [snap])

  const ask = (text: string): void => {
    if (chat.isRunning()) {
      setNotice('对话还在跑上一件事，等它做完')
      return
    }
    void chat.send(text)
  }
  const send = (): void => {
    const text = draft.trim()
    if (!text) return
    setDraft('')
    ask(text)
  }

  const account = cli?.account
  return (
    <div className="da">
      <header className="da-head">
        <h1>抖音助手</h1>
        <span className="da-badge">实验</span>
        <span className="da-muted">全部走抖音官方接口；发布和发评论都要你在确认框里点了才执行</span>
        <div className="da-account">
          {state.cliBusy ? <span className="da-muted">官方组件正在：{state.cliBusy.label}{state.cliBusy.waiting ? `（排队 ${state.cliBusy.waiting}）` : ''}</span> : null}
          {account?.loggedIn === true ? (
            <>
              {account.avatar ? <img src={account.avatar} alt="" referrerPolicy="no-referrer" onError={(event) => (event.currentTarget.style.display = 'none')} /> : null}
              <span>{account.nickname ?? '已登录'}</span>
            </>
          ) : (
            <button type="button" className="da-btn da-btn--mini da-btn--primary" onClick={() => setTab('account')}>
              {cli?.install.installed ? '扫码登录' : '安装并登录'}
            </button>
          )}
        </div>
      </header>
      {state.editor.connected === false || state.editor.enabled === false ? (
        <div className="da-warn" style={{ margin: '8px 14px 0' }}>
          {state.editor.enabled === false ? '「抖音助手」实验功能关着：到主窗口「设置 → 实验功能」里打开。' : '主窗口（AI 剪辑）还没连上：导出、读时间线这些剪辑功能暂时用不了；从主窗口菜单栏「抖音助手」打开这个窗口就能连上。'}
        </div>
      ) : null}
      <div className="da-body">
        <section className="da-chat">
          <div className="da-msgs" ref={listRef}>
            {!snap.length ? (
              <div className="da-muted">
                <p>可以这样说：</p>
                <p>· 帮我复盘最近的抖音作品，给几个下一条的选题</p>
                <p>· 把主窗口的工程导出，配好标题和话题发到抖音，先给我看方案</p>
                <p>· 把我最新那条视频下的评论挑出要回的，起草回复给我看</p>
                <p>· 在抖音搜「露营装备」最近点赞多的，拆解它们怎么开头</p>
              </div>
            ) : null}
            {snap.map((item) =>
              item.kind === 'tool' ? (
                <ToolItem key={item.id} item={item} />
              ) : (
                <div key={item.id} className={`da-msg da-msg--${item.kind}${item.kind === 'assistant' && item.error ? ' da-msg--error' : ''}`}>
                  {item.kind === 'user' && item.fromEditor ? <span className="da-msg__from">AI 剪辑转交</span> : null}
                  <Linked text={item.kind === 'user' && item.fromEditor ? item.text.replace(FROM_EDITOR_MARK, '').trim() : item.text || (item.kind === 'assistant' && item.streaming ? '…' : '')} />
                </div>
              )
            )}
          </div>
          <div className="da-input">
            <textarea
              rows={3}
              value={draft}
              placeholder="和抖音助手说要做什么（Enter 发送，Shift+Enter 换行）"
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault()
                  send()
                }
              }}
            />
            <div className="da-input__bar">
              <button type="button" className="da-btn da-btn--primary" disabled={running || !draft.trim()} onClick={send}>
                发送
              </button>
              <button type="button" className="da-btn" disabled={!running} onClick={() => chat.stop()}>
                停止
              </button>
              <button type="button" className="da-btn" disabled={running || !snap.length} onClick={() => chat.clear()}>
                清空对话
              </button>
              <span className="da-muted">{running ? status || '正在做…' : `模型：${model}`}</span>
            </div>
          </div>
        </section>
        <section className="da-side">
          <nav className="da-tabs">
            {TABS.map((t) => (
              <button key={t.id} type="button" className={tab === t.id ? 'is-on' : ''} onClick={() => setTab(t.id)}>
                {t.label}
              </button>
            ))}
          </nav>
          <div className="da-panel">
            {notice ? (
              <div className="da-notice" role="status">
                {notice}
                <button type="button" className="da-btn da-btn--mini" style={{ marginLeft: 8 }} onClick={() => setNotice('')}>
                  ×
                </button>
              </div>
            ) : null}
            {tab === 'account' ? <LoginBox key={autoLogin} autoStart={autoLogin > 0} /> : null}
            {tab === 'publish' ? <PublishPanel state={state} onNotice={setNotice} /> : null}
            {tab === 'videos' ? (
              <VideosPanel
                ask={ask}
                onNotice={setNotice}
                openComments={(id, title) => {
                  setCommentVideo(id)
                  setCommentTitle(title)
                  setTab('comments')
                }}
              />
            ) : null}
            {tab === 'comments' ? <CommentsPanel state={state} ask={ask} onNotice={setNotice} videoId={commentVideo} setVideoId={setCommentVideo} videoTitle={commentTitle} /> : null}
            {tab === 'search' ? <SearchPanel ask={ask} onNotice={setNotice} /> : null}
            {tab === 'settings' ? <SettingsPanel state={state} /> : null}
          </div>
        </section>
      </div>
    </div>
  )
}
