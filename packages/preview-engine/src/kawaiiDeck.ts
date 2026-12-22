import { paintIllustratedElement } from './illustratedDeckElements'
import { rectPx, type DeckAt, type DeckState, type Rect } from './deckKit'
import { readLiveCue } from './fxLiveEdit'
import { C, R, Sel, T, sec, type Box } from './fxWgKit'
import { drawTopicGraphic } from './topicGraphic'
import { liveCurvePrefix, liveDiagramLayout, type LiveDiagram } from './liveDiagram'
import { P, motion, rgba } from './motionLib/kit'
import { numParam as num, strParam as str, type MotionValues } from './motionParams'
import { editorCaptionRange, isShortVideoPortrait } from './subtitleLayout'

export type KawaiiStyle = 'soda' | 'jelly'
export const KAWAII_ART = {
  soda: { paper: '#69DDD1', accent: '#F15171', ink: '#203351', ink2: '#FFE180', milk: '#FFF8DF', morph: .56 },
  jelly: { paper: '#CFB3F8', accent: '#D84087', ink: '#392150', ink2: '#FFAC6C', milk: '#FFF1E5', morph: .66 }
} as const

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D
type Draw = (b: Box, scale: number) => void
type Paint = { paper:string; accent:string; ink:string; ink2:string; milk:string }
const unit = (p: number):number => Math.max(0, Math.min(1,p))
const smooth = (p: number):number => {const k=unit(p);return k*k*(3-2*k)}
const bounce = (p: number, lift: number):number => {const k=unit(p);return 1-(1-k)**3+lift*Math.sin(k*Math.PI)*(1-k)}
const faceFont = '"Noto Sans SC", sans-serif'

export function kawaiiParams(kind: KawaiiStyle) {
  const art = KAWAII_ART[kind]
  return [
    T('beats','镜头编排',''), T('keyword','默认关键词',''),
    C('paper','底色',art.paper), C('ink','字与表情颜色',art.ink), C('ink2','装饰辅色',art.ink2),
    C('accent','活动元素颜色',art.accent), C('milk','画格与标签底色',art.milk),
    sec(R('morphSec','场景进出时长','anim',.24,1.26,.02,art.morph)),
    R('cameraZoom','真人镜头位移幅度','anim',0,.13,.005,.055),
    R('matPush','素材内推进幅度','anim',0,.25,.01,.13),
    R('curve','画框圆角','look',.015,.09,.002,.043),
    R('sticker','彩色装饰尺寸','look',0,1.45,.05,1),
    { ...R('bounce','装饰回弹幅度','anim',0,.68,.02,.33), when:[{key:'sticker',not:[0]}] },
    R('density','背景印花强度','look',0,1,.05,.57),
    R('typeScale','标签与图解字号','look',.72,1.26,.01,1),
    sec(R('diagramSec','图解展开时长','anim',.48,3,.04,1.32)),
    Sel('matFit','素材取景','look','cover',[['cover','铺满'],['contain','完整显示']])
  ]
}

export function kawaiiGeometry(kind: KawaiiStyle, state: DeckState, aspect: number,nativeReading=false) {
  const tall = aspect < 1.08, short = isShortVideoPortrait(aspect)
  const [top,bottom] = editorCaptionRange(aspect)
  const subBand: Rect = [0,top,1,bottom]
  const host: Rect = kind === 'soda'
    ? (short ? [.065,.098,.935,.548] : tall ? [.068,.11,.932,.575] : [.049,.143,.592,.810])
    : (short ? [.070,.143,.930,.554] : tall ? [.097,.153,.903,.818] : [.137,.144,.863,.815])
  const data: Rect = kind === 'soda'
    ? (short ? [.075,bottom+.026,.925,.951] : tall ? [.09,.611,.91,.839] : [.634,.177,.945,.807])
    : host
  const column: Rect = kind === 'soda'
    ? (short ? [.111,.034,.889,.089] : tall ? [.109,.037,.891,.102] : data)
    : (short ? [.097,.058,.904,.125] : tall ? [.108,.063,.892,.131] : [.214,.036,.786,.121])
  if(nativeReading&&short&&(state==='mat'||state==='pair'||state==='title')){
    const small:Rect=kind==='soda'?[.071,bottom+.03,.445,.935]:[.56,bottom+.035,.93,.932]
    return {host:small,mat:host,data:host,column,subBand,chrome:[]}
  }
  return { host, mat: state === 'mat' || state === 'pair' || state === 'title' ? data : undefined, data, column, subBand, chrome: [] }
}

function round(g: Ctx,b: Box,r: number,color?: string):void {
  g.beginPath()
  g.roundRect(b.x,b.y,b.w,b.h,r)
  if(color) {g.fillStyle=color;g.fill()}
}

function fit(g: Ctx, text: string, x: number,y: number,w: number,size: number,ink: string, weight=820):void {
  g.font=weight+' '+size+'px '+faceFont
  const actual=g.measureText(text).width
  g.font=weight+' '+Math.max(5,size*Math.min(1,w/Math.max(1,actual)))+'px '+faceFont
  g.fillStyle=ink
  g.textAlign='center'
  g.textBaseline='middle'
  g.fillText(text,x,y,w)
}

function dot(g: Ctx,x: number,y: number,r: number,c: string):void {
  g.beginPath();g.arc(x,y,Math.max(.01,r),0,Math.PI*2);g.fillStyle=c;g.fill()
}

function sparkle(g: Ctx,x: number,y: number,r: number,c: string, angle: number):void {
  g.save();g.translate(x,y);g.rotate(angle)
  g.beginPath();g.moveTo(0,-r);g.quadraticCurveTo(r*.19,-r*.19,r,0)
  g.quadraticCurveTo(r*.18,r*.19,0,r);g.quadraticCurveTo(-r*.19,r*.14,-r,0)
  g.quadraticCurveTo(-r*.18,-r*.18,0,-r);g.fillStyle=c;g.fill()
  g.restore()
}

export function kawaiiStamp(g: Ctx, x:number, y:number, scale:number, time:number, art:Paint, kind:KawaiiStyle, flex:number):void {
  if(scale<.3) return
  const p = time*(kind==='soda' ? 5.1 : 3.5)
  g.save()
  g.translate(x,y+Math.sin(p*.78)*scale*.10*flex)
  g.rotate(Math.sin(p*.62)*.25*flex)
  g.scale(scale*(1+Math.sin(p)*.11*flex),scale*(1-Math.sin(p)*.11*flex))
  g.lineJoin='round'
  g.lineCap='round'
  g.beginPath()
  if(kind==='soda'){
    g.moveTo(-.97,.13);g.bezierCurveTo(-.83,-.66,-.08,-.91,.66,-.57)
    g.bezierCurveTo(1.16,-.32,1.13,.29,.65,.66);g.bezierCurveTo(.12,1.04,-.76,.74,-.97,.13)
  }else{
    g.moveTo(-.93,.46);g.bezierCurveTo(-1.08,.10,-.86,-.28,-.39,-.48)
    g.bezierCurveTo(-.10,-1.03,.43,-.83,.57,-.37);g.bezierCurveTo(1.13,-.06,1.04,.62,.57,.76)
    g.bezierCurveTo(.14,.90,-.56,.91,-.93,.46)
  }
  g.closePath()
  g.strokeStyle=art.milk;g.lineWidth=.23;g.stroke()
  g.fillStyle=art.ink2;g.fill()
  g.strokeStyle=rgba(art.milk,.76);g.lineWidth=.105;g.beginPath()
  g.moveTo(-.63,-.15);g.quadraticCurveTo(-.34,-.55,.02,-.47);g.stroke()
  dot(g,-.48,.29,.11,rgba(art.accent,.55));dot(g,.48,.29,.11,rgba(art.accent,.55))
  const blink=1-.88*Math.max(0,Math.cos(p*.26))**35
  g.fillStyle=art.ink
  for(const eye of [-.25,.25]){
    g.beginPath();g.ellipse(eye,.12,.062,.094*blink,0,0,Math.PI*2);g.fill()
  }
  g.strokeStyle=art.ink;g.lineWidth=.054;g.beginPath();g.moveTo(-.085,.25);g.quadraticCurveTo(0,.41,.085,.25);g.stroke()
  g.restore()
}

function stageBackground(g: Ctx,W:number,H:number,art:Paint,kind:KawaiiStyle,s:number,t:number):void {
  g.fillStyle=art.paper;g.fillRect(0,0,W,H)
  if(s<=.001)return
  const m=Math.min(W,H)
  if(kind==='soda'){
    const step=m*.092
    const d=t*step*.12%step
    for(let j=0,y=0;y<H+step;j++,y+=step)for(let x=(j%2)*step*.5-d;x<W+step;x+=step)dot(g,x,y,m*.008,rgba(art.milk,.64*s))
    g.fillStyle=rgba(art.milk,.28*s)
    g.beginPath();g.moveTo(0,H*.84);g.bezierCurveTo(W*.24,H*.53,W*.55,H*1.09,W,H*.73);g.lineTo(W,H);g.lineTo(0,H);g.fill()
  }else{
    const gradients:[number,number,number,string][]=[
      [.02,.36,.39,art.accent],[.97,.23,.28,art.ink2],[.93,.92,.47,art.accent],[.15,1.0,.40,art.ink2]
    ]
    for(const [x,y,r,c] of gradients){
      const cx=W*x+Math.sin(t*.57+x)*m*.03,cy=H*y
      const color=g.createRadialGradient(cx,cy,m*r*.16,cx,cy,m*r)
      color.addColorStop(0,rgba(c,s*.51));color.addColorStop(1,rgba(c,0))
      g.fillStyle=color;g.fillRect(cx-m*r,cy-m*r,m*r*2,m*r*2)
    }
  }
}

function graph(g: Ctx,b: Box,kind: KawaiiStyle,demo:LiveDiagram,title:string,labels:string[],art:Paint,p:number,scale:number,density:number):void {
  const m=Math.min(b.w,b.h)
  g.save();round(g,b,0);g.clip()
  fit(g,title,b.x+b.w*.5,b.y+b.h*.152,b.w*.87,m*(kind==='soda'?.15:.172)*scale,art.ink)
  if (kind==='soda' && demo!=='loop') {
    const count=labels.length
    // In a phone-sized square aperture two comparison labels fit on
    // consecutive rows. Keep the original facing pair on wide boards.
    const cols=demo==='compare'&&count===2&&b.w/b.h>=1.3?2:count>3?2:1
    const rows=Math.ceil(count/cols)
    const rowHeight=Math.min(b.h*(rows===2?.246:.2),b.h*.60/rows)
    const slotWidth=b.w*.88/cols
    labels.forEach((text,i)=>{
      const q=unit((p*1.37-i*.36/Math.max(1,count-1))/.89)
      if(q<=0)return
      const r=Math.floor(i/cols)
      const slip=(1-bounce(q,.34))*b.w*.12
      const x=b.x+b.w*.06+(i%cols)*slotWidth+slip*(i%2?-1:1)
      const y=b.y+b.h*(rows===2?.307:.317)+r*(rowHeight+b.h*(rows===2?.054:.029))
      const plate={x,y,w:slotWidth-b.w*.016,h:rowHeight}
      g.save();g.globalAlpha*=smooth(q*2.1)
      round(g,plate,rowHeight*.44,i%2===0?rgba(art.ink2,.72):rgba(art.paper,.59))
      const center = x+plate.w*.5
      fit(g,text,center,y+rowHeight*.52,plate.w*.85,Math.min(rowHeight*.49,m*.103)*scale,art.ink,760)
      g.restore()
    })
  } else {
    const thin=b.w/b.h<1.25
    const place={x:b.x+b.w*.058,y:b.y+b.h*.30,w:b.w*.884,h:b.h*.67}
    // Long fan labels need their own share of the portrait aperture.
    // Keep the original graph and make room after each node.
    const reserve=thin&&demo==='fan'&&labels.some(t=>Array.from(t).length>4)
    const layout=liveDiagramLayout(reserve?{...place,w:place.w*.77}:place,demo,labels.length,thin)
    const width=Math.max(2,m*.018)
    g.lineCap='round';g.lineJoin='round';g.lineWidth=width
    for(const link of layout.links){
      const q=unit((p-link.start)/Math.max(.001,link.end-link.start))
      if(q<=0)continue
      const [a,c,d,z]=liveCurvePrefix(link.curve,q)
      g.beginPath();g.moveTo(...a);g.bezierCurveTo(...c,...d,...z)
      g.strokeStyle=art.accent;g.stroke()
      if(q<1)dot(g,z[0],z[1],width*.8,art.ink2)
    }
    for(const [i,n] of layout.nodes.entries()){
      const k=smooth((p+.12-n.at)/.18)
      if(k<=0)continue
      const [x,y]=n.point
      g.save();g.globalAlpha*=k
      const s=m*.034*(.62+k*.38)
      if(density>.01)sparkle(g,x,y,s*1.13,art.ink2,Math.PI*.06)
      dot(g,x,y,s*.71,art.accent)
      const span=reserve?Math.max(n.span,place.x+place.w-x-s*1.8):n.span
      const shift=n.align==='left'?span*.52+s:0
      fit(g,labels[i],x+shift,n.textY,span,m*.076*scale,art.ink,720)
      g.restore()
    }
  }
  g.restore()
}

function jellyPath(g: Ctx,b: Box,p:number,t:number):void {
  const r=Math.hypot(b.w,b.h)*.90
  const lumps=[[.27,.77,.0],[.76,.45,.10],[.50,.14,.16]]
  g.beginPath()
  for(const [x,y,delay] of lumps){
    const u=unit((p-delay)/(1-delay))
    if(u<=0)continue
    const cx=b.x+b.w*(x+.025*Math.sin(p*Math.PI)*Math.cos(t*4+x))
    const cy=b.y+b.h*(y+.03*Math.sin(p*Math.PI)*Math.sin(t*3+y))
    g.moveTo(cx+r*u,cy)
    g.ellipse(cx,cy,r*u,r*u*(.89+.10*u),0,0,Math.PI*2)
  }
}

export function kawaiiInsertVisibility(st: DeckAt, remaining: number, morph: number, paired: boolean, next?: DeckState): number {
  // mat 与 pair 在竖屏共用同一个素材窗。只有离开这一串配图时，才让讲述人回到主窗。
  const insert = (state?: DeckState) => state === 'mat' || state === 'pair'
  const chain = paired && insert(st.to)
  const start = st.beat?.t === 0 || (chain && insert(st.prev?.state)) ? 1 : smooth(st.age / morph)
  const end = chain && insert(next) ? 1 : smooth(remaining / morph)
  return Math.min(start, end)
}

export const kawaiiLensZoom = (age: number, push: number) => 1 + push * smooth(age / 2.4)

/** Use existing candy artwork for literal objects or a conversational
 * action. The soda mascot remains a reaction, not a permanent badge. */
export function sodaStampFor(text:string,visual:boolean,material:boolean) {
  if(/相机|拍摄|拍下来|照片|镜头|定格|侧面看|俯视|仰视|取景|慢放/.test(text))return 'film-camera'
  if(/灯泡|灯光|台灯|点亮|光源|照亮|亮起/.test(text))return 'lightbulb-kid'
  if(/手腕|手掌|手上|手指|握住|挥手|动手|手一/.test(text))return 'hand-wave'
  if(/方向|方向角|指针|角度|量角|罗盘|转动|旋转|转一|朝向|小针|垂直|平行/.test(text))return 'soft-compass'
  if(/什么|为什么|哪一|[？?]|谁|几种|怎么/.test(text))return 'chat-bubble'
  if(/音乐|音高|声音|音符|旋律/.test(text))return 'music-note'
  if(/香蕉/.test(text))return 'banana-slip'
  if(/太阳|星光|天空|亮点|闪光|发光|光斑|亮光|光线|光束|反光/.test(text))return 'wobbly-star'
  if(/湖|海|水|波纹|倒影|浪花|气体|气泡|液体/.test(text))return 'soda-bubbles'
  if(visual||/拼接|组合|结构|拆开|分解|对比|一半/.test(text))return 'jigsaw-hug'
  if(material)return 'round-pushpin'
  return ''
}

export function paintKawaii(g: Ctx,W:number,H:number,t:number,duration:number,st:DeckAt,v:MotionValues,
  material:boolean,drawHost:Draw,drawMaterial:Draw,kind:KawaiiStyle,next?:DeckState):void {
  const def=KAWAII_ART[kind]
  const art={paper:str(v,'paper',def.paper),accent:str(v,'accent',def.accent),ink:str(v,'ink',def.ink),
    ink2:str(v,'ink2',def.ink2),milk:str(v,'milk',def.milk)}
  const cue=readLiveCue(st.beat?.arg,str(v,'keyword',''))
  const geometry=kawaiiGeometry(kind,st.to,W/H)
  const host=rectPx(geometry.host,W,H)
  const split=v.nativeReading===true && isShortVideoPortrait(W/H) && !!(material||cue.demo||cue.graphic)
  const area=split?host:rectPx(geometry.data,W,H)
  const column=rectPx(geometry.column,W,H)
  const short=isShortVideoPortrait(W/H), compact=W/H<1.08
  const morph=Math.max(.15,num(v,'morphSec',def.morph))
  const hold=(Number.isFinite(st.next)?st.next:duration)-t
  const visible=kawaiiInsertVisibility(st,hold,morph,split&&material,next)
  const m=Math.min(W,H)
  const skin=num(v,'density',.57)
  const flex=num(v,'bounce',.33)
  const sticker=num(v,'sticker',1)
  const type=num(v,'typeScale',1)
  const radius=m*num(v,'curve',.043)
  const camera=1+num(v,'cameraZoom',.055)*(.42+.24*Math.sin(t*1.4)+.56*visible)
  const lens=kawaiiLensZoom(st.age,num(v,'matPush',.13))
  const demo=cue.demo
  const visual=demo || cue.graphic
  // Keep the native sticker as the speaker for a second, time-aligned fact.
  // A cue with no second fact uses its label here just once.
  const reading=v.nativeReading===true&&short
  const mark=reading&&kind==='soda'?sodaStampFor([cue.label,...cue.points,cue.summary].join(' '),!!visual,material):''
  const badge=(x:number,y:number,r:number)=>{
    if(!mark)return kawaiiStamp(g,x,y,r,t,art,kind,flex)
    if(r<.3)return
    const side=Math.min(m*.273,r*2.51)
    paintIllustratedElement(g,'cartoon',mark,{x:x-side/2,y:y-side/2,w:side,h:side},t,
      {ink:art.ink,accent:art.ink2,paper:art.milk,rate:.78+flex*.55,strength:1,detail:.92})
  }
  const extra=reading&&!split&&!material&&!visual?(cue.points[0]||cue.label):''
  const revealed=smooth((st.age-.26*morph)/Math.max(.20,num(v,'diagramSec',1.32)))
  const render=(b: Box):void => {
    if(cue.graphic) drawTopicGraphic(g,b,cue.label,cue.graphic,revealed,{ink:art.ink,accent:art.accent,scale:type,treatment:'candy'})
    else if(demo) graph(g,b,kind,demo,cue.label,cue.points,art,revealed,type,skin)
  }
  g.save();g.setTransform(1,0,0,1,0,0);g.globalAlpha=1
  stageBackground(g,W,H,art,kind,skin,t)
  const hoop=m*(kind==='soda'?.016:.020)
  const rim={x:host.x-hoop,y:host.y-hoop,w:host.w+hoop*2,h:host.h+hoop*2}
  g.save()
  g.shadowColor=rgba(art.ink,.19);g.shadowBlur=m*.024;g.shadowOffsetY=m*.008
  round(g,rim,radius+hoop,art.milk);g.restore()
  g.save();round(g,host,radius);g.clip()
  if(!split || visible<.999 || kind==='jelly')drawHost(host,camera)
  if(kind==='jelly'&&(material||visual)&&visible>.001){
    if(visible<.985){
      jellyPath(g,host,Math.min(1,visible*1.11),st.age)
      g.fillStyle=art.accent;g.fill()
      jellyPath(g,host,Math.min(1,visible*1.045),st.age)
      g.fillStyle=art.ink2;g.fill()
    }
    jellyPath(g,host,visible,st.age);g.clip()
    if(visual){
      g.fillStyle=art.milk;g.fillRect(host.x,host.y,host.w,host.h)
      render(host)
    }else drawMaterial(host,lens)
  }
  g.restore()
  if(kind==='soda'){
    if(!split)round(g,area,radius,rgba(art.milk,.70))
    if((visual||material)&&visible>.001){
      const slide=(1-bounce(visible,flex*.48))*m*.20
      const b={...area,x:area.x+(compact?0:slide),y:area.y+(compact?slide:slide*.48)}
      g.save()
      round(g,area,radius);g.clip()
      g.globalAlpha*=smooth(visible*1.42)
      if(visual)render(b)
      else{
        const pad=m*.013
        const hasTitle=!!cue.label&&!split
        const h=hasTitle ? area.h*.17 : 0
        const image={x:b.x+pad,y:b.y+pad,w:b.w-pad*2,h:b.h-pad*2-h}
        g.save();round(g,image,Math.max(m*.008,radius-pad));g.clip()
        drawMaterial(image,lens);g.restore()
        if(hasTitle)fit(g,cue.label,b.x+b.w*.5,b.y+b.h-h*.46,b.w*.84,Math.min(h*.62,m*.040)*type,art.ink)
      }
      g.restore()
    }else if(!split){
      const width=sticker*m*(reading?.084:compact?.061:.083)
      const cy=area.y+area.h*(cue.label&&!compact?.40:.52)
      badge(area.x+area.w*(extra?.207:.50),cy,width)
      if(cue.label&&visible>.001&&!compact)fit(g,cue.label,area.x+area.w*.5,area.y+area.h*.72,area.w*.88,m*.061*type,art.ink)
    }
  }
  if(split&&visible>.001){
    const face=rectPx(kawaiiGeometry(kind,'pair',W/H,true).host,W,H)
    const small={...face,y:face.y+(1-bounce(visible,flex*.32))*m*.07}
    g.save()
    g.globalAlpha*=smooth(visible)
    round(g,{x:small.x-hoop*.6,y:small.y-hoop*.6,w:small.w+hoop*1.2,h:small.h+hoop*1.2},radius,art.milk)
    g.save()
    round(g,small,radius*.9)
    g.clip()
    drawHost(small,1.012)
    g.restore()
    const center=W*(kind==='soda'?.70:.296)
    const line=visual?cue.summary||cue.label:cue.points[0]||cue.label
    if(sticker>.001)badge(center,H*.788,m*.054*sticker)
    if(line){
      const rows=line.length>8?[line.slice(0,Math.ceil(line.length/2)),line.slice(Math.ceil(line.length/2))]:[line]
      rows.forEach((l,i)=>fit(g,l,center,H*(.885+.032*(i-(rows.length-1)/2)),W*.41,m*.048*type,art.ink))
    }
    g.restore()
  }
  if(extra&&visible>.001){
    const rows=extra.length>8?[extra.slice(0,Math.ceil(extra.length/2)),extra.slice(Math.ceil(extra.length/2))]:[extra]
    g.save()
    g.globalAlpha*=smooth(visible)
    rows.forEach((line,i)=>fit(g,line,W*(kind==='soda'?.62:.34),H*(.822+.047*(i-(rows.length-1)/2)),W*.49,m*.068*type,art.ink))
    g.restore()
  }
  const below=extra||(reading&&split&&!visual?(cue.points[0]||cue.label):'')
  if(cue.label && below!==cue.label && !visual && visible>.001 && (kind==='jelly' || (compact&&!material)||split)){
    const box={...column,y:column.y+(1-visible)*m*.03}
    g.save();g.globalAlpha*=smooth(visible*2)
    round(g,box,box.h*.47,art.milk)
    fit(g,cue.label,box.x+box.w*.5,box.y+box.h*.50,box.w*.89,m*(short?.046:.049)*type,art.ink)
    g.restore()
  }
  if(sticker>.001) {
    const r=sticker*m*(short?.039:.043)
    if(kind==='soda'){
      sparkle(g,compact?W*.045:W*.09,H*(compact?.066:.075),r*.81,art.accent,t*.45)
      sparkle(g,W*(compact?.947:.921),H*(compact?.076:.084),r*.58,art.ink2,-t*.31)
      if(!compact)kawaiiStamp(g,W*.802,H*.103,r*.81,t+.22,art,kind,flex)
    }else{
      if(short&&!split){
        // Use the space below the captions for a reaction at each spoken change.
        const y=geometry.subBand[3]+.018
        g.save()
        g.beginPath();g.rect(0,H*y,W,H*(1-y));g.clip()
        const reaction=Math.sin(visible*Math.PI)*flex
        g.beginPath()
        g.ellipse(W*(.23+.048*Math.sin(t*1.51)),H*.986,W*.48,H*(.135+reaction*.028),-.16,0,Math.PI*2)
        g.fillStyle=rgba(art.ink2,skin*.34);g.fill()
        g.beginPath()
        g.ellipse(W*.79,H*1.006,W*.39,H*(.112+reaction*.032),-.34,0,Math.PI*2)
        g.fillStyle=rgba(art.accent,skin*.22);g.fill()
        const atX=W*(extra?.793+.018*Math.sin(t*1.25):.60+.058*Math.sin(t*1.25)-reaction*.12)
        const atY=H*(.845-reaction*.14)
        kawaiiStamp(g,atX,atY,r*2.75,t,art,kind,flex)
        if(!extra)sparkle(g,atX-r*3.70,atY+r*.34,r*.94,art.milk,t*.33)
        sparkle(g,atX+r*2.70,atY-r*1.83,r*.60,art.accent,-t*.32)
        g.restore()
      }else if(!split) kawaiiStamp(g,W*.889,H*.833,r,t,art,kind,flex)
      sparkle(g,W*(short?.052:.081),H*(short?.094:.173),r*.68,art.accent,t*.32)
      sparkle(g,W*(short?.937:.918),H*(short?.115:.293),r*.43,art.ink2,-t*.36)
    }
  }
  g.restore()
}

export const KAWAII_MOTIONS = (['soda','jelly'] as const).map(kind=>{
  const spec=KAWAII_ART[kind]
  return motion({
    id:'eb1-kawaii-'+kind, name:kind==='soda'?'汽水果片贴纸':'果冻表情贴纸',
    cat:'eb1', sec:2.6, build:.28, note:'单独使用的卡哇伊贴纸，适合从边缘回应一句原话。颜色、回弹和尺寸可以调整。',
    params:[P.color('fill','贴纸颜色',spec.ink2),P.color('rim','贴纸白边',spec.milk),P.color('ink','表情颜色',spec.ink),
      P.color('cheek','腮红颜色',spec.accent),P.num('shapeSize','贴纸大小',.30,.13,.47,.01),
      P.num('flex','呼吸和回弹',.38,0,.8,.02,'倍','anim'),P.num('entry','入场时长',.28,.12,.8,.02,'秒','anim')],
    draw(m){
      const p=bounce(m.t/Math.max(.12,m.n('entry')),m.n('flex'))
      kawaiiStamp(m.c,m.w*.50,m.h*(.51+.19*(1-p)),Math.min(m.w,m.h)*m.n('shapeSize')*p,m.t,
        {...spec,ink2:m.s('fill'),milk:m.s('rim'),ink:m.s('ink'),accent:m.s('cheek')},kind,m.n('flex'))
    }
  })
})
