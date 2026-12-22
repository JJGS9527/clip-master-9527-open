import type * as ort from 'onnxruntime-node'
import {app} from 'electron'
import {readFile,mkdir,writeFile} from 'node:fs/promises'
import {existsSync} from 'node:fs'
import {join} from 'node:path'
import {projectCacheRoot} from './storage'
import {resolveLibRoot} from './localRuntime'
import type {NativeDrawing,DrawingResult} from '../shared/visualScene'

// Two local, verified ONNX encoders. Nothing from the user's footage is uploaded.
function locate(){
 const roots=[join(resolveLibRoot(),'visual-clip'),join(app.getAppPath(),'resources','visual','clip'),join(process.resourcesPath,'visual','clip')]
 return roots.find(r=>['vision_model_quantized.onnx','text_model_quantized.onnx','tokenizer.json'].every(name=>existsSync(join(r,name))))
}
async function load(){
 const dir=locate()
 if(!dir)throw Error('未安装 visual-clip 图文模型，使用清晰度及显著性估计')
 // 保存 MG 工程只需文件系统，识图时再加载原生推理组件。
 const runtime = require('onnxruntime-node') as typeof import('onnxruntime-node')
 const opts:ort.InferenceSession.SessionOptions={intraOpNumThreads:3,interOpNumThreads:1,executionProviders:['cpu']}
 const tokenizer=JSON.parse(await readFile(join(dir,'tokenizer.json'),'utf8')).model
 const merges=new Map<string,number>((tokenizer.merges as string[]).map((x,i)=>[x,i]))
 const text=await runtime.InferenceSession.create(join(dir,'text_model_quantized.onnx'),opts)
 const image=await runtime.InferenceSession.create(join(dir,'vision_model_quantized.onnx'),opts)
 // Queries are English object descriptions from the storyboard. CLIP BPE uses an end marker.
 function tokenize(s:string){
  const ids=[49406]
  for(const word of s.toLowerCase().match(/[a-z]+|[0-9]|[^\sa-z0-9]+/g)??[]){
   const pieces=word.split('')
   pieces[pieces.length-1]+='</w>'
   for(;;){
    let best=Infinity,k=-1
    for(let i=0;i<pieces.length-1;i++){
     const rank=merges.get(pieces[i]+' '+pieces[i+1])
     if(rank!==undefined&&rank<best){k=i;best=rank}
    }
    if(k<0)break
    const left=pieces[k],right=pieces[k+1]
    for(let i=k;i<pieces.length-1;i++)if(pieces[i]===left&&pieces[i+1]===right)pieces.splice(i,2,left+right)
   }
   for(const p of pieces)if(Number.isInteger(tokenizer.vocab[p]))ids.push(tokenizer.vocab[p])
  }
  return [...ids.slice(0,76),49407]
 }
 const cache=new Map<string,Float32Array>()
 const norm=(d:Float32Array)=>{
   const length=Math.sqrt(d.reduce((s,x)=>s+x*x,0))||1
   return Float32Array.from(d,x=>x/length)
 }
 async function embed(prompt:string){
   const prev=cache.get(prompt)
   if(prev)return prev
   const ids=tokenize(prompt)
   const feed:Record<string,ort.Tensor>={}
   for(const k of text.inputNames)feed[k]=new runtime.Tensor('int64',BigInt64Array.from(ids.map(x=>BigInt(k==='input_ids'?x:1))),[1,ids.length])
   const result=await text.run(feed)
   const vec=norm(result['text_embeds'].data as Float32Array)
   if(cache.size>=128)cache.clear()
   cache.set(prompt,vec);return vec
 }
 return async (prompts:string[],tiles:Uint8Array[])=>{
  const vecs:Float32Array[]=[]
  for(const p of prompts)vecs.push(await embed('a photo of '+p))
  const scores:number[][]=[],N=224*224
  for(const tile of tiles){
   const x=new Float32Array(3*N)
   for(let i=0;i<N;i++){
    x[i]=(tile[4*i]/255-.48145466)/.26862954
    x[N+i]=(tile[4*i+1]/255-.4578275)/.26130258
    x[2*N+i]=(tile[4*i+2]/255-.40821073)/.27577711
   }
   const output=await image.run({pixel_values:new runtime.Tensor('float32',x,[1,3,224,224])})
   const vec=norm(output['image_embeds'].data as Float32Array)
   scores.push(vecs.map(v=>+v.reduce((s,y,i)=>s+y*vec[i],0).toFixed(6)))
  }
  return scores
 }
}
let ready:ReturnType<typeof load>|undefined
let queue:Promise<unknown>=Promise.resolve()
export async function grounding(req:NativeDrawing):Promise<DrawingResult>{
 if(req.action==='program'){
  const data=req.program
  if(typeof data!=='string'||data.length>3_000_000)throw Error('场景源码为空或过大')
  const folder=join(projectCacheRoot(),'视觉制作')
  await mkdir(folder,{recursive:true})
  const path=join(folder,req.job+'.json')
  await writeFile(path,JSON.stringify(JSON.parse(data),null,2),{flag:'wx',encoding:'utf8'})
  return {ok:true,path}
 }
 const prompts=req.prompts??[],tiles=req.tiles??[]
 if(!tiles.length)return {ok:true,available:!!locate()}
 if(!Array.isArray(prompts)||!Array.isArray(tiles)||prompts.length<1||prompts.length>12||tiles.length>16||
   prompts.some(p=>typeof p!=='string'||p.length>120)||tiles.some(x=>!(x instanceof Uint8Array)||x.length!==224*224*4))throw Error('图文定位的缩略图或描述无效')
 const work=queue.then(async()=>{
  ready??=load().catch(e=>{ready=undefined;throw e})
  return (await ready)(prompts,tiles)
 })
 queue=work.catch(()=>undefined)
 return {ok:true,scores:await work}
}

