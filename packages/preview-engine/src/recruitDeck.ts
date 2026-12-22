import { lerpRect, rectPx, type DeckAt, type DeckState, type Rect } from './deckKit'
import { readLiveCue } from './fxLiveEdit'
import { C, R, Sel, T, sec, type Box } from './fxWgKit'
import { drawLiveDiagram } from './liveDiagram'
import { drawTopicGraphic } from './topicGraphic'
import { rgba } from './motionLib/kit'
import { numParam as num, strParam as str, type MotionValues } from './motionParams'
import { editorCaptionRange, isShortVideoPortrait } from './subtitleLayout'

export const RECRUIT_ART = { paper:'#15243D', ink:'#FFF4D5', accent:'#F2B857', panel:'#FFF1D3', cardInk:'#20283C', mark:'#984B3A', morph:.54 }
type Draw = (box:Box, zoom:number)=>void
type Canvas = CanvasRenderingContext2D
const eased=(x:number):number=>{const v=Math.min(1,Math.max(0,x));return v*v*(3-2*v)}

export const recruitParams = [
  T('beats','镜头编排',''), T('keyword','默认短标题',''),
  C('paper','幕底颜色',RECRUIT_ART.paper), C('ink','短标题颜色',RECRUIT_ART.ink), C('accent','短标题强调色',RECRUIT_ART.accent),
  C('panel','图卡底色',RECRUIT_ART.panel), C('cardInk','图卡正文色',RECRUIT_ART.cardInk), C('mark','图卡重点色',RECRUIT_ART.mark),
  sec(R('morphSec','镜头和图卡过渡','anim',.22,1.05,.02,RECRUIT_ART.morph)),
  sec(R('diagramSec','图解展开时长','anim',.4,2.9,.05,1.1)),
  R('diagramScale','图解字号','look',.72,1.20,.02,1),
  R('cameraPush','真人运镜幅度','anim',0,.14,.005,.07),
  R('radius','窗体圆角','look',.012,.075,.002,.033),
  R('fold','图卡展开位移','anim',0,1.3,.05,.88),
  R('softLight','幕底柔光强度','look',0,1,.05,.55),
  Sel('matFit','素材取景','look','cover',[['cover','铺满'],['contain','完整显示']])
]

export function recruitGeometry(state:DeckState,aspect:number){
  const short=isShortVideoPortrait(aspect)
  const tall=aspect<1.07
  const [top,bottom]=editorCaptionRange(aspect)
  const subBand:Rect=[0,top,1,bottom]
  const full:Rect=short?[.055,.119,.945,.556]:tall?[.092,.127,.908,.818]:[.300,.132,.700,.807]
  const inset:Rect=short?[.083,.143,.917,.551]:tall?[.106,.14,.894,.448]:[.069,.136,.448,.823]
  const sheet:Rect=short?[.077,bottom+.028,.923,.952]:tall?[.087,.482,.913,.832]:[.508,.175,.947,.813]
  const column:Rect=short?[.072,.042,.928,.101]:tall?[.085,.052,.915,.109]:[.124,.043,.876,.102]
  const opens=state==='title'||state==='pair'||state==='mat'
  return {host:opens?inset:full,full,mat:opens?sheet:undefined,column,subBand,chrome:[]}
}

function shape(g:Canvas,b:Box,radius:number,fill?:string){
  g.beginPath();g.roundRect(b.x,b.y,b.w,b.h,radius)
  if(fill){g.fillStyle=fill;g.fill()}
}
function heading(g:Canvas,b:Box,label:string,size:number,ink:string){
  g.font='790 '+size+'px "Noto Sans SC", sans-serif'
  g.fillStyle=ink;g.textAlign='center';g.textBaseline='middle'
  g.fillText(label,b.x+b.w/2,b.y+b.h/2,b.w*.90)
}

export function recruitSheet(slot:Box,hero:Box,k:number,aspect:number,m:number,fold:number):Box {
  const gap=m*.030
  const shift=(1-k)*m*.125*fold
  const x=aspect>=1.07 ? Math.max(slot.x,hero.x+hero.w+gap)+shift*.8 : slot.x
  const y=aspect<1.07 ? Math.max(slot.y,hero.y+hero.h+gap)+shift : slot.y
  return {x,y,w:Math.max(0,slot.x+slot.w-x),h:Math.max(0,slot.y+slot.h-y)}
}

export function paintRecruit(g:Canvas,W:number,H:number,t:number,duration:number,st:DeckAt,v:MotionValues,present:boolean,host:Draw,material:Draw):void{
  const art=RECRUIT_ART
  const paper=str(v,'paper',art.paper), ink=str(v,'ink',art.ink), accent=str(v,'accent',art.accent)
  const panel=str(v,'panel',art.panel), cardInk=str(v,'cardInk',art.cardInk), mark=str(v,'mark',art.mark)
  const cue=readLiveCue(st.beat?.arg,str(v,'keyword',''))
  const shapeState=cue.graphic||cue.demo?'title':st.to
  const a=W/H, short=isShortVideoPortrait(a)
  const geo=recruitGeometry(shapeState,a)
  const m=Math.min(W,H)
  const r=m*num(v,'radius',.033)
  const sec=Math.max(.12,num(v,'morphSec',art.morph))
  const lease=(Number.isFinite(st.next)?st.next:duration)-t
  const into=st.beat?.t===0 ? 1 : eased(st.age/sec)
  const out=eased(lease/sec)
  const k=Math.min(into,out)
  const showing=Boolean(cue.demo||cue.graphic||present)
  const slot=showing&&geo.mat ? rectPx(geo.mat,W,H) : null
  const hero=rectPx(lerpRect(geo.full,geo.host,slot?k:0),W,H)
  const zoom=1+num(v,'cameraPush',.07)*(.25+.18*Math.sin(t*.65)+.55*k)
  const tint=num(v,'softLight',.55)
  g.save()
  g.setTransform(1,0,0,1,0,0);g.globalAlpha=1
  g.fillStyle=paper;g.fillRect(0,0,W,H)
  if(tint>.001){
    const x=W*(.12+.03*Math.sin(t*.54)), y=H*.22
    const haze=g.createRadialGradient(x,y,0,x,y,Math.max(W,H)*.83)
    haze.addColorStop(0,rgba(ink,.17*tint));haze.addColorStop(1,rgba(ink,0))
    g.fillStyle=haze;g.fillRect(0,0,W,H)
  }
  g.save()
  const rim=m*.010
  shape(g,{x:hero.x-rim,y:hero.y-rim,w:hero.w+2*rim,h:hero.h+2*rim},r+rim,rgba(ink,.66))
  shape(g,hero,r);g.clip();host(hero,zoom);g.restore()
  if(cue.label&&!cue.graphic&&!cue.demo&&k>.02){
    const b=rectPx(geo.column,W,H)
    g.save();g.globalAlpha=k
    heading(g,{...b,y:b.y+(1-k)*m*.03},cue.label,m*(short?.040:.048),accent)
    g.restore()
  }
  if(slot&&k>.001){
    const box=recruitSheet(slot,hero,k,a,m,num(v,'fold',.88))
    if(box.w>=slot.w*.54&&box.h>=slot.h*.54){
      g.save()
      g.globalAlpha*=Math.min(1,k*1.7)
      shape(g,box,r,panel);g.clip()
      const p=eased((st.age-sec*.20)/Math.max(.1,num(v,'diagramSec',1.1)))
      const look={ink:cardInk,accent:mark,scale:num(v,'diagramScale',1),treatment:'paper' as const}
      if(cue.graphic)drawTopicGraphic(g,box,cue.label,cue.graphic,p,look)
      else if(cue.demo)drawLiveDiagram(g,box,cue.demo,cue.label,cue.points,p,{ink:cardInk,accent:mark,
        scale:look.scale,weight:1,node:1,trail:.53,treatment:'focus'})
      else material(box,1+.075*eased(st.age/2.2))
      g.restore()
    }
  }
  g.restore()
}
