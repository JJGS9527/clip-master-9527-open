import {createId, type Asset} from '@kb/project-schema'
import type {ObjectState, ObjectDescriptor} from '@kb/preview-engine'
import {AVATAR_HOSTS,loadAvatarAtlas} from './avatarHosts'
import {paintAvatarFrame,paintBackdrop,paintEmbedFrame,placeAvatar,
  type AvatarLayout,type AvatarLook,type AvatarShape,type AvatarTimeline} from './avatarWindow'

type Options={id:string;shape:AvatarShape;layout:AvatarLayout;position:Parameters<typeof placeAvatar>[4];look:AvatarLook;fps:number;offset:number}
type Data=Options&{cell:string;level:string}

function layers({layout,look}:Options){
  const nodes:ObjectDescriptor[]=[]
  const add=(key:string,name:string,color?:string)=>nodes.push({key,name,kind:key==='actor'?'image':'shape',children:[],color})
  if(layout!=='overlay')add('back','画面底板',look.colors.backdrop1)
  if(look.waves!=='none')add('wave','声音波纹',look.colors.wave)
  add('window','头像窗口',look.colors.bg1)
  add('actor','说话头像')
  add('rim','窗口描边',look.colors.ring)
  return nodes
}

export function avatarAsset(name:string,options:Options,perf:AvatarTimeline,end:number):Asset|undefined {
  const {fps,offset}=options
  const durationFrames=end-offset
  // Keep the mouth cells and the smoothed envelope, not a second copy of the audio.
  let cell='',level=''
  for(let f=offset;f<end;f++){
    cell+=String.fromCharCode(perf.cell[f]??0)
    level+=String.fromCharCode(Math.round(255*(perf.level[f]??0)))
  }
  const kit:Data={...options,cell:btoa(cell),level:btoa(level)}
  const params=JSON.stringify({family:'avatar',kit,media:[]})
  if(params.length>524288)return
  return {id:createId('asset'),path:'kb-motion:obj3d-'+crypto.randomUUID(),kind:'motion',name,
    durationFrames,durationSec:durationFrames/fps,hasAudio:false,nativeScene:{params,inputs:[],nodes:layers(kit)}}
}

export async function mountAvatar(data:unknown,w:number,h:number){
  const kit=data as Data
  const {look,layout,shape,position,offset,fps}=kit
  const def=AVATAR_HOSTS.find(item=>item.id===kit.id)
  if(!def||!Number.isFinite(fps)||fps<=0||!Number.isInteger(offset))throw Error('无效的头像或口型数据')
  const cell=atob(kit.cell),level=atob(kit.level)
  if(!cell.length||level.length!==cell.length)throw Error('头像缺少逐帧表演数据')
  const atlas=await loadAvatarAtlas(def)
  const place=placeAvatar(w,h,shape,layout,position)
  const canvas=document.createElement('canvas')
  canvas.width=w;canvas.height=h
  const g=canvas.getContext('2d',{willReadFrequently:true})!
  const objects=layers(kit)
  const render=(time:number,state?:ObjectState)=>{
    g.reset()
    const entries:ObjectState['items']=state?.items??objects.map(({key})=>({key,time}))
    for(const e of entries){
      const f=Math.max(0,Math.min(cell.length-1,Math.round(e.time*fps)))
      const colors={...look.colors}
      if(e.tint){
        if(e.key==='wave')colors.wave=e.tint
        else if(e.key==='window')colors.bg1=e.tint
        else if(e.key==='rim')colors.ring=e.tint
        else if(e.key==='back')colors.backdrop1=e.tint
      }
      g.save()
      try{
        const x=e.key==='back'?w/2:place.win.cx,y=e.key==='back'?h/2:place.win.cy
        g.translate(x+w*(e.x??0),y+h*(e.y??0))
        g.rotate((e.angle??0)*Math.PI/180)
        g.scale(e.size??1,e.size??1)
        g.translate(-x,-y)
        g.globalAlpha=e.alpha??1
        if(e.key==='back'){
          if(layout==='center')paintBackdrop(g,w,h,colors)
          else if(place.slot)paintEmbedFrame(g,w,h,colors,place.slot)
        }else if(e.key==='wave'||e.key==='window'||e.key==='actor'||e.key==='rim'){
          paintAvatarFrame(g,{def,atlas,place,look:{...look,colors},cell:cell.charCodeAt(f),level:level.charCodeAt(f)/255,t:(offset+f)/fps},e.key)
        }
      }finally{g.restore()}
    }
  }
  return {canvas,objects,render,dispose(){canvas.width=canvas.height=0}}
}
