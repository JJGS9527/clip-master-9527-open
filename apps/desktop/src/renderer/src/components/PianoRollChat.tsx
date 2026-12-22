import { useEffect, useMemo, useRef } from 'react'
import { API_PROVIDERS, FALLBACK_MODELS, modelsOfKind, isChatProvider,
  providerReadiness, type ApiProviderId } from '../../../shared/apiSettings'
import { useRollChat } from '../store/rollChatStore'
import { useApiSettings } from '../lib/useApiSettings'
import { RunStatusBar, ThinkingBlock, ToolRow } from './AgentThread'
import { continueCardText } from '../lib/agentLoopPolicy'

/** 空对话时给几句能直接点的开头（点了就发） */
const STARTERS = [
  '写一段 8 小节、能循环的温暖治愈 BGM：钢琴分解和弦 + 弦乐铺底 + 轻一点的鼓，85 BPM',
  '做一段 16 小节科技感的口播配乐：A 小调、120 BPM、四踩底鼓、合成贝斯',
  '给现在这首加一条贝斯和一条鼓，风格跟和声配上',
  '把我选中的音升高一个八度，力度轻一点',
  '写一段中国风五声音阶的长笛旋律，下面垫古筝式的分解和弦'
]

/**
 * 钢琴卷帘右边的 AI 编曲对话栏。
 *
 * 厂商 / 模型下拉、没配好时的提示和动效设计窗口同一套判断；
 * 消息流用 AgentThread 的公共零件（思考折叠、工具卡、运行状态条）。
 */
export function PianoRollChat() {
  const chats = useRollChat((s) => s.chats)
  const activeChatId = useRollChat((s) => s.activeChatId)
  const providerId = useRollChat((s) => s.providerId)
  const modelId = useRollChat((s) => s.modelId)
  const draft = useRollChat((s) => s.draft)
  const run = useRollChat((s) => s.run)
  const setDraft = useRollChat((s) => s.setDraft)
  const setModel = useRollChat((s) => s.setModel)
  const newChat = useRollChat((s) => s.newChat)
  const selectChat = useRollChat((s) => s.selectChat)
  const sendDraft = useRollChat((s) => s.sendDraft)
  const send = useRollChat((s) => s.send)
  const stop = useRollChat((s) => s.stop)
  const resume = useRollChat((s) => s.resume)
  // API 配置存盘后会自动重读（见 useApiSettings）：刚启用的厂商不用重启就能选
  const settings = useApiSettings('pianoRoll')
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

  const streamLength = chat?.messages.reduce((sum, m) => sum + m.content.length, 0) ?? 0
  useEffect(() => {
    const node = scroller.current
    if (!node) return
    if (!chat?.messages.length) node.scrollTop = 0
    else if (pinned.current) node.scrollTop = node.scrollHeight
  }, [chat?.messages.length, streamLength, running, chat?.id])

  return (
    <section className="pr-chat">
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
              {m.name}
            </option>
          ))}
        </select>
        <button type="button" className="btn btn--mini" onClick={newChat} disabled={running} title="开一段新的编曲对话">
          新对话
        </button>
      </div>
      {chats.length > 1 ? (
        <div className="pr-chat__tabs">
          <select value={chat?.id} onChange={(e) => selectChat(e.target.value)} disabled={running} title="之前的编曲对话">
            {chats.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
        </div>
      ) : null}
      {/* data-select-scope：Ctrl+A 只全选这段对话（见 lib/shortcuts/editorCommands.ts 的 edit.selectAll） */}
      <div
        className="agent-thread pr-chat__thread"
        data-select-scope
        ref={scroller}
        onScroll={() => {
          const node = scroller.current
          if (node) pinned.current = node.scrollHeight - node.scrollTop - node.clientHeight < 60
        }}
      >
        {!ready ? <div className="agent-note is-error">⚠ 还没有可用的对话模型：{hint}。去「菜单栏 → API 配置」开一个厂商、填密钥并选模型。手动在卷帘上写不受影响。</div> : null}
        {!chat?.messages.length ? (
          <div className="pr-chat__empty">
            <h3>AI 编曲</h3>
            <p>说你要什么样的音乐，我用卷帘里的轨道和音色把它写出来（和弦、鼓、贝斯、旋律），你可以随时手改、播放、让我接着改。</p>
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
            placeholder={chat?.messages.length ? '说要改什么：「副歌加点弦乐」「鼓换成 lo-fi 的」，Enter 发送' : '例如「写一段 8 小节温暖的钢琴 BGM」'}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault()
                if (ready && !running && draft.trim()) sendDraft()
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
