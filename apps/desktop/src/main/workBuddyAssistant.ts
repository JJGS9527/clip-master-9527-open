import { setTimeout as delay } from 'node:timers/promises'
import type { TurnPrompt } from './localAgentWire'

// https://open.workbuddy.cn/docs/openapi — PC 本地助理，OAuth access_token.
// A message_id cursor and per-request nonce keep unrelated desktop conversations
// out of the editor. No account history is fetched and no permissions are granted.
const endpoint = 'https://www.workbuddy.cn/openapi/v2/localassistant'
export async function askWorkBuddy(token:string,prompt:TurnPrompt,signal:AbortSignal,request=fetch,pollMs=1500):Promise<string> {
  if (!prompt.marker) throw Error('缺少 WorkBuddy 会话标识。')
  if (prompt.images.length) throw Error('WorkBuddy 本地助理消息接口仅支持文本，请改用视觉模型。')
  const call=async(suffix:string,content?:string)=>{
    const response=await request(endpoint+suffix,{
      method:content?'POST':'GET',signal,redirect:'error',
      headers:{Authorization:'Bearer '+token,Accept:'application/json',...(content?{'Content-Type':'application/json'}:{})},
      body:content?JSON.stringify({content,msg_type:'text'}):undefined
    })
    if(response.status===401||response.status===403)throw Error('WorkBuddy 授权已过期或缺少本地助理的读取、调用权限，请更新访问令牌。')
    if(!response.ok) throw Error('WorkBuddy 请求失败（HTTP '+response.status+'）。请先在客户端检查任务是否已经开始。')
    const result=await response.json() as {code:number;data?:Record<string,unknown>}
    if(result.code!==0||!result.data)throw Error('WorkBuddy 未确认请求（'+Number(result.code)+'），请检查本地助理权限和授权有效期。')
    return result.data
  }
  if((await call('')).online!==true)throw Error('WorkBuddy 电脑端未在线，请先打开并登录 WorkBuddy。')
  const sent=await call('/message',prompt.text)
  if(typeof sent.message_id!=='string'||!sent.message_id)throw Error('WorkBuddy 未返回消息编号，请在客户端核对进度。')
  const cursor='/message?message_id='+encodeURIComponent(sent.message_id)
  for(;;){
    await delay(pollMs,undefined,{signal})
    const {messages}=await call(cursor)
    if(!Array.isArray(messages))throw Error('WorkBuddy 回复格式异常。')
    for(const m of messages){
      if(m?.role!=='assistant')continue
      if(m.msg_type==='permission'||m.msg_type==='permission_request')throw Error('WorkBuddy 请求额外授权。请在客户端核对任务，本软件没有自动同意。')
      if(m.msg_type!=='text'||!Array.isArray(m.content))continue
      const text=m.content.filter((s:unknown)=>typeof s==='string').join('')
      if(text.includes(prompt.marker))return text
    }
  }
}
