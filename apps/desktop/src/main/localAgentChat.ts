import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import type { AgentStreamEvent, AgentStreamRequest, AgentStreamResult } from '../shared/agentStream'
import { agentSelection } from '../shared/localAgents'
import { localAgent, workBuddyToken } from './localAgentStore'
import { createPrompt, decodeAgentReply } from './localAgentWire'
import { runProcessTurn } from './localAgentProcess'
import { askWorkBuddy } from './workBuddyAssistant'

export async function runLocalAgent(input:AgentStreamRequest, emit:(event:AgentStreamEvent)=>void, signal:AbortSignal):Promise<AgentStreamResult> {
  const timeout=AbortSignal.timeout(600_000)
  const stop=AbortSignal.any([signal,timeout])
  let dir:string|undefined
  const {id,model}=agentSelection(input.providerId,input.modelId)
  const buddy=id==='workbuddy'
  try {
    if (buddy && model) throw Error('WorkBuddy 的模型由工具管理。')
    const prompt=createPrompt(input,buddy)
    stop.throwIfAborted()
    let raw:string
    if (buddy) {
      raw=await askWorkBuddy(await workBuddyToken(),prompt,stop)
    } else {
      const entry=await localAgent(id)
      dir=await mkdtemp(path.join(tmpdir(),'jjgs-agent-'))
      raw=await runProcessTurn(entry,dir,stop,prompt,{model})
    }
    stop.throwIfAborted()
    const {content,toolCalls}=decodeAgentReply(raw,input,prompt.marker)
    if(content) {
      emit({type:'text-start'})
      emit({type:'text-delta',delta:content})
    }
    for(const [index,tool] of toolCalls.entries()){
      emit({type:'tool-input-start',index,id:tool.id,name:tool.name})
      emit({type:'tool-input-delta',index,delta:tool.arguments})
    }
    const finishReason=toolCalls.length?'tool_calls':'stop'
    emit({type:'message-done',content,thinking:'',toolCalls,finishReason})
    return {ok:true,message:'已接收 Agent 回复',content,toolCalls,finishReason}
  } catch(error) {
    if(signal.aborted){
      emit({type:'aborted'})
      return {ok:false,aborted:true,message:buddy?'已停止等待。WorkBuddy 已接收的远端任务可能仍在运行。':'已停止'}
    }
    const message=timeout.aborted?'等待 Agent 超过 10 分钟，未自动重发。'
      :error instanceof Error?error.message:'Agent 调用失败。'
    emit({type:'error',message})
    return {ok:false,retryable:false,message}
  } finally {
    if (dir) await rm(dir,{recursive:true,force:true,maxRetries:4,retryDelay:180}).catch(()=>undefined)
  }
}
