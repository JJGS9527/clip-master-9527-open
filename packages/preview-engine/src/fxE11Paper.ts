import type { Ctx } from './fxWgKit'
import { clamp } from './motionLib/kit'

// 在字形实心笔画内找距边沿较远、靠近视觉中心的一点。换字体或更换中英文字时重新求解。
const openings=new Map<string,[number,number]>()
export function inkFocus(font:string,text:string):[number,number]{
 const key=font+'\n'+text
 const previous=openings.get(key)
 if(previous)return previous
 const canvas=document.createElement('canvas')
 const w=480,h=128
 canvas.width=w;canvas.height=h
 const ctx=canvas.getContext('2d',{willReadFrequently:true})!
 ctx.font=font;ctx.textBaseline='middle';ctx.textAlign='center'
 const width=ctx.measureText(text).width
 if(width<1)return [0,0]
 const scale=Math.min(1,(w-8)/width)
 ctx.translate(w/2,h/2);ctx.scale(scale,1);ctx.fillText(text,0,0)
 const px=ctx.getImageData(0,0,w,h).data
 const field=new Float32Array(w*h)
 for(let j=1;j<h-1;j++)for(let i=1;i<w-1;i++){
  const k=j*w+i
  if(px[4*k+3]>173)field[k]=Math.min(field[k-w]+1,field[k-1]+1/scale)
 }
 let best=0
 let anchor:[number,number]=[0,0]
 for(let j=h-2;j>0;j--)for(let i=w-2;i>0;i--){
  const k=j*w+i
  const d=Math.min(field[k],field[k+w]+1,field[k+1]+1/scale)
  field[k]=d
  const x=(i+.5-w/2)/(width*scale),y=(j+.5-h/2)/96
  const value=d/(1+9*x*x+3*y*y)
  if(value>best){best=value;anchor=[x,y]}
 }
 if(openings.size>=64)openings.clear()
 openings.set(key,anchor)
 return anchor
}

// 轻薄纸纤维用固定种子生成，同一页纹理随纸移动，不在暗部引入逐帧闪烁。
let fibers:HTMLCanvasElement|undefined
function paperGrain(ctx:Ctx,w:number,h:number,k:number,amount:number){
 if(amount<=0)return
 if(!fibers){
  fibers=document.createElement('canvas')
  fibers.width=384;fibers.height=256
  const g=fibers.getContext('2d')!,img=g.createImageData(fibers.width,fibers.height)
  let seed=1765
  function random(){seed=seed*16807%2147483647;return seed/2147483647}
  for(let j=0;j<img.data.length;j+=4){
   const n=48+Math.round(random()*154)
   img.data[j]=n+6;img.data[j+1]=n;img.data[j+2]=n-8;img.data[j+3]=255
  }
  g.putImageData(img,0,0)
  for(let j=0;j<1160;j++){
   const x=random()*384,y=random()*256
   g.beginPath();g.moveTo(x,y);g.lineTo(x+(random()-.5)*9,y+(random()-.5)*2)
   g.lineWidth=.55;g.strokeStyle=j%2?'#fdf7d85e':'#462c193d';g.stroke()
  }
 }
 const tile=ctx.createPattern(fibers,'repeat')
 if(!tile)return
 ctx.save()
 ctx.globalAlpha*=amount
 ctx.globalCompositeOperation='overlay'
 ctx.fillStyle=tile
 ctx.translate(k*29%240,k*109%185)
 ctx.fillRect(-w,-h,w*3,h*3)
 ctx.restore()
}

type Page={
 k:number; step:number; x:number; y:number; size:number; copy:string; paper:string; zoom:number; words:string[]
 ink:string; fold:number; grain:number; bow:number; tilt:number; font:(height:number)=>string
}
export function paperLeaf(c:Ctx,w:number,h:number,q:Page){
 const {k,step,x,y,fold,grain,tilt,bow}=q
 const withState=(fn:()=>void)=>{c.save();fn();c.restore()}
 const blend=(l:number,r:number,pairs:[number,string][])=>{
  const grad=c.createLinearGradient(l*w,0,r*w,0)
  for(const [at,col] of pairs)grad.addColorStop(at,col)
  c.fillStyle=grad;c.fillRect(l*w,-h,(r-l)*w,h*3)
 }
 const fast=k<4||k>=10
 const at=Math.max(0,Math.min(5,k-4))
 const tone=['#ffbf652b','#84996022','#9c6b3b30','#ffe8b244','#ccad8838','#e696354a'][at]
 const rad=(degrees:number)=>degrees*Math.PI/180
 // 翻页按光线和位置分三段。落在六个词上时，前页仅扫过近边，直到切点都不遮住正文。
 const turn=fast?step:clamp((step-.56)/.44)
 const angle=fast?(-1.31+.42*Math.sin(k*1.1)+.37*step):[-.59,-.24,-1.53,.103,1.54,.55][at]
 const spin=rad(tilt*(angle+(step-.5)*(fast?.66:.16)))
 const axis=fast?.42+.12*Math.sin(k):[.18,.087,.035,.01,.094,.166][at]
 const travel=fast?.16*(.5-step):(.5-step)*q.zoom*.21
 const paper=()=>{
  c.fillStyle=q.paper;c.fillRect(-w,-h,w*3,h*3)
  c.fillStyle=tone;c.fillRect(-w,-h,w*3,h*3)
  blend(-.06,1.04,[[0,'#5729007a'],[.28,'#fff0c63b'],[.62,'#fff7c65c'],[.85,'#ffd99727'],[1,'#6132017a']])
  const spot=c.createRadialGradient(.53*w,.42*h,0,.53*w,.42*h,.565*w)
  spot.addColorStop(0,'#fff8d93d');spot.addColorStop(.56,'#fac8790d');spot.addColorStop(1,'#4b210645')
  c.fillStyle=spot;c.fillRect(-w,-h,w*3,h*3)
  paperGrain(c,w,h,k,grain)
 }
 withState(()=>{
  c.translate(w*(.5+travel),h*.5);c.rotate(spin);c.translate(-w*.5,-h*.5)
  paper()
  withState(()=>{
   c.globalAlpha*=fold
   blend(axis-.31,axis+.15,[[0,'#4b241200'],[.28,'#71340929'],[.59,'#76350b84'],[.649,'#281607de'],[.68,'#fff6cca4'],[.74,'#86441538'],[1,'#713b1100']])
   blend(axis-.07,axis+.038,[[0,'#4b180000'],[.54,'#180f034d'],[.62,'#401e02a1'],[.75,'#fff3e461'],[1,'#9a543400']])
  })
  // 页缘越近越虚。仅使用本片标题的字形，在快速翻动和微距页边留下失焦的油墨。
  if(q.words.length&&(fast||at===2||at===5))withState(()=>{
   c.fillStyle=q.ink;c.globalAlpha*=fast?.4:at===2?.25:.13
   c.font=q.font(h*(fast?.123:.063));c.textBaseline='middle';c.textAlign='left'
   c.filter='blur('+Math.max(.45,h*(fast?.026:.007))+'px)'
   const letters=q.words.join('   ')
   const rows=fast?4:3
   for(let j=0;j<rows;j++){
    const x0=fast?-.16+step*.18:at===2?.11:.87
    const y0=fast?.48+step*.3-j*.21:at===2?.205+j*.096:.38+j*.13
    c.fillText(letters,(x0-.036*j)*w,y0*h,w*1.05)
   }
  })
  if(!fast&&q.copy)withState(()=>{
   const size=q.size*h*[1.21,.96,1.038,1.29,1.03,1.23][at]
   const z=1+(at%2?-1:1)*q.zoom*(step-.5)
   c.font=q.font(size);c.textBaseline='alphabetic';c.textAlign='center'
   const m=c.measureText(q.copy)
   const fit=Math.min(z,w*.68/Math.max(1,m.width))
   const X=Math.max(m.width*fit/w/2+.055,Math.min(x,1-m.width*fit/w/2-.055))
   c.translate(w*(X+[.009,-.013,-.02,.006,.015,-.004][at]),h*(boundY(y,q.size)+[0,.018,.032,0,-.02,0][at]))
   c.transform(fit,0,-.074*(1-step),z,0,0)
   c.fillStyle=q.ink
   const Y=(m.actualBoundingBoxAscent-m.actualBoundingBoxDescent)*.5
   c.shadowBlur=h*.0021;c.shadowColor=q.ink;c.fillText(q.copy,0,Y)
   c.globalAlpha*=.115;c.fillText(q.copy,w*.001,Y+h*.0013)
  })
  // 贴着镜头的卷曲前页在不同落字上形成斜切的阴影，光带和正文之间有视差。
  withState(()=>{
   c.globalAlpha*=fold
   const edge=fast?.99-step*.68:[.948,.807,1.059,.982,.784,.923][at]-.034*step
   c.translate(w*.48,h*edge);c.rotate(rad(tilt*(fast?-.54:at===2?.21:-1.33)))
   const shadow=c.createLinearGradient(0,-.18*h,0,.22*h)
   shadow.addColorStop(0,'#672d0000');shadow.addColorStop(.32,'#70350034')
   shadow.addColorStop(.53,'#552405c6');shadow.addColorStop(.72,'#250f00f0');shadow.addColorStop(1,'#935021ea')
   c.fillStyle=shadow;c.fillRect(-w,-.2*h,w*2,1.55*h)
  })
  const p=fast?1.1-1.33*turn:1.16-.48*turn
  const radius=bow*(.36+.64*Math.sin(turn*Math.PI))
  const xAt=(v:number)=>p+tilt*.006*(.5-v)+radius*.73*(1-4*(v-.5)**2)
  const edge=(v:number)=>xAt(v)*w
  const path=(offset:number)=>{
   c.beginPath();c.moveTo(edge(-.15)+offset*w,-h*.15)
   for(let i=-14;i<=115;i++)c.lineTo(edge(i/100)+offset*w,h*i/100)
  }
  if(turn>0&&turn<1)withState(()=>{
   path(0);c.lineTo(2*w,1.15*h);c.lineTo(2*w,-h*.15);c.closePath()
   c.shadowColor='rgba(48,22,8,'+fold+')';c.shadowOffsetX=-w*radius*.41;c.shadowBlur=w*radius*.8
   c.fillStyle=q.paper;c.fill();c.shadowColor='transparent';c.clip()
   if(fast)blend(.02,1.04,[[0,'#8a653462'],[.52,'#ffe3aa30'],[1,'#40221199']])
   paperGrain(c,w,h,k+1,grain)
   const real=Math.max(.002,radius)
   for(let j=0;j<100;j++){
    const v=j/100,l=xAt(v)
    withState(()=>{
     c.beginPath();c.rect(0,j*h/100,w,h/100+1);c.clip()
     c.globalAlpha*=fold
     blend(l-.002,l+real*2.7,[[0,'#fff6dc'],[.12,'#fff9e8'],[.32,'#ab764c80'],[.54,'#60331691'],[.73,'#89654f4a'],[1,'#91644700']])
    })
   }
   path(0);c.lineWidth=Math.max(1,h*.002);c.strokeStyle='#fff4da';c.stroke()
  })
 })
}
function boundY(y:number,em:number){
 const margin=Math.min(.46,.16+em*.45)
 return Math.min(1-margin,Math.max(margin,y))
}
