import { EffectMembers, rgbOf } from './effectMembers'
import type { MotionValues } from './motionParams'
import type { ObjectChange, ObjectDescriptor } from './objectLayers'
import type { ArenaFrame, ArenaQuad } from './fxEb7ArenaGl'
import type { Build } from './fxEb7Arena'

type Texture = { canvas:HTMLCanvasElement; key:string; w:number; h:number }
type Words = { value:string; color:string; w:number; h:number; render:(edit:ObjectChange)=>Texture }
const words=new WeakMap<object,Words>()
const data=new WeakMap<ArenaQuad,{key:string;kind:string;words?:Words}>()
const titles: Record<string,string> = {
  open:'开场',tools:'工具',intro:'模型介绍',source:'原片',prompt:'输入提示词',run:'实测过程',
  result:'成片对比',summary:'汇总',wall:'成片墙',ask:'提问',host:'主持人',badge:'移动标志',sub:'字幕'
}

export function registerArenaText(tex:Texture, value:string, color:string, render:Words['render']) {
  words.set(tex.canvas,{value,color,w:tex.w,h:tex.h,render})
}

// Identify a quad in the scene that authored it, before filtering by opacity.
// This keeps an animation's entry and exit from renumbering other scenes.
export type ArenaTracker={scope:string;counts:Map<string,number>}
export function markArenaQuad(b:Build,q:ArenaQuad) {
  const tracker=b.tracker
  if(!tracker)return
  const text=q.src?words.get(q.src):undefined
  const slot=q.live&&q.key?.startsWith('live:')?q.key.slice(5).replace(/[^a-z0-9_-]/ig,'').slice(0,32):''
  const role=text?'text':slot?'slot-'+slot:q.kind!=='panel'?q.kind:q.src?'image':q.border?'frame':'shape'
  const family='ar-'+tracker.scope+'-'+role
  const n=tracker.counts.get(family)??0
  tracker.counts.set(family,n+1)
  data.set(q,{key:family+'/'+n,kind:text?'text':slot||q.src?'image':'shape',words:text})
}

const radians=(v:number|undefined)=>(v??0)*Math.PI/180
export class ArenaCapture {
  private readonly quads=new Map<string,ObjectDescriptor>()
  constructor(private plan:Build['plan']){}
  record(list:ArenaQuad[],frame:number) {
    for(const q of list){
      const meta=data.get(q)
      if(!meta)continue
      const {key,kind,words}=meta
      const old=this.quads.get(key)
      if(old){
        old.endFrame=frame+1
        if(words&&words.value.length>(old.text?.length??0)){
          old.text=words.value.slice(0,4096)
          old.name=(old.name.split(' · ')[0]+' · '+old.text).slice(0,94)
        }
        continue
      }
      const [,scope,role]=key.split('/')[0].split('-')
      const i=Number(scope)
      const location=Number.isFinite(i)?(i+1)+' '+(titles[this.plan.scenes[i]?.k]??'场景'):titles[scope]??'舞台'
      const label=words?.value||({shadow:'投影',glass:'玻璃',frame:'边框',image:'图片',shape:'色块',slot:'画面窗'} as Record<string,string>)[role]||'组件'
      const text=words?.value.slice(0,4096)
      const suffix=words?'':(' '+(Number(key.split('/')[1])+1))
      this.quads.set(key,{key,kind,text,name:(location+' · '+label+suffix).slice(0,94),
        color:words?.color&&/^#[0-9a-f]{6}$/i.test(words.color)?words.color:undefined,
        startFrame:frame,endFrame:frame+1,children:[]})
    }
  }
  elements():ObjectDescriptor[]{
    return [
      {key:'ar-background',name:'舞台背景',kind:'shape',children:[]},
      ...this.quads.values(),
      {key:'ar-blur',name:'运镜模糊',kind:'shape',children:[]},
      {key:'ar-camera',name:'舞台镜头',kind:'camera',children:[]}
    ]
  }
}

function changeQuad(q:ArenaQuad,edit:ObjectChange,frame:ArenaFrame,reorder?:number) {
  const text=data.get(q)?.words
  const scale=edit.size??1
  const copy={...q}
  if(edit.alpha===0||text&&edit.text==='')return
  if(text&&(edit.text!=null||edit.tint!=null||edit.fontSize!=null)){
    const t=text.render(edit)
    copy.src=t.canvas
    copy.w*=t.w/text.w
    copy.h*=t.h/text.h
    copy.key=t.key
  }else if(edit.tint){
    const color=rgbOf(edit.tint,[1,1,1])
    if(copy.kind==='glass')copy.tint=[...color,q.tint?.[3]??.32]
    else if(copy.kind==='shadow')copy.fill=[...color,1]
    else if(copy.border&&copy.borderColor)copy.borderColor=[...color,copy.borderColor[3]]
    else copy.fill=[...color,copy.fill?.[3]??1]
  }
  copy.x+=(edit.x??0)*frame.W
  copy.y+=(edit.y??0)*frame.H*(copy.hud?1:-1)
  if(edit.z)copy.z=(copy.z??0)+edit.z*Math.min(frame.W,frame.H)
  copy.w*=scale
  copy.h*=scale
  if(edit.angle)copy.rz=(copy.rz??0)-radians(edit.angle)
  if(edit.turn)copy.ry=(copy.ry??0)+radians(edit.turn)
  if(edit.tilt)copy.rx=(copy.rx??0)+radians(edit.tilt)
  if(edit.alpha!=null)copy.opacity=(copy.opacity??1)*edit.alpha
  if(reorder!=null)copy.order=reorder
  return copy
}

/** Sample the original composition once for each distinct local clock. A moved
 * card never changes the time of the rest of the scene. */
export function mixArenaFrames(v:MotionValues,t:number,make:(time:number)=>ArenaFrame) {
  const parts=new EffectMembers(v)
  const frame=make(t)
  if(!parts.state)return frame
  const byTime=new Map<number,ArenaFrame>([[t,frame]])
  const at=(time:number)=>{
    if(Math.abs(time-t)<1e-5)time=t
    let row=byTime.get(time)
    if(!row){row=make(time);byTime.set(time,row)}
    return row
  }
  const cam=parts.first('ar-camera',t)
  const view=at(cam.alpha===0?0:cam.time)
  const background=parts.first('ar-background',t),bg=at(background.time).bg
  const blur=parts.first('ar-blur',t)
  const motion=at(blur.time).blurDir
  const out:ArenaFrame={...frame,quads:[],cam:{...view.cam},bg:{...bg},blurDir:[...motion]}
  out.cam.x+=(cam.x??0)*frame.W
  out.cam.y-=(cam.y??0)*frame.H
  out.cam.zoom*=cam.size??1
  if(cam.tilt)out.cam.tilt=(out.cam.tilt??0)+radians(cam.tilt)
  const amount=(blur.size??1)*(blur.alpha??1)
  out.blurDir=[motion[0]*amount,motion[1]*amount]
  const alpha=background.alpha??1
  const color=rgbOf(background.tint,bg.color)
  out.bg.color=[color[0]*alpha,color[1]*alpha,color[2]*alpha]
  out.bg.opacity*=alpha
  if(!alpha)out.bg.mode=0
  const entries=new Map<number,Map<string,ArenaQuad>>()
  function list(f:ArenaFrame,when:number){
    const collect=new Map<string,ArenaQuad>()
    for(const q of f.quads){
      const id=data.get(q)?.key
      if(id)collect.set(id,q)
    }
    entries.set(when,collect)
    return collect
  }
  const ordered=parts.state.reordered
  const emit=(edit:ObjectChange,q:ArenaQuad|undefined)=>{
    if(!q)return
    const item=changeQuad(q,edit,frame,ordered?parts.order.get(edit):undefined)
    if(item)out.quads.push(item)
  }
  // Preserve the painter's native order within equal depth values.
  for(const q of frame.quads){
    const key=data.get(q)?.key
    if(!key||!parts.keys.has(key)){
      out.quads.push(q)
      continue
    }
    for(const edit of parts.changes.get(key)??[]){
      if(Math.abs(edit.time-t)<1e-5)emit(edit,q)
    }
  }
  for(const edit of parts.state.items){
    if(!edit.key.startsWith('ar-')||!edit.key.includes('/')||Math.abs(edit.time-t)<1e-5)continue
    const sampled=entries.get(edit.time)??list(at(edit.time),edit.time)
    emit(edit,sampled.get(edit.key))
  }
  return out
}
