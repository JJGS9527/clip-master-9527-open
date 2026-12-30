import type { ObjectChange, ObjectState } from '@kb/preview-engine'
import { headings,type BallKit } from './ballLayers'
import { openBallRig,type Rig } from './ballGL'
import { drawCommand,drawWide,transformObject,type Op } from './ballPaint'

type Context={width:number;height:number;fps:number;inputs:HTMLCanvasElement[]}
type Draw={rank:number;position:number;op:Op;edit:ObjectChange;pick?:number}
type Program={
  first:number; end:number; ops:(Op|number)[][]; branches:Record<string,string>
}
const isWide=(key:string)=>key.startsWith('ball-')
const unchanged=(e:ObjectChange,time:number)=>Object.keys(e).length===2&&Math.abs(e.time-time)<1e-5
function makeCanvas(w:number,h:number){
  const element=document.createElement('canvas')
  element.width=w;element.height=h
  return element
}
function parse<T>(info:{data:Uint8Array}):T{
  return JSON.parse(new TextDecoder().decode(info.data)) as T
}

export async function mountBallMotion(raw:unknown,{width,height,inputs,fps}:Context){
  const kit=raw as BallKit
  if(!kit||!kit.version||!kit.title||!headings[kit.style]||inputs.length!==1||
    !(kit.rate>=.8&&kit.rate<=1.25)||!Number.isInteger(kit.shot)||kit.shot<0)throw Error('无效的眼镜球分镜')
  const canvas=makeCanvas(width,height)
  const ctx=canvas.getContext('2d')!
  const original=inputs[0]
  const w=kit.wide?Math.round(width*876/1280):Math.min(width,Math.round(height*9/16))
  // The source was rendered with supersampling. Keep thin strokes, glasses
  // rims and subpixel text edges stable at preview sizes.
  const raster=Math.max(1,Math.min(1080,Math.max(540,Math.round(w*2))))
  const story=makeCanvas(raster,Math.max(1,Math.round(raster*16/9)))
  const base=story.getContext('2d')!
  const textures=new Map<string,ImageBitmap>()
  let rig:ReturnType<typeof openBallRig>|undefined
  let ready:Promise<Awaited<ReturnType<typeof open>>>|undefined
  let disposed=false
  async function open(){
    const read=(part:number)=>window.desktop.readBallVisual(kit.title,part,kit.version)
    const [a,b]=await Promise.all([read(1),read(kit.shot+2)])
    const {textures:source}=parse<{textures:Record<string,string>}>(a)
    const data=parse<Program>(b)
    if(!a.shader||!data.ops.length||data.first!==kit.sourceStart||data.end!==kit.sourceEnd)
      throw Error('分镜与原始场景不符')
    const previous=new Map<number,Op>()
    const layers=data.ops.map(row=>row.map(entry=>{
      if(typeof entry==='number'){
        const old=previous.get(entry)
        if(!old)throw Error('缺少上一帧的绘制数据')
        return old
      }
      previous.set(entry[0],entry)
      return entry
    }))
    const needed=new Set<string>()
    for(const ops of layers)for(const op of ops)if(op[1]==='texture')needed.add(String(op[2][2]))
    for(const actor of needed){
      const bytes=Uint8Array.from(atob(source[actor]),ch=>ch.charCodeAt(0))
      const pic=await createImageBitmap(new Blob([bytes],{type:'image/png'}))
      if(disposed)pic.close()
      else textures.set(actor,pic)
    }
    return {layers,branches:data.branches,shader:a.shader}
  }
  async function render(t:number,state?:ObjectState){
    if(disposed)return
    ctx.reset()
    const frame=Math.round(t*fps)
    const members=new Map<string,ObjectChange[]>()
    const ranks=new Map<ObjectChange,number>()
    for(const [i,e] of (state?.items??[]).entries()){
      const list=members.get(e.key)??[]
      list.push(e);members.set(e.key,list);ranks.set(e,i)
    }
    const intact=(key:string)=>{
      const list=members.get(key)
      if(list?.length)return list.length===1&&unchanged(list[0],t)
      const span=kit.spans[key]
      return span&&(frame<span[0]||frame>=span[1])
    }
    const still=!state||(!state.reordered&&state.keys.every(k=>isWide(k)||intact(k)))
    if(!state||still&&(!kit.wide||state.keys.every(k=>!isWide(k)||intact(k)))){
      ctx.drawImage(original,0,0,width,height)
      return
    }
    if(!still){
      if(!ready)ready=open()
      const {layers,branches,shader}=await ready
      if(disposed)return
      base.reset()
      base.imageSmoothingQuality="high"
      base.scale(story.width/1080,story.height/1920)
      const selected=(sec:number)=>Math.min(layers.length-1,Math.max(0,Math.floor(sec*30*kit.rate+1e-5)-kit.sourceStart))
      const set=new Set(state.keys)
      const clocks=new Set(state.items.filter(e=>!isWide(e.key)).map(e=>selected(e.time)))
      const commands:Draw[]=[]
      // Each independently slipped element is read from its own frame. An
      // object may be absent on the playhead frame but visible at its offset.
      for(const clock of clocks){
        const row=layers[clock]
        for(const [position,op] of row.entries()){
          const key='b'+op[0]
          const add=(id:string,pick?:number)=>{
            for(const edit of members.get(id)??[]){
              if(selected(edit.time)===clock)commands.push({rank:ranks.get(edit)!,edit,position,op,pick})
            }
          }
          if(op[1]==='gl'){
            add(key+'s',-1)
            for(let i=0;i<(op[2] as Rig)[2].length;i++)add(key+'m'+i,i)
          }else{
            const parent=branches[key]
            add(parent?(set.has(parent)?parent:parent+'.'+key):key)
          }
        }
      }
      commands.sort((a,b)=>state.reordered?a.rank-b.rank||a.position-b.position:a.position-b.position||(a.pick??0)-(b.pick??0)||a.rank-b.rank)
      for(const {op,edit:e,pick} of commands){
        if(e.alpha===0)continue
        base.save()
        try{
          base.globalAlpha=(e.alpha??1)*(op[4]??1)
          if(pick==null||pick<0)transformObject(base,e,1080,1920)
          if(op[5]){base.beginPath();base.rect(...op[5]);base.clip()}
          if(op[3])base.transform(...op[3])
          if(op[6])base.filter='blur('+op[6]*story.width/1080+'px)'
          if(pick!==undefined){
            const camera=members.get('b'+op[0]+'c')?.[0]
            const light=members.get('b'+op[0]+'l')?.[0]
            const params=op[2] as Rig
            let cameraRig=params
            if(camera&&selected(camera.time)!==selected(e.time)){
              const alt=layers[selected(camera.time)].find(r=>r[0]===op[0]&&r[1]==='gl')
              if(alt){cameraRig=[...params];cameraRig[3]=(alt[2] as Rig)[3]}
            }
            rig??=openBallRig(shader)
            rig.draw(base,cameraRig,pick,e,camera,light)
            if(pick<0&&e.tint){
              base.fillStyle=e.tint;base.globalAlpha*=.4;base.fillRect(0,0,params[0],params[1])
            }
          }else drawCommand(base,op,e,textures)
        }finally{base.restore()}
      }
    }
    ctx.imageSmoothingQuality="high"
    if(kit.wide){
      ctx.scale(width/1280,height/720)
      for(const e of state.items)if(isWide(e.key))drawWide(e.key,ctx,e,still?original:story,kit.title,headings[kit.style],still)
    }else ctx.drawImage(story,0,0,width,height)
  }
  function dispose(){
    disposed=true
    rig?.dispose()
    rig=undefined
    ready=undefined
    for(const tex of textures.values())tex.close()
    textures.clear()
    canvas.width=canvas.height=story.width=story.height=0
  }
  return {canvas,objects:[],render,dispose}
}
