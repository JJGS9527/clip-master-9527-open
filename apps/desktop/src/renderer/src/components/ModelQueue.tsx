import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { InferenceJob, InferenceState } from '../../../shared/inference'
import './ModelQueue.css'

const size = (n: number) => n >= 1024 ? (n / 1024).toFixed(1) + ' GB' : n + ' MB'

export function ModelQueue() {
  const [state, setState] = useState<InferenceState>({ waiting: [], running: [] })
  const [anchor, setAnchor] = useState<{ right: number; top: number }>()
  const [notice, setNotice] = useState('')
  const button = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const { waiting, running, resources } = state
  const count = running.length + waiting.length
  useEffect(() => {
    if (!window.desktop?.onInferenceChanged) return
    let received = false
    const dispose = window.desktop.onInferenceChanged(next => {
      received = true
      setState(next)
    })
    void window.desktop.inferenceSnapshot().then(next => {
      if (!received) setState(next)
    }).catch(() => undefined)
    return () => { received = true; dispose() }
  }, [])
  useEffect(() => {
    if (!anchor) return
    function close() { setAnchor(undefined) }
    function away(event: PointerEvent) {
      const node = event.target as Node
      if (!panel.current?.contains(node) && !button.current?.contains(node)) close()
    }
    function key(event: KeyboardEvent) {
      if (event.key === 'Escape') { event.stopPropagation(); close(); button.current?.focus() }
    }
    window.addEventListener('pointerdown', away, true)
    window.addEventListener('keydown', key, true)
    window.addEventListener('resize', close)
    return () => {
      window.removeEventListener('pointerdown', away, true)
      window.removeEventListener('keydown', key, true)
      window.removeEventListener('resize', close)
    }
  }, [anchor])

  if (!anchor && !count) return null
  async function cancel(job: InferenceJob) {
    try {
      const ok = await window.desktop.cancelWaitingModel(job.id)
      setNotice(ok ? job.name + '已取消' : '任务已开始或已结束')
    } catch { setNotice('没能取消，请重试') }
  }
  function row(job: InferenceJob) {
    return <li key={job.id}>
      <div>
        <b>{job.name}</b>
        {job.detail && <span className="model-job-title" title={job.detail}>{job.detail}</span>}
        <small>预计内存 {size(job.ramMiB)}{job.vramMiB > 0 ? ' · 显存 ' + size(job.vramMiB) : ' · CPU'}</small>
        {job.waitingFor && <small className="model-job-reason">{job.waitingFor}</small>}
      </div>
      {job.started ? <span className="model-job-active">运行中</span> :
        <button type="button" aria-label={'取消排队 ' + job.name} onClick={() => void cancel(job)}>取消排队</button>}
    </li>
  }
  return <>
    <button type="button" ref={button} className="model-queue-toggle" title="查看本地模型排队和内存使用"
      aria-expanded={!!anchor} onClick={e => {
        const rect = e.currentTarget.getBoundingClientRect()
        setNotice('')
        setAnchor(anchor ? undefined : { right: Math.max(8, Math.min(innerWidth - 378, innerWidth - rect.right)), top: rect.bottom + 5 })
      }}>
      <i />本地任务 {running.length}{waiting.length > 0 && <em>排队 {waiting.length}</em>}
    </button>
    {anchor && createPortal(<div ref={panel} className="model-queue-panel" role="dialog" aria-label="本地模型任务"
      style={{ ...anchor, maxHeight: Math.max(120, innerHeight - anchor.top - 12) }}>
      <div className="model-queue-heading"><b>本地模型任务</b><button type="button" aria-label="关闭任务列表" onClick={() => setAnchor(undefined)}>×</button></div>
      {resources && <div className="model-resources">
        <span>可用内存 {size(resources.ram.free)} / {size(resources.ram.total)}</span>
        {resources.gpus.map(g => <span key={g.index}>GPU {g.index} 可用显存 {size(g.free)} / {size(g.total)}</span>)}
        {!resources.gpus.length && <span>无法读取显存，GPU 任务依次运行</span>}
      </div>}
      <ul>{running.map(row)}{waiting.map(row)}</ul>
      {notice && <small role="status">{notice}</small>}
      {!count && <span>当前没有运行中的任务</span>}
    </div>, document.body)}
  </>
}
