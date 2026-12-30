import { useState, type ReactElement } from 'react'
import {
  buildFlow, NODE_SPECS, REMAKE_TAILS, type QfFlow, type QfNode, type QfNodeKind,
  type QfTask, type QfTaskInput, type QfWindowState
} from '../../../shared/quickFlow'
import { changeVoice, makeNode, rowId } from '../../../shared/quickFlowRows'
import { QfSettings } from './QfSettings'
import { Icon } from './FlowIcon'

export function FlowEditor({ state,row,task,flow,initial,patch,issues,save,share,canShare }: {
  state: QfWindowState; row: QfTaskInput; task?: QfTask; flow: QfFlow; initial?: string
  patch: (p: Partial<QfTaskInput>) => void; issues: string[]
  save: (flow: QfFlow) => void; share: (kind: QfNodeKind) => void; canShare: boolean
}): ReactElement {
  const [selected,setSelected] = useState(initial ?? 'input')
  const [savedName,setSavedName] = useState(flow.builtin || state.flows.some(f=>f.builtin&&f.id===flow.id) ? '我的'+flow.name : flow.name)
  const [saved,setSaved] = useState(false)
  const source = flow.nodes.find(n=>n.kind==='input')
  const node = selected==='original' ? flow.nodes.find(n=>n.kind==='voice') :
    flow.nodes.find(n=>n.id===selected) ?? source
  const voice = selected==='original' || node?.kind==='voice'
  const edit = (next: QfFlow) => { setSaved(false);patch({flow:next}) }
  const set = (n: QfNode) => edit({...flow,nodes:flow.nodes.map(v=>v.id===n.id?n:v)})
  const turnVoice = (enabled: boolean) => {
    const next = changeVoice(flow,enabled)
    edit(next)
    setSelected(next.nodes.find(n=>n.kind==='voice')?.id??'original')
  }
  const add = (kind:QfNodeKind) => {
    const next=makeNode(kind)
    const nodes=[...flow.nodes]
    const end=nodes.findIndex(n=>n.kind==='export')
    nodes.splice(end<0?nodes.length:end,0,next)
    edit({...flow,nodes})
    setSelected(next.id)
  }
  const changeTemplate = (id:string) => {
    const next=state.flows.find(f=>f.id===id)
    if(!next) return
    edit(structuredClone(next))
    setSelected('input')
    setSavedName(next.builtin?'我的'+next.name:next.name)
  }
  const move = (direction:number) => {
    if (!node || NODE_SPECS[node.kind].required) return
    const i=flow.nodes.indexOf(node), j=i+direction
    if(j<1 || j>=flow.nodes.length || NODE_SPECS[flow.nodes[j].kind].required) return
    const nodes=[...flow.nodes]
    nodes.splice(i,1);nodes.splice(j,0,node)
    edit({...flow,nodes})
  }
  const media=state.media??[]
  const isVideo = flow.scenario==='talk'
  const index = node?flow.nodes.indexOf(node):-1
  const step = task && node && task.steps[node.id]
  const mutable = node && !NODE_SPECS[node.kind].required && !task
  return <div className="wf-editor">
    <aside>
      <small>流程模板</small>
      <select value={flow.id} disabled={!!task} onChange={e=>changeTemplate(e.target.value)}>
        {!state.flows.some(f=>f.id===flow.id)&&<option value={flow.id}>{flow.name}</option>}
        {state.flows.map(f=><option key={f.id} value={f.id}>{f.name}</option>)}
      </select>
      <nav>
        {flow.nodes.map(n=>
          <button key={n.id} type="button" className={(node?.id===n.id?'selected ':'')+(n.enabled?'':'off')} onClick={()=>setSelected(n.id)}>
            <Icon name={n.kind}/><span>{NODE_SPECS[n.kind].label}</span>
            {!n.enabled&&<small>关闭</small>}
            {n.enabled&&n.checkpoint!=='off'&&<span className="wf-dot waiting" title="确认后继续"/>}
          </button>)}
        {isVideo&&!flow.nodes.some(n=>n.kind==='voice')&&<button type="button" className={voice?'selected':''} onClick={()=>setSelected('original')}>
          <Icon name="voice"/>配音<small>原声</small>
        </button>}
      </nav>
      {!task&&<select aria-label="添加步骤" value="" disabled={flow.nodes.length>=40} onChange={e=>add(e.target.value as QfNodeKind)}>
        <option disabled value="">＋ 添加步骤</option>
        {(Object.keys(NODE_SPECS) as QfNodeKind[]).filter(k=>!NODE_SPECS[k].required&&!flow.nodes.some(n=>n.kind===k)).map(k=><option value={k} key={k}>{NODE_SPECS[k].label}</option>)}
      </select>}
    </aside>
    <section>
      {mutable&&<div className="wf-step-tools">
        <button type="button" title="前移" disabled={index<=1||NODE_SPECS[flow.nodes[index-1].kind].required} onClick={()=>move(-1)}><Icon name="up"/></button>
        <button type="button" title="后移" disabled={index===flow.nodes.length-1||NODE_SPECS[flow.nodes[index+1].kind].required} onClick={()=>move(1)}><Icon name="down"/></button>
        <button type="button" title="移除步骤" onClick={()=>{edit({...flow,nodes:flow.nodes.filter(n=>n.id!==node.id)});setSelected('input')}}><Icon name="delete"/></button>
      </div>}
      {step && <p className="wf-note">{step.message || (step.status==='pending'?'正在等待执行':'')}</p>}
      <fieldset disabled={!!task}>
        {node?.kind==='input' ? <>
          <h2>输入素材</h2>
          <p className="muted">{flow.desc}</p>
          <label className="wf-field">任务名<input type="text" value={row.name} maxLength={60} onChange={e=>patch({name:e.target.value})}/></label>
          {flow.scenario==='remake' && <label className="wf-field">翻新方式
            <select value={flow.tail??'voiceOnly'} onChange={e=>{
              const next=buildFlow('remake',e.target.value as QfFlow['tail'])
              edit({...next,id:flow.id,name:flow.name})
            }}>{REMAKE_TAILS.map(([id,name])=><option key={id} value={id}>{name}</option>)}</select>
          </label>}
          <label className="wf-field">主素材
            <select value={row.roles.main??''} onChange={e=>{
              const a=media.find(m=>m.id===e.target.value)
              patch({roles:{...row.roles,main:a?.id,person:a?.kind==='video'?a.id:undefined,
                broll:row.roles.broll.filter(id=>id!==a?.id)},notes:[],
                ...(!row.name||row.name==='未命名'?{name:a?.name.replace(/\.[^.]+$/,'').slice(0,60)||'未命名'}:{})})
            }}>
              <option value="">选择素材库中的视频或音频</option>
              {media.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </label>
          {flow.nodes.some(n=>n.kind==='presenterFit')&&<label className="wf-field">人物画面
            <select value={row.roles.person??''} onChange={e=>patch({roles:{...row.roles,person:e.target.value||undefined}})}>
              <option value="">请选择</option>{media.filter(m=>m.kind==='video').map(m=><option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </label>}
          {flow.sources.includes('links') && <label className="wf-field">视频链接
            <input type="url" value={row.link??''} placeholder="可直接用主素材" onChange={e=>patch({link:e.target.value})}/>
          </label>}
          {isVideo && <label className="wf-field">声音
            <select value={flow.nodes.some(n=>n.kind==='voice'&&n.enabled)?'voice':'original'} onChange={e=>turnVoice(e.target.value==='voice')}>
              <option value="original">保留原声，不配音</option><option value="voice">选择音色，替换原声</option>
            </select>
          </label>}
          <label className="wf-field">文稿或补充要求<textarea value={row.text??''} rows={6} maxLength={60000} onChange={e=>patch({text:e.target.value})}
            placeholder={isVideo?'可选。启用配音且留空时，使用原声转写。':'填写文稿或选题'}/></label>
          {row.notes.map(n=><div key={n} className="wf-note">{n}</div>)}
        </> : <>
          {isVideo&&voice&&<div className="wf-voice-mode">
            <button type="button" className={!node?.enabled?'selected':''} onClick={()=>turnVoice(false)}>不配音，保留原声</button>
            <button type="button" className={node?.enabled?'selected':''} onClick={()=>turnVoice(true)}>配音，替换原声</button>
          </div>}
          {isVideo&&voice&&!node?.enabled?<p className="muted">本条使用素材原声。开启配音后，可以选择音色、语速及语言。</p>:
            <QfSettings flow={flow} node={node??null} voices={state.voices} defaultVoice={state.defaultVoice} onChange={set}/>}
        </>}
      </fieldset>
      {!task&&canShare&&(voice||node?.kind==='style')&&
        <button type="button" className="wf-share" onClick={()=>share(voice?'voice':'style')}>
          <Icon name="copy"/>把{voice?'声音设置':'剪辑风格'}应用到其他已勾选行
        </button>}
      {!task && issues.map(issue=><p className="wf-note" key={issue}>{issue}</p>)}
    </section>
    {!task&&<div className="wf-template">
      <input aria-label="另存模板名称" type="text" value={savedName} maxLength={60} onChange={e=>setSavedName(e.target.value)}/>
      <button type="button" disabled={!savedName.trim()} onClick={()=>{
        save({...flow,id:'my-'+rowId(),name:savedName.trim(),builtin:false})
        setSaved(true)
      }}><Icon name={saved?'check':'save'}/>{saved?'已保存模板':'另存为模板'}</button>
      <span>本行设置自动保留</span>
    </div>}
  </div>
}
