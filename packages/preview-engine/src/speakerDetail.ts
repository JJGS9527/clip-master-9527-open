import {numParam,type MotionValues} from './motionParams'
import type {OralTexture} from './lipCavity'
import {ORAL_H,ORAL_W} from './lipData'

const plane=96*64
const byte=(x:number)=>Math.min(255,Math.max(0,Math.round(x)))
// Channels 10..13 are the four phases of a 2x subpixel luminance image.
// Keep the two legacy formats byte identical, including on random seeks.
function hdY(uv:Uint8Array,i:number,x:number,y:number){
  return uv[(10+(y&1)*2+(x&1))*plane+i]
}
const sat=(x:number)=>Math.max(0,Math.min(1,x))

export function speakerFrame(v:MotionValues,data:Uint8Array|undefined,mix:number){
  if(!data || (data.length!==36*plane && data.length!==60*plane && data.length!==84*plane))return
  const stride=data.length/6, hasFlow=stride>=10*plane
  const high=stride===14*plane?sat(numParam(v,'oralHigh',0))*mix:0
  const pos=Math.max(0,Math.min(5,numParam(v,'__speechPos',0)))
  const t=Math.min(4,Math.floor(pos)),a=t*stride,f=pos-t
  const uv=new Uint8Array(stride)
  for(let i=0;i<uv.length;i++)uv[i]=Math.round(data[a+i]*(1-f)+data[a+uv.length+i]*f)
  const ridge=sat(numParam(v,'lipRidges',0))*mix
  const velocity=hasFlow?sat(numParam(v,'lipVelocity',0))*mix:0
  const tip=hasFlow?sat(numParam(v,'tongueTip',0)):0
  const scale=high?2:1
  const rim=(velocity||ridge)?new Uint8Array(96*24*4*scale*scale):undefined
  if(rim)for(let i=0;i<rim.length/4;i++){
    const x=i%(96*scale),y=Math.floor(i/(96*scale))
    const j=Math.floor(x/scale)+96*(Math.floor(y/scale)+(y>=12*scale?40:0))
    const delta=high ? hdY(uv,j,x,y)-(.28*uv[j]+.59*uv[plane+j]+.13*uv[plane*2+j]):0
    rim[4*i]=byte(uv[5*plane+j]+high*delta*4)
    rim[4*i+1]=hasFlow?uv[8*plane+j]:128
    rim[4*i+2]=hasFlow?uv[9*plane+j]:128
    rim[4*i+3]=255
  }
  // Expected visible crown height and tongue centroid in the current
  // aperture. Use these to move the actual surfaces before depth testing.
  let upper=0,lower=0,tongue=0,centroid=0,tipWeight=0,tipX=0,tipY=0
  for(let j=0;j<40;j++)for(let x=24;x<72;x++){
    const i=12*96+j*96+x
    if(hasFlow){
      const bottom=Math.min(uv[3*plane+i],uv[6*plane+i])
      upper+=uv[3*plane+i]-bottom
      lower+=bottom
      const w=uv[7*plane+i]*(1-uv[3*plane+i]/255)
      tipWeight+=w
      tipX+=w*((x+.5)/96-.5)
      tipY+=w*(j+.5)/40
    }else{
      if(j<19)upper+=uv[3*plane+i]
      if(j>=26)lower+=uv[3*plane+i]
    }
    const weight=uv[4*plane+i]
    tongue+=weight
    centroid+=weight*(j+.5)/40
  }
  const norm=255*40*48
  return {uv,rim,ridge,velocity,high,tip:tip*sat(tipWeight/(255*56)),tipX:tipX/Math.max(1,tipWeight),
    tipY:tipY/Math.max(1,tipWeight),teeth:sat(numParam(v,'detailTeeth',0)),tongue:sat(numParam(v,'detailTongue',0)),
    upper:upper/norm,lower:lower/norm,lift:sat((1-centroid/Math.max(1,tongue))*1.6),confidence:sat(tongue/norm*6)}
}

export type MouthDetail=NonNullable<ReturnType<typeof speakerFrame>>

// Only tint the surface seen by the camera. In particular, never paste a
// second row of bright teeth across a projected tongue or the lower lip.
export function refineMouth(v:MotionValues,texture:OralTexture,frame:MouthDetail,gap:number){
  const {uv,teeth,tongue}=frame
  const light=numParam(v,'oralLight',1)
  const measured=texture.measured?sat(numParam(v,'dentition3D',0)):0
  const visible=sat((gap-.028)/.077)
  if(!visible||!(teeth||tongue||frame.tip||frame.high))return
  for(let y=0;y<ORAL_H;y++)for(let x=0;x<ORAL_W;x++){
    const q=y*ORAL_W+x,i=q+12*96
    const enamel=uv[i+3*plane]/255,soft=uv[i+4*plane]/255
    const edge=frame.tip?frame.tip*uv[i+7*plane]/255:0
    const weight=(mat:number|undefined)=>{
      if(mat===undefined)return enamel*teeth+soft*tongue+edge
      if(mat===3)return (soft*tongue+edge)*(1-enamel)
      return mat===1||mat===2 ? teeth*enamel*(1-soft) : 0
    }
    const w=weight(texture.surface?.material[q])*(1-measured)+measured*weight(texture.measured?.material[q])
    const feather=sat(Math.min(x,95-x)/15)*sat(Math.min(y,39-y)/4)
    const alpha=.87*sat(w)*feather*visible
    for(let c=0;c<3;c++){
      const j=4*q+c,prior=texture.pixels[j]
      texture.pixels[j]=Math.round(prior+alpha*(Math.min(255,uv[i+c*plane]*light)-prior))
    }
  }
  if(frame.high)refineHD(texture,frame,visible,measured,light)
}

// The depth and material buffers remain on the geometry grid. Reconstruct
// colour at 192x80 only after occlusion, without changing alpha or lip shape.
function refineHD(texture:OralTexture,frame:MouthDetail,visible:number,measured:number,light:number){
  const {uv,high}=frame, src=texture.pixels
  const w=ORAL_W*2,h=ORAL_H*2
  const dst=new Uint8Array(w*h*4)
  const material=measured>.5?texture.measured?.material:texture.surface?.material
  for(let y=0;y<h;y++){
    const v=Math.min(ORAL_H-1,Math.max(0,y*.5-.25))
    const y0=Math.floor(v),fy=v-y0,next=Math.min(y0+1,ORAL_H-1)
    for(let x=0;x<w;x++){
      const u=Math.min(ORAL_W-1,Math.max(0,x*.5-.25))
      const x0=Math.floor(u),fx=u-x0,x1=Math.min(x0+1,ORAL_W-1)
      const a=4*(y0*ORAL_W+x0),b=4*(y0*ORAL_W+x1),c=4*(next*ORAL_W+x0),d=4*(next*ORAL_W+x1)
      const q=(y>>1)*ORAL_W+(x>>1),i=q+12*96,j=4*(y*w+x)
      const target=hdY(uv,i,x,y)*light
      const delta=target-(.28*uv[i]+.59*uv[i+plane]+.13*uv[i+2*plane])*light
      const mat=material?.[q]
      const confidence=(mat===3?uv[4*plane+i]:mat===1||mat===2?uv[3*plane+i]:Math.max(uv[3*plane+i],uv[4*plane+i]))/255
      const gate=high*visible*sat(Math.min(x,w-1-x)/26)*sat(Math.min(y,h-1-y)/7)
      let lum=0
      for(let k=0;k<3;k++){
        const top=src[a+k]*(1-fx)+src[b+k]*fx
        const bot=src[c+k]*(1-fx)+src[d+k]*fx
        dst[j+k]=byte(top*(1-fy)+bot*fy)
        lum+=dst[j+k]*(k===0?.28:k===1?.59:.13)
      }
      const shift=gate*(.34*confidence*Math.max(-42,Math.min(42,target-lum))+
        (.35+.65*confidence)*Math.max(-12,Math.min(12,delta)))
      for(let k=0;k<3;k++)dst[j+k]=byte(dst[j+k]+shift)
      dst[j+3]=src[4*q+3]
    }
  }
  texture.pixels=dst
  texture.width=w
  texture.height=h
}
