import { ModelQueue } from '../components/ModelQueue'
import { useCallback, useEffect, useRef, useState, type ReactElement } from 'react'
import { flushSync } from 'react-dom'
import { sanitizeFlow, type QfAction, type QfFlow, type QfNodeKind, type QfTaskInput, type QfWindowState } from '../../../shared/quickFlow'
import { changeVoice, MAX_FLOW_ROWS, rowId, rowProblems, taskForVideo } from '../../../shared/quickFlowRows'
import { Icon } from './FlowIcon'
import { FlowLine } from './FlowLine'
import { FlowEditor } from './FlowEditor'
import { QfRun, SourcePlanner } from './QfRun'
import { Player, type Playback } from './ResultCell'

type Panel = { mode: 'videos' | 'sources' | 'templates' } | { mode: 'edit'; id: string; node?: string }

function Videos({ state, add }: { state: QfWindowState; add: (ids: string[]) => void }): ReactElement {
  const [picked,setPicked]=useState<string[]>([])
  const [query,setQuery]=useState('')
  const shown=(state.media??[]).filter(asset=>asset.name.toLowerCase().includes(query.trim().toLowerCase()))
  return <>
    <div className="wf-filter"><Icon name="search" size={18}/><input type="search" autoFocus placeholder="搜索工程里的视频或音频" value={query} onChange={e=>setQuery(e.target.value)}/></div>
    <div className="wf-files">
      {shown.map(m=><label key={m.id} title={m.name}>
        <input type="checkbox" checked={picked.includes(m.id)} onChange={e=>setPicked(e.target.checked?[...picked,m.id]:picked.filter(id=>id!==m.id))}/>
        <Icon name={m.kind==='audio'?'transcribe':'input'}/><span>{m.name}</span><small>{m.hasAudio?'':'无音轨 · '}{(m.durationSec||0).toFixed(1)} 秒</small>
      </label>)}
      {!shown.length&&<p className="muted">{query?'没有匹配的素材':'工程里还没有视频。使用“导入视频”从本机选择文件。'}</p>}
    </div>
    <div className="wf-actions">
      <button type="button" disabled={!shown.length} onClick={()=>setPicked([...new Set([...picked,...shown.map(m=>m.id)])])}>全选当前结果</button>
      <button type="button" disabled={!picked.length} onClick={()=>setPicked([])}>清空选择</button>
      <div className="wf-space"/>
      <button type="button" className="primary" disabled={!picked.length} onClick={()=>add(picked)}>添加 {picked.length} 条工作流</button>
    </div>
  </>
}

function Templates({ state, use, act, notify }: { state: QfWindowState; use: (f:QfFlow) => void; act: (a:QfAction)=>void; notify:(text:string)=>void }): ReactElement {
  function download(f:QfFlow) {
    const a=document.createElement('a')
    a.href=URL.createObjectURL(new Blob([JSON.stringify(f,null,2)],{type:'application/json'}))
    a.download=f.name+'.quickflow.json'
    a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),1000)
  }
  async function load(file:File) {
    try {
      const raw=sanitizeFlow({...JSON.parse(await file.text()), id:'my-'+rowId()})
      if(!raw) throw Error('节点或参数格式无效')
      act({kind:'saveFlow',flow:raw})
    } catch (e) { notify('模板导入失败，'+String(e)) }
  }
  return <>
    <div className="wf-template-list">
      {state.flows.map(f=><div key={f.id}>
        <div><strong>{f.name}</strong><small>{f.desc}</small></div>
        <button type="button" onClick={()=>use(f)}>使用</button>
        <button type="button" onClick={()=>download(f)}>导出</button>
        {!f.builtin&&<button type="button" className="danger" onClick={()=>act({kind:'deleteFlow',flowId:f.id})}>删除</button>}
      </div>)}
    </div>
    <label className="wf-import">导入模板<input type="file" accept=".json" hidden onChange={e=>{if(e.target.files?.[0])void load(e.target.files[0])}}/></label>
  </>
}

export function QuickFlowApp(): ReactElement {
  const [state,setState]=useState<QfWindowState|null>(null)
  const [rows,setRows]=useState<QfTaskInput[]>([])
  const [template,setTemplate]=useState('qf-talk')
  const [panel,setPanel]=useState<Panel|null>(null)
  const [preview,setPreview]=useState<Playback|null>(null)
  const [message,notify]=useState('')
  const [starting,setStarting]=useState(false)
  const session=useRef<{epoch?:number;request?:string}|undefined>(undefined)
  const lastRemoved=useRef<{index:number;row:QfTaskInput}|null>(null)
  const [canUndo,setCanUndo]=useState(false)
  const close=useCallback(()=>{
    if(document.fullscreenElement)void document.exitFullscreen().catch(()=>undefined)
    setPreview(null)
  },[])
  function play(item:Playback,fullscreen:boolean) {
    flushSync(()=>setPreview(item))
    if(fullscreen)void document.querySelector<HTMLElement>('.wf-player')?.requestFullscreen().catch(()=>notify('请使用播放器的全屏按钮'))
  }
  useEffect(()=>{
    let alive=true,received=false
    function sync(next:QfWindowState) {
      if(!alive)return
      const reset=!session.current || session.current.epoch!==next.projectEpoch
      if(reset || (next.draft?.requestId && next.draft.requestId!==session.current?.request)){
        setRows(next.draft?.tasks ?? [])
        setPanel(null)
        lastRemoved.current=null
        setCanUndo(false)
        if(reset) setPreview(null)
      }
      session.current={epoch:next.projectEpoch,request:next.draft?.requestId}
      if(next.batch || next.message) setStarting(false)
      setState(next)
    }
    const off=window.desktop.onQuickFlowState(s=>{received=true;sync(s)})
    void window.desktop.quickFlowState().then(s=>{if(!received&&s)sync(s)})
    return ()=>{alive=false;off()}
  },[])
  useEffect(()=>{
    if(!panel)return
    const escape=(e:KeyboardEvent)=>{if(e.key==='Escape')setPanel(null)}
    document.addEventListener('keydown',escape)
    return ()=>document.removeEventListener('keydown',escape)
  },[panel])
  useEffect(()=>{
    if(!message)return
    const t=setTimeout(()=>notify(''),4500)
    return ()=>clearTimeout(t)
  },[message])
  const flow=state?.flows.find(f=>f.id===template)??state?.flows[0]
  if(!state||!flow)return <div className="qf-off">正在连接剪辑窗口…</div>
  if(!state.enabled)return <div className="qf-off">请在主窗口的「设置 → 实验功能」中开启快捷工作流。</div>
  const current=state
  const base=flow
  const batch=state.batch
  const list:QfTaskInput[]=batch?.tasks??rows
  const definition=(row:QfTaskInput)=>row.flow??batch?.flow??base
  const selected=panel?.mode==='edit'?list.find(r=>r.id===panel.id):null
  const errors=list.map(r=>batch?[]:rowProblems(definition(r),r,current.media))
  const invalid=list.findIndex((r,i)=>r.enabled&&errors[i].length)
  const enabled=list.filter(t=>t.enabled).length
  const act=(action:QfAction)=>{
    void window.desktop.quickFlowAct(action).then(ok=>{
      if(!ok){setStarting(false);notify('操作未发送，请检查节点和素材后再试')}
    }).catch(error=>{setStarting(false);notify('连接失败，'+String(error))})
  }
  const update=(next:QfTaskInput[])=>{
    if(next.length>MAX_FLOW_ROWS){notify('每批最多 '+MAX_FLOW_ROWS+' 条，请分批添加');return}
    setRows(next)
    act({kind:'editRows',tasks:next,flowId:base.id,projectEpoch:current.projectEpoch})
  }
  function patch(id:string,value:Partial<QfTaskInput>) {
    if(batch)return
    update(rows.map(r=>r.id===id?{...r,...value}:r))
  }
  function add(items: QfTaskInput[]) {
    if(rows.length+items.length>MAX_FLOW_ROWS){notify('每批最多 '+MAX_FLOW_ROWS+' 条，请分批添加');return}
    update([...rows,...items])
    setPanel(null)
  }
  function share(kind:QfNodeKind) {
    if (!selected||batch)return
    const setting=definition(selected).nodes.find(n=>n.kind===kind)
    let count=0
    update(rows.map(r=>{
      if(!r.enabled||r.id===selected.id)return r
      let next=definition(r)
      if(kind==='voice') {
        if(next.scenario==='talk')next=changeVoice(next,!!setting?.enabled)
        else if(!setting?.enabled)return r
      }
      if(!next.nodes.some(n=>n.kind===kind))return r
      count++
      return {...r,flow:{...next,nodes:next.nodes.map(n=>n.kind===kind&&setting?{...structuredClone(setting),id:n.id}:n)}}
    }))
    notify('已应用到 '+count+' 条其他工作流')
  }
  const start=()=>{
    if(invalid>=0){setPanel({mode:'edit',id:list[invalid].id});return}
    setStarting(true)
    act({kind:'start',flowId:base.id,tasks:rows,projectEpoch:current.projectEpoch})
  }
  function clear(reuse=false) {
    act({kind:'clearBatch'})
    update(reuse ? list.map(({name,roles,flow,text,link,folderId,notes})=>({
      name,roles,flow,text,link,folderId,notes,id:rowId(),enabled:true
    })):[])
    lastRemoved.current=null; setCanUndo(false)
    setPanel(null)
  }
  return <div className="wf">
    <header className="wf-top">
      <div className="wf-brand"><Icon name="board" size={23}/></div>
      <h1>快捷工作流</h1>
      <span className="wf-badge">实验功能</span>
      <span className="wf-model" title={state.model}>{state.model}</span>
      <ModelQueue />
      {!batch&&<>
        <button type="button" onClick={()=>setPanel({mode:'templates'})}><Icon name="layers"/>管理模板</button>
        <button type="button" className="primary wf-go" disabled={!enabled||starting} onClick={start}>
          <Icon name={invalid>=0?'warn':'preview'}/>{invalid>=0?'检查设置':starting?'正在启动':'开始运行'}{enabled>0&&<b>{enabled}</b>}
        </button>
      </>}
    </header>
    {batch ? <QfRun batch={batch} again={()=>clear(true)} act={action=>action.kind==='clearBatch'?clear():act(action)}/> :
      <section className="wf-bar">
        <label>新行模板<select value={base.id} onChange={e=>setTemplate(e.target.value)} aria-label="新行模板">
          {state.flows.map(f=><option key={f.id} value={f.id}>{f.name}</option>)}
        </select></label>
        <button type="button" onClick={()=>act({kind:'importVideos',flowId:base.id})}><Icon name="open"/>导入视频</button>
        <button type="button" onClick={()=>setPanel({mode:'videos'})}><Icon name="input"/>选择素材</button>
        <button type="button" onClick={()=>setPanel({mode:'sources'})}><Icon name="folder"/>批量添加</button>
        <div className="wf-space"/>
        {canUndo&&<button type="button" title="撤销移除" onClick={()=>{
          const removed=lastRemoved.current
          if(removed) {const next=[...rows];next.splice(removed.index,0,removed.row);update(next)}
          lastRemoved.current=null;setCanUndo(false)
        }}><Icon name="undo"/>撤销</button>}
        <button type="button" className="wf-new" onClick={()=>{
          const row=taskForVideo(base);add([row]);setPanel({mode:'edit',id:row.id})
        }}><Icon name="add"/>新建一行</button>
      </section>}
    <main className="wf-canvas">
      <div className="wf-table-head">
        <label>{!batch&&<input type="checkbox" aria-label="全选" checked={enabled===list.length && enabled>0} disabled={!list.length}
          onChange={e=>update(rows.map(r=>({...r,enabled:e.target.checked})))}/>}任务与素材</label>
        <div>剪辑步骤 <span>点击节点查看{batch?'进度':'或修改设置'}</span></div>
        <div>输出</div>
      </div>
      {list.map((r,i)=><FlowLine key={r.id} row={r} index={i} flow={definition(r)} state={state} task={batch?.tasks[i]}
        problems={errors[i]} active={selected?.id===r.id} choose={node=>setPanel({mode:'edit',id:r.id,node})}
        patch={p=>patch(r.id,p)} play={play} reveal={()=>act({kind:'reveal',taskId:r.id})}
        duplicate={()=>{
          const copy={...structuredClone(r),id:rowId(),name:(r.name.slice(0,54)+' 副本'),enabled:true}
          const next=[...rows];next.splice(i+1,0,copy);update(next)
        }}
        remove={()=>{lastRemoved.current={row:r,index:i};setCanUndo(true);update(rows.filter(t=>t.id!==r.id))}}/>)}
      {!list.length&&<div className="wf-empty">
        <div className="wf-demo" aria-hidden="true"><Icon name="input" size={24}/><Icon name="next"/><Icon name="cleanup" size={24}/><Icon name="next"/><Icon name="style" size={24}/><Icon name="next"/><Icon name="preview" size={24}/></div>
        <h2>每条视频，独立一行</h2>
        <p>选择多个视频，分别设置剪辑风格与配音。导出后可在行尾直接预览成片。</p>
        <div className="qf-row"><button type="button" className="primary" onClick={()=>act({kind:'importVideos',flowId:base.id})}><Icon name="open"/>导入视频</button>
          <button type="button" onClick={()=>setPanel({mode:'videos'})}>从素材库选择</button>
        </div>
      </div>}
    </main>
    <footer className="wf-footer"><strong>{list.length} 条工作流</strong>
      {!batch&&<span>已选 {enabled} 条</span>}
      <div className="wf-space"/>
      <span className="wf-msg" title={state.message}>{state.message||state.draft?.estimate.at(-1)}</span>
      <span className="wf-key"><i/>确认点</span>
      <span className="wf-key"><i/>AI 步骤</span>
    </footer>
    {panel&&<div className="wf-overlay" onMouseDown={e=>{if(e.target===e.currentTarget)setPanel(null)}}>
      <div className={'wf-modal '+panel.mode} role="dialog" aria-modal="true" aria-label="工作流设置">
        <header><Icon name={panel.mode==='edit'?'settings':panel.mode==='templates'?'layers':'open'} size={19}/>
          <h2>{panel.mode==='edit'?selected?.name||'本行设置':panel.mode==='templates'?'管理模板':panel.mode==='videos'?'选择素材':'批量添加'}</h2>
          {panel.mode!=='templates'&&<small>{selected?definition(selected).name:base.name}</small>}
          <div className="wf-space"/>
          <button type="button" aria-label="关闭设置" onClick={()=>setPanel(null)}>{panel.mode==='edit'&&!batch?'完成':<Icon name="cancel" size={19}/>}</button>
        </header>
        {panel.mode==='edit'&&selected&&<FlowEditor state={state} row={selected} task={batch?.tasks.find(t=>t.id===selected.id)}
          flow={definition(selected)} initial={panel.node} patch={p=>patch(selected.id,p)} issues={errors[list.indexOf(selected)]}
          save={f=>act({kind:'saveFlow',flow:f})} canShare={!batch&&list.some(t=>t.id!==selected.id&&t.enabled)} share={share}/>}
        {panel.mode==='templates'&&<Templates state={state} act={act} notify={notify} use={f=>{setTemplate(f.id);setPanel(null)}}/>}
        {panel.mode==='sources'&&<SourcePlanner flow={base} state={state} act={act} close={()=>setPanel(null)}/>}
        {panel.mode==='videos'&&<Videos state={state} add={ids=>add(ids.map(id=>taskForVideo(base,state.media?.find(m=>m.id===id))))}/>}
      </div>
    </div>}
    {preview && <Player item={preview} close={close}/>}
    {message&&<span className="wf-toast" role="status">{message}</span>}
  </div>
}
