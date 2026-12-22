/** 摄影叠层只画在当前帧上，保留原片。动效镜头与视频效果共用同一套纹理。 */
import type { Eb3EffectDef, Eb3Painter } from '../fxEb3'
import { C, R, frameOf, timeOf } from '../fxWgKit'
import { numParam, strParam, type MotionValues } from '../motionParams'
import { glint, sat, type Ctx } from './kit'
import { printDots } from './objects'
import { rain } from './atmosphere'
type Draw=(ctx:Ctx,W:number,H:number,t:number,v:MotionValues)=>void
const shots:Record<string,Draw>={}
export const filmEffects19:Eb3EffectDef[]=[]
export const filmPaint19:Record<string,Eb3Painter>={}
function overlay(suffix:string,name:string,params:Eb3EffectDef['params'],draw:Draw){
  const id='fx-e19-film-'+suffix
  filmEffects19.push({id,category:'eb3',name:'高级口播2 · '+name,durationFrames:126,params})
  shots[id]=draw
  filmPaint19[id]=(work,c,_box,item,v)=>{
    const {W,H}=frameOf(work)
    c.save()
    c.filter='none'
    draw(c,W,H,timeOf(item),v)
    c.restore()
  }
}
overlay('rain','窗面雨滴',[
  C('dropInk','水滴亮点','#e6f6ff'),R('density19','雨滴密度','look',.25,3,.01,1.55),
  R('slope19','风向','look',-.72,.72,.01,-.19),R('alpha19','水滴不透明度','look',.03,1,.01,.73),
  R('radius19','半径倍率','look',.45,3,.01,1.45),R('flow19','下滑速度','anim',.2,6,.01,1.58)
],(c,W,H,t,v)=>{
  rain(c,W,H,t*numParam(v,'flow19',1.58),numParam(v,'density19',1.55),numParam(v,'slope19',-.19),
    strParam(v,'dropInk','#e6f6ff'),numParam(v,'alpha19',.73),numParam(v,'radius19',1.45))
})
overlay('ink','双色印刷网点',[
  C('ink19','油墨色','#23111f'),R('alpha19','墨色不透明度','look',.01,1,.01,.51),
  R('gap19','网点间距','look',.007,.078,.001,.024),R('radius19','点半径','look',.06,.52,.01,.37),
  R('angle19','印版角度','look',-48,48,.5,-9,'°'),R('drift19','错版速度','anim',-2,2,.01,.28)
],(c,W,H,t,v)=>{
  const S=Math.min(W,H),spacing=S*numParam(v,'gap19',.024)
  const angle=numParam(v,'angle19',-9)*Math.PI/180
  const w=Math.abs(W*Math.cos(angle))+Math.abs(H*Math.sin(angle))+spacing*5
  const h=Math.abs(W*Math.sin(angle))+Math.abs(H*Math.cos(angle))+spacing*5
  c.translate(W*.5,H*.5);c.rotate(angle);c.translate(-w*.5+(t*numParam(v,'drift19',.28)%1)*spacing,-h*.5)
  c.globalAlpha*=sat(numParam(v,'alpha19',.51))
  printDots(c,w,h,spacing,strParam(v,'ink19','#23111f'),numParam(v,'radius19',.37))
})
overlay('glint','实物掠光',[
  C('sun19','主光色','#ffc474'),C('rim19','反射色','#7be2ee'),
  R('alpha19','主光不透明度','look',.02,1,.01,.41),R('bounce19','反光不透明度','look',.01,1,.01,.24),
  R('radius19','光晕半径','look',.12,1,.01,.49),R('horizon19','光心高度','look',.08,.89,.01,.39),
  R('swing19','扫光范围','look',.12,.76,.01,.39),R('period19','往返周期','anim',.61,11,.01,4.61,'秒')
],(c,W,H,t,v)=>{
  c.globalCompositeOperation='screen'
  const radius=Math.min(W,H)*numParam(v,'radius19',.49)
  const x=W*(.50-numParam(v,'swing19',.39)*Math.cos(Math.PI*2*t/numParam(v,'period19',4.61)))
  const y=H*numParam(v,'horizon19',.39)
  c.save();c.globalAlpha*=sat(numParam(v,'alpha19',.41))
  glint(c,x,y,radius,strParam(v,'sun19','#ffc474'));c.restore()
  c.globalAlpha*=sat(numParam(v,'bounce19',.24))
  glint(c,W-x,H-y,radius*.77,strParam(v,'rim19','#7be2ee'))
})

export function overlayThumb19(c:Ctx,id:string,w:number,h:number){
  const paint=shots[id]
  if(!paint)return false
  c.save()
  const g=c.createLinearGradient(0,0,w,h)
  g.addColorStop(0,'#234258');g.addColorStop(.58,'#af9d83');g.addColorStop(1,'#6b3843')
  c.fillStyle=g;c.fillRect(0,0,w,h)
  paint(c,w,h,1.38,{})
  c.restore()
  return true
}
