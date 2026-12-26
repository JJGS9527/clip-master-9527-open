/**
 * 人像排版 / 工业说明书。保留人像原像素，只保存每帧透明度。
 * 竖屏送进动态 MODNet 时按片源比例对齐 32 倍数，不给两边补黑柱。
 * 管道有背压，长片不落数千张 PNG。DML 不可用时退到同一个模型的 CPU 推理。
 */
import { spawn } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { buildRotoFile, encodeRotoFrame, parseRotoFile, type RotoBox } from '../../../../packages/preview-engine/src/rotoCodec'
import type { MattingApplyRequest, MattingApplyResult, MattingProgress } from '../shared/matting'

type Ort = typeof import('onnxruntime-node')
type Opt = {
  request: MattingApplyRequest
  model: string
  ffmpeg: string
  cache: string
  ort: Ort
  check: () => void
  progress: (value: MattingProgress) => void
}
const busy = new Map<string, Promise<MattingApplyResult>>()

/** Small, confidence-limited temporal filter. Do not hold moving contours. */
function matte(alpha: ArrayLike<number>, prev: Uint8Array | null, w: number, h: number): { pixels: Uint8Array; box: RotoBox | null } {
  const pixels = new Uint8Array(w * h)
  const counts = new Uint32Array(h)
  let minX=w, minY=h, maxX=-1, maxY=-1, solid=0
  for (let i=0; i<pixels.length; i++) {
    const a=alpha[i]
    let n=a <= .052 ? 0 : a >= .946 ? 255 : Math.round(255 * (a-.052)/.894)
    if (prev && n>0 && n<255) {
      const diff=Math.abs(prev[i]-n)
      if (diff<62) n=Math.round(n+(prev[i]-n)*(.56*(1-diff/62)))
    }
    pixels[i]=n
    if (n>=160) {
      const y=Math.floor(i/w)
      counts[y]++
      solid++
    }
  }
  // Ignore tiny isolated detections when measuring the top edge of the hair.
  const threshold=Math.max(3, Math.floor(w*.018))
  for (let y=0;y<h;y++) if (counts[y]>=threshold) {
    minY=Math.min(minY,y)
    maxY=y
    const offset=y*w
    for(let x=0;x<minX;x++) if(pixels[offset+x]>155){ minX=x; break }
    for(let x=w-1;x>maxX;x--) if(pixels[offset+x]>155){ maxX=x; break }
  }
  const box:RotoBox|null=solid>w*h*.008 && maxX>minX && maxY>minY ? [minX/w,minY/h,(maxX+1)/w,(maxY+1)/h] : null
  return {pixels,box}
}

export async function industrialPosterMask(o: Opt): Promise<MattingApplyResult> {
  const {request:r,cache,model}=o
  const src=await stat(r.sourcePath), network=await stat(model)
  const key=createHash('sha256').update(JSON.stringify(['poster-v1',r.sourcePath,src.size,src.mtimeMs,model,network.size,network.mtimeMs,
    r.assetId,r.startSec,r.durationSec,r.fps,r.posterAspect])).digest('hex').slice(0,28)
  const path=join(cache,'industrial-'+key+'.kbroto')
  const hit=busy.get(path)
  if(hit) return hit
  const result=render(o,key,path)
  busy.set(path,result)
  try{return await result}finally{busy.delete(path)}
}

async function render(o:Opt,key:string,path:string):Promise<MattingApplyResult>{
  const {request:r,cache,model,ffmpeg,ort,check,progress}=o
  const ratio=Math.max(.28,Math.min(3.5,Number(r.posterAspect)||1))
  const dim=(n:number)=>32*Math.max(5,Math.round(n/32))
  const w=dim(608*Math.min(ratio,1)), h=dim(608/Math.max(1,ratio))
  const fps=Math.min(30,Math.max(1,r.fps))
  const count=Math.max(1,Math.round(r.durationSec*fps)),t0=Math.max(0,r.startSec), t1=t0+(count-1)/fps
  const done=(lost:number,message:string):MattingApplyResult=>{
    progress({phase:'done',percent:100,message})
    return {ok:true,message,roto:{path,count,t0,t1,fps,w,h,lost}}
  }
  await mkdir(cache,{recursive:true})
  check()
  try{
    const hit=parseRotoFile(await readFile(path))?.header
    if(hit?.count===count && hit.key===key && hit.w===w && hit.h===h) return done(hit.boxes.filter(b=>!b).length,'复用同一段原片的人像遮罩')
  }catch{ /* 首次剪辑 */ }
  progress({phase:'extract',percent:1,message:'海报主讲 · 准备人物分层'})
  let backend='cpu'
  const sessionFor=(name:string)=>ort.InferenceSession.create(model,{
    executionProviders:[name],graphOptimizationLevel:'all',executionMode:'sequential',
    intraOpNumThreads:4,interOpNumThreads:1,enableMemPattern:name==='cpu'
  })
  let session:import('onnxruntime-node').InferenceSession
  try{
    if(process.platform!=='win32')throw new Error('cpu')
    session=await sessionFor('dml')
    backend='dml'
  }catch{session=await sessionFor('cpu')}
  const args=['-nostdin','-loglevel','error','-ss',t0.toFixed(7),'-i',r.sourcePath,'-an','-sn','-dn',
    '-vf','fps='+fps+',scale='+w+':'+h+':flags=area,format=rgb24','-frames:v',String(count),'-f','rawvideo','pipe:1']
  const p=spawn(ffmpeg,args,{windowsHide:true,stdio:['ignore','pipe','pipe']})
  let errors=''
  p.stderr.on('data',chunk=>{errors=(errors+chunk.toString()).slice(-600)})
  const exit=new Promise<number|null>(resolve=>{
    p.once('close',resolve)
    p.once('error',err=>{errors=err.message;resolve(-1)})
  })
  const temp=path+'.'+randomUUID()+'.part'
  try{
    const frames:Uint8Array[]=[]
    const boxes:(RotoBox|null)[]=[]
    let prev:Uint8Array|null=null
    const n=w*h,buf=Buffer.alloc(n*3),values=new Float32Array(n*3)
    let offset=0,last=-1
    const evaluate=async()=>{
      const tensor=new ort.Tensor('float32',values,[1,3,h,w])
      try{
        const output=await session.run({[session.inputNames[0]]:tensor})
        const a=output[session.outputNames[0]]
        try{
          if(a.data.length!==n || a.type!=='float32')throw Error('人物遮罩输出大小异常')
          return matte(a.data as Float32Array,prev,w,h)
        }finally{for(const v of Object.values(output))v.dispose()}
      }finally{tensor.dispose()}
    }
    for await(const chunk of p.stdout){
      let k=0
      while(k<chunk.length){
        const len=Math.min(buf.length-offset,chunk.length-k)
        chunk.copy(buf,offset,k,k+len);k+=len;offset+=len
        if(offset<buf.length)continue
        check()
        offset=0
        for(let i=0;i<n;i++){
          values[i]=buf[3*i]/127.5-1
          values[n+i]=buf[3*i+1]/127.5-1
          values[2*n+i]=buf[3*i+2]/127.5-1
        }
        let result
        try{result=await evaluate()}catch(e){
          if(backend==='cpu')throw e
          await session.release().catch(()=>undefined)
          backend='cpu'
          session=await sessionFor('cpu')
          result=await evaluate()
        }
        if(!result.box && prev && boxes.at(-1)){
          // Isolated missed detections must not reveal the room for one frame.
          frames.push(encodeRotoFrame(prev))
          boxes.push(null)
        }else{
          frames.push(encodeRotoFrame(result.pixels))
          boxes.push(result.box)
        }
        prev=result.box ? result.pixels : null
        const percent=2+Math.floor(96*frames.length/count)
        if(last!==percent){
          last=percent
          progress({phase:'infer',percent,message:'海报主讲 · '+backend.toUpperCase()+' 人物分层 '+frames.length+' / '+count})
        }
      }
    }
    const code=await exit
    if(code!==0 || frames.length<count-1 || !frames.length) throw Error('人物分层视频解码不完整 '+frames.length+'/'+count+' '+errors)
    if(frames.length<count){frames.push(frames[frames.length-1]);boxes.push(boxes[boxes.length-1])}
    const lost=boxes.filter(b=>!b).length
    if(lost>count*.08)throw Error('人物分层有 '+lost+' 帧缺少主体，检查片源后重试')
    for(let i=0;i<boxes.length;i++){
      if(boxes[i])continue
      const j=i>0&&boxes[i-1]?i-1:boxes.findIndex(Boolean)
      boxes[i]=boxes[j];frames[i]=frames[j]
    }
    const file=buildRotoFile({
      v:1,w,h,count,boxes,fps,ref:0,key,asset:r.assetId,source:r.sourcePath,
      scores:boxes.map(b=>b?1:0),times:frames.map((_,i)=>+(t0+i/fps).toFixed(6)),
      meta:{model:basename(model),backend,lost,style:'fx-eb2-s1'}
    },frames)
    check()
    await writeFile(temp,file)
    await rename(temp,path)
    return done(lost,'已生成 '+count+' 帧海报人物遮罩')
  }finally{
    if(p.exitCode===null)p.kill()
    await session.release().catch(()=>undefined)
    await rm(temp,{force:true}).catch(()=>undefined)
  }
}
