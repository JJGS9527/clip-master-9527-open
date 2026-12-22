import type { ScoreAction } from '@kb/project-schema'
import { subjectRange } from './fxE11Masks'
import { rackFocus, shutterPan } from './fxE11Lens'
import { burnThrough } from './fxE11Embers'
import { inkFocus, paperLeaf } from './fxE11Paper'
import { coverAt } from './fxAdHost'
import { effectFont, effectFontOptions } from './effectFonts'
import type { Ctx, Pict } from './fxWgKit'
import { clamp, P } from './motionLib/kit'
import { numParam, strParam, type MotionValues, type MotionParamDef } from './motionParams'

// 每个动作只管理一个镜头。组内切换用编排器给出的动作键，跨镜素材由独立素材轨提供。
const travel = new Set<string>('travelcut paltype paperzoom paperdrive fontwalk shutterburn diary daypanels redissue dayreprise diaryfade threecall warmrail dayclock dawn doorlight treeline field monitor memorygate printswap skyletters wingpass neon nightline nightpan nightpair tramwipe aperture filmflare filmprint gatejump filmfinish scope eyebeat bookturn scopeblue embercut scopecap goldstanza olive rainpan bluehour academy academytail postword postcardstreet posttail'.split(' '))
export const isTravel=(id:ScoreAction)=>travel.has(id)
const captions:Record<string,[string,number,string,string]>={
 paltype:['ROAM',.151,'#f7cc58','bebas'], paperzoom:['SUN/DAY',.24,'','anton'],paperdrive:['DAY',.24,'','anton'],
 fontwalk:['SUN DAY',.106,'#ffffff','heavy'],shutterburn:['SUN DAY',.106,'#fff8ed','heavy'],
 daypanels:['WEEKEND/DIARY/SUNLIGHT',.186,'#d90915','anton'],redissue:['WEEKEND/DIARY/SUNLIGHT',.186,'#d90915','anton'],
 threecall:['we/RIDE/on',.176,'#ffd84b','heavy'],dayclock:['AM/06:45/GET READY/OUT',.068,'#edc77b','book'],
 treeline:['FIELD DAY/at the coast',.154,'#ae1e21','book'],skyletters:['COASTLINE',.45,'#ffffff','bebas'],
 nightline:['STREET / AFTER / DARK',.048,'#fffcee','book'],nightpair:['STREET / AFTER / DARK',.048,'#fffcee','book'],nightpan:['STREET / AFTER / DARK',.048,'#fffcee','book'],
 aperture:['STREET/CINEMA',.12,'#fed14d','book'],bookturn:['We/find/the/road/at/dusk',.093,'#402515','italic'],
 scopecap:['Until next time',.114,'#ecc68c','italic'],goldstanza:['the/Light/of/evening',.26,'#edc54d','italic'],
 postword:['DAWN',.235,'#ffffff','anton']
}
const keys:Record<string,string>={
 paltype:'20,150,250,350,460,570,680,780,890',paperzoom:'200,514,744,857',fontwalk:'140,280,420,560,700,840',shutterburn:'170,330,500',daypanels:'160,300,516',diaryfade:'790',
 threecall:'100,500,750',dayclock:'220,510,790',doorlight:'88,120,230,268,510,546,699,731',treeline:'181',printswap:'460',skyletters:'530',nightpair:'410,690',
 tramwipe:'148,295,420,620,920',aperture:'33,58,645,945,980',gatejump:'100,300,500,600,700,800,900',filmfinish:'750',
 eyebeat:'60,125,185,250,310,375,440,500,562,625',bookturn:'70,120,185,220,330,400,480,600,700,940',embercut:'450',scopecap:'240',goldstanza:'227,450,670',academytail:'400',posttail:'440'
}
const tones:Record<string,[string,number]>={
 warmrail:['#ffae55',.18],dawn:['#f2b372',.21],field:['#ead47b',.16],monitor:['#344265',.43],
 neon:['#0d5962',.36],bluehour:['#183157',.49],olive:['#4a5c29',.35],scopeblue:['#236291',.42],
 filmprint:['#df9634',.28],filmflare:['#df9634',.28],filmfinish:['#df9634',.28],
 diary:['#e5c37f',.16],diaryfade:['#e5c37f',.16],scope:['#dd9046',.22],
 academy:['#e5a461',.17],academytail:['#e5a461',.17],postcardstreet:['#dda864',.13],posttail:['#dda864',.13]
}
const framed=new Set('paperzoom paperdrive fontwalk shutterburn diary daypanels dayreprise redissue diaryfade memorygate aperture gatejump filmprint filmflare filmfinish postcardstreet posttail postword'.split(' '))
// 对已保存的效果保留原来的渲染方式。新分镜明确写入各自的影调，切换「原版」可随时比较。
const treatments:Record<string,[string,number,number,number,string,number]>={
 classic:['原版',1,1,1,'#000000',0],
 copper:['站台铜青',1.06,1.055,1.08,'#245850',.145],
 day:['日光印刷',1.046,1.105,1.02,'#f4c780',.10],
 honey:['早晨暖光',1.042,1.03,1.02,'#f2c099',.14],
 field:['旷野胶片',1.087,1.15,1.065,'#dbbb79',.15],
 post:['夏日明信片',1.057,1.08,1.045,'#ed9a66',.114],
 surf:['海水青蓝',1.062,1.13,1.025,'#16879b',.123],
 cyan:['霓虹夜行',1.06,1.21,1.17,'#11737c',.22],
 print:['琥珀正片',1.079,.94,1.05,'#df9358',.24],
 scope:['宽银幕铜调',1.097,.89,1.05,'#cc9061',.185],
 olive:['橄榄金',1.072,.924,1.036,'#a4a652',.202],
 blue:['雨夜靛蓝',1.066,1.24,1.165,'#225caa',.32],
 dusk:['暮色紫灰',1.041,.93,1.039,'#84608b',.085]
}
const smooth=(t:number)=>{const p=clamp(t);return p*p*(3-2*p)}
const conditional={when:[{key:'text',not:['']}]}
const has=(a:string,ids:string)=>ids.split(' ').includes(a)
export function travelParams(a:string){
 const list:MotionParamDef[]=[]
 const add=(...defs:MotionParamDef[])=>list.push(...defs)
 const letters=captions[a],tone=tones[a]
 const enhance={when:[{key:'treatment',not:['classic']}]}
 const titleWhen={when:[...enhance.when,...conditional.when]}
 const show=(param:MotionParamDef):MotionParamDef=>({...param,...enhance})
 add(P.pick('treatment','画面风格',a==='travelcut'?'copper':'classic',Object.entries(treatments).map(([key,r]):[string,string]=>[key,r[0]])),
  show(P.num('push','推进／拉远',0,-.23,.23,.001)),show(P.num('drift','横移／画宽',0,-.18,.18,.001)),
  show(P.num('stops','画面曝光补偿',0,-1,1,.025)),
  show(P.num('falloff','边缘压暗',.165,0,.68,.005)))
 if(letters&&a!=='bookturn'&&!has(a,'paperzoom paperdrive'))add(
   {...P.num('shadow','字后暗部',.55,0,1,.01),...titleWhen})
 if(has(a,'daypanels redissue treeline aperture goldstanza threecall'))add(
   {...P.num('leading','行距比例',1,.75,1.46,.01),
    when:has(a,'daypanels redissue treeline')?[...enhance.when,{key:'text',has:'/'}]:titleWhen.when})
 if(has(a,'daypanels dayreprise'))add(show(P.num('slide','开栏行程占比',.38,0,1,.01)))
 if(a==='bookturn')add({...P.num('printZoom','词面推拉',.115,0,.35,.005),...titleWhen},show(P.num('grain','纸面纤维',.15,0,.56,.01)),show(P.num('curve','页缘弯曲',.083,.01,.23,.001)),show(P.num('tilt','纸页倾角',2.2,-11,11,.1)))
 if(a==='skyletters'){
  const inAir={when:[...enhance.when,{key:'img',not:['']}]}
  add({...P.num('reserve','人物两侧保留宽度',.88,0,1.34,.01),...titleWhen},
      show(P.image('img','空中透明层')),
      {...P.num('wingAngle','远伞角度',14,-90,90,1),...inAir},
      {...P.num('wingSize','远伞缩放',1.14,.25,2.4,.01),...inAir},
      {...P.num('wingX','远伞中心横坐标',.723,.05,.95,.005),...inAir},
      {...P.num('altitude','远伞中心高度',.274,.05,.88,.005),...inAir},
      {...P.num('travel','远伞横向行程',-.218,-.95,.95,.005),...inAir})
 }
 if(a==='bluehour')add(show(P.num('focusIn','入镜光斑直径与画高比',0,0,.25,.002)),show(P.num('focusOut','出镜光斑直径与画高比',0,0,.25,.002)))
 if(a==='tramwipe')add(show(P.num('slant','车窗倾角',-6,-24,24,.5)))
 if(a==='gatejump')add(show(P.num('seam','片缝高度',.035,0,.15,.001)))
 if(a==='memorygate')add(show(P.num('height','相片高度比',.84,.32,1,.003)))
 if(a==='wingpass'){
  const distant={when:[...enhance.when,{key:'img',not:['']}]}
  add(show(P.num('altitude','伞翼中心高度',.34,.08,.85,.005)),
      show(P.num('center','伞翼中心横坐标',.5,.08,.92,.005)),
      show(P.image('img','伴飞透明层')),
      {...P.num('farSize','伴飞缩放',.68,.2,1.6,.01),...distant},
      {...P.num('farX','伴飞横坐标',.766,.05,.95,.005),...distant},
      {...P.num('farY','伴飞高度',.27,.05,.89,.005),...distant},
      {...P.num('farTravel','伴飞行程',-.21,-.83,.83,.01),...distant})
 }
 if(a==='postword')add({...P.text('timing','标题起帧（千分比，留空立即出现）',''),...conditional})
 if(letters){
  const [copy,size,ink,font]=letters
  add(P.text('text','画面短题（斜杠分组）',copy))
  add({...P.pick('font','字体',font,[['book','常规衬线'],['italic','斜体衬线'],...effectFontOptions()]),...conditional})
  if(ink)add({...P.color('ink','标题颜色',ink),...conditional})
  add({...P.num('size','字号与画高比',size,.025,.72,.001),...conditional},
    {...P.num('x','标题横向位置',.5,.12,.88,.005),...conditional},
    {...P.num('y','标题纵向位置',a==='dayclock'?.911:.5,.08,.94,.005),...conditional})
  if(has(a,'daypanels redissue threecall treeline goldstanza'))add({...P.color('minor','副行颜色','#fff9e9'),...conditional})
 }
 if(keys[a])add({...P.text('timing','动作位置（千分比，逗号分隔）',keys[a]),...(has(a,'paltype fontwalk threecall dayclock treeline skyletters scopecap goldstanza')?conditional:{})})
 if(tone)add(P.color('tint','影调色',tone[0]),P.num('depth','调色混合',tone[1],0,.87,.01))
 if(framed.has(a))add(P.num('corner','片框圆角与画高比',a==='memorygate'?.092:.059,0,.32,.002))
 if(has(a,'academy academytail postword posttail postcardstreet'))add(P.num('width','中心画面宽度比',.75,.45,1,.005),P.num('shade','侧景压暗',.58,0,.97,.01))
 if(has(a,'scope scopeblue eyebeat bookturn embercut scopecap'))add(P.num('height','有效画幅高度比',.74,.42,1,.005))
 if(has(a,'paperzoom paperdrive'))add(P.color('paper','纸底色','#fffcfa'),
   {...P.num('start','字孔起始占宽',a==='paperzoom'?.22:.67,.05,10,.01),...conditional},
   {...P.num('finish','字孔结束占宽',a==='paperzoom'?.67:2,.1,12,.01),...conditional})
 if(has(a,'daypanels dayreprise'))add(P.color('paper','纸底与分隔线颜色','#f3ebc9'),P.num('gutter','分栏间距比',.003,0,.065,.001))
 if(a==='paltype')add({...P.num('space','字间距与画宽比',.052,0,.12,.002),...conditional})
 if(a==='memorygate')add(P.num('width','相片宽度与画宽比',.74,.4,.95,.005),P.color('paper','片框底色','#0d0c13'))
 if(has(a,'filmflare gatejump shutterburn aperture embercut'))add(P.color('leak','漏光色','#fc731e'),P.num('flare','曝光强度',.93,.15,1,.01))
 if(a==='doorlight')add(P.num('exposure','开门亮度',.39,0,.92,.01))
 if(a==='printswap')add(P.num('amount','负色混合',.74,.15,1,.01))
 if(a==='treeline')add({...P.num('threshold','遮字的暗部阈值',.28,.04,.82,.01),...conditional})
 if(a==='skyletters')add({...P.num('opacity','字面不透明度',.74,.15,1,.01),...conditional})
 if(a==='wingpass')add(P.num('scale','伞翼缩放',1.2,.3,3,.01),P.num('angle','伞翼角度',29,-90,90,1),P.num('travel','横向位移比',.32,-.8,.8,.01))
 if(a==='nightpair')add(P.num('split','分栏位置',.5,.18,.82,.01))
 if(a==='tramwipe')add(P.color('wash','车窗反射','#5bb9ad'),P.num('feather','柔边宽度比',.23,.025,.57,.005))
 if(has(a,'rainpan nightpan'))add(P.num('angle','甩动角度',0,-180,180,1),P.num('length','拖影距离与画宽比',.27,.02,.69,.01),
   show(P.num('peakAt','甩动峰值位置',.49,.1,.9,.005)),show(P.num('sweepTime','甩动时长与段长比',1.02,.24,1.64,.005)))
 if(a==='bookturn')add(P.color('paper','纸页色','#eed39d'),P.num('fold','书脊阴影',.52,0,1,.01))
 if(a==='embercut')add(show(P.image('img2','回望特写')),show(P.num('emberX','火光中心横坐标',.43,.1,.9,.005)),
   show(P.num('emberWidth','火光展开宽度',.246,.08,.52,.002)),
   show(P.num('emberRise','火光上升高度',.677,.28,1.1,.005)))
 if(a==='eyebeat')add(P.num('zoom','眼部放大',1.8,1,3,.01))
 return list
}
let tmp:HTMLCanvasElement|undefined
export function drawTravel(c:Ctx,w:number,h:number,hero:Pict,imgs:(Pict|null)[],a:string,v:MotionValues,t:number){
 const N=(key:string,d:number)=>numParam(v,key,d),S=(key:string,d:string)=>strParam(v,key,d)
 const preset=S('treatment',a==='travelcut'?'copper':'classic')
 const treatment=treatments[preset]??treatments.classic, modern=treatment!==treatments.classic
 const [,contrast,saturation,expose,cast,strengthOfCast]=treatment
 const timed=t*.42+.58*smooth(t),push=N('push',0),drift=N('drift',0)
 const zoom=1+Math.abs(drift)+(push<0?-push*(1-timed):push*timed),travelX=(1-zoom)/2+drift*(timed-.5)
 const leading=modern?N('leading',1):1,shadow=modern?N('shadow',.55):0
 const grade='contrast('+contrast+') saturate('+saturation+') brightness('+(expose*2**N('stops',0))+')'
 const [copy,sz,col,family]=captions[a]??['',.12,'#fff','heavy']
 const text=Array.from(S('text',copy)).slice(0,48).join(''),words=text.split('/').map(part=>part.trim())
 const x=N('x',.5),y=N('y',a==='dayclock'?.911:.5),size=N('size',sz),ink=S('ink',col),minor=S('minor','#fff9e9'),font=S('font',family)
 const cuts=S('timing',keys[a]??'').split(/[,， ]+/).filter(Boolean).map(Number).filter(z=>z>=0&&z<1000).sort((a,b)=>a-b).map(f=>f/1000)
 const k=cuts.filter(f=>t+.0005>=f).length,last=cuts[k-1]??0,step=clamp((t-last)/Math.max(.0001,(cuts[k]??1)-last))
 const [A,B,,fg]=imgs,pi=Math.PI
 const save=(draw:()=>void)=>{c.save();draw();c.restore()}
 const original=(p:Pict|null=hero,X=0,Y=0,W=1,H=1,g=c)=>{const q=p??hero;coverAt(g,q.img,q.iw,q.ih,X*w,Y*h,W*w,H*h,.5,.5)}
 const pic=(p:Pict|null=hero,X=0,Y=0,W=1,H=1,g=c)=>{
  if(!modern){original(p,X,Y,W,H,g);return}
  const subject=p===fg&&!!fg
  const matte=subject&&a==='wingpass'
  const z=matte?1:zoom
  g.save()
  if(!matte&&p!==A&&p!==B&&W===1&&H===1){
   g.beginPath();g.rect(X*w,Y*h,W*w,H*h);g.clip()
  }
  g.filter=(g.filter&&g.filter!=='none'?g.filter+' ':'')+grade
  original(p,X+(matte?0:travelX)*W,Y+(1-z)*H/2,W*z,H*z,g)
  g.filter='none'
  if(!subject&&(g===c||has(a,'rainpan nightpan'))){
   g.globalCompositeOperation='soft-light';g.fillStyle=cast;g.globalAlpha*=strengthOfCast
   g.fillRect(X*w,Y*h,W*w,H*h)
  }
  g.restore()
 }
 const vignette=()=>{
  if(!modern||!N('falloff',.165))return
  save(()=>{
   c.translate(w/2,h/2);c.scale(w,h)
   const shade=c.createRadialGradient(0,0,.222,0,0,.703)
   shade.addColorStop(0,'rgba(12,9,16,0)');shade.addColorStop(.64,'rgba(12,9,16,.36)');shade.addColorStop(1,'#0b0911')
   c.globalAlpha*=N('falloff',.165);c.fillStyle=shade;c.fillRect(-.5,-.5,1,1)
  })
 }
 const fill=(color:string,opacity=1,X=0,Y=0,W=1,H=1)=>save(()=>{c.fillStyle=color;c.globalAlpha*=clamp(opacity);c.fillRect(X*w,Y*h,W*w,H*h)})
 const mask=(X:number,Y:number,W:number,H:number,r:number,draw:()=>void)=>save(()=>{
  c.beginPath();c.roundRect(X*w,Y*h,W*w,H*h,r*h);c.clip();draw()
 })
 const card=(fn:()=>void,width=1,height=1,bg='#0b0a0e')=>{
  fill(bg)
  mask((1-width)/2,(1-height)/2,width,height,N('corner',a==='memorygate'?.092:.059),fn)
 }
 const view=(fn:()=>void)=>{const height=N('height',.74);fill('#000');mask(0,(1-height)/2,1,height,0,fn)}
 const wash=(color:string,alpha:number)=>save(()=>{c.globalCompositeOperation='soft-light';fill(color,alpha);c.globalCompositeOperation='multiply';fill(color,alpha*.66)})
 const tint=()=>{if(tones[a])wash(S('tint',tones[a][0]),N('depth',tones[a][1])*(modern?.44:1))}
 const leak=(intensity:number,center=.18)=>{
  const grd=c.createLinearGradient(0,0,w,0),hue=S('leak','#fc731e')
  grd.addColorStop(0,hue);grd.addColorStop(clamp(center),'#fff3ae');grd.addColorStop(1,hue)
  save(()=>{c.globalCompositeOperation='screen';c.globalAlpha=clamp(intensity*N('flare',.93));c.fillStyle=grd;c.fillRect(0,0,w,h)})
 }
 const face=(f:string,px:number)=>f==='book'||f==='italic'?(f==='italic'?'italic ':'')+px+'px "Times New Roman","SimSun",serif':effectFont(f,px)
 const line=(s:string|undefined,X=x,Y=y,em=size,W=.83,color=ink,f=font,stretch=false)=>{
  if(!s)return
  save(()=>{
   const hh=Math.min(.8,em)*h
   c.font=face(f,hh);c.textBaseline='middle';c.textAlign='center'
   if(modern){
    const metrics=c.measureText(s)
    const ascent=metrics.actualBoundingBoxAscent,descent=metrics.actualBoundingBoxDescent
    const lh=Math.max(1,ascent+descent)
    const fit=Math.min(1,(W*w)/Math.max(1,metrics.width),h*.8/lh)
    const wide=stretch?Math.min(W*w/Math.max(1,metrics.width),1.46):fit
    const bound=Math.max(.04*w,metrics.width*wide*.5+.033*w)
    const Xp=Math.max(bound,Math.min(X*w,w-bound))
    const Yp=Math.max(.04*h+lh*fit*.5,Math.min(Y*h,h*.96-lh*fit*.5))
    // 亮窗和天空只在字的实测范围内柔和压暗。小字与大字的衬底跟着各自行高走。
    if(shadow&&has(a,'postword goldstanza nightline nightpan nightpair scopecap'))save(()=>{
     const rx=metrics.width*wide*.81+h*.064,ry=lh*fit*.98+h*.063
     c.translate(Xp,Yp);c.scale(rx,ry)
     const scrim=c.createRadialGradient(0,0,.29,0,0,1)
     scrim.addColorStop(0,'rgba(12,10,13,.65)');scrim.addColorStop(.45,'rgba(12,10,13,.45)');scrim.addColorStop(1,'rgba(12,10,13,0)')
     c.globalAlpha*=shadow;c.fillStyle=scrim;c.fillRect(-1,-1,2,2)
    })
    c.translate(Xp,Yp);c.scale(wide,fit);c.fillStyle=color
    c.shadowColor='rgba(9,6,8,'+shadow+')';c.shadowBlur=h*.010;c.shadowOffsetY=h*.0025
    c.fillText(s,0,(ascent-descent)*.5)
    return
   }
   const m=c.measureText(s),width=Math.min(Math.max(.02,W)*w,stretch?w:m.width)
   c.translate(Math.max(.014*w+width*.5,Math.min(w*X,w*.986-width*.5)),Math.max(hh*.47,Math.min(h*Y,h-hh*.47)))
   c.scale(width/Math.max(1,m.width),1);c.fillStyle=color;c.shadowColor='#100c0a80';c.shadowBlur=h*.007
   c.fillText(s,0,0)
  })
 }
 const finish=()=>{if(k)fill('#000',.935*step)}
 const split=()=>{const gate=N('width',.75)
  save(()=>{c.filter='blur('+Math.max(3,h*.019)+'px)';pic(hero,-.05,-.05,1.1,1.1)})
  fill('#080808',N('shade',.58))
  mask((1-gate)/2,0,gate,1,a.startsWith('post')?N('corner',.059):0,()=>{pic(hero,(1-gate)/2,0,gate,1);tint()})
 }
 const head=()=>{
  if(!text)return
  if(modern){
   const offset=leading*size*.652
   save(()=>{
    c.shadowBlur=h*.044;c.shadowColor='#28110a99'
    line(words[1]??words[0],x,y,size,.65,ink,font,true)
    if(words[1])line(words[0],x,y-offset,size*.196,.53,minor,'poppins')
    line(words[2],x,y+offset,size*.167,.50,minor,'poppins')
   })
   return
  }
  line(words[1]??words[0],x,y,size,.69)
  if(words[1])line(words[0],x,y-size*.78,size*.229,.65,minor,'heavy')
  line(words[2],x,y+size*.83,size*.225,.66,minor,'regular')
 }
 const smear=()=>{
  if(modern){
   const r=N('angle',0)*pi/180
   const phase=smooth((t-N('peakAt',.49))/N('sweepTime',1.02)+.5)
   const power=Math.sin(pi*phase)
   const d=N('length',.27)*power
   const across=a==='rainpan'&&A,into=across?smooth((phase-.29)/.42):0
   const dx=Math.cos(r),dy=Math.sin(r)*w/h
   const z=1+power*.021+d*.68*Math.max(Math.abs(dx),Math.abs(dy))
   shutterPan(c,w,h,r,d,g=>{
    const plane=(p:Pict,offset:number)=>pic(p,(1-z)/2+offset*dx,(1-z)/2+offset*dy,z,z,g)
    if(into<1)plane(hero,across?d*.32:d*(phase-.5)*.66)
    if(across&&into>0){
     g.save();g.globalAlpha*=into;plane(across,-d*.32);g.restore()
    }
   })
   vignette()
   return
  }
  const r=N('angle',0)*pi/180,len=N('length',.27)*(.35+.65*Math.sin(t*pi)),z=1+len*1.8
  for(let j=0;j<10;j++)save(()=>{const d=len*((j-4.5)/9+.35*(t-.5));c.globalAlpha=1/(j+1);pic(hero,(1-z)/2+d*Math.cos(r),(1-z)/2+d*Math.sin(r)*w/h,z,z)})
 }
 c.save()
 if(modern&&has(a,'travelcut paltype threecall dayclock doorlight treeline monitor bluehour neon warmrail dawn field olive printswap skyletters wingpass nightline nightpair tramwipe goldstanza')){
  pic()
  if(a==='bluehour'){
   const diameter=N('focusIn',0)*(1-timed)+N('focusOut',0)*timed
   rackFocus(c,w,h,diameter,g=>pic(hero,0,0,1,1,g))
  }
  vignette()
 }
 switch(a){
 case 'travelcut':if(!modern)original()
  break
 case 'paltype':{
  wash('#174846',.32)
  const chars=Array.from(text),j=k===0?4:k<=5?k-1:Math.max(0,9-k)
  if(modern){
   const gap=Math.min(.83/Math.max(1,chars.length),N('space',.052)+size*.16)
   const count=Math.ceil(chars.length*j/4)
   for(const [i,ch] of chars.slice(0,count).entries()){
    const enter=k>=2&&k<=5&&i>=Math.ceil(chars.length*(j-1)/4)
    line(ch,x+(i-(chars.length-1)/2)*gap,y+(enter?.013*(1-smooth(step*3)):0),size,gap*.8)
   }
   break
  }
  const visible=chars.slice(0,Math.ceil(chars.length*j/4)),gap=Math.min(.87/Math.max(1,visible.length),N('space',.052)+size*.16)
  visible.forEach((ch,i)=>line(ch,x+(i-(visible.length-1)/2)*gap,y,size,gap*.69))
  break}
 case 'paperzoom':case 'paperdrive':card(()=>{
  fill(S('paper','#fffcfa'))
  const drive=a==='paperdrive'
  const word=drive?text:k>1?words[1]??words[0]:words[0]
  if(!word||!drive&&!k)return
  const first=N('start',drive?.67:.22),end=N('finish',drive?2:.67)
  let scale=(first+(end-first)*(drive?t:Math.max(0,(t-(cuts[1]??.5))/(1-(cuts[1]??.5)))**2))*size/.24
  if(modern){
   const u=drive?t:k<2?0:k===2?.295*step:k===3?.295+.229*step:.524+.476*step
   scale=first*(end/first)**clamp(u)*size/.24
  }
  tmp??=document.createElement('canvas')
  if(tmp.width!==w||tmp.height!==h){tmp.width=w;tmp.height=h}
  const g=tmp.getContext('2d')!
  g.clearRect(0,0,w,h);g.save()
  g.font=face(font,.3*h);g.textAlign='center';g.textBaseline='middle'
  const box=g.measureText(word)
  let z=w*scale/Math.max(1,box.width)
  if(modern){
   // 先对齐实际墨迹中心。越过读字阶段后，再把视点平滑地送入字的实心笔画。
   const [dx,dy]=inkFocus(face(font,96),word),follow=smooth((scale-.72)/1.11)
   const height=Math.max(1,box.actualBoundingBoxAscent+box.actualBoundingBoxDescent)
   const centered=(box.actualBoundingBoxAscent-box.actualBoundingBoxDescent)/2
   const readable=Math.min(z,.84*h*scale/height)
   z=readable+(z-readable)*follow
   g.translate(w*x-follow*dx*z*box.width,h*y+z*((1-follow)*centered-follow*dy*.3*h))
  }else g.translate(w*(x-.035*Math.max(0,scale-1)),h*y)
  g.scale(z,z);g.fillStyle='#fff';g.fillText(word,0,0)
  g.setTransform(1,0,0,1,0,0);g.globalCompositeOperation='source-in';pic(hero,0,0,1,1,g);g.restore();c.drawImage(tmp,0,0)
  if(modern){
   if(scale>3.5)save(()=>{c.globalAlpha=smooth((scale-3.5)/2.95);pic()})
   vignette()
  }else if(scale>6){c.globalAlpha=clamp((scale-6)/5);pic()}
 });break
 case 'fontwalk':case 'shutterburn':card(()=>{
  if(a==='shutterburn'&&k>=3){fill('#100e13');return}
  pic();vignette();wash('#b49355',.17)
  if(a==='fontwalk')line(text,x,y,size,.37,ink,[font,'book','poppins','italic','marker','anton','heavy'][k%7])
  else {leak(k===1?1:.85,.22+.56*t);fill('#fffae8',k===1?.14:.93);line(text,x,y,size,.38)}
 });break
 case 'diary':case 'diaryfade':case 'redissue':card(()=>{
  pic();vignette();tint();if(a==='redissue')head()
  if(a==='diaryfade')finish()
 });break
 case 'daypanels':case 'dayreprise':card(()=>{
  fill(S('paper','#f3ebc9'))
  const gap=N('gutter',.003),cols=a==='dayreprise'?3:Math.min(3,1+k)
  const plates=[hero,A,B]
  for(let j=0;j<cols;j++){
   const left=j/3+gap*.5
   const progress=a==='dayreprise'?smooth((t-.118*j)*3.6):j===k?smooth(step*2.55):1
   const dy=modern?(1-progress)*N('slide',.38)*(j%2?1:-1):0
   mask(left,0,1/3-gap,1,0,()=>pic(plates[j],left,dy,1/3-gap,1))
  }
  vignette()
  if(k>=3)head()
 });break
 case 'threecall':{
  wash('#c09148',.17)
  if(modern){
   const bump=1+.076*Math.sin(clamp(step*4)*pi)
   if(k>=1)line(words[0],x-.055,y-size*.66*leading,size*.47*(k===1?bump:1),.26,minor,'italic')
   if(k>=2)line(words[1],x,y,size*(k===2?bump:1),.405)
   if(k>=3)line(words[2],x+.061,y+size*.64*leading,size*.47*bump,.26,minor,'italic')
   break
  }
  if(k>=1)line(words[0],x-.075,y-size*.8,size*.43,.29,minor)
  if(k>=2)line(words[1],x,y,size,.42)
  if(k>=3)line(words[2],x+.074,y+size*.77,size*.43,.29,minor)
  break}
 case 'dayclock':{
  wash('#cd8e51',.28)
  if(modern&&text)save(()=>{
   const shade=c.createLinearGradient(0,0,0,h)
   shade.addColorStop(0,'#1c0c0100');shade.addColorStop(clamp(y-.3),'#1c0c0100')
   shade.addColorStop(y,'#190c046e');shade.addColorStop(1,'#170a0677')
   c.globalAlpha*=shadow;c.fillStyle=shade;c.fillRect(0,0,w,h)
  })
  line(words[k]??words.at(-1),x,y,size,.66)
  break}
 case 'doorlight':{
  const expo=N('exposure',.39)
  if(modern){
   const travel=smooth((t-.025)/.6)
   fill('#150e16',expo*(1-travel)*.68)
   save(()=>{
    const sweep=c.createLinearGradient(0,0,w,h*.072)
    const d=.34+.54*travel
    sweep.addColorStop(0,'#f7a46500');sweep.addColorStop(d,'#ffefd6');sweep.addColorStop(1,'#fff0e100')
    c.globalCompositeOperation='screen'
    c.globalAlpha=expo*(.17+.58*Math.sin(pi*travel)+(k%2?.50:0))
    c.fillStyle=sweep;c.fillRect(0,0,w,h)
   })
   break
  }
  wash('#cc935e',.18);fill('#100e12',.13+expo*(k===0?.71:0))
  if(k%2)save(()=>{c.globalCompositeOperation='screen';fill('#fff6d6',expo)})
  break}
 case 'treeline':{
  wash('#ac864d',.12)
  if(k&&text){
   tmp??=document.createElement('canvas')
   if(tmp.width!==w||tmp.height!==h){tmp.width=w;tmp.height=h}
   const g=tmp.getContext('2d',{willReadFrequently:true})!
   g.clearRect(0,0,w,h);pic(hero,0,0,1,1,g)
   const source=g.getImageData(0,0,w,h),px=source.data,threshold=N('threshold',.28)*255
   for(let j=0;j<px.length;j+=4)px[j+3]=255*clamp((threshold-px[j]*.24-px[j+1]*.63-px[j+2]*.13+12)/24)
   g.putImageData(source,0,0)
   line(words[0],x,y-size*.26,size,.56,ink,font,true)
   line(words[1],x,y+size*.57*leading,size*(modern?.42:.65),.49,minor,'italic')
   c.drawImage(tmp,0,0)
  }
  break}
 case 'memorygate':{
  const width=N('width',.74)
  const height=modern?N('height',.84):.968
  card(()=>{if(modern){pic(hero,(1-width)/2,(1-height)/2,width,height);vignette()}else pic(hero,(1-width)/2,0,width,1)},width,height,S('paper','#0d0c13'));break}
 case 'monitor':case 'bluehour':case 'neon':case 'warmrail':case 'dawn':case 'field':case 'olive':tint();break
 case 'printswap':{
  if(!k)save(()=>{
   const amount=N('amount',.74)
   c.globalCompositeOperation='difference';fill('#fff',amount)
   if(modern){c.globalCompositeOperation='soft-light';fill(cast,strengthOfCast*1.6)}
  })
  break}
 case 'skyletters':{
  // 同一镜内的远伞和人物分别取自两条透明动态素材。人像在字和伞的前面。
  if(modern&&A)save(()=>{
   const z=N('wingSize',1.14)
   c.translate(w*(N('wingX',.723)+N('travel',-.218)*(timed-.5)),h*(N('altitude',.274)+.018*Math.sin(t*pi)))
   c.rotate(N('wingAngle',14)*pi/180)
   c.scale(z,z)
   c.filter=grade
   original(A,-.525,-.565,1,1)
  })
  if(k)save(()=>{
   c.globalAlpha=N('opacity',.74)
   const reserve=modern?N('reserve',.88):0
   const range=fg&&reserve?subjectRange(fg,.5+(y-.5)/zoom,size*.77/zoom,.11):null
   const title=modern?words.join(''):text,letters=Array.from(title)
   if(!reserve||letters.length<2){line(title,x,y,size,.94,ink,font,true);return}
   // 透明前景按字带测宽。还未装入抠像、或人物已离画时，保留可手调的中缝。
   const [lo,hi]=range??[.431,.569]
   const mid=Math.round(((lo+hi)*zoom*.5+travelX)*25)/25
   const center=mid+x-.5
   const half=Math.min(.192,Math.max(.02,Math.ceil((hi-lo)*zoom*25)/50)*reserve)
   if(mid<.23||mid>.77||center-half<.13||center+half>.87){line(title,x,y,size,.94,ink,font,true);return}
   const index=Math.max(1,Math.min(letters.length-1,Math.round(letters.length*mid+.04)))
   const parts=words.length===2&&words.every(Boolean)?words:[letters.slice(0,index).join('').trim(),letters.slice(index).join('').trim()]
   const left=center-half-.034,right=.966-center-half
   c.font=face(font,h*size)
   const em=parts.map(s=>Math.max(1,c.measureText(s).width))
   const ratio=Math.min(1,left*w/em[0],right*w/em[1])
   const H=size*ratio
   line(parts[0],center-half-em[0]*ratio/(2*w),y,H,left)
   line(parts[1],center+half+em[1]*ratio/(2*w),y,H,right)
  })
  if(fg)pic(fg)
  break}
 case 'wingpass':{
  if(modern&&A)save(()=>{
   const far=N('farSize',.68)
   c.translate(w*(N('farX',.766)+(timed-.5)*N('farTravel',-.21)),h*(N('farY',.27)+.018*Math.sin(pi*t)))
   c.rotate(pi*.103);c.scale(far,far);c.filter=grade
   c.globalAlpha*=.884
   original(A,-.515,-.465,1,1)
  })
  if(fg)save(()=>{
   const sc=N('scale',1.2)
   c.translate(w*((modern?N('center',.5):.5)+(.5-(modern?timed:t))*N('travel',.32)),h*(modern?N('altitude',.34)+.069*Math.sin(t*pi-.91):.27+.14*t))
   c.rotate(N('angle',29)*pi/180);c.scale(sc,sc)
   pic(fg,-.514,-.465,1,1)
  });break}
 case 'nightline':case 'nightpan':case 'nightpair':{
  if(a==='nightpan')smear()
  if(a==='nightpair'){
   const gap=N('split',.5)
   mask(gap,0,1-gap,1,0,()=>pic(A,gap,0,1-gap,1))
   if(k>1)mask(0,0,gap,1,0,()=>pic(hero,0,0,gap,1))
   else if(k)fill('#072739',.56,gap,0,1-gap,1)
  }
  wash('#0f584f',.44)
  words.forEach((word,j)=>line(word,x+(j-(words.length-1)*.5)*.25,y,size,.227))
  break}
 case 'tramwipe':{
  if(modern){
   const F=N('feather',.23)
   const at=[-.29,.019,.258,.54,.78,1.16,1.32]
   const j=Math.min(k,5),ratio=at[j]+step*(at[j+1]-at[j])
   const slope=Math.tan(N('slant',-6)*pi/180)
   const X=ratio*w
   const edge=(Y:number)=>X+(Y-h/2)*slope
   save(()=>{
    c.beginPath();c.moveTo(-w,0);c.lineTo(edge(0),0);c.lineTo(edge(h),h);c.lineTo(-w,h);c.closePath();c.clip();pic(A)
   })
   save(()=>{
    c.translate(X,h/2);c.transform(1,0,slope,1,0,0)
    const d=w*F,g=c.createLinearGradient(-d,0,d,0),color=S('wash','#5bb9ad')
    g.addColorStop(0,'#0c202600');g.addColorStop(.2,'#0a1e2494')
    g.addColorStop(.36,'#15272e');g.addColorStop(.394,color)
    g.addColorStop(.428,'#19242b');g.addColorStop(.62,'#050f15')
    g.addColorStop(.7,'#183236b0');g.addColorStop(1,'#0b1a1e00')
    c.fillStyle=g;c.fillRect(-d,-h,d*2,h*2)
    c.globalAlpha=.48;c.fillStyle=color
    c.fillRect(-d*.32,-h*.27,d*.4,h*.018);c.fillRect(-d*.12,h*.125,d*.36,h*.006)
   })
   vignette()
   break
  }
  const p=[-.4,.12,.31,.59,.75,1.25][Math.min(k,5)],q=p+.13*step
  const F=N('feather',.23)
  mask(0,0,clamp(q),1,0,()=>pic(A))
  save(()=>{
   const grad=c.createLinearGradient((q-F)*w,0,(q+F)*w,0),color=S('wash','#5bb9ad')
   grad.addColorStop(0,'transparent');grad.addColorStop(.45,color);grad.addColorStop(.58,color);grad.addColorStop(1,'transparent')
   c.fillStyle=grad;c.globalAlpha=.92;c.fillRect(0,0,w,h)
  })
  break}
 case 'aperture':{
  fill('#0d0b0e')
  const height=k===1?0:k===2?.012+.988*step:1
  if(height)mask(0,.5-height/2,1,height,N('corner',.059),()=>{
   pic();vignette();wash('#966029',modern?.30:.49)
   if(modern&&(k===0||k>=3)){
    const field=c.createRadialGradient(x*w,y*h,w*.03,x*w,y*h,w*.41)
    field.addColorStop(0,'#23150dc7');field.addColorStop(1,'#150e0300')
    c.fillStyle=field;c.fillRect(0,0,w,h)
   }
   if(k===0||k>=3){
    line(words[0],x,y-size*(modern?.476*leading:.43),size,.64)
    line(words[1],x,y+size*(modern?.476*leading:.43),size,.64)
   }
   if(k>=4){leak(1,.23+.51*step);if(k>=5)fill('#ffe8a5',N('flare',.93)*.8)}
  })
  if(!height)fill('#141319')
  break}
 case 'filmflare':case 'filmprint':case 'filmfinish':card(()=>{
  pic();vignette();tint()
  if(a==='filmflare')leak(Math.max(0,1-t*8))
  if(a==='filmfinish')finish()
 });break
 case 'gatejump':{
  fill('#0d0909')
  if(modern){
   const gap=N('seam',.035)
   const at=[0,.17,.56,.92,1.26,1.63,1.93,2,2]
   const j=Math.min(k,7)
   const shift=at[j]+step*(at[j+1]-at[j])
   for(let i=0;i<3;i++){
    const yy=i-shift+gap/2,height=1-gap
    if(yy+height<=0||yy>=1)continue
    mask(0,yy,1,height,N('corner',.059),()=>pic(i?A:hero,0,yy,1,height))
   }
   if(k>=4&&k<=6)leak(k===5?.91:.47,.86-.7*t)
   if(k===5)fill('#fff8e0',N('flare',.93)*.56)
   vignette()
   break
  }
  const shift=k===0?0:k===1?.32+.55*step:k===2?.94+.06*step:k===3?1.24+.48*step:2
  for(let j=0;j<3;j++){
   const Y=j-shift+.026
   if(Y>=1||Y+.948<=0)continue
   mask(.01,Y,.98,.948,N('corner',.059),()=>pic(j===2?A:hero,.01,Y,.98,.948))
  }
  wash('#d68327',.22)
  if(!k||k>=5)leak(k===5?1:k===6?.94:.64,.84-.68*t)
  if(k===5)fill('#fff9e5',N('flare',.93))
  break}
 case 'scope':case 'scopeblue':case 'scopecap':case 'embercut':case 'eyebeat':case 'bookturn':view(()=>{
  if(a==='eyebeat'){
   const z=N('zoom',1.8)
   pic(k%2?A:hero,.5-z*.5,.52-z*.49,z,z)
   wash('#cb8851',modern?.21:.52);vignette()
   return
  }
  if(a!=='bookturn'||!modern){pic();tint();vignette()}
  if(a==='scopecap'&&k){
   if(modern)fill('#181115',.2*smooth(step*6))
   save(()=>{
    if(modern)c.globalAlpha*=.48+.52*smooth(step*7)
    line(text,x,modern?y+.015*(1-smooth(step*7)):y,size,.77)
   })
  }
  if(a==='embercut'){
   if(modern){
    // 前一次落键仍在骑行动作中，后一次落键换到前段眼神。后一镜只在眼中反光，至段尾才显露。
    if(k&&B){
     const pull=1.06+.102*step
     pic(B,(1-pull)/2,(1-pull)/2,pull,pull)
     if(A)save(()=>{
      c.globalCompositeOperation='screen';c.globalAlpha=.105+.197*smooth(step)
      pic(A)
     })
    }else if(k)pic(A)
    wash('#194067',k?.32:.55)
    fill('#061021',k?.37:.52)
    burnThrough(c,w,h,{time:t,close:k>0,step,strength:N('flare',.93),x:N('emberX',.43),width:N('emberWidth',.246),
      height:N('emberRise',.677),tint:S('leak','#fc731e')})
    vignette()
   }else{
    if(k)pic(A)
    leak(.38+.6*Math.sin(pi*step),.23+.61*step)
   }
  }
  if(a==='bookturn'){
   if(modern){
    // 纸页覆盖整个画面，机位及曝光必须作用到纸面，和词面推拉分开控制。
    tmp??=document.createElement('canvas')
    if(tmp.width!==w||tmp.height!==h){tmp.width=w;tmp.height=h}
    const page=tmp.getContext('2d')!
    page.clearRect(0,0,w,h)
    paperLeaf(page,w,h,{k,step,x,y,size,words:words.filter(Boolean),zoom:N('printZoom',.115),copy:words[k-4]??words.at(-1)??'',paper:S('paper','#eed39d'),
     ink,fold:N('fold',.52),grain:N('grain',.15),tilt:N('tilt',2.2),bow:N('curve',.083),font:n=>face(font,n)})
    save(()=>{
     const gain=2**N('stops',0)
     if(gain!==1)c.filter='brightness('+gain+')'
     c.drawImage(tmp!,travelX*w,(1-zoom)*h/2,zoom*w,zoom*h)
    })
    vignette();return
   }
   const turning=k<4||k>9
   const fold=N('fold',.52),spine=.28+.41*Math.cos(pi*step)
   fill(S('paper','#eed39d'),turning?.76:.94)
   save(()=>{
    c.translate(x*w,y*h);c.rotate((k%2?1:-1)*(.075+.096*(1-step)))
    c.translate(-x*w,-y*h)
    if(!turning)line(words[k-4]??words.at(-1),x+.048*(.5-step),y,size*(.87+.28*step),.62)
   })
   save(()=>{
    const grd=c.createLinearGradient((spine-.17)*w,0,(spine+.14)*w,.16*h)
    grd.addColorStop(0,'transparent');grd.addColorStop(.5,'#4c200b');grd.addColorStop(.56,'#5c2508');grd.addColorStop(1,'transparent')
    c.fillStyle=grd;c.globalAlpha=fold*(turning?1:.47);c.fillRect(0,0,w,h)
   })
  }
 });break
 case 'goldstanza':{
  wash('#737634',.34);fill('#050e0a',.21)
  if(modern){
   const offset=.581*size*leading
   const land=(j:number)=>k===j?.015*(1-smooth(step*4)):0
   if(k>=1)line(words[1],x,y+land(1),size,.60)
   line(words[0],x+size*.33,y-offset+land(0),size*.367,.25,minor,'italic')
   if(k>=2)line(words[2],x-size*.402,y+offset+land(2),size*.356,.117,minor,'italic')
   if(k>=3)line(words[3],x+size*.209,y+offset+land(3),size*.376,.262,ink,'italic')
   break
  }
  line(words[0],x+size*.362,y-size*.54,size*.278,.24,minor,'italic')
  if(k>=1)line(words[1],x,y,size,.57)
  if(k>=2)line(words[2],x-size*.325,y+size*.487,size*.297,.16,minor,'italic')
  if(k>=3)line(words[3],x+size*.205,y+size*.487,size*.289,.31,minor,'italic')
  break}
 case 'rainpan':smear();wash('#122d60',modern?.18:.49);break
 case 'academy':case 'academytail':case 'postword':case 'postcardstreet':case 'posttail':{
  split();vignette()
  if(a==='postword'&&(!cuts.length||k)){
   if(modern){
    const progress=smooth((cuts.length?step:t)*4)
    const avail=N('width',.75)-.065,px=Math.max(.5-avail*.5,Math.min(x,.5+avail*.5))
    const width=Math.max(.14,Math.min(.64,avail-2*Math.abs(px-.5)))
    line(text,px,y+.02*(1-progress),size*(.928+.072*progress),width)
   }else line(text,x,y,size,.62)
  }
  if(a==='academytail'||a==='posttail')finish()
  break}
 }
 c.restore()
 const strength=N('mix',1)
 if(strength<1)save(()=>{c.globalCompositeOperation='source-over';c.globalAlpha=1-strength;original()})
}

