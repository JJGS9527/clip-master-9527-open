import type { Asset } from '@kb/project-schema'
import type { ObjectChange,ObjectDescriptor,ObjectState } from '@kb/preview-engine'
import type { BallRigInfo,BallRigLayer } from '../../../shared/ballRig'
import { drawWide } from './ballPaint'

type Setup=NonNullable<Asset['ballRig']>
type Kit=Setup&{firstFrame:number;lastFrame:number;groups:Record<string,number[]>}
const heading:[string,string]=['五球 Beatbox','#ff886c']
const panel='一开口就合拍'

export async function blenderSpec(asset:Asset):Promise<NonNullable<Asset['nativeScene']>>{
  const setup=asset.ballRig
  if(!setup)throw Error('没有三维场景引用')
  const {info}=await window.desktop.renderBallRig({action:'list',ref:setup.ref})
  if(!info)throw Error('未读取到 Blender 对象')
  const {nodes,groups}=rigNodes(info,setup)
  const kit:Kit={...setup,firstFrame:info.first,lastFrame:info.last,groups}
  const params=JSON.stringify({family:'ballRig',kit,media:[{key:'picture',from:0}]})
  return {params,nodes,inputs:[{id:asset.id,from:0}]}
}

function rigNodes(info:BallRigInfo,setup:Setup){
  const nodes:ObjectDescriptor[]=[]
  const groups:Record<string,number[]>={}
  const children=new Map<number,number[]>()
  for(const obj of info.nodes){
    const list=children.get(obj.parent)??[]
    list.push(obj.id)
    children.set(obj.parent,list)
  }
  const descendants=(id:number):number[]=>[id,...(children.get(id)??[]).flatMap(descendants)]
  const stages=new Map<string,number[]>()
  const makeGroup=(key:string,name:string,ids:number[])=>{
    const leaves=ids.filter(id=>info.nodes[id].type==='MESH')
    const nested=leaves.length>1
    const branches=nested?leaves.map(id=>key+'.m'+id):[]
    nodes.push({key,name:name.slice(0,100),kind:'model',children:branches})
    groups[key]=ids
    if(nested)for(const [i,id] of leaves.entries()){
      nodes.push({key:branches[i],name:info.nodes[id].name.slice(0,100),kind:'model',children:[]})
      groups[branches[i]]=[id]
    }
  }
  for(const obj of info.nodes){
    if(obj.type==='LIGHT'||obj.id===info.camera){
      const key=obj.type==='LIGHT'?'br-l'+obj.id:setup.ref==='stage'?'br-c7':'br-c'
      groups[key]=[obj.id]
      nodes.push({key,kind:obj.type==='LIGHT'?'light':'camera',name:obj.name,children:[]})
    }else if(obj.parent===-1&&obj.type==='EMPTY'){
      makeGroup('br-a'+obj.id,obj.name.replace(/^PB /,''),descendants(obj.id))
    }else if(obj.parent===-1&&obj.type==='MESH'){
      const family=obj.name.split(' · ')[0].replace(/\.\d+$/,'')
      const members=stages.get(family)??[]
      members.push(...descendants(obj.id))
      stages.set(family,members)
    }
  }
  for(const [name,ids] of stages)makeGroup('br-g'+ids[0],name,ids)
  if(setup.ref==='stage'&&setup.wide)nodes.push(
    {key:'ball-detail',kind:'image',name:'左侧特写',children:[]},
    {key:'ball-story',kind:'image',name:'右侧全景',children:[]},
    {key:'ball-banner',kind:'shape',name:'标题背景',color:'#101a2b',children:[]},
    {key:'ball-stripe',kind:'shape',name:'标题色条',color:heading[1],children:[]},
    {key:'ball-title',kind:'text',name:'标题',text:panel,color:'#fffdf0',children:[]},
    {key:'ball-category',kind:'text',name:'类别',text:heading[0],color:heading[1],children:[]})
  return {nodes,groups}
}

type Context={width:number;height:number;fps:number;inputs:HTMLCanvasElement[]}
export async function mountBlenderRig(raw:unknown,{width,height,inputs}:Context){
  const kit=raw as Kit
  if(!kit?.groups||!(kit.rate>=.8&&kit.rate<=1.25)||!Number.isInteger(kit.first)||inputs.length!==1)
    throw Error('无效的 Blender 场景')
  const source=inputs[0]
  const canvas=document.createElement('canvas')
  canvas.width=width;canvas.height=height
  const ctx=canvas.getContext('2d')!
  const panelView=kit.ref==='stage'&&kit.wide
  const toFrame=(t:number)=>Math.min(kit.lastFrame,Math.max(kit.firstFrame,kit.firstFrame+kit.first+Math.floor(t*30*kit.rate+1e-4)))
  let disposed=false,live=false,epoch=0
  let cache:{data:string,bitmap:ImageBitmap}|undefined
  async function render(t:number,state?:ObjectState){
    if(disposed)return
    const current=++epoch
    const known=new Set<string>()
    const touched=new Set<string>()
    for(const item of state?.items??[]){
      if(known.has(item.key)||Object.keys(item).length>2||Math.abs(item.time-t)>1.e-5)touched.add(item.key)
      known.add(item.key)
    }
    for(const key of state?.keys??[])if(!known.has(key))touched.add(key)
    const drawScene=[...touched].some(key=>key.startsWith('br-'))
    const full=!state||!touched.size&&(!panelView||!state.reordered)
    if(full){ctx.reset();ctx.drawImage(source,0,0,width,height);return}
    if(!state)return
    let image:CanvasImageSource=source
    if(drawScene){
      const items:BallRigLayer[]=[]
      for(const change of state.items){
        const {key,time,...props}:ObjectChange=change
        const ids=kit.groups[key]
        if(ids)items.push({ids,frame:toFrame(time),edit:props})
      }
      const frame=toFrame(t)
      const x=panelView?Math.min(2160,Math.round(width*876/1280)):width
      const y=panelView?Math.ceil(x*16/9):height
      const request={ref:kit.ref,frame,width:x,height:y,items,action:'draw' as const}
      const data=JSON.stringify(request)
      if(cache?.data!==data){
        live=true
        const rendered=await window.desktop.renderBallRig(request)
        if(disposed||current!==epoch)return
        if(!rendered.image)throw Error('Blender 未返回画面')
        const bitmap=await createImageBitmap(new Blob([new Uint8Array(rendered.image)],{type:'image/png'}))
        if(disposed||current!==epoch){bitmap.close();return}
        cache?.bitmap.close()
        cache={data,bitmap}
      }
      image=cache.bitmap
    }
    ctx.reset()
    ctx.imageSmoothingQuality='high'
    if(panelView){
      ctx.scale(width/1280,height/720)
      for(const e of state.items)if(e.key.startsWith('ball-'))drawWide(e.key,ctx,e,image,panel,heading,!drawScene)
    }else ctx.drawImage(image,0,0,width,height)
  }
  function dispose(){
    disposed=true;epoch++
    cache?.bitmap.close()
    cache=undefined
    if(live)void window.desktop.renderBallRig({action:'release',ref:kit.ref}).catch(()=>{})
    canvas.width=canvas.height=0
  }
  return {canvas,objects:[],render,dispose}
}
