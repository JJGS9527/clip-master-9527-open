/** 人物叙事 的透明演示和手绘贴纸。窗口与整片共用同一画法。 */
import type { DemoData } from './pushKit'
type C = CanvasRenderingContext2D
type Rect = { x:number; y:number; w:number; h:number }
const tau = Math.PI*2
const unit = (x:number) => Math.max(0,Math.min(1,x))
export const land = (x:number) => 1-(1-unit(x))**3
export const FIGURES = ['因果接力','分支选择','双向汇合','循环关系','核心辐射','前后对照','层层拆解','阶梯推进','交集关系','观察焦点','逐项核对','证据叠放','层级漏斗','四格拆分','关键词放大','观点碰撞','数据对照','趋势折线','数值聚焦','问题与答案']
export const MARKS = ['手绘追踪圈','惊叹火花','灵感星芒','疑问弹跳','雨滴','雪晶','暖阳','回声弧线','放大镜']
export function path(c:C, points:number[][], col:string, lw:number) {
  c.beginPath()
  points.forEach(([x,y],i)=>i?c.lineTo(x!,y!):c.moveTo(x!,y!))
  c.lineWidth=lw; c.strokeStyle=col; c.lineJoin='round'; c.lineCap='round'; c.stroke()
}
function dot(c:C,x:number,y:number,r:number,col:string) {
  c.beginPath();c.arc(x,y,r,0,tau);c.fillStyle=col;c.fill()
}
export function label(c:C,str:string,x:number,y:number,sz:number,max:number,col:string,weight=900,font='Noto Sans SC') {
  if(!str||max<=0)return
  c.save();c.fillStyle=col;c.textAlign='center';c.textBaseline='middle'
  c.font=weight+' '+sz+'px "'+font+'", "Microsoft YaHei", sans-serif'
  const size=Math.min(sz,sz*max/Math.max(1,c.measureText(str).width))
  c.font=weight+' '+size+'px "'+font+'", "Microsoft YaHei", sans-serif'
  c.fillText(str,x,y, max);c.restore()
}
export function mark(c:C,id:number,x:number,y:number,r:number,col:string,t:number,p=1){
  if(r<=0||p<=0)return
  c.save();c.translate(x,y);const s=r/50;c.scale(s,s)
  c.lineCap='round';c.lineJoin='round';c.strokeStyle=col;c.fillStyle=col;c.lineWidth=5
  c.shadowColor='#0b142980';c.shadowBlur=r*0.07;c.shadowOffsetY=r*0.04
  if(id===0||id===8){
    c.rotate(-0.18);c.beginPath();c.ellipse(0,0,43,id===8?43:34,0,-1.6,-1.6+tau*p*1.05);c.stroke()
    if(id===0){c.lineWidth=2;c.beginPath();c.ellipse(-3,1,48,29,0,-2,-2+5*p);c.stroke()}
    else path(c,[[29,31],[55,58]],col,10)
  }else if(id===1||id===3){
    c.rotate(0.18*Math.cos(t*8));label(c,id===1?'!':'?',0,0,95,80,col)
  }else if(id===2){
    c.rotate(.25*Math.sin(t*4))
    for(const [a,b,r0] of [[0,0,37],[-34,-24,13],[32,22,10]] as const){
      const k=r0*(1+0.12*Math.sin(t*8+a)); c.beginPath()
      c.moveTo(a,b-k);c.quadraticCurveTo(a+3,b-3,a+k,b);c.quadraticCurveTo(a+3,b+3,a,b+k)
      c.quadraticCurveTo(a-3,b+3,a-k,b);c.quadraticCurveTo(a-3,b-3,a,b-k);c.fill()
    }
  }else if(id===4){
    c.rotate(0.25);c.beginPath();c.moveTo(0,-48);c.bezierCurveTo(-9,-22,-31,2,-28,18)
    c.bezierCurveTo(-22,58,30,46,28,15);c.quadraticCurveTo(28,1,0,-48);c.fill();dot(c,-13,12,6,'#fff')
  }else if(id===5||id===6){
    c.rotate(t*.25)
    for(let i=0;i<(id===5?6:10);i++){
      c.rotate(tau/(id===5?6:10));path(c,[[0,id===5?0:34],[0,46]],col,5)
      if(id===5)path(c,[[-12,37],[0,27],[12,37]],col,4)
    }
    if(id===6)dot(c,0,0,24,col)
  }else {
    for(let j=1;j<4;j++){c.globalAlpha*=.83;c.beginPath();c.arc(-30,0,j*20,-.71,.71);c.stroke()}
  }
  c.restore()
}

export function figure(c:C,k:number,b:Rect,d:DemoData,p:number,t:number,accent:string,ink:string,font='Noto Sans SC') {
  if(p<=0||b.h<=0||b.w<=0)return
  const words=(d.items?.length?d.items:[d.a,d.b,d.note]).filter((x):x is string=>!!x).slice(0, k===13?4:k===5||k===8||k===15||k===19?2:5)
  const title=d.title||(!words.length?d.a:'')||''
  const nums=d.nums??[]
  if(!words.length&&nums.length) words.push(...nums.map(x=>String(x)+(d.unit||'')))
  const z=Math.min(b.w/900,b.h/425)
  c.save();c.translate(b.x+b.w/2,b.y+b.h/2);c.scale(z,z)
  c.shadowColor='rgba(0,0,0,.65)';c.shadowBlur=z*9;c.shadowOffsetY=z*3
  c.globalAlpha*=land(p*4)
  const n=words.length,u=d.unit||''
  if(!n){label(c,title,0,0,98,855,accent,900,font);c.restore();return}
  if(title)label(c,title,0,-151-24*(1-land(p*4)),56,840,ink,900,font)
  c.translate(0,title?44:0)
  const col=(j:number)=>j===(d.hi??n-1)?accent:ink
  const a=(j:number)=>land((p-.48*j/n)*2)
  const say=(j:number,x:number,y:number,size:number,max:number,color=col(j))=>{
    c.save();c.globalAlpha*=a(j);label(c,words[j]!,x,y+(1-a(j))*30,size,max,color,800,font);c.restore()
  }
  const xs=(j:number)=>820*((j+.5)/n-.5)
  const ys=(j:number)=>300*((j+.5)/n-.5)
  const line=(x:number,y:number,x1:number,y1:number,q:number)=>{
    c.save();c.globalAlpha*=.7
    const xx=x+(x1-x)*q,yy=y+(y1-y)*q
    path(c,[[x,y],[xx,yy]],accent,4)
    c.translate(xx,yy);c.rotate(Math.atan2(y1-y,x1-x));path(c,[[-13,-9],[0,0],[-13,9]],accent,4);c.restore()
  }
  if((k===16||k===17)&&nums.length===n&&n>1){
    const hi=Math.max(0,...nums),lo=Math.min(0,...nums),span=hi-lo||1
    const zero=73+lo*160/span
    const y=(i:number)=>zero-nums[i]!*160/span*a(i)
    path(c,[[-410,zero],[410,zero]],ink,1.6)
    words.forEach((_,i)=>{
      const x=xs(i)
      if(k===16){c.fillStyle=col(i);c.fillRect(x-105/n,zero,210/n,y(i)-zero)}
      else {if(i)path(c,[[xs(i-1),y(i-1)],[x,y(i)]],accent,5);dot(c,x,y(i),9,col(i))}
      label(c,String(nums[i])+u,x,y(i)-28,34,760/n,ink,800,font);say(i,x,120,40,766/n)
    })
  }else if(k===18&&nums.length){
    label(c,String(nums[0])+u,0,-22,146*land(p*2),795,accent,900,font)
    if(words[0]!==u&&!words[0]!.startsWith(String(nums[0])))say(0,0,105,50,725,ink)
  }else if((k===1||k===2||k===4)&&n>1){
    const flip=k===2?-1:1
    const mid=k===4?0:-232*flip
    say(0,mid,0,62,300,accent)
    for(let j=1;j<n;j++){
      const x=k===4?(j%2?-1:1)*312:226*flip,y=k===4?(j>2?97:-97):302*((j-.5)/(n-1)-.5)
      if(k===2)line(x+149,y,mid-159,0,a(j))
      else line(mid+Math.sign(x)*152,0,x-Math.sign(x)*150,y,a(j))
      say(j,x,y,48,275,ink)
    }
  }else if(k===3){
    c.save();c.globalAlpha*=.75;c.strokeStyle=accent;c.lineWidth=4;c.beginPath();c.ellipse(0,0,245,87,0,-1.57,-1.57+tau*land(p));c.stroke();c.restore()
    words.forEach((_,i)=>{const angle=tau*i/n-Math.PI/2;say(i,295*Math.cos(angle),121*Math.sin(angle),44,238)})
  }else if(k===6||k===10||k===11||k===12||k===19){
    words.forEach((_,i)=>{
      const y=ys(i),x=k===11?(i-(n-1)/2)*30:0
      const w=k===12?760-410*i/n:700
      c.save();c.globalAlpha*=a(i)
      if(k===10)path(c,[[-370,y],[-355,y+12],[-335,y-14]],accent,6)
      else {c.fillStyle=col(i);c.globalAlpha*=.16;c.beginPath();c.roundRect(x-w*a(i)/2,y-128/n,w*a(i),256/n,k===19?64:10);c.fill()}
      c.restore();say(i,x,y,Math.min(58,205/n),w-32)
    })
  }else if(k===13){
    words.forEach((_,i)=>{
      const x=(i%2-.5)*418,y=(Math.floor(i/2)-.5)*140
      c.save();c.globalAlpha*=a(i)*.18;c.fillStyle=col(i);c.beginPath();c.roundRect(x-200,y-64,400,128,16);c.fill();c.restore()
      say(i,x,y,51,370)
    })
  }else if(k===8||k===5||k===15){
    words.forEach((_,j)=>{
      const x=n===1?0:(j===0?-1:1)*(k===8?170:229)*(1.2-.2*a(j))
      if(k===8){c.beginPath();c.ellipse(x,0,217,128,0,0,tau*a(j));c.strokeStyle=col(j);c.lineWidth=4;c.stroke()}
      say(j,x,0,69,k===8?246:340)
    })
    if(k!==8&&n===2)label(c,k===15?'×':'↔',0,0,65,85,ink)
  }else {
    words.forEach((_,i)=>{
      const x=xs(i),y=k===7?-ys(i)*.8:0
      if(i&&k===0)line(x-474/n,y,x-346/n,y,a(i))
      if(k===7)path(c,[[x-365/n,y+48],[x+365/n,y+48]],col(i),6)
      if(k===9&&i===(d.hi??n-1))mark(c,0,x,y,Math.min(136,421/n),accent,t,a(i))
      say(i,x,y,k===14?i===n-1?108:50:64,(k===0?630:764)/n)
    })
  }
  c.restore()
}

/** 竖屏演示页把过长的因果链改成逐项展开。数值由原稿给出，柱高共用零点。 */
export function verticalFigure(c:C,k:number,W:number,H:number,d:DemoData,p:number,t:number,accent:string,ink:string,font:string){
  const items=d.items??[]
  if(![0,5,14,16].includes(k)||items.length<2||items.length>4)return false
  c.save()
  c.translate(W/2,H*.34)
  const s=Math.min(W/720,H/1200)
  c.scale(s,s)
  const n=items.length
  c.globalAlpha*=land(4*p)
  const light=c.createRadialGradient(155*Math.cos(t*.26),-80,4,0,0,528)
  light.addColorStop(0,'#2897c733');light.addColorStop(1,'#2897c700')
  c.fillStyle=light;c.fillRect(-380,-500,760,1000)
  for(let i=0;i<3;i++){
    c.save();c.translate(-310,235);c.rotate(.12*Math.cos(t*.21+i));c.beginPath()
    c.ellipse(0,0,470+i*70,290+i*45,-.68,0,tau)
    c.strokeStyle='rgba(121,216,255,.13)';c.lineWidth=1.5;c.stroke();c.restore()
  }
  if(d.title)label(c,d.title,0,-275-26*(1-land(p*3)),52,636,accent,800,font)
  const a=(i:number)=>land((p-.54*i/n)*2.3)
  if(k===16&&d.nums?.length===n&&d.nums.every(v=>v>=0)){
    const max=Math.max(1,...d.nums),values=d.nums
    items.forEach((str,i)=>{
      c.save();c.globalAlpha*=a(i)
      const x=636*((i+.5)/n-.5),width=290/n,y=145-280*a(i)*values[i]!/max
      const col=i===n-1?accent:ink
      const g=c.createLinearGradient(0,y,0,182)
      g.addColorStop(0,col);g.addColorStop(1,'#527ba257')
      c.fillStyle=g;c.beginPath();c.roundRect(x-width/2,y,width,145-y,9);c.fill()
      label(c,String(values[i])+String(d.unit??''),x,y-44,67,568/n,col,900,font)
      label(c,str,x,207,44,583/n,ink,700,font)
      c.restore()
    })
  } else {
    items.forEach((str,i)=>{
      c.save();c.globalAlpha*=a(i)
      const y=50+(i-(n-1)/2)*Math.min(186,488/n)
      const col=i===n-1?accent:ink
      if(i>0 && k!==5){
        const mid=y-Math.min(186,488/n)/2
        path(c,[[-15,mid-7],[0,mid+5],[15,mid-7]],accent,4)
      }
      label(c,str,0,y+(1-a(i))*26,i===n-1?81:65,600,col,900,font)
      c.restore()
    })
  }
  c.restore()
  return true
}
