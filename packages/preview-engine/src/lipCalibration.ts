import { mean, std, w1, b1, w2, b2 } from './lipCalibrationWeights'
import { numParam, type MotionValues } from './motionParams'
import type { MouthProfile } from './mouthProfile'

const clamp=(x:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,x))

// Four bracketing predictions are already available on both sides of a
// 100 ms packet. No playback history, additional audio reads or GPU session.
export function articulationAt(speech:number[][],pos:number) {
  if(speech.length<12 || !Number.isFinite(pos))return
  const at=clamp(pos,0,5), i=Math.min(4,Math.floor(at)), f=at-i
  const x=new Float64Array(24)
  for(let k=0;k<4;k++){
    const a=speech[i+2*k],b=speech[i+2*k+1]
    if(!a||!b||a.length<6||b.length<6)return
    for(let j=0;j<6;j++){
      const v=a[j]+(b[j]-a[j])*f
      if(!Number.isFinite(v))return
      const n=6*k+j
      const feature=j===5?Math.log10(.001+Math.max(0,v)):v
      x[n]=clamp((feature-mean[n])/std[n],-3,3)
    }
  }
  const y=b2.slice()
  for(let n=0;n<b1.length;n++){
    let h=b1[n]
    for(let k=0;k<x.length;k++)h+=w1[n][k]*x[k]
    h=Math.tanh(h)
    for(let j=0;j<4;j++)y[j]+=h*w2[j][n]
  }
  return {gap:clamp(y[0],0,1.24),purse:clamp(y[1],-.095,.24),
    enamel:clamp(y[2],0,1),contact:1/(1+Math.exp(-y[3]))}
}

export function restControls(profile?:MouthProfile) {
  if(!profile)return {}
  const c=profile.coupling
  return {__restWidth:profile.width,__restGap:profile.gap,__restPart:profile.parted,
    __restLine:profile.baseline,__restLift:profile.lift,__restCenter:profile.height,
    __lipTop:profile.top,__lipBottom:profile.bottom,
    ...(c?{__jawOpen:c.open,__jawWide:c.wide,__cornerOpen:c.cornerOpen,__cornerWide:c.cornerWide,
      __upperOpen:c.upperOpen,__upperWide:c.upperWide,__avgGap:c.meanGap,__avgWidth:c.meanWidth,
      __avgHeight:c.meanHeight,__avgUpper:c.meanUpper}:{})}
}

export function calibratedLips(speech:number[][],pos:number,profile?:MouthProfile,halo?:number[][],v:MotionValues={}) {
  const q=articulationAt(speech,pos)
  if(!q)return {}
  let edge=1
  if(halo?.length===18&&pos>=0&&pos<=5&&halo.every(t=>Number.isFinite(t?.[2]))){
    // Average motion, not RGB. The identical six neighbouring taps are
    // available at either side of a block, including reverse seeks.
    const amount=clamp(numParam(v,'response',54)/96,0,1)
    const threshold=clamp(numParam(v,'closure',.46),.12,.92)
    const soft=Math.min(.22,threshold)
    const base=Math.min(4,Math.floor(pos)),frac=pos-base
    const center={...q}
    for(let k=-3;k<=3;k++){
      const j=6+base+k
      const contact=halo[j][2]+(halo[j+1][2]-halo[j][2])*frac
      edge=Math.min(edge,clamp((threshold-contact)/soft,0,1)+Math.abs(k)*(.21-.083*amount))
      if(!k)continue
      const point=articulationAt(halo.slice(3+k),pos)
      if(!point)continue
      const w=amount*([0,.204,.095,.03][Math.abs(k)])
      q.gap+=w*(point.gap-center.gap)
      q.purse+=w*(point.purse-center.purse)
      q.enamel+=w*(point.enamel-center.enamel)
      q.contact+=w*(point.contact-center.contact)
    }
  }
  const rest:MotionValues=restControls(profile)
  if(profile?.spreadWidth){
    const x=clamp((q.gap-.28)/.45,0,1)
    rest.__archWidth=profile.width
    rest.__restWidth=profile.width+profile.spreadWidth*x*x*(3-2*x)
  }
  if(profile?.roundGap)rest.__roundGap=profile.roundGap
  return {__spokenGap:q.gap,__spokenWidth:q.purse,__spokenContact:q.contact,__spokenTeeth:q.enamel,__contactCap:edge,
    ...rest}
}
