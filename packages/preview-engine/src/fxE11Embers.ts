import type { Ctx } from './fxWgKit'
import { clamp } from './motionLib/kit'

// 轻量的二维湍流场。直接从时间取样，往回拖时间线和逐帧导出使用相同的火舌及飞火位置。
const size=256
const field=new Float32Array(size*size)
let seed=21079
for(let j=0;j<field.length;j++){
 seed=seed*16807%2147483647
 field[j]=seed/2147483647-.5
}
function noise(x:number,y:number){
 const i=Math.floor(x),j=Math.floor(y),ix=i&255,i1=(i+1)&255
 const a=(j&255)*size,b=((j+1)&255)*size
 const u=x-i,v=y-j,s=u*u*(3-2*u),t=v*v*(3-2*v)
 return (field[a+ix]*(1-s)+field[a+i1]*s)*(1-t)+(field[b+ix]*(1-s)+field[b+i1]*s)*t
}

let layer:HTMLCanvasElement|undefined
export function burnThrough(c:Ctx,w:number,h:number,options:{
 time:number; close:boolean; step:number; strength:number; width:number; x:number; height:number; tint:string
}){
 const {time,close,step,strength,tint}=options
 const open=close?1-clamp((step-.71)/.29)**2:1
 if(strength<=0||open<=0)return
 const W=Math.min(574,Math.max(128,Math.round(w*.58))),H=Math.round(W*h/w)
 layer??=document.createElement('canvas')
 if(layer.width!==W||layer.height!==H){layer.width=W;layer.height=H}
 const g=layer.getContext('2d')!,buf=g.createImageData(W,H),px=buf.data
 const width=options.width*(close?.81:1),center=options.x+(close?.092:.0)
 const speed=time*5.4,base=close?1.01:.794,reach=(close?1.68:1)*options.height
 const x0=Math.max(0,Math.floor((center-width*1.26)*W)),x1=Math.min(W,Math.ceil((center+width*1.34)*W))
 for(let j=0;j<H;j++){
  const y=j/H,d=(base-y)/reach
  if(d>1.3||d<-.16)continue
  const depth=1-clamp(-d*7.2)
  const wind=(close?.017:-.038)*d+noise(speed*.59,3.6*d+speed*.44)*.031
  for(let i=x0;i<x1;i++){
   const x=i/W,rel=(x-center-wind)/width
   const a=11.7*rel,b=4*d-speed
   const vort=noise(a*.24+speed*.18,b*.65)
   const u=a+vort*(2+4*d)+.59*noise(a*.74,b*1.53)
   const wave=.85*noise(u*.48,b*.91)+.45*noise(u*1.16+.85,b*2.14+.6)+
     .195*noise(u*2.83-1.31,b*4.39)+.115*noise(u*6.2,b*9.4+speed)
   // 远景在骑车人两侧向上燃起。近景只留一束高光，与眼睛的明暗叠印。
   const q=rel+.23*wave
   const sides=close?Math.abs(q)*1.71:Math.min(Math.abs(q+.43)*1.7,Math.abs(q-.43)*2.34+.081)
   const tuck=close?1:clamp((Math.abs(rel)-.09)*5+.04+d*.41)
   const heat=depth*tuck*(1.13-.89*d-sides+.77*wave+.11*vort)
   if(heat<=.038)continue
   const k=4*(j*W+i)
   const rise=clamp((heat-.15)*1.41)
   px[k]=255*clamp(heat*3.2)
   px[k+1]=255*clamp(.047+1.14*rise)
   px[k+2]=255*clamp(.019+rise*rise*.88)
   px[k+3]=255*clamp((heat-.038)*1.79)
  }
 }
 g.putImageData(buf,0,0)
 c.save()
 c.globalCompositeOperation='screen'
 const glow=c.createRadialGradient(center*w,(base-.21)*h,w*.01,center*w,(base-.21)*h,width*w*1.21)
 glow.addColorStop(0,tint);glow.addColorStop(1,'rgba(188,40,0,0)')
 c.fillStyle=glow;c.globalAlpha*=strength*open*(.32+.10*Math.sin(time*45))
 c.fillRect(0,0,w,h)
 c.restore()
 c.save()
 c.globalCompositeOperation='screen'
 c.globalAlpha*=open*strength
 c.drawImage(layer,0,0,w,h)
 for(let j=0;j<78;j++){
  const life=(time*(.52+.51*(field[j]+.5))+field[j+631]+1)%1
  const x=center+width*(field[j+887]*2+.1*Math.sin(life*7+j))-.051*life
  const y=base-reach*life*(1+field[j+978]*.515)
  c.fillStyle='rgba(255,181,76,'+(.26+.67*(1-life))+')'
  c.fillRect(x*w,y*h,Math.max(.6,w*(.00063+.00059*field[j+302])),h*(.00186+.0032*field[j+777]))
 }
 c.restore()
}
