import { mean, std, w0, b0, w1, b1, w2, b2 } from './spectralWeights'
import type { LipReply } from './lipData'

function layer(x:Float32Array,w:Float32Array,b:Float32Array,last=false){
  const y=new Float32Array(b.length)
  for(let j=0;j<y.length;j++){
    let v=b[j]
    for(let k=0;k<x.length;k++)v+=w[j*x.length+k]*x[k]
    y[j]=last?v:Math.tanh(v)
  }
  return y
}

// Predict the rapid component of the chin, perioral cheeks and corners.
// The short-time spectrum is relative to this syllable. The acoustic head
// is still responsible for closure, timing, silence and energy.
export function spectralGesture(reply:LipReply|undefined,pos:number,scale:number,rest:number,shift=0){
  const pcm=reply?.gestureBands,halo=reply?.speechHalo
  if(!pcm||pcm.length!==324||halo?.length!==18||!Number.isFinite(shift)||
      !(pos>=0&&pos<=5&&scale>0&&rest>.2))return
  const x=new Float32Array(170),base=new Float32Array(18)
  for(let j=0;j<7;j++){
    // Shift inside the centre frame's 240 ms window. Pin the outer
    // taps there to keep seeks symmetric at packet boundaries.
    const at=pos+Math.max(0,Math.min(12,2*j+shift))
    const h=Math.min(16,Math.floor(at)),f=at-h
    const a=halo[h],b=halo[h+1]
    if(a?.length!==6||b?.length!==6)return
    for(let k=0;k<6;k++){
      let v=a[k],r=b[k]
      if(k===5){v=Math.log10(.001+Math.max(0,v));r=Math.log10(.001+Math.max(0,r))}
      x[6*j+k]=v+f*(r-v)
    }
    const off=44+18*j
    let level=0
    for(let k=0;k<18;k++){
      const i=h*18+k
      const val=pcm[i]+(pcm[i+18]-pcm[i])*f
      x[off+k]=val
      level+=val
    }
    for(let k=0;k<18;k++){
      x[off+k]-=.75*level/18
      base[k]+=x[off+k]/7
    }
  }
  x[42]=scale;x[43]=rest
  for(let i=0;i<170;i++){
    if(i>=44)x[i]-=.58*base[(i-44)%18]
    if(!Number.isFinite(x[i]))return
    x[i]=Math.max(-3.5,Math.min(3.5,(x[i]-mean[i])/std[i]))
  }
  return layer(layer(layer(x,w0,b0),w1,b1),w2,b2,true)
}

// The lips open faster than the corners move. Use a shorter kernel for
// aperture than for width. Keep the original jaw and cheek impulses.
export function coordinatedGesture(reply:LipReply|undefined,pos:number,scale:number,rest:number){
  const center=spectralGesture(reply,pos,scale,rest)
  if(!center)return
  const before=spectralGesture(reply,pos,scale,rest,-1.87)
  const after=spectralGesture(reply,pos,scale,rest,1.87)
  if(before&&after){
    for(let k=4;k<8;k++){
      const amount=(k%2===1) ? .28 : .20
      center[k]+=amount*(before[k]+after[k]-2*center[k])
    }
  }
  return center
}
