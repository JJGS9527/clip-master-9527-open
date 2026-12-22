import { E11_ACTION, scoreLayers, type ScoreAction } from '@kb/project-schema'
import { subjectRange } from './fxE11Masks'
import { isTravel, travelParams, drawTravel } from './fxE11Travel'
import { coverAt } from './fxAdHost'
import { effectFont, effectFontOptions } from './effectFonts'
import type { EffectAssetDef } from './effects'
import type { Eb3Painter } from './fxEb3'
import { pictOf, timeOf, type Ctx, type Pict, type Box } from './fxWgKit'
import { clamp, E, P } from './motionLib/kit'
import { numParam, strParam, boolParam, type MotionValues } from './motionParams'


type A=Exclude<ScoreAction,'cut'|'body'>
const ops=(Object.keys(E11_ACTION) as ScoreAction[]).filter((a):a is A=>a!=='cut'&&a!=='body')
const is=(a:A,list:string)=>list.split(' ').includes(a)
const keyOps='quiettitle facejoin whiplash collage precut pairedprints whiteprints rowwipe diagwipe sliver burstface overlayface shrinkstack postcardflip portal lastcircle airring summit canopy parade sunrobe lettergate stepsign ember sideslide keytitle bandfold rays palmgate lightwalk sparktiles papercut skycut buildings market halfin turning station tilesnine echoquad roadfilm holecity citylist gateposts gridexit windowrow mirrorcut nightshutters computer quadshift reality photostart coordinates latitude cardfan flipout titletake bodylines latebody rimlight marquee walkghost crosssign mistinto towerhours slitintro slitdusk mouth stacktrail burstpost phototurn waterfold twinfall stationcall stationcrowd wingtile postflash redrule redgrid redframe redout negwindow memories lensstop lightleak endghost citycount slowphrase wall type stairs piano screen cross bubbles tintline sixfold tidebars quilt pixels tear patch behind whitewall route count comb desk note film stamp core glow sign orbit queue fan trail skybars sky rtiles stutter scatter red dye'
const words='quiettitle lettergate keytitle thinletter station cityname citylist reality coordinates latitude titletake bodylines coasttitle crosssign stationcall stationcrowd redrule redout citycount slowphrase type piano title behind count note film stamp double sign red'
const colored='facejoin sunrobe turning signal flash slash ghost glow core dye sky skybars night'
const sized='quiettitle precut portal lastcircle airring summit canopy parade lettergate ember keytitle thinletter thinbar glide station cityname citylist reality coordinates latitude flipout titletake bodylines rimlight marquee coasttitle crosssign slitintro slitview slitdusk stacktrail waterman stationcall stationcrowd redrule redgrid redframe redout negwindow memories midnight walkmark ringmatch citycount farfigure slowphrase inset iris strip screen bubbles arch mirror ribbon film rtiles core signal orbit queue fan trail offset spin stutter type piano title behind count note stamp sign red double'
const placed='quiettitle summit keytitle thinletter station rimlight walkmark inset iris screen mirror core signal type title behind count note stamp sign red double'
const counts='palmgate nightshutters stairs piano blinds comb pixels whitewall scatter skybars quilt'
const defaultInk=(a:A)=>is(a,'red signal')?'#ee3829':is(a,'sky skybars night')?'#4963c2':a==='dye'?'#21f7c0':is(a,'core glow behind')?'#ffd671':'#fff5df'
const radius=(a:A)=>is(a,'screen mirror arch')?.47:is(a,'bubbles orbit queue fan trail offset')?.19:is(a,'ribbon film rtiles')?.36:is(a,'core signal')?.12:a==='type'?.35:is(a,words)?.20:.29
const cells=(a:A)=>a==='skybars'?11:a==='stairs'?7:a==='blinds'?18:a==='quilt'?3:a==='piano'?6:a==='whitewall'?4:a==='scatter'?7:9
const center=(a:A)=>a==='behind'?.31:a==='sign'?.28:a==='stamp'?.62:.5
const printFont=(a:A)=>is(a,'quiettitle slowphrase')?'book':is(a,'coordinates latitude')?'regular':'heavy'
const scoreFonts=():Array<[string,string]>=>[['regular','常规无衬线'],['book','常规衬线'],...effectFontOptions()]
const scoreFont=(key:string,px:number)=>key==='book'?`400 ${px}px "Times New Roman","SimSun",serif`:
  key==='regular'?`400 ${px}px Arial,"Microsoft YaHei",sans-serif`:effectFont(key,px)
const sample=(a:A)=>a==='count'?'321':a==='double'?'相遇':a==='red'?'到站':'旅途'
export const SCORE_ASSETS:EffectAssetDef[]=ops.map(a=>{
  const {alpha,alt,multiple}=scoreLayers(a)
  const text=is(a,words)
  const when=text?{when:[{key:'text',not:['']}]}:{}
  return {
    id:'fx-e11-ref-'+a,name:'精剪 · '+E11_ACTION[a],category:'editor11',durationFrames:45,
    params:[
      ...(alt?[P.image('img',a==='dye'?'运动纹理':'第二机位')]:[]),
      ...(multiple?[P.image('img2','第三机位'),...(is(a,'daypanels dayreprise')?[]:[P.image('img3','第四机位')])]:[]),
      ...(isTravel(a)?travelParams(a):[]),
      ...(alpha?[P.image('matte','同步透明前景')]:[]),
      ...(text?[P.text('text','画面短题',sample(a)),{...P.pick('font','标题字体',printFont(a),is(a,'coordinates latitude quiettitle slowphrase')?scoreFonts():effectFontOptions()),...when}]:[]),
      ...(is(a,colored)||text&&!is(a,'type lettergate cityname reality coasttitle citycount')?[{...P.color('ink',text?'字色':'强调色',defaultInk(a)),...when}]:[]),
      ...(is(a,sized)?[{...P.num('size',text?'标题高度／画高':a==='spin'?'旋转幅度':a==='stutter'?'短推幅度':'遮罩尺度',radius(a),.04,.86,.005),...when}]:[]),
      ...(is(a,placed)?[{...P.num('x','中心横坐标',.5,.08,.92,.005),...when},{...P.num('y','中心纵坐标',center(a),.08,.92,.005),...when}]:[]),
      ...(a==='bandfigure'?[P.num('open','起始可见高度',.35,.1,1,.001),P.num('close','终点可见高度',.78,.1,1,.001)]:[]),
      ...(a==='cityname'?[{...P.num('width','入场字宽／画宽',.4,.08,.97,.002),...when},{...P.num('growth','全程增加的宽度',.24,0,.88,.002),...when}]:[]),
      ...(is(a,counts)?[P.num('count','分区数量',cells(a),2,24,1)]:[]),
      ...(a==='quilt'?[P.flag('turn','翻转交替格',false)]:[]),
      ...(is(a,keyOps)?[P.text('timing','动作位置（千分比，逗号分隔）','100,250,400,550,700,850')]:[]),
      P.num('mix','效果混合',1,.05,1,.01)
    ]
  }
})
let scratch:HTMLCanvasElement|undefined
function paint(c:Ctx,w:number,h:number,hero:Pict,images:(Pict|null)[],a:A,v:MotionValues,t:number){
 if(isTravel(a))return drawTravel(c,w,h,hero,images,a,v,t)
 const n=(k:string,d:number)=>numParam(v,k,d),str=(k:string,d:string)=>strParam(v,k,d)
 const ink=str('ink',defaultInk(a)),text=Array.from(str('text',sample(a))).slice(0,is(a,'slowphrase quiettitle')?48:is(a,'coordinates latitude')?24:10).join('')
 const size=n('size',radius(a)),x=w*n('x',.5),y=h*n('y',center(a)),count=Math.round(n('count',cells(a)))
 const u=E.io2(t),tau=Math.PI*2
 const timing=str('timing','100,250,400,550,700,850').split(/[,， ]+/).filter(Boolean).map(Number).filter(z=>Number.isFinite(z)&&z>=0&&z<1000).map(z=>z/1000).sort((i,j)=>i-j)
 const k=timing.filter(z=>z<=t+.0005).length,m=Math.max(1,timing.length),q=k/m
 const age=t-(timing[k-1]??0),hit=k>0&&age<.065?1-E.io2(clamp(age/.065)):0
 const A=images[0]??hero,B=images[1]??hero,D=images[2]??A,fg=images[3],reels=[hero,A,B,D]
 const pic=(p:Pict=hero,X=0,Y=0,W=w,H=h,g=c)=>coverAt(g,p.img,p.iw,p.ih,X,Y,W,H,.5,.5)
 const wrap=(fn:()=>void)=>{c.save();fn();c.restore()}
 const fill=(color:string,opacity=1)=>wrap(()=>{c.fillStyle=color;c.globalAlpha*=clamp(opacity);c.fillRect(0,0,w,h)})
 const mask=(path:()=>void,fn:()=>void)=>wrap(()=>{c.beginPath();path();c.clip();fn()})
 const cell=(p:Pict,X:number,Y:number,W:number,H:number)=>mask(()=>c.rect(X,Y,W,H),()=>pic(p,X,Y,W,H))
 const label=(s=text,X=x,Y=y,S=size*h,max=.87*w,color=ink)=>{
  if(!s)return
  wrap(()=>{c.font=scoreFont(str('font',printFont(a)),Math.min(S,h*.65));c.textBaseline='middle';c.textAlign='center'
   c.shadowColor='#000a';c.shadowBlur=h*.014;c.shadowOffsetY=h*.004;c.fillStyle=color
   const line=Math.max(.04*w,Math.min(max,c.measureText(s).width))
   c.fillText(s,Math.min(w-line/2-.02*w,Math.max(X,line/2+.02*w)),Math.min(h-S*.52,Math.max(S*.52,Y)),max)})
 }
 const print=(g:CanvasRenderingContext2D)=>{
   scratch??=document.createElement('canvas')
   const buf=scratch
   if(buf.width!==w||buf.height!==h){buf.width=w;buf.height=h}
   const layer=buf.getContext('2d')!
   layer.clearRect(0,0,w,h);layer.save();return {layer,finish:()=>{layer.restore();g.drawImage(buf,0,0)}}
 }
 const subject=(color?:string,p?:Pict,opacity=1)=>{
   if(!fg)return
   const {layer:g,finish}=print(c)
   if(p)pic(p,0,0,w,h,g)
   if(color){g.globalAlpha=p?.64:1;g.fillStyle=color;g.fillRect(0,0,w,h);g.globalAlpha=1}
   g.globalCompositeOperation='destination-in';pic(fg,0,0,w,h,g)
   wrap(()=>{c.globalAlpha*=opacity;finish()})
 }
 const edge=()=>{c.shadowBlur=h*.019;c.shadowColor='#01061490';c.shadowOffsetY=h*.009}
 const rect=(p:Pict,X:number,Y:number,W:number,H:number,r=0)=>wrap(()=>{
  edge();c.fillStyle='#eee7d8';c.fillRect(X-.004*h,Y-.004*h,W+.008*h,H+.008*h)
  c.shadowBlur=0;c.shadowColor='transparent'
  mask(()=>c.roundRect(X,Y,W,H,r),()=>pic(p,X,Y,W,H))
 })
 // 坐标按画幅归一化。底片与新景共用完整取景时用 reveal，独立小窗用 panel。
 const panel=(p:Pict,l:number,b:number,W:number,H:number)=>cell(p,w*l,h*b,w*W,h*H)
 const reveal=(p:Pict,l:number,b:number,W:number,H:number)=>mask(()=>c.rect(l*w,b*h,W*w,H*h),()=>pic(p))
 const boxFill=(l:number,b:number,W:number,H:number,color='#fff')=>wrap(()=>{c.fillStyle=color;c.fillRect(l*w,b*h,W*w,H*h)})
 const zoom=(p:Pict,d:number,X=.5,Y=.5)=>pic(p,(1-d)*w*X,(1-d)*h*Y,w*d,h*d)
 const whipIn=(p:Pict,amount:number)=>wrap(()=>{
   if(amount<=0){pic(p);return}
   c.translate(.5*w,.5*h);c.rotate(-amount*.30);c.translate(-.5*w,-.5*h)
   for(let j=0;j<10;j++){
     c.globalAlpha=1/(j+1)
     const z=1.02+amount*(.41+.033*j)
     pic(p,(1-z)*w/2+amount*w*(j-5)*.028,(1-z)*h/2,w*z,h*z)
   }
 })
 const stripe=(p:Pict,l:number,r:number,slope:number,white=false)=>mask(()=>{
    c.moveTo(w*l,0);c.lineTo(w*r,0);c.lineTo(w*(r+slope),h);c.lineTo(w*(l+slope),h);c.closePath()
 },()=>white?fill('#fff'):pic(p))
 const oval=(p:Pict,X:number,Y:number,R:number,window=false)=>mask(()=>c.arc(X*w,Y*h,h*R,0,tau),()=>{
   if(window)pic(p,X*w-h*R,Y*h-h*R,2*h*R,2*h*R)
   else pic(p)
 })
 const titleMask=(word:string,source:Pict,align:'center'|'left',W:number,Y:number,S:number,spacing=.02)=>{
   const {layer:g,finish}=print(c)
   const letters=Array.from(word)
   g.font=effectFont(str('font','heavy'),S*h);g.textBaseline='middle';g.textAlign='left'
   const widths=letters.map(ch=>g.measureText(ch).width),gap=spacing*w
   const used=widths.reduce((a,b)=>a+b,0)+Math.max(0,letters.length-1)*gap
   const scale=Math.min(W*w/Math.max(used,1),1.65)
   g.translate(align==='center'?x-used*scale/2:(w-W*w)/2,Y);g.scale(scale,1)
   let X=0
   for(const ch of letters){g.fillText(ch,X,0);X+=g.measureText(ch).width+gap}
   g.globalCompositeOperation='source-in';g.setTransform(1,0,0,1,0,0);pic(source,0,0,w,h,g);finish()
 }
 const multiply=(p:Pict,X:number,Y:number,S:number,angle=0)=>wrap(()=>{
   c.translate(w*X,h*Y);c.rotate(angle);pic(p,-w*S*.5,-h*S*.5,w*S,h*S)
 })
 const shade=(color:string,opacity:number)=>wrap(()=>{c.globalCompositeOperation='multiply';fill(color,opacity)})
 const palette=(color:string,opacity:number)=>wrap(()=>{c.globalCompositeOperation='color';fill(color,opacity)})
 const diff=(z:number)=>Math.round(q*z)

 // 透明伞素材按伞冠中心定位，伞翼转动时吊带与乘员一起跟随。
 const wing=(X:number,Y:number,W:number,angle:number,filter='none',squash=1)=>wrap(()=>{
   if(!fg)return
   const scale=W/.175
   c.translate(w*X,h*Y);c.rotate(angle);c.scale(scale*squash,scale)
   if(filter!=='none')c.filter=filter
   pic(fg,-w*.515,-h*.463,w,h)
 })
 const destinationTitle=(progress:number,typeSize:number)=>{
   if(!text.trim())return
   const parts=text.split('/'),left=parts[0],right=parts.slice(1).join(' ')||''
   const decodeTitle=(word:string,offset:number)=>Array.from(word).map((ch,j)=>ch===' '||j<Math.floor(word.length*progress)?ch:
     String.fromCharCode(65+((offset+j*11+Math.floor(t*69))%26))).join('')
   const S=typeSize*h*.485,top=.469*h,low=.541*h
   const line=(word:string,align:CanvasTextAlign,X:number,Y:number,H:number,W:number)=>wrap(()=>{
     c.font=scoreFont(str('font',printFont(a)),H)
     c.fillStyle=ink;c.textAlign=align;c.textBaseline='middle'
     c.shadowBlur=h*.009;c.shadowColor='#0006'
     c.translate(w*X,Y);c.scale(1.15,1);c.fillText(word,0,0,W*w/1.15)
   })
   line('A','left',.076,top,S*.46,.14)
   line('Weekend','center',.5,top,S*.46,.30)
   line('In','right',.929,top,S*.46,.14)
   line(decodeTitle(left,2),'left',.07,low,S,.39)
   line(decodeTitle(right,17),'right',.93,low,S,.407)
 }
 c.save()
 switch(a){
 case 'facejoin':{
   const step=diff(4)
   zoom(hero,1.17+u*.035,.49,.37)
   mask(()=>c.rect(0,0,w*.5,h),()=>{shade('#3ac9e6',.66);fill('#022d3f',.15)})
   mask(()=>c.rect(w*.5,0,w*.5,h),()=>{shade(ink,.58);fill('#7e2511',.14)})
   if(step)reveal(A,0,.64,1,.36)
   if(step>=2)reveal(A,.75,.32,.25,.33)
   if(step>=3)reveal(A,.25,.32,.25,.33)
   if(step>=4)pic(A)
   break}
 case 'whiplash':{
   whipIn(hero,k===0?1:k===1?.61:k===2?.18:0)
   break}
 case 'collage':{
   const s=diff(5)
   if(s)panel(A,s===1?.45:0,.44,.48,.42)
   if(s>=3)panel(B,.42,0,.58,1)
   if(s>=4)panel(D,.83,.05,.17,.24)
   if(s>=5)panel(hero,0,.05,.23,.28)
   break}
 case 'precut':{
   if(k)panel(A,.5-size*1.28,.5-size*1.11,size*2.56,size*2.22)
   break}
 case 'pairedprints':{
   const s=diff(5)
   if(s>=1)panel(A,.06,.32,.31,.39)
   if(s>=2)panel(B,s===2?.38:.5,.20,.49,.63)
   if(s>=3)panel(A,.5,0,.5,1)
   if(s>=4)panel(D,0,0,.5,.98)
   if(s===5)subject('#fff')
   break}
 case 'whiteprints':{
   const s=diff(10)
   // 分别量取五块白闪的边界，下一帧原位换成活动画面。
   const xy=[[156,41,100,71],[22,0,104,75],[110,0,97,65],[104,76,100,68],[6,68,100,70]]
   for(let i=0;i<5;i++){
     if(s<1+2*i)break
     const [X,Y,W,H]=xy[i]
     if(s===1+2*i)boxFill(X/256,Y/144,W/256,H/144)
     else panel([A,B,D,A,B][i],X/256,Y/144,W/256,H/144)
   }
   break}
 case 'rowwipe':{
   const j=diff(6)
   for(let i=0;i<3;i++){
     if(j>i*2+1)reveal(A,0,i/3,1,.335)
     else if(j===i*2+1)boxFill(0,i/3,1,.335)
   }
   break}
 case 'diagwipe':{
   const j=diff(6)
   for(let i=0;i<3;i++)if(j>i*2)stripe(A,-.42+i*.42,i*.42,.56,j===1+i*2)
   break}
 case 'sliver':{
   if(k)stripe(A,-.17,.16,.94,k===1)
   break}
 case 'burstface':{
   if(k)subject(k===1?'#fff':undefined)
   break}
 case 'overlayface':{
   const s=diff(8)
   if(s)subject(s===1?'#fff':undefined)
   if(s>=3){if(s===3)boxFill(.01,.01,.34,.37);else panel(A,.01,.01,.34,.37)}
   if(s>=5){if(s===5)boxFill(.01,.39,.36,.39);else panel(B,.01,.39,.36,.39)}
   if(s>=7)panel(D,.65,0,.35,1)
   if(s===8)panel(hero,.05,.72,.28,.28)
   break}
 case 'shrinkstack':{
   const s=diff(7)
   if(s===1)boxFill(.65,.52,.34,.42)
   if(s>=2)panel(A,.65,.52,.34,.42)
   if(s===3)boxFill(.65,.06,.34,.42)
   if(s>=4)panel(B,.65,.06,.34,.42)
   if(s>=5)wrap(()=>{c.translate(-w*.29,0);subject(s===5?'#fff':undefined)})
   if(s>=6)panel(D,.32,.18,.33,.41)
   if(s===7)boxFill(0,.03,1,.15)
   break}
 case 'postcardflip':{
   const s=diff(9)
   const xy=[[.01,0],[.52,.58],[0,.58],[.56,0]]
   for(const [i,[X,Y]] of xy.entries()){
     if(s===2*i+1)boxFill(X,Y,.45,.42)
     if(s>2*i+1)panel([A,B,D,B][i],X,Y,.45,.42)
   }
   if(s>=8)subject(s===8?'#fff':undefined)
   break}
 case 'portal':{
   if(k){
     const extent=Math.min(1,size*1.28+diff(6)*.105)
     panel(A,(1-extent)/2,(1-extent)/2,extent,extent)
   }
   break}
 case 'lastcircle':{
   if(k)oval(A,.5,.48,size*(1.24+diff(4)*.62))
   break}
 case 'airring':{
   if(!fg)break
   const radius=(.343+.11*t)*size/.29
   for(let i=0;i<=diff(7);i++){
     const angle=-i*tau/8-.16*t
     for(const inner of [false,true]){
       const a0=angle+(inner?.26:0),r=radius*(inner?.64:1)
       wing(.67+Math.sin(a0)*r*h/w,.465-Math.cos(a0)*r,inner?.123:.17,a0+.74,
         inner?'hue-rotate(46deg) brightness(1.55)':'hue-rotate(186deg) brightness(1.25)')
     }
   }
   break}
 case 'summit':{
   if(!fg)break
   // 以脚底为锚点，沿山脊从中心向两侧排，调整人物尺寸时脚底不离开支撑线。
   const ridge=[.871,.818,.845,.857,.831,.814,.791,.775,.766,.768]
   for(const i of [0,-1,1,-2,2,-3,3,-4,4,-5].slice(0,1+diff(9))){
     const ground=y/h-.5+ridge[i+5]
     multiply(fg,x/w-.01+i*.087,ground-.267*size,size*.93)
   }
   break}
 case 'canopy':{
   if(!fg)break
   const depth=[1,3,5,3,1][diff(4)],dist=size/.29
   for(let row=0;row<depth;row++)for(let j=0;j<depth-row;j++){
     const col=j-(depth-row-1)/2
     wing(.49-.028*t+col*.104*dist,.178+.06*t+row*.072*dist,(.271-.028*t)*dist,.64)
   }
   break}
 case 'parade':{
   if(!fg)break
   const amount=[1,6,5,4,3,2,1][diff(6)],dist=size/.29
   // 侧转时左边缘保持在画面四分之一处，每次从右侧收一顶。
   const narrow=1-.72*u
   for(let i=amount-1;i>=0;i--)wing(.267+.319*narrow+i*.104*dist,.345+.105*t,.61*dist,.51-.31*t,'hue-rotate(16deg) brightness(1.36)',narrow)
   break}
 case 'sunrobe':{
   if(!fg)break
   const i=k%14
   if(i===0)break
   const colors=[ink,'#e55d2c','#377e4d','#ffb20c','#00ddbb','#ffcd63','#cf185a','#aaa68c','#262228','#7dbfd6','#201519','#f84514','#ebbb3f','#a9170a']
   const {layer:g,finish}=print(c)
   pic(A,-w*(i%4)*.2,-h*(i%3)*.28,1.8*w,1.85*h,g)
   g.globalCompositeOperation='multiply';g.fillStyle=colors[i];g.fillRect(0,0,w,h)
   g.globalCompositeOperation='source-over';g.globalAlpha=.35;g.fillRect(0,0,w,h)
   g.globalCompositeOperation='screen';g.globalAlpha=.2;pic(hero,0,0,w,h,g)
   g.globalCompositeOperation='source-atop';g.fillStyle=ink;g.globalAlpha=.1;g.fillRect(0,0,w,h)
   g.globalCompositeOperation='destination-in';g.globalAlpha=1;pic(fg,0,0,w,h,g)
   finish()
   break}
 case 'lettergate':{
   fill('#060606')
   if(!text)break
   const letters=Array.from(text),active=letters.slice(0,1+Math.floor(q*(letters.length-1)))
   c.font=effectFont(str('font','heavy'),size*h*2)
   const widths=letters.map(l=>c.measureText(l).width)
   const width=widths.reduce((a,b)=>a+b,0)||1
   const {layer:g,finish}=print(c)
   g.font=c.font;g.textBaseline='middle';g.translate(w*.012,h*.53);g.scale(w*.976/width,1)
   let X=0
   for(const [i,ch] of active.entries()){g.fillText(ch,X,0);X+=widths[i]}
   g.globalCompositeOperation='source-in';g.setTransform(1,0,0,1,0,0);pic(hero,-w*.17*t,-h*.085*t,w*(1+.28*t),h*(1+.28*t),g);finish()
   break}
 case 'stepsign':{
   if(!k)break
   const N=diff(11)
   for(let j=0;j<Math.min(4,N);j++){
     const W=[.35,.21,.43,.56][j]+(N>=5?.41:0)
     reveal(A,.5-W*.5,[.43,.28,.58,.12][j],W,.148)
     if(N>=3){shade('#ffd7bc',.13);mask(()=>c.rect((.5-W*.5)*w,[.43,.28,.58,.12][j]*h,W*w,.148*h),()=>palette('#d4381f',.92))}
   }
   if(N>=6){for(let j=0;j<4;j++)if(j<N-5)reveal(hero,0,.12+j*.155,1,.149)}
   if(N>=10)fill('#120400',.44)
   break}
 case 'ember':{
   const R=(.22+size*.067)*(1+clamp((t-.34)*5)*3)
   if(k>=2)fill('#050507')
   oval(A,.5,.52,k>=2?.143*(1-.58*clamp((t-.5)*2)):R)
   mask(()=>c.arc(.5*w,.52*h,h*(k>=2?.143*(1-.58*clamp((t-.5)*2)):R),0,tau),()=>{shade('#ff5634',.9);palette('#df331c',.7)})
   break}
 case 'sideslide':{
   const W=[.21,.39,.58,1][diff(3)]
   reveal(A,0,0,W,1);reveal(A,1-W,0,W,1)
   break}
 case 'keytitle':{
   fill('#070812',.49)
   const j=diff(14)
   for(let i=0;i<Math.min(5,j);i++){
     const W=.05*w,H=.88*h
     mask(()=>c.roundRect(w*(.15+i*.17),.055*h,W,H,W*.5),()=>{
       if(j===6||j===8||j===10)fill('#fff')
       else pic(A)
     })
   }
   if(j<12)label(text,x,y,size*h,.79*w,ink)
   else if(j===12)panel(hero,0,.33,1,.34)
   else if(j===13)panel(hero,0,.33,1,.34)
   else {
     panel(hero,0,.33,1,.34)
     reveal(A,0,0,1,.33)
     reveal(A,0,.67,1,.33)
   }
   break}
 case 'bandfold':{
   const d0=diff(4)
   if(d0<=2){reveal(A,0,0,1,.33);reveal(A,0,.67,1,.33)}
   if(d0>2)reveal(A,0,.50,1,.50)
   if(d0===4)pic(A)
   break}
 case 'rays':{
   const s=diff(18)
   if(s===0)boxFill(0,.33,1,.34)
   else {
    panel(A,0,.33,1,.34)
    if(s>=2)stripe(B,-.36,-.02,1,s===2)
    if(s>=4)stripe(D,.96,1.32,-1,s===4)
    if(s>=6){if(s===6)boxFill(.39,0,.2,1);else reveal(A,.39,0,.2,1)}
    if(s>=8){
      panel(A,.22,.19,.56,.62)
      if(s===8||s===10)boxFill(.22,.19,.56,s===8?.31:.62)
      for(let j=0;j<8;j++)if(s===11+j)stripe(hero,-.4+j*.21,-.15+j*.21,j%2?-.84:.84,true)
    }
   }
   break}
 case 'palmgate':{
   fill('#080b12',.43)
   for(let j=0;j<2*count;j++)boxFill(j/(count*2),0,.27/count,1,'#030506')
   if(k)fill('#fff2c8',.24)
   break}
 case 'thinletter':{
   c.globalAlpha=.8
   label(text,x,y,size*h*.22,.45*w,ink)
   break}
 case 'thinbar':{
   fill('#050505');panel(hero,0,.5-size*.76,1,size*1.52)
   break}
 case 'lightwalk':{
   const step=diff(5)
   if(step===1||step===2||step===3)mask(()=>c.rect((step-1)*.34*w,.02*h,w*.33,h*.96),()=>fill('#fff5da',.52))
   if(step>=4)shade('#7e5a36',.28)
   break}
 case 'sparktiles':{
   const groups=[[4,10,13,16,23,26,29,35],[0,2,7,20,33,38,39],[6,9,11,14,18,24,28,31,36],[3,8,21,25,27,30,32,37],[1,5,12,15,17,19,22,34]]
   const step=diff(9)
   fill('#050505');if(!step)wrap(()=>{c.globalAlpha=.055+.07*t;pic()})
   if(step>=6&&step<8)pic(hero)
   if(step===7)pic(A)
   for(const [i,list] of groups.entries())for(const j of list){
     const extent=step===0?(i===0?.12*t:0):step===8?+(i===0):step===9?1:step>i?1:0
     if(!extent)continue
     const X=(j%8+.5-extent/2)/8,Y=(Math.floor(j/8)+.5-extent/2)/5
     if(step===6||step===7)boxFill(X,Y,.123,.198,'#151719')
     reveal(step>=7?A:hero,X,Y,.125*extent-(step>=6&&step<8?.009:0),.2*extent-(step>=6&&step<8?.016:0))
   }
   break}
 case 'papercut':{
   const j=diff(7)
   if(j===4)fill('#fff6d8',.66)
   for(let i=0;i<3;i++){
     if(j<5&&i!==j%3)continue
     const X=[.73,.25,.4][i]*w,Y=[.5,.79,.25][i]*h
     mask(()=>{for(let r=0;r<38;r++){const a=tau*r/38,rad=1+.06*Math.sin(r*4+i)+.05*Math.sin(r*7)
       c.lineTo(X+Math.cos(a)*w*(.145+.18*+(j>=5))*rad,Y+Math.sin(a)*h*(.16+.3*+(j>=5))*rad)}
       c.closePath()},()=>{if(j===0||j===3||j===5)fill('#fff');else pic(A)})
   }
   break}
 case 'skycut':{
   const z=diff(4)
   mask(()=>{c.moveTo(0,0);for(let i=0;i<=28;i++)c.lineTo(w*i/28,h*(.43+.047*Math.cos(i*.35)+.012*Math.sin(i*2)))
     c.lineTo(w,0);c.closePath()},()=>{if(z===0||z===2)fill('#fffdf3');else pic(A)})
   if(z===3)fill('#fff',.36)
   if(z===4)pic(A)
   break}
 case 'glide':{
   if(fg){
     wing(.46,.225,.248*size/.29,.63)
     wing(.604-.022*t,.36,.605*size/.29,.54,'hue-rotate(16deg) brightness(1.36)')
   }
   break}
 case 'buildings':{
   const s=diff(4)
   if(s){
     const H=[0,.04,.39,.56,.85][s]
     panel(A,0,1-H,1,H)
   }
   break}
 case 'market':{
   const s=diff(4)
   if(s)panel(A,.12,.26,.35,.51)
   if(s>1)panel(B,.53,.3,.33,.48)
   if(s>2)panel(D,.32,.59,.36,.39)
   if(s===4)pic(D)
   break}
 case 'halfin':{
   const extent=[.45,.56,.73,.89,1][diff(4)];reveal(A,0,0,extent,1)
   break}
 case 'turning':{
   const s=diff(4)
   if(s)for(const [l,b,r] of [[.5,.57,.12],[.79,.33,.07],[.42,.75,.08]]){
     c.translate(w*l,h*b);c.rotate(t*.64)
     c.fillStyle=s<3?'#fff':ink;c.shadowColor=ink;c.shadowBlur=h*.024;c.beginPath()
     for(let i=0;i<16;i++){const d=h*r*(i%2?.19:1)*(s===4?.54:1);c.lineTo(d*Math.cos(i*tau/16),d*Math.sin(i*tau/16))}
     c.closePath();c.fill();c.setTransform(1,0,0,1,0,0)
   }
   break}
 case 'station':{
   const j=diff(9)
   if(j>=1){
     wrap(()=>{c.font=effectFont(str('font','heavy'),size*h*1.24)
       c.fillStyle=ink;c.textAlign='center';c.textBaseline='middle'
       c.shadowColor='#301a04';c.shadowBlur=h*.018;c.fillText(text,x,y,Math.min(.79*w,w*(.59+u*.22)))})
   }
   if(fg)wrap(()=>{
     const span=subjectRange(fg,y/h-.052,size)
     if(!span||span[1]-span[0]>.62)c.globalAlpha=.68
     pic(fg,0,h*.052,w,h)
   })
   if(j>=2)reveal(A,1-(j-1)/8,0,(j-1)/8,1)
   break}
 case 'tilesnine':{
   fill('#fffafa',.986)
   const stop=diff(12)
   for(let j=0;j<Math.min(9,stop);j++)panel([A,B,D,B,D,A,D,A,hero][j],j%3/3,Math.floor(j/3)/3,1/3,1/3)
   if(stop>9){const edge=1/3+(stop-9)*2/9;panel(hero,1-edge,1-edge,edge,edge)}
   break}
 case 'echoquad':{
   const s=diff(5)
   pic(A)
   if(s<4){c.globalAlpha=.65;const i=s%2
     reveal(hero,i*.5,0,.5,1)
     panel(hero,.25,.25,.5,.5)}
   else {fill('#070708');panel(hero,.25,.25,.5,.5)}
   break}
 case 'roadfilm':{
   fill('#050506')
   const s=diff(12)
   const boxes=[[.38,.19],[.5,.34],[.62,.46],[.75,.56],[.24,.28],[.1,.17],[.73,.11],[.61,.21],[.49,.32],[.35,.44],[.22,.55],[.09,.67]]
   for(const [i,[X,Y]] of boxes.slice(0,s).entries())panel(reels[i%4],X,Y,.235,.27)
   break}
 case 'holecity':{
   const s=diff(5)
   const target=[A,B,D,A,B,D][s]
   mask(()=>c.ellipse(w*.5,h*.89,h*(.32+.112*s),h*(.54+.11*s),0,0,tau),()=>pic(target))
   if(s===5)pic(D)
   break}
 case 'cityname':{
   fill('#080809')
   if(!text)break
   const start=n('width',.4),target=Math.min(.97,start+n('growth',.24)*t)
   const {layer:g,finish}=print(c)
   // 按实际墨迹边界缩放。地名中是否有下伸笔画都会影响视觉高度。
   g.font=effectFont(str('font','heavy'),h*.4);g.textAlign='left';g.textBaseline='alphabetic'
   const inkBox=g.measureText(text),left=inkBox.actualBoundingBoxLeft,top=inkBox.actualBoundingBoxAscent
   g.translate(w*.5,h*.5)
   g.scale(target*w/Math.max(1,left+inkBox.actualBoundingBoxRight),
     Math.min(.92,size*target/start)*h/Math.max(1,top+inkBox.actualBoundingBoxDescent))
   g.fillText(text,(left-inkBox.actualBoundingBoxRight)/2,(top-inkBox.actualBoundingBoxDescent)/2)
   g.setTransform(1,0,0,1,0,0);g.globalCompositeOperation='source-in';pic(hero,0,0,w,h,g);finish()
   break}
 case 'citylist':{
   fill('#040406')
   const words=text.split('/')
   c.globalAlpha=.82+.09*diff(2)+.08*Math.cos(32*t)
   for(const [i,line] of words.entries())label(line,x,h*(.5+(i-1)*(.06+.07*u)),size*h*(.276+u*.33+.04*diff(2)),w*(.24+.28*u),ink)
   break}
 case 'gateposts':{
   const s=diff(9)
   if(s>=1)for(let i=0;i<Math.min(s,3);i++)reveal(A,.065+i*.29,.09,.251,.82)
   if(s>=4)panel(A,.035,.16,.93,.71)
   if(s>=5){pic(A);if(s===5)fill('#fff',.45)}
   if(fg)pic(fg,0,h*.38,w,h)
   break}
 case 'gridexit':{
   const j=diff(6)
   pic(A)
   const pos=[[1,0],[0,0],[2,1],[1,1],[2,0],[0,1]]
   for(const [i,[xx,yy]] of pos.entries())if(i>=j)reveal(hero,xx/3,yy/2,.32,.47)
   break}
 case 'windowrow':{
   const s=diff(6)
   if(s>=1)panel(A,0,0,.33,1)
   if(s>=2)panel(B,.67,0,.33,1)
   if(s>=3)panel(D,.34,0,.33,1)
   if(s>=4)panel(hero,.12,.22,.76,.56)
   if(s>=5)panel(A,.57,.15,.43,.71)
   if(s>=6)pic(D)
   break}
 case 'mirrorcut':{
   const s=diff(4),W=w*.51,H=h*.66
   c.translate(w*.49,h*.52);c.rotate(-.055)
   c.fillStyle='#12171c';c.beginPath();c.roundRect(-W*.54,-H*.56,W*1.08,H*1.13,[W*.15,W*.18,W*.18,W*.12]);c.fill()
   mask(()=>c.roundRect(-W*.5,-H*.5,W,H,[W*.15,W*.18,W*.18,W*.12]),()=>pic([A,B,D,B,A][s],-W*.5,-H*.5,W,H))
   break}
 case 'nightshutters':{
   const s=diff(7)
   for(let j=0;j<count;j++){
     const W=w*.91/count,X=w*.045+W*j
     if(s<3&&j>=(s+1)*count/3)continue
     mask(()=>c.roundRect(X,h*.033,W*.92,h*.93,W*.46),()=>{
       pic(A)
       if(s<4||s===4&&(j<3||j>=6)||s===5&&j>=3&&j<6)fill('#021038',.78)
       else if(s===6)fill('#88baff',.4)
     })
   }
   break}
 case 'computer':{
   const s=diff(10)
   if(s>=1)boxFill(.25,.43,.50,.42,s===1?'#fff9e8':'#b39771')
   if(s>=2){
     const u0=clamp((t-(timing[6]??.63))/Math.max(.05,1-(timing[6]??.63))),g0=1+1.55*E.io2(u0)
     c.translate(w*.5,h*.46);c.scale(g0,g0);c.translate(-w*.5,-h*.4)
     c.fillStyle='#222126';c.beginPath();c.roundRect(w*.252,h*.089,w*.496,h*.52,h*.021);c.fill()
     boxFill(.265,.61,.47,.155,'#454449')
     for(let j=0;j<4;j++)for(let i=0;i<14;i++)boxFill(.28+i*.032,.62+j*.027,.029,.021,'#1b1a20')
     if(s>=3)panel(B,.07,.5,.15,.24)
     if(s>=4)panel(D,.77,.47,.14,.26)
     if(s>=5){c.strokeStyle='#dbd1c3';c.lineWidth=.018*h;c.beginPath();c.arc(.79*w,.3*h,.149*h,Math.PI,2*tau);c.stroke()}
     if(s>=6)panel(A,.27,.118,.46,.455)
   }
   break}
 case 'quadshift':{
   const s=diff(5)
   for(let j=0;j<4;j++){
     const xy=[[0,0],[.5,.5],[0,.5],[.5,0]][j]
     if(s>j)reveal(A,xy[0],xy[1],.5,.5)
     if(s===j+1)boxFill(xy[0],xy[1],.5,.5,'#ffffffa6')
   }
   break}
 case 'reality':{
   fill('#050506',k?.99:.91+.08*clamp(t*8))
   const n0=text.split(' '),s=diff(2)
   if(s)titleMask(n0.slice(0,s).join(' '),hero,'center',.49,h*.53,h*size*.99)
   break}
 case 'photostart':{
   const s=diff(11)
   const H=h*(s<=6?1:Math.max(.025,1-(s-6)*.19))
   fill('#030304')
   mask(()=>c.rect(0,(h-H)/2,w,H),()=>{
     panel(hero,.25,0,.5,1)
     if(s>=1)panel(A,.04,0,.19,1)
     if(s>=2)panel(B,.79,0,.17,1)
     if(s>=3)panel(D,.52,0,.17,1)
     if(s>=4)panel(A,.22,0,.17,1)
     if(s>=5)panel(B,.0,.48,.18,.52)
     if(s===6)subject('#fff')
     else if(s<6&&fg)pic(fg)
     if(s>=7)panel(D,.34,0,.18,1)
   })
   break}
 case 'coordinates':{
   fill('#000')
   const stage=diff(5)
   const progress=stage===5?1:stage*.16
   destinationTitle(progress,size)
   break}
 case 'latitude':{
   const band=clamp(size*1.8)
   fill('#000')
   mask(()=>c.rect(0,h*(1-band)/2,w,h*band),()=>pic(reels[k%4]))
   destinationTitle(1,.20)
   break}
 case 'cardfan':{
   for(let j=0;j<=Math.min(2,diff(2));j++)reveal(A,.23+j*.202,0,.19,1)
   break}
 case 'flipout':{
   if(!k)break
   const prog=clamp((t-(timing[1]??.6))/Math.max(.05,1-(timing[1]??.6)))
   const W=size+(1-size)*E.io2(prog),H=W*.81
   rect(A,w*(.39+.11*prog-W/2),h*(.62-.12*prog-H/2),w*W,h*H,h*.01)
   if(k===1)fill('#fff',.53)
   break}
 case 'titletake':{
   const s=diff(2)
   if(s!==1)label(text.split('/')[s===0?0:1]??text,x,.46*h,size*h*1.9,w*.64,ink)
   break}
 case 'bodylines':{
   wrap(()=>{c.globalAlpha=.55;pic(A)})
   subject(undefined,A,.74)
   const parts=text.split('/')
   const which=Math.floor(q*Math.max(parts.length-1,1))
   if(parts[which])label(parts[which],x,.49*h,h*size*1.7,w*.63,ink)
   break}
 case 'bodywash':{
   c.globalAlpha=.57;pic(A);c.globalAlpha=1;subject(undefined,A,.84)
   break}
 case 'quiettitle':{
   fill('#000');reveal(hero,0,1/9,1,7/9)
   if(!text.trim())break
   const [begin,end,off]=timing.length===1?[0,timing[0],1]:timing.length===2?[0,...timing]:timing
   if(t<begin||t>=off)break
   const lines=text.split('/').slice(0,3),letters=lines.map(line=>Array.from(line))
   const total=letters.reduce((s,l)=>s+l.length,0),lead=lines.length>1?3:1
   let visible=lead+Math.floor((total-lead)*clamp((t-begin)/Math.max(.001,end-begin)))
   wrap(()=>{
     const px=size*h*.248
     c.font=scoreFont(str('font','book'),px);c.fillStyle=ink;c.textAlign='left';c.textBaseline='middle'
     c.shadowBlur=.005*h;c.shadowColor='#0009'
     const width=Math.max(...lines.map(line=>c.measureText(line).width),1)
     const left=Math.max(.04*w,Math.min(w*.96-Math.min(.66*w,width),x))
     c.translate(left,Math.max(px*.6,Math.min(h*.85-(lines.length-1)*px*1.12,y)))
     c.scale(Math.min(1,.66*w/width),1)
     for(const [i,line] of letters.entries()){
       if(visible<=0)break
       c.fillText(line.slice(0,visible).join(''),0,i*px*1.12)
       visible-=line.length
     }
   })
   break}
 case 'bandfigure':{
   const from=n('open',.35),to=n('close',.78),height=Math.min(7/9,from+(to-from)*t)
   fill('#000');reveal(hero,0,(1-height)/2,1,height)
   if(fg)mask(()=>c.rect(0,h/9,w,h*7/9),()=>pic(fg))
   break}
 case 'latebody':{
   if(fg&&k<1)pic(fg)
   if(k)subject(undefined,reels[(k-1)%4],1)
   boxFill(0,0,1,1/9,'#000');boxFill(0,8/9,1,1/9,'#000')
   break}
 case 'rimlight':{
   const b=diff(9),X=x+.077*w,Y=y-.09*h,R=h*size*.37
   shade('#b26a34',.29)
   if(b<=2||b===5||b===7||b===8)wrap(()=>{
     c.translate(X,Y);c.shadowColor='#ffcc52';c.shadowBlur=h*.052
     c.fillStyle=b===5?'#fff':'#fffce0';c.strokeStyle='#fffcca';c.lineWidth=.014*h
     c.beginPath();c.arc(0,0,R*(b===5?1.08:.45),0,tau)
     if(b===2||b===8)c.stroke()
     else c.fill()
     if(b<2||b===7)for(let i=0;i<18;i++){c.rotate(tau/18);c.fillRect(-R*.04,R*.48,.08*R,R*(1.45+.33*Math.sin(i)))}
   })
   if(b===3)wrap(()=>{c.strokeStyle='#fff4d9';c.lineWidth=h*.034;c.shadowColor='#ffcf9c';c.shadowBlur=h*.045
     c.beginPath();c.moveTo(0,.6*h);c.bezierCurveTo(w*.16,.34*h,w*.16,.65*h,w*.37,.73*h);c.stroke()})
   break}
 case 'marquee':{
   const b=diff(6),X=[.38,.46,.54,.58,.63,.67,.64][b]*w,Y=h*(.46+.023*b)
   shade('#030317',.91)
   c.globalCompositeOperation='lighter'
   const radius=h*size*(b===6?.77:.36)
   const grad=c.createRadialGradient(X,Y,0,X,Y,radius)
   grad.addColorStop(0,'#fd3dab');grad.addColorStop(.26,'#e420ae7c');grad.addColorStop(1,'#4438ff00');c.fillStyle=grad
   c.save();c.translate(X,Y);c.scale(b===6?2.5:1,.8);c.fillRect(-radius,-radius,2*radius,2*radius);c.restore()
   mask(()=>c.ellipse(X,Y,radius*(b===6?1.5:.87),radius*.45,.21,0,tau),()=>pic(hero))
   break}
 case 'coasttitle':{
   fill('#fffefa');titleMask(text,hero,'center',.965,.49*h,size*1.54,.006)
   break}
 case 'walkghost':{
   if(diff(3)===1)subject('#ffffff')
   if(diff(3)===2&&fg)pic(fg)
   break}
 case 'crosssign':{
   c.translate(w*.466,h*.26);c.rotate(-.30);c.translate(-w*.5,-h*.5)
   const H=h*size*.59
   c.fillStyle='#146659';c.fillRect(w*.373,h*.5-H/2,w*.254,H)
   c.strokeStyle='#ddd9cd';c.lineWidth=h*.005;c.strokeRect(w*.376,h*.505-H/2,w*.248,H-h*.01)
   const words=text.split('/');label(words[diff(2)%words.length],w*.5,h*.5,H*(.71+.04*diff(2)),w*.22)
   break}
 case 'mistinto':{
   c.globalAlpha=clamp((t-(timing[0]??0))/Math.max(.001,(timing.at(-1)??1)-(timing[0]??0)));pic(A)
   break}
 case 'towerhours':{
   const z=diff(32)
   const paints=['#193454','#379990','#f3b742','#10bed5','#ef9877','#00da91','#aa75bf','#55e853','#358dda','#e69828','#008dcf','#fb6f26','#049a93','#d76062','#385372']
   const tower=(i:number,dark=0)=>{
     pic(hero,-.04*w,-.064*h,w*1.52,h*1.52)
     const col=paints[i]
     const g=c.createLinearGradient(0,0,0,h*.79)
     g.addColorStop(0,col);g.addColorStop(1,i<2?'#ffc581':col)
     wrap(()=>{c.globalCompositeOperation='multiply';c.fillStyle=g;c.fillRect(0,0,w,h)})
     wrap(()=>{c.globalCompositeOperation='overlay';fill(col,.47)})
     shade('#021026',dark)
   }
   if(z<18){
     tower(0,.79)
     const order=[3,7,1,5,8,2,6,0,4,9],colors=[1,6,4,8,1,3,14,2,1,6]
     for(let j=0;j<Math.min(10,z);j++){
       const col=(order[j]+Math.max(0,z-10)*3)%10
       mask(()=>c.rect(.1*w*col,0,.1*w+.5,h),()=>tower(colors[(j+Math.max(0,z-10))%10]))
     }
   }else tower(Math.min(14,z-17),z===32?.2+.7*clamp(age*6.3):0)
   break}
 case 'slitintro':{
   fill('#000')
   for(let i=0;i<4;i++)for(let j=0;j<4;j++)if([0,4,2,6,3,0,5,1,2,6,1,4,0,3,5,2][4*j+i]<=diff(6))
     reveal(hero,.25*i,.5+(j-2)*size*.27,.251,size*.27+.001)
   break}
 case 'slitview':{
   fill('#000');reveal(hero,0,.5-size*.54,1,size*1.08)
   break}
 case 'slitdusk':{
   fill('#000')
   mask(()=>c.rect(0,h*(.5-size*.54),w,h*size*1.08),()=>{
     pic(hero,-.04*w,-.076*h,1.52*w,1.52*h)
     shade(['#14253b','#48372a','#ecaa64','#c88a85'][diff(3)],.91)
   })
   break}
 case 'mouth':{
   const i=diff(4),r=[.26,.42,.44,.78,.68][i]
   panel([A,B,D,B,D][i],.50-r/2,.5-r/2,r,r)
   break}
 case 'stacktrail':{
   const i=diff(5),W=size*1.04
   for(let j=0;j<Math.min(3,i+1);j++)panel([A,B,D][j],.5-W*.5+[0,-.35,.35][j],.014,W,.972)
   if(i>=3)for(let j=0;j<i-2;j++)panel(reels[j],.25+j*.18,.22,.24,.58)
   break}
 case 'burstpost':{
   const i=diff(8)
   for(let j=0;j<Math.min(18,i*3);j++)panel(reels[(j+1)%4],((j*31+3)%83)/100,((j*17+41)%78)/100,.194,.204)
   if(i>6)panel(D,.24,.24,.52,.52)
   break}
 case 'phototurn':{
   const i=diff(8)
   if(i>=7)zoom(A,1.18-.18*t)
   for(let j=0;j<Math.min(7,i);j++){
     if(i>=7&&j<i*4-25)continue
     const X=[.48,.335,.68,.16,.82,.43,.6][j],Y=[.45,.49,.53,.59,.49,.55,.55][j]
     wrap(()=>{c.translate(X*w,Y*h);c.rotate([-.08,-.23,.15,-.34,.3,.07,-.12][j])
       rect(reels[1+j%3],-w*.094,-h*.32,w*.188,h*.64)})
   }
   break}
 case 'waterfold':{
   const b=diff(5)
   if(b<3){pic(A);panel(hero,0,0,1,1-b*.34)}
   else if(b===3)fill('#fff')
   else {pic(A);boxFill(0,.52+(b-4)*.48,1,.48)}
   break}
 case 'twinfall':{
   const r=diff(4),sep=[.35,.26,.21,.1,0][r]
   if(!fg)break
   if(r<4){panel(hero,0,0,.5,1);panel(hero,.5,0,.5,1)}
   for(const j of (r===4?[0]:[-1,1]))multiply(fg,.5+sep*j,.55,.94)
   break}
 case 'waterman':{
   if(fg)multiply(fg,.5+t*.04,.58,size*3.0)
   break}
 case 'stationcall':{
   const stage=diff(4)
   shade('#75411f',.48)
   if(stage)label(text.split('/')[stage-1]||text,x,y,size*h*1.9,.9*w)
   break}
 case 'stationcrowd':{
   const i=diff(8)
   if(i===0)whipIn(hero,1-u)
   palette('#d99248',.24)
   label(text,x,h*.42,size*h*2.0,.76*w)
   if(i===1||i===3)subject('#fff')
   else if(fg)pic(fg)
   if(i>=5){const X=[.72,.23,.54,.34][i-5],Y=[.07,.07,.32,.46][i-5]
     panel(A,X,Y,.276,.39)}
   break}
 case 'wingtile':{
   const z=diff(3)
   if(z===0)boxFill(.225,.35,.67,.32)
   else if(z===1)panel(A,.23,.4,.6,.31)
   else if(z===2){panel(A,.03,.26,.43,.53);panel(A,.54,.26,.43,.53)}
   else pic(A)
   break}
 case 'postflash':{
   if(k===(m===2?1:0)){c.globalCompositeOperation='difference';fill('#fff')}
   break}
 case 'redrule':{
   const phase=diff(2)
   if(phase>0)boxFill(.28,.35,.44,.35,'#fff7df')
   if(phase===2)fill('#fff6dc')
   for(let i=0;i<2;i++)label(text.split('/')[i]||text,w*(.165+i*.67),h*.47,h*size*.30,w*.265)
   break}
 case 'redgrid':{
   const i=diff(4)
   for(let j=0;j<Math.min(3,i);j++)boxFill((j+1)*.25,0,.003,1,'#fff6e4')
   for(let j=0;j<i-1&&j<2;j++)boxFill(0,(j+1)/3,1,.004,'#fff6e4')
   if(i===4)shade('#edb095',size)
   break}
 case 'redframe':{
   const i=diff(2),r=i===1?size*.4:size*.24
   fill('#b80701');panel(hero,r*.56,r,1-1.12*r,1-2*r)
   shade('#ffaf77',.36)
   break}
 case 'redout':{
   const fade=clamp((t-(timing[0]??.56))/(1-(timing[0]??.56)))
   fill('#000',fade*.955)
   label(text,x,h*.42,h*size*(1.27+.04*q),.6*w)
   fill('#000',clamp((t-(timing.at(-1)??.92))*5.7)*.34)
   break}
 case 'negwindow':{
   const stage=diff(5)
   if(stage===0||stage===5)break
   const W=[0,1.7,1.12,.73,.42,0][stage]*size,H=W*.87
   const Y=h*.55
   mask(()=>c.rect((1-W)*.5*w,Y-.5*H*h,W*w,H*h),()=>{
     c.globalCompositeOperation='difference';fill(stage===1?'#eeeeee':'#f6ffff',stage===4?.51:1)
   })
   break}
 case 'memories':{
   const i=diff(6),W=[1,.92,.74,.51,.39,.28,0][i]*size
   if(i===0)palette('#808080',.42)
   if(i<6){
      const H=W*1.06
      panel(A,.5-W*.5,.6-H*.5,W,H)
      mask(()=>c.rect((.5-W*.5)*w,(.6-H*.5)*h,W*w,H*h),()=>{
        if(i===1||i===2){c.globalCompositeOperation='difference';fill('#f7e9ef')}
        if(i===3)fill('#eeeae5',.35)
      })
   }
   break}
 case 'midnight':{
   shade('#194956',.49)
   palette('#b54727',size*.94)
   shade('#3d140f',.44)
   break}
 case 'walkmark':{
   shade('#39343a',.57)
   c.translate(x,y);c.scale(h*size,h*size)
   c.fillStyle='#141517';c.fillRect(-.4,-.44,.8,.88)
   c.strokeStyle='#999089';c.lineWidth=.028;c.strokeRect(-.4,-.44,.8,.88)
   c.strokeStyle='#fffce8';c.fillStyle='#fffce8';c.shadowColor='#ffedba';c.shadowBlur=.015*h
   c.beginPath();c.arc(.044,-.27,.078,0,tau);c.fill()
   c.lineWidth=.078;c.lineJoin='round';c.lineCap='round'
   c.beginPath();c.moveTo(.02,-.15);c.lineTo(-.034,.06);c.lineTo(.13,.124);c.lineTo(.166,.305)
   c.moveTo(-.034,.06);c.lineTo(-.17,.308);c.moveTo(-.188,.014);c.lineTo(-.113,-.103);c.lineTo(.02,-.15);c.lineTo(.17,.015);c.stroke()
   break}
 case 'ringmatch':{
   zoom(hero,1.21)
   shade('#060508',.55)
   oval(hero,.5,.5,size*1.53,true)
   c.strokeStyle='#17171b';c.lineWidth=.028*h;c.beginPath();c.arc(w*.5,h*.5,h*size*1.53,0,tau);c.stroke()
   break}
 case 'lensstop':{
   if(k===1){c.globalCompositeOperation='difference';fill('#fff')}
   if(k>=2)fill('#000')
   break}
 case 'lightleak':{
   const p=diff(3)
   const g=c.createLinearGradient(0,0,w,0)
   g.addColorStop(0,'#0a0408');g.addColorStop(.3,'#fff1d8');g.addColorStop(1,'#fbefe4')
   c.globalAlpha=[1,.89,.57,.3][p];c.fillStyle=g;c.fillRect(0,0,w,h)
   break}
 case 'endghost':{
   if(k===0){fill('#f2e0de',.62);subject('#fff')}
   if(k===1)subject('#fff')
   if(k>=2)shade('#1a1822',.87)
   break}
 case 'citycount':{
   fill('#080809')
   const parts=Array.from(text),j=Math.min(parts.length-1,Math.floor(q*parts.length*.99))
   for(let i=0;i<parts.length;i++){
     const X=.5+(i-(parts.length-1)*.5)*Math.min(.274,.86/parts.length)
     const {layer:g,finish}=print(c)
     g.font=effectFont(str('font','heavy'),size*h*1.14);g.textAlign='center';g.textBaseline='middle'
     g.fillText(parts[i],X*w,h*.51,.19*w);g.globalCompositeOperation='source-in';pic(hero,-w*.16*t,-h*.09*t,w*(1+.28*t),h*(1+.28*t),g)
     const pulse=clamp(age/Math.max(.001,(timing[k]??1)-(timing[k-1]??0)))
     const emphasis=1+(i===j?.92*Math.max(0,Math.min(pulse/.63,(1-pulse)/.37)):0)
     wrap(()=>{c.translate(X*w,.51*h);c.scale(emphasis,emphasis);c.translate(-X*w,-.51*h);finish()})
   }
   break}
 case 'farfigure':{
   if(fg)multiply(fg,.507,.62,size*2.32)
   break}
 case 'breathpause':{
   fill('#000')
   break}
 case 'slowphrase':{
   fill('#000')
   const words=text.split(/\s+/)
   const z=diff(3)
   const phrase=words.length>1?words.slice(0,1+Math.round(z*(words.length-1)/3)).join(' '):Array.from(text).slice(0,Math.max(1,Math.ceil(text.length*(z+1)/4))).join('')
   label(phrase,w*.5,h*.507,h*size*.242,.73*w,ink)
   break}

 case 'split':{
   const W=w*(.5+.05*Math.sin(t*tau))
   cell(hero,0,0,W,h);cell(A,W,0,w-W,h);break}
 case 'whip':case 'spin':case 'stutter':{
   const z=a==='spin'?1+1.1*size*(1-u):a==='stutter'?1+size*.68*hit:1+.35*(1-t)
   c.translate(w/2,h/2);c.rotate(a==='spin'?size*4.5*(1-u):a==='whip'?-.18*(1-t):0)
   if(a==='whip')c.translate(.075*w*(1-t),.05*h*(1-t))
   pic(hero,-w*z/2,-h*z/2,w*z,h*z);break}
 case 'flash':fill(ink,.88*(1-t)**2);break
 case 'slash':c.translate(w*(1.5*t-.25),0);c.rotate(-.58);c.fillStyle=ink;c.fillRect(0,-w,w*.09,w*2);break
 case 'inset':{const W=w*size*(.84+.16*u),H=W*h/w;rect(A,x-W/2,y-H/2,W,H);break}
 case 'stairs':for(let i=0;i<count;i++){
   const W=w*(.13+.87*clamp((q*1.7+t*.35-Math.abs(i-(count-1)*.5)/(count*.6))))
   mask(()=>c.rect((w-W)/2,i*h/count,W,h/count+.5),()=>pic(A))
 }break
 case 'iris':{const r=h*size*(1.3-.96*u);fill('#070909',.38+.52*t);mask(()=>c.arc(x,y,r,0,tau),()=>pic(A));break}
 case 'strip':{const W=w*size;for(const i of [-1,0,1])cell(i?A:hero,(w-W)/2+i*W+w*(u-.5)*.16,0,W-1,h);break}
 case 'screen':{
   const z=E.io2(clamp(t*1.34)),W=w*(size+(1-size)*z),H=h*W/w
   rect(A,x-W/2,y-H/2,W,H,.008*h);fill('#ffffff',hit*.42);break}
 case 'cross':{
   for(const j of [-1,1])wrap(()=>{c.translate(w*.5,h*.5);c.rotate(j*.31)
     const H=h*(.12+.36*q)
     mask(()=>c.rect(-w,-H/2,w*2,H),()=>pic(A,-w*.65,-h*.65,w*1.3,h*1.3))})
   rect(hero,.25*w,.25*h,.5*w,.5*h);fill('#ffffff',.62*hit);break}
 case 'blinds':case 'comb':case 'piano':{
   const piano=a==='piano'
   const W=w/count
   for(let j=0;j<count;j++){
    const width=W*(a==='blinds'?.65*(1-.45*t):.76)
    const X=j*W+(W-width)*.5
    if(a==='blinds'){c.fillStyle='#06080aed';c.fillRect(X,0,width,h);continue}
    const H=h*(piano?.92:clamp(.3+t*1.37-j/count*.59+q*.23)),Y=(h-H)/2
    const lit=piano&&k>=3&&k%2===1
    mask(()=>c.roundRect(X,Y,width,H,width/2),()=>{
     if(lit)fill('#ffffff')
     else if(piano){fill('#0b1c2c',.56-.25*q);wrap(()=>{c.globalAlpha=.46;pic(hero,0,h*(.025*Math.cos(j+t*4)),w,h)})}
     else pic(A)
    })
   }
   if(piano&&!(k>=3&&k%2===1))label(text,w*.25,h*.35,h*size*.75,w*.39)
   break}
 case 'type':{
   const {layer:g,finish}=print(c)
   g.fillStyle='#06080c';g.fillRect(0,0,w,h);g.globalCompositeOperation='destination-out'
   const letters=Array.from(text),shown=Math.min(letters.length,Math.max(1,Math.ceil(letters.length*q)))
   const em=Math.min(size*h,.87*w/Math.max(1,letters.length))
   g.textAlign='center';g.textBaseline='middle';g.font=effectFont(str('font','heavy'),em)
   const W=g.measureText(text).width,L=Math.max(.04*w,Math.min(x-W/2,w*.96-W))
   const part=letters.slice(0,shown).join('')
   if(text)g.fillText(part,L+g.measureText(part).width/2,Math.max(em*.53,Math.min(h-em*.53,y)))
   if(text)wrap(()=>{c.globalAlpha=.95-.1*t;finish()})
   else g.restore()
   break}
 case 'bubbles':{
   // 一幅连续前景。各窗共享同一取景框，按原片从中央逐次补齐三行。
   const spots=[[0,0],[.5,1],[1,0],[.5,-1],[-.5,-1],[-1,0],[-.5,1],[1.5,1],[2,0],[1.5,-1],[-1.5,-1],[-2,0],[-1.5,1]]
   const R=h*size*.85,amount=Math.round(q*spots.length)
   for(const [i,[dx,dy]] of spots.slice(0,amount).entries()){
     mask(()=>c.arc(w*(.5+dx*.198),h*(.5+dy*.30),R,0,tau),()=>{
       pic(A)
       if(i===amount-1&&age<.018)fill('#c92ba2',.36*(1-age/.018))
     })
   }
   break}
 case 'tintline':{
   // 上、下两条边依次经过同一运动画面，保留人物轮廓。
   const first=timing[0]??.15,second=timing[1]??.35,third=timing[2]??.55,last=timing[3]??.7
   const top=h*clamp((t-first)/Math.max(.001,third-first))
   const bottom=h*clamp((t-second)/Math.max(.001,last-second))
   mask(()=>c.rect(0,bottom,w,top-bottom),()=>fill('#ffd581',.34))
   mask(()=>c.rect(0,0,w,bottom),()=>fill('#182d43',.22))
   break}
 case 'sixfold':{
   // 分片来自同一幅倒置动态画面。白边仅出现在抽行、抽列的单帧。
   const stage=Math.round(q*18),phase=Math.max(0,Math.floor((stage-6)/2))
   const shift=stage>6&&stage%2===1
   const horizontal=shift&&phase%2===0,vertical=shift&&!horizontal
   const W=w/3,H=h/2,gap=Math.max(.7,h*.0028)
   if(stage<6)pic(A)
   else fill('#fffefa')
   const order=[0,4,2,1,3,5]
   for(const j of order.slice(0,Math.min(stage,6))){
     const col=j%3,row=Math.floor(j/3)
     if(horizontal&&row===0||vertical&&col===0)continue
     const X=(col-(vertical?.5:0))*W,Y=(row-(horizontal?.5:0))*H
     const sx=(col+3-Math.floor(phase/2))%3,sy=(row+Math.ceil(phase/2))%2
     mask(()=>c.rect(X,Y,W-gap,H-gap),()=>{
       c.translate(X+W*(sx+1),Y+H*(sy+1));c.scale(-1,-1);pic(hero)
     })
   }
   break}
 case 'tidebars':{
   const W=w/9
   for(let j=0;j<1+Math.round(q*8);j++)mask(()=>c.rect((j+.084)*W,.036*h,.832*W,h*.928),()=>pic(A))
   break}
 case 'whitewall':case 'wall':case 'quilt':case 'route':case 'rtiles':case 'pixels':case 'patch':{
   const sparse=a==='pixels'||a==='patch',strip=a==='rtiles',route=a==='route',quilt=a==='quilt',white=a==='whitewall'
   const nx=a==='wall'?2:strip?7:route?6:a==='patch'?5:count,ny=a==='wall'?2:strip?3:route?4:quilt?nx:Math.max(2,Math.round(nx*.63))
   const W=w/nx,H=(strip?h*size:h)/ny
   if(white)fill('#fffefa',.94)
   else if(!quilt&&a!=='wall')fill('#0a0b10',strip?.78:.93)
   const indices=Array.from({length:nx*ny},(_,j)=>j).sort((i,j)=>{
    const rank=(z:number)=>sparse||strip?(z*37+z*z*7)%101:route?Math.abs(z%nx-z/nx*1.5)+z*.05:Math.abs(z%nx-nx/2+.5)+Math.abs(Math.floor(z/nx)-ny/2+.5)
    return rank(i)-rank(j)
   })
   const grow=a==='patch'?clamp(.5*t+.5*q):q
   const total=quilt||a==='wall'?nx*ny:Math.ceil(nx*ny*(grow*.94+.06))
   for(const j of indices.slice(0,total)){
    const X=j%nx*W,Y=Math.floor(j/nx)*H+(strip?h*(1-size)/2:0)
    const p=reels[(j+Math.floor(k*(a==='wall'||quilt?1:0)))%4]
    if(sparse||strip)mask(()=>c.rect(X,Y,W+.4,H+.4),()=>pic(a==='patch'?A:hero))
    else wrap(()=>{
      if(quilt&&boolParam(v,'turn',false)&&j%2){c.translate(0,2*Y+H);c.scale(1,-1)}
      const gap=white||route?1.2:.55
      cell(p,X,Y,W-gap,H-gap)
    })
   }break}
 case 'tear':case 'horizon':case 'slant':case 'traffic':{
   const p=a==='tear'?E.io2(.55*q+.45*t):u
   const X=w*(-.15+p*1.35),Y=h*(1.2-p*1.4)
   if(a==='traffic'||a==='slant'){
    const tilt=a==='traffic'?.09:.38
    mask(()=>{c.moveTo(0,0);c.lineTo(X,0);c.lineTo(X-tilt*h,h);c.lineTo(0,h);c.closePath()},()=>pic(A))
    if(a==='traffic')wrap(()=>{c.beginPath();c.moveTo(X,0);c.lineTo(X-h*.09,h);c.strokeStyle='#201d20be';c.lineWidth=.06*w;c.stroke()})
   }else mask(()=>{
    c.moveTo(0,h);for(let i=0;i<=32;i++)c.lineTo(w*i/32,Y+(a==='tear'?h*(.08*Math.sin(i*.49)+.045*Math.cos(i*1.8)):0))
    c.lineTo(w,h);c.closePath()},()=>pic(A))
   break}
 case 'glow':case 'core':case 'signal':{
   const X=a==='glow'?w*(.1+.8*q):x,Y=a==='glow'?h*.56:y,R=a==='glow'?w*.21:h*size*1.35
   const light=c.createRadialGradient(X,Y,0,X,Y,R)
   light.addColorStop(0,ink);light.addColorStop(.32,ink+'aa');light.addColorStop(1,ink+'00')
   c.globalAlpha=a==='signal'?.91:clamp(.25+hit*.7+.12*Math.sin(t*22))
   c.fillStyle=light;c.globalCompositeOperation='screen';c.fillRect(0,0,w,h)
   if(a==='core'){c.strokeStyle=ink;c.lineWidth=h*(.006+.02*hit);c.beginPath();c.arc(x,y,R*.68,0,tau);c.stroke()}
   break}
 case 'open':case 'ribbon':case 'film':{
   const H=h*(a==='open'?.25+.75*u:size)
   fill('#030508',a==='open'?.85:.79)
   const p=a==='film'?reels[k%4]:hero
   mask(()=>c.rect(0,(h-H)*.5,w,H),()=>pic(p))
   if(a==='film')label(text,w*.5,h*.5,h*.085)
   break}
 case 'arch':{
   const W=w*size,H=h*.78
   mask(()=>{c.moveTo((w-W)/2,h);c.lineTo((w-W)/2,h-H*.56);c.ellipse(w/2,h-H*.56,W/2,H*.52,0,Math.PI,tau);c.lineTo((w+W)/2,h)},()=>pic(A))
   break}
 case 'mirror':{
   const W=w*size,H=h*size*.89
   wrap(()=>{edge();c.fillStyle='#141821';c.beginPath();c.roundRect(x-W*.54,y-H*.56,W*1.08,H*1.12,H*.31);c.fill()})
   mask(()=>c.roundRect(x-W/2,y-H/2,W,H,H*.28),()=>{c.translate(x,y);c.scale(-1,1);pic(A,-W/2,-H/2,W,H)})
   break}
 case 'offset':{
   for(const side of [-1,1])wrap(()=>{c.globalAlpha=.35*(1-.5*t);pic(hero,side*w*size*(1-u),0)})
   break}
 case 'scatter':case 'desk':{
   const N=a==='desk'?4:count
   for(let j=0;j<Math.ceil(N*(.12+.88*q));j++)wrap(()=>{
    const W=w*(a==='desk'?.23:.32),H=W*.72
    c.translate(w*(.18+.64*((j*5)%N)/Math.max(1,N-1)),h*(.3+.37*((j*3)%5)/4))
    c.rotate((j%3-1)*.16);rect(reels[j%4],-W*.5,-H*.5,W,H)
   })
   break}
 case 'note':case 'sign':case 'red':case 'title':case 'stamp':case 'count':case 'behind':{
   if(a==='count'){
     fill('#061321',.81)
     const digits=Array.from(text),j=Math.min(digits.length-1,Math.floor(q*digits.length*.99))
     digits.forEach((s,i)=>label(s,x+(i-(digits.length-1)*.5)*Math.min(w*.16,w*.85/digits.length),y,h*size*(j===i?1:.54),w*.14,j===i?ink:'#b4bcc6'))
   }else if(a==='behind'){
     if(text&&k>0){
       const letters=Array.from(text),mid=Math.ceil(letters.length/2)
       const dy=h*.045*(1-q),em=Math.min(size,.34)
       const occ=fg?subjectRange(fg,y/h+dy/h,em):null
       const L=Math.min(x-.07*w,occ?(occ[0]-.018)*w:x),R=Math.max(x+.07*w,occ?(occ[1]+.018)*w:x)
       const left=L-.055*w,right=w*.945-R
       if(Math.min(left,right)<.105*w||text.length===1){
         label(text,left>right?L-left*.5:R+right*.5,y+dy,h*em,Math.max(.10*w,Math.max(left,right)))
       }else{
         const width=Math.min(left,right,.28*w)
         label(letters.slice(0,mid).join(''),L-width*.5,y+dy,em*h,width)
         if(k>1||m===1)label(letters.slice(mid).join(''),R+width*.5,y+dy,em*h,width)
       }
     }
     if(fg)pic(fg)
   }else{
     if(a==='note')fill('#08090e',.87)
     if(a==='sign'&&text){c.fillStyle='#174b36';c.fillRect(x-w*.24,y-h*size*.66,w*.48,h*size*1.32)}
     if(a==='red')fill('#18141b',.18)
     const z=a==='title'?1:a==='sign'?.93+.07*hit:.88+.12*q
     label(a==='note'||a==='stamp'||a==='red'?Array.from(text).slice(0,Math.ceil(text.length*(.4+.6*q))).join(''):text,x,y,h*size*z,a==='sign'?w*.43:w*.84)
   }break}
 case 'out':fill('#06060a',.88*u);break
 case 'swap':case 'fadebody':case 'arrive':case 'ghost':{
   if(!fg)break
   if(a==='ghost'){pic(fg);subject(ink,undefined,1-u)}
   else if(a==='arrive')pic(fg,-.54*w*(1-u),0)
   else {c.globalAlpha=a==='fadebody'?1-u:1;pic(fg)}
   break}
 case 'dye':case 'inside':case 'double':case 'hollow':{
   if(a==='hollow')fill('#07070b',.97)
   if(a==='double'){
     wrap(()=>{c.globalAlpha=.54;pic(A)})
     label()
   }
   if(a==='dye'){
     const colors=[ink,'#fff37f','#ef5347','#eb7d26','#85e0ff','#abe345','#f7678d']
     subject(colors[(k*3)%colors.length],A,.86)
   }else subject(undefined,A,a==='double'?.61:1)
   break}
 case 'orbit':case 'queue':case 'fan':case 'trail':{
   if(!fg)break
   const amount=Math.round(a==='trail'?1+6*Math.sin(Math.PI*q):a==='fan'?1+9*Math.sin(Math.PI*q):1+q*8)
   for(let j=0;j<amount;j++){
     const theta=tau*j/9+.3*t,r=a==='queue'?.32:a==='orbit'?.39:.27
     const g=a==='orbit'?Math.cos(theta)*r:a==='queue'?(j-4)*.098:a==='trail'?(j-(amount-1)*.5)*.091:Math.sin((j-(amount-1)*.5)*.30)*.34
     const Y=a==='orbit'?h*(.5+r*Math.sin(theta)):a==='queue'?h*.63:a==='trail'?h*.58:h*(.27+.11*(j%3))
     const H=h*size*1.62
     pic(fg,w*(.5+g)-H*w/h*.5,Y-H*.5,H*w/h,H)
   }break}
 case 'skybars':case 'sky':case 'night':{
    const colors=[ink,'#e67838','#483272','#05b6aa','#d86090','#3458b7','#e4aa59']
    const band=(z:number)=>{wrap(()=>{c.globalCompositeOperation='multiply';fill(colors[z%7],.65)});wrap(()=>{c.globalCompositeOperation='screen';fill(colors[z%7],.17)})}
    if(a==='skybars'){
      fill('#111d41',.39)
      for(let i=0;i<Math.ceil(count*q);i++){
        const j=i%2?count-1-(i>>1):i>>1
        mask(()=>c.rect(w*j/count,0,w/count+.4,h),()=>{pic();band(i)})
      }
    }else if(a==='sky')band(k)
    else {band(0);fill('#08132a',.57*u)}
    break}
 }
 c.restore()
 const strength=n('mix',1)
 if(strength<1){c.globalCompositeOperation='source-over';c.globalAlpha=1-strength;pic()}
}
export function scorePainters(layer:(source:HTMLCanvasElement|null, box:Box)=>Pict|null): Record<string,Eb3Painter> {
  return Object.fromEntries(ops.map(s=>['fx-e11-ref-'+s, ((work,c,box,item,v,tools)=>{
    const hero=layer(tools.snapshot('e11-ref',work),box)
    if(!hero)return
    const layers=['img','img2','img3','matte'].map(k=>{
      const token=strParam(v,k,'')
      return token?pictOf(tools.image(token)):null
    })
    c.save();c.setTransform(1,0,0,1,0,0)
    paint(c,work.width,work.height,hero,layers,s,v,clamp(timeOf(item)/Math.max(.001,item.duration??1.6)))
    c.restore()
  }) satisfies Eb3Painter]))
}

export function scoreThumb(c:Ctx,id:string,w:number,h:number){
  const s=ops.find(x=>'fx-e11-ref-'+x===id)
  if(!s)return false
  const make=(sky:string,fg=false)=>{
    const q=document.createElement('canvas')
    q.width=w;q.height=h
    const g=q.getContext('2d')!
    if(fg){
      g.fillStyle='#162033';g.beginPath();g.arc(.5*w,.33*h,h*.16,0,Math.PI*2);g.fill()
      g.beginPath();g.ellipse(.5*w,.96*h,.18*w,.53*h,0,0,Math.PI*2);g.fill()
    }else{
      const grad=g.createLinearGradient(0,0,0,h)
      grad.addColorStop(0,sky);grad.addColorStop(1,'#ffd391')
      g.fillStyle=grad;g.fillRect(0,0,w,h);g.fillStyle='#f8f5d1';g.beginPath();g.arc(.72*w,.3*h,.14*h,0,Math.PI*2);g.fill()
      g.fillStyle='#27334a'
      for(let i=0;i<14;i++)g.fillRect(i*w/14,(.46+i*3%7*.053)*h,w/14+1,h)
    }
    return pictOf(q)!
  }
  const fg=make('',true),a=make('#fb5d3e'),b=make('#086384')
  c.save();paint(c,w,h,b,[a,b,a,fg],s,{},.54);c.restore()
  return true
}
