import { existsSync, closeSync, openSync, readFileSync, readSync, statSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import type { InferenceSession } from 'onnxruntime-node'
import type { Ort } from './lipSyncIo'
import type { LipReply, LipRequest, LipWork } from '../../../../../packages/preview-engine/src/lipData'

import {builtinSpeakers,checksum,personDir,profileFile} from './speakerWeights'
import {streamControls} from '../../../../../packages/preview-engine/src/streamControls'

import { readVoicePcm } from './lipPcm'
import { speechBands } from './speechBands'

export const LEFT = 3440, RIGHT = 1280, STEP = 320
const WINDOW = LEFT + RIGHT
export type Prediction = number[]
type Infer = (window:Float32Array)=>Promise<Prediction>
let instance: {id:string;session:InferenceSession}|undefined

export async function predictor(file:string):Promise<Infer> {
  const info=statSync(file)
  const id=JSON.stringify([file,info.size,info.mtimeMs])
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const ort=require('onnxruntime-node') as Ort
  if(instance?.id!==id) {
    const session=await ort.InferenceSession.create(new Uint8Array(readFileSync(file)),{
      executionProviders:['cpu'],intraOpNumThreads:1,interOpNumThreads:1,graphOptimizationLevel:'all'
    })
    instance={id,session}
  }
  const session=instance.session
  return async pcm=>{
    if(pcm.length!==WINDOW)throw Error('口型采样长度不正确')
    const out=await session.run({pcm:new ort.Tensor('float32',pcm,[1,1,WINDOW])})
    const values=Array.from(out.motion.data as Float32Array)
    if(values.length!==5||!values.every(Number.isFinite))throw Error('口型模型输出无效')
    let energy=0
    for(let i=LEFT-240;i<LEFT+240;i++)energy+=pcm[i]*pcm[i]
    values.push(Math.sqrt(energy/480))
    return values
  }
}

// Each output uses two preceding predictions only. Keep bilabial attacks sharp.
// Same filter is used on random-access edits and on arbitrary PCM chunks.
function smooth(a:Prediction,b:Prediction,c:Prediction) {
  const out=c.map((v,i)=>v*.56+b[i]*.31+a[i]*.13)
  out[2]=Math.max(c[2],b[2]*.82,a[2]*.31)
  out[5]=Math.max(c[5],b[5]*.62)
  return out
}
export class StreamingMouth {
  private buf=new Float32Array(LEFT)
  private history:Prediction[]=[]
  private index=0
  constructor(private infer:Infer) {}
  // Feed mono 16 kHz float PCM serially. Recreate on seek/discontinuity.
  async push(pcm:Float32Array) {
    const merged=new Float32Array(this.buf.length+pcm.length)
    merged.set(this.buf);merged.set(pcm,this.buf.length)
    const frames:{sample:number;motion:Prediction}[]=[]
    let offset=0
    while(offset+WINDOW<=merged.length) {
      const c=await this.infer(merged.subarray(offset,offset+WINDOW))
      const [a,b]=this.history
      frames.push({sample:this.index,motion:smooth(a??c,b??a??c,c)})
      this.history=[b??a??c,c]
      this.index+=STEP
      offset+=STEP
    }
    this.buf=merged.slice(offset)
    return frames
  }
}

// Common editor case: direct random access to a short section of PCM, even
// when the voice track is hours long. RIFF metadata chunks may precede data.
function wave(file:string,start:number,count:number):Float32Array|undefined {
  const fd=openSync(file,'r')
  try {
    const h=Buffer.alloc(24)
    if(readSync(fd,h,0,12,0)!==12||h.toString('ascii',0,4)!=='RIFF'||h.toString('ascii',8,12)!=='WAVE')return
    let pcm=false
    for(let offset=12,n=0;n<100;n++){
      if(readSync(fd,h,0,24,offset)<8)return
      const id=h.toString('ascii',0,4),size=h.readUInt32LE(4)
      if(id==='fmt ')pcm=size>=16&&h.readUInt16LE(8)===1&&h.readUInt16LE(10)===1&&h.readUInt32LE(12)===16000&&h.readUInt16LE(22)===16
      if(id==='data'&&pcm) {
        const out=new Float32Array(count)
        const raw=Buffer.alloc(count*2)
        const length=Math.min(count*2,Math.max(0,size-start*2))
        const got=readSync(fd,raw,0,length,offset+8+start*2)
        for(let i=0;i+1<got;i+=2)out[i/2]=raw.readInt16LE(i)/32768
        return out
      }
      offset+=8+size+(size%2)
    }
  } finally {closeSync(fd)}
}

// Cache one bounded region. Its origin never depends on the order of seeks.
let region:{key:string;start:number;data:Float32Array}|undefined
function samples(ffmpeg:string,file:string,start:number,count:number,halo=false) {
  const direct=halo?undefined:wave(file,start,count)
  if(direct)return direct
  const stat=statSync(file)
  // Stable resampler boundaries when a neighbouring block is requested
  // first. A short overlap absorbs decoder preroll after a compressed seek.
  const step=16*16000
  const anchor=halo?Math.max(0,Math.floor(start/step)*step-8000):start
  const key=JSON.stringify([file,stat.size,stat.mtimeMs,...(halo?[anchor]:[])])
  if(!region || key!==region.key || start<region.start || start+count>region.start+region.data.length){
    const length=halo?step+24000:count+16000
    let data=halo?readVoicePcm(file,anchor,length):undefined
    if(!data){
      const b=execFileSync(ffmpeg,['-v','error','-ss',String(anchor/16000),'-i',file,'-t',String(length/16000),
        '-vn','-ar','16000','-ac','1','-f','f32le','-'],{windowsHide:true,timeout:12000,maxBuffer:Math.max(1024*1024,4*length+65536)})
      data=new Float32Array(length)
      for(let i=0;i+3<b.length&&i/4<length;i+=4)data[i/4]=b.readFloatLE(i)
    }
    region={key,start:anchor,data}
  }
  return region.data.subarray(start-region.start,start-region.start+count)
}

// Four centred 30 Hz predictions for a 100 ms interval. The last waveform
// is the exact first waveform of the next interval, including at a seek.
let exposure:{file:string;session:InferenceSession}|undefined
async function audioSurfaces(lib:string,data:Float32Array,origin:number){
  const file=process.env.KB_LIP_ARTICULATION||join(lib,'lipsync-models','face-sequence','articulation-v1.onnx')
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const ort=require('onnxruntime-node') as Ort
  if(exposure?.file!==file){
    // A project copied to a library without the optional model can still
    // play its original per-speaker face sequence.
    if(!existsSync(file))return undefined
    if(statSync(file).size>2000000)throw Error('请检查发音显隐模型大小')
    const session=await ort.InferenceSession.create(new Uint8Array(readFileSync(file)),{
      executionProviders:['cpu'],intraOpNumThreads:2,interOpNumThreads:1,graphOptimizationLevel:'all'
    })
    await exposure?.session.release()
    exposure={file,session}
  }
  const pcm=new Float32Array(4*3920)
  for(let i=0;i<4;i++){
    // The existing smoothed aperture follows the waveform by ~3 frames.
    // Match its time base so the same delay setting applies to both heads.
    const at=origin+Math.round(i*1600/3)-2280-1600
    if(at+3920>data.length)throw Error('发音显隐的音频区间不完整')
    pcm.set(data.subarray(Math.max(0,at),at+3920),i*3920+Math.max(0,-at))
  }
  const out=await exposure.session.run({pcm:new ort.Tensor('float32',pcm,[4,3920])})
  const values=Array.from(out.residual.data as Float32Array)
  if(values.length!==20||!values.every(x=>Number.isFinite(x)&&Math.abs(x)<=1.001))
    throw Error('发音显隐模型输出异常')
  return values
}

type StreamRequest=Extract<LipRequest,{kind:'stream'}>
type Packet=LipReply & {faceRGB:Uint8Array;faceGaps:number[]}
const area=96*48
const contour=Float32Array.from({length:96},(_,x)=>70*Math.pow(Math.max(0,1-((x-47.5)/35)**2),.65))
let surfaces:{id:string;session:InferenceSession}|undefined
let contextKey=''
const packets=new Map<number,LipReply>()

function isFace(packet:LipReply):packet is Packet {
  return packet.faceRGB?.length===4*3*192*144&&packet.faceGaps?.length===4
}

function oralInput(prev:Packet,here:Packet,next:Packet,first:boolean){
  // Packets advance three frames and share one frame. Store six unique
  // samples, including a neighbour on either side of that shared frame.
  const frames=new Float32Array(6*4*area)
  for(let n=0;n<6;n++){
    const packet=n===0?prev:n===5?next:here
    const frame=n===0?(first?0:2):n===5?1:n-1
    const gap=packet.faceGaps[frame]
    for(let y=0;y<48;y++){
      const at=(n*4)*area+y*96
      for(let x=0;x<96;x++){
        for(let c=0;c<3;c++){
          frames[at+c*area+x]=packet.faceRGB[((frame*3+c)*144+y+26)*192+x+48]/255
        }
        const h=gap*contour[x],dy=y-19.5
        frames[at+3*area+x]=Math.floor(255*Math.max(0,Math.min(1,Math.min(h*.28+dy,h*.72-dy)+.45)))/255
      }
    }
  }
  const input=new Float32Array(4*3*4*area)
  for(let i=0;i<4;i++)input.set(frames.subarray(i*4*area,(i+3)*4*area),i*12*area)
  return input
}

const refCount=24,refStride=15*96*48,refKeys=6*refCount
let memory:{id:string;keys:Float32Array;bank:Float32Array;modelHash?:string}|undefined
let conditioned:{id:string;session:InferenceSession}|undefined

// Keep the original reference file for older projects. The optional bank
// belongs to the same approved performer and never replaces local profiles.
function readReference(lib:string,person:string,depth=false){
  const dir=personDir(lib,person)
  const extra=depth?builtinSpeakers.get(person)?.depthHash:undefined
  if(extra) {
    const alternate=readBank(dir,person,'mouth-depth.bin',extra)
    if(alternate)return alternate
  }
  return readBank(dir,person,'mouth-reference.bin')
}

function readBank(dir:string,person:string,name:string,expected?:string){
  const file=join(dir,name),meta=join(dir,'profile.json')
  if(!existsSync(file)||!existsSync(meta))return
  const info=statSync(file),manifest=statSync(meta)
  if(info.size!==8+refKeys*4+refCount*refStride||manifest.size>4096)return
  const id=JSON.stringify([file,info.mtimeMs,manifest.mtimeMs])
  if(memory?.id===id)return memory
  const target=JSON.parse(readFileSync(meta,'utf8'))
  const bytes=readFileSync(file)
  if(target.id!==person||(expected??target.referenceHash)!==checksum(bytes)||bytes.toString('ascii',0,8)!=='KBREF01\x00')return
  const keys=new Float32Array(refKeys)
  for(let i=0;i<refKeys;i++){
    keys[i]=bytes.readFloatLE(8+4*i)
    if(!(Math.abs(keys[i])<=1.001))return
  }
  const bank=new Float32Array(refCount*refStride)
  for(let i=0;i<bank.length;i++)bank[i]=bytes[i+8+refKeys*4]/255
  memory={id,keys,bank,modelHash:target.referenceModelHash}
  return memory
}

// The worker already validated the ID, checksum, length and key ranges for
// the neural decoder. Send one compact copy per cached actor, not per block.
// RGB is stored in pixel-unshuffle order (channel, sub-row, sub-column).
export function nativeMouthBank(lib:string, person:string,depth=false) {
  const refs=readReference(lib,person,depth)
  if(!refs)return
  const packed=new Uint8Array(refCount*refStride)
  for(let i=0;i<packed.length;i++)packed[i]=Math.round(255*refs.bank[i])
  return {keys:refs.keys.slice(),packed}
}

async function referenceInterior(lib:string,person:string,ort:Ort,x:Float32Array,layers:Float32Array,
                                 here:Packet,prev:Packet,next:Packet,first:boolean,depth=false):Promise<{pixels:Uint8Array;refined:boolean}|undefined>{
  if(here.articulation?.length!==20)return
  const refs=readReference(lib,person,depth)
  if(!refs)return
  // Existing speaker-specific networks retain precedence. The shared v2
  // renderer is opt-in for a clip. Missing assets keep the v1 path usable.
  const folder=join(lib,'lipsync-models','face-sequence')
  const refined=join(folder,'reference-v2.onnx')
  const newer=depth&&!refs.modelHash&&!process.env.KB_LIP_REFS&&existsSync(refined)
  const file=refs.modelHash ? join(personDir(lib,person),'reference.onnx')
    : process.env.KB_LIP_REFS||(newer?refined:join(folder,'reference-v1.onnx'))
  if(!existsSync(file))return
  const info=statSync(file)
  const id=JSON.stringify([file,info.size,info.mtimeMs,refs.modelHash])
  if(conditioned?.id!==id){
    if(info.size>2000000)return newer?referenceInterior(lib,person,ort,x,layers,here,prev,next,first,false):undefined
    const bytes=readFileSync(file)
    if(refs.modelHash&&refs.modelHash!==checksum(bytes))return
    if(newer&&checksum(bytes)!=='f551f3e2fb6728b46bc68bd07a1f8aef2ff95af34d11172b763bec0c9d8b9841')return referenceInterior(lib,person,ort,x,layers,here,prev,next,first,false)
    const session=await ort.InferenceSession.create(new Uint8Array(bytes),{
      executionProviders:['cpu'],intraOpNumThreads:2,interOpNumThreads:1,graphOptimizationLevel:'all'
    })
    await conditioned?.session.release()
    conditioned={id,session}
  }
  const query=new Float32Array(20)
  for(let i=0;i<4;i++){
    const a=i===0?(first?here.faceGaps[0]:prev.faceGaps[2]):here.faceGaps[i-1]
    const b=i===3?next.faceGaps[1]:here.faceGaps[i+1]
    query[i*5]=here.faceGaps[i]
    query[i*5+1]=Math.min(.2,Math.max(-.2,b-a))
    for(let j=0;j<3;j++)query[i*5+2+j]=here.articulation[i*5+j]
  }
  const result=await conditioned.session.run({
    sequence:new ort.Tensor('float32',x,[4,3,4,48,96]),
    surfaces:new ort.Tensor('float32',layers,[4,16,48,96]),
    query:new ort.Tensor('float32',query,[4,5]),
    keys:new ort.Tensor('float32',refs.keys,[refCount,6]),
    bank:new ort.Tensor('float32',refs.bank,[refCount,refStride])
  })
  return {pixels:packInterior(result.pixels?.data as Float32Array),refined:newer}
}

let painter:{id:string;session:InferenceSession}|undefined

// Visibility is computed from the unmodified packet. Never feed generated
// pixels into the next prediction, including when seeking backwards.
async function paintInterior(lib:string,ort:Ort,sequence:Float32Array,layers:Float32Array){
  const file=process.env.KB_LIP_PIXELS||join(lib,'lipsync-models','face-sequence','pixels-v1.onnx')
  if(!existsSync(file))return undefined
  const info=statSync(file)
  const id=JSON.stringify([file,info.size,info.mtimeMs])
  if(painter?.id!==id){
    if(info.size>2000000)throw Error('高清口腔像素模型过大')
    const session=await ort.InferenceSession.create(new Uint8Array(readFileSync(file)),{
      executionProviders:['cpu'],intraOpNumThreads:2,interOpNumThreads:1,graphOptimizationLevel:'all'
    })
    await painter?.session.release()
    painter={id,session}
  }
  const out=await painter.session.run({
    sequence:new ort.Tensor('float32',sequence,[4,3,4,48,96]),
    surfaces:new ort.Tensor('float32',layers,[4,16,48,96])
  })
  return packInterior(out.pixels?.data as Float32Array)
}

function packInterior(values:Float32Array){
  if(values?.length!==4*3*96*192)throw Error('高清口腔像素尺寸错误')
  const pixels=new Uint8ClampedArray(values.length)
  for(let i=0;i<values.length;i++){
    if(!(values[i]>=0&&values[i]<=1.00001))throw Error('高清口腔像素值异常')
    pixels[i]=values[i]*255
  }
  return new Uint8Array(pixels.buffer)
}

export async function streamMotion(work:LipWork,req:StreamRequest):Promise<LipReply>{
  if(!req.detail?.sequence||!req.detail.parts||!req.detail.temporal)return renderBlock(work,req)
  const file=process.env.KB_LIP_OCCLUSION||join(work.lib,'lipsync-models','face-sequence','occlusion-v1.onnx')
  if(!existsSync(file))return renderBlock(work,req)
  const info=statSync(file)
  const id=JSON.stringify([file,info.size,info.mtimeMs])
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const ort=require('onnxruntime-node') as Ort
  if(surfaces?.id!==id){
    if(info.size>2000000)throw Error('时序遮挡模型过大')
    const session=await ort.InferenceSession.create(new Uint8Array(readFileSync(file)),{
      executionProviders:['cpu'],intraOpNumThreads:2,interOpNumThreads:1,graphOptimizationLevel:'all'
    })
    await surfaces?.session.release()
    surfaces={id,session}
  }
  const audio=statSync(req.audio)
  const key=JSON.stringify([work.lib,req.audio,audio.size,audio.mtimeMs,req.detail,req.halo,req.coarticulation])
  if(contextKey!==key){packets.clear();contextKey=key}
  // A linear read needs one new 100 ms packet. Seeks always reconstruct
  // context from the requested file rather than reusing playback history.
  async function get(block:number){
    const value=packets.get(block)??await renderBlock(work,{...req,block})
    packets.delete(block)
    packets.set(block,value)
    if(packets.size>5)packets.delete(packets.keys().next().value!)
    return value
  }
  const here=await get(req.block)
  if(!isFace(here))return here
  const prev=req.block?await get(req.block-1):here,next=await get(req.block+1)
  if(!isFace(prev)||!isFace(next))return here
  const x=oralInput(prev,here,next,req.block===0)
  const out=await surfaces.session.run({sequence:new ort.Tensor('float32',x,[4,3,4,48,96])})
  const layers=out.surfaces?.data as Float32Array
  if(layers?.length!==4*16*area)throw Error('时序遮挡模型输出尺寸错误')
  const oralLayers=new Uint8Array(layers.length)
  for(let i=0;i<layers.length;i++){
    if(!(layers[i]>=0&&layers[i]<=1.00001))throw Error('时序遮挡模型输出异常')
    oralLayers[i]=Math.round(layers[i]*255)
  }
  if(req.detail.pixels&&req.detail.reference){
    const tile=await referenceInterior(work.lib,req.detail.person,ort,x,layers,here,prev,next,req.block===0,req.detail.depth)
    if(tile)return {...here,oralLayers,cavityRGB:tile.pixels,referenceUsed:true,...(tile.refined?{depthUsed:true}:{})}
  }
  const cavityRGB=req.detail.pixels?await paintInterior(work.lib,ort,x,layers):undefined
  return cavityRGB?{...here,oralLayers,cavityRGB}:{...here,oralLayers}
}

// A 100 ms hop contains only five new 20 ms predictions. Keep a small
// rolling cache per source and model, never decoded video or user audio.
const motionMemo=new Map<number,Prediction>()
let memoKey=''
async function renderBlock(work:LipWork,req:StreamRequest):Promise<LipReply>{
  const file=process.env.KB_LIP_STREAM_NET || join(work.lib,'lipsync-models','stream-mouth','stream-mouth.onnx')
  const infer=await predictor(file)
  // File previews use 3 extra measurements each side for a zero-phase
  // motion filter, plus two history frames and an interpolation endpoint.
  const margin=req.halo?3:req.detail?2:0
  const first=Math.max(0,req.block*5-5-margin)
  const offset=first*STEP-LEFT
  const data=new Float32Array(WINDOW+(req.block*5+8+margin-first)*STEP)
  const pad=Math.max(0,-offset)
  data.set(samples(work.ffmpeg,req.audio,Math.max(0,offset),data.length-pad,req.halo),pad)
  let memo:Map<number,Prediction>|undefined
  if(req.halo) {
    const stat=statSync(req.audio)
    const key=JSON.stringify([req.audio,stat.size,stat.mtimeMs,instance?.id,region?.key])
    if(memoKey!==key){motionMemo.clear();memoKey=key}
    memo=motionMemo
  }
  const raw:Prediction[]=[], speech:Prediction[]=[]
  for(let j=0;j+WINDOW<=data.length;j+=STEP){
    const at=offset+j
    const c=memo?.get(at)??await infer(data.subarray(j,j+WINDOW))
    if(memo){
      memo.set(at,c)
      if(memo.size>110)memo.delete(memo.keys().next().value!)
    }
    const i=raw.length
    raw.push(c)
    if(first+i>=req.block*5-3-margin)speech.push(smooth(raw[Math.max(i-2,0)],raw[Math.max(i-1,0)],c))
  }
  while(speech.length<12+2*margin)speech.unshift(speech[0])
  const gesture=req.halo&&req.coarticulation?{gestureBands:speechBands(data,req.block*5*STEP-offset,req.block)}:{}
  const halo=req.halo?{speechHalo:speech,...gesture}:{}
  if(req.detail){
    const articulation=req.detail.sequence&&(req.detail.articulation||req.detail.reference)
      ? await audioSurfaces(work.lib,data,req.block*5*STEP-offset):undefined
    return {speech:speech.slice(margin,margin+12),...halo,
      ...await inferOral(work.lib,req.detail,margin===2?speech:speech.slice(margin-2,margin+14)),articulation,provider:'cpu'}
  }
  const cues=req.quickCues?{articulation:await audioSurfaces(work.lib,data,req.block*5*STEP-offset)}:{}
  return {speech:margin?speech.slice(margin,margin+12):speech,...halo,...cues,provider:'cpu'}
}

// Five centred controls per time step. The last step is also the first
// sample of the next 100 ms block, including on a random seek.
let faceVideo:{id:string;session:InferenceSession}|undefined
let oral:{id:string;session:InferenceSession}|undefined
async function inferOral(lib:string,settings:NonNullable<Extract<LipRequest,{kind:'stream'}>['detail']>,speech:Prediction[]) {
  const id=personDir(lib,settings.person)
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const ort=require('onnxruntime-node') as Ort
  if(oral?.id!==id){
    const bytes=profileFile(id,'oral-unet.onnx')
    const session=await ort.InferenceSession.create(new Uint8Array(bytes),{
      executionProviders:['cpu'],intraOpNumThreads:2,interOpNumThreads:1,graphOptimizationLevel:'all'
    })
    await oral?.session.release()
    oral={id,session}
  }
  const {gateDb,response,closure,maxGap}=settings
  const guide={gateDb,response,closure,maxGap}
  const padded=speech.concat([speech[speech.length-1]])
  const controls=Array.from({length:10},(_,index)=>{
    const v=streamControls(padded.slice(index),0,guide)
    return [Number(v.__lipOpen)*settings.maxGap,Number(v.__lipRound),Number(v.__tongue),Number(v.__teeth)]
  })
  const input=new Float32Array(6*5*4)
  for(let i=0;i<6;i++)for(let j=0;j<5;j++)input.set(controls[i+j],(i*5+j)*4)
  const out=await oral.session.run({motion:new ort.Tensor('float32',input,[6,5,4])})
  const data=out.uv.data as Float32Array
  const plane=96*64
  const channels=data.length/(6*plane)
  if(channels!==6&&channels!==10&&channels!==14)throw Error('口腔模型输出尺寸无效')
  const packed=new Uint8ClampedArray(data.length)
  for(let i=0;i<data.length;i++){
    const c=Math.floor(i/plane)%channels
    packed[i]=c===5||c===8||c===9 ? 128+127*data[i] : 255*data[i]
  }
  const detail=new Uint8Array(packed.buffer)
  if(!settings.sequence)return {detail}
  if(faceVideo?.id!==id){
    const bytes=profileFile(id,'lower-rgb.onnx')
    const session=await ort.InferenceSession.create(new Uint8Array(bytes),{
      executionProviders:['cpu'],intraOpNumThreads:2,interOpNumThreads:1,graphOptimizationLevel:'all'
    })
    await faceVideo?.session.release()
    faceVideo={id,session}
  }
  // Sample the 50 Hz guide on a 30 Hz clock. Integer thirds ensure the
  // endpoint uses the same three rows in consecutive audio packets.
  const z=new Float32Array(24)
  for(let i=0;i<6;i++){
    const n=1+5*i,j=Math.floor(n/3),f=(n%3)/3
    for(let c=0;c<4;c++)z[i*4+c]=controls[j][c]*(1-f)+controls[j+1][c]*f
  }
  const parts=faceVideo.session.inputNames.includes('parts')
  const gains=settings.parts??[0,0,0,0,0,0,0,0]
  if(parts&&(gains.length!==8||!gains.every(x=>Number.isFinite(x)&&x>=0&&x<=1)))throw Error('分区控制值无效')
  const generated=await faceVideo.session.run({
    controls:new ort.Tensor('float32',z,[1,6,4]),
    ...(parts?{parts:new ort.Tensor('float32',Float32Array.from(gains),[1,8])}:{})
  })
  const rgb=generated.frames.data as Float32Array
  if(rgb.length!==4*3*192*144)throw Error('连续下半脸模型的输出尺寸无效')
  const bytes=new Uint8ClampedArray(rgb.length)
  for(let i=0;i<rgb.length;i++)bytes[i]=rgb[i]*255
  return {detail,faceRGB:new Uint8Array(bytes.buffer),faceGaps:[z[4],z[8],z[12],z[16]]}
}

