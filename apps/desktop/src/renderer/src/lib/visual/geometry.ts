import type { Scene,Point,ElementSpec } from '../../../../shared/visualScene'
export type Shape={type:ElementSpec['type'];p:Point[];c:string;r:number;a:number}
const tau=Math.PI*2
const clamp=(x:number)=>Math.max(0,Math.min(1,x))
export const smooth=(x:number)=>clamp(x)**2*(3-2*clamp(x))
export const time=(s:Scene,f:number)=>f/Math.max(1,s.frames-1)*s.speed*s.direction+s.phase
export function layout(s:Scene,frame:number,lerp=(a:number,b:number,p:number)=>a+(b-a)*p,curve=smooth):Shape[]{
 const q:Shape[]=[],u=time(s,frame),t=u*tau,z=curve(Math.min(1,Math.abs(u)))
 const {ink,accent,secondary,count,stroke}=s
 const push=(type:Shape['type'],p:Point[],c:string,r:number,a=1)=>q.push({type,p,c,r,a})
 const disc=(x:number,y:number,r:number,c:string,a=1)=>push('disc',[[x,y]],c,r,a)
 const line=(p:Point[],c:string,w=.005,a=1)=>push('line',p,c,w*stroke,a)
 const steps=(n:number,fn:(k:number)=>Point)=>Array.from({length:n+1},(_,i)=>fn(i/n))
 if(s.model==='geometry'){
  for(const e of s.items){
   const start=e.begin??0,stop=e.end??1
   const progress=clamp(((s.direction<0?1+u:u)-start)/(stop-start))
   const mix=curve(progress)
   let dx=0,dy=0
   if(e.path){
    const pos=progress*(e.path.length-1),k=Math.min(e.path.length-2,Math.floor(pos))
    const a=e.path[k]!,b=e.path[k+1]!
    dx=lerp(a[0],b[0],pos-k);dy=lerp(a[1],b[1],pos-k)
   }
   const p=e.points.map(([x,y],i):Point=>[dx+lerp(x,e.to?.[i]?.[0]??x,mix),dy+lerp(y,e.to?.[i]?.[1]??y,mix)])
   push(e.type,p,e.color,e.size*(e.type==='line'?stroke:1),e.opacity)
  }
 }else if(s.model==='orbit'){
  disc(.5,.49,.091,accent,.13);disc(.5,.49,.061,accent)
  for(let i=count-1;i>=0;i--){
   const r=.135+.26*(i+1)/count,a=t*Math.pow(.295/r,1.5)+i*2.17
   const pt=(v:number):Point=>[.5+Math.cos(v)*r,.49+Math.sin(v)*r*.74]
   line(steps(96,j=>pt(j*tau)),ink,.002,.25)
   line(steps(20,j=>pt(a-.57+j*.57)),secondary,.006,.62)
   disc(...pt(a),.014+.006*(i%3),i%2?ink:secondary)
  }
 }else if(s.model==='pendulum'){
  const n=count
  for(let i=0;i<n;i++){
   const pin:Point=[.5,.22],r=.54-.21*i/n,a=s.amplitude*Math.cos(t*Math.sqrt(.54/r))
   const bob=(angle:number):Point=>[pin[0]+r*Math.sin(angle),pin[1]+r*Math.cos(angle)]
   const col=i%2?secondary:accent
   line(steps(55,k=>bob(s.amplitude*(2*k-1))),col,.003,.26)
   line([pin,bob(a)],ink,.004,.86)
   disc(...bob(a),.031,col);disc(...bob(a),.011,s.paper,.84)
  }
  disc(.5,.22,.015,ink)
 }else if(s.model==='waves'){
  for(let i=0;i<9;i++)line([[.1+.1*i,.22],[.1+.1*i,.78]],ink,.0015,.14)
  for(let i=0;i<5;i++)line([[.10,.22+.14*i],[.90,.22+.14*i]],ink,.0015,.14)
  line([[.09,.5],[.915,.5]],ink,.0035)
  const pt=(k:number):Point=>[.10+.8*k,.5-.18*s.amplitude*Math.sin(tau*k*count-t)]
  line(steps(200,pt),secondary,.009)
  const marker=pt(.37);line([[marker[0],.5],marker],accent,.006);disc(...marker,.021,accent)
 }else if(s.model==='particles'){
  for(let i=0;i<count;i++){
   const steps = Math.min(96,Math.abs(u)*96)
   let x=Math.sin(i*17.21)*.052, y=Math.cos(i*4.11)*.052
   for(let j=0;j<steps;j++){
    const seed=Math.sin(j*71.3+i*18.1+1.7)*43758.54,a=tau*(seed-Math.floor(seed))
    x+=Math.cos(a)*.051*Math.min(1,steps-j);y+=Math.sin(a)*.051*Math.min(1,steps-j)
   }
   const wall=(q:number)=>.5+.5*Math.sign(q)*(.8-Math.abs(.8-Math.abs(q)))
   disc(wall(x),wall(y),(.003+(i%6)/1050)*stroke,i%3?secondary:accent,.85)
  }
 }else if(s.model==='chart'){
  const m=Math.max(...s.values),d=.77/s.values.length
  s.values.forEach((v,i)=>{
   const h=.51*v/m*curve(Math.abs(u)*1.72-i*.59/s.values.length)
   const x=.115+(i+.12)*d
   push('polygon',[[x,.75],[x,.75-h],[x+.76*d,.75-h],[x+.76*d,.75]],i===s.values.length-1?accent:secondary,0)
  })
 }else if(s.model==='volcano'){
  push('polygon',[[.04,.84],[.41,.34],[.59,.34],[.96,.84]],ink,0,.78)
  const h=curve(Math.abs(u)*1.68)
  line([[.5,.8],[.5,.34]],s.paper,.082,.45)
  line([[.5,.8],[.5,.8-.46*h]],accent,.054)
  disc(.5,.79,.114,accent)
  for(let i=0;i<32;i++){
   const k=clamp((Math.abs(u)-.54)*2.5-i*.016)
   if(k)disc(.5+Math.sin(i*9)*.39*k,.33-.15*Math.sin(k*Math.PI)+.24*k*k,.005+.006*(i%2),accent,1-k)
  }
 }else if(s.model==='flow'){
  const pos=(k:number):Point=>[.5+.213*Math.sin(5.8*k-.9),.22+.56*k]
  line(steps(80,pos),ink,.006,.21)
  line(steps(80,j=>pos(j*z)),secondary,.009)
  s.labels.forEach((_,i)=>{
    const k=i/(s.labels.length-1)
    const [x,y]=pos(k),r=curve((z-k+.14)*5)
    disc(x,y,.046,s.paper);disc(x,y,.036,.01+r>.9?accent:secondary,.34+.66*r)
    disc(x,y,.014,s.paper)
  })
  disc(...pos(z),.02,ink)
 }
 return q
}
export function drawShapes(g:CanvasRenderingContext2D,arr:Shape[],size:number){
 for(const o of arr){
  g.globalAlpha=o.a;g.fillStyle=o.c;g.strokeStyle=o.c;g.beginPath()
  const [x,y]=o.p[0]!
  if(o.type==='disc')g.arc(size*x,size*y,o.r*size,0,tau)
  else if(o.type==='box')g.rect((x-o.r)*size,(y-o.r)*size,o.r*size*2,o.r*size*2)
  else o.p.forEach(([a,b],i)=>i?g.lineTo(size*a,size*b):g.moveTo(size*a,size*b))
  if(o.type==='line'){g.lineWidth=Math.max(.5,o.r*size);g.lineCap='round';g.lineJoin='round';g.stroke()}else g.fill()
 }
 g.globalAlpha=1
}
export async function svgFrame(g:CanvasRenderingContext2D,arr:Shape[],size:number){
 const shapes=arr.map(({p,c,r,type,a})=>{
  const [x,y]=p[0]!
  if(type==='disc')return '<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'" opacity="'+a+'"/>'
  if(type==='box')return '<rect x="'+(x-r)+'" y="'+(y-r)+'" width="'+2*r+'" height="'+2*r+'" fill="'+c+'" opacity="'+a+'"/>'
  const pts=p.map(v=>v.join(',')).join(' ')
  return type==='line'?'<polyline points="'+pts+'" stroke="'+c+'" stroke-width="'+r+'" fill="none" stroke-linecap="round" stroke-linejoin="round" opacity="'+a+'"/>':'<polygon points="'+pts+'" fill="'+c+'" opacity="'+a+'"/>'
 }).join('')
 const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1" width="'+size+'" height="'+size+'">'+shapes+'</svg>'
 const url=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml'}))
 try{const image=new Image();image.src=url;await image.decode();g.drawImage(image,0,0,size,size)}
 finally{URL.revokeObjectURL(url)}
}
