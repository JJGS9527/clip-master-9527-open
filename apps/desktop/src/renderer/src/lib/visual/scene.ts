import { normalizeScene, COMPATIBLE, type Scene,type VisualInput } from '../../../../shared/visualScene'
import {openEncoder,sendFrame} from '../characterHostTools'
import {createLayer} from './backends'
import {surface,type Layer} from './gpu'
import {time} from './geometry'

function annotate(g:CanvasRenderingContext2D,s:Scene,n:number,frame:number){
 const label=(txt:string,x:number,y:number,px:number,w:number,color=s.ink)=>{
  g.fillStyle=color;g.font='600 '+(px*n)+'px "'+s.font.replace(/["\\]/g,'')+'",serif'
  g.textAlign='center';g.textBaseline='middle';g.fillText(txt,x*n,y*n,w*n)
 }
 if(s.model==='flow')s.labels.forEach((txt,i)=>{
  const k=i/(s.labels.length-1),x=.5+.213*Math.sin(5.8*k-.9)
  label(txt,x+(x>.5?-.207:.207),.22+.56*k,Math.min(s.fontSize*.78,.42/s.labels.length),.295)
 })
 if(s.model==='chart'){
  s.values.forEach((v,i)=>{
   const w=.79/s.values.length,x=.105+(i+.5)*w
   if(s.labels[i])label(s.labels[i]!,x,.803,s.fontSize*.71,w*.96)
   label(String(v),x,.172,s.fontSize*.8,w*.94,i===s.values.length-1?s.accent:s.ink)
  })
 }
 if(s.model==='volcano'){
  if(s.labels[0])label(s.labels[0],.72,.39,.035,.28)
  if(s.labels[1])label(s.labels[1],.5,.802,.038,.17,s.paper)
 }
 if(s.title)label(s.title,.5,.081,s.fontSize,.89)
 if(!['volcano','flow','chart'].includes(s.model)&&s.labels.length){
  const i=Math.min(s.labels.length-1,Math.floor(Math.min(1,Math.abs(time(s,frame)))*s.labels.length))
  label(s.labels[i]||'',.5,.927,s.fontSize*.72,.87)
 }
}

export async function createScene(input:VisualInput){
 const s=normalizeScene(input),n=Math.min(s.width,s.height)
 const buffer=surface(n),b=buffer.getContext('2d',{willReadFrequently:true})!
 let actual=s.engine,layer:Layer|undefined
 const notes:string[]=[]
 const order=[s.engine,...(s.strict?[]:COMPATIBLE[s.model].filter(x=>x!==s.engine))]
 let tried=0
 async function prepare(){
  while(tried<order.length){
   actual=order[tried++]!
   try{layer=await createLayer(s,actual,b,n);return}
   catch(e){notes.push(actual+' '+String(e).slice(0,350))}
  }
  throw Error('绘图引擎不可用 '+notes.join(' / '))
 }
 await prepare()
 return {s,get engine(){return actual},notes,dispose(){layer?.dispose();layer=undefined},
  async paint(g:CanvasRenderingContext2D,frame:number){
   if(!Number.isInteger(frame)||frame<0||frame>=s.frames)throw Error('帧号超出场景')
   for(;;){
    b.setTransform(1,0,0,1,0,0);b.globalAlpha=1;b.clearRect(0,0,n,n)
    try{await layer!.draw(frame);break}
    catch(e){if(frame!==0||tried>=order.length)throw e;notes.push(actual+' '+String(e).slice(0,280));layer?.dispose();await prepare()}
   }
   g.save();g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,s.width,s.height)
   if(!s.transparent){g.fillStyle=s.paper;g.fillRect(0,0,s.width,s.height)}
   g.globalAlpha=s.opacity*(s.fade?Math.min(1,(frame+1)/(s.fps*s.fade),(s.frames-frame)/(s.fps*s.fade)):1)
   g.save();g.translate(s.width*s.cx,s.height*s.cy);g.rotate(s.angle*Math.PI/180);g.scale(s.scale,s.scale)
   g.drawImage(buffer,-n/2,-n/2)
   g.translate(-n/2,-n/2);annotate(g,s,n,frame);g.restore();g.restore()
  }}
}
export async function renderScene(input:VisualInput){
 const scene=await createScene(input),{s}=scene
 try{
  const enc=await openEncoder(s.transparent,s.width,s.height,s.fps,'','绘图_'+s.model+'_'+crypto.randomUUID().slice(0,8))
  const id=enc.info.jobId
  let closed=false
  try{
   for(let f=0;f<s.frames;f++){
    await scene.paint(enc.ctx,f)
    if(!await sendFrame(enc))throw Error('提交绘图帧失败')
   }
   if(enc.piped){await window.desktop.compositeFramePipeClose(id);closed=true}
   const out=await window.desktop.characterHostFinish(id,s.frames)
   if(!out.ok||!out.path)throw Error(out.message)
   const meta=await window.desktop.visualDraw({action:'save',job:crypto.randomUUID(),path:out.path,actual:scene.engine,scene:s})
   if(!meta.ok)scene.notes.push('场景参数保存失败 '+meta.message)
   return {path:out.path,actual:scene.engine,requested:s.engine,notes:scene.notes,frames:s.frames,recipe:meta.path}
  }catch(e){
   if(!closed&&enc.piped)await window.desktop.compositeFramePipeClose(id).catch(()=>{})
   await window.desktop.characterHostCancel(id).catch(()=>{});throw e
  }
 }finally{scene.dispose()}
}
