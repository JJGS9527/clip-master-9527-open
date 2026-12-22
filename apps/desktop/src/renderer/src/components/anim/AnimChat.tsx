import { useEffect, useMemo, useRef } from 'react'
import { API_PROVIDERS, FALLBACK_MODELS, modelsOfKind, isChatProvider,
  providerReadiness, type ApiProviderId } from '../../../../shared/apiSettings'
import { useAnimChat } from '../../store/animChatStore'
import { useApiSettings } from '../../lib/useApiSettings'
import { continueCardText } from '../../lib/agentLoopPolicy'
import { RunStatusBar, ThinkingBlock, ToolRow } from '../AgentThread'

/** 空对话时能直接点的开头 */
const STARTERS = [
  '导入内置角色小圆，摆在画面中间，做一个挥手打招呼的动作，再自动眨眼',
  '按时间线上的字幕给这段口播分镜，用小圆铺一整段初稿，再按配音对口型',
  '画一个简单的房间背景（墙、窗、桌子）放在背景层，线条淡一点',
  '设计一个新的原创角色：先画正面半身像，再把头、头发、眼睛、几种嘴型、手存成部件'
]

/**
 * 手绘动画窗口右边的 AI 对话栏：说要画什么，AI 用画布工具一笔一笔画出来、截图自查、改到对为止。
 * 厂商 / 模型下拉和其它 AI 窗口同一套判断；看图能力很重要（要靠截图核对画面），不能看图的模型标出来。
 */
export function AnimChat() {
  const chats = useAnimChat((s) => s.chats)
  const activeChatId = useAnimChat((s) => s.activeChatId)
  const providerId = useAnimChat((s) => s.providerId)
  const modelId = useAnimChat((s) => s.modelId)
  const draft = useAnimChat((s) => s.draft)
  const run = useAnimChat((s) => s.run)
  const setDraft = useAnimChat((s) => s.setDraft)
  const setModel = useAnimChat((s) => s.setModel)
  const newChat = useAnimChat((s) => s.newChat)
  const selectChat = useAnimChat((s) => s.selectChat)
  const sendDraft = useAnimChat((s) => s.sendDraft)
  const send = useAnimChat((s) => s.send)
  const stop = useAnimChat((s) => s.stop)
  const resume = useAnimChat((s) => s.resume)
  // API 配置存盘后会自动重读（见 useApiSettings）：刚启用的厂商不用重启就能选
  const settings = useApiSettings('animStudio')
  const scroller = useRef<HTMLDivElement>(null)
  const pinned = useRef(true)
  const running = run.running

  const chat = chats.find((c) => c.id === activeChatId) ?? chats[0]
  const providers = useMemo(() => {
    const list = API_PROVIDERS.filter((p) => isChatProvider(p)).map((p) => {
      const { ready, note } = providerReadiness(settings?.providers[p.id])
      return { id: p.id, name: p.name, ready, note }
    })
    return [...list.filter((p) => p.ready), ...list.filter((p) => !p.ready)]
  }, [settings])
  const models = useMemo(() => {
    const id = (providerId || 'qwen') as ApiProviderId
    return modelsOfKind(settings?.providers[id]?.models ?? FALLBACK_MODELS[id] ?? [], 'chat')
  }, [providerId, settings])
  const { ready, hint } = useMemo(() => {
    const id = (providerId || '') as ApiProviderId
    const config = id ? settings?.providers[id] : undefined
    if (!config) return { ready: false, hint: '还没选厂商' }
    const state = providerReadiness(config)
    if (!state.ready) {
      const name = API_PROVIDERS.find((p) => p.id === id)?.name ?? id
      return { ready: false, hint: state.note === '未启用' ? `「${name}」在 API 配置里是关闭状态` : state.note === '缺密钥' ? `「${name}」还没填密钥` : `「${name}」还没配置` }
    }
    if (!modelId.trim() && !config.fields.defaultModel?.trim()) return { ready: false, hint: '还没选具体的对话模型' }
    return { ready: true, hint: '' }
  }, [providerId, modelId, settings])
  const noVision = useMemo(() => {
    const model = models.find((m) => m.id === modelId)
    return Boolean(model && model.vision === false)
  }, [models, modelId])

  const streamLength = chat?.messages.reduce((sum, m) => sum + m.content.length, 0) ?? 0
  useEffect(() => {
    const node = scroller.current
    if (node && pinned.current) node.scrollTop = node.scrollHeight
  }, [chat?.messages.length, streamLength, running])

  return (
    <section className="ans-chat">
      <div className="pr-chat__head">
        <select value={providerId} onChange={(e) => setModel(e.target.value, '')} title="没配好的厂商会标出原因，去「菜单栏 → API 配置」补齐">
          {providers.map((p) => (
            <option key={p.id} value={p.id}>
              {p.ready ? p.name : `${p.name}（${p.note}）`}
            </option>
          ))}
        </select>
        <select value={modelId} onChange={(e) => setModel(providerId, e.target.value)}>
          <option value="">选择对话模型</option>
          {models.map((m) => (
            <option key={m.id} value={m.id} title={m.note}>
              {m.vision ? '👁 ' : ''}
              {m.name}
            </option>
          ))}
        </select>
        <button type="button" className="btn btn--mini" onClick={newChat} disabled={running} title="开一段新的对话">
          新对话
        </button>
      </div>
      {chats.length > 1 ? (
        <div className="pr-chat__tabs">
          <select value={chat?.id} onChange={(e) => selectChat(e.target.value)} disabled={running} title="之前的对话">
            {chats.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
        </div>
      ) : null}
      <div
        className="agent-thread pr-chat__thread"
        data-select-scope
        ref={scroller}
        onScroll={() => {
          const node = scroller.current
          if (node) pinned.current = node.scrollHeight - node.scrollTop - node.clientHeight < 60
        }}
      >
        {!ready ? <div className="agent-note is-error">⚠ 还没有可用的对话模型：{hint}。去「菜单栏 → API 配置」开一个厂商、填密钥并选模型。手动画不受影响。</div> : null}
        {ready && noVision ? <div className="agent-note is-error">⚠ 这个模型不能看图：AI 要靠截图核对自己画的东西，看不见就只能盲画。换一个带 👁 的模型。</div> : null}
        {!chat?.messages.length ? (
          <div className="pr-chat__empty">
            <h3>AI 画动画</h3>
            <p>
              说你想画什么，我用画笔一笔一笔画在左边的画布上，画完截图自己检查、不对就改。你随时可以接着手改（擦、挪、补笔、换色），也可以让我继续画下一帧。
              有内置原创角色可以直接用；给口播配动画时我能按字幕分镜、按配音对口型。
            </p>
            <div className="pr-chat__starters">
              {STARTERS.map((text) => (
                <button key={text} type="button" className="pr-starter" disabled={!ready || running} onClick={() => send(text)}>
                  {text}
                </button>
              ))}
            </div>
          </div>
        ) : (
          chat.messages.map((m) => {
            if (m.role === 'tool') return <ToolRow key={m.id} message={m} />
            if (m.role === 'system') {
              if (m.noteKind === 'continue') {
                return (
                  <div key={m.id} className="agent-continue">
                    <span>{continueCardText(m.content)}</span>
                    <button type="button" className="btn" disabled={running} onClick={resume}>
                      继续
                    </button>
                  </div>
                )
              }
              return (
                <div key={m.id} className={`agent-note${m.noteKind === 'error' ? ' is-error' : ''}`}>
                  {m.noteKind === 'error' ? '⚠ ' : ''}
                  {m.content}
                </div>
              )
            }
            return (
              <article key={m.id} className={`agent-msg agent-msg--${m.role}`}>
                <span>{m.role === 'user' ? '你' : 'AI'}</span>
                {m.thinking?.trim() ? <ThinkingBlock text={m.thinking} live={Boolean(m.streaming)} /> : null}
                {m.content ? <p className={m.streaming ? 'is-streaming' : ''}>{m.content}</p> : null}
              </article>
            )
          })
        )}
        <RunStatusBar run={run} onStop={stop} />
      </div>
      <footer className="agent-composer pr-chat__composer">
        <div className="agent-composer__row">
          <textarea
            rows={2}
            placeholder={chat?.messages.length ? '接着说：「眼睛画大一点」「下一帧把手举高」，Enter 发送' : '例如「画一个原创小女孩挥手打招呼，做 6 帧」'}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                if (!running) sendDraft()
              }
            }}
          />
          {running ? (
            <button type="button" className="btn agent-composer__stop" onClick={stop}>
              停止
            </button>
          ) : (
            <button type="button" className="btn btn--primary" disabled={!draft.trim() || !ready} onClick={sendDraft}>
              发送
            </button>
          )}
        </div>
      </footer>
    </section>
  )
}
