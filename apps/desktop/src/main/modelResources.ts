import { execFile } from 'node:child_process'
import { statSync } from 'node:fs'
import { freemem, totalmem, availableParallelism } from 'node:os'
import { basename, join } from 'node:path'
import { promisify } from 'node:util'
import type { InferenceKind, InferenceState, MemorySample } from '../shared/inference'
import { InferenceQueue, type ResourceNeed } from './inferenceQueue'

const mib=1024*1024
const runFile=promisify(execFile)
let lastProbe: { at: number; gpus: MemorySample['gpus'] } | undefined
let smi: string | undefined

export function gpuMemory(csv: string): MemorySample['gpus'] {
  return csv.trim().split(/\r?\n/).flatMap(line=>{
    const fields=line.split(',').map(v=>v.trim())
    if(fields.length!==3 || !fields.every(v=>/^\d+$/.test(v)))return []
    const [index,total,free]=fields.map(Number)
    return total>0 && free<=total ? [{index,total,free}] : []
  })
}

export async function memorySample(): Promise<MemorySample> {
  const now=Date.now()
  if (!lastProbe || now-lastProbe.at > (lastProbe.gpus.length?500:30000)) {
    const candidates=smi?[smi]:[
      ...(process.env.SystemRoot?[join(process.env.SystemRoot,'System32','nvidia-smi.exe')]:[]),
      ...(process.env.ProgramFiles?[join(process.env.ProgramFiles,'NVIDIA Corporation','NVSMI','nvidia-smi.exe')]:[]),
      'nvidia-smi'
    ]
    let gpus:MemorySample['gpus']=[]
    for(const file of candidates) {
      try{
        const { stdout }=await runFile(file,['--query-gpu=index,memory.total,memory.free','--format=csv,noheader,nounits'],
          {windowsHide:true,timeout:2200,encoding:'utf8',maxBuffer:16384})
        gpus=gpuMemory(stdout)
        if(gpus.length){ smi=file;break }
      } catch { /* driver not installed, probe timed out, or unsupported adapter */ }
    }
    if(!gpus.length)smi=undefined
    lastProbe={at:now,gpus}
  }
  return { at:Date.now(), ram:{total:Math.floor(totalmem()/mib),free:Math.floor(freemem()/mib)},gpus:lastProbe.gpus }
}

type Hints = {
  model?: string
  file?: string
  width?: number
  height?: number
  device?: string | number
  cpu?: boolean
  offload?: boolean
  detail?: string
  key?: string
  signal?: AbortSignal
  onQueued?: (reason:string)=>void
}

// Separate system RAM and device allocations. Model files can be quantized, so
// these are conservative estimates, never reported to the user as measured use.
const footprints: Record<InferenceKind,[string,number,number,string?]>={
  whisper:['Whisper 转录',1900,2500],
  sherpa:['Sherpa 转录',1650,1500],
  image:['本地生图',3900,4900,'resident'],
  video:['本地生视频',6800,8200,'resident'],
  upscale:['超分辨率',1500,1800,'resident'],
  speech:['本地配音',2600,3000,'audio'],
  caption:['本地听音',2200,3300,'resident'],
  audio:['本地音频',4300,5100,'audio'],
  llama:['本地对话',2900,4700,'resident'],
  matting:['抠像',2300,2200],
  algorithm:['纯算法抠像',640,0],
  sam:['智能分割',2800,3200],
  depth:['深度估计',1800,1700],
  lipsync:['对口型',3600,4800],
  face:['人脸跟踪',1400,1200],
  ocr:['文字识别',900,0],
  piano:['琴键识别',1500,0],
  speaker:['说话人识别',1700,0]
}

export function resourceNeed(kind:InferenceKind, hints:Hints={}):ResourceNeed {
  let [name,ramMiB,vramMiB,group]=footprints[kind]
  const model=(hints.model||'').toLowerCase()
  let modelSize=0
  if(hints.file)try{modelSize=Math.ceil(statSync(hints.file).size/mib)}catch{/* missing models report via their service */}
  const mp=Math.max(.25,(Number(hints.width)||768)*(Number(hints.height)||768)/1048576)
  if(kind==='whisper') {
    const size=modelSize || (/tiny|base/.test(model)?160:/small/.test(model)?520:/medium|turbo/.test(model)?1620:3100)
    ramMiB=950+size
    vramMiB=1080+size
  } else if(kind==='image') {
    const large=/flux|qwen|sd3|z[-_ ]?image|chroma|hidream|kontext|wan|klein/.test(model)
    const xl=/xl|illustr(i|a)|pony/.test(model)
    // Include the text encoder and VAE when the checkpoint only stores diffusion weights.
    const estimate=modelSize ? modelSize + (large ? 2350 : 0) : large ? 6700 : xl ? 4800 : 2700
    // Engines offload layers to RAM for files which exceed a single consumer GPU.
    ramMiB=1800+Math.min(11000,estimate*.78)+mp*420
    vramMiB=1050+Math.min(7800,estimate)+mp*1000
  } else if(kind==='llama') {
    const params=Number(model.match(/(\d+(?:\.\d+)?)\s*b\b/)?.[1] || 0)
    const size=modelSize || (params?params*620:3600)
    vramMiB=1250+Math.min(8000,size)
    ramMiB=1500+Math.max(size*.45,size-7000)
  } else if(kind==='speech' && /vox|qwen3|fish|cosy/.test(model)){
    ramMiB=3800;vramMiB=4400
  } else if(kind==='matting'||kind==='upscale'){
    ramMiB+=mp*260;vramMiB+=mp*155
  }
  if(hints.cpu || String(hints.device).toLowerCase()==='cpu'||hints.device===-1){
    ramMiB+=vramMiB*.6; vramMiB=0
  }
  const parsed=Number(hints.device)
  const gpu=Number.isInteger(parsed)&&parsed>=0?parsed:0
  return {
    kind,name,ramMiB:Math.ceil(ramMiB),vramMiB:Math.ceil(vramMiB),gpu,
    locks:[kind, ...(group?[group]:[]), ...(kind==='caption'?['audio']:[]),
      ...(kind==='lipsync'?['face']:[]), ...(['whisper','sherpa'].includes(kind)?['asr']:[])],
    exclusiveGpu:kind==='video', supportsOffload:hints.offload === true,
    detail:hints.detail || (hints.model?basename(hints.model):undefined),key:hints.key,signal:hints.signal,onQueued:hints.onQueued
  }
}

let broadcast: ((state:InferenceState)=>void) | undefined
let reclaim: (()=>void|Promise<void>) | undefined
export function connectInferenceQueue(push:(state:InferenceState)=>void, releaseIdle:()=>void|Promise<void>):void {
  broadcast=push
  reclaim=releaseIdle
}
let hadReservations = false
export const localInference = new InferenceQueue({
  sample:memorySample,
  changed: state=>{
    if (hadReservations && !state.running.length && lastProbe?.gpus.length) lastProbe = undefined
    hadReservations = state.running.length > 0
    broadcast?.(state)
  },
  maxRunning:Math.max(1,Math.min(4,Math.floor(availableParallelism()/2))),
  reclaim:async()=>{
    await reclaim?.()
    lastProbe=undefined
  }
})

/** IPC services which return a structured failure keep that contract on cancellation. */
export function modelResult<T>(kind: InferenceKind, run: () => Promise<T>, jobId?: string, detail?: string) {
  const key = jobId ? kind + ':' + String(jobId).slice(0, 80) : undefined
  return withModel(kind, { key, detail: detail && basename(detail) }, run).catch((error: unknown) => ({
    ok: false as const, cancelled: error instanceof Error && error.name === 'AbortError',
    message: error instanceof Error ? error.message : String(error)
  }))
}

export function withModel<T>(kind:InferenceKind,hints:Hints,run:()=>Promise<T>):Promise<T>{
  return localInference.enqueue(resourceNeed(kind,hints),run)
}
