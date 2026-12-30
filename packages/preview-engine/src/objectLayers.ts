import { postControl } from './mv18Post'
import { applyParamTracks, type ResolvedLayer } from '@kb/composition-graph'
import { elementSourceFrame, orderLayoutSlots, objectKeys, type Asset, type Clip } from '@kb/project-schema'
import { stripControls } from './transitions'
import { choices as filterChoices, filterAtIndex } from './filterCues'
import type { MotionAssetDef } from './motion'
import type { MotionParamDef, MotionValues } from './motionParams'

type Spec=NonNullable<Asset['nativeScene']>
export type ObjectDescriptor=Spec['nodes'][number] & {text?:string;color?:string}
export type ObjectChange={key:string;time:number;x?:number;y?:number;z?:number;center?:number;size?:number;angle?:number;tilt?:number;turn?:number;alpha?:number;tint?:string;filter?:string;text?:string;glow?:number;grain?:number;rgb?:number;fontSize?:number;spacing?:number;focusX?:number;focusY?:number;zoom?:number;width?:number;contrast?:number;saturation?:number;roughness?:number;metalness?:number;blink?:number;shock?:number;look?:number;gaze?:number;slide?:number;talk?:number;view?:number}
export type ObjectState={keys:string[];items:ObjectChange[];reordered:boolean}
export function objectControls(clip:Clip):MotionParamDef[]{
  if(clip.transitionStrip)return stripControls(clip)
  const node=clip.element?.node
  if(!node)return []
  const range=(key:string,label:string,min:number,max:number,value=0):MotionParamDef=>({
    key:'obj'+key,label,type:'range',group:'mods',min,max,hardMin:min,hardMax:max,step:0.01,default:value
  })
  if(node.key==='mc-fisheye'||node.key==='mc-blur')return [
    range('X','中心水平位移',-1,1),range('Y','中心垂直位移',-1,1),
    range('Alpha',node.key==='mc-fisheye'?'鱼眼强度':'虚化强度',0,4,1)]
  if(node.key.startsWith('fb-pulse/'))return [range('Size','弹动幅度',0,8,1)]
  if(node.key.startsWith('fb-flash/'))return [range('Alpha','闪光强度',0,6,1),{key:'objTint',label:'闪光颜色',type:'color',group:'mods',default:'#ffffff'}]
  if(node.key==='fb-shadow')return [range('Alpha','投影强度',0,4,1)]
  if(node.key==='fb-edge')return [range('X','蒙版水平位移',-2,2),range('Y','蒙版垂直位移',-2,2),
    range('Size','蒙版缩放',.05,10,1),range('Angle','蒙版旋转',-3600,3600),
    range('Roughness','刷边毛糙度',0,2,Number(clip.effect?.params?.rough ?? 1))]
  if(node.key.startsWith('fz-camera/'))return [range('Size','冲击与抖动幅度',0,8,1)]
  if(node.key.startsWith('fz-rgb/'))return [range('Size','通道分离距离',0,10,1),range('Alpha','色散强度',0,1,1)]
  if(node.key.startsWith('fz-look/'))return [
    {key:'objFilter',label:'主体调色',type:'select',group:'mods',default:'auto',
      options:['auto','original','pink','red','acid','violet','lemon','ice','mono','xerox','sil','ghost','neg']
        .map((value,i)=>({value,label:['跟随原配方','原色','粉色','红色','酸绿','紫色','亮黄','冰蓝','单色','复印','剪影','残影','负片'][i]}))},
    range('Alpha','调色强度',0,1,1),range('Grain','颗粒倍率',0,6,1)]
  if(node.key.startsWith('fz-flash/'))return [
    {key:'objFilter',label:'闪光模式',type:'select',group:'mods',default:'auto',
      options:['auto','white','black','neg','color'].map((value,i)=>({value,label:['跟随原配方','白闪','黑闪','负片','彩色'][i]}))},
    {key:'objTint',label:'彩色闪光',type:'color',group:'mods',default:'#ffffff',when:[{key:'objFilter',is:['color']}]},range('Alpha','闪光强度',0,1,1)]
  if(node.key==='cs-base')return [range('Alpha','去色与压暗强度',0,1,1),range('Contrast','对比度倍率',0,4,1)]
  if(node.key==='cs-edge')return [range('Size','描边粗细倍率',.01,10,1),range('Alpha','不透明度',0,1,1),
    {key:'objTint',label:'描边颜色',type:'color',group:'mods',default:node.color??'#ffffff'}]
  if(node.key==='cs-finale')return [range('Alpha','原色强度',0,1,1)]
  if(node.key==='grow-bg')return [range('Alpha','背景不透明度',0,1,1),{key:'objTint',type:'color',label:'底色',group:'mods',default:node.color??'#000000'}]
  if(node.key==='ar-background')return [range('Alpha','背景强度',0,1,1),{key:'objTint',type:'color',label:'底色',group:'mods',default:'#15171c'}]
  if(node.key.startsWith('tc-'))return [range('X','取景水平偏移',-3,3),range('Y','取景垂直偏移',-3,3),range('Size','取景倍率',.05,10,1)]
  if(node.key==='ar-camera')return [range('X','镜头水平偏移',-10,10),range('Y','镜头垂直偏移',-10,10),range('Size','变焦',.05,8,1),range('Tilt','俯仰',-85,85)]
  if(node.key==='ar-blur')return [range('Size','运动模糊',0,6,1)]
  if(node.key==='bk-vignette')return [range('Alpha','暗角强度',0,1,1),{key:'objTint',label:'颜色',type:'color',group:'mods',default:'#000000'}]
  if(node.key==='bk-light')return [range('X','左右光向',-4,4),range('Y','上下光向',-4,4),range('Z','光源纵深',-4,4),
    range('Alpha','光照强度',0,10,1),{key:'objTint',label:'光色',type:'color',group:'mods',default:'#c2b5a3'}]
  if(node.key==='ink-boil')return [range('Size','抖动幅度',0,10,1)]
  if(node.key==='ink-camera')return [range('X','水平位移',-4,4),range('Y','垂直位移',-4,4),range('Size','变焦',.01,20,1),range('Angle','旋转角度',-3600,3600)]
  const mv=postControl(node.key)
  if(mv)return [range(mv.key,mv.label,0,5,1)]
  if(node.key==='mv_finish'){
    const defs=[range('Glow','辉光',0,5,1),range('Grain','颗粒',0,5,1)]
    if(node.keys.includes('mv_art'))defs.push(range('Rgb','色散',0,5,1))
    return defs
  }
  if(node.key==='mv_base')return [range('Alpha','不透明度',0,1,1),{key:'objTint',label:'底色',type:'color',group:'mods',default:node.color??'#ffffff'}]
  if(node.kind==='finish')return [range('Contrast','对比度',0,4,1),range('Grain','颗粒',0,5,1),range('Saturation','饱和度',0,4,1)]
  const ballRig=/^b\d+(?:[ls]|m\d+)$/.test(node.key)
  if(ballRig&&node.kind==='light')return [
    range('X','光向 X',-3,3),range('Y','光向 Y',-3,3),range('Z','光向 Z',-3,3),
    range('Alpha','亮度',0,10,1),{key:'objTint',type:'color',label:'光色',group:'mods',default:'#ffffff'}]
  const spatial=['model','light','group','camera'].includes(node.kind)||node.key.startsWith('ar-')
  const limit=spatial?100:4
  const defs=[range('X','水平位移',-limit,limit),range('Y','垂直位移',-limit,limit),
    range('Size',node.kind==='camera'?'变焦':'缩放',0.001,30,1)]
  if(clip.element?.part?.startsWith('matchpage-') && /(?:^|-)(?:fillRect|strokeRect|fill|stroke|fillText|strokeText|drawImage)\/\d+$/.test(node.key)){
    defs.unshift(range('Center','居中并适合画面',0,1))
  }
  if(spatial)defs.push(range('Z','纵深',-100,100))
  if(node.kind!=='light')defs.push(range('Angle','旋转角度',-3600,3600))
  if(spatial&&node.kind!=='light')defs.push(range('Tilt','俯仰',-3600,3600),range('Turn','偏航',-3600,3600))
  if(node.kind!=='camera')defs.push(range('Alpha',node.kind==='light'?'亮度':'不透明度',0,node.kind==='light'?20:1,1))
  if(!['image','camera','eraser'].includes(node.kind))defs.push({key:'objTint',label:'颜色',type:'color',group:'mods',default:node.color??'#ffffff'})
  if(node.kind==='text' && /^(?:(?:dom|cv|cover|ball)-|bk-art-.+\/text|b\d+$)/.test(node.key))defs.push(range('FontSize','字号倍率',.1,8,1),range('Spacing','字间距',-60,120))
  if(node.kind==='text'&&/^(ar-|orbit-)/.test(node.key))defs.push(range('FontSize','字号倍率',.1,5,1))
  if(/^lens-(shade|rim|mark)$/.test(node.key))defs.push(range('Width',node.key==='lens-shade'?'投影柔度倍率':'线宽倍率',.01,10,1))
  if(node.kind==='image'&&(node.key.startsWith('cover-')||node.key==='lens-view')) {
    defs.push(range('FocusX','水平取景偏移',-1,1),range('FocusY','垂直取景偏移',-1,1),range('Zoom','画框内缩放',.25,4,1))
  }
  if(node.kind==='model'&&node.key.startsWith('gl-model/'))defs.push(range('Roughness','粗糙度',0,1,.5),range('Metalness','金属度',0,1))
  if(node.key==='br-c7')defs.push({...range('View','摄影机编号',0,6),step:1})
  if(node.key.startsWith('br-')&&node.kind==='model')defs.push(
    range('Roughness','粗糙度',0,1,.4),range('Metalness','金属度',0,1))
  if(node.key.startsWith('br-a')&&!node.key.includes('.'))defs.push(
    range('Blink','闭眼偏移',-1,1),range('Talk','口型偏移',-1,1),
    range('Look','视线水平偏移',-2,2),range('Gaze','视线垂直偏移',-2,2))
  if(ballRig&&node.kind==='model')defs.push(
    range('Blink','闭眼偏移',-1,1),range('Shock','惊讶偏移',-1,1),range('Talk','口型偏移',-1,1),
    range('Slide','眼镜滑动',-1,1),range('Look','横向视线',-2,2),range('Gaze','纵向视线',-2,2))
  if(node.key.startsWith('fb-look/'))defs.unshift({key:'objFilter',label:'这一拍的滤镜',type:'select',group:'mods',
    options:filterChoices,default:filterAtIndex(clip.effect?.params??{},Number(node.key.split('/')[1]),clip.effect?.id==='fx-eb5-filterbeat')})
  if(node.text!=null)defs.push({key:'objText',label:'文字',type:'text',group:'mods',default:node.text})
  return defs
}
export function objectValues(c:Clip,local:number) {
  return applyParamTracks((c.motion??c.effect??c.sticker)?.params??{},c.paramTracks,local) as MotionValues
}

/** Coalesce only siblings of this timeline instance. The persisted clips never share writable parameters. */
export function mergeObjectLayers(stack:ResolvedLayer[],frame:number,fps:number):ResolvedLayer[]{
  if(!stack.some(layer=>layer.clip.element?.node))return stack
  // 2D sibling objects may be separated by a user-inserted layer. Keep the
  // painter runs in timeline order. A native scene shares its depth buffer,
  // lights and camera across all its members, so it renders as one scene.
  type Run={layer:ResolvedLayer;members:ResolvedLayer[]}
  const runs:Run[]=[]
  const scenes=new Map<string,Run>()
  const controllers=new Map<string,ResolvedLayer[]>()
  const segments=new Map<string,number>()
  const keysByGroup=new Map<string,string[]>()
  for(const layer of stack){
    const n=layer.clip.element?.node
    if(!n){runs.push({layer,members:[]});continue}
    if(n.key==='ink-camera'||n.key==='ink-boil'){
      const list=controllers.get(n.group)??[]
      list.push(layer)
      controllers.set(n.group,list)
    }
    let run:Run|undefined
    // Colour masks and the grey base sample a single backing image. Mixing
    // separate runs would repeatedly desaturate that same source.
    const shared=layer.asset.nativeScene||layer.clip.effect?.id.startsWith('fx-split-')||layer.clip.effect?.id.startsWith('fx-e18-')||layer.clip.effect?.id==='fx-eb6-tutcam'||layer.clip.effect?.id==='fx-eb5-frenzy'||layer.clip.effect?.id==='fx-color-split'||layer.clip.effect?.id==='fx-book-open'||layer.clip.effect?.id==='fx-eb7-arena'
    if(shared)run=scenes.get(n.group)
    else {
      const last=runs.at(-1)
      if(last?.layer.clip.element?.node?.group===n.group)run=last
    }
    if(!run){
      run={layer,members:[]}
      runs.push(run)
      segments.set(n.group,(segments.get(n.group)??0)+1)
      if(shared)scenes.set(n.group,run)
    }
    run.members.push(layer)
  }
  const merged=runs.map(({layer,members})=>{
    orderLayoutSlots(members)
    if (members.length) layer=members[0]
    const node=layer.clip.element?.node
    if(!node)return layer
    let keys=keysByGroup.get(node.group)
    if(!keys){keys=objectKeys(node.keys);keysByGroup.set(node.group,keys)}
    const separateAlpha=layer.asset.kind==='effect'||members.some(part=>part.opacity!==layer.opacity)
    const extras=controllers.get(node.group)
    if(extras&&(segments.get(node.group)??0)>1){
      for(const ctrl of extras)if(!members.includes(ctrl))members.push(ctrl)
    }
    let last=-1,reordered=false
    const items=members.map(({clip:c,opacity})=>{
      const n=c.element!.node!
      if(n.order<last)reordered=true
      last=n.order
      const local=frame-c.startFrame
      const values=objectValues(c,local)
      const item:ObjectChange={key:n.key,time:elementSourceFrame(c,local)/fps}
      for(const [k,v] of Object.entries(values)){
        if(!/^obj(X|Y|Z|Center|Angle|Tilt|Turn|Size|Alpha|Tint|Filter|Text|Glow|Rgb|Contrast|Grain|Saturation|FontSize|Spacing|FocusX|FocusY|Zoom|Width|Metalness|Roughness|Blink|Shock|Talk|Slide|Look|Gaze|View)$/.test(k))continue
        // Restoring the displayed sample must restore the animated source too
        // (typed words, changing numbers and fades can vary at other frames).
        if (k==='objText' && v===n.text || k==='objTint' && v===n.color) continue
        if(v===0&&/^obj(X|Y|Z|Center|Angle|Tilt|Turn|Spacing|FocusX|FocusY|Blink|Shock|Talk|Slide|Look|Gaze|View)$/.test(k)||v===1&&/^obj(Size|Alpha|Glow|Rgb|Contrast|Grain|Saturation|FontSize|Zoom|Width)$/.test(k))continue
        Object.assign(item,{[k.charAt(3).toLowerCase()+k.slice(4)]:v})
      }
      if(separateAlpha && opacity!=null && opacity!==1 && n.kind!=='camera' && n.kind!=='boil'){
        item.alpha=(item.alpha??1)*Math.min(1,Math.max(0,opacity))
      }
      return item
    })
    const clip={...layer.clip}
    if(separateAlpha)clip.opacity=1
    const state=JSON.stringify({keys,items,reordered})
    for(const kind of ['motion','effect','sticker'] as const){
      const source=clip[kind]
      if(source)clip[kind]={...source,params:{...source.params,__objectState:state}}
    }
    return {...layer,clip,opacity:separateAlpha?1:layer.opacity}
  })
  // The screen pixels are an effect on a captured video. The frame, click
  // indicators and annotations are separate motion clips. Feed both paths
  // the same live camera, including trims and copied/hidden camera moves.
  const cameras=merged.filter(item=>item.clip.effect?.id==='fx-eb6-tutcam'&&item.clip.element?.node?.key.startsWith('tc-'))
  if (!cameras.length) return merged
  return merged.map(layer=>{
    const {clip}=layer
    const motion=clip.motion
    if (motion?.id!=='eb6t-frame' || !motion.params?.track) return layer
    const related=cameras.filter(e=>e.clip.effect?.params?.track===motion.params?.track)
    if (!related.length)return layer
    const origin=clip.startFrame-clip.inFrame
    related.sort((a,b)=>Math.abs(a.clip.startFrame-a.clip.inFrame-origin)-Math.abs(b.clip.startFrame-b.clip.inFrame-origin))
    const data=related[0].clip.effect?.params?.__objectState
    if(typeof data!=='string')return layer
    return {...layer,clip:{...clip,motion:{...motion,params:{...motion.params,__cameraState:data}}}}
  })
}

interface NativeRuntime {
  canvas:HTMLCanvasElement
  objects:Spec['nodes']
  bands?:Array<{x0:number;x1:number;y0:number;y1:number}>
  dispose():void
  render(t:number,state?:ObjectState):void|Promise<void>
}
type Mount=(params:Record<string,unknown>,options:{width:number;height:number;fps:number;inputs:HTMLCanvasElement[]})=>Promise<NativeRuntime>
let mount:Mount|undefined
export function registerSceneFactory(fn:Mount){mount=fn}
export async function openNativeScene(params:Spec['params'],options:Parameters<Mount>[1]){
  if(!mount)throw Error('三维场景模块未加载')
  const data=JSON.parse(params)
  if(!['camera','finder','puzzle','cards','cuts','walk','mahjong','glass','porcelain','clock','kinetic','memoir','reel','avatar','mg','cover','ballMotion','ballRig'].includes(data.family) ||
    (!data.plan&&!data.kit) || !Array.isArray(data.media) || data.media.length!==options.inputs.length)throw Error('不完整的三维场景')
  return mount(data,options)
}
export function sceneMotion(asset:Asset,id:string):MotionAssetDef{
  return {id,name:asset.name,category:'custom',durationFrames:asset.durationFrames,animated:true,ownsText:true,transparent:true,ownParams:[],
    media:(p,_w,_h,v)=>asset.nativeScene!.inputs.map(({id:assetId,from},i)=>({
      key:id+':'+i,assetId,sec:from+p*Number(v.__clipSec),hold:true
    })),draw(){}}
}
type Entry={params:string;size:string;inputs:HTMLCanvasElement[];ready:Promise<NativeRuntime>;released?:boolean}
function releaseEntry(entry:Entry) {
  if(entry.released)return
  entry.released=true
  void entry.ready.then(rt=>rt.dispose(),()=>{}).finally(()=>{
    for(const input of entry.inputs)input.width=input.height=0
    entry.inputs.length=0
  }).catch(e=>console.warn('释放图形场景失败',e))
}
export class NativeFrames {
  private entries=new Map<string,Entry>()
  private frames=new Map<string,HTMLCanvasElement>()
  retain(ids:Set<string>){
    this.frames.clear()
    for(const [key,entry] of this.entries)if(!ids.has(key)){
      this.entries.delete(key)
      releaseEntry(entry)
    }
  }
  async prepare(clip:Clip,spec:Spec,width:number,height:number,fps:number,time:number,pictures:CanvasImageSource[],current:()=>boolean){
    const id=clip.element?.node?.group??clip.id
    const size=[width,height,fps,...pictures.map(pic=>{
      const src=pic as HTMLVideoElement
      return [src.videoWidth||Number(src.width),src.videoHeight||Number(src.height)].join('x')
    })].join('/')
    let entry=this.entries.get(id)
    if(entry&&(entry.size!==size||entry.params!==spec.params)){
      releaseEntry(entry)
      this.entries.delete(id)
      entry=undefined
    }
    if(pictures.length!==spec.inputs.length)throw Error('场景素材数量与工程不符')
    const inputs=entry?.inputs??pictures.map(pic=>{
      const src=pic as HTMLVideoElement
      const canvas=document.createElement('canvas')
      const w=src.videoWidth||Number(src.width)||width,h=src.videoHeight||Number(src.height)||height
      const scale=Math.min(1,1920/Math.max(w,h))
      canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale))
      return canvas
    })
    inputs.forEach((input,i)=>{
      const ctx=input.getContext('2d',{willReadFrequently:true})!
      ctx.clearRect(0,0,input.width,input.height)
      ctx.drawImage(pictures[i],0,0,input.width,input.height)
    })
    if(!entry){
      entry={params:spec.params,size,inputs,ready:openNativeScene(spec.params,{width,height,fps,inputs})}
      this.entries.set(id,entry)
    }
    try{
      const rt=await entry.ready
      if(!current()||this.entries.get(id)!==entry)return
      const state=clip.motion?.params?.__objectState
      await rt.render(time,typeof state==='string'?JSON.parse(state):undefined)
      if(!current()||this.entries.get(id)!==entry)return
      this.frames.set(clip.id,rt.canvas)
    }catch(e){
      if(this.entries.get(id)===entry)this.entries.delete(id)
      releaseEntry(entry)
      throw e
    }
  }
  image(id:string){return this.frames.get(id)}
  dispose(){this.retain(new Set())}
}
