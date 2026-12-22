import type {GsStage,GsPackage} from '@kb/project-schema'
import type {GsConcept} from '../../../shared/gsArt'
import type {ArtMap,Artwork} from './gsPrint'
type Brush=NonNullable<NonNullable<GsPackage['rules']['director']>['atelier']>
type Item=GsStage['objects'][number]
type Key=Item['keys'][number]
const clamp=(x:number,l:number,h:number)=>Math.min(h,Math.max(l,x))
const mix=(a:number,b:number,t:number)=>a+(b-a)*t
const fix=(x:number)=>Math.round(x*1000)/1000
const local=(v:number)=>clamp((v-50)/44,-1,1)
const tau=2*Math.PI
function lettering(name:string):Artwork{
  return {name,origin:'catalog',draw:[
    {op:'oval',x:0,y:3,w:178,h:117,fill:'$ink',stroke:'$paper',width:3},
    {op:'text',text:name,x:0,y:0,size:49,maxWidth:157,weight:900,fill:'$accent'}
  ]}
}
function imprint(a:Artwork|undefined){
  return a?{name:a.name,origin:a.origin,seed:a.seed,prompt:a.prompt,model:a.model,paths:a.draw.filter(o=>o.op==='path').length}:undefined
}

/** Preserve the package's typography, original speaker/occlusion, timing cues and full-bleed background.
 * Discard demonstration placeholders. Build real layers for this shot from the model's spatial plan. */
export function composeDrawing(stage:GsStage,c:GsConcept,d:Brush,art:ArtMap,ratio:number,
    kind:string,index:number,labelLength=6){
  const main=art.get(c.subject),prop=art.get(c.prop)
  const source=main??lettering(c.subject)
  const split=ratio<.65&&kind==='inset'
  const portrait=kind==='host'||(kind==='inset'&&!split)
  const secondary=portrait?undefined:prop
  const report={concept:c,principal:imprint(main),landmark:imprint(secondary),textOnly:!main,trajectory:[] as number[][]}
  const remove=/^(primary|secondary|disc|orbita|orbitb|link|transfer_\d+)(?:_detail)?$/
  const original=stage.objects.find(o=>o.id==='primary')!
  stage.objects=stage.objects.filter(o=>!remove.test(o.id))
  const stamp=(id:string,a:Artwork,keys:Key[],x:number,y:number,z:number)=>{
    stage.objects.push({id,name:a.name.slice(0,32),draw:structuredClone(a.draw),x,y,z,keys})
  }
  const [x0,y0,viaX,viaY,x1,y1,tx,ty]=c.path.map(local)
  const phase=c.pace==='early'?.32:c.pace==='late'?.68:.5
  if(portrait){
    const keys=original.keys.map((k,i)=>{
      const wave=Math.sin(i*1.8+index)
      return {...k,angle:fix(clamp((k.angle??0)+wave*3,-30,30)),
        y:fix((k.y??0)+wave*6+viaY*5),scale:fix(clamp((k.scale??1)*(1+x1*.042),.05,4))}
    })
    stamp('primary',source,keys,original.x,original.y,original.z)
    report.trajectory=keys.map(k=>[Number(k.at),k.x??0,k.y??0])
    return {secondary:'',report}
  }
  const tall=ratio<.65,wide=ratio>=1.22
  const mid=split?.304:tall?.344:.431
  if(split){
    stage.objects=stage.objects.filter(o=>!/^halftone|^sweep$/.test(o.id))
    const speaker=stage.objects.find(o=>o.id==='speaker')!
    const media=speaker.draw[0]
    speaker.x=.246;speaker.y=.784;speaker.z=.015;speaker.keys=[{at:0}]
    if(media.op==='media'){media.w=ratio*380;media.h=323;media.radius=20}
    const tag=stage.objects.find(o=>o.id==='tag')
    if(tag){
      tag.x=.717;tag.y=.685;tag.z=.024
      const s=clamp((.498+labelLength*.012)*ratio/.5625,.42,.7)
      tag.keys=[{at:0,x:6,y:9,scale:s*.96,alpha:.42,angle:-1},{at:.14,x:0,y:0,scale:s,angle:-2},{at:1,x:0,y:-3,scale:s,angle:1}]
    }
    const lead=stage.objects.find(o=>o.id==='lead')
    if(lead)lead.y=.089
    const detail=secondary??source
    const factor=Math.min(.94,ratio*1.58)
    const keys:Key[]=Array.from({length:7},(_,i)=>({at:fix(i/6),x:fix(8*Math.sin(i+index)),y:fix(4*Math.cos(i)),
      angle:fix(5*Math.sin(i+index)),scale:fix(factor*(.95+.048*Math.sin(2*i))) }))
    stamp('vignette',detail,keys,.715,.842,.026)
  }
  const xRadius=Math.min(ratio*427,wide?673:419),yRadius=tall?143:185
  const base=Math.min(xRadius*.39,yRadius*.646)
  const size=base*(secondary?.79:1.04),other=base*.68
  const side=tx||x1||-x0||(index%2?1:-1)
  const fx=fix(side*(xRadius-other)*.96),fy=fix(ty*(yRadius-other)*.78)
  // The landmark occupies its own part of the illustration area. Keep a corridor for the active subject.
  const free=xRadius-size
  const gap=(other+size)*1.13
  const lo=secondary&&side<0?Math.max(-free,fx+gap):-free
  const hi=secondary&&side>0?Math.min(free,fx-gap):free
  const center=(lo+hi)/2
  const span=(hi-lo)*.5*d.travel
  const dy=(yRadius-size)*.85*d.travel
  const tempo=(p:number)=>p<=phase?.5*p/phase:.5+.5*(p-phase)/(1-phase)
  const curve=(a:number,m:number,b:number,t:number)=>mix(mix(a,m,t),mix(m,b,t),t)
  const arc=viaY||((index%2)?-.96:.93)
  const entrance=x0===x1?-side:x0
  const ex=c.staging==='approach'&&secondary?side:x1
  const reversed=c.staging==='apart'
  const forward=entrance===ex?-ex:entrance
  const nodes:Key[]=[]
  const path=(p:number)=>{
    const t=tempo(p)
    const u=reversed?1-t:t
    const theta=u*tau+Math.atan2(y0,x0)
    const oscillate=Math.sin(tau*u)
    let x=curve(forward,viaX,ex,u)
    let y=curve(y0,arc*1.8,y1,u)
    if(c.staging==='circle'){
      x=Math.cos(theta)*(.58+.39*u)
      y=Math.sin(theta)*.92
    }else if(c.staging==='inspect'){
      x*=.31;y*=.58
    }else if(c.staging==='exchange'){
      x=side*(u-.5)*1.4;y=arc*oscillate*.83
    }else if(!secondary&&index%3===1){
      x=curve(-1,1.53,-.52,t)
      y=.85*Math.sin(tau*t+arc)
    }else{
      y+=Math.sin((1+index%3)*tau*u)*.17
    }
    return [fix(center+span*clamp(x,-1,1)),fix(dy*clamp(y,-1,1))]
  }
  const total=28
  for(let i=0;i<=total;i++){
    const t=i/total,u=tempo(t),[x,y]=path(t)
    const wave=Math.sin(tau*u*2+viaX)
    const depth=c.staging==='inspect'?Math.sin(u*Math.PI):Math.sin(u*Math.PI+index*.93)
    const sizeFactor=(secondary?1:1.08)+depth*(c.staging==='inspect'?.21:.094)+.038*wave
    const enter=clamp(u*7,0,1)
    const fade=secondary&&c.staging==='exchange'?1-.93*clamp((u-.48)*4,0,1):1
    nodes.push({at:fix(t),x,y,angle:fix(6*wave+4*arc*Math.cos(tau*u)),depth:fix(depth*.023),
      scale:fix((size/100)*sizeFactor*(.76+.24*enter)),alpha:fix((.68+enter*.32)*fade),ease:'linear'})
    report.trajectory.push([fix(t),x,y])
  }
  stamp('primary',source,nodes,.5,mid,.047)
  if(secondary){
    const keys:Key[]=[]
    for(let j=0;j<=12;j++){
      const p=j/12,u=tempo(p),angle=tau*u+index
      const swap=c.staging==='exchange'?clamp((u-.39)*3,0,1):0
      const reveal=c.staging==='exchange'?swap:clamp(u*5,0,1)
      keys.push({at:fix(p),x:fix(mix(fx,0,swap)+Math.cos(angle)*6),y:fix(fy*(1-swap)+Math.sin(angle)*7),
        scale:fix(other/100*(.82+.18*reveal+swap*.52+.047*Math.sin(angle*2))),alpha:fix(reveal),
        angle:fix(3*Math.cos(angle)),ease:'linear'})
    }
    stamp('landmark',secondary,keys,.5,mid,.029)
  }

  // Marks sit precisely on samples of the new trajectory, never on a progress bar.
  if(c.trail||c.staging==='circle'||c.staging==='pass'){
    for(let j=1;j<=9;j++){
      const t=j*.085,[x,y]=path(t)
      const visible=nodes.filter(k=>Number(k.at)>t+.06&&Number(k.at)<t+.4&&Math.hypot(k.x!-x,k.y!-y)>k.scale!*113)
      if(visible.length<2)continue
      const w=(tall?10:14)*(1.15-.44*t)
      stage.objects.push({id:'trace_'+j,name:'路径墨点 '+j,x:.5,y:mid,z:.023,
        draw:[{op:'oval',x:0,y:0,w,h:w*.65,fill:d.cool,stroke:'$ink',width:1.8}],
        keys:[{at:fix(t),x,y,scale:.55,alpha:0},{at:fix(t+.045),x,y,scale:1,alpha:.95,angle:-10},
          {at:fix(Math.min(1,t+.48)),x,y,scale:.75,alpha:0,angle:15}]})
    }
  }
  // A separate backing plate travels in the depth plane, under both illustrations.
  const backdrop=secondary?other:size
  const bx=secondary?fx:center,by=secondary?fy:0
  const plates:Key[]=Array.from({length:7},(_,j)=>{
    const p=j/6
    return {at:fix(p),x:fix(bx+Math.sin(tau*p)*9),y:fix(by+Math.cos(tau*p)*8),
      scale:fix(.9+.13*Math.sin(tau*p*2)),alpha:fix(.37+.22*Math.sin(tau*p+index)),angle:fix(Math.sin(tau*p)*10)}
  })
  stage.objects.push({id:'print',name:'背景套色',x:.5,y:mid,z:.016,keys:plates,
    draw:[{op:'oval',x:0,y:0,w:backdrop*2.25,h:backdrop*1.85,fill:d.cool},
    {op:'oval',x:-3,y:4,w:backdrop*2.4,h:backdrop*2,stroke:d.cool,width:2.5}]})
  const follow=c.camera==='follow'
  stage.camera=Array.from({length:7},(_,j)=>{
    const p=j/6,[x,y]=path(p),gain=Math.sin(p*Math.PI)
    const push=({push:.086*p,pull:.082*(1-p),follow:.048*gain,still:0})[c.camera]
    return {at:fix(p),x:fix(follow?x*.103*gain:0),y:fix(follow?y*.12*gain:0),push:fix(push),ease:'smooth'}
  })
  if(c.camera==='still'||split)delete stage.camera
  if(split&&JSON.stringify(stage).length>78400)stage.objects=stage.objects.filter(o=>o.id!=='vignette')
  for(const event of stage.events)if(event.id==='turn')event.at=phase
  return {secondary:secondary?.name||'',report}
}
