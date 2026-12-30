import { useEffect, useState, type ReactElement } from 'react'
import { flowPreviews } from './QfSettings'
import { NODE_SPECS, type QfFlow, type QfNode, type QfNodeKind, type QfTask, type QfTaskInput, type QfWindowState } from '../../../shared/quickFlow'
import { parseStyleRef, QF_STYLE_SKILL_BY_SLUG } from '../../../shared/quickFlowStyles'
import { Icon } from './FlowIcon'
import { ResultCell, type Playback } from './ResultCell'

const compact: Partial<Record<QfNodeKind,string>> = {
  cleanup:'精剪', import:'上轨', terms:'纠错', restructure:'重排', article:'写文章',
  presenterFit:'画面适配', lipsync:'对口型', character:'角色', style:'风格', review:'自检'
}
const statusText = { pending:'等待', running:'运行中', done:'已完成', skipped:'已跳过', failed:'失败', waiting:'待确认', stopped:'已停止' }
function detail(node: QfNode, state: QfWindowState): string {
  const st=node.settings
  if (node.kind==='style') {
    const ref=parseStyleRef(String(st.style??''))
    if (!ref) return '通用设计'
    const title=QF_STYLE_SKILL_BY_SLUG.get(ref.slug)?.label ?? ref.slug
    return title + (ref.styleId ? ' · '+ref.styleId.replace(/^style/,'') : '')
  }
  if (node.kind==='voice' || node.kind==='character') return st.clone?'克隆音色':state.voices.find(v=>v.code===(st.voice||state.defaultVoice))?.name || String(st.voice||'默认音色')
  if (node.kind==='export') return st.encoder==='software'?'软件编码':'硬件优先'
  if (node.kind==='subtitles' && st.maxChars) return st.maxChars+' 字'
  if (node.kind==='import') return st.aspect==='landscape'?'16∶9':st.aspect==='portrait'?'9∶16':st.aspect==='square'?'1∶1':'工程画幅'
  if (node.checkpoint!=='off') return node.checkpoint==='first'?'首条确认':'逐条确认'
  return NODE_SPECS[node.kind].mode==='ai'?'AI 处理':'自动'
}

type Props = {
  row: QfTaskInput; flow: QfFlow; state: QfWindowState; index: number; problems: string[]
  task?: QfTask
  active?: boolean
  choose: (node?: string) => void
  patch: (value: Partial<QfTaskInput>) => void
  duplicate: () => void; remove: () => void
  play: (result: Playback, fullscreen: boolean) => void
  reveal: () => void
}

export function FlowLine({row,flow,state,index,problems,task,active,choose,patch,duplicate,remove,play,reveal}: Props): ReactElement {
  const nodes=flow.nodes.filter(n=>n.enabled && n.kind!=='input')
  const styleRef = String(nodes.find(n => n.kind==='style')?.settings.style || '')
  const [styleLabel,setStyleLabel] = useState('')
  useEffect(()=>{
    let live = true
    const ref = parseStyleRef(styleRef)
    setStyleLabel('')
    if (ref) void flowPreviews().then(items=>{
      if (live) setStyleLabel(items.find(s=>s.slug===ref.slug)?.styles?.find(n=>n.id===ref.styleId)?.name??'')
    })
    return ()=>{live=false}
  },[styleRef])
  const voice=flow.nodes.find(n=>n.kind==='voice')
  const voiceAt = nodes.findIndex(n=>['subtitles','broll','style','grade','music','review','cover','export'].includes(n.kind))
  const noVoice = flow.scenario==='talk' && !voice?.enabled
  if (noVoice) nodes.splice(voiceAt<0?nodes.length:voiceAt,0,{id:'original',kind:'voice',enabled:false,checkpoint:'off',settings:{}})
  const video=state.media?.find(a=>a.id===(row.roles.main||row.roles.person))
  const source=video?.name || state.folders.find(f=>f.id===row.folderId)?.name || row.link || (row.text?'文字输入':'选择素材')
  const path=task?.ctx.exportPath
  const article=flow.scenario==='article'
  const waiting=article ? (task?.ctx.articleDir?'文章已存':'文章输出') :
    !nodes.some(n=>n.kind==='export')?'未开启导出':task?.status==='failed'?'未生成':task?'等待导出':'运行后可用'
  const message=task?.error || (!task && row.enabled ? problems.join(' · ') : '')
  return <article className={'wf-line'+(active?' active':'')+(!task&&!row.enabled?' disabled':'')} data-row={row.id}>
    <div className="wf-track">
      <div className="wf-info">
        <div className="wf-line-title">
          {task?<span className={'wf-dot '+task.status}/>:<input aria-label={'运行 '+row.name} type="checkbox" checked={row.enabled} onChange={e=>patch({enabled:e.target.checked})}/>}
          <span className="wf-index">{String(index+1).padStart(2,'0')}</span>
          <button type="button" className="wf-name" title={row.name} onClick={()=>choose('input')}>{row.name||'未命名'}</button>
        </div>
        <button type="button" className="wf-source" onClick={()=>choose('input')} title={source}><Icon name={row.link?'source':row.text&&!video?'script':'input'} size={14}/><span>{source}</span></button>
        <div className="wf-tools">
          {task ? <>
            <span className={'wf-status '+task.status}>{statusText[task.status]}</span>
            {task.ctx.timelineId && <button type="button" onClick={reveal}>看时间线</button>}
          </> : <>
            <button type="button" className="wf-config" onClick={()=>choose()} title={'编辑流程 · '+flow.name}><Icon name="settings" size={14}/><span>{flow.name}</span></button>
            <button type="button" title="复制整行" onClick={duplicate}><Icon name="copy" size={14}/></button>
            <button type="button" title="移除这一行" onClick={remove}><Icon name="delete" size={14}/></button>
          </>}
        </div>
      </div>
      <div className="wf-path" aria-label={row.name+' 的工作流'} onWheel={e=>{
        const el=e.currentTarget
        if (e.shiftKey && e.deltaY) el.scrollLeft+=e.deltaY
      }}>
        {nodes.map((node)=>{
          const spec=NODE_SPECS[node.kind]
          const step=task?.steps[node.id]
          const original = node.id==='original'
          const title=original?'不配音，保留原片声音':spec.label
          const tip=original?'不配音':(node.kind==='style' && styleLabel) || detail(node,state)
          const sub=step && step.status!=='pending'?statusText[step.status]:tip
          const phase=step?.status??(original?'natural':spec.mode)
          return <button type="button" key={node.id}
            className={'wf-step '+phase+' kind-'+node.kind}
            data-kind={node.kind} title={[title,tip,step?.message].filter(Boolean).join(' · ')}
            onClick={()=>choose(node.id)}>
            <Icon name={node.kind} size={21}/>
            <span>{original?'原声':compact[node.kind]||title}</span>
            <small>{sub}</small>
            {node.checkpoint!=='off'&&<i className="wf-pin" title="确认点"/>}
          </button>
        })}
        {!task&&!nodes.length&&<button type="button" className="wf-step" onClick={()=>choose()}><Icon name="add"/>添加步骤</button>}
      </div>
      <ResultCell result={task && path ? {name:row.name,path,id:task.id}:undefined} open={play} pending={waiting} article={article}/>
    </div>
    {message && <button type="button" className="wf-problem" onClick={()=>choose('input')}><Icon name="warn" size={15}/>{message}</button>}
  </article>
}
