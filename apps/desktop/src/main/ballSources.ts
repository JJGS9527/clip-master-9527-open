import { createHash,randomUUID } from 'node:crypto'
import { copyFile,lstat,mkdir,readFile,rename,rm } from 'node:fs/promises'
import { dirname,join } from 'node:path'
import { app } from 'electron'
import type { Project } from '@kb/project-schema'

const sources=new Map<string,string>()
const digest=(b:Buffer)=>createHash('sha256').update(b).digest('hex')
const archived=(file:string,ref:string)=>join(dirname(file),'缓存','眼镜球源',ref,'表情球口播.blend')

async function identify(path:string){
  const info=await lstat(path)
  if(!info.isFile()||info.size<32||info.size>128*1024*1024)throw Error('三维动画源文件不可用')
  return digest(await readFile(path))
}
export async function rememberBallSource(path:string){
  const ref=await identify(path)
  sources.set(ref,path)
  return ref
}
function wanted(p:Project){
  return new Set(p.assets.flatMap(a=>a.ballRig?.ref&&/^[0-9a-f]{64}$/.test(a.ballRig.ref)?[a.ballRig.ref]:[]))
}
export async function registerBallSources(p:Project,file:string){
  for(const ref of wanted(p)){
    const src=archived(file,ref)
    if(await identify(src).catch(()=>null)===ref)sources.set(ref,src)
  }
}
export function getBallSource(ref:string){
  if(ref==='stage')return join(app.isPackaged?process.resourcesPath:join(app.getAppPath(),'out'),'podcast-balls','stage','五球Beatbox-动画.blend')
  const path=sources.get(ref)
  if(!path)throw Error('缺少配套 Blender 源文件，请保留工程旁的缓存文件夹')
  return path
}
export async function carryBallSources(p:Project,file:string){
  const failed:string[]=[]
  for(const ref of wanted(p)){
    const dst=archived(file,ref)
    if(await identify(dst).catch(()=>null)===ref){
      sources.set(ref,dst)
      continue
    }
    const tmp=dirname(dst)+'-'+randomUUID()
    try{
      const path=getBallSource(ref)
      if(await identify(path)!==ref)throw Error('源文件已变化')
      await mkdir(tmp,{recursive:true})
      await copyFile(path,join(tmp,'表情球口播.blend'))
      const audio=join(dirname(path),'口播.wav')
      if((await lstat(audio).catch(()=>null))?.isFile())await copyFile(audio,join(tmp,'口播.wav'))
      await rename(tmp,dirname(dst))
      sources.set(ref,dst)
    }catch{
      await rm(tmp,{recursive:true,force:true}).catch(()=>{})
      failed.push(ref)
    }
  }
  return failed
}
