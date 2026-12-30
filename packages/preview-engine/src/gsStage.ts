import type { GsBindings, GsStage } from '@kb/project-schema'
import type { MotionAssetDef, MotionMediaRequest } from './motion'
import { livePicture, type MotionPicture } from './motionImages'
import { numParam, strParam, type MotionParamDef, type MotionValues } from './motionParams'
import { fieldTexture } from './gsField'

type Object3 = GsStage['objects'][number]
type Op = Object3['draw'][number]
type Key = Object3['keys'][number]
type Ctx = CanvasRenderingContext2D
const clamp=(x:number,lo=0,hi=1)=>Math.min(hi,Math.max(lo,x))
const mix=(a:number,b:number,t:number)=>a+(b-a)*t
const rad=Math.PI/180
const cubic=(a:number,b:number,c:number,d:number,t:number)=>{
  const v=1-t
  return a*v*v*v+3*b*v*v*t+3*c*v*t*t+d*t*t*t
}
export function stageEase(k:Key['ease'],t:number):number{
  if(t<=0||t>=1||k==='linear')return t
  if(k==='out')return 1-(1-t)**3
  if(k==='spring'){
    // Under-damped oscillator, evaluated analytically so scrubbing is deterministic.
    const response=(p:number)=>1-Math.exp(-7*p)*(Math.cos(9*p)+7/9*Math.sin(9*p))
    return response(t)/response(1)
  }
  if(!k||k==='smooth')return t*t*(3-2*t)
  let lo=0,hi=1
  for(let i=0;i<16;i++){
    const m=(lo+hi)*.5
    if(cubic(0,k[0],k[2],1,m)<t)lo=m
    else hi=m
  }
  return cubic(0,k[1],k[3],1,(lo+hi)*.5)
}

function point(track:GsBindings['face'],p:number){
  if(!track)return [.5,.5]
  const i=track.findIndex(k=>k[0]>=p)
  if(i<0)return track.at(-1)!.slice(1)
  if(i===0)return track[0].slice(1)
  const a=track[i-1],b=track[i],t=(p-a[0])/(b[0]-a[0])
  return [mix(a[1],b[1],t),mix(a[2],b[2],t)]
}

const fonts={sans:'"Microsoft YaHei", sans-serif',impact:'Impact,"Arial Black","Microsoft YaHei",sans-serif',
  serif:'Georgia, "SimSun",serif',mono:'Consolas,monospace'}
function controls(stage:GsStage):MotionParamDef[]{
  const out:MotionParamDef[]=[]
  let section='空间摄像机'
  const range=(key:string,label:string,value:number,min:number,max:number,step=.01,unit?:string)=>{
    out.push({group:'mods',section,key,label,type:'range',default:value,min,max,step,unit,hardMin:min,hardMax:max})
  }
  if(stage.camera)range('cameraGain','运镜幅度',1,0,1.5)
  if(stage.subject==='cutout'){
    section='人物遮挡'
    range('maskLeft','左侧排除',stage.matteWindow?.[0]??0,0,.95,.001)
    range('maskRight','右侧排除',1-(stage.matteWindow?.[1]??1),0,.95,.001)
    range('maskSoft','边缘羽化',stage.matteWindow?.[2]??.04,.001,.25,.001)
    out.at(-1)!.whenAny=[{key:'maskLeft',not:[0]},{key:'maskRight',not:[0]}]
  }
  for(const o of stage.objects){
    section=o.name
    const k='o_'+o.id+'_'
    range(k+'x','横向位置',o.x,-1,2,.001)
    range(k+'y','纵向位置',o.y,-1,2,.001)
    range(k+'z','空间深度',o.z,stage.subject==='cutout'?-.8:0,.8)
    range(k+'size','整体尺寸',1,.08,3)
    range(k+'alpha','不透明度',1,0,1)
    range(k+'angle','平面倾角',0,-30,30,.25,'°')
    if(o.keys.length>1)range(k+'delay','动作延迟',0,-.5,.5,.002)
    o.draw.forEach((a,i)=>{
      const f=k+i+'_',l=(i+1)+' · '
      const color=(suffix:string,label:string,value:string)=>out.push({group:'mods',section,key:f+suffix,label:l+label,default:value,type:'color'})
      if('fill' in a&&a.fill)color('fill','填色',a.fill)
      if('stroke' in a&&a.stroke){color('stroke','描边',a.stroke);range(f+'width',l+'线宽',a.width!, .1,100,.1)}
      if(a.op==='text'){
        out.push({group:'mods',section,key:f+'text',label:l+'文字',type:'text',default:a.text})
        range(f+'size',l+'字号',a.size,5,750,1)
        out.push({group:'mods',section,key:f+'font',label:l+'字体',type:'select',default:a.font??'sans',
          options:['无衬线','衬线','紧排粗体','等宽'].map((label,j)=>({value:['sans','serif','impact','mono'][j],label}))})
      }
      if(a.op==='field'){color('low','暗部',a.low);color('high','亮部',a.high);range(f+'grain',l+'颗粒',a.grain,0,1)}
      if(a.op==='mesh'){range(f+'yaw',l+'左右朝向',a.yaw,-30,30,1,'°');range(f+'pitch',l+'俯仰',a.pitch,-30,30,1,'°');range(f+'swing',l+'摆幅',a.swing,-25,25,1,'°')}
    })
  }
  return out
}

function cover(ctx:Ctx,p:MotionPicture,w:number,h:number){
  const s=Math.max(w/p.width,h/p.height)
  ctx.drawImage(p.image,(p.width-w/s)/2,(p.height-h/s)/2,w/s,h/s,-w/2,-h/2,w,h)
}
function paint(ctx:Ctx,a:Op,f:string,p:number,values:MotionValues,media:string){
  const num=(k:string,v:number)=>numParam(values,f+k,v)
  const str=(k:string,v:string)=>strParam(values,f+k,v)
  ctx.save()
  try {
    ctx.translate(a.x,a.y)
    if(a.op==='media'){
      const pic=livePicture(media)
      if(!pic)return
      ctx.beginPath();ctx.roundRect(-a.w/2,-a.h/2,a.w,a.h,a.radius??0);ctx.clip()
      if(a.crop){
        const [x,y,w,h]=a.crop
        ctx.drawImage(pic.image,x*pic.width,y*pic.height,w*pic.width,h*pic.height,-a.w/2,-a.h/2,a.w,a.h)
      }else cover(ctx,pic,a.w,a.h)
      return
    }
    if(a.op==='field'){
      ctx.drawImage(fieldTexture(a,p,str('low',a.low),str('high',a.high),num('grain',a.grain)),-a.w/2,-a.h/2,a.w,a.h)
      return
    }
    if(a.op==='mesh'){
      const pitch=num('pitch',a.pitch)*rad,yaw=(num('yaw',a.yaw)+num('swing',a.swing)*Math.sin(p*Math.PI*2))*rad
      const pts=a.vertices.map(([x,y,z])=>{
        const dx=x*Math.cos(yaw)+z*Math.sin(yaw), dz=z*Math.cos(yaw)-x*Math.sin(yaw)
        const dy=y*Math.cos(pitch)-dz*Math.sin(pitch),d=dz*Math.cos(pitch)+y*Math.sin(pitch)
        const s=a.size/(1-d*.23)
        return {x:dx*s,y:dy*s,d}
      })
      const depth=([i,j,k]:typeof a.triangles[number])=>pts[i].d+pts[j].d+pts[k].d
      for(const [i,j,k,color] of [...a.triangles].sort((m,n)=>depth(m)-depth(n))){
        ctx.beginPath();ctx.moveTo(pts[i].x,pts[i].y);ctx.lineTo(pts[j].x,pts[j].y);ctx.lineTo(pts[k].x,pts[k].y)
        ctx.closePath();ctx.fillStyle=color;ctx.fill()
      }
      return
    }
    if(a.op==='text'){
      const size=num('size',a.size)
      const family=fonts[str('font',a.font??'sans') as keyof typeof fonts]||fonts.sans
      ctx.font=(a.weight??900)+' '+size+'px '+family
      ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=str('fill',a.fill)
      const lines=str('text',a.text).slice(0,512).split('\n').slice(0,8)
      lines.forEach((line,i)=>{
        const y=(i-(lines.length-1)/2)*size*1.1
        if(a.outline){ctx.lineWidth=a.outline;ctx.strokeStyle=ctx.fillStyle;ctx.strokeText(line,0,y,a.maxWidth)}
        ctx.fillText(line,0,y,a.maxWidth)
      })
      return
    }
    ctx.beginPath()
    if(a.op==='box')ctx.roundRect(-a.w/2,-a.h/2,a.w,a.h,a.radius??0)
    else if(a.op==='oval')ctx.ellipse(0,0,a.w/2,a.h/2,0,0,Math.PI*2)
    else for(const c of a.commands){
      switch(c[0]){
        case 'M':ctx.moveTo(c[1],c[2]);break
        case 'L':ctx.lineTo(c[1],c[2]);break
        case 'Q':ctx.quadraticCurveTo(c[1],c[2],c[3],c[4]);break
        case 'C':ctx.bezierCurveTo(c[1],c[2],c[3],c[4],c[5],c[6]);break
        case 'Z':ctx.closePath();break
      }
    }
    if(a.fill){ctx.fillStyle=str('fill',a.fill);ctx.fill()}
    if(a.stroke){ctx.strokeStyle=str('stroke',a.stroke);ctx.lineWidth=num('width',a.width!);ctx.stroke()}
  } finally {ctx.restore()}
}

// Reuse one scratch plate across all shots. Use only the alpha channel of VP9.
let buffer:CanvasRenderingContext2D|undefined
function masked(src:MotionPicture,matte:MotionPicture,w:number,h:number,v:MotionValues){
  const ctx=buffer??=document.createElement('canvas').getContext('2d')!
  const c=ctx.canvas
  if(c.width!==w||c.height!==h){c.width=w;c.height=h}
  ctx.clearRect(0,0,w,h);ctx.save()
  try {
    ctx.translate(w/2,h/2)
    cover(ctx,matte,w,h)
    ctx.globalCompositeOperation='source-in'
    cover(ctx,src,w,h)
    const left=clamp(numParam(v,'maskLeft',0)),right=1-clamp(numParam(v,'maskRight',0))
    const soft=clamp(numParam(v,'maskSoft',.04),.001,.25)
    if(right<=left)ctx.clearRect(-w/2,-h/2,w,h)
    else if(left||right<1){
      const mask=ctx.createLinearGradient(-w/2,0,w/2,0)
      const feather=Math.min(soft,(right-left)/2)
      if(left)mask.addColorStop(left,'transparent')
      mask.addColorStop(left+feather,'black');mask.addColorStop(right-feather,'black')
      if(right<1)mask.addColorStop(right,'transparent')
      ctx.globalCompositeOperation='destination-in'
      ctx.fillStyle=mask;ctx.fillRect(-w/2,-h/2,w,h)
    }
  } finally {ctx.restore()}
  return {image:c,width:w,height:h}
}

export function stageAsset(id:string,name:string,durationFrames:number,stage:GsStage,b:GsBindings,part?:'source'|'matte'|'object'):MotionAssetDef{
  const times=new Map(stage.events.map(e=>[e.id,e.at]))
  const at=(k:{at:string|number})=>typeof k.at==='number'?k.at:times.get(k.at)!
  function sample<T extends {at:number|string;ease?:Key['ease']}>(list:T[],p:number){
    let i=0
    while(i+1<list.length&&at(list[i+1])<p)i++
    const a=list[i],d=list[i+1]??a
    const t=d===a?0:stageEase(d.ease,clamp((p-at(a))/(at(d)-at(a))))
    return {a,d,t}
  }
  const pic=(key:string)=>id+':'+key
  const slots=new Map(b.slots.map(s=>[s.slot,s.asset]))
  const needSource = !!b.source && (part!=='object' || stage.objects.some(o=>o.anchor))
  const needMatte = !!b.matte && (!part || part==='matte')
  return {id,name,category:'custom',durationFrames,ownsText:true,transparent:true,ownParams:controls(stage).filter(c=>{
      if (!part) return true
      if (c.key.startsWith('mask')) return part === 'matte'
      return part === 'object' || c.key === 'cameraGain'
    }),
    sounds:part ? undefined : stage.events.flatMap(e=>e.sound?[{...e.sound,at:e.at*b.duration}]:[]),
    media(p,_w,_h,values){
      const sec=Math.min(b.duration*(1-1/durationFrames),p*numParam(values,'__clipSec',b.duration))
      const list:MotionMediaRequest[]=[]
      if(needSource && b.source)list.push({key:pic('source'),assetId:b.source,sec:b.inSec+sec})
      if(needMatte && b.matte)list.push({key:pic('matte'),assetId:b.matte,sec})
      if(!part || part === 'object') for(const o of stage.objects)o.draw.forEach((a,i)=>{
        if(a.op==='media'&&slots.has(a.slot))list.push({key:pic(o.id+':'+i),assetId:slots.get(a.slot)!,sec:(a.start??0)+sec})
      })
      return list
    },
    draw(ctx,p,w,h,values={}){
      const s=h/1000, src=livePicture(pic('source')), alphaPlate=livePicture(pic('matte'))
      if((needSource&&!src)||(needMatte&&!alphaPlate))return
      const matte=src&&alphaPlate?masked(src,alphaPlate,w,h,values):null
      const gain=clamp(numParam(values,'cameraGain',1),0,1.5)
      let dx=0,dy=0,push=0,roll=0
      if(stage.camera){
        const {a,d,t}=sample(stage.camera,p)
        dx=mix(a.x,d.x,t)*gain;dy=mix(a.y,d.y,t)*gain
        push=clamp(mix(a.push,d.push,t)*gain,0,.6);roll=mix(a.roll??0,d.roll??0,t)*gain*rad
      }
      // Source and matte must stay registered. Extra overscan only when a camera move would expose an edge.
      const zoom=Math.max(1+push,1+2*Math.abs(dx)*s/w+Math.abs(Math.sin(roll))*h/w,1+2*Math.abs(dy)*s/h+Math.abs(Math.sin(roll))*w/h)
      const plate=(a:MotionPicture)=>{
        ctx.save();ctx.translate(-dx*s,-dy*s);ctx.scale(zoom,zoom);cover(ctx,a,w,h);ctx.restore()
      }
      ctx.translate(w/2,h/2);ctx.rotate(roll);ctx.lineJoin='round';ctx.lineCap='round'
      if(part==='source'){if(src)plate(src);return}
      if(part==='matte'){if(matte)plate(matte);return}
      if(src&&!part)plate(src)
      const objects=stage.objects.map(o=>{
        const k='o_'+o.id+'_'
        const n=(suffix:string,v:number)=>numParam(values,k+suffix,v)
        const {a,d,t}=sample(o.keys,p-n('delay',0))
        const z=clamp(n('z',o.z)+mix(a.depth??0,d.depth??0,t),(matte || (part==='object' && b.matte))?-.8:0,.8)
        const x=d.via?cubic(a.x??0,d.via[0],d.via[2],d.x??0,t):mix(a.x??0,d.x??0,t)
        const y=d.via?cubic(a.y??0,d.via[1],d.via[3],d.y??0,t):mix(a.y??0,d.y??0,t)
        return {o,k,n,a,d,t,z,x,y}
      }).sort((a,b)=>a.z-b.z)
      let person=part==='object'
      for(const {o,k,n,a,d,t,z,x,y} of objects){
        if(!person&&z>=0&&matte){plate(matte);person=true}
        const alpha=clamp(mix(a.alpha??1,d.alpha??1,t)*n('alpha',1))
        const reveal=clamp(mix(a.reveal??1,d.reveal??1,t))
        if(alpha<=0||reveal<=0)continue
        const perspective=1/(1-z*.48)
        const size=clamp(mix(a.scale??1,d.scale??1,t)*n('size',1),.001,15)*s*perspective*(1+(zoom-1)*perspective)
        const [ax,ay]=point(o.anchor?b[o.anchor]:undefined,p)
        const fit=src?Math.max(w/src.width,h/src.height):1
        const cx=(ax-.5)*(src?.width??w)*fit*zoom,cy=(ay-.5)*(src?.height??h)*fit*zoom
        ctx.save()
        try {
          ctx.globalAlpha*=alpha
          ctx.translate(cx+(n('x',o.x)-.5)*w*zoom+(x-dx)*s*perspective,cy+(n('y',o.y)-.5)*h*zoom+(y-dy)*s*perspective)
          ctx.scale(size,size);ctx.rotate((mix(a.angle??0,d.angle??0,t)+n('angle',0))*rad)
          if(reveal<1){ctx.beginPath();ctx.rect(-500,-5000,reveal*1000,10000);ctx.clip()}
          o.draw.forEach((op,i)=>paint(ctx,op,k+i+'_',p,values,pic(o.id+':'+i)))
        } finally {ctx.restore()}
      }
      if(matte&&!person)plate(matte)
    }
  }
}
