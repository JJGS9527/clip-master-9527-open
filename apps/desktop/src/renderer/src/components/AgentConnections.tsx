import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AGENT_PROVIDER, agentProtocols, type AgentCatalog, type AgentSetup, type AgentProtocol } from '../../../shared/localAgents'
import { API_PROVIDERS, providerReadiness, type ApiSettings } from '../../../shared/apiSettings'
import './AgentConnections.css'

export function useAgentConnections() {
  const [catalog,setCatalog]=useState<AgentCatalog>()
  const [busy,setBusy]=useState(false)
  const [notice,setNotice]=useState('')
  const last=useRef(0)
  const lock=useRef(false)
  const update=useCallback(async(input:AgentSetup={action:'scan'})=>{
    if (lock.current) return false
    lock.current=true
    setBusy(true)
    setNotice('')
    try {
      setCatalog(await window.desktop.configureAgents(input))
      last.current=Date.now()
      return true
    } catch(e) {
      setNotice(e instanceof Error?e.message:'无法读取本机 Agent。')
      return false
    } finally {
      setBusy(false)
      lock.current=false
    }
  },[])
  useEffect(()=>{
    const refresh=()=>{if(Date.now()-last.current>60_000)void update()}
    refresh()
    window.addEventListener('focus',refresh)
    return ()=>window.removeEventListener('focus',refresh)
  },[update])
  return {catalog, busy, notice, update}
}

export function AgentConnections({connection,settings,choose,close}:{
  connection:ReturnType<typeof useAgentConnections>
  settings:ApiSettings|null|undefined
  choose:(provider:string,model:string)=>void
  close:()=>void
}) {
  const {catalog,busy,notice,update}=connection
  const [protocol,setProtocol]=useState<AgentProtocol>('subcommand')
  const [name,setName]=useState('')
  const [token,setToken]=useState('')
  const dialog=useRef<HTMLDialogElement>(null)
  useEffect(()=>{
    const d=dialog.current
    d?.showModal()
    return ()=>{d?.close()}
  },[])
  const selected=(provider:string,id='')=>{choose(provider,id);close()}
  const local=catalog?.items.filter(m=>m.protocol!=='workbuddy')??[]
  return createPortal(
    <dialog ref={dialog} className="agent-connections" onCancel={close}
      aria-label="连接 Agent" onKeyDown={e=>e.stopPropagation()}>
      <header>
        <h2>连接 Agent</h2>
        <button type="button" className="btn" disabled={busy} onClick={()=>void update()}>{busy?'检查中…':'重新扫描'}</button>
        <button type="button" className="btn" onClick={close}>关闭</button>
      </header>
      <main>
        {notice&&<p role="alert" className="agent-connections__alert">{notice}</p>}
        <h3>本机命令行</h3>
        <p>扫描只查找程序。选用时会读取支持的模型，可在输入框下方切换。发送消息后，当前对话、附件和工具结果会交给该程序及其模型服务。登录和计费沿用它的设置。</p>
        {local.map(m=><div key={m.id} className="agent-connections__item">
          <div><strong>{m.name}</strong> · {m.available?'已找到':'不可用'}<small>{m.path}</small><small>{m.note}</small></div>
          <button type="button" className="btn" disabled={busy||!m.available} onClick={()=>selected(AGENT_PROVIDER,m.id)}>选用</button>
          {m.custom&&<button type="button" className="btn" disabled={busy} onClick={()=>void update({action:'remove',id:m.id})}>移除</button>}
        </div>)}
        {!busy&&!local.length&&<p>未找到可用命令。安装后可重新扫描，或手动选择已安装的程序。</p>}
        {catalog?.notices.map(t=><p key={t}>{t}</p>)}
        <details>
          <summary>添加其他命令行 Agent</summary>
          <p>只选择你信任的程序。ACP 使用标准输入输出，参数按下拉框提供。文本模式从标准输入读取提示，输出文本或约定的工具 JSON。</p>
          <div className="agent-connections__row">
            <input aria-label="Agent 显示名称" placeholder="名称（可选）" value={name} maxLength={64} onChange={e=>setName(e.target.value)}/>
            <select aria-label="启动协议" value={protocol} onChange={e=>setProtocol(e.target.value as AgentProtocol)}>
              {Object.entries(agentProtocols).map(([key,label])=><option key={key} value={key}>{label}</option>)}
            </select>
            <button className="btn" type="button" disabled={busy} onClick={()=>void update({action:'add',name,protocol})}>选择程序</button>
          </div>
        </details>
        <h3>WorkBuddy 本地助理</h3>
        <p>经腾讯开放平台连接已登录的电脑端。需具备本地助理读取与调用权限的 OAuth 访问令牌。仅支持文字，令牌保存在系统密钥库中。</p>
        <div className="agent-connections__row">
          <input type="password" aria-label="WorkBuddy 访问令牌" autoComplete="off" placeholder={catalog?.workBuddyConfigured?'已保存，过期后可更新':'粘贴 access_token'}
            value={token} onChange={e=>setToken(e.target.value)}/>
          <button type="button" className="btn" disabled={busy||!token.trim()} onClick={async()=>{if(await update({action:'workbuddy',token}))setToken('')}}>保存</button>
          {catalog?.workBuddyConfigured&&<>
            <button type="button" className="btn" disabled={busy} onClick={()=>selected(AGENT_PROVIDER,'workbuddy')}>选用</button>
            <button type="button" className="btn" disabled={busy} onClick={()=>void update({action:'workbuddy',token:''})}>移除</button>
          </>}
        </div>
        <h3>模型 API</h3>
        <p>在菜单栏的「API 配置」中填写相应服务的密钥与模型。已配置的模型可以直接在输入框下方切换。</p>
        <div className="agent-connections__providers">
          {API_PROVIDERS.filter(v=>['deepseek','kimi','qwen','glm','doubao','openai','mimo','minimax','hunyuan'].includes(v.id)).map(v=>{
            const config=settings?.providers[v.id]
            const {ready,note}=providerReadiness(config)
            return <button key={v.id} className="btn" type="button" disabled={!ready} onClick={()=>selected(v.id,config?.fields.defaultModel??'')}>
              {v.name} · {ready?'可选择':note||'未配置'}
            </button>
          })}
        </div>
      </main>
    </dialog>,document.body)
}
