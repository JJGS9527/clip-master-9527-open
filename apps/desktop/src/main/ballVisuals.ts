import { app } from 'electron'
import { open, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { brotliDecompress } from 'node:zlib'

type Entry={version:string;file:string;shader:number;parts:[number,number,number][]}
let catalog:Promise<Map<string,Entry>>|undefined

/** Only resources shipped with the application can be resolved here.
 * The project contains semantic clip and node ids, never a shader/file path. */
export async function readBallVisual(title:string,part:number,version?:string){
  if(typeof title!=='string'||title.length>100||!Number.isSafeInteger(part)||part<0)throw Error('无效的动画分镜')
  const dir=app.isPackaged?join(process.resourcesPath,'ball-visuals'):join(app.getAppPath(),'resources','ball-visuals')
  catalog??=readFile(join(dir,'index.json'),'utf8').then(raw=>new Map(Object.entries(JSON.parse(raw) as Record<string,Entry>)))
    .catch(error=>{catalog=undefined;throw error})
  const entry=(await catalog).get(title)
  if(!entry||!/^[a-f0-9]{20}\.bvl$/.test(entry.file)||!entry.parts[part])throw Error('没有该动画或分镜')
  if(version&&version!==entry.version)throw Error('内置动画版本与工程不一致')
  const [offset,size,bytes]=entry.parts[part]
  if(![offset,size,bytes].every(v=>Number.isSafeInteger(v)&&v>=0)||size>67108864||bytes>67108864)throw Error('动画分镜长度异常')
  const handle=await open(join(dir,entry.file),'r')
  let block:Buffer
  try{
    block=Buffer.alloc(size)
    let pos=0
    while(pos<size){
      const result=await handle.read(block,pos,size-pos,offset+pos)
      if(!result.bytesRead)throw Error('动画分镜数据不完整')
      pos+=result.bytesRead
    }
  }finally{await handle.close()}
  const data=await new Promise<Buffer>((resolve,reject)=>brotliDecompress(block,{maxOutputLength:bytes},
    (error,raw)=>error?reject(error):resolve(raw)))
  if(data.length!==bytes)throw Error('动画资源损坏')
  return {data:new Uint8Array(data.buffer,data.byteOffset,data.length),version:entry.version,
    shader:part===1?await readFile(join(dir,'stage-'+entry.shader+'.frag'),'utf8'):undefined}
}
