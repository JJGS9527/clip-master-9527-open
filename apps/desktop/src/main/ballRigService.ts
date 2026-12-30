import { app } from 'electron'
import { spawn } from 'node:child_process'
import { mkdtemp,readFile,rm } from 'node:fs/promises'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { tempWorkDir } from './paths'
import { findBlender } from './blenderService'
import { getBallSource } from './ballSources'
import type { BallRigInfo,BallRigInput,BallRigResult } from '../shared/ballRig'

type Reply=BallRigInfo|{error:string}|{done:true}
const running=new Map<string,ReturnType<typeof worker>>()
const inventory=new Map<string,BallRigInfo>()
function worker(ref:string){
  let dead=false
  let timer:NodeJS.Timeout|undefined
  let close=()=>{}
  function stop(){
    if(dead)return
    dead=true
    clearTimeout(timer)
    if(running.get(ref)?.stop===stop)running.delete(ref)
    close()
  }
  function idle(ms:number){
    clearTimeout(timer)
    if(!dead)timer=setTimeout(stop,ms)
  }
  async function start(){
    const source=getBallSource(ref)
    const exe=await findBlender()
    if(!exe)throw Error('未找到 Blender，请在设置指定 Blender 5.3 或更高版本')
    const script=join(app.isPackaged?process.resourcesPath:join(app.getAppPath(),'resources'),'ball-visuals','render.py')
    const dir=await mkdtemp(join(tempWorkDir('kb-blender'),'kb-ball-'))
    const env={...process.env,TEMP:dir,TMP:dir,TMPDIR:dir,PYTHONDONTWRITEBYTECODE:'1',
      BLENDER_USER_CONFIG:join(dir,'preferences'),BLENDER_USER_SCRIPTS:join(dir,'scripts')}
    const proc=spawn(exe,['-b','--factory-startup','--disable-autoexec','--offline-mode','-t','4',source,
      '--python-exit-code','4','-P',script,'--',dir],{cwd:dir,env,windowsHide:true,stdio:['pipe','pipe','pipe']})
    let pending:((reply:Reply)=>void)|undefined
    const answer=(reply:Reply)=>{const cb=pending;pending=undefined;cb?.(reply)}
    close=()=>{answer({error:'三维预览已关闭'});if(proc.exitCode===null)proc.kill()}
    let last=''
    proc.stderr.on('data',b=>{last=(last+String(b)).slice(-360)})
    const lines=createInterface({input:proc.stdout})
    lines.on('line',line=>{
      if(!line.startsWith('KB_BALL ')){last=(last+' '+line).slice(-360);return}
      try{answer(JSON.parse(line.slice(8)))}catch{answer({error:'角色渲染数据损坏'})}
    })
    proc.once('error',e=>{answer({error:e.message});stop()})
    proc.stdin.on('error',e=>{answer({error:e.message});stop()})
    proc.once('close',()=>{
      lines.close()
      answer({error:'Blender 已停止 '+last})
      stop()
      void rm(dir,{recursive:true,force:true,maxRetries:4,retryDelay:200}).catch(()=>{})
    })
    const next=()=>new Promise<Reply>((resolve,reject)=>{
      if(dead){reject(Error('三维预览已关闭'));return}
      const timeout=setTimeout(()=>{answer({error:'角色渲染超时'});stop()},120000)
      pending=reply=>{
        clearTimeout(timeout)
        if('error' in reply)reject(Error(reply.error))
        else resolve(reply)
      }
    })
    if(dead)close()
    const info=await next()
    if(!('nodes' in info)||!Array.isArray(info.nodes)||!info.nodes.length)throw Error('没有读取到可编辑模型')
    inventory.set(ref,info)
    if(inventory.size>24)inventory.delete(inventory.keys().next().value!)
    return {dir,info,proc,next}
  }
  const instance=start()
  const task=async(req:BallRigInput):Promise<BallRigResult>=>{
    clearTimeout(timer)
    try{
      const {dir,info,proc,next}=await instance
      if(req.action==='list')return {info}
      const {width,height,frame,items}=req
      const valid=(n:unknown,min:number,max:number):n is number=>Number.isSafeInteger(n)&&Number(n)>=min&&Number(n)<=max
      if(!valid(width,1,8192)||!valid(height,1,8192)||width*height>33554432||
        !valid(frame,info.first,info.last)||!Array.isArray(items)||items.length>1024)throw Error('无效的三维请求')
      let total=0
      for(const item of items){
        if(!valid(item.frame,info.first,info.last)||!Array.isArray(item.ids)||
          item.ids.some(id=>!valid(id,0,info.nodes.length-1))||(total+=item.ids.length)>2048)
          throw Error('无效的三维对象')
        for(const [key,v] of Object.entries(item.edit)){
          if(key==='tint'?typeof v!=='string'||!/^#[a-f0-9]{6}$/i.test(v):
            !/^(x|y|z|angle|turn|tilt|size|alpha|roughness|metalness|talk|blink|shock|slide|look|gaze|view)$/.test(key)||
            typeof v!=='number'||!Number.isFinite(v)||Math.abs(v)>36000||key==='size'&&v<=0)
            throw Error('无效的三维属性')
        }
      }
      const result=next()
      proc.stdin.write(JSON.stringify({items,width,height,frame})+'\n')
      await result
      const data=await readFile(join(dir,'frame.png'))
      return {image:new Uint8Array(data.buffer,data.byteOffset,data.length)}
    }catch(error){stop();throw error}
    finally{idle(18000)}
  }
  let queue=Promise.resolve()
  let jobs=0
  return {stop,get busy(){return jobs>0},enqueue(req:BallRigInput){
    clearTimeout(timer)
    jobs++
    const job=queue.then(()=>task(req)).finally(()=>{jobs--})
    queue=job.then(()=>{},()=>{})
    return job
  },release(){const last=queue;void last.then(()=>{if(queue===last)idle(1500)})}}
}
app.once('will-quit',()=>{for(const item of running.values())item.stop()})
export async function renderBallRig(req:BallRigInput):Promise<BallRigResult>{
  if(typeof req?.ref!=='string'||!/^(stage|[a-f0-9]{64})$/.test(req.ref)||!['list','draw','release'].includes(req.action))throw Error('无效的三维表演')
  const {ref}=req
  if(req.action==='release'){running.get(ref)?.release();return {}}
  if(req.action==='list'&&inventory.has(ref))return {info:inventory.get(ref)}
  let item=running.get(ref)
  if(!item){
    if(running.size>=3){
      const available=[...running.values()].find(o=>!o.busy)
      if(!available)throw Error('三维渲染进程正在处理其他镜头，请稍后重试')
      available.stop()
    }
    item=worker(ref)
    running.set(ref,item)
  }
  return item.enqueue(req)
}
