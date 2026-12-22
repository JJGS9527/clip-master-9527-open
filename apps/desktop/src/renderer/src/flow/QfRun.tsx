/**
 * 快捷工作流窗口下方：输入（素材库一级文件夹 / 文字 / 视频链接）→ 拆成任务（任务表可以改名、贴文稿、取消勾选）→ 开始；
 * 跑起来后是进度表（任务 × 节点）和审核点（改文稿、写意见重做、确认继续）。
 */
import { useEffect, useState, type ReactElement } from 'react'
import { NODE_SPECS, type QfAction, type QfFlow, type QfInputSource, type QfTaskInput, type QfWindowState } from '../../../shared/quickFlow'

const SOURCE_LABEL: Record<QfInputSource, string> = { folders: '素材库文件夹（一级文件夹出一条成片）', text: '文字（用一行 --- 分隔，一段一条）', links: '视频链接（一行一条）' }
const STATUS: Record<string, string> = { pending: '等着', running: '正在做', done: '完成', failed: '失败', waiting: '等你确认', skipped: '跳过', stopped: '停了' }

export function QfRun(props: { state: QfWindowState; flow: QfFlow; problems: string[]; running: boolean; act: (a: QfAction) => void }): ReactElement {
  const { state, flow, act } = props
  const [source, setSource] = useState<QfInputSource>(flow.sources[0] ?? 'folders')
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [text, setText] = useState('')
  const [links, setLinks] = useState('')
  const [tasks, setTasks] = useState<QfTaskInput[]>([])
  const [reviewText, setReviewText] = useState('')
  const [redo, setRedo] = useState('')
  useEffect(() => setSource(flow.sources[0] ?? 'folders'), [flow.id, flow.sources])
  useEffect(() => {
    if (state.draft && state.draft.flowId === flow.id) setTasks(state.draft.tasks)
    else setTasks([])
  }, [state.draft, flow.id])
  const batch = state.batch
  const waitingTask = batch?.tasks.find((t) => t.status === 'waiting')
  const waitingNode = waitingTask ? batch?.flow.nodes.find((n) => waitingTask.steps[n.id]?.status === 'waiting') : undefined
  useEffect(() => {
    setReviewText(waitingTask?.ctx.review?.text ?? '')
    setRedo('')
  }, [waitingTask?.id, waitingNode?.id, waitingTask?.ctx.review?.text])

  const needsText = flow.nodes.some((n) => n.enabled && (n.kind === 'script' || n.kind === 'cleanup'))
  const busy = Boolean(batch && batch.status !== 'done' && batch.status !== 'stopped')

  if (batch) {
    const order = batch.tasks
    const nodes = batch.flow.nodes.filter((n) => n.enabled)
    const done = order.filter((t) => t.status === 'done').length
    const failed = order.filter((t) => t.status === 'failed').length
    return (
      <div>
        <div className="qf-row">
          <strong>
            这一批：「{batch.flow.name}」{order.length} 条 · 完成 {done}
            {failed ? ` · 失败 ${failed}` : ''} · {batch.status === 'running' ? '正在跑' : batch.status === 'pausing' ? '这一步做完就停' : batch.status === 'paused' ? '已暂停' : batch.status === 'done' ? '跑完了' : '停了'}
          </strong>
          {batch.status === 'running' ? <button type="button" onClick={() => act({ kind: 'pause' })}>暂停</button> : null}
          {batch.status === 'paused' ? <button type="button" className="primary" onClick={() => act({ kind: 'resume' })}>继续</button> : null}
          {busy ? <button type="button" className="danger" onClick={() => act({ kind: 'stop' })}>停止</button> : null}
          {failed && !props.running ? <button type="button" onClick={() => act({ kind: 'retryFailed' })}>重跑失败的</button> : null}
          {!props.running ? <button type="button" onClick={() => act({ kind: 'clearBatch' })}>清掉这一批，开新的</button> : null}
        </div>
        {waitingTask && waitingNode ? (
          <div className="qf-review">
            <strong>
              「{waitingTask.name}」做完「{NODE_SPECS[waitingNode.kind].label}」，等你确认
            </strong>
            <div className="muted">{waitingTask.steps[waitingNode.id]?.message}</div>
            {waitingNode.kind === 'script' || waitingNode.kind === 'article' ? (
              <>
                <div className="muted" style={{ marginTop: 6 }}>可以直接改下面的文字，确认后按改过的往下做：</div>
                <textarea value={reviewText} onChange={(e) => setReviewText(e.target.value)} />
              </>
            ) : waitingTask.ctx.review?.text ? (
              <pre style={{ whiteSpace: 'pre-wrap', maxHeight: 160, overflow: 'auto' }}>{waitingTask.ctx.review.text}</pre>
            ) : null}
            {waitingTask.ctx.review?.images?.length ? (
              <div>
                {waitingTask.ctx.review.images.map((src, i) => (
                  <img key={i} src={src} alt="" />
                ))}
              </div>
            ) : null}
            <div className="qf-row" style={{ marginTop: 6 }}>
              <button type="button" onClick={() => act({ kind: 'reveal', taskId: waitingTask.id })}>到主窗口看这条时间线</button>
              <input type="text" placeholder="不满意？写一句意见让这一步重做" value={redo} onChange={(e) => setRedo(e.target.value)} style={{ maxWidth: 420 }} />
              <button type="button" disabled={!redo.trim()} onClick={() => act({ kind: 'confirm', taskId: waitingTask.id, nodeId: waitingNode.id, redo })}>
                按意见重做
              </button>
              <button
                type="button"
                className="primary"
                onClick={() => act({ kind: 'confirm', taskId: waitingTask.id, nodeId: waitingNode.id, ...(waitingNode.kind === 'script' || waitingNode.kind === 'article' ? { text: reviewText } : {}) })}
              >
                确认，继续
              </button>
            </div>
          </div>
        ) : null}
        <table className="qf-table">
          <thead>
            <tr>
              <th>任务</th>
              <th>进度（{nodes.map((n) => NODE_SPECS[n.kind].label).join(' → ')}）</th>
              <th>现在</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {order.map((t) => {
              const cur = nodes.find((n) => ['running', 'waiting', 'failed'].includes(t.steps[n.id]?.status ?? ''))
              return (
                <tr key={t.id}>
                  <td>{t.name}</td>
                  <td>
                    {nodes.map((n) => (
                      <span key={n.id} className={`qf-cell ${t.steps[n.id]?.status ?? 'pending'}`} title={`${NODE_SPECS[n.kind].label}：${STATUS[t.steps[n.id]?.status ?? 'pending']}${t.steps[n.id]?.message ? ` · ${t.steps[n.id]?.message}` : ''}`} />
                    ))}
                  </td>
                  <td>
                    {STATUS[t.status]}
                    {cur ? ` · ${NODE_SPECS[cur.kind].label}` : ''}
                    {t.error ? <div style={{ color: 'var(--danger)' }}>{t.error}</div> : null}
                    {t.ctx.exportPath ? <div className="muted">{t.ctx.exportPath}</div> : null}
                    {t.ctx.articleDir ? <div className="muted">文章：{t.ctx.articleDir}</div> : null}
                  </td>
                  <td>{t.ctx.timelineId ? <button type="button" onClick={() => act({ kind: 'reveal', taskId: t.id })}>看时间线</button> : null}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    )
  }

  const plan = (): void =>
    act({ kind: 'plan', flowId: flow.id, source, ...(source === 'folders' ? { folderIds: [...picked] } : {}), ...(source === 'text' ? { text } : {}), ...(source === 'links' ? { links } : {}) })
  const setTask = (id: string, patch: Partial<QfTaskInput>): void => setTasks((list) => list.map((t) => (t.id === id ? { ...t, ...patch } : t)))
  const draft = state.draft && state.draft.flowId === flow.id ? state.draft : null

  return (
    <div>
      <div className="qf-row">
        <strong>输入</strong>
        {flow.sources.map((s) => (
          <label key={s}>
            <input type="radio" checked={source === s} onChange={() => setSource(s)} /> {SOURCE_LABEL[s]}
          </label>
        ))}
      </div>
      {source === 'folders' ? (
        <div className="qf-folders">
          {state.folders.length ? null : <span className="muted">素材库里还没有文件夹：在主窗口素材页建文件夹（或「导入文件夹」），每个一级文件夹放一条片子的素材</span>}
          {state.folders.map((f) => (
            <label key={f.id}>
              <input
                type="checkbox"
                checked={picked.has(f.id)}
                onChange={(e) => {
                  const next = new Set(picked)
                  if (e.target.checked) next.add(f.id)
                  else next.delete(f.id)
                  setPicked(next)
                }}
              />{' '}
              {f.name} <span className="muted">（视频 {f.videos} · 音频 {f.audios} · 图片 {f.images}）</span>
            </label>
          ))}
          {state.folders.length ? <span className="muted">一个都不勾 = 全部</span> : null}
        </div>
      ) : source === 'text' ? (
        <textarea placeholder={'第一条的标题\n第一条的文稿或选题…\n---\n第二条的标题\n第二条…'} value={text} onChange={(e) => setText(e.target.value)} style={{ minHeight: 110 }} />
      ) : (
        <textarea placeholder={'https://www.bilibili.com/video/…\nhttps://www.youtube.com/watch?v=…'} value={links} onChange={(e) => setLinks(e.target.value)} />
      )}
      <div className="qf-row" style={{ marginTop: 6 }}>
        <button type="button" onClick={plan}>拆成任务</button>
        {draft ? (
          <button type="button" className="primary" disabled={props.problems.length > 0 || !tasks.some((t) => t.enabled)} onClick={() => act({ kind: 'start', flowId: flow.id, tasks })}>
            开始（{tasks.filter((t) => t.enabled).length} 条）
          </button>
        ) : null}
        {props.problems.length ? <span style={{ color: 'var(--warn)' }}>工作流有问题，先改好再开始</span> : null}
      </div>
      {draft ? (
        <>
          <ul className="muted" style={{ margin: '6px 0' }}>
            {draft.estimate.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
          <table className="qf-table">
            <thead>
              <tr>
                <th>跑</th>
                <th>任务名（成片文件名）</th>
                {needsText ? <th>文稿 / 选题（素材库放不进文档，贴在这里）</th> : null}
                <th>认出来的素材</th>
              </tr>
            </thead>
            <tbody>
              {tasks.map((t) => (
                <tr key={t.id}>
                  <td>
                    <input type="checkbox" checked={t.enabled} onChange={(e) => setTask(t.id, { enabled: e.target.checked })} />
                  </td>
                  <td style={{ width: 200 }}>
                    <input type="text" value={t.name} onChange={(e) => setTask(t.id, { name: e.target.value })} />
                    {t.link ? <div className="muted">{t.link}</div> : null}
                  </td>
                  {needsText ? (
                    <td>
                      <textarea value={t.text ?? ''} onChange={(e) => setTask(t.id, { text: e.target.value })} placeholder="成稿直接配音；只写选题就让 AI 写" />
                    </td>
                  ) : null}
                  <td className="muted" style={{ width: 260 }}>
                    {t.roles.main ? '有主素材 ' : ''}
                    {t.roles.person ? '有人物画面 ' : ''}
                    {t.roles.music ? '有配乐 ' : ''}
                    {t.roles.broll.length ? `B-roll ${t.roles.broll.length} 个` : ''}
                    {t.notes.map((n) => (
                      <div key={n} style={{ color: 'var(--warn)' }}>
                        {n}
                      </div>
                    ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      ) : null}
    </div>
  )
}
