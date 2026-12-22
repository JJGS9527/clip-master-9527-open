import type {Scene,Engine} from '../../../../shared/visualScene'
import {layout,drawShapes,svgFrame,time} from './geometry'
import {surface,particles,globe,shader,type Layer} from './gpu'
import type {RiveCanvas} from '@rive-app/canvas-advanced'

let riveReady:Promise<RiveCanvas>|undefined
async function loadRive(){
 const [runtime,wasm]=await Promise.all([import('@rive-app/canvas-advanced'),import('@rive-app/canvas-advanced/rive.wasm?url')])
 const res=await fetch(wasm.default)
 if(!res.ok)throw Error('Rive WASM 加载失败')
 return runtime.default({locateFile:()=>wasm.default,wasmBinary:await res.arrayBuffer()})
}
async function rive(s:Scene,g:CanvasRenderingContext2D,n:number):Promise<Layer>{
 const file=await window.desktop.visualDraw({action:'rive',job:'rive',path:s.riveFile})
 if(!file.data)throw Error(file.message)
 const api=await (riveReady??=loadRive().catch(e=>{riveReady=undefined;throw e}))
 const data=await api.load(new Uint8Array(file.data))
 const art=s.artboard?data.artboardByName(s.artboard):data.defaultArtboard()
 if(!art){data.unref();throw Error('指定的 Rive 画板不存在')}
 const clip=s.animation?art.animationByName(s.animation):art.animationCount()?art.animationByIndex(0):undefined
 if(!clip){art.delete();data.unref();throw Error('没有找到指定的线性动画，请选择含时间线的 Rive 文件')}
 const player=new api.LinearAnimationInstance(clip,art)
 const target=surface(n),renderer=api.makeRenderer(target)
 const duration=player.duration>0 && player.fps>0 ? player.duration/player.fps : 0
 return {draw(frame){
  const t=(frame/s.fps*s.speed*s.direction+s.phase*s.seconds)
  player.time=duration ? ((t%duration)+duration)%duration : t<0 ? ((t%s.seconds)+s.seconds)%s.seconds : t
  player.advance(0);player.apply(1);art.advance(0)
  renderer.clear();renderer.save()
  renderer.align(api.Fit.contain,api.Alignment.center,{minX:0,minY:0,maxX:n,maxY:n},art.bounds)
  art.draw(renderer);renderer.restore();renderer.flush();api.resolveAnimationFrame()
  g.drawImage(target,0,0)
 },dispose(){player.delete();art.delete();renderer.delete();data.unref()}}
}
export async function createLayer(s:Scene,engine:Engine,g:CanvasRenderingContext2D,n:number):Promise<Layer>{
 const noop=()=>{}
 switch(engine){
 case 'svg':return {draw:f=>svgFrame(g,layout(s,f),n),dispose:noop}
 case 'motion-canvas':{
  const motion=await import('@motion-canvas/core')
  const clock=motion.createSignal(0)
  const timeline=motion.createSignal(()=>layout(s,clock(),motion.map,x=>motion.easeInOutCubic(Math.min(1,Math.max(0,x)))))
  return {draw(f){clock(f);drawShapes(g,timeline(),n)},dispose(){timeline.context.dispose();clock.context.dispose()}}
 }
 case 'd3':{
  const d3=await import('d3')
  const x=d3.scaleBand().domain(s.values.map((_,i)=>String(i))).range([.105*n,.895*n]).padding(.19)
  const h=d3.scaleLinear().domain([0,Math.max(...s.values)]).range([0,.5*n])
  return {draw(f){
   const u=Math.abs(time(s,f))
   s.values.forEach((v,i)=>{
    const z=d3.easeCubicOut(Math.max(0,Math.min(1,u*1.6-.5*i/s.values.length)))
    const height=h(v)*z,xx=x(String(i))!,y=.74*n-height
    g.fillStyle=i===s.values.length-1?s.accent:s.secondary
    g.beginPath();g.roundRect(xx,y,x.bandwidth(),height,Math.min(height/2,x.bandwidth()*.13));g.fill()
   })
  },dispose:noop}
 }
 case 'webgpu':return particles(s,g,n)
 case 'three':return globe(s,g,n)
 case 'shader':return shader(s,g,n)
 case 'rive':return rive(s,g,n)
 default:{
  const job=crypto.randomUUID()
  const started=await window.desktop.visualDraw({action:'open',job,scene:{...s,engine}})
  if(!started.ok)throw Error(started.message)
  return {async draw(frame){
   const r=await window.desktop.visualDraw({action:'frame',frame,job,shapes:layout(s,frame)})
   if(!r.ok||!r.data)throw Error(r.message||'无绘图帧')
   const bmp=await createImageBitmap(new Blob([new Uint8Array(r.data)],{type:'image/png'}))
   try{g.drawImage(bmp,0,0,n,n)}finally{bmp.close()}
  },dispose(){void window.desktop.visualDraw({action:'close',job}).catch(()=>{})}}
 }
 }
}
