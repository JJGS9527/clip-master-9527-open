import {mean, std, w0, b0, w1, b1, w2, b2} from './oralMotionWeights'
import type {FaceMeshFile} from './faceMeshCodec'
import {numParam, type MotionValues} from './motionParams'

const clamp=(x:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,x))
const sat=(x:number)=>clamp(x,0,1)
const soft=(x:number)=>{const a=sat(x);return a*a*(3-2*a)}

// All 7 measurements fall inside the same request halo at both endpoints
// of a 100 ms block. No frame history, even during a reverse seek.
function dense(x:Float32Array,w:Float32Array,b:Float32Array,last=false) {
  const y=new Float32Array(b.length)
  for(let j=0;j<y.length;j++){
    let t=b[j]
    for(let k=0;k<x.length;k++)t+=x[k]*w[j*x.length+k]
    y[j]=last ? j<4?t:1/(1+Math.exp(-t)) : Math.tanh(t)
  }
  return y
}

export function oralMotionHead(x:Float32Array) {
  const z=new Float32Array(mean.length)
  if(x.length!==z.length)return
  for(let i=0;i<x.length;i++) {
    if(!Number.isFinite(x[i]))return
    z[i]=clamp((x[i]-mean[i])/std[i],-3.5,3.5)
  }
  return dense(dense(dense(z,w0,b0),w1,b1),w2,b2,true)
}

export function dynamicPose(halo:number[][]|undefined,v:MotionValues,gap:number,width:number,scale:number,rest:number) {
  if(!halo||halo.length!==18||!(width>0&&scale>0&&rest>0))return
  const pos=clamp(numParam(v,'__speechPos',0),0,5)
  const i=Math.min(4,Math.floor(pos)),f=pos-i
  const x=new Float32Array(47)
  for(let k=0;k<7;k++){
    const a=halo[i+2*k],b=halo[i+2*k+1]
    if(!a||!b||a.length<6||b.length<6)return
    for(let j=0;j<6;j++) {
      const t=a[j]+f*(b[j]-a[j])
      x[6*k+j]=j===5?Math.log10(.001+Math.max(0,t)):t
    }
  }
  x.set([gap,1-width/rest,gap/scale,scale,rest],42)
  const p=oralMotionHead(x)
  if(!p)return
  return {jaw:clamp(p[0],-2,2)*.042,lift:clamp(p[1],-2,2)*.012,pull:clamp(p[2],-2,2)*.013,
    corner:clamp(p[3],-2,2)*.028,cavity:p[4],tongue:p[5],tip:p[6],enamel:p[7]}
}

export type DynamicPose=NonNullable<ReturnType<typeof dynamicPose>>

type Sample={jaw:number;lift:number;pull:number;corner:number;pitch:number;turn:number;gap:number;width:number}
const motion=new WeakMap<FaceMeshFile,Map<number,Sample|null>>()
function sample(f:FaceMeshFile,i:number,cache:Map<number,Sample|null>){
  if(cache.has(i))return cache.get(i)
  const {header:h,coords,weights}=f
  if(i<0||i>=h.count||!(weights[i]>=181)||!(h.scale>0))return
  const off=956*i
  const x=(j:number)=>coords[off+2*j]*h.w/h.scale
  const y=(j:number)=>coords[off+2*j+1]*h.h/h.scale
  const dx=x(263)-x(33),dy=y(263)-y(33),d=dx*dx+dy*dy
  const w=Math.hypot(x(308)-x(78),y(308)-y(78))/Math.sqrt(d)
  if(!(d>225&&w>.245&&w<.8))return
  const down=(j:number)=>((y(j)-y(2))*dx-(x(j)-x(2))*dy)/d
  const along=(j:number)=>((x(j)-x(2))*dx+(y(j)-y(2))*dy)/d
  const z={jaw:down(152),lift:.25*(down(216)+down(436)+down(212)+down(432)),
    pull:.25*(along(436)-along(216)+along(432)-along(212)),
    corner:.5*(down(78)+down(308)),pitch:-down(33),turn:along(4)-along(33)-.5,
    gap:clamp((down(14)-down(13))/w,0,.6),width:w}
  const ok=Math.abs(z.turn)<.31&&z.jaw>.37&&z.jaw<1.22
  if(cache.size>2400)cache.clear()
  cache.set(i,ok?z:null)
  return ok?z:null
}

// Estimate only the old syllable movement in the lower face. The short
// kernel and neutral kernel share a time stamp and are clipped to a shot.
// A slow nod or a change of gaze should survive replacing the voice.
export function carrierMuscles(f:FaceMeshFile,time:number,index:number,rest:number):MotionValues {
  const h=f.header
  if(h.points!==478||index<0||index>=h.count||!(rest>.23)||!Number.isFinite(time))return {}
  let first=0,last=h.count-1
  for(const cut of h.cuts??[]) {
    if(cut<=index)first=Math.max(first,cut)
    else last=Math.min(last,cut-1)
  }
  let cache=motion.get(f)
  if(!cache){cache=new Map();motion.set(f,cache)}
  const z=sample(f,index,cache)
  if(!z)return {}
  const wide=new Float64Array(8),near=new Float64Array(8)
  let s=0,n=0,count=0
  const step=Math.max(1/90,Math.min(1/12,1/(h.fps||30)))
  const radius=Math.ceil(.44/step)+1
  for(let i=Math.max(first,index-radius);i<=Math.min(last,index+radius);i++) {
    const a=sample(f,i,cache)
    if(!a)continue
    const dt=h.times[i]-time
    if(Math.abs(dt)>.44)continue
    const st=Math.max(.022,step*.74)
    const w=Math.exp(-.5*(dt/.183)**2)
    const fast=Math.exp(-.5*(dt/st)**2)
    const r=[a.jaw,a.lift,a.pull,a.corner,a.pitch,a.turn,a.gap,a.width]
    for(let j=0;j<8;j++){wide[j]+=w*r[j];near[j]+=fast*r[j]}
    s+=w;n+=fast;count++
  }
  if(!(s>2&&n>.3&&count>5))return {}
  const d=(j:number)=>near[j]/n-wide[j]/s
  const dp=d(4),dy=d(5)
  const trust=soft((count-5)/6)*(1-soft((Math.abs(dp)-.015)/.038))*(1-soft((Math.abs(dy)-.018)/.052))
  // Suppress pitch contamination without subtracting the slow jaw pose.
  return {__measuredJaw:clamp((d(0)+.59*dp+.19*dy)/rest,-.104,.104)*trust,
    __measuredCheek:clamp((d(1)+.46*dp+.07*dy)/rest,-.048,.048)*trust,
    __measuredPull:clamp((d(2)+.062*dp+.055*dy)/rest,-.033,.033)*trust,
    __measuredCorner:clamp((d(3)+.28*dp+.117*dy)/rest,-.075,.075)*trust,
    __hingeNeutral:wide[6]/s,__smileNeutral:wide[7]/s}
}
