import type {Box} from './fxWgKit'
import {paintPageMargin} from './pageMargin'

type Pen=CanvasRenderingContext2D
function ease(x:number){x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)}
// The two water samples stay pinned to the lake, with the same angle, diameter
// and horizontal reference. They are not temperature or depth measurements.
export function paintReadingInset(c:Pen,b:Box,score:string,t:number,strength:number,fade:number,speed:number,blue:string,gold:string,ink:string,labels:string){
 if(!score||!strength)return
 const row=score.split('|').map(r=>r.trim().split(/\s+/)).find(s=>+s[0]<=t&&t<+s[1])
 if(!row)return
 const [from,to,key,mark]=row
 const age=t-Number(from),until=Number(to)-t
 const elapsed=t-Number(mark)
 const appear=ease(age/fade),leave=ease(until/fade)
 const alpha=strength*appear*leave
 if(alpha<.002)return
 const k=Math.min(b.w/256,b.h/218),u=age*speed
 c.save();c.beginPath();c.rect(b.x,b.y,b.w,b.h);c.clip()
 c.globalAlpha*=alpha
 c.translate(b.x+b.w/2,b.y+b.h/2+k*(1-appear)*6);c.scale(k,k);c.translate(-128,-109)
 c.lineCap='round';c.lineJoin='round'
 function p(d:string,fill:string|CanvasGradient='',stroke='',w=1.5,op=1){
  const g=new Path2D(d);c.save();c.globalAlpha*=op
  if(fill){c.fillStyle=fill;c.fill(g)}
  if(stroke){c.strokeStyle=stroke;c.lineWidth=w;c.stroke(g)}
  c.restore()
 }
 function circle(x:number,y:number,r:number,fill:string,line='',width=1.3){
  c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=fill;c.fill()
  if(line){c.strokeStyle=line;c.lineWidth=width;c.stroke()}
 }
 const still=key==='lake',loss=key==='loss'
 if(still||loss){
  const toGlass=loss&&Number(mark)<Number(to)-.65?ease((elapsed+.22)/.46):0
  c.save();c.globalAlpha*=1-toGlass
  const white='#FAFCF2',deep='#27546A'
  const water=c.createLinearGradient(0,65,0,203)
  water.addColorStop(0,'#95D7D9');water.addColorStop(.52,blue);water.addColorStop(1,deep)
  if(loss)circle(181,58,21,gold)
  p('M9 68L40 37L61 53L94 19L139 59L153 48L176 60L201 37L245 70Z','#B0CBCC','#72969A')
  p('M63 52L94 19L118 40L102 34L96 43L87 35Z',white)
  p('M6 68Q36 42 74 61Q96 69 128 65T173 63Q210 44 249 67L238 81H20Z','#748F76')
  for(const [x,y,h] of [[25,69,27],[38,70,41],[50,68,20],[215,68,20],[226,69,34]])p('M'+x+' '+(y-h)+'l-8 '+h+'h16Z','#416E65')
  const basin='M10 71Q41 68 68 71T117 71T171 71T245 71Q231 96 225 130Q209 204 130 204Q61 206 40 155Q30 128 27 111Z'
  p(basin,water,deep,1.8)
  c.save();c.clip(new Path2D(basin))
  p('M8 76Q45 73 86 76T165 76T243 77','',white,2.4,.86)
  p('M19 105Q60 93 122 104T247 99M46 167Q66 158 110 166T228 159','',white,1,.31)
  for(let j=0;j<7;j++){
   const x=34+j*28+4*Math.sin(u*1.8+j)
   p('M'+x+' '+(82+j%3*4)+'h13','',white,1.8,.77)
  }
  if(still){
   const text=labels.split('/');c.font='600 21px "Source Han Serif SC","SimSun",serif';c.textAlign='left';c.textBaseline='middle'
   for(let j=0;j<2;j++){
    c.save();c.globalAlpha*=ease((elapsed+.28-j*.3)/.46)
    const y=113+j*47
    circle(86,y,17,j?gold:'#72BBE2',white,2.5)
    circle(81,y-6,4,'#FFFFFF98')
    c.fillStyle=white;c.shadowColor=deep;c.shadowBlur=2;c.fillText(text[j]??'',114,y,77);c.restore()
   }
  }else{
   for(let j=0;j<3;j++){
    const x=67+49*j,y=125+7*Math.sin(u*1.6+j)
    p('M'+x+' '+y+'q-8 8 0 17t0 17','',white,2,.65)
   }
  }
  c.restore()
  if(loss)for(let j=0;j<3;j++){
   const y=66-(u*15+j*12)%28,x=82+32*j
   p('M'+x+' '+y+'q6 -7 0 -15t0 -14l-5 8m5 -8l6 6','',gold,3.6,.86)
  }
  c.restore()
  if(toGlass)paintPageMargin(c,{x:0,y:0,w:256,h:218},'0 glass',t,toGlass,.97,speed,blue,gold)
 }else if(key==='time'){
  c.translate(127,109);circle(0,0,77,'#F6F4E8',blue,3.5)
  for(let i=0;i<12;i++){p('M0 -65v7','',ink,2);c.rotate(Math.PI/6)}
  c.save();c.rotate(1.8-4.3*ease((elapsed+.4)*speed/1.8));p('M0 6V-52','',gold,4.6);c.restore()
  p('M-34 23L0 0','',ink,5);circle(0,0,5,blue)
 }else if(key==='samples')paintPageMargin(c,{x:0,y:0,w:256,h:218},'0 glass',t,1,.98,speed,blue,gold)
 c.restore()
}
