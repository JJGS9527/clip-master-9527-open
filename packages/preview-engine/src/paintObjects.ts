import { MAX_OBJECT_KEYS } from '@kb/project-schema'
import type { ObjectChange, ObjectDescriptor, ObjectState } from './objectLayers'
import type { MotionValues } from './motionParams'

type Ctx=CanvasRenderingContext2D
type Section = {
  id:string
  name:string
  startFrame?:number
  endFrame?:number
}
type Surface = () => HTMLCanvasElement | null
type SectionPainter = (section:Section, draw:(dest:Ctx)=>void, cache?:Surface)=>boolean
const sections=new WeakMap<Ctx,SectionPainter>()

// Give a reusable drawing routine its own indices. Legacy projects that stored
// the old drawImage indices still see precisely those operations.
export function paintSection(ctx:Ctx, section:Section, draw:(dest:Ctx)=>void, cache?:Surface) {
  if(sections.get(ctx)?.(section,draw,cache))return
  const image=cache?.()
  if(image)ctx.drawImage(image,0,0)
  else draw(ctx)
}
type Paint=(ctx:Ctx,seconds?:number)=>void
type Sample=Map<string,ObjectDescriptor>
let collecting:Sample|undefined
let legacyCapture=false
/** Discovery is synchronous. Do not keep a renderer or a project alive through this scope. */
export function inspectPaintNodes(paint:()=>void,legacy=false){
  const previous=collecting,oldMode=legacyCapture
  legacyCapture=legacy
  const nodes:Sample=new Map()
  collecting=nodes
  try{paint()}finally{collecting=previous;legacyCapture=oldMode}
  return [...nodes.values()]
}
export function registerPaintNode(node:ObjectDescriptor){
  if(!collecting||collecting.has(node.key))return
  if(collecting.size>=MAX_OBJECT_KEYS)throw Error('绘图对象超过 20000 项，请按分镜拆分')
  collecting.set(node.key,node)
}
export const inspectingObjects=()=>!!collecting
/** True only during object inspection or an edited draw, not the untouched fast path. */
export const capturingPaint = (ctx:Ctx) => sections.has(ctx)
const operations=new Set(['fillText','strokeText','drawImage','fill','stroke','fillRect','strokeRect'])
const paths=new Set(['moveTo','lineTo','closePath','rect','roundRect','arc','arcTo','bezierCurveTo','quadraticCurveTo','ellipse'])
const styles=['globalAlpha','globalCompositeOperation','filter','font','fontKerning','letterSpacing','textAlign','textBaseline','direction',
  'shadowColor','shadowBlur','shadowOffsetX','shadowOffsetY','lineWidth','lineCap','lineJoin','lineDashOffset','miterLimit','fillStyle','strokeStyle','imageSmoothingEnabled']
const labels:Record<string,string>={drawImage:'素材',fillText:'文字',strokeText:'描边文字',fill:'图形',stroke:'线条',fillRect:'色块',strokeRect:'边框'}
// Canvas does not expose the bounds of a Path2D. Record the local viewport
// when a reusable SVG is parsed, without holding on to discarded paths.
const viewports=new WeakMap<Path2D,readonly [number,number,number,number]>()
export function registerPaintViewport(path:Path2D,rect:readonly [number,number,number,number]) {
  viewports.set(path,rect)
}
type PathCommand = { method: string; matrix: DOMMatrix; args: unknown[] }

// Capture in output coordinates before applying the object's own transform.
// Cropped documents can put the centre of a header several screen widths away.
function paintAnchor(ctx:Ctx, matrix:DOMMatrix, method:string, args:unknown[], path:PathCommand[]) {
  let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity
  const point=(m:DOMMatrix,x:number,y:number)=>{
    const u=m.a*x+m.c*y+m.e, v=m.b*x+m.d*y+m.f
    if(!Number.isFinite(u)||!Number.isFinite(v))return
    left=Math.min(left,u);right=Math.max(right,u)
    top=Math.min(top,v);bottom=Math.max(bottom,v)
  }
  const box=(m:DOMMatrix,x:number,y:number,w:number,h:number)=>{
    point(m,x,y);point(m,x+w,y+h);point(m,x+w,y);point(m,x,y+h)
  }
  if(method==='fill'||method==='stroke'){
    const rect=args[0] instanceof Path2D?viewports.get(args[0]):undefined
    if(rect)box(matrix,...rect)
    for(const c of path) {
      const m=c.matrix, [x,y,r,h]=c.args as number[]
      if(c.method==='rect'||c.method==='roundRect')box(m,x,y,r,h)
      else if(c.method==='arc'||c.method==='ellipse'){
        const ry=c.method==='arc'?r:h
        box(m,x-r,y-ry,r*2,ry*2)
      } else if(c.method!=='closePath'){
        for(let i=0;i+1<c.args.length;i+=2)point(m,Number(c.args[i]),Number(c.args[i+1]))
      }
    }
  } else if(method.endsWith('Text')){
    const metrics=ctx.measureText(String(args[0]))
    const width=metrics.actualBoundingBoxLeft+metrics.actualBoundingBoxRight
    const height=metrics.actualBoundingBoxAscent+metrics.actualBoundingBoxDescent
    box(matrix,Number(args[1])-metrics.actualBoundingBoxLeft,Number(args[2])-metrics.actualBoundingBoxAscent,width,height)
  } else if(method==='drawImage'){
    const image=args[0] as {width?:number;height?:number}
    const i=args.length===9?5:1
    box(matrix,Number(args[i]),Number(args[i+1]),Number(args[i+2]??image.width),Number(args[i+3]??image.height))
  } else {
    box(matrix,Number(args[0]),Number(args[1]),Number(args[2]),Number(args[3]))
  }
  if(!Number.isFinite(left))return
  const fit=Math.min(1,ctx.canvas.width*.84/Math.max(1,right-left),ctx.canvas.height*.84/Math.max(1,bottom-top))
  return {x:(left+right)*.5,y:(top+bottom)*.5,fit}
}

function transform(ctx:Ctx,e:ObjectChange,anchor?:{x:number;y:number;fit:number}){
  const w=ctx.canvas.width,h=ctx.canvas.height
  const amount=anchor?Math.max(0,Math.min(1,e.center??0)):0
  const x=w/2+((anchor?.x??w/2)-w/2)*amount
  const y=h/2+((anchor?.y??h/2)-h/2)*amount
  const scale=(e.size??1)*(1+((anchor?.fit??1)-1)*amount)
  return new DOMMatrix().translate(w*(.5+(e.x??0)),h*(.5+(e.y??0))).rotate(e.angle??0).scale(scale).translate(-x,-y)
}
export function withPaintObjects(ctx:Ctx,v:MotionValues,paint:Paint,clock=0,localMasks=false) {
  const encoded=v.__objectState
  if(!collecting&&typeof encoded!=='string')return paint(ctx)
  const state:ObjectState|undefined=typeof encoded==='string'?JSON.parse(encoded):undefined
  if(!collecting&&!state)return paint(ctx)
  const allowed=new Set(state?.keys)
  const changes=new Map<string,ObjectChange[]>()
  const ranks=new Map<ObjectChange,number>()
  let edited=!!state?.reordered
  for(const [i,e] of (state?.items??[]).entries()){
    const entries=changes.get(e.key)??[]
    if(entries.length||Object.keys(e).length>2||Math.abs(e.time-clock)>1e-5)edited=true
    changes.set(e.key,[...entries,e])
    ranks.set(e,i)
  }
  if(!collecting&&!edited&&changes.size===allowed.size)return paint(ctx)
  const namespaces=new Set(state?.keys.map(key=>key.split('-')[0]))
  const legacySlots=state?.keys.some(key=>operations.has(key.split('/')[0]))
  const queue:{rank:number;run:()=>void}[]=[]
  // A retimed item may not be drawn at the base frame (e.g. a word entering later).
  // Discover the other clocks before painting and keep one callback per operation in a batch.
  const times=new Set((state?.items??[]).filter(e=>Math.abs(e.time-clock)>1e-5).map(e=>e.time))
  const delayed=new Map<ObjectChange,Map<number,()=>void>>()
  const slots=new Map<ObjectChange,Set<number>>()
  const plate=times.size?document.createElement('canvas'):undefined
  if(plate){
    plate.width=ctx.canvas.width;plate.height=ctx.canvas.height
    plate.getContext('2d')!.drawImage(ctx.canvas,0,0)
  }
  // 文档里的插图、装饰框在页面坐标内裁剪。平移/缩放时必须脱离原裁剪区后一起绘制。
  // 独立的转场蒙版和屏幕取景框仍然留在原坐标。
  const transformMasks=localMasks && !!state?.items.some(e=>e.x||e.y||e.angle||e.center||(e.size!=null&&e.size!==1))
  const execute=(target:Ctx,at?:number)=>{
    const counts:Record<string,number>={}
    let section:Section|undefined
    type Command=PathCommand
    type Mask={commands:Command[];matrix:DOMMatrix;args:unknown[]}
    let path:Command[]=[]
    let masks:Mask[]=[]
    const saved:Mask[][]=[]
    const deferred=!!state?.reordered||times.size>0||transformMasks
    const functions=new Map<string,Function>()
    const invoke=(key:string,args:unknown[])=>Reflect.apply(Reflect.get(target,key),target,args)
    function operation(method:string,args:unknown[]){
      const type=section?section.id+'-'+method:method
      const index=counts[type]??0
      counts[type]=index+1
      const key=type+'/'+index
      const text=method.endsWith('Text')?String(args[0]).slice(0,4096):undefined
      if(collecting){
        if(!collecting.has(key)){
          if(collecting.size>=MAX_OBJECT_KEYS)throw Error('绘图对象超过 20000 项，请按分镜拆分')
          const color=String(method.startsWith('stroke')?target.strokeStyle:target.fillStyle)
          collecting.set(key,{key,kind:text!=null?'text':method==='drawImage'?'image':'shape',
            name:((section?section.name+' · ':'')+(text?.trim()||labels[method])+' · '+(index+1)).slice(0,90),children:[],text,
            startFrame:section?.startFrame,endFrame:section?.endFrame,
            color:/^#[0-9a-f]{6}$/i.test(color)?color:undefined})
        }
        return invoke(method,args)
      }
      const family=type+'/*'
      const id=allowed.has(key)?key:allowed.has(family)?family:''
      if(!id)return at===undefined?invoke(method,args):undefined
      for(const e of changes.get(id)??[]){
        const moved=Math.abs(e.time-clock)>1e-5
        if(at!=null&&(!moved||e.time!==at))continue
        if(at==null&&moved){
          const registered=slots.get(e)??new Set<number>()
          registered.add(index)
          slots.set(e,registered)
          queue.push({rank:ranks.get(e)!,run:()=>delayed.get(e)?.get(index)?.()})
          continue
        }
        if(!deferred&&!moved&&Object.keys(e).length===2){invoke(method,args);continue}
        const matrix=target.getTransform()
        const isPath=(method==='fill'||method==='stroke')&&!(args[0] instanceof Path2D)
        const commands=isPath?path.slice():[]
        const anchor=e.center?paintAnchor(target,matrix,method,
          text!=null && e.text!=null?[e.text,...args.slice(1)]:args,commands):undefined
        const defer=deferred||moved
        const activeMasks=masks
        const props=defer?Object.fromEntries(styles.map(k=>[k,Reflect.get(target,k)])):undefined
        const dash=defer?target.getLineDash():undefined
        const draw=()=>{
          ctx.save()
          try{
            if(props){Object.assign(ctx,props);ctx.setLineDash(dash!)}
            const offset=transform(ctx,e,anchor)
            const rebuild=(map:DOMMatrix,list=commands)=>{
              ctx.beginPath()
              for(const cmd of list){
                ctx.setTransform(map.multiply(cmd.matrix))
                Reflect.apply(Reflect.get(ctx,cmd.method),ctx,cmd.args)
              }
            }
            // A deferred draw executes after the original save/clip/restore
            // block has closed. Recreate the intersection on the output context.
            if(defer)for(const mask of activeMasks){
              if(!(mask.args[0] instanceof Path2D))rebuild(transformMasks?offset:new DOMMatrix(),mask.commands)
              ctx.setTransform(transformMasks?offset.multiply(mask.matrix):mask.matrix)
              Reflect.apply(ctx.clip,ctx,mask.args)
            }
            if(isPath)rebuild(offset)
            ctx.setTransform(offset.multiply(matrix))
            if(e.alpha!=null)ctx.globalAlpha*=Math.max(0,Math.min(e.alpha,1))
            if(e.tint)ctx.fillStyle=ctx.strokeStyle=e.tint
            Reflect.apply(Reflect.get(ctx,method),ctx,text!=null&&e.text!=null?[e.text,...args.slice(1)]:args)
            if(isPath)rebuild(new DOMMatrix())
          }finally{ctx.restore()}
        }
        if(moved){
          const handlers=delayed.get(e)??new Map<number,()=>void>()
          handlers.set(index,draw)
          delayed.set(e,handlers)
          if(!slots.get(e)?.has(index))queue.push({rank:ranks.get(e)!,run:draw})
        }
        else if(defer)queue.push({rank:ranks.get(e)!,run:draw})
        else draw()
      }
    }
    const proxy=new Proxy(target,{
      set:(obj,key,value)=>Reflect.set(obj,key,value,obj),
      get(obj,key){
        const value=Reflect.get(obj,key,obj)
        if(typeof value!=='function'||typeof key!=='string')return value
        if(!functions.has(key)){
          if(operations.has(key))functions.set(key,(...args:unknown[])=>operation(key,args))
          else if(deferred&&key==='save')functions.set(key,()=>{saved.push(masks);target.save()})
          else if(deferred&&key==='restore')functions.set(key,()=>{masks=saved.pop()??masks;target.restore()})
          else if(deferred&&key==='reset')functions.set(key,()=>{saved.length=0;masks=[];path=[];target.reset()})
          else if(deferred&&key==='clip')functions.set(key,(...args:unknown[])=>{
            masks=[...masks,{commands:path.slice(),matrix:target.getTransform(),args}]
            return invoke(key,args)
          })
          else if(!collecting&&key==='beginPath')functions.set(key,()=>{path=[];target.beginPath()})
          else if(!collecting&&paths.has(key))functions.set(key,(...args:unknown[])=>{
            path.push({method:key,matrix:target.getTransform(),args});return invoke(key,args)
          })
          else functions.set(key,value.bind(obj))
        }
        return functions.get(key)
      }
    })
    sections.set(proxy,(part,draw,cache)=>{
      if(legacyCapture||!collecting&&!namespaces.has(part.id.split('-')[0]))return false
      const prefix=part.id+'-'
      if(!collecting&&legacySlots){
        if(!state!.keys.some(k=>k.startsWith(prefix)))return false
        // A user can expand the poster but keep an older, independently edited
        // host or border. The old drawImage slot still precedes those siblings.
        if(cache)counts.drawImage=(counts.drawImage??0)+1
      }
      // Keep the same CPU raster and clipping for local edits. Redraw this
      // surface only if one of its members changed. For cross-layer moves
      // record individual operations into the parent's ordered draw queue.
      if(cache&&!collecting&&!deferred){
        const dirty=state!.keys.some(k=>k.startsWith(prefix)&&
          (changes.get(k)?.length!==1||Object.keys(changes.get(k)![0]).length>2))
        if(!dirty){
          const layer=cache()
          if(layer){target.drawImage(layer,0,0);return true}
        }else{
          const layer=document.createElement('canvas')
          layer.width=target.canvas.width
          layer.height=target.canvas.height
          try{
            const surface=layer.getContext('2d',{willReadFrequently:true})
            if(surface){
              withPaintObjects(surface,v,inner=>paintSection(inner,part,draw),clock,localMasks)
              target.drawImage(layer,0,0)
              return true
            }
          }finally{layer.width=layer.height=0}
        }
      }
      const previous=section
      section=part
      if(cache)proxy.save()
      try{draw(proxy)}finally{
        if(cache)proxy.restore()
        section=previous
      }
      return true
    })
    try{paint(proxy,at)}finally{sections.delete(proxy)}
  }
  const buffers:HTMLCanvasElement[]=[]
  try{
    execute(ctx)
    for(const at of times){
      const buffer=document.createElement('canvas')
      buffers.push(buffer)
      buffer.width=ctx.canvas.width;buffer.height=ctx.canvas.height
      const aux=buffer.getContext('2d')!
      aux.drawImage(plate!,0,0)
      aux.setTransform(ctx.getTransform())
      execute(aux,at)
    }
    if(state?.reordered)queue.sort((a,b)=>a.rank-b.rank)
    for(const entry of queue)entry.run()
  }finally{
    if(plate)plate.width=plate.height=0
    for(const buffer of buffers)buffer.width=buffer.height=0
  }
}
