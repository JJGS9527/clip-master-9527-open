import { app, type WebContents } from 'electron'
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { stat,readFile,writeFile,mkdir } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { join, extname } from 'node:path'
import { resolveLibRoot } from './localRuntime'
import { projectCacheRoot } from './storage'
import { grounding } from './visualGrounding'
import { normalizeScene, type NativeDrawing, type DrawingResult } from '../shared/visualScene'

type Worker={onClose?:()=>void;proc:ChildProcessWithoutNullStreams;owner:WebContents;busy:boolean;idle?:ReturnType<typeof setTimeout>;error:string;line?: (s:string)=>void}
const workers=new Map<string,Worker>()
function paths(){
 const library=join(resolveLibRoot(),'visual-python')
 const bin=[library,join(process.resourcesPath,'visual-python')].find(p=>existsSync(join(p,'python.exe')))
 const script=[join(app.getAppPath(),'resources'),process.resourcesPath].map(p=>join(p,'visual','worker.py')).find(existsSync)
 return {bin,script}
}
function close(id:string){
 const w=workers.get(id);if(!w)return
 workers.delete(id);clearTimeout(w.idle)
 w.owner.removeListener('destroyed',w.onClose!)
 w.proc.kill();w.line?.('')
}
async function request(id:string,w:Worker,data:unknown){
 if(w.busy)throw Error('该场景已有待绘制的帧')
 w.busy=true
 clearTimeout(w.idle)
 try{return await new Promise<string>((resolve,reject)=>{
  const timer=setTimeout(()=>{reject(Error('本地绘制超时'));close(id)},60000)
  w.line=line=>{w.line=undefined;clearTimeout(timer);line?resolve(line):reject(Error(w.error.slice(-520)||'绘图进程意外退出'))}
  w.proc.stdin.write(JSON.stringify(data)+'\n')
 })}
 finally{
  w.busy=false
  if(workers.has(id))w.idle=setTimeout(()=>close(id),90000)
 }
}
export async function visualBridge(owner:WebContents,req:NativeDrawing):Promise<DrawingResult>{
 const id=owner.id+'/'+req?.job
 try{
  if(!req||!/^[\w-]{1,100}$/.test(req.job))throw Error('场景标识无效')
  // 生产字节码中避免异步分块反向引用主入口的工程缓存函数。
  if(req.action==='match'||req.action==='program')return await grounding(req)
  const {bin,script}=paths()
  if(req.action==='probe'){
   const engines=bin&&script?['python','skia','manim'].filter(k=>existsSync(join(bin,'site',k==='python'?'PIL':k==='skia'?'skia.cp311-win_amd64.pyd':'manim'))):[]
   return {ok:true,engines}
  }
  if(req.action==='rive'){
   const path=req.path||''
   if(extname(path).toLowerCase()!=='.riv'||!(/^(?:[a-z]:[\\/]|\/(?!\/))/i.test(path)))throw Error('只接受本地 .riv 文件')
   const info=await stat(path)
   if(!info.isFile()||info.size>32*1024*1024)throw Error('Rive 文件无效或超过 32 MB')
   const data=await readFile(path)
   if(data.subarray(0,4).toString()!=='RIVE')throw Error('Rive 文件头无效')
   return {ok:true,data}
  }
  if(req.action==='save'){
   const scene=normalizeScene(req.scene!)
   const base=join(projectCacheRoot(),'绘图场景')
   await mkdir(base,{recursive:true})
   const path=join(base,req.job+'.json')
   await writeFile(path,JSON.stringify({version:1,scene,actualEngine:String(req.actual).slice(0,40),output:req.path},null,2),{encoding:'utf8',flag:'wx'})
   return {ok:true,path}
  }
  if(req.action==='close'){close(id);return {ok:true}}
  if(req.action==='open'){
   if(workers.has(id)||workers.size>=4)throw Error('已有绘图进程，请等待当前任务结束')
   const spec=normalizeScene(req.scene!)
   if(!bin||!script)throw Error('未安装 visual-python 本地运行库')
   if(!['skia','python','manim'].includes(spec.engine))throw Error('不支持的 Python 引擎')
   const cwd=join(projectCacheRoot(),'绘图场景','runtime')
   await mkdir(cwd,{recursive:true})
   const proc=spawn(join(bin,'python.exe'),['-I','-B','-u','-X','utf8',script],{cwd,windowsHide:true,stdio:'pipe',
    env:{...process.env,TMP:cwd,TEMP:cwd,TMPDIR:cwd,MPLCONFIGDIR:cwd,XDG_CACHE_HOME:cwd,OPENBLAS_NUM_THREADS:'1'}})
   const w:Worker={owner,proc,busy:false,error:'',onClose:()=>close(id)}
   workers.set(id,w);owner.once('destroyed',w.onClose!)
   let buf=''
   proc.stdout.setEncoding('ascii')
   proc.stdout.on('data',(s:string)=>{
    buf+=s
    if(buf.length>32*1024*1024){close(id);return}
    const i=buf.indexOf('\n')
    if(i>=0){const line=buf.slice(0,i).trim();buf=buf.slice(i+1);w.line?.(line)}
   })
   proc.stderr.on('data',s=>{w.error=(w.error+String(s)).slice(-1500)})
   proc.stdin.on('error',()=>close(id))
   proc.once('error',e=>{w.error=e.message;close(id)})
   proc.once('close',()=>{if(workers.get(id)===w)close(id)})
   if(await request(id,w,spec)!=='OK')throw Error('本地绘制服务未就绪')
   return {ok:true}
  }
  const worker=workers.get(id)
  if(req.action!=='frame'||!worker||!Array.isArray(req.shapes)||req.shapes.length>1500||!Number.isInteger(req.frame))throw Error('无效绘图帧')
  const line=await request(id,worker,{shapes:req.shapes,frame:req.frame})
  return {ok:true,data:Buffer.from(line,'base64')}
 }catch(e){if(req?.action!=='save')close(id);return {ok:false,message:e instanceof Error?e.message:String(e)}}
}
app.once('before-quit',()=>{for(const id of workers.keys())close(id)})
