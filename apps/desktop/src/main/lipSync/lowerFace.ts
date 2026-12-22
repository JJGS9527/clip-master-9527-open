import { createHash } from 'node:crypto'
import { readFileSync,statSync } from 'node:fs'
import { join } from 'node:path'
import type { InferenceSession } from 'onnxruntime-node'
import type { Ort } from './lipSyncIo'
import type { LipRequest } from '../../../../../packages/preview-engine/src/lipData'
import type { LipPlan } from '../../../../../packages/preview-engine/src/fxLiveLips'
import { FACE_W as W, FACE_H as H, type LowerRig } from '../../../../../packages/preview-engine/src/lowerRig'
import { lipPixel } from '../../../../../packages/preview-engine/src/lipWarp'

export function readRig(path:string,mesh:string):LowerRig {
  if(!path.endsWith('.kb3d') || statSync(path).size>4*1024*1024)throw Error('下半脸模型文件无效')
  const data:LowerRig=JSON.parse(readFileSync(path,'utf8'))
  const hash=createHash('sha256').update(readFileSync(mesh)).digest('hex')
  if(data.version!==1 || data.mesh!==hash)throw Error('本人的三维模型与定位文件不匹配，请重新标定或关闭三维参数')
  const vector=(p:number[])=>p.length===3 && p.every(n=>Number.isFinite(n)&&Math.abs(n)<300)
  const n=data.indices.length
  if(!n || n>478 || data.indices.some(i=>!Number.isInteger(i)||i<0||i>=478) ||
    data.triangles.length>1500 || data.triangles.some(t=>t.length!==3||t.some(i=>i<0||i>=n||!Number.isInteger(i))) ||
    data.basis.length!==4||data.basis.some(b=>b.length!==n || !b.every(vector)) ||
    data.frames.length<1||data.frames.length>360 || data.frames.some(f=>!Number.isFinite(f.open+f.wide+f.scale+f.time) ||
      f.scale<.05||f.scale>8||f.rot.length!==3||!f.rot.every(vector)) ||
    data.crowns.length>32 || data.crowns.some(c=>c.xyz.length!==66||c.rgb.length!==66||!c.xyz.every(vector)||!c.rgb.every(vector)))
    throw Error('下半脸三维网格数据不完整')
  return data
}
const size=W*H
const clamp=(x:number,max=1)=>Math.min(max,Math.max(0,x))

// Rectify each source crop before applying the same inverse warp as the
// preview. Only a signed colour residual is returned, never a replacement face.
export function lowerCrop(rgb:Uint8Array,w:number,h:number,p:Float32Array) {
  const img=new Uint8Array(3*size)
  const cx=(p[156]+p[616])*.5,cy=(p[157]+p[617])*.5
  const ax=(p[616]-p[156])/70,ay=(p[617]-p[157])/70
  for(let j=0;j<H;j++)for(let i=0;i<W;i++){
    const x=clamp(cx+(i-95.5)*ax-(j-45.5)*ay,w-1.001),y=clamp(cy+(j-45.5)*ax+(i-95.5)*ay,h-1.001)
    const a=x%1,b=y%1,k=(Math.floor(y)*w+Math.floor(x))*3,l=k+3*w
    for(let c=0;c<3;c++)img[3*(j*W+i)+c]=Math.round(
      (rgb[k+c]*(1-a)+rgb[k+c+3]*a)*(1-b)+(rgb[l+c]*(1-a)+rgb[l+c+3]*a)*b)
  }
  return img
}
export function composeLower(src:Uint8Array,plan:LipPlan) {
  const p={...plan,cx:95.5,cy:45.5,width:70,cs:1,sn:0,sign:1,render:0}
  const dst=new Float32Array(size*3),q=new Float64Array(6)
  for(let j=0;j<H;j++)for(let i=0;i<W;i++){
    const id=j*W+i
    if(!lipPixel(p,i,j,q)){
      for(let c=0;c<3;c++)dst[id+size*c]=src[id*3+c]/255
      continue
    }
    const x=clamp(q[0],W-1.001),y=clamp(q[1],H-1.001)
    const k=(Math.floor(y)*W+Math.floor(x))*3,l=k+3*W,a=x%1,b=y%1
    for(let c=0;c<3;c++){
      let value=((src[k+c]*(1-a)+src[k+c+3]*a)*(1-b)+(src[l+c]*(1-a)+src[l+c+3]*a)*b)*q[2]
      if(q[5] && p.texture) {
        const {pixels,width,height}=p.texture
        const u=clamp(q[3]*width-.5,width-1.001),v=clamp(q[4]*height-.5,height-1.001)
        const m=(Math.floor(v)*width+Math.floor(u))*4+c,n=m+4*width,s=u%1,t=v%1
        const oral=(pixels[m]*(1-s)+pixels[m+4]*s)*(1-t)+(pixels[n]*(1-s)+pixels[n+4]*s)*t
        value+=q[5]*(oral-value)
      }
      dst[id+size*c]=value/255
    }
  }
  return dst
}

let session:InferenceSession|undefined
let loaded=''
type Frame={lower?:Uint8Array;shot:number}
type Sequence={faces:(Frame|null)[];first:number;fps:number}
export async function renderLower(req:Extract<LipRequest,{kind:'lower'}>,lib:string,reel:Sequence){
  const file=process.env.KB_LIP_LOWER_NET || join(lib,'lipsync-models','lower-face','lower-face.onnx')
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const ort=require('onnxruntime-node') as Ort
  const id=file+statSync(file).mtimeMs
  if(!session||loaded!==id){
    await session?.release()
    session=await ort.InferenceSession.create(new Uint8Array(readFileSync(file)),{intraOpNumThreads:3,executionProviders:['cpu']})
    loaded=id
  }
  const sequence=req.frames.map(({time,plan})=>{
    const i=Math.round((time-reel.first)*reel.fps),face=reel.faces[i]
    if(!plan || !face?.lower)return null
    return {time,shot:face.shot,patch:composeLower(face.lower,plan),open:plan.rows[67]-plan.rows[66]}
  })
  const count=sequence.length-4
  const input=new Float32Array(count*size*15)
  for(let i=0;i<count;i++){
    const middle=sequence[i+2]
    if(!middle)continue
    for(const dir of [-1,1]){
      let prior=middle
      for(let step=0;step<=2;step++){
        const next=sequence[i+2+step*dir]
        if(step && (!next || next.shot!==middle.shot || Math.abs(next.time-prior.time)>1.5/reel.fps ||
          Math.abs(next.open-prior.open)>.18 || (next.open<.025)!==(prior.open<.025))){
          for(let k=step;k<=2;k++)input.set(prior.patch,(5*i+2+k*dir)*3*size)
          break
        }
        if(!next)break
        input.set(next.patch,(5*i+2+step*dir)*3*size)
        prior=next
      }
    }
  }
  const tensor=new ort.Tensor('float32',input,[count,15,H,W])
  const {color}=await session.run({frames:tensor})
  const rgb=color.data as Float32Array
  if(rgb.length!==count*size*3)throw Error('下半脸时序模型输出尺寸不正确')
  const lower=Array.from({length:count},(_,i)=>{
    const centre=sequence[i+2]
    if(!centre)return new Uint8Array()
    const dst=new Uint8Array(size*4)
    for(let y=0;y<H;y++)for(let x=0;x<W;x++){
      const u=(x-95.5)/70,v=(y-45.5)/70,q=y*W+x
      const mask=clamp((1.01-Math.hypot(u/1.31,(v-.23)/1.14))/.21)*clamp((v+.62)/.3)*clamp((1.35-v)/.28)
      const contact=centre.open<.032 && Math.abs(u)<.55 && Math.abs(v)<.19
      for(let c=0;c<3;c++){
        const change=(rgb[(i*3+c)*size+q]-centre.patch[c*size+q])*255
        dst[4*q+c]=128+Math.round(58*Math.tanh(change/14.5)*mask*(contact?.16:1))
      }
      dst[4*q+3]=255
    }
    return dst
  })
  color.dispose();tensor.dispose()
  return {lower}
}
