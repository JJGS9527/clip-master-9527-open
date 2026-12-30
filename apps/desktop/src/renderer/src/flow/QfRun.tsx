import { useEffect, useState, type ReactElement } from 'react'
import { NODE_SPECS, type QfAction, type QfBatch, type QfFlow, type QfInputSource, type QfWindowState } from '../../../shared/quickFlow'
import { Icon } from './FlowIcon'

type Send = (action: QfAction) => void
const labels = { folders: '素材文件夹', text: '文稿或选题', links: '视频链接' }
export function SourcePlanner({ flow, state, act, close }: { flow: QfFlow; state: QfWindowState; act: Send; close: () => void }): ReactElement {
  const [source,setSource] = useState<QfInputSource>(flow.sources[0])
  const [picked,setPicked] = useState<string[]>([])
  const [text,setText] = useState('')
  const [links,setLinks] = useState('')
  const plan = () => {
    act({ kind:'plan',flowId:flow.id,source,folderIds:picked,text,links })
    close()
  }
  return <>
    <div className="qf-row">{flow.sources.map(s=>
      <button type="button" key={s} className={source===s?'selected':''} onClick={()=>setSource(s)}>{labels[s]}</button>)}</div>
    {source==='folders' ? <>
      <p className="muted">每个文件夹生成一行，按时长和人声选择主素材，其余画面可用于补镜头。</p>
      <div className="wf-files">
        {state.folders.length ? state.folders.map(f=>
          <label key={f.id}><input type="checkbox" checked={picked.includes(f.id)}
            onChange={e=>setPicked(e.target.checked?[...picked,f.id]:picked.filter(id=>id!==f.id))}/>
            <Icon name="open"/><span>{f.name}</span><small>{f.videos} 视频 · {f.audios} 音频 · {f.images} 图片</small>
          </label>) : <p className="muted">素材库还没有文件夹。也可从“选择视频”直接添加。</p>}
      </div>
      <button type="button" disabled={!state.folders.length} onClick={()=>setPicked(picked.length===state.folders.length?[]:state.folders.map(f=>f.id))}>
        {picked.length===state.folders.length?'取消全选':'全选'}</button>
    </> : source==='text' ? <>
      <p className="muted">每段首行写标题，多段之间用独占一行的 --- 分隔。</p>
      <textarea rows={10} placeholder={'标题一\n第一条文稿…\n---\n标题二\n第二条文稿…'} value={text} onChange={e=>setText(e.target.value)}/>
    </> : <>
      <p className="muted">每行粘贴一个视频链接，每个链接单独生成一条流程。</p>
      <textarea rows={8} value={links} onChange={e=>setLinks(e.target.value)} />
    </>}
    <div className="wf-actions">
      <button type="button" className="primary" disabled={source==='folders'?!picked.length:!(source==='text'?text:links).trim()} onClick={plan}>添加到列表</button>
    </div>
  </>
}

export function QfRun({ batch, act, again }: { batch: QfBatch; act: Send; again: () => void }): ReactElement {
  const [reviewText,setReviewText] = useState('')
  const [redo,setRedo] = useState('')
  const waitingTask = batch.tasks.find(t=>t.status==='waiting')
  const waitingNode = waitingTask && (waitingTask.flow??batch.flow).nodes.find(n=>waitingTask.steps[n.id]?.status==='waiting')
  useEffect(()=>{
    setReviewText(waitingTask?.ctx.review?.text ?? '')
    setRedo('')
  },[waitingTask?.id,waitingNode?.id,waitingTask?.ctx.review?.text])
  const busy = batch.status!=='done' && batch.status!=='stopped'
  const done = batch.tasks.filter(t=>t.status==='done').length
  const failed = batch.tasks.filter(t=>t.status==='failed').length
  return <div className="wf-progress">
    <div className="qf-row">
      <strong>{{running: '运行中',pausing:'即将暂停',paused:'已暂停',done:'本批已结束',stopped:'已停止'}[batch.status]}</strong>
      <progress max={batch.tasks.length} value={done} />
      <span>已完成 {done} / {batch.tasks.length}</span>
      {failed>0&&<span className="wf-error">{failed} 条失败</span>}
      <div className="wf-space"/>
      {batch.status==='running'&&<button type="button" onClick={()=>act({kind:'pause'})}>暂停</button>}
      {batch.status==='paused'&&<button type="button" className="primary" onClick={()=>act({kind:'resume'})}>继续运行</button>}
      {busy ? <button type="button" className="danger" onClick={()=>act({kind:'stop'})}>停止本批</button> : <>
        {(failed>0||batch.status==='stopped')&&<button type="button" onClick={()=>act({kind:'retryFailed'})}>重跑未完成项</button>}
        <button type="button" onClick={again}>沿用配置</button>
        <button type="button" className="primary" onClick={()=>act({kind:'clearBatch'})}><Icon name="add"/>新建一批</button>
      </>}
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

  </div>
}
