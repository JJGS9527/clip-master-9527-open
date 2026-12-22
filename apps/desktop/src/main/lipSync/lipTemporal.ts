import { readFileSync } from 'node:fs'
import type { InferenceSession } from 'onnxruntime-node'
import { ORAL_H, ORAL_W, PATCH_BYTES, type LipShot } from '../../../../../packages/preview-engine/src/lipData'
import type { Ort } from './lipSyncIo'

const plane = ORAL_W * ORAL_H
type Frame = Pick<LipShot, 'time' | 'gap' | 'shot' | 'pixels'>
let model: { id: string; session: InferenceSession } | undefined

// Images are rectified into the same lip contour before stacking. Stop at the
// first discontinuity in either direction, even when the next frame reopens.
export function contextIndices(bank: Frame[], i: number, maxStep: number): number[] {
  const indices = [i,i,i,i,i]
  for (const d of [-1,1]) {
    let prev=i
    for (let k=1;k<=2;k++) {
      const j=prev+d, a=bank[prev], b=bank[j]
      if (j<0 || !b || b.shot!==a.shot || b.shot===undefined || b.pixels.length<plane*4 ||
        Math.min(a.gap,b.gap)<.035 || Math.abs(a.gap-b.gap)>.16 ||
        Math.abs(b.time-a.time)>maxStep) break
      indices[2+k*d]=prev=j
      indices[2+2*d]=j
    }
  }
  return indices
}

export async function restoreFrames<T extends Frame>(bank:T[], path:string, id:string, maxStep:number) {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const ort = require('onnxruntime-node') as Ort
  if (model?.id!==id) {
    const session=await ort.InferenceSession.create(new Uint8Array(readFileSync(path)), {
      intraOpNumThreads:3,executionProviders:['cpu']
    })
    await model?.session.release()
    model={session,id}
  }
  const out = bank.map(s=>({...s,restored:s.pixels.slice()}))
  const active=bank.flatMap((s,i)=>s.gap>.035 && s.pixels.length>=plane*4 ? [i]:[])
  for(let start=0;start<active.length;start+=16) {
    const group=active.slice(start,start+16)
    const data=new Float32Array(group.length*15*plane)
    group.forEach((i,n)=>{
      contextIndices(bank,i,maxStep).forEach((ix,t)=>{
        const pixels=bank[ix].pixels, begin=(n*15+t*3)*plane
        for(let c=0;c<3;c++) for(let q=0;q<plane;q++) data[begin+c*plane+q]=pixels[q*4+c]/255
      })
    })
    const frames=new ort.Tensor('float32',data,[group.length,15,ORAL_H,ORAL_W])
    const {color}=await model.session.run({frames})
    if (!color || color.data.length!==group.length*plane*3) throw new Error('五帧口腔模型输出尺寸不匹配')
    const values=color.data as Float32Array
    group.forEach((i,n)=>{
      const dst=out[i].restored
      for(let c=0;c<3;c++) for(let q=0;q<plane;q++) {
        dst[4*q+c]=Math.round(255*Math.max(0,Math.min(1,values[(n*3+c)*plane+q])))
      }
    })
    color.dispose()
    frames.dispose()
  }
  return out
}

export async function restorePatches(patches:Uint8Array[],times:{videoSec:number}[],path:string,id:string) {
  const bank=patches.map((pixels,i)=>{
    const info=pixels.length===PATCH_BYTES ? new DataView(pixels.buffer,pixels.byteOffset+plane*4) : null
    return {pixels,time:times[i].videoSec,gap:info?.getFloat32(0,true)??0,shot:info?.getFloat32(8,true)}
  })
  const dt=bank.slice(1).map((s,i)=>Math.abs(s.time-bank[i].time)).sort((a,b)=>a-b)
  const result=await restoreFrames(bank,path,id,Math.min(.145,1.48*(dt[Math.floor(dt.length/2)]||.0334)))
  return result.map(s=>s.restored)
}
