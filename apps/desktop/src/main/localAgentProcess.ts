import { spawn, execFile, type ChildProcess } from 'node:child_process'
import path from 'node:path'
import { writeFile } from 'node:fs/promises'
import { isAcp, validAgentModel } from '../shared/localAgents'
import { acpSession } from './localAgentAcp'
import type { ResolvedAgent } from './localAgentDiscovery'
import { type TurnPrompt, replySchema } from './localAgentWire'

const windows = process.platform === 'win32'
function stop(child:ChildProcess) {
  if (!child.pid || child.exitCode!=null || child.signalCode!=null) return
  if (windows) {
    const exe=path.join(process.env.SystemRoot!,'System32','taskkill.exe')
    execFile(exe,['/T','/F','/PID',String(child.pid)],{windowsHide:true,timeout:5000},e=>{
      if(e && child.exitCode==null) child.kill()
    })
  } else {
    try { process.kill(-child.pid,'SIGKILL') } catch { child.kill() }
  }
}
function fromDiagnostic(err:string,agent:ResolvedAgent) {
  const label=agent.name
  if (/auth|credential|api.?key|sign.?in|login|unauthorized|401|登录/i.test(err)) return Error('请先在终端登录 '+label+' 并设置默认模型，再发送。')
  if (/quota|rate.?limit|429|balance|余额|额度/i.test(err)) return Error(label+' 的额度不足或请求过于频繁。')
  if (/context (?:length|window)|too many tokens|too long|上下文/i.test(err)) return Error(label+' 的上下文已满，请新建对话或减少附件。')
  if (/unknown (?:argument|command|option)|unrecognized|unexpected argument|invalid option/i.test(err)) return Error(label+' 不支持当前命令参数，请更新 CLI 或改选对应的协议。')
  if (/model.*(?:not found|unknown|invalid|not supported|does not exist|access|unavailable)|(?:unknown|unavailable|invalid|unsupported) model/i.test(err)) return Error(label+' 无法使用所选模型，请检查账号权限或更换模型。')
  return Error(label+' 没有完成本轮。请在终端确认命令版本、登录和默认模型，或重新扫描。')
}
export async function prepareTurn(agent:ResolvedAgent,cwd:string,p:TurnPrompt,model='') {
  if (model !== '' && (!validAgentModel(model) || (!isAcp(agent.protocol) && !['codex','claude'].includes(agent.protocol)))) throw Error('模型 ID 无效或此连接不支持选模型。')
  const argv=[...agent.argv]
  let stdin=p.text
  if(agent.protocol==='codex'){
    const file=path.join(cwd,'response.schema.json')
    await writeFile(file,JSON.stringify(replySchema),{flag:'wx'})
    argv.push('exec','--json','--ephemeral','--skip-git-repo-check','--ignore-user-config','--sandbox','read-only',
      '-c','features.shell_tool=false','-c','features.unified_exec=false','-c','features.multi_agent=false','-c','web_search="disabled"',
      '--color','never','--output-schema',file)
    for(const [i,img] of p.images.entries()){
      const image=path.join(cwd,'attachment-'+i+(img.mime==='image/png'?'.png':'.jpg'))
      await writeFile(image,Buffer.from(img.data,'base64'),{flag:'wx'})
      argv.push('--image',image)
    }
    if (model) argv.push('--model',model)
    argv.push('-')
  } else if(agent.protocol==='claude'){
    argv.push('--print','--no-session-persistence','--tools','','--strict-mcp-config','--disable-slash-commands',
      '--permission-mode','dontAsk','--input-format','stream-json','--output-format','stream-json','--verbose')
    if (model) argv.push('--model',model)
    stdin=JSON.stringify({type:'user',message:{role:'user',content:[{type:'text',text:p.text},
      ...p.images.map(v=>({type:'image',source:{type:'base64',media_type:v.mime,data:v.data}}))]}})
  } else if(agent.protocol==='stdin'&&p.images.length) throw Error('标准输入模式只接收文字。图片请改用支持视觉的 ACP 或 API 模型。')
  return {argv,stdin}
}

/** No shell and no prompt in argv. Missing prompt is a handshake-only test. */
export async function runProcessTurn(agent:ResolvedAgent,cwd:string,signal:AbortSignal,prompt?:TurnPrompt,
  opts:{model?:string;listModels?:boolean}={}):Promise<string> {
  const acp=isAcp(agent.protocol)
  const listCodex=agent.protocol==='codex' && opts.listModels
  if (opts.listModels && prompt) throw Error('读取模型列表时不能发送消息。')
  if(!acp&&!prompt&&!listCodex) throw Error('仅 ACP 支持无消息握手。')
  const prepared=prompt?await prepareTurn(agent,cwd,prompt,opts.model):
    {argv:listCodex?[...agent.argv,'debug','models','--bundled']:agent.argv,stdin:''}
  signal.throwIfAborted()
  const env:NodeJS.ProcessEnv={...process.env,TEMP:cwd,TMP:cwd,TMPDIR:cwd,NO_COLOR:'1',PWD:cwd}
  for(const k of Object.keys(env)) if(/^(?:ELECTRON_|KB_|VITE_|NODE_OPTIONS$|NODE_PATH$|OLDPWD$|INIT_CWD$)/i.test(k)) delete env[k]
  return new Promise((resolve,reject)=>{
    const child=spawn(agent.command,prepared.argv,{cwd,env,shell:false,windowsHide:true,detached:!windows,stdio:['pipe','pipe','pipe']})
    let buffer='',answer='',diagnostic='',bytes=0,settled=false,closed=false,gotResult=false
    let cleanup:ReturnType<typeof setTimeout>|undefined
    let handshake:ReturnType<typeof setTimeout>|undefined
    let outcome:{value:string}|{error:Error}|undefined
    const release=()=>{
      if(!outcome)return
      if(cleanup)clearTimeout(cleanup)
      if('error' in outcome)reject(outcome.error)
      else resolve(outcome.value)
    }
    const finish=(result:{value:string}|{error:Error})=>{
      if(settled)return
      settled=true
      outcome=result
      signal.removeEventListener('abort',abort)
      if(handshake)clearTimeout(handshake)
      if(closed){release();return}
      child.stdin.end()
      // A persistent server has no useful state after our one-shot session.
      // Terminate its descendants before the temporary image folder is removed.
      stop(child)
      cleanup=setTimeout(release,6000)
    }
    const fail=(error:Error)=>finish({error})
    const done=(value:string)=>finish({value})
    const rpc=acpSession({send:v=>{
      if(!settled && child.stdin.writable)child.stdin.write(JSON.stringify(v)+'\n')
    },fail,done},cwd,prompt,opts)
    const abort=()=>{
      if(acp)rpc.cancel()
      fail(Error('已停止'))
    }
    const accept=(line:string)=>{
      if(settled||!line.trim())return
      if(acp){
        if(handshake&&/"protocolVersion"\s*:/.test(line))clearTimeout(handshake)
        rpc.accept(line)
        return
      }
      let msg
      try{msg=JSON.parse(line)}catch{return}
      if(agent.protocol==='codex'){
        if(msg?.type==='item.completed'&&msg?.item?.type==='agent_message'&&typeof msg.item.text==='string') {
          answer=msg.item.text
          gotResult=true
        }
        if(msg?.type==='item.started'&&['command_execution','mcp_tool_call','collab_tool_call','file_change'].includes(msg?.item?.type)){
          fail(Error('Codex 请求使用其他工具，本轮已停止。'))
        }
        if(msg?.type==='turn.failed') fail(fromDiagnostic(String(msg.error?.message||diagnostic),agent))
        if(msg?.type==='error')diagnostic=String(msg.message||'').slice(-2048)
      } else if(agent.protocol==='claude'&&msg?.type==='result'){
        if(msg.is_error || msg.subtype!=='success') {fail(fromDiagnostic(String(msg.result||diagnostic),agent));return}
        answer=typeof msg.result==='string'?msg.result:''
        gotResult=true
      }
    }
    child.once('error',()=>fail(Error(agent.name+' 启动失败，请重新扫描命令行程序。')))
    child.stdin.on('error',e=>{if((e as NodeJS.ErrnoException).code!=='EPIPE')fail(Error('Agent 输入中断。'))})
    child.stdout.setEncoding('utf8')
    child.stderr.setEncoding('utf8')
    child.stderr.on('data',(s:string)=>{diagnostic=(diagnostic+s).slice(-4096)})
    child.stdout.on('data',(chunk:string)=>{
      if(settled)return
      bytes+=Buffer.byteLength(chunk)
      if(bytes>16*1024*1024){fail(Error('Agent 输出超过 16 MB，本轮未执行。'));return}
      buffer+=chunk
      if(agent.protocol==='stdin'||listCodex)return
      const lines=buffer.split('\n')
      buffer=lines.pop()!
      for(const line of lines) accept(line)
    })
    child.once('close',code=>{
      closed=true
      if(settled){release();return}
      if(agent.protocol==='stdin'||listCodex){answer=buffer;gotResult=true}
      else if(buffer)accept(buffer)
      if(settled)return
      if(code!==0||!gotResult){fail(fromDiagnostic(diagnostic,agent));return}
      done(answer)
    })
    signal.addEventListener('abort',abort,{once:true})
    if(signal.aborted){abort();return}
    if(acp){
      handshake=setTimeout(()=>fail(Error('等待 ACP 初始化超时，请确认版本和启动协议。')),30000)
      rpc.start()
    } else child.stdin.end(prepared.stdin+'\n')
  })
}
