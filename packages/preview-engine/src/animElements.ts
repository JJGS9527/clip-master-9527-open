import { animCelItems, animFrameAtTick, animFrameStarts, animTickAtTime, animTotalTicks, type AnimDoc, type AnimItem, type AnimLayer } from './animDoc'
import { animCameraAt, type AnimPaintOpts, type AnimPaintItem } from './animPaint'
import type { ObjectChange, ObjectDescriptor, ObjectState } from './objectLayers'

const family=/^ink-(\d+)-(all|\d+)\/(\*|\d+)$/
const prefix=(index:number,frame:number)=>'ink-'+index+'-'+(frame<0?'all':frame)+'/'
const itemName={s:'线条',f:'色块',i:'部件',e:'擦除'}
const tickFrame=(tick:number,doc:AnimDoc,fps:number)=>Math.ceil((tick-1e-6)*fps/doc.fps)

/** Expose each cel on its own time span. Different cels on a layer reuse a
 * single lane. A wildcard represents exactly the strokes in that drawing. */
export function animationNodes(doc:AnimDoc,start:number,end:number,fps:number,loop:boolean,member?:string):ObjectDescriptor[]{
  const nodes:ObjectDescriptor[]=[]
  if(member){
    const match=family.exec(member)
    if(!match)return []
    const index=Number(match[1]),frame=match[2]==='all'?-1:Number(match[2])
    const layer=doc.layers[index]
    if(!layer)return []
    return animCelItems(doc,Math.max(0,frame),layer).map((it,i)=>({
      key:prefix(index,frame)+i,children:[],kind:it.t==='e'?'eraser':it.t==='i'?'instance':'shape',
      color:it.t==='s'||it.t==='f'?it.c:undefined,
      name:(layer.name+' · '+(it.g||itemName[it.t])+' '+(i+1)).slice(0,94)
    }))
  }
  if(doc.bg)nodes.push({key:'ink-bg',name:'纸张背景',kind:'shape',color:doc.bg,children:[]})
  const total=animTotalTicks(doc),times=animFrameStarts(doc).slice(0,-1)
  if(!total)return []
  const tickStart=Math.max(0,Math.floor(start*doc.fps/fps))
  const firstCycle=loop?Math.floor(tickStart/total):0
  const lastCycle=loop?Math.floor(end*doc.fps/fps/total):0
  if(lastCycle-firstCycle>20000)throw Error('手绘循环过长，请分段展开')
  for(const [index,layer] of doc.layers.entries()){
    if(!layer.visible)continue
    function insert(frame:number,a:number,b:number){
      a=Math.max(start,a)
      b=Math.min(end,b)
      if(a>=b)return
      const items=animCelItems(doc,Math.max(0,frame),layer)
      if(!items.length)return
      const title=layer.name+(frame>=0?' · 第 '+(frame+1)+' 格':'')
      const it=items[0]
      const single=items.length===1
      nodes.push({key:prefix(index,frame)+(single?'0':'*'),startFrame:a,endFrame:b,children:[],
        kind:single?(it.t==='e'?'eraser':it.t==='i'?'instance':'shape'):'batch',
        color:single&&(it.t==='s'||it.t==='f')?it.c:undefined,
        name:(title+' · '+(single?itemName[it.t]:items.length+' 笔')).slice(0,96)})
      if(nodes.length>20000)throw Error('手绘对象超过 20000 项，请按镜头裁剪')
    }
    if(layer.shared)insert(-1,start,end)
    else for(let cycle=firstCycle;cycle<=lastCycle;cycle++)for(const [frame,tick] of times.entries()){
      const last=!loop&&frame===times.length-1
      insert(frame,tickFrame(cycle*total+tick,doc,fps),last?end:tickFrame(cycle*total+tick+doc.frames[frame].hold,doc,fps))
    }
  }
  if(doc.boil.amp>0)nodes.push({key:'ink-boil',kind:'boil',name:'手绘抖动',children:[]})
  if(doc.camera.length)nodes.push({key:'ink-camera',kind:'camera',name:'手绘镜头',children:[]})
  return nodes
}

type Entry={index:number;item:number;source:AnimItem;edit:ObjectChange;tick:number}
type Drawing={layer:AnimLayer;items:AnimPaintItem[];tick:number}
export function animationPaint(doc:AnimDoc,state:ObjectState,tick:number,loop:boolean):AnimPaintOpts {
  const taken=new Set(state.keys)
  const list:Entry[]=[]
  const opts:AnimPaintOpts={tick,noBg:true,camera:false,boil:false,timeline:[]}
  for(const edit of state.items){
    const time=animTickAtTime(doc,edit.time,loop)
    if(edit.key==='ink-bg'){opts.noBg=false;opts.paper=edit;continue}
    if(edit.key==='ink-boil'){opts.boil=true;opts.boilAmount=edit.size??1;opts.boilTick=time;continue}
    if(edit.key==='ink-camera'){
      const c=animCameraAt(doc,time)
      opts.cameraPose={x:c.x+(edit.x??0)*doc.width,y:c.y+(edit.y??0)*doc.height,zoom:c.zoom*(edit.size??1),rot:c.rot+(edit.angle??0)}
      continue
    }
    const match=family.exec(edit.key)
    if(!match)continue
    const index=Number(match[1]),layer=doc.layers[index]
    if(!layer)continue
    const frame=match[2]==='all'?animFrameAtTick(doc,time):Number(match[2])
    const source=animCelItems(doc,frame,layer)
    const all=match[3]==='*'
    const key=edit.key.slice(0,-1)
    const start=all?0:Number(match[3]),end=all?source.length:start+1
    for(let item=start;item<end;item++)if(source[item]&&!(all&&taken.has(key+item))){
      list.push({index,item,source:source[item],edit,tick:time})
    }
  }
  if(!state.reordered)list.sort((a,b)=>a.index-b.index||a.item-b.item)
  let last:Drawing|undefined
  for(const {index,source,edit,tick:at} of list){
    const layer=doc.layers[index]
    if(!last||last.layer!==layer||last.tick!==at){
      last={layer,items:[],tick:at}
      opts.timeline!.push(last)
    }
    const color=source.t==='f'||source.t==='s'?source.c:undefined
    if(edit.x||edit.y||edit.angle||edit.size!=null||edit.alpha!=null||edit.tint&&edit.tint!==color){
      last.items.push({...source,adjust:edit})
    }else last.items.push(source)
  }
  return opts
}
