import { validAgentModel, type AgentModels, type AgentModel } from '../shared/localAgents'
import type { TurnPrompt } from './localAgentWire'

type Packet = Record<string,unknown>
const record = (v: unknown): Packet => v && typeof v==='object' && !Array.isArray(v) ? v as Packet : {}
type Connection = {
  send: (v:Packet)=>void
  done: (text:string)=>void
  fail: (error:Error)=>void
}


// Support both ACP configOptions (including grouped selects) and legacy models.
// Ignore non-model options even if they contain identical choice IDs.
export function acpModels(result: Packet) {
  const options = Array.isArray(result.configOptions) ? result.configOptions.map(record) : []
  const select = options.find(x => x.type === 'select' && (x.category === 'model' || (!x.category && x.id === 'model')) && validAgentModel(x.id))
  const legacy = record(result.models)
  const items: AgentModel[] = []
  function add(raw: unknown, group = false) {
    if (!Array.isArray(raw)) return
    for (const entry of raw.slice(0, 4096)) {
      if (items.length >= 500) break
      const item = record(entry)
      if (select && !group && Array.isArray(item.options)) { add(item.options, true); continue }
      const id = select ? item.value : item.modelId
      if (!validAgentModel(id) || items.some(m => m.id === id)) continue
      items.push({ id, name: validAgentModel(item.name) ? item.name : id })
    }
  }
  add(select ? select.options : legacy.availableModels)
  const current = select ? select.currentValue : legacy.currentModelId
  const list: AgentModels = { items, current: validAgentModel(current) ? current : undefined,
    note: items.length ? '由所选 Agent 的 ACP 会话提供。' : '该 Agent 未提供模型列表，沿用其默认模型。' }
  return { list, configId: select?.id as string | undefined }
}

/** A single ACP session for one assistant generation. Clip edits never use the
 * agent's terminal, fs or permission APIs. Only the returned editor calls are
 * sent through the renderer's ordinary validation and consent path. */
export function acpSession(connection:Connection, cwd:string, prompt?: TurnPrompt, opts: { model?: string; listModels?: boolean } = {}) {
  const { send,done,fail }=connection
  let expected=1
  let sessionId=''
  let result=''
  let setting=''
  function beginPrompt() {
    if (!prompt) {fail(Error('没有可发送的内容。'));return}
    call(3,'session/prompt',{sessionId,prompt:[{type:'text',text:prompt.text},
      ...prompt.images.map(x=>({type:'image',data:x.data,mimeType:x.mime}))]})
  }
  const call=(id:number,method:string,params:Packet)=>{
    expected=id
    send({jsonrpc:'2.0',id,method,params})
  }
  const start=()=>call(1,'initialize',{
    protocolVersion:1,clientCapabilities:{fs:{readTextFile:false,writeTextFile:false},terminal:false},
    clientInfo:{name:'clip-editor',title:'剪辑高手9527',version:'1.0.0'}
  })
  function accept(line:string) {
    if (!line.trim()) return
    let msg:Packet
    try {msg=record(JSON.parse(line))}
    catch { return } // Some CLIs print a startup notice before the first RPC.
    const method=msg.method
    const data=record(msg.params)
    if (method) {
      if (msg.id!=null) {
        if (method==='session/request_permission') {
          send({jsonrpc:'2.0',id:msg.id,result:{outcome:{outcome:'cancelled'}}})
          fail(Error('已拒绝外部程序的工具权限请求。请让模型使用剪辑软件的工具。'))
        } else {
          send({jsonrpc:'2.0',id:msg.id,error:{code:-32601,message:'Client capability disabled'}})
        }
      } else if (method==='session/update' && sessionId && data.sessionId===sessionId) {
        const update=record(data.update), content=record(update.content)
        if (update.sessionUpdate==='agent_message_chunk' && content.type==='text' && typeof content.text==='string') {
          result+=content.text
        }
        if (update.sessionUpdate==='tool_call') fail(Error('外部 Agent 尝试直接调用其他工具，已中止。请用编辑器工具。'))
      }
      return
    }
    if (msg.id!==expected) return
    if (msg.error) {
      const error=record(msg.error)
      if (/auth|login|sign.?in|unauthorized|api.?key|credential/i.test(String(error.message)) || error.code===-32000) {
        fail(Error('请先在终端登录该 Agent，设置好默认模型后再发送。'))
      } else fail(Error('Agent 的 ACP '+['','初始化','新建会话','生成','切换模型'][expected]+'失败（'+String(Number(error.code)||'协议错误')+'）。请核对版本和默认模型。'))
      return
    }
    const r=record(msg.result)
    if (expected===1) {
      if (r.protocolVersion!==1) {fail(Error('该命令没有返回兼容的 ACP v1 握手。'));return}
      const capabilities=record(record(r.agentCapabilities).promptCapabilities)
      if (!prompt && !opts.listModels) {done(JSON.stringify({version:1,images:!!capabilities.image}));return}
      if(prompt?.images.length&&!capabilities.image){fail(Error('当前 Agent 的 ACP 接口不支持图片，请换视觉模型或用文字说明。'));return}
      call(2,'session/new',{cwd,mcpServers:[]})
    } else if (expected===2) {
      if(typeof r.sessionId!=='string'||!r.sessionId){fail(Error('Agent 未创建会话。'));return}
      sessionId=r.sessionId
      const {list,configId}=acpModels(r)
      if (opts.listModels) { done(JSON.stringify(list)); return }
      if (opts.model && opts.model !== list.current) {
        if (!list.items.some(m => m.id === opts.model)) {
          fail(Error('所选模型已不可用，请刷新模型列表或改用默认模型。'));return
        }
        setting = configId ?? ''
        if (configId) call(4,'session/set_config_option',{sessionId,configId,value:opts.model})
        else call(4,'session/set_model',{sessionId,modelId:opts.model})
        return
      }
      beginPrompt()
    } else if (expected===4) {
      if (setting) {
        const updated = Array.isArray(r.configOptions) && r.configOptions.map(record).find(x => x.id === setting)
        if (!updated || updated.currentValue !== opts.model) {
          fail(Error('Agent 未确认所选模型，本轮没有发送对话。请刷新后重试。'));return
        }
      }
      beginPrompt()
    } else if (expected===3) {
      if(r.stopReason!=='end_turn'){
        fail(Error(r.stopReason==='max_tokens'?'Agent 回复已截断，未执行工具。':'Agent 提前结束，未执行工具。'))
        return
      }
      done(result)
    }
  }
  function cancel() {
    if(sessionId) send({jsonrpc:'2.0',method:'session/cancel',params:{sessionId}})
  }
  return { start,accept,cancel }
}
