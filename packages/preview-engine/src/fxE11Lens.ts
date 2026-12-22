import type { Ctx } from './fxWgKit'

// 车灯失焦时呈圆斑。每帧只对当前镜头做圆形光圈积分，不缓存上一个机位的像素。
// 降采样后用行前缀和求各条弦上的亮度。立方近似保留夜景中高亮小点的颜色。
let surface:CanvasRenderingContext2D|undefined
let sums=new Float32Array()
const light=Float32Array.from({length:256},(_,i)=>(i/255)**3)
export function rackFocus(dst:Ctx,w:number,h:number,diameter:number,draw:(work:Ctx)=>void){
  if(diameter<=0||w<=0||h<=0)return false
  if(!surface)surface=document.createElement('canvas').getContext('2d',{willReadFrequently:true})??undefined
  const g=surface
  if(!g)return false
  const H=162,W=Math.min(512,Math.max(16,Math.round(w/h*H)))
  const pitch=(W+1)*3
  if(g.canvas.width!==W||g.canvas.height!==H){
    g.canvas.width=W;g.canvas.height=H
  }
  if(sums.length!==pitch*H)sums=new Float32Array(pitch*H)
  g.clearRect(0,0,W,H)
  g.save();g.scale(W/w,H/h);draw(g);g.restore()
  const frame=g.getImageData(0,0,W,H)
  const pixels=frame.data
  for(let y=0;y<H;y++){
    let rr=0,gg=0,bb=0
    for(let x=0,i=y*W*4,k=y*pitch+3;x<W;x++,i+=4,k+=3){
      sums[k]=rr+=light[pixels[i]]
      sums[k+1]=gg+=light[pixels[i+1]]
      sums[k+2]=bb+=light[pixels[i+2]]
    }
  }
  const r=Math.min(22,Math.max(1,H*diameter*.5)),n=Math.floor(r)
  const chord=Array.from({length:n+1},(_,i)=>Math.round(Math.sqrt(r*r-i*i)))
  for(let y=0;y<H;y++){
    const top=Math.max(0,y-n),bottom=Math.min(H-1,y+n)
    for(let x=0,i=y*W*4;x<W;x++,i+=4){
      let rr=0,gg=0,bb=0,count=0
      for(let row=top;row<=bottom;row++){
        const half=chord[Math.abs(row-y)]
        const l=Math.max(0,x-half),u=Math.min(W,x+half+1)
        const a=row*pitch+3*l,b=row*pitch+3*u
        rr+=sums[b]-sums[a];gg+=sums[b+1]-sums[a+1];bb+=sums[b+2]-sums[a+2]
        count+=u-l
      }
      pixels[i]=255*Math.cbrt(rr/count)
      pixels[i+1]=255*Math.cbrt(gg/count)
      pixels[i+2]=255*Math.cbrt(bb/count)
    }
  }
  g.putImageData(frame,0,0)
  dst.save();dst.globalAlpha*=Math.min(1,diameter/.021)
  dst.drawImage(g.canvas,0,0,w,h);dst.restore()
  return true
}

// 将甩动方向转到水平轴，每行积分一段连续的曝光轨迹，再按原角度贴回。
// 叠画若干幅放大的图会把霓虹拆成多个轮廓。这里逐像素求和，按有效像素权重处理画外部分。
let streak:CanvasRenderingContext2D|undefined
let lineSum=new Float64Array()
export function shutterPan(dst:Ctx,w:number,h:number,radians:number,distance:number,draw:(work:Ctx)=>void){
  if(distance*w<2||w<=0||h<=0){draw(dst);return}
  const scale=Math.min(1,(distance<.045?960:656)/Math.max(w,h))
  const cos=Math.abs(Math.cos(radians)),sin=Math.abs(Math.sin(radians))
  const W=Math.ceil(scale*(w*cos+h*sin))+6,H=Math.ceil(scale*(w*sin+h*cos))+6
  if(!streak)streak=document.createElement('canvas').getContext('2d',{willReadFrequently:true})??undefined
  const g=streak
  if(!g){draw(dst);return}
  if(g.canvas.width!==W||g.canvas.height!==H){g.canvas.width=W;g.canvas.height=H}
  g.clearRect(0,0,W,H)
  g.save();g.translate(W/2,H/2);g.rotate(-radians);g.scale(scale,scale);g.translate(-w/2,-h/2)
  draw(g);g.restore()
  const image=g.getImageData(0,0,W,H),p=image.data
  const r=Math.max(1,Math.round(scale*distance*w*.5)),core=Math.max(1,Math.round(r*.44))
  if(lineSum.length<4*(W+1))lineSum=new Float64Array(4*(W+1))
  const sums=lineSum
  for(let j=0;j<H;j++){
    const base=j*W*4
    let red=0,green=0,blue=0,weight=0
    for(let i=0,q=base,s=4;i<W;i++,q+=4,s+=4){
      const a=p[q+3]
      sums[s]=red+=a*p[q]*p[q]
      sums[s+1]=green+=a*p[q+1]*p[q+1]
      sums[s+2]=blue+=a*p[q+2]*p[q+2]
      sums[s+3]=weight+=a
    }
    for(let i=0,q=base;i<W;i++,q+=4){
      const l=4*Math.max(0,i-r),u=4*Math.min(W,i+r+1)
      const a=4*Math.max(0,i-core),b=4*Math.min(W,i+core+1)
      const total=sums[u+3]-sums[l+3]+sums[b+3]-sums[a+3]
      if(!total)continue
      for(let k=0;k<3;k++)p[q+k]=Math.sqrt((sums[u+k]-sums[l+k]+sums[b+k]-sums[a+k])/total)
      p[q+3]=255
    }
  }
  g.putImageData(image,0,0)
  dst.save();dst.translate(w*.5,h*.5);dst.rotate(radians);dst.scale(1/scale,1/scale)
  dst.drawImage(g.canvas,-W/2,-H/2);dst.restore()
}
