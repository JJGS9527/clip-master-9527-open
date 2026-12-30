import { createId, createTrack, getTimeline, graphicSchema, mapTimeline, normalizeTrackLayout,
  syncTimelineTracks, type Asset, type Clip, type Project } from '@kb/project-schema'
import { registerGsDesigns } from '@kb/preview-engine'

type Point = { x:number; y:number }
type Control = NonNullable<Asset['graphic']>['controls'][number]
const color=(key:string,label:string,value:string):Control=>({key,label,type:'color',default:value.length===4?'#'+value.slice(1).split('').map(x=>x+x).join(''):value})
const range=(key:string,label:string,value:number,min=0,max=1):Control=>({
  key,label,type:'range',default:Math.min(max,Math.max(min,value)),min,max,step:.005
})

// Mirror the studio plates used for the optional flattened video. All user values
// live in the parameter schema. No filenames or supplied text are inserted into code.
export function hostLayers(project:Project,clipId:string,colors:[string,string],light:Point,
  feet:(Point&{w:number})|null,photo?:string){
  const tl=getTimeline(project)
  const actor=tl.clips.find(c=>c.id===clipId)
  if(!actor)throw Error('角色还未放到当前时间线')
  const assets:Asset[]=[], clips:Clip[]=[]
  const tracks=tl.tracks.slice()
  const layer=(name:string,controls:Control[],body:string,inputAssetId?:string)=>{
    const graphic=graphicSchema.parse({mode:'canvas2d',controls,inputAssetId,
      source:'function draw({ctx:g,width:w,height:h,params:p,input}){'+body+'}'})
    const id='gpu1-'+crypto.randomUUID()
    const durationFrames=actor.outFrame
    const asset:Asset={id:createId('asset'),name,path:'kb-motion:'+id,kind:'motion',
      hasAudio:false,durationFrames,durationSec:durationFrames/project.fps,graphic}
    const track=createTrack('video','')
    tracks.splice(tracks.findIndex(t=>t.id===actor.trackId)+1,0,track)
    assets.push(asset)
    clips.push({id:createId('clip'),assetId:asset.id,trackId:track.id,startFrame:actor.startFrame,
      inFrame:actor.inFrame,outFrame:actor.outFrame,hasVideo:true,hasAudio:false,opacity:1,volume:1,
      motion:{id,durationFrames,params:{}}})
  }
  if(photo)layer('影棚背景图',[range('zoom','画面缩放',1,.1,5)],`
    if(input){const z=Math.max(w/input.width,h/input.height)*p.zoom
    g.drawImage(input,(w-input.width*z)/2,(h-input.height*z)/2,input.width*z,input.height*z)}`,photo)
  else {
    layer('影棚底色',[color('topColor','顶部颜色',colors[0]),color('bottomColor','底部颜色',colors[1])],`
      const a=g.createLinearGradient(0,0,0,h)
      a.addColorStop(0,p.topColor);a.addColorStop(1,p.bottomColor)
      g.fillStyle=a;g.fillRect(0,0,w,h)`)
    layer('影棚柔光',[range('cx','中心 X',light.x,-1,2),range('cy','中心 Y',light.y,-1,2),
      range('radius','光斑半径',.62,.01,2),color('lightColor','光色','#ffffff'),range('power','亮度',.55)],`
      const x=p.cx*w,y=p.cy*h,a=g.createRadialGradient(x,y,0,x,y,Math.max(w,h)*p.radius)
      a.addColorStop(0,p.lightColor);a.addColorStop(1,p.lightColor+'00')
      g.fillStyle=a;g.globalAlpha=p.power;g.fillRect(0,0,w,h)`)
  }
  layer('镜头暗角',[range('edge','暗角起点',.35,0,.7),range('amount','暗角强度',.16),color('edgeColor','颜色','#141828')],`
    const a=g.createRadialGradient(w/2,h/2,Math.min(w,h)*p.edge,w/2,h/2,Math.hypot(w,h)*.6)
    a.addColorStop(0,p.edgeColor+'00');a.addColorStop(1,p.edgeColor)
    g.fillStyle=a;g.globalAlpha=p.amount;g.fillRect(0,0,w,h)`)
  if(feet)layer('脚下投影',[range('cx','中心 X',feet.x,-1,2),range('cy','中心 Y',feet.y,-1,2),range('radius','半径',feet.w*.62,.001,2),
    range('aspect','厚度',.16,.01,1),range('amount','浓度',.34),color('shadow','阴影颜色','#0a0e1e')],`
    const r=Math.max(8,p.radius*w)
    g.translate(p.cx*w,p.cy*h);g.scale(1,p.aspect)
    const a=g.createRadialGradient(0,0,0,0,0,r)
    a.addColorStop(0,p.shadow);a.addColorStop(1,p.shadow+'00')
    g.fillStyle=a;g.globalAlpha=p.amount;g.beginPath();g.arc(0,0,r,0,2*Math.PI);g.fill()`)
  const result=mapTimeline({...project,assets:[...project.assets,...assets]},tl.id,t=>syncTimelineTracks({
    ...t,tracks:normalizeTrackLayout(tracks),clips:[...t.clips,...clips]
  }))
  registerGsDesigns(result)
  return {project:result,ids:clips.map(c=>c.id)}
}
