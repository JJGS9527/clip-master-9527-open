import { useEffect, useMemo, useState } from 'react'

/**
 * 对话流里的公共零件：思考折叠块、工具调用卡、运行状态条。
 *
 * 剪辑对话窗口和动效设计窗口的消息长得一样（同一套流式事件喂出来的），
 * 只有提示词和工具不同。这些零件因此抽出来共用，避免把三百行渲染逻辑抄两份 ——
 * 抄两份的实际后果是以后改一处忘另一处，两个窗口的行为慢慢走偏。
 *
 * 这一层不认识任何 store：数据从 props 进来，所以两个窗口各自的 store 都能用。
 */

/** 两个 store 的消息类型都结构兼容这个形状。 */
export type ThreadMessage = {
  id: string
  role: 'user' | 'assistant' | 'system' | 'tool'
  content: string
  thinking?: string
  toolName?: string
  toolArgs?: string
  toolBrief?: string
  toolOk?: boolean
  toolMs?: number
  streaming?: boolean
}

export type ThreadRunState = {
  running: boolean
  startedAt: number
  round: number
  maxRounds: number
  liveTool: { name: string; partial: string } | null
  answering: boolean
  thinkingNow: boolean
  usage: { inputTokens?: number; outputTokens?: number } | null
  toolRuns: number
  toolFails: number
  /** 临时顶替阶段文字的一句话（请求临时失败、正在退避重试时的「网络抖动，第 N 次重试…」） */
  notice?: string
}

/**
 * 工具入参摘要用哪个键。
 *
 * 同一个工具一轮里可能被调十几次，只印工具名的话界面上是十几行一样的字。
 * 挑一个最有辨识度的参数拼在后面。顺序是「越具体越优先」。
 * 前半段是剪辑窗口的参数名，后半段（layerId / progresses）是动效设计窗口的。
 */
const SUMMARY_KEYS = [
  'name',
  'query',
  'effectId',
  'motionId',
  'stickerId',
  'transitionId',
  'layerId',
  'text',
  'key',
  'clipId',
  'folderName',
  'section',
  'kind',
  'source',
  'edge',
  'encoder',
  'aspect'
]

export function argSummary(raw: string | undefined): string {
  if (!raw) return ''
  let parsed: Record<string, unknown>
  try {
    parsed = JSON.parse(raw) as Record<string, unknown>
  } catch {
    return ''
  }
  if (!parsed || typeof parsed !== 'object') return ''
  for (const key of SUMMARY_KEYS) {
    const value = parsed[key]
    if (value === undefined || value === null || value === '') continue
    let text = typeof value === 'object' ? JSON.stringify(value) : String(value)
    // clipId 是 uuid，只留前 8 位够辨认了
    if (key === 'clipId') text = text.slice(0, 8)
    if (text.length > 28) text = `${text.slice(0, 26)}…`
    return text
  }
  // 没有具名参数就报个数量（batch_edit 的 ops、render_motion_doc 的 progresses）
  for (const key of ['ops', 'ranges', 'steps', 'points', 'timesSec', 'ratios', 'assetIds', 'progresses']) {
    const value = parsed[key]
    if (Array.isArray(value)) return `${value.length} 项`
  }
  // write_motion_doc 的入参是整份文档，报它的名字比报「1 项」有用
  const doc = parsed.doc
  if (doc && typeof doc === 'object' && 'name' in doc) return String((doc as { name?: unknown }).name ?? '')
  return ''
}

export function elapsedText(startedAt: number, now: number): string {
  if (!startedAt) return ''
  return `${Math.max(0, (now - startedAt) / 1000).toFixed(1)}s`
}

/** 折叠的思考过程。默认收起 —— 展开着会把真正的回复挤下去。 */
export function ThinkingBlock({ text, live }: { text: string; live: boolean }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="agent-think">
      <button type="button" className="agent-think__toggle" onClick={() => setOpen((value) => !value)}>
        <i className={open ? 'is-open' : ''}>▸</i>
        思考过程
        {live ? <em>正在思考…</em> : <em>{text.length} 字</em>}
      </button>
      {open ? <pre className="agent-think__body">{text}</pre> : null}
    </div>
  )
}

/**
 * 工具返回里的「试听音频」：[{ label, path }]（clone_voice 的整理后参考音频和各模型试合成）。
 * 有就在工具行下面直接给播放器，用户不用去翻文件夹。
 */
function audioPlayersOf(content: string): Array<{ label: string; path: string }> {
  if (!content.includes('试听音频')) return []
  try {
    const value = JSON.parse(content) as { 试听音频?: unknown }
    if (!Array.isArray(value.试听音频)) return []
    return value.试听音频
      .filter((item): item is { label: string; path: string } => Boolean(item) && typeof (item as { path?: unknown }).path === 'string')
      .slice(0, 12)
      .map((item) => ({ label: String(item.label || '试听'), path: item.path }))
  } catch {
    return []
  }
}

/** 试听文件都在软件自己的目录里（音色库、配音缓存），kb-media 本来就能读，不用另外放行 */
function AudioPlayers({ items }: { items: Array<{ label: string; path: string }> }) {
  return (
    <div className="agent-tool__audio">
      {items.map((item) => (
        <label key={item.path} title={item.path}>
          <span>{item.label}</span>
          <audio controls preload="none" src={window.desktop.toMediaUrl(item.path)} />
        </label>
      ))}
    </div>
  )
}

export function ToolRow({ message }: { message: ThreadMessage }) {
  const [open, setOpen] = useState(false)
  const players = useMemo(() => audioPlayersOf(message.content), [message.content])
  const summary = argSummary(message.toolArgs)
  const ok = message.toolOk !== false
  // 平时只显示一句话结果；展开才看完整返回（转写、时间线快照、文档全文能有几千字）
  const brief = message.toolBrief?.trim() || message.content.slice(0, 160)
  const expandable = message.content.length > brief.length
  return (
    <div className={`agent-tool${ok ? '' : ' is-bad'}`}>
      <span className="agent-tool__dot" />
      <div className="agent-tool__body">
        <button
          type="button"
          className="agent-tool__head"
          onClick={() => expandable && setOpen((value) => !value)}
          title={expandable ? '点开看完整返回' : undefined}
        >
          <code>{message.toolName}</code>
          {summary ? <em>· {summary}</em> : null}
          {typeof message.toolMs === 'number' && message.toolMs > 400 ? <i>{message.toolMs}ms</i> : null}
          {expandable ? <b>{open ? '收起' : '详情'}</b> : null}
        </button>
        {brief ? <p className={open ? 'is-open' : ''}>{open ? message.content : brief}</p> : null}
        {players.length ? <AudioPlayers items={players} /> : null}
      </div>
    </div>
  )
}

/** 运行状态条（第几轮、在调什么工具、已耗时、停止按钮）。 */
export function RunStatusBar({ run, onStop }: { run: ThreadRunState; onStop: () => void }) {
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    if (!run.running) return
    const id = window.setInterval(() => setNow(Date.now()), 100)
    return () => window.clearInterval(id)
  }, [run.running])

  if (!run.running) return null
  // 重试提示优先：等退避的那几秒里没有任何输出，不说一声看起来就是卡住了
  const phase = run.notice
    ? run.notice
    : run.liveTool
      ? run.liveTool.name
      : run.answering
        ? '正在回答…'
        : run.thinkingNow
          ? '思考中…'
          : '正在处理…'
  const toolPhase = Boolean(run.liveTool) && !run.notice
  return (
    <div className="agent-run">
      <span className="agent-run__pulse" />
      <div className="agent-run__body">
        <strong>{toolPhase ? <code>{phase}</code> : phase}</strong>
        {toolPhase && run.liveTool?.partial ? <pre>{run.liveTool.partial}</pre> : null}
        <em>
          第 {run.round}/{run.maxRounds} 轮
          {run.toolRuns ? ` · 已调 ${run.toolRuns} 次工具` : ''}
          {run.toolFails ? ` · 失败 ${run.toolFails}` : ''}
          {run.usage?.inputTokens ? ` · 上下文 ${Math.round(run.usage.inputTokens / 1000)}k` : ''}
        </em>
      </div>
      <span className="agent-run__timer">{elapsedText(run.startedAt, now)}</span>
      <button type="button" className="btn agent-run__stop" onClick={onStop}>
        停止
      </button>
    </div>
  )
}
