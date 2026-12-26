import { signParams, sideCaption, trafficLight } from './fxE11StreetSigns'
import { drawItinerary, drawFalls, itineraryParams } from './fxE11Itinerary'
import { paintRobe, robeParams } from './fxE11Robe'
import { developLayer, sceneTone } from './fxE11Palette'
import { E11_ACTION, scoreLabelLimit, scoreLayers, type ScoreAction } from '@kb/project-schema'
import { subjectRange } from './fxE11Masks'
import { cameraBack, colorTiles, crossPrints, keySlots, mountainReveal, pedestrian, rearMirror, towerSky, workDesk } from './fxE11MaskScenes'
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
const keyOps='nineviews palmtitle quiettitle facejoin whiplash collage precut pairedprints whiteprints ridge rowwipe diagwipe sliver burstface overlayface shrinkstack postcardflip portal lastcircle airring summit canopy parade sunrobe lettergate stepsign ember sideslide keytitle bandfold rays palmgate lightwalk sparktiles papercut skycut buildings market halfin turning station tilesnine chromagrid walkreturn echoquad roadfilm holecity citylist gateposts gridexit windowrow mirrorcut nightshutters computer quadshift reality photostart coordinates latitude cardfan flipout titletake bodylines latebody rimlight marquee walkghost crosssign mistinto towerhours slitintro slitdusk mouth stacktrail burstpost phototurn fallsduet waterfold twinfall stationcall stationcrowd wingtile postflash redrule redgrid redframe redout negwindow memories lensstop lightleak endghost citycount slowphrase wall type stairs piano screen cross bubbles tintline sixfold tidebars quilt pixels tear patch behind whitewall route count comb desk note film stamp core glow sign orbit queue fan trail skybars sky rtiles stutter scatter red dye'
const words='computer palmtitle quiettitle lettergate keytitle thinletter station cityname citylist reality coordinates bandslice latitude titletake bodylines coasttitle crosssign stationcall stationcrowd redrule redout citycount slowphrase type piano title behind count note film stamp double sign red'
const colored='facejoin sunrobe turning signal flash slash ghost glow core dye sky skybars night'
const sized='computer contactlcd palmtitle quiettitle precut portal lastcircle airring summit canopy parade lettergate ember keytitle thinletter thinbar glide station cityname citylist reality coordinates bandslice latitude flipout titletake bodylines rimlight marquee coasttitle crosssign slitintro slitview slitdusk stacktrail waterman stationcall stationcrowd redrule redgrid redframe redout negwindow memories midnight walkmark ringmatch citycount farfigure slowphrase inset iris strip screen bubbles arch mirror ribbon film rtiles core signal orbit queue fan trail offset spin stutter type piano title behind count note stamp sign red double'
const placed='computer mouth contactlcd palmtitle quiettitle summit keytitle thinletter station rimlight walkmark inset iris screen mirror core signal type title behind count note stamp sign red double'
const counts='palmtitle palmgate nightshutters stairs piano blinds comb pixels whitewall scatter skybars quilt'
const defaultInk=(a:A)=>is(a,'red signal')?'#ee3829':is(a,'sky skybars night')?'#4963c2':a==='dye'?'#21f7c0':is(a,'core glow behind')?'#ffd671':'#fff5df'
const radius=(a:A)=>is(a,'screen mirror arch')?.47:is(a,'bubbles orbit queue fan trail offset')?.19:is(a,'ribbon film rtiles')?.36:is(a,'core signal')?.12:a==='type'?.35:is(a,words)?.20:.29
const cells=(a:A)=>a==='skybars'?11:a==='stairs'?7:a==='blinds'?18:a==='quilt'?3:a==='piano'?6:a==='whitewall'?4:a==='scatter'?7:9
const center=(a:A)=>a==='mouth'?.622:a==='behind'?.31:a==='sign'?.28:a==='stamp'?.62:.5
const printFont=(a:A)=>is(a,'quiettitle slowphrase palmtitle')?'book':is(a,'coordinates bandslice latitude')?'regular':'heavy'
const scoreFonts=(a:A):Array<[string,string]>=>[['regular','常规无衬线'],['book','常规衬线'],...(is(a,'keytitle computer')?[['displaySerif','粗衬线'] as [string,string]]:[]),...effectFontOptions()]
const scoreFont=(key:string,px:number)=>key==='displaySerif'?`700 ${px}px "Times New Roman","SimSun",serif`:
  key==='book'?`400 ${px}px "Times New Roman","SimSun",serif`:
  key==='regular'?`400 ${px}px Arial,"Microsoft YaHei",sans-serif`:effectFont(key,px)
const sample=(a:A)=>a==='computer'?'':a==='count'?'321':a==='double'?'相遇':a==='red'?'到站':'旅途'
export const SCORE_ASSETS:EffectAssetDef[]=ops.map(a=>{
  const {alpha,alt,multiple}=scoreLayers(a)
  const text=is(a,words), band=is(a,'bandslice latitude')
  const when=text?{when:[{key:'text',not:['']}]}:{}
  const multi=[{key:'treatment',not:['classic']},{key:'multiPlate',is:[true]}]
  const keyedTitle=[{key:'treatment',not:['classic']},{key:'text',not:['']}]
  return {
    id:'fx-e11-ref-'+a,name:'精剪 · '+E11_ACTION[a],category:'editor11',durationFrames:45,
    params:[
      ...(alt?[P.image('img',a==='dye'?'运动纹理':'第二机位')]:[]),
      ...(multiple?[P.image('img2','第三机位'),...(is(a,'daypanels dayreprise')?[]:[P.image('img3','第四机位')])]:[]),
      ...(isTravel(a)?travelParams(a):is(a,'breathpause slowphrase')?[]:[sceneTone()]),
      ...(a==='nineviews'?Array.from({length:5},(_,i)=>P.image('img'+(i+4),'第'+(i+5)+'机位')):[]),
      ...(alpha?[P.image('matte','同步透明前景')]:[]),
      ...(text?[P.text('text','画面短题',sample(a)),{...P.pick('font','标题字体',printFont(a),is(a,'citylist coordinates bandslice latitude quiettitle slowphrase palmtitle keytitle thinletter station computer')?scoreFonts(a):effectFontOptions()),...when}]:[]),
      ...(band||a==='coordinates'?[
        {...P.text('upperLine','上行短题（左|中|右，单段居中）','A|Weekend|In'),...when},
        {...P.num('upperScale','上行与地名字号比',.46,.18,.94,.01),when:[{key:'text',not:['']},{key:'upperLine',not:['']}]},
        {...P.num('labelY','标题组纵向偏移／画高',0,-.38,.38,.005),...when},
        ...(band?[{...P.num('placeSize','地名字号系数',.2,.06,.58,.005),...when}]:[])
      ]:[]),
      ...(is(a,colored)||text&&!is(a,'type lettergate cityname reality coasttitle citycount')?[{...P.color('ink',text?'字色':'强调色',defaultInk(a)),...when}]:[]),
      ...(is(a,sized)?[{...P.num('size',is(a,'bandslice latitude')?'横带高度系数':text?'标题高度／画高':a==='spin'?'旋转幅度':a==='stutter'?'短推幅度':'遮罩尺度',radius(a),.04,.86,.005),...(band?{}:when)}]:[]),
      ...(is(a,placed)?[{...P.num('x','中心横坐标',.5,.08,.92,.005),...when},{...P.num('y','中心纵坐标',center(a),.08,.92,.005),...when}]:[]),
      ...(is(a,'swap burstface')?[P.num('subjectScale','前景近景倍率',1,.68,2.4,.01)]:[]),
      ...(is(a,'bandfigure bodyview')?[P.num('figureOffset','人物水平偏移／画宽',0,-.37,.37,.002)]:[]),
      ...(a==='bodyview'?[
        P.flag('plainFigure','仅保留原人物',false),
        {...P.image('img','轮廓内实拍'),when:[{key:'plainFigure',is:[false]}]},
        {...P.num('innerMix','内景透出量',.86,0,1,.01),when:[{key:'plainFigure',is:[false]}]},
        {...P.num('backing','人物底影深度',.35,0,1,.01),when:[{key:'plainFigure',is:[false]}]}
      ]:[]),
      ...(a==='bandfigure'?[P.num('open','起始可见高度',.35,.1,1,.001),P.num('close','终点可见高度',.78,.1,1,.001)]:[]),
      ...(a==='cityname'?[{...P.num('width','入场字宽／画宽',.4,.08,.97,.002),...when},{...P.num('growth','全程增加的宽度',.24,0,.88,.002),...when}]:[]),
      ...(is(a,counts)?[P.num('count','分区数量',cells(a),2,24,1)]:[]),
      ...(is(a,'photostart phototurn')?[
        { ...P.flag('multiPlate',a==='photostart'?'无缝六联':'独立竖片取景',false),when:[{key:'treatment',not:['classic']}] },
        ...Array.from({length:a==='photostart'?2:4},(_,i)=>({
          ...P.image('img'+(i+4),'第'+(i+5)+'机位（可选）'),when:multi
        })),
        ...(a==='photostart'?[
          {...P.num('figureScale','拍照人物倍率',1,.7,1.9,.01),when:multi},
          {...P.image('img6','与人物相配的首镜原片'),when:multi},
          {...P.num('closingHeight','收口高度／画高',.06,.01,.38,.005),when:multi}
        ]:[
          {...P.flag('eightCards','八窗叠满后直接切入下镜',false),when:multi},
          {...P.image('img8','第九机位（左下收尾）'),when:[...multi,{key:'eightCards',is:[true]}]},
          {...P.num('cardWidth','单片宽／画宽',.21,.13,.36,.005),when:multi},
          {...P.num('cardHeight','单片高／画高',.76,.4,.96,.005),when:multi},
          {...P.num('lean','卡片倾斜系数',.25,0,2,.025),when:multi}
        ])
      ]:[]),
      ...(a==='computer'?[{...P.flag('proofWhite','物件先闪白再显影',false),when:[{key:'treatment',not:['classic']}]}]:[]),
      ...(a==='waterfold'?[P.num('seam','折线宽度／画高（0 为整屏白闪）',0,0,.12,.001)]:[]),
      ...(a==='out'?[P.flag('toBlack','线性收至全黑',false)]:[]),
      ...(a==='walkghost'?[P.pick('echo','白影与换景','single',[
        ['single','单次闪现'],['bookend','白影进出两端'],['handoff','接白影再撤去']
      ])]:[]),
      ...(a==='twinfall'?[
        {...P.num('separation','背影单侧偏移／画宽',.285,0,.42,.005),when:[{key:'treatment',not:['classic']}]},
        {...P.flag('mirrorPlate','左右翻转水幕',true),when:[{key:'treatment',not:['classic']}]}
      ]:[]),
      ...(a==='quiettitle'?[
        {...P.num('typeEdge','笔画外衬／字号',0,0,.095,.0025),...when},
        {...P.color('edgeInk','笔画外衬色','#271913'),when:[{key:'text',not:['']},{key:'typeEdge',not:[0]}]}
      ]:[]),
      ...signParams(a),
      ...(is(a,'burstface overlayface shrinkstack postcardflip')?[P.flag('keepSubject','白影后接回人物实拍',false)]:[]),
      ...itineraryParams(a),
      ...(a==='ridge'?[P.num('ridgeY','山脊边界微调／画高',0,-.20,.20,.001)]:[]),
      ...(a==='rowwipe'?[P.flag('insetRows','四分横带保留上下边',false)]:[]),
      ...(is(a,'rowwipe diagwipe')?[
        P.flag('sideSubject','右侧人物接住白影',false),
        {...P.image('matte','连续透明前景'),when:[{key:'sideSubject',is:[true]}]},
        {...P.num('castX','侧脸中心／画宽',.718,.32,.87,.002),when:[{key:'sideSubject',is:[true]}]},
        {...P.num('castScale','侧脸放大倍率',1.26,.8,1.9,.01),when:[{key:'sideSubject',is:[true]}]},
        ...(a==='rowwipe'?[{...P.image('img2','横带内的第三机位'),when:[{key:'sideSubject',is:[true]}]}]:[])
      ]:[]),
      ...(a==='burstface'?[
        P.num('rise','入场下移／画高',0,0,.95,.005),
        {...P.num('riseSpan','上升时间占比',.18,.03,.9,.005),when:[{key:'rise',not:[0]}]},
        P.flag('splitIntro','先开左右分景',false),
        {...P.flag('returnHalf','先闪白再换右半边',false),when:[{key:'splitIntro',is:[true]}]},
        {...P.image('img','分景实拍'),when:[{key:'splitIntro',is:[true]}]},
        {...P.num('splitX','分界横坐标',.5,.11,.89,.005),when:[{key:'splitIntro',is:[true]}]}
      ]:[]),
      ...(a==='diagwipe'?[
        P.flag('fineWipe','连续窄斜带',false),
        {...P.num('slope','斜带下端横移／画宽',.556,.29,.97,.002),when:[{key:'fineWipe',is:[true]}]}
      ]:[]),
      ...(a==='stepsign'?[{...P.num('splitTone','横格暗部压低量',0,0,.8,.01),when:[{key:'treatment',not:['classic']}]}]:[]),
      ...(a==='sparktiles'?[
        P.flag('reverseTiles','抽黑后再补满',false),
        {...P.num('sparkSize','起飞和散开光点倍率',1,.45,3.2,.01),when:[{key:'reverseTiles',is:[true]}]},
        {...P.num('bevel','揭片边宽／画宽',.003,0,.014,.0005),when:[{key:'reverseTiles',is:[true]}]}
      ]:[]),
      ...(a==='station'?[
        {...P.num('titleGap','人物留空宽度／画宽（0 自动）',0,0,.46,.002),when:keyedTitle},
        {...P.num('trainReach','车头行程／画宽（0 直边）',0,0,1,.002),when:[{key:'treatment',not:['classic']}]},
        {...P.num('titleShade','标题背光压暗量',0,0,.75,.01),when:[{key:'treatment',not:['classic']},{key:'text',not:['']}]}]:[]),
      ...(a==='chromagrid'?[
        P.num('mono','底片降饱和',.87,0,1,.01),
        P.num('edgeTint','两侧还色混合量',0,0,1,.01),
        {...P.color('leftTone','左侧映色','#fa9639'),when:[{key:'edgeTint',not:[0]}]},
        {...P.color('rightTone','右侧映色','#3ed3dd'),when:[{key:'edgeTint',not:[0]}]},
        {...P.num('neutralWidth','中央原色区／画宽',.1,0,.65,.01),when:[{key:'edgeTint',not:[0]}]},
        P.num('gridSpace','格缝／画高',.0035,0,.024,.0005),
        P.color('paper','底色和分隔','#020204')
      ]:[]),
      ...(a==='walkreturn'?[
        P.image('matte','同行的透明人物（可选）'),
        P.num('copies','单侧最多人影',3,1,6,1),
        P.num('spacing','人影横移／画宽',.014,.002,.06,.001),
        P.num('echoOpacity','两侧影像不透明度',.92,0,1,.01)
      ]:[]),
      ...(a==='portal'?[P.flag('onBlack','从黑底开窗',false)]:[]),
      ...(a==='halfin'?[
        P.flag('train','从右侧跟进列车',false),
        {...P.flag('toCut','直到下个切点才交给车厢',false),when:[{key:'train',is:[true]}]},
        {...P.num('nose','车头横向校正／画宽',0,-.2,.2,.002),when:[{key:'train',is:[true]}]}
      ]:[]),
      ...(a==='roadfilm'||a==='holecity'?[
        {...P.flag('multiPlate',a==='roadfilm'?'对角线交叉九窗':'六景连续开拱',false),...(a==='holecity'?{when:[{key:'openArch',is:[true]}]}:{})},
        ...Array.from({length:a==='roadfilm'?5:2},(_,j)=>({
          ...P.image('img'+(4+j),'第'+(5+j)+'机位（可选）'),when:[{key:'multiPlate',is:[true]},...(a==='holecity'?[{key:'openArch',is:[true]}]:[])]
        })),
        ...(a==='roadfilm'?[
          {...P.num('cardScale','交叉取景倍率',1,.54,1.2,.005),when:[{key:'multiPlate',is:[true]}]},
          {...P.num('burn','落片曝光',.88,0,1,.01),when:[{key:'multiPlate',is:[true]}]},
          {...P.color('paper','卡片底色','#020205'),when:[{key:'multiPlate',is:[true]}]}
        ]:[])
      ]:[]),
      ...(a==='holecity'?[
        P.flag('openArch','拱门向上推开',false),
        {...P.num('archX','拱门横向中心',.5,.22,.78,.002),when:[{key:'openArch',is:[true]}]},
        {...P.num('archLift','每次抬升／画高',.1,.03,.17,.002),when:[{key:'openArch',is:[true]}]}
      ]:[]),
      ...(a==='windowrow'?[
        P.flag('oneAtATime','单窗依次过场',false),
        {...P.num('columnWidth','单窗宽／画宽',.333,.22,.41,.002),when:[{key:'oneAtATime',is:[true]}]},
        {...P.num('corner','窗角半径／画高',.104,0,.25,.002),when:[{key:'oneAtATime',is:[true]}]}
      ]:[]),
      ...(a==='nightshutters'?[
        P.flag('stepLights','逐窗入场后分组点亮',false),
        {...P.color('lightColor','亮窗颜色','#74b2ff'),when:[{key:'stepLights',is:[true]}]},
        {...P.num('lightPower','亮窗强度',.65,.1,1,.01),when:[{key:'stepLights',is:[true]}]}
      ]:[]),
      ...(a==='cardfan'?[
        P.flag('fromLeft','从左向右显影',false),
        {...P.num('cardWidth','单片宽／画宽',.196,.1,.31,.002),when:[{key:'fromLeft',is:[true]}]},
        {...P.num('cardHeight','单片高／画高',.70,.38,.98,.002),when:[{key:'fromLeft',is:[true]}]},
        {...P.num('glint','初亮叠白量',.68,0,1,.01),when:[{key:'fromLeft',is:[true]}]}
      ]:[]),
      ...(a==='wingtile'?[
        P.flag('holdWindow','白门后延续前景',false),
        {...P.num('windowWidth','横窗宽／画宽',.744,.38,.95,.002),when:[{key:'holdWindow',is:[true]}]},
        {...P.num('windowHeight','横窗高／画高',.497,.18,.82,.002),when:[{key:'holdWindow',is:[true]}]}
      ]:[]),
      ...(a==='sunrobe'?robeParams():[]),
      ...(a==='keytitle'?[
        {...P.num('leadKeys','起始可见键数',0,0,12,1),when:[{key:'treatment',not:['classic']}]},
        {...P.flag('invertType','字内影像转负片',false),when:[...keyedTitle,{key:'inkMix',not:[1]}]},
        {...P.num('inkMix','字色覆盖比例',.82,0,1,.01),when:keyedTitle},
        {...P.num('rim','字边宽度／画高',0,0,.012,.0005),when:keyedTitle},
        {...P.color('rimColor','字边颜色','#190f1f'),when:[...keyedTitle,{key:'rim',not:[0]}]}
      ]:[]),
      ...(a==='papercut'?[{...P.flag('rebuild','由近景补回建筑',false),when:[{key:'treatment',not:['classic']}]}]:[]),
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
 const ink=str('ink',defaultInk(a)),text=Array.from(str('text',sample(a))).slice(0,scoreLabelLimit(a)).join('')
 const size=n('size',radius(a)),x=w*n('x',.5),y=h*n('y',center(a)),count=Math.round(n('count',cells(a)))
 const tone=str('treatment','classic'),modern=tone!=='classic'
 if(modern){
   hero=developLayer(hero,0,w,h,tone)
   const paneCast=a==='gateposts'&&boolParam(v,'tripleGate',false)
   const crossing=a==='quaywalk'&&str('passage','left')==='bow'&&boolParam(v,'isCutout',true)
   images=images.map((p,j)=>p?developLayer(p,j+1,w,h,tone,(j===2&&paneCast)||(j===0&&(crossing||a==='fallsduet'))):null)
   coverAt(c,hero.img,hero.iw,hero.ih,0,0,w,h,.5,.5)
 }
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
   // 白剪影退完后直接绘制已带 alpha 的实拍。空画布上做 destination-in 会把人物抹掉。
   if(!color&&!p&&boolParam(v,'keepSubject',false)){pic(fg);return}
   const {layer:g,finish}=print(c)
   if(p)pic(p,0,0,w,h,g)
   if(color){g.globalAlpha=p?.64:1;g.fillStyle=color;g.fillRect(0,0,w,h);g.globalAlpha=1}
   g.globalCompositeOperation='destination-in';pic(fg,0,0,w,h,g)
   wrap(()=>{c.globalAlpha*=opacity;finish()})
 }
 const sideCast=(white:boolean)=>{
   if(!fg)return
   wrap(()=>{
     const z=n('castScale',1.26)
     c.translate(w*(n('castX',.718)-z*.5),h*(1-z)*.066)
     c.scale(z,z)
     if(white)subject('#fff')
     else pic(fg)
   })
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
   g.globalCompositeOperation='source-in';g.setTransform(1,0,0,1,0,0)
   if(modern&&a==='coasttitle'){
     // 在固定字孔中横穿，落点和下一镜街道的运动同向。
     const z=1.25-.12*u
     pic(source,-w*(z-1)*(.98-.91*t),-h*(z-1)*.56,w*z,h*z,g)
   }else pic(source,0,0,w,h,g)
   finish()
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
 // 人影里掏出字形，底片继续流动。墨色提供半透明的亮部，保留文字下方的纹理。
 const projectedWord=(word:string,source:Pict,Y:number,mul:number)=>{
   if(!word)return
   const {layer:g,finish}=print(c)
   g.font=effectFont(str('font','heavy'),Math.min(.51,size*mul)*h)
   g.textAlign='center';g.textBaseline='middle';g.fillStyle='#fff'
   g.fillText(word,w*.5,h*Y,w*.49)
   g.globalCompositeOperation='source-in'
   g.filter='saturate(1.31) brightness(1.42)'
   pic(source,0,0,w,h,g)
   g.filter='none';g.globalCompositeOperation='source-atop';g.globalAlpha=.44;g.fillStyle=ink;g.fillRect(0,0,w,h)
   wrap(()=>{c.shadowBlur=.013*h;c.shadowOffsetY=h*.004;c.shadowColor='#080715b8';finish()})
 }
 const destinationTitle=(progress:number,typeSize:number)=>{
   if(!text.trim())return
   const parts=text.split('/'),left=parts[0],right=parts.slice(1).join(' ')||''
   const decodeTitle=(word:string,offset:number)=>Array.from(word).map((ch,j)=>ch===' '||j<Math.floor(word.length*progress)?ch:
     String.fromCharCode(65+((offset+j*11+Math.floor(t*69))%26))).join('')
   const S=typeSize*h*.485
   const words=str('upperLine','A|Weekend|In').split(/[|｜]/).map(s=>s.trim())
   const [u1,u2,u3]=words.length===1?['',words[0],'']:[words[0],words[1],words.slice(2).join(' ')]
   const hasTop=!!(u1||u2||u3)
   const small=S*n('upperScale',.46)
   const base=modern?.456:.469
   // 以同一条基线贯穿显字与所有横带。只在字号增大时拉开两行，不按字形或画带高度重排。
   const space=hasTop?Math.max((.541-base)*h,(small+S)*.55+h*.006):0
   const center=h*((base+.541)*.5+n('labelY',0))
   const minimum=(hasTop?small:S)*.57+.02*h
   const top=clamp(center-space*.5,minimum,.98*h-.57*S-space)
   const low=top+space
   const line=(word:string,align:CanvasTextAlign,X:number,Y:number,H:number,W:number)=>wrap(()=>{
     c.font=scoreFont(str('font',printFont(a)),H)
     c.fillStyle=ink;c.textAlign=align;c.textBaseline='middle'
     c.shadowBlur=h*.009;c.shadowColor='#0006'
     c.translate(w*X,Y);c.scale(1.15,1);c.fillText(word,0,0,W*w/1.15)
   })
   if(modern&&is(a,'bandslice latitude'))wrap(()=>{
     const mid=top+space*.5+h*(.5-(base+.541)*.5)
     const pad=Math.max(h*.11,.65*S+.5*space)
     const bg=c.createLinearGradient(0,mid-pad,0,mid+pad)
     bg.addColorStop(0,'#11101300');bg.addColorStop(.5,'#1110136b');bg.addColorStop(1,'#11101300')
     c.fillStyle=bg;c.fillRect(0,mid-pad,w,pad*2)
   })
   if(u1)line(u1,'left',.076,top,small,.14)
   if(u2)line(u2,'center',.5,top,small,(u1||u3) ? .30 : .84)
   if(u3)line(u3,'right',.929,top,small,.14)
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
 case 'ridge':{
   if(k)mountainReveal(c,w,h,A,n('ridgeY',0))
   break}
 case 'rowwipe':{
   const side=boolParam(v,'sideSubject',false), inset=boolParam(v,'insetRows',false)
   const j=diff(side?8:6)
   for(let i=0;i<3;i++){
     const top=inset?.083+i*.211:i/3,height=inset?.212:.335
     if(j>i*2+1)reveal(side?B:A,0,top,1,height)
     else if(j===i*2+1)boxFill(0,top,1,height)
   }
   if(side){
     sideCast(false)
     if(j===7)boxFill(0,0,.50,1)
     if(j>=8)reveal(A,0,0,.50,1)
   }
   break}
 case 'diagwipe':{
   const side=boolParam(v,'sideSubject',false)
   if(boolParam(v,'fineWipe',false)){
     const slope=n('slope',.556),step=.158
     if(k===0&&t<(timing[0]??.15)*.5)boxFill(0,.716,1,.208)
     else{
       for(let i=0;i<Math.min(6,Math.floor(k/2));i++){
         const x=-.14+i*step
         stripe(A,i===0?-.14:x,x+step+.001,slope)
       }
       if(k%2===1&&(!side||k!==m)){
         const x=-.14+Math.floor(k/2)*step
         stripe(A,x,k===11?1:x+step,slope,true)
       }
     }
   }else{
     const j=diff(6)
     for(let i=0;i<3;i++)if(j>i*2)stripe(A,-.42+i*.42,i*.42,.56,j===1+i*2)
   }
   if(side&&k===m)sideCast(true)
   break}
 case 'sliver':{
   if(k)stripe(A,-.17,.16,.94,k===1)
   break}
 case 'burstface':{
   const split=boolParam(v,'splitIntro',false)
   const half=split&&boolParam(v,'returnHalf',false)
   if(split&&(!k||half)){
     const X=n('splitX',.5)
     if(!half){reveal(A,0,0,X,1);break}
     if(!k)boxFill(X,0,1-X,1)
     else reveal(A,X,0,1-X,1)
     if(k<2)break
   }
   const lift=n('rise',0)
   if(lift>0)c.translate(0,lift*h*(1-E.io2(clamp(t/n('riseSpan',.18)))))
   const z=n('subjectScale',1)
   c.translate(w*(1-z)*.5,h*(1-z)*.065);c.scale(z,z)
   if(k)subject(k===(half?2:1)?'#fff':undefined)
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
   if(boolParam(v,'onBlack',false)){
     const extent=size+(1-size)*diff(5)/6
     fill('#010103')
     panel(A,(1-extent)/2,(1-extent)/2,extent,extent)
     break
   }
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
   const radius=(modern?.282+.061*t:.343+.11*t)*size/.29
   for(let i=0;i<=diff(7);i++){
     const angle=-i*tau/8-.16*t
     for(const inner of [false,true]){
       const a0=angle+(inner?.26:0),r=radius*(inner?.64:1)
       wing(.67+Math.sin(a0)*r*h/w,.465-Math.cos(a0)*r,inner?.123:.17,a0+.74,
         inner?(modern?'hue-rotate(8deg) saturate(1.7) brightness(1.13)':'hue-rotate(46deg) brightness(1.55)'):(modern?'hue-rotate(154deg) saturate(1.37) brightness(1.1)':'hue-rotate(186deg) brightness(1.25)'))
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
     if(modern)wing(.517-.063*t+col*.139*dist,.132+.076*t+row*.084*dist,(.185-.025*t)*dist,.61)
     else wing(.49-.028*t+col*.104*dist,.178+.06*t+row*.072*dist,(.271-.028*t)*dist,.64)
   }
   break}
 case 'parade':{
   if(!fg)break
   const amount=[1,6,5,4,3,2,1][diff(6)],dist=size/.29
   // 侧转时左边缘保持在画面四分之一处，每次从右侧收一顶。
   if(modern){
     const narrow=1-.59*u
     for(let i=amount-1;i>=0;i--)wing(.608-.272*u+i*.072*dist,.26+.127*t,.463*dist,.57-.33*t,'saturate(1.32) brightness(1.1)',narrow)
     break
   }
   const narrow=1-.72*u
   for(let i=amount-1;i>=0;i--)wing(.267+.319*narrow+i*.104*dist,.345+.105*t,.61*dist,.51-.31*t,'hue-rotate(16deg) brightness(1.36)',narrow)
   break}
 case 'sunrobe':{
   if(!fg)break
   const i=k%14
   if(i===0)break
   if(modern){
     if(boolParam(v,'bodyZones',false)){
       const {layer:g,finish}=print(c)
       paintRobe(g,w,h,fg,[A,images[1]??A,images[2]??A],i,t,ink,v)
       wrap(()=>{c.globalAlpha*=1-clamp(n('personMix',.08));finish()})
       break
     }
     const colors=[ink,'#f4ac39','#ece7cd','#ff4a12','#0fd9a1','#ffae39','#f20071','#bbc3b8','#9c321c','#56b7ee','#171123','#fe4e25','#f8c043','#81192b']
     const {layer:g,finish}=print(c)
     const dir=i%2===0?1:-1
     g.save();g.translate(w*.5,h*.5);g.scale(dir,1);g.rotate(.28*(i%3-1))
     g.filter='contrast(1.48) saturate(1.34)'
     pic(A,-w*(.77+.033*(i%4)),-h*(.76+.07*(i%3)),1.68*w,1.95*h,g)
     g.restore()
     g.globalCompositeOperation=i===10||i===8?'multiply':'overlay';g.fillStyle=colors[i];g.fillRect(0,0,w,h)
     g.globalCompositeOperation='source-over';g.globalAlpha=i===10?.55:.32;g.fillRect(0,0,w,h)
     g.globalCompositeOperation='soft-light';g.globalAlpha=.34;pic(hero,0,0,w,h,g)
     g.globalCompositeOperation='screen';g.globalAlpha=.09;g.fillStyle=ink;g.fillRect(0,0,w,h)
     g.globalCompositeOperation='destination-in';g.globalAlpha=1;pic(fg,0,0,w,h,g)
     finish()
     break
   }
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
   g.globalCompositeOperation='source-in';g.setTransform(1,0,0,1,0,0)
   if(modern){
     // 开头只有一个窄字。先让动作穿过字腔，再逐格回到完整机位。
     const z=1.14+.68*Math.pow(1-t,2)
     pic(hero,-w*(z-1)*(.99-.4*t),-h*(z-1)*.49,w*z,h*z,g)
   }else pic(hero,-w*.17*t,-h*.085*t,w*(1+.28*t),h*(1+.28*t),g)
   if(modern){g.globalCompositeOperation='source-atop';g.fillStyle='#f3dcb938';g.fillRect(0,0,w,h)}
   finish()
   break}
 case 'stepsign':{
   if(modern){
     const j=diff(14)
     if(!j)break
     const widths=j<5?[.259,.384,.512,.384,.259]:j<9?[.902,.385,.515,.385,.902]:[.902,.767,.646,.767,.902]
     const blue=j<=4||j===8||j===11||j===14
     for(let row=0;row<5;row++){
       if(j<3&&Math.abs(row-2)>j-1)continue
       const W=widths[row]
       mask(()=>c.rect(.5*(1-W)*w,(.142+.146*row)*h,W*w,.132*h),()=>{
         pic(A)
         const red=!blue&&(j>=7||j===6&&row!==2||row===0||row===4)
         palette(red?'#d92b0b':'#727481',.94)
         shade(red?'#b75638':'#587982',red?.74:.52)
         fill(red?'#1d0206':'#030712',n('splitTone',0))
       })
     }
     break
   }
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
   if(modern){
     const d=t<.5?.253+.133*E.io2(clamp(t*2)):.389-.178*E.io2(clamp((t-.5)*2))
     const rad=d*size/.29
     if(k>=2)fill('#020103')
     mask(()=>c.arc(w*.5,h*.51,h*rad,0,tau),()=>{
       pic(A)
       palette('#e13a10',.98);shade('#ca341a',.65)
       const edge=c.createRadialGradient(w*.5,h*.51,h*rad*.41,w*.5,h*.51,h*rad)
       edge.addColorStop(0,'#23000800');edge.addColorStop(1,'#170008c9')
       c.fillStyle=edge;c.fillRect(0,0,w,h)
     })
     break
   }
   const R=(.22+size*.067)*(1+clamp((t-.34)*5)*3)
   if(k>=2)fill('#050507')
   oval(A,.5,.52,k>=2?.143*(1-.58*clamp((t-.5)*2)):R)
   mask(()=>c.arc(.5*w,.52*h,h*(k>=2?.143*(1-.58*clamp((t-.5)*2)):R),0,tau),()=>{shade('#ff5634',.9);palette('#df331c',.7)})
   break}
 case 'sideslide':{
   const W=[.21,.39,.58,1][diff(3)]
   reveal(A,0,0,W,1);reveal(A,1-W,0,W,1)
   break}
 case 'contactlcd':{
   shade('#392d34',.25)
   cameraBack(c,w,h,A,x,y,size)
   break}
 case 'keytitle':{
   if(modern){
     const j=diff(25)
     const drawKeys=()=>{
       fill('#130e1b',.18)
       keySlots(c,w,h,A,j,t,Math.round(n('leadKeys',0)))
       if(!text)return
       const {layer:g,finish}=print(c)
       const cap=.86*w,em=Math.min(.42*h,size*h)
       g.font=scoreFont(str('font','book'),em)
       const bw=Math.min(cap,g.measureText(text).width)
       const X=Math.max(.03*w+bw/2,Math.min(x,.97*w-bw/2))
       const Y=Math.max(.02*h+em*.5,Math.min(y,.98*h-em*.5))
       g.textAlign='center';g.textBaseline='middle';g.fillText(text,X,Y,cap)
       g.globalCompositeOperation='source-in'
       const inverse=boolParam(v,'invertType',false)
       if(inverse)g.filter='invert(100%)'
       pic(hero,0,0,w,h,g)
       if(inverse)g.filter='none'
       g.globalCompositeOperation='source-atop'
       g.fillStyle=ink;g.globalAlpha=clamp(n('inkMix',.82));g.fillRect(0,0,w,h)
       const rim=n('rim',0)*h
       if(rim>0)wrap(()=>{
         c.font=g.font;c.textAlign='center';c.textBaseline='middle'
         c.strokeStyle=str('rimColor','#190f1f');c.lineWidth=rim*2;c.lineJoin='round'
         c.strokeText(text,X,Y,cap)
       })
       wrap(()=>{c.shadowColor='#ffca83ce';c.shadowBlur=.009*h;finish()})
     }
     if(j<19)drawKeys()
     else if(j>19&&j<25){
       const stop=[.634,.497,.342,.235,.144][j-20]
       mask(()=>c.rect(0,0,w,h*stop),drawKeys)
     }
     break
   }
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
   if(modern){
     const step=diff(5)
     const tail=step<2?.637:step===2?.81:step===3?.90:1
     reveal(A,0,0,1,step===0?.34:step===1?.5:tail)
     break
   }
   const d0=diff(4)
   if(d0<=2){reveal(A,0,0,1,.33);reveal(A,0,.67,1,.33)}
   if(d0>2)reveal(A,0,.50,1,.50)
   if(d0===4)pic(A)
   break}
 case 'rays':{
   if(modern){
     const j=diff(17)
     const bar=j===0||j===12
     if(bar)boxFill(0,.339,1,.323)
     else reveal(A,0,.339,1,.323)
     if(j>=2)stripe(B,-.31,.103,.98,j===2||j===14)
     if(j>=4)stripe(D,.888,1.293,-.98,j===4||j===16)
     if(j>=6){
       if(j===6)boxFill(.406,0,.188,1)
       else reveal(B,.406,0,.188,1)
     }
     if(j>=8){
       if(j===8||j===10)boxFill(.206,.185,.587,.63)
       else {
         rect(A,.22*w,.204*h,.56*w,.595*h)
         if(j===9)boxFill(.22,.495,.56,.304)
       }
     }
     break
   }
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
 case 'palmtitle':{
   if(k){
     c.save();c.globalCompositeOperation='screen';c.globalAlpha=.66;pic();c.restore()
   }else shade('#281a27',.21)
   const slots=2*count
   for(let i=0;i<slots;i++){
     const gap=w/slots,sw=gap*(k?.295:.426)
     c.fillStyle='#050508'
     c.fillRect(gap*i,0,sw,h)
     for(const Y of [.004,.985]){
       c.beginPath();c.ellipse(gap*i+(gap+sw)/2,Y*h,(gap-sw)/2,.017*h,0,0,tau);c.fill()
     }
   }
   label(text,x,y,size*h,.59*w,ink)
   break}
 case 'palmgate':{
   fill('#080b12',.43)
   for(let j=0;j<2*count;j++)boxFill(j/(count*2),0,.27/count,1,'#030506')
   if(k)fill('#fff2c8',.24)
   break}
 case 'thinletter':{
   c.globalAlpha=modern?.98:.8
   label(text,x,y,size*h*(modern?1:.22),.45*w,ink)
   break}
 case 'thinbar':{
   fill('#050505');panel(hero,0,.5-size*.76,1,size*1.52)
   break}
 case 'lightwalk':{
   const step=diff(5)
   if(modern){
     if(step===1||step===2||step===3)mask(()=>c.rect((step-1)*w/3,0,w/3,h),()=>{
       c.globalCompositeOperation='screen';c.filter='brightness(1.37) saturate(1.12)'
       c.globalAlpha=.67;pic()
     })
     if(step===4)shade('#754732',.23)
     break
   }
   if(step===1||step===2||step===3)mask(()=>c.rect((step-1)*.34*w,.02*h,w*.33,h*.96),()=>fill('#fff5da',.52))
   if(step>=4)shade('#7e5a36',.28)
   break}
 case 'sparktiles':{
   const groups=[[4,10,13,16,23,26,29,35],[0,2,7,20,33,38,39],[6,9,11,14,18,24,28,31,36],[3,8,21,25,27,30,32,37],[1,5,12,15,17,19,22,34]]
   if(boolParam(v,'reverseTiles',false)){
     const j=diff(20)
     const kept=[4,7,10,13,16,17,18,23,26,29,35]
     if(j===20){pic(A);break}
     const edge=n('bevel',.003)
     // F106 至 F125 始终看得见第一幅完整海岸。只在十一格位置开下一处景。
     if(j<15||j===19)fill('#020203')
     if(j<15){
       // 五个起点在 F23、42、61、80、99 分别到达顶点。最早一组先炸开，
       // 后四组仍往上走。每格沿自身轨迹落定，取景始终来自同一张活动底片。
       const rockets=[.5,.31,.68,.20,.77]
       const scale=n('sparkSize',1), meanGap=(timing[12]??.59)-(timing[0]??.15)
       for(const [i,ids]of groups.entries()){
         const p=j-i*3
         const open=timing[3*i]??(.15+.11*i)
         const lead=open-Math.max(.008,meanGap/19)
         if(p<1){
           const u=clamp(t/Math.max(.001,lead)),launch=E.io2(u)
           const X=rockets[i],Y=1.008-.508*launch
           if(t<lead){
             const S=.0065*scale
             if(S>0)wrap(()=>{
               boxFill(X-S/2,Y-.009*scale,S,.018*scale,'#e7ddcf')
               reveal(hero,X-S*.44,Y-.008*scale,S*.88,.016*scale)
             })
           }else{
             const a=clamp((t-lead)/Math.max(.001,open-lead))
             const flight=E.io2(a)*.48+.60*(1-Math.pow(1-a,2))
             for(const id of ids){
               const x=X+((id%8+.5)/8-X)*flight
               const y=.5+((Math.floor(id/8)+.5)/5-.5)*flight
               const S=.007*scale
               if(S>0)wrap(()=>{
                 boxFill(x-S/2,y-.007*scale,S,.014*scale,'#fbe9d2')
                 reveal(hero,x-S*.43,y-.006*scale,S*.86,.012*scale)
               })
             }
           }
           continue
         }
         const next=timing[3*i+1]??open+.013
         const part=clamp((t-open)/Math.max(.002,next-open))
         const extent=p===1?(.055+.40*part)*Math.min(1.6,scale):p===2?.811:1
         for(const index of ids){
           const u=index%8,r=Math.floor(index/8)
           const drift=p===1?.08*(1-part):p===2?.023:0
           const C=u+.5+(u+.5-rockets[i]*8)*drift,R=r+.5+(r-2)*drift
           const l=Math.round(w*(C-extent/2)/8),y0=Math.round(h*(R-extent/2)/5)
           const W=Math.round(w*(C+extent/2)/8)-l,H=Math.round(h*(R+extent/2)/5)-y0
           mask(()=>c.rect(l,y0,W,H),()=>pic())
         }
       }
     }else if(j>=16){
       for(const [idx,id]of kept.entries()){
         if(j<19&&(idx*7%11)>[3,6,10][j-16])continue
         const l=(id%8)/8,T=Math.floor(id/8)/5
         if(j===19){reveal(A,l,T,.125,.2);continue}
         const widen=.24*(j-15)
         const q=idx%2===0?1:-1
         const L=l+.125*(q===1?0:1-widen)
         boxFill(L,T,.125*widen,.2,'#161217')
         reveal(A,L+edge,T+edge*w/h,.125*widen-edge*2,.2-2*edge*w/h)
       }
     }
     break
   }
   if(modern){
     const j=diff(20)
     fill('#020203')
     if(j>=20){pic(A);break}
     if(j>=15)pic()
     for(const [i,ids] of groups.entries())for(const id of ids){
       const phase=j-i*3,flip=j-15
       if(j===19&&i!==0&&![7,17,18].includes(id))continue
       if(phase<=0)continue
       const extent=phase===1?.20:phase===2?.81:1
       const col=id%8,row=Math.floor(id/8)
       const X=(col+.5-extent/2)/8,Y=(row+.5-extent/2)/5
       if(flip<0){reveal(hero,X,Y,.125*extent+.0006,.2*extent+.0006);continue}
       if(j===19){reveal(A,X,Y,.125,.2);continue}
       if((i+2)%5<=flip){
         const inset=.0045+.002*((i+row)%3)
         boxFill(X,Y,.125,.2,'#0d1119')
         reveal(A,X+inset,Y+inset*.58,.125-inset*2,.2-inset*1.16)
       }
     }
     break
   }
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
   if(modern){
     const reverse=boolParam(v,'rebuild',false)
     // 保留硬边折角，先聚拢在楼顶，回程先覆近景。白的那一格下一帧在同一位置换实景。
     const pieces=[
       [[.678,.482],[.733,.386],[.852,.405],[.902,.367],[.941,.409],[1,.397],[1,.899],[.817,.817],[.817,.571]],
       [[.292,.351],[.506,.351],[.518,.301],[.729,.344],[.785,.36],[.589,.463],[.524,.594],[.406,.589],[.406,.419],[.292,.419]],
       [[.154,.533],[.287,.497],[.423,.52],[.472,.563],[.55,.57],[.542,.629],[.338,.649],[.292,.59],[.154,.619]],
       [[0,.627],[.28,.627],[.28,.746],[.639,.746],[.639,1],[0,1]]
     ]
     const part=(points:number[][],light:boolean)=>mask(()=>{
       for(const [xx,yy] of points)c.lineTo(w*xx,h*yy)
       c.closePath()
     },()=>light?fill('#fff9eb'):pic(A))
     if(reverse){
       const s=diff(9)
       for(const [i,j] of [3,0,1,2].entries())if(s>=1+i*2)part(pieces[j],s===1+i*2)
       if(s>=9)pic(A)
     }else{
       const s=diff(12)
       if(s===1||s===3||s===5)part(pieces[(s-1)/2],true)
       if(s===7){fill('#060404');for(const points of pieces)part(points,true)}
       const ridge=[[0,1],[0,.923],[.265,.887],[.43,.855],[.468,.779],[.773,.897],[.91,.684],[1,.537],[1,1]]
       if(s>=9)part(ridge,s===9)
       if(s>=11)part([[.512,.66],[.646,.607],[.785,.62],[.872,.514],[.951,.5],[.795,.715]],s===11)
     }
     break
   }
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
   if(modern){
     const s=diff(6)
     if(s>=1)mask(()=>{
       c.moveTo(0,.64*h);c.lineTo(.6*w,.583*h);c.lineTo(w,.611*h);c.lineTo(w,h);c.lineTo(0,h);c.closePath()
     },()=>s===1?fill('#fffdf4'):pic(A))
     if(s>=3)mask(()=>{
       c.moveTo(0,0);c.lineTo(w,0);c.lineTo(w,.438*h);c.lineTo(.65*w,.447*h);c.lineTo(.61*w,.417*h);c.lineTo(.514*w,.436*h);c.lineTo(0,.409*h)
     },()=>s===3?fill('#f8fcff'):pic(A))
     if(s===5)boxFill(0,.448,1,.148,'#f2edf0')
     if(s>=6)pic(A)
     break
   }
   const z=diff(4)
   mask(()=>{c.moveTo(0,0);for(let i=0;i<=28;i++)c.lineTo(w*i/28,h*(.43+.047*Math.cos(i*.35)+.012*Math.sin(i*2)))
     c.lineTo(w,0);c.closePath()},()=>{if(z===0||z===2)fill('#fffdf3');else pic(A)})
   if(z===3)fill('#fff',.36)
   if(z===4)pic(A)
   break}
 case 'glide':{
   if(fg&&modern){
     wing(.343-.05*t,.162+.072*t,.157*size/.29,.53)
     wing(.592-.13*t,.252+.078*t,.336*size/.29,.49)
     break
   }
   if(fg){
     wing(.46,.225,.248*size/.29,.63)
     wing(.604-.022*t,.36,.605*size/.29,.54,'hue-rotate(16deg) brightness(1.36)')
   }
   break}
 case 'buildings':{
   if(modern){
     const [start,second,third,end]=timing.length===4?timing:[.27,.52,.74,.98]
     const v=clamp((t-start)/Math.max(.02,end-start))
     const edge=clamp(.31*v+.69*v*v)
     if(t>start)mask(()=>{
       const gutter=clamp((t-second)/Math.max(.02,third-second))
       const sky=clamp((t-third)/Math.max(.02,end-third))
       const path=w*(.29+.71*edge)
       c.lineTo(0,0);c.lineTo(w*sky,0);c.lineTo(w*sky,h*.365)
       c.lineTo(path-.008*w,.384*h);c.lineTo(path,.678*h)
       c.lineTo(gutter*w,h*.69);c.lineTo(gutter*w,h);c.lineTo(0,h)
       c.closePath()
     },()=>pic(A))
     break
   }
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
   if(boolParam(v,'train',false)){
     const j=diff(6)
     if(j===6&&!boolParam(v,'toCut',false))pic(A)
     else if(j>0){
       const l=[1,.961,.920,.866,.810,.745,.601][j]+n('nose',0)
       mask(()=>{
         c.moveTo(w*(l+.028),0)
         c.lineTo(w*l,.16*h)
         c.lineTo(w*l,.71*h)
         c.lineTo(w*(l+.063),h)
         c.lineTo(w,h);c.lineTo(w,0);c.closePath()
       },()=>pic(A))
     }
     break
   }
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
   if(modern){
     const j=diff(9)
     if(j&&text){
       const words=Array.from(text)
       const fixed=n('titleGap',0)
       const middle=Math.ceil(words.length/2)
       const nearest=words.map((a,i)=>a.trim()?-1:i).filter(i=>i>0&&i<words.length-1).sort((a,b)=>Math.abs(a-middle)-Math.abs(b-middle))[0]
       const split=fixed&&nearest?nearest:Math.max(1,middle)
       const H=Math.min(size*h,.49*h)
       const range=fixed?[x/w-fixed*.5,x/w+fixed*.5]:fg?subjectRange(fg,y/h,H/h,.13):null
       const shade=n('titleShade',0)
       if(shade>0)wrap(()=>{
         const g=c.createLinearGradient(0,y-H,0,y+H)
         g.addColorStop(0,'#140a0500');g.addColorStop(.5,'#140a05');g.addColorStop(1,'#140a0500')
         c.fillStyle=g;c.globalAlpha=shade;c.fillRect(0,y-H,w,2*H)
       })
       const draw=(s:string,X:number,W:number,anchor:CanvasTextAlign)=>{
         if(!s)return
         c.font=scoreFont(str('font','book'),H)
         c.textBaseline='middle';c.textAlign=anchor;c.fillStyle=ink
         c.shadowColor='#2b0a04ca';c.shadowBlur=.024*h;c.shadowOffsetY=.009*h
         c.fillText(s,X,y,W)
       }
       // 先量整条字带的覆盖范围，再让两个字组共享一个字号和基线。
       const X=x/w,margin=.051
       const from=range?Math.max(.17,Math.min(X-.014,range[0]+.008)):X
       const to=range?Math.min(.83,Math.max(X+.014,range[1]-.008)):X
       wrap(()=>{
         if(range&&words.length>=2&&to-from<.50){
           const left=words.slice(0,split).join('').trimEnd(),right=words.slice(split).join('').trimStart()
           if(fixed){
             // 侧身和抬手不能使版心游移。两侧只缩放一次，保留相同的字面比例。
             c.font=scoreFont(str('font','book'),H)
             const ratio=Math.min(1,w*(from-margin)/Math.max(1,c.measureText(left).width),w*(1-margin-to)/Math.max(1,c.measureText(right).width))
             c.scale(ratio,1)
             draw(left,from*w/ratio,w*(from-margin)/ratio,'right')
             draw(right,to*w/ratio,w*(1-margin-to)/ratio,'left')
           }else{
             draw(left,from*w,w*(from-margin),'right')
             draw(right,to*w,w*(1-margin-to),'left')
           }
         }else draw(text,Math.max(.46*w,Math.min(.54*w,x)),w*.86,'center')
       })
     }
     if(fg)pic(fg)
     const reach=n('trainReach',0)
     if(reach>0&&timing.length>1&&k>=2){
       // 车头靠近镜头时逐渐加速。按真实相位跟进，24 转 30 帧时两次显影之间仍在移动。
       const start=timing[1], p=clamp((t-start)/Math.max(.001,1-start))
       const l=1-reach*(.086+.914*p*(.75+.25*p))
       mask(()=>{
         c.moveTo(w*(l+.026),0)
         c.quadraticCurveTo(w*l,h*.105,w*l,h*.24)
         c.lineTo(w*l,h*.625)
         c.bezierCurveTo(w*l,h*.726,w*(l+.044),h*.779,w*(l+.051),h)
         c.lineTo(w,h);c.lineTo(w,0);c.closePath()
       },()=>pic(A))
     }else if(j>=2){
       const extent=[.06,.14,.25,.38,.53,.71,.88,1][j-2]
       mask(()=>c.rect(w*(1-extent),0,w*extent,h),()=>{
         for(let r=0;r<4;r++){
           c.globalAlpha=1/(r+1)
           const blur=(1-extent)*.011*r
           pic(A,-blur*w,0,w*(1+blur),h)
         }
       })
     }
     break
   }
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
 case 'nineviews':{
   // 第九格就是撤格后的连续主轨。素材较少时，空位回用邻格的另一段取景。
   const cards=[A,B,D,...images.slice(4)]
   const step=diff(12)
   fill('#fffbf6')
   for(let i=0;i<Math.min(step,9);i++){
     const p=i===8?hero:cards[i]??reels[(i+1)%4]
     const l=i%3/3,r=Math.floor(i/3)/3
     const gap=h*.0025
     const active=i===step-1&&step<10
     mask(()=>c.rect(l*w+gap,r*h+gap,w/3-2*gap,h/3-2*gap),()=>{
       const z=active?1+.037*Math.max(0,1-age*39):1
       pic(p,l*w+(1-z)*w/6,r*h+(1-z)*h/6,w*z/3,h*z/3)
     })
   }
   if(step>9){const side=[.333,.48,.686,.9][step-9];panel(hero,1-side,1-side,side,side)}
   break}
 case 'tilesnine':{
   fill('#fffafa',.986)
   const stop=diff(12)
   for(let j=0;j<Math.min(9,stop);j++)panel([A,B,D,B,D,A,D,A,hero][j],j%3/3,Math.floor(j/3)/3,1/3,1/3)
   if(stop>9){const edge=1/3+(stop-9)*2/9;panel(hero,1-edge,1-edge,edge,edge)}
   break}
 case 'chromagrid':{
   colorTiles(c,w,h,hero,diff(33),n('mono',.87),n('gridSpace',.0035),str('paper','#020204'),
     n('edgeTint',0),n('neutralWidth',.1),str('leftTone','#fa9639'),str('rightTone','#3ed3dd'))
   break}
 case 'walkreturn':{
   const j=diff(4)
   const total=Math.round(n('copies',3))
   const count=j===2?total:j===1||j===3?Math.max(1,Math.round(total/3)):0
   if(count){
     const gap=n('spacing',.014)*w,opacity=n('echoOpacity',.92)
     for(let i=count;i>0;i--)for(const side of [-1,1])wrap(()=>{
       c.globalAlpha*=fg?opacity:.30*opacity
       pic(fg??hero,gap*i*side)
     })
     if(fg)pic(fg)
   }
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
   if(boolParam(v,'multiPlate',false)){
     const cards=[hero,A,B,D,...images.slice(4).map((p,j)=>p??reels[j%4])]
     crossPrints(c,w,h,cards,diff(15),n('cardScale',1),n('burn',.88),str('paper','#020205'))
     break
   }
   fill('#050506')
   const s=diff(12)
   const boxes=[[.38,.19],[.5,.34],[.62,.46],[.75,.56],[.24,.28],[.1,.17],[.73,.11],[.61,.21],[.49,.32],[.35,.44],[.22,.55],[.09,.67]]
   for(const [i,[X,Y]] of boxes.slice(0,s).entries())panel(reels[i%4],X,Y,.235,.27)
   break}
 case 'holecity':{
   const extended=boolParam(v,'multiPlate',false)
   if(boolParam(v,'openArch',false)){
     const stage=diff(5)
     const target=[hero,A,B,D,extended?images[4]??A:A,extended?images[5]??B:B][stage]
     if(stage===5){pic(target);break}
     const rise=n('archLift',.1),cx=n('archX',.50)*w
     const W=w*(.256+stage*.085)
     const H=h*(.345+stage*.092)
     const top=h*(.39-stage*rise)
     const curve=()=>{
       c.moveTo(cx-W,h);c.lineTo(cx-W,top+H)
       c.ellipse(cx,top+H,W,H,0,Math.PI,2*Math.PI)
       c.lineTo(cx+W,h);c.closePath()
     }
     mask(curve,()=>stage===0?pic(hero,-.056*w,-.10*h,w*1.15,h*1.12):pic(target))
     wrap(()=>{
       c.beginPath();curve();c.strokeStyle='#b6a383';c.lineWidth=h*.012
       c.shadowBlur=.01*h;c.shadowColor='#271203';c.stroke()
     })
     break
   }
   if(modern){
     const stage=diff(5)
     const target=[A,B,D,A,B,D][stage]
     const radius=w*(.244+.025*stage)
     if(stage===5)pic(D)
     else mask(()=>{
       c.arc(.5*w,.67*h,radius,Math.PI,2*Math.PI)
       c.lineTo(.5*w+radius,h);c.lineTo(.5*w-radius,h);c.closePath()
     },()=>pic(target))
     break
   }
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
   const sx=target*w/Math.max(1,left+inkBox.actualBoundingBoxRight)
   const sy=Math.min(.92,size*target/start)*h/Math.max(1,top+inkBox.actualBoundingBoxDescent)
   // 字数和上下伸部不同，约束横纵两个缩放倍率的差，避免短地名被压扁。
   if(modern){
     const X=Math.min(sx,Math.sqrt(sx*sy)*1.09)
     const Y=Math.min(.88*h/Math.max(1,top+inkBox.actualBoundingBoxDescent),Math.max(X*.84,Math.min(sy,1.21*X)))
     g.scale(X,Y)
   }else g.scale(sx,sy)
   g.fillText(text,(left-inkBox.actualBoundingBoxRight)/2,(top-inkBox.actualBoundingBoxDescent)/2)
   g.setTransform(1,0,0,1,0,0);g.globalCompositeOperation='source-in'
   if(modern)pic(hero,-w*(.18-.16*t),-h*.07,w*1.2,h*1.2,g)
   else pic(hero,0,0,w,h,g)
   finish()
   break}
 case 'citylist':{
   fill('#040406')
   const words=text.split('/')
   if(modern){
     const stage=diff(2),zoom=.61+.126*stage+.25*t
     const cap=Math.min(zoom*h*size*.62,h*.74/(Math.max(1,words.length)*1.18))
     for(const [i,line] of words.entries())label(line,x,h*.5+(i-(words.length-1)*.5)*cap*1.18,cap,w*.69,stage===2?'#9cccdc':ink)
     break
   }
   c.globalAlpha=.82+.09*diff(2)+.08*Math.cos(32*t)
   for(const [i,line] of words.entries())label(line,x,h*(.5+(i-1)*(.06+.07*u)),size*h*(.276+u*.33+.04*diff(2)),w*(.24+.28*u),ink)
   break}
 case 'quaywalk':{
   drawItinerary(c,w,h,hero,images,a,v,k)
   break}
 case 'gateposts':{
   if(boolParam(v,'tripleGate',false)){drawItinerary(c,w,h,hero,images,a,v,diff(10));break}
   const s=diff(9)
   if(modern){
     if(s<4){
       for(let i=0;i<Math.min(s,3);i++)reveal(A,.066+i*.296,.082,.272,.84)
       if(fg)pic(fg,0,h*.19,w,h)
     }else{
       if(s===4)reveal(A,.041,.058,.918,.884)
       else if(s===5)fill('#fff5ef',.36)
       else if(s>6)pic(A)
       if(fg)pic(fg,w*.108,h*.19,w,h)
     }
     break
   }
   if(s>=1)for(let i=0;i<Math.min(s,3);i++)reveal(A,.065+i*.29,.09,.251,.82)
   if(s>=4)panel(A,.035,.16,.93,.71)
   if(s>=5){pic(A);if(s===5)fill('#fff',.45)}
   if(fg)pic(fg,0,h*.38,w,h)
   break}
 case 'gridexit':{
   if(boolParam(v,'toEdges',false)){drawItinerary(c,w,h,hero,images,a,v,diff(16));break}
   const j=diff(6)
   pic(A)
   const pos=[[1,0],[0,0],[2,1],[1,1],[2,0],[0,1]]
   for(const [i,[xx,yy]] of pos.entries())if(i>=j)reveal(hero,xx/3,yy/2,.32,.47)
   break}
 case 'windowrow':{
   if(boolParam(v,'oneAtATime',false)){
     const i=diff(5),W=w*n('columnWidth',.333)
     if(i>0&&i<4){
       const l=[0,0,(w-W)/2,w-W][i]
       mask(()=>c.roundRect(l,0,W,h,n('corner',.104)*h),()=>pic([A,A,B,D][i],l,0,W,h))
     }else if(i>=5)panel(D,.108,.245,.804,.556)
     break
   }
   const s=diff(6)
   if(s>=1)panel(A,0,0,.33,1)
   if(s>=2)panel(B,.67,0,.33,1)
   if(s>=3)panel(D,.34,0,.33,1)
   if(s>=4)panel(hero,.12,.22,.76,.56)
   if(s>=5)panel(A,.57,.15,.43,.71)
   if(s>=6)pic(D)
   break}
 case 'mirrorcut':{
   if(modern){
     shade('#241f21',.19)
     rearMirror(c,w,h,[A,B,D,B,A][diff(4)],t)
     break
   }
   const s=diff(4),W=w*.51,H=h*.66
   c.translate(w*.49,h*.52);c.rotate(-.055)
   c.fillStyle='#12171c';c.beginPath();c.roundRect(-W*.54,-H*.56,W*1.08,H*1.13,[W*.15,W*.18,W*.18,W*.12]);c.fill()
   mask(()=>c.roundRect(-W*.5,-H*.5,W,H,[W*.15,W*.18,W*.18,W*.12]),()=>pic([A,B,D,B,A][s],-W*.5,-H*.5,W,H))
   break}
 case 'nightshutters':{
   if(boolParam(v,'stepLights',false)){
     const stage=diff(14)
     const open=stage>=10?count:Math.max(1,Math.round((stage+1)*count/11))
     const W=.894*w/count
     const strength=n('lightPower',.65)
     for(let j=0;j<open;j++){
       const x=w*.053+W*j
       const order=Math.abs((j+.5)/count-.5)
       const inside=order<.14,ends=order>.315
       const lit=stage===14||stage===11&&inside||stage===12&&!inside&&!ends||stage===13&&ends
       mask(()=>c.roundRect(x,h*.032,W*.929,h*.939,W*.462),()=>{
         pic(A)
         shade('#112760',.79)
         if(lit){
           const g=c.createLinearGradient(0,0,0,h)
           g.addColorStop(0,str('lightColor','#74b2ff'));g.addColorStop(.622,'#9edeff')
           g.addColorStop(.65,'#efffff');g.addColorStop(.719,str('lightColor','#74b2ff'));g.addColorStop(1,'#3f82dc')
           c.globalCompositeOperation='screen'
           c.fillStyle=g;c.globalAlpha=strength;c.fillRect(x,0,W,h)
         }
       })
     }
     break
   }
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
   const heading=()=>{
     if(!text||s<3||s>=8)return
     wrap(()=>{
       const cap=.62*w,em=Math.min(.32*h,size*h)
       c.font=scoreFont(str('font','book'),em)
       c.textAlign='center';c.textBaseline='middle'
       const half=Math.min(cap,c.measureText(text).width)*.5
       const px=Math.max(.03*w+half,Math.min(.97*w-half,x))
       const py=Math.max(em*.53,Math.min(h-em*.53,y))
       c.shadowColor='#110806';c.shadowBlur=.013*h;c.shadowOffsetY=.005*h
       c.fillStyle=ink;c.fillText(text,px,py,cap)
     })
   }
   if(modern){
     const open=clamp((t-(timing[1]??.1))/Math.max(.02,(timing[2]??.29)-(timing[1]??.1)))
     const zoom=clamp((t-(timing[7]??.72))/Math.max(.02,.976-(timing[7]??.72)))
     shade('#2d2015',.09)
     workDesk(c,w,h,A,B,D,s,E.io2(open),E.io2(zoom),boolParam(v,'proofWhite',false))
     heading()
     break
   }
   c.save()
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
   c.restore();heading()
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
   // titleMask 的字号单位是画高比例。这里多乘一次 h 会只剩笔画的竖条。
   if(s){
     const shown=n0.length>1?n0.slice(0,s).join(' '):Array.from(text).slice(0,Math.ceil(Array.from(text).length*s/2)).join('')
     titleMask(shown,hero,'center',modern?(s===1?.42:.55):.49,h*.53,size*.99,modern?.004:.02)
   }
   break}
 case 'photostart':{
   const s=diff(11)
   if(modern&&boolParam(v,'multiPlate',false)){
     // 每一列对应一个独立时间线素材。首帧保留整张底片，列与列之间没有空轨。
     const sx=Math.max(0,s-7)
     const H=sx===0?h:h*([1,.57,.36,.19,n('closingHeight',.06)][sx]??.06)
     const plates=[A,images[4]??D,hero,D,B,images[5]??hero]
     const visible=[1,4,7,3,2,5]
     fill('#030304')
     mask(()=>c.rect(0,(h-H)/2,w,H),()=>{
       const z=n('figureScale',1),original=images[6]
       const match=()=>{c.translate(w*(1-z)*.5,h*(1-z));c.scale(z,z)}
       if(s<7){
         if(original)wrap(()=>{match();pic(original)})
         else pic()
       }
       for(let i=0;i<6;i++)if(s>=visible[i]){
         const l=Math.round(i*w/6),r=Math.round((i+1)*w/6)
         cell(plates[i],l,0,r-l,h)
       }
       if(s<7&&fg)wrap(()=>{
         match()
         if(s===6)subject('#fff')
         else pic(fg)
       })
     })
     break
   }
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
 case 'bandslice':{
   // 三帧取景只读当前镜头。左右题字位置固定，七级开幅与机位数无关。
   const H=clamp(size*1.8)
   fill('#000')
   reveal(hero,0,(1-H)/2,1,H)
   destinationTitle(1,n('placeSize',.20))
   break}
 case 'latitude':{
   const band=clamp(size*1.8)
   fill('#000')
   mask(()=>c.rect(0,h*(1-band)/2,w,h*band),()=>pic(reels[k%4]))
   destinationTitle(1,n('placeSize',.20))
   break}
 case 'cardfan':{
   if(boolParam(v,'fromLeft',false)){
     const stage=diff(5),W=n('cardWidth',.196),H=n('cardHeight',.7)
     for(let j=0;j<Math.min(3,1+Math.floor(stage/2));j++){
       const L=.5+(j-1)*(W+.05)-W*.5
       reveal(A,L,(1-H)/2,W,H)
       if(stage===2*j)wrap(()=>{
         c.globalAlpha*=n('glint',.68)
         boxFill(L,(1-H)/2,W,H,'#fffeef')
       })
     }
     break
   }
   if(modern){
     for(let j=0;j<=diff(2);j++){
       const center=[.50,.236,.764][j],r=.125
       reveal(A,center-r,.022,2*r,.956)
     }
     break
   }
   for(let j=0;j<=Math.min(2,diff(2));j++)reveal(A,.23+j*.202,0,.19,1)
   break}
 case 'flipout':{
   if(modern){
     const open=E.io2(clamp((t-(timing[0]??.1))/.14))
     const start=timing[1]??.64
     const dive=E.io2(clamp((t-start)/Math.max(.03,(timing[2]??.966)-start)))
     const z=1+(1/size-1)*dive
     const cx=w*.479,cy=h*.576
     wrap(()=>{
       c.translate(cx+(w*.5-cx)*dive,cy+(h*.5-cy)*dive)
       c.scale(z,z);c.translate(-cx,-cy)
       cameraBack(c,w,h,A,cx,cy,size,open,dive)
     })
     if(k===1&&age<.044)fill('#fff7ed',.36*(1-age/.044))
     break
   }
   if(!k)break
   const prog=clamp((t-(timing[1]??.6))/Math.max(.05,1-(timing[1]??.6)))
   const W=size+(1-size)*E.io2(prog),H=W*.81
   rect(A,w*(.39+.11*prog-W/2),h*(.62-.12*prog-H/2),w*W,h*H,h*.01)
   if(k===1)fill('#fff',.53)
   break}
 case 'titletake':{
   const s=diff(2)
   if(modern){
     shade('#241c17',.22)
     subject('#191421',undefined,.66)
     if(s!==1)projectedWord(text.split('/')[s===0?0:1]??text,hero,.523,1.57)
     break
   }
   if(s!==1)label(text.split('/')[s===0?0:1]??text,x,.46*h,size*h*1.9,w*.64,ink)
   break}
 case 'bodylines':{
   if(modern){
     wrap(()=>{c.globalAlpha=.91;pic(A)})
     subject('#161425',undefined,.64)
     const parts=text.split('/')
     const word=parts[Math.round(q*Math.max(0,parts.length-1))]
     if(word)projectedWord(word,A,.51,1.53)
     break
   }
   wrap(()=>{c.globalAlpha=.55;pic(A)})
   subject(undefined,A,.74)
   const parts=text.split('/')
   const which=Math.floor(q*Math.max(parts.length-1,1))
   if(parts[which])label(parts[which],x,.49*h,h*size*1.7,w*.63,ink)
   break}
 case 'bodywash':{
   if(modern){
     wrap(()=>{c.globalAlpha=.93;pic(A)})
     subject('#271824',undefined,.43)
     break
   }
   c.globalAlpha=.57;pic(A);c.globalAlpha=1;subject(undefined,A,.84)
   break}
 case 'quiettitle':{
   fill('#000');reveal(hero,0,1/9,1,7/9)
   if(!text.trim())break
   if(modern)wrap(()=>{
     const soft=c.createRadialGradient(x+.058*w,y,0,x+.092*w,y,w*.31)
     soft.addColorStop(0,'#160e0b5c');soft.addColorStop(1,'#11080900')
     c.fillStyle=soft;c.fillRect(0,h/9,w,h*7/9)
   })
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
       const row=line.slice(0,visible).join('')
       const radius=n('typeEdge',0)
       if(radius>0)wrap(()=>{
         c.lineJoin='round';c.lineWidth=px*radius*2
         c.strokeStyle=str('edgeInk','#271913')
         c.globalAlpha*=.61;c.strokeText(row,0,i*px*1.12)
       })
       c.fillText(row,0,i*px*1.12)
       visible-=line.length
     }
   })
   break}
 case 'bandfigure':{
   const from=n('open',.35),to=n('close',.78),height=Math.min(7/9,from+(to-from)*t)
   fill('#000');reveal(hero,0,(1-height)/2,1,height)
   if(fg)mask(()=>c.rect(0,h/9,w,h*7/9),()=>pic(fg,w*n('figureOffset',0)))
   break}
 case 'bodyview':{
   // 外景与轮廓不停，逐刀只接一条独立的内景，短素材无需预解码十一个并行的长窗口。
   if(fg)wrap(()=>{
     c.translate(w*n('figureOffset',0),0)
     if(boolParam(v,'plainFigure',false)||!images[0])pic(fg)
     else{
       subject('#10151e',undefined,n('backing',.35))
       subject(undefined,A,n('innerMix',.86))
     }
   })
   boxFill(0,0,1,1/9,'#000');boxFill(0,8/9,1,1/9,'#000')
   break}
 case 'latebody':{
   if(fg&&k<1)pic(fg)
   if(k){
     const shots=modern?[A,B,D,hero]:reels
     if(modern)subject('#100d15',undefined,.28)
     subject(undefined,shots[(k-1)%4],modern?.93:1)
   }
   boxFill(0,0,1,1/9,'#000');boxFill(0,8/9,1,1/9,'#000')
   break}
 case 'rimlight':{
   const b=diff(9),X=modern?x:x+.077*w,Y=modern?y:y-.09*h,R=h*size*.37
   if(modern){
     shade('#af673b',.15)
     const pulse=[1,.85,.4,.25,0,1,0,1,.5,0][b]
     const glow=(X:number,Y:number,r:number,a:number)=>wrap(()=>{
       c.globalCompositeOperation='screen'
       const g=c.createRadialGradient(X,Y,0,X,Y,r)
       g.addColorStop(0,'#fffce6');g.addColorStop(.32,'#ffc61fb9');g.addColorStop(1,'#ff4f0000')
       c.globalAlpha=a;c.fillStyle=g;c.fillRect(X-r,Y-r,r*2,r*2)
     })
     if(b===3)for(let j=0;j<17;j++)glow(X+Math.cos(2.25+j*.112)*R*3.63,Y+Math.sin(2.25+j*.112)*R*3.63,.024*h,.97)
     if(pulse)wrap(()=>{
       glow(X,Y,R*2.47,pulse)
       c.translate(X,Y);c.globalAlpha=pulse;c.rotate(.16*t)
       c.strokeStyle='#fff5b9';c.lineWidth=.014*h;c.lineCap='round'
       if(b===0||b===1||b===7)for(let i=0;i<16;i++){
         c.rotate(tau/16);c.beginPath();c.moveTo(0,R*.64);c.lineTo(0,R*(i%2?1.54:2.1));c.stroke()
       }
       c.beginPath();c.arc(0,0,R*(b===5?.92:.55),0,tau)
       c.fillStyle='#fff8cc'
       if(b===2||b===8)c.stroke();else c.fill()
     })
     break
   }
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
   if(modern){
     shade('#030317',.965)
     const r=h*size
     const spots=[[.245,.431],[.327,.425],[.398,.416],[.519,.399],[.592,.391],[.687,.376]]
     for(let i=0;i<=Math.min(5,b);i++){
       const [u,v]=spots[i]
       const x0=w*u,y0=h*v,R=i===b?.46*r:.36*r
       const halo=c.createRadialGradient(x0,y0,0,x0,y0,R)
       halo.addColorStop(0,'#ff62b3a9');halo.addColorStop(.59,'#ab72fd45');halo.addColorStop(1,'#320f8400')
       c.fillStyle=halo;c.fillRect(x0-R,y0-R,2*R,2*R)
       mask(()=>c.ellipse(x0,y0,r*.17,r*.265,-.14,0,tau),()=>pic(hero))
     }
     if(b===6){
       const rise=clamp(age*8)
       const H=r*(.26+rise*.62)
       mask(()=>{c.moveTo(0,h*.47-H);c.lineTo(w,h*.31-H);c.lineTo(w,h*.31+H);c.lineTo(0,h*.47+H)},()=>pic(hero))
     }
     break
   }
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
   const echo=str('echo','single')
   if(echo==='bookend'){
     if(k===1&&fg)pic(fg)
     else subject(k?'#f4ecdb':'#fff')
     break
   }
   if(echo==='handoff'){if(!k)subject('#fff');break}
   if(diff(3)===1)subject('#ffffff')
   if(diff(3)===2&&fg)pic(fg)
   break}
 case 'crosssign':{
   if(modern){
     c.translate(w*.475,h*.312);c.rotate(-.23)
     const H=h*size*.685,W=w*.291
     const color=c.createLinearGradient(0,-H/2,0,H/2)
     color.addColorStop(0,'#13766b');color.addColorStop(1,'#0c4841')
     c.fillStyle='#20272d';c.fillRect(-W*.4,0,w*.013,h*.83)
     c.fillStyle=color;edge();c.beginPath();c.roundRect(-W*.5,-H*.5,W,H,.012*h);c.fill()
     c.shadowColor='transparent';c.strokeStyle='#f8f7de';c.lineWidth=h*.0036
     c.beginPath();c.roundRect(-W*.481,-H*.441,.962*W,.882*H,.008*h);c.stroke()
     const parts=text.split('/'),word=parts[diff(2)%parts.length]
     c.font=effectFont(str('font','heavy'),H*.59)
     c.textAlign='center';c.textBaseline='middle';c.fillStyle=ink;c.fillText(word,0,0,W*.87)
     break
   }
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
   if(modern){
     towerSky(c,w,h,hero,z,age/Math.max(.01,1-(timing.at(-1)??.92)))
     break
   }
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
     if(modern){towerSky(c,w,h,hero,diff(3),0,true);return}
     pic(hero,-.04*w,-.076*h,1.52*w,1.52*h)
     shade(['#14253b','#48372a','#ecaa64','#c88a85'][diff(3)],.91)
   })
   break}
 case 'mouth':{
   if(modern){
     const i=diff(4),r=[.124,.19,.32,.58,.91][i]
     const v=1-i/4
     wrap(()=>{
       c.translate(w*.5+(x-w*.5)*v,h*.5+(y-h*.5)*v);c.rotate(-.075*v)
       rect([A,B,D,B,A][i],-.5*r*w,-.5*r*h,r*w,r*h,.006*h)
     })
     break
   }
   const i=diff(4),r=[.26,.42,.44,.78,.68][i]
   panel([A,B,D,B,D][i],.5+(x/w-.5)*(1-i/4)-r/2,.5+(y/h-.622)*(1-i/4)-r/2,r,r)
   break}
 case 'stacktrail':{
   const i=diff(5),W=size*1.04
   if(modern){
     for(let j=0;j<Math.min(3,i+1);j++){
       const X=.5+([0,-1,1][j])*(W+.012)
       panel([A,B,D][j],X-W*.5,0,W,1)
     }
     if(i>=3)panel(B,.5-W*.51,.085,W*1.02,.83)
     if(i>=4)panel(hero,.09,.241,.391,.539)
     if(i>=5)panel(A,.526,.162,.372,.692)
     break
   }
   for(let j=0;j<Math.min(3,i+1);j++)panel([A,B,D][j],.5-W*.5+[0,-.35,.35][j],.014,W,.972)
   if(i>=3)for(let j=0;j<i-2;j++)panel(reels[j],.25+j*.18,.22,.24,.58)
   break}
 case 'burstpost':{
   const i=diff(8)
   if(modern){
     const points=[[.06,.26],[.36,.19],[.52,.39],[.652,.111],[.23,.547],[.037,.604],[.72,.57],[.41,.46],[.493,.081],[.198,.145],[.31,.344],[.549,.655],[.709,.299],[.105,.424],[.405,.556],[.58,.318]]
     for(let j=0;j<Math.min(points.length,i*2);j++){
       const [l,b]=points[j],W=(j%4===3?.187:.23)
       wrap(()=>{c.shadowColor='#160e1066';c.shadowBlur=h*.012;c.fillStyle='#16161d';c.fillRect(l*w,b*h,W*w,W*h)})
       panel([A,D,B,hero][j%4],l,b,W,W)
     }
     if(i>=6){
       const scale=[.34,.53,.824][i-6]
       panel(A,.5-scale*.5,.5-scale*.5,scale,scale)
     }
     break
   }
   for(let j=0;j<Math.min(18,i*3);j++)panel(reels[(j+1)%4],((j*31+3)%83)/100,((j*17+41)%78)/100,.194,.204)
   if(i>6)panel(D,.24,.24,.52,.52)
   break}
 case 'phototurn':{
   const i=diff(8)
   if(modern&&boolParam(v,'multiPlate',false)){
     if(boolParam(v,'eightCards',false)){
       const shots=[B,images[4]??D,D,images[5]??B,images[6]??A,images[7]??hero,A,images[8]??B]
       // 左、上、宽、高均为画面占比。第七张在右边顶满，第八张压在左下，一直留到硬切。
       const slots=[
         [.022,.116,.315,.773,-.056],[.216,.387,.275,.64,.052],
         [.359,.195,.254,.62,-.046],[.5,.479,.29,.565,.039],
         [.668,.139,.232,.56,-.042],[.161,.035,.427,.823,.064],
         [.544,0,.456,1,-.037],[0,.193,.372,.807,.052]
       ]
       for(let j=0;j<i;j++){
         const [left,top,pw,ph,angle]=slots[j]
         const W=pw*w*n('cardWidth',.21)/.257,H=ph*h*n('cardHeight',.76)/.657
         wrap(()=>{
           c.translate(w*(left+pw*.5),h*(top+ph*.5));c.rotate(angle*n('lean',.25))
           cell(shots[j],-W/2,-H/2,W,H)
         })
       }
       break
     }
     if(i>=8){pic(A);break}
     const cards=[B,images[4]??D,D,images[5]??B,images[6]??A,images[7]??hero,A]
     const placed=[
       [.183,.457,1,.86,-.094],[.331,.585,.96,.83,.095],[.47,.45,1,1,-.05],
       [.596,.739,.93,.76,.089],[.797,.439,1.03,.87,-.064],[.274,.45,1.48,1.01,.088],
       [.50,.50,1.72,1.22,-.038]
     ]
     for(let j=0;j<Math.min(7,i);j++){
       const [px,py,a1,b1,r]=placed[j]
       const dive=j===6?E.io2(clamp((t-(timing[6]??.89))/Math.max(.01,(timing[7]??.98)-(timing[6]??.89)))):0
       const width=w*(a1*n('cardWidth',.21)*(1-dive)+dive)
       const height=h*(b1*n('cardHeight',.76)*(1-dive)+dive)
       wrap(()=>{
         c.translate(w*px,h*py);c.rotate(r*n('lean',.25)*(1-dive))
         edge();c.fillStyle='#1f1618';c.fillRect(-width/2,-height/2,width,height)
         c.shadowColor='transparent'
         cell(cards[j],-width/2,-height/2,width,height)
       })
     }
     break
   }
   if(modern){
     const strips=[A,B,D,hero]
     if(i>=7)pic(A)
     const turns=[-.06,-.139,.084,-.24,.225,.13,-.06]
     for(let j=0;j<Math.min(7,i);j++){
       if(i>=7&&j<(i===7?3:7))continue
       const f=[.49,.305,.708,.142,.874,.585,.394][j],g=[.49,.549,.471,.6,.465,.52,.45][j]
       const W=.202*w,H=.754*h
       wrap(()=>{
         c.translate(f*w,g*h);c.rotate(turns[j]*(1-.32*t));edge()
         c.fillStyle='#100e0f';c.fillRect(-W/2,-H/2,W,H);c.shadowColor='transparent'
         cell(strips[[0,1,2,3,0,2,1][j]],-W/2,-H/2,W,H)
       })
     }
     break
   }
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
   const seam=n('seam',0)
   if(seam>0){
     const top=timing[b-1]??0
     const span=(timing[b]??1)-top
     const fraction=clamp((t-top)/Math.max(.01,span))
     const stop=clamp((b+fraction)/6)
     const Y=h*(1-stop)
     // 新机位保持自己的景别，只有遮罩在移动；原片的短白闪缩成一道亮边。
     mask(()=>c.rect(0,Y,w,h-Y),()=>pic(A))
     if(stop>0&&stop<1)boxFill(0,1-stop-seam*.5,1,seam,'#fffce6')
     break
   }
   if(b<3){pic(A);panel(hero,0,0,1,1-b*.34)}
   else if(b===3)fill('#fff')
   else {pic(A);boxFill(0,.52+(b-4)*.48,1,.48)}
   break}
 case 'fallsduet':drawFalls(c,w,h,fg,images[0],v,t,timing);break
 case 'twinfall':{
   const r=diff(4),sep=[.35,.26,.21,.1,0][r]
   if(!fg)break
   if(modern){
     const gap=[.285,.24,.173,.075,0][r]*n('separation',.285)/.285
     if(r<=2&&boolParam(v,'mirrorPlate',true)){
       panel(hero,0,0,.5,1)
       wrap(()=>{c.translate(w,0);c.scale(-1,1);panel(hero,0,0,.5,1)})
     }
     if(r!==4)wrap(()=>{c.globalAlpha=r===3?.74:1;multiply(fg,.562-gap,.506,.991)})
     multiply(fg,.562+gap,.506,.991)
     break
   }
   if(r<4){panel(hero,0,0,.5,1);panel(hero,.5,0,.5,1)}
   for(const j of (r===4?[0]:[-1,1]))multiply(fg,.5+sep*j,.55,.94)
   break}
 case 'waterman':{
   if(fg){
     if(modern){
       const z=size*3.36*(1-.175*u)
       const scale=Math.max(z,.25)
       multiply(fg,.562+.022*t,1-.5*scale,scale)
     }else multiply(fg,.5+t*.04,.58,size*3.0)
   }
   break}
 case 'stationcall':{
   const stage=diff(4)
   if(modern){
     shade('#180f19',.355)
     if(stage>0){
       const parts=text.split('/')
       const word=parts[Math.min(stage-1,parts.length-1)]
       label(word,x,h*.47,size*h*1.59,w*.692,ink)
     }
     break
   }
   shade('#75411f',.48)
   if(stage)label(text.split('/')[stage-1]||text,x,y,size*h*1.9,.9*w)
   break}
 case 'stationcrowd':{
   const i=diff(8)
   if(modern){
     if(i===0)whipIn(hero,Math.max(0,1-3.9*t))
     shade('#2b1114',.165)
     const phrase=Array.from(text),split=Math.max(1,Math.floor(phrase.length*.5))
     const span=fg?subjectRange(fg,.421,size*1.38,.17):null
     const left=span?Math.min(.478,Math.max(.254,span[0]+.009)):.5
     const right=span?Math.max(.522,Math.min(.762,span[1]-.009)):.5
     const cap=Math.min(.417,size*1.7)*h
     if(phrase.length>=2)wrap(()=>{
       c.fillStyle=ink;c.font=effectFont(str('font','heavy'),cap)
       c.shadowColor='#19080995';c.shadowBlur=.017*h;c.shadowOffsetY=.005*h
       c.textBaseline='middle'
       const a0=phrase.slice(0,split).join('').trim(),b0=phrase.slice(split).join('').trim()
       const scale=Math.min((left-.042)*w/Math.max(1,c.measureText(a0).width),(1-right-.042)*w/Math.max(1,c.measureText(b0).width),1.82)
       c.scale(scale,1)
       c.textAlign='right';c.fillText(a0,left*w/scale,h*.411)
       c.textAlign='left';c.fillText(b0,right*w/scale,h*.411)
     })
     if(phrase.length===1)label(text,w*.237,h*.41,cap,.37*w,ink)
     if(i===1||i===3)subject('#fffcf6')
     else if(fg)pic(fg)
     if(i>=5){
       const X=[.71,.071,.633,.154][i-5],Y=[.088,.512,.587,.113][i-5]
       panel(A,X,Y,.216,.298)
     }
     break
   }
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
   if(boolParam(v,'holdWindow',false)){
     const W=n('windowWidth',.744),H=n('windowHeight',.497)
     const scale=[1,1,1.002,1.006][z]
     const X=.5-W*scale/2,Y=.5-H*scale/2
     if(z===0)boxFill(X,Y,W,H,'#fffbed')
     else panel(A,X,Y,W*scale,H*scale)
     break
   }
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
   if(modern){
     for(let side=0;side<2;side++){
       const word=text.split('/')[side]||text
       const X=w*(.137+side*.726),Y=h*.489,H=h*size*.362
       wrap(()=>{
         c.font=effectFont(str('font','heavy'),H)
         c.shadowBlur=.009*h;c.shadowColor='#2202009d'
         c.strokeStyle='#ffe9ccdc';c.lineWidth=.0036*h;c.textAlign='center';c.textBaseline='middle'
         c.strokeText(word,X,Y,w*.228);c.fillStyle=ink;c.fillText(word,X,Y,w*.228)
       })
     }
   }else for(let i=0;i<2;i++)label(text.split('/')[i]||text,w*(.165+i*.67),h*.47,h*size*.30,w*.265)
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
   if(modern){
     const H=W*(i===0?.93:1.031),cx=.5,cy=.535
     if(i===0)palette('#808080',.46)
     if(i<6){
       mask(()=>c.rect((cx-W*.5)*w,(cy-H*.5)*h,W*w,H*h),()=>{
         pic(A,(cx-W*.5)*w,(cy-H*.5)*h,W*w,H*h)
         if(i===0)palette('#7d7b78',.64)
         if(i===1||i===2){c.globalCompositeOperation='difference';fill('#fbefe6')}
         if(i===3)fill('#e6d6cb',.32)
         if(i===5)shade('#422f55',.31)
       })
     }
     break
   }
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
   if(modern){
     const hue=c.createLinearGradient(0,0,0,h)
     hue.addColorStop(0,'#052c38');hue.addColorStop(1,'#62100d')
     wrap(()=>{c.globalAlpha=clamp(.33+size*.66);c.globalCompositeOperation='multiply';c.fillStyle=hue;c.fillRect(0,0,w,h)})
     palette('#bc3821',size*.695)
     break
   }
   shade('#194956',.49)
   palette('#b54727',size*.94)
   shade('#3d140f',.44)
   break}
 case 'walkmark':{
   if(modern){
     shade('#34282d',.269)
     pedestrian(c,h,x,y,size)
     break
   }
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
   if(modern){
     zoom(hero,1.09)
     shade('#030408',.53)
     const r=Math.min(size*1.53,.511)
     mask(()=>c.arc(w*.5,h*.5,r*h,0,tau),()=>zoom(hero,1.02))
     break
   }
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
   if(fg)multiply(fg,modern?.608:.507,modern?.69:.62,modern?size*3.45:size*2.32)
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
   if(modern&&a==='spin'){
     c.translate(w*.5,h*.5)
     const phase=clamp(t*1.19)
     const angle=-5.65*size*(1-phase)**2
     for(let j=0;j<6;j++)wrap(()=>{
       const ang=angle-(1-phase)*size*j*.197
       const scale=1.02+Math.abs(Math.sin(ang))*Math.max(w/h,h/w)+.086*j*size
       c.rotate(ang);c.globalAlpha=1/(j+1)
       pic(hero,-w*scale*.5,-h*scale*.5,w*scale,h*scale)
     })
     break
   }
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
   const R=h*size*.85
   // 首帧的感光色分两档。紫蓝闪光在下一拍以前消退，后续格子不跟闪。
   const color=[1,-1,2,0,3,0,0,-1,1,-1,1,-1,2],gate=[1,3,5,6,7,9,11,13,15,17,19,21,23]
   const amount=modern?gate.filter(j=>j<=diff(24)).length:Math.round(q*spots.length)
   for(const [i,[dx,dy]] of spots.slice(0,amount).entries()){
     mask(()=>c.arc(w*(.5+dx*.198),h*(.5+dy*.30),R,0,tau),()=>{
       pic(A)
       if(modern&&diff(24)===gate[i]&&color[i])fill(color[i]>0?'#fc00fb':'#1000fb',color[i]===3?.23:.88)
       if(!modern&&i===amount-1&&age<.018)fill('#c92ba2',.36*(1-age/.018))
     })
   }
   break}
 case 'tintline':{
   if(modern){
     const j=diff(4)
     if(j){
       const depth=[0,.256,.544,.84,1][j]
       reveal(A,0,0,1,depth)
       if(j<4)boxFill(0,depth-.005,1,.005,'#e7cc97')
     }
     break
   }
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
   const face=str('signalFace','glare')
   if(a==='signal'&&face!=='glare'){shade('#301910',.27);trafficLight(c,h,x,y,size,ink,face,v);break}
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
 case 'out':if(boolParam(v,'toBlack',false))fill('#000',t);else fill('#06060a',.88*u);break
 case 'swap':case 'fadebody':case 'arrive':case 'ghost':{
   if(!fg)break
   if(a==='swap'){
     const z=n('subjectScale',1)
     c.translate(w*(1-z)*.5,h*(1-z)*.065);c.scale(z,z)
   }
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
    const slots=['img','img2','img3','matte']
    if(s==='holecity')slots.push('img4','img5')
    if(s==='nineviews'||s==='roadfilm')slots.push('img4','img5','img6','img7','img8')
    if(s==='photostart')slots.push('img4','img5','img6')
    if(s==='phototurn')slots.push('img4','img5','img6','img7','img8')
    const layers=slots.map(k=>{
      const token=strParam(v,k,'')
      return token?pictOf(tools.image(token)):null
    })
    c.save();c.setTransform(1,0,0,1,0,0)
    c.save()
    paint(c,work.width,work.height,hero,layers,s,v,clamp(timeOf(item)/Math.max(.001,item.duration??1.6)))
    c.restore()
    sideCaption(c,work.width,work.height,v)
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
