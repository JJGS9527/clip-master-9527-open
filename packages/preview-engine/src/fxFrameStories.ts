import { COURT_OPEN, COURT_IN, COURT_OUT, COURT_END, FRAME_STORIES, VOW_OPEN, keyFrames } from '@kb/project-schema'
import type { EffectAssetDef } from './effects'
import type { Eb3Painter } from './fxEb3'
import { effectFont, effectFontOptions } from './effectFonts'
import { coverAt } from './fxAdHost'
import { P, clamp } from './motionLib/kit'
import { numParam, strParam, type MotionValues } from './motionParams'
import { pictOf, timeOf, type Box, type Ctx, type Pict } from './fxWgKit'
import { deskParams, paintDesk } from './fxStoryDesk'

const inPhase = (...is:string[])=>[{key:'phase',is}]
const nonblank = (key:string)=>({key,not:['']})
const wedding:[string,string][]=[['strips','四联开窗'],['rush','连拍插帧'],['dusk','漏光与远景'],['sign','片尾署名']]
const garden:[string,string][]=[['pond','水榭按列替换'],['tiles','九景合成一景'],['hall','长廊'],['lamp','悬灯'],['window','花窗'],['path','门径'],['checker','四角与中心'],['gate','月门退格']]
const strips=inPhase('strips'), sign=inPhase('sign'), dusk=inPhase('dusk')
const inkTitle=[...strips,nonblank('title')]
const sides=['left','right'].map(nonblank)
export const STORY_ASSETS:EffectAssetDef[] = FRAME_STORIES.map(s=>{
  const court=s.frames===363, promo=s.desk
  const flash=court?inPhase('tiles','hall','lamp','window','path','checker'):strips
  return { id:s.id, name:(promo?'节奏快切 · ':'精剪 · ')+s.name, category:promo?'eb3':'editor11',
    durationFrames:promo?s.frames:court?112:126,
    params:promo?deskParams(court):[
      P.pick('phase','镜头段落',court?'pond':'strips',court?garden:wedding),
      ...Array.from({length:court?10:3},(_,i)=>({
        ...P.image(i?'img'+(i+1):'img',court?(i===9?'合拢后的全景':i?'细节格 '+(i+1):'下一景 / 细节格 1'):'第 '+(i+2)+' 个竖窗'),
        when:court?(i?inPhase('tiles'):inPhase('pond','tiles','checker')):strips
      })),
      P.color('paper','底色','#000000'),
      {...P.num('zoom','实景放大倍率',1,1,2,.01),when:[{key:'phase',not:['sign']}]},
      {...P.num('gap',court?'格线宽度（画宽 1080）':'窗缝宽度（画宽 1080）',court?2:18,0,42,1,'px'),...(!court?{when:strips}:{})},
      {...P.num('flash','曝光强度',1,0,1.25,.01),when:flash},
      {...P.color('light','闪光颜色','#fffaf0'),when:[...flash,{key:'flash',not:[0]}]},
      ...court?[
        {...P.text('left','左侧题字','中国'),when:inPhase('pond')},
        {...P.text('right','右侧题字','园林'),when:inPhase('pond')},
        ...[P.color('titleInk','两侧字色','#fff9ee'),P.pick('face','题字字体','serif',effectFontOptions()),
          P.num('typeSize','题字字号（画宽 1080）',30,12,66,1,'px'),P.num('typeY','题字纵向偏移',0,-.28,.28,.01),
          P.num('typeAt','题字出现帧',32,10,54,1,'帧'),P.flag('flicker','退字时闪三次',true)
        ].map(p=>({...p,when:inPhase('pond'),whenAny:sides})),
        {...P.num('interval','三列换景间隔',4,1,12,1,'帧'),when:inPhase('pond')},
        {...P.num('exit','退格提前量',0,0,22,1,'帧'),when:inPhase('gate')}
      ]:[
        {...P.text('title','逐字片名','WEDDING DAY'),when:strips},
        ...[P.color('titleInk','标题字色','#ffbb07'),P.pick('face','片名字体','unbounded',effectFontOptions()),
          P.num('typeSize','标题字号（画宽 1080）',76,20,150,1,'px'),P.num('typeY','片名纵向偏移',0,-.36,.36,.01),
          P.num('typeAt','开始打字帧',60,12,70,1,'帧'),P.num('typeSpan','打字用时',49,14,54,1,'帧')
        ].map(p=>({...p,when:inkTitle})),
        {...P.num('shut','合幕用时',22.84,6,45,.01,'帧'),when:strips},
        {...P.num('burn','胶片漏光强度',1,0,1.5,.01),when:dusk},
        {...P.color('burnInk','漏光颜色','#ffb77a'),when:[...dusk,{key:'burn',not:[0]}]},
        {...P.num('fade','远景淡出时长',16,3,38,1,'帧'),when:dusk},
        ...[P.text('monogram','字标','W'),P.text('brand','署名','WEDDING FILMS'),P.text('credit','署名小字','THE GOLDEN HOUR')].map(p=>({...p,when:sign})),
        ...[P.pick('signFace','署名字体','poppins',effectFontOptions()),P.color('signInk','署名颜色','#ffffff'),
          P.num('signScale','署名大小',1,.45,1.45,.01),P.num('signY','署名上下偏移',0,-.25,.25,.01),
          P.num('reveal','署名展开用时',46,20,62,1,'帧')].map(p=>({...p,when:sign,whenAny:['monogram','brand','credit'].map(nonblank)}))
      ]
    ]}
})

function clip(c:Ctx,x:number,y:number,w:number,h:number) {
  c.beginPath(); c.rect(x,y,w,h); c.clip()
}
function paint(c:Ctx, w:number, h:number, court:boolean, v:MotionValues, time:number, pic:(i:number)=>Pict|null){
  const n=(k:string,d:number)=>numParam(v,k,d), s=(k:string,d:string)=>strParam(v,k,d)
  const phase=s('phase',court?'pond':'strips'), k=w/1080
  const lengths:Record<string,number>={strips:126,dusk:91,sign:88,pond:112,tiles:79,hall:44,lamp:13,window:13,path:28,checker:29,gate:45}
  const f=Math.floor(time*(lengths[phase]||1)+.00001)
  const paper=s('paper','#000000'), zoom=n('zoom',1)
  const fill=(x:number,y:number,a:number,b:number,color:string,opacity=1)=>{
    c.save();c.fillStyle=color;c.globalAlpha*=clamp(opacity);c.fillRect(x,y,a,b);c.restore()
  }
  fill(0,0,w,h,paper)
  const H=Math.min(h,w*9/16), Y=(h-H)/2
  const show=(i:number,x=0,y=Y,a=w,b=H)=>{
    const p=pic(i)??pic(0)
    if(p)coverAt(c,p.img,p.iw,p.ih,x,y,a,b,.5,.5,zoom)
  }
  const light=(opacity:number)=>fill(0,Y,w,H,s('light','#fffaf0'),opacity*n('flash',1))
  c.textBaseline='middle';c.textAlign='center'
  const gap=n('gap',court?2:18)*k
  if(court){
    const cells=Array.from({length:9},(_,i)=>({i,x:i%3*w/3,y:Y+Math.floor(i/3)*H/3}))
    for(const {i,x,y} of cells){
      if(phase==='pond'&&f<COURT_OPEN[i] || phase==='gate'&&f+318+n('exit',0)>=COURT_END[i])continue
      c.save()
      clip(c,x+gap/2,y+gap/2,w/3-gap,H/3-gap)
      if(phase==='pond')show(f>=66+(i%3)*n('interval',4)?1:0)
      else if(phase==='tiles'){
        const frame=f+112
        if(frame<COURT_IN[i])show(0)
        else if(frame<COURT_OUT[i])show(i+1,x,y,w/3,H/3)
        else {show(10);if(i===4&&frame<=169)light(frame===169?.08:.88)}
      }else if(phase==='checker'&&i%2===0){show(1);if(f<2)light(f?.18:.7)}
      else {
        show(0)
        const flash=phase==='hall'?[.055,.115][f-42]:phase==='lamp'?[.042][f]:
          phase==='window'||phase==='path'?[.21,.19][f]??(f===12&&phase==='window'?.08:0):0
        if(flash)light(flash)
      }
      c.restore()
    }
    if(phase==='pond'&&f>=n('typeAt',32)&&f<63&&(v.flicker===false||f<57||f%2===0)){
      c.font=effectFont(s('face','serif'),n('typeSize',30)*k)
      c.fillStyle=s('titleInk','#fff9ee')
      for(const [i,t] of [s('left','中国'),s('right','园林')].entries())c.fillText(t,w*(i?5:1)/6,h/2+H*n('typeY',0),w*.293)
    }
  } else if(phase==='strips'){
    const a=(w-4.6*gap)/4, t=clamp((126-f)/n('shut',22.84))
    for(const [i,at] of VOW_OPEN.entries())if(f>=at){
      const x=gap*.8+i*(a+gap), height=H*.95
      c.save();clip(c,x,h/2-height*t/2,a,Math.max(2*k,height*t))
      show(i,x,h/2-height/2,a,height)
      if(f===at)light(.91)
      c.restore()
    }
    const title=s('title','WEDDING DAY'), keys=keyFrames(title)
    const count=keys.filter(a=>f>=Math.round(n('typeAt',60)+(a-60)*n('typeSpan',49)/49)).length
    if(count){
      c.font=effectFont(s('face','unbounded'),n('typeSize',76)*k);c.fillStyle=s('titleInk','#ffbb07')
      let j=0
      const part=Array.from(title).filter(ch=>/\s/.test(ch)?j<count:++j<=count).join('')
      const size=c.measureText(title).width, scale=Math.min(1,w*.82/Math.max(1,size))
      c.save();c.translate(w/2,h/2+n('typeY',0)*H);c.scale(scale,1);c.textAlign='left'
      c.fillText(part,-size/2,0);c.restore()
    }
  } else if(phase==='sign'){
    const t=f*46/n('reveal',46), ink=s('signInk','#fff'), face=s('signFace','poppins')
    const a=k*n('signScale',1)
    c.save();c.translate(w/2,h/2+h*n('signY',0));c.scale(a,a)
    c.globalAlpha*=clamp((85-f)/11);c.strokeStyle=c.fillStyle=ink
    c.font=effectFont(face,210)
    const monogram=s('monogram','W'),brand=s('brand','WEDDING FILMS'),credit=s('credit','THE GOLDEN HOUR')
    const mid=brand||credit?-218:0
    c.save();c.setLineDash([Math.max(.01,(t-3)*58),1700]);c.lineWidth=1.35
    c.strokeText(monogram,mid,0,204);c.restore()
    c.save();clip(c,-350,116-242*clamp((t-25)/10),700,260);c.fillText(monogram,mid,0,204);c.restore()
    c.save();c.translate(monogram?119:0,0);clip(c,-201,-110,406*clamp((t-28)/16),220)
    c.font=effectFont(face,50);c.fillText(brand,0,credit?-18:0,395)
    c.font=effectFont('light',26);c.fillText(Array.from(credit).join(' '),0,brand?35:0,394);c.restore();c.restore()
  } else {
    const d=w*.425
    show(0,0,(h-d)/2,w,d)
    if(phase==='dusk'){
      if(f<7){
        fill(0,0,w,h,paper,1)
        c.save();clip(c,0,(h-d)/2,w,d)
        const x=w*(.95-f*.14)
        const g=c.createRadialGradient(x,h*.5,0,x,h*.5,w*.79)
        g.addColorStop(0,'#fff9e8');g.addColorStop(.42,s('burnInk','#ffb77a'));g.addColorStop(1,'#210e08')
        c.globalAlpha*=clamp(([.92,.83,.67,.18,.105,.02,0][f])*n('burn',1))
        c.fillStyle=g;c.fillRect(0,0,w,h);c.restore()
      }else fill(0,0,w,h,paper,1-(90-f)/n('fade',16))
    }
  }
}

export function storyPainters(layer:(src:HTMLCanvasElement|null,box:Box)=>Pict|null):Record<string,Eb3Painter>{
  return Object.fromEntries(FRAME_STORIES.map(style=>{
    const painter:Eb3Painter=(work,c,box,item,v,tools)=>{
      const main=layer(tools.snapshot('story-'+style.id,work),box)
      if(!main)return
      const tick=item.frameSec||1/25
      const progress=Math.floor(timeOf(item)/tick+.00001)/Math.max(1,Math.round((item.duration||1)/tick))
      const get=(i:number)=>{
        if(!i)return main
        const path=strParam(v,i===1?'img':'img'+i,'')
        return path?pictOf(tools.image(path)):null
      }
      c.save();c.setTransform(1,0,0,1,0,0)
      if(style.desk)paintDesk(c,work.width,work.height,main,style.frames===363,v,progress)
      else paint(c,work.width,work.height,style.frames===363,v,progress,get)
      c.restore()
    }
    return [style.id,painter]
  }))
}

export function storyThumb(c:Ctx,id:string,w:number,h:number){
  const s=FRAME_STORIES.find(st=>st.id===id)
  if(!s)return false
  const canvas=document.createElement('canvas')
  canvas.width=320;canvas.height=180
  const ctx=canvas.getContext('2d')!
  const img=(i:number)=>{
    ctx.fillStyle=['#39483d','#b48542','#8d4634','#405245'][i%4];ctx.fillRect(0,0,320,180)
    ctx.fillStyle='#fbe1a5';ctx.beginPath();ctx.arc(160,82,44-i*2,0,Math.PI*2);ctx.fill()
    ctx.fillStyle='#1e302c';ctx.beginPath();ctx.moveTo(0,140);ctx.lineTo(130,101+i*2);ctx.lineTo(235,141);ctx.lineTo(320,89);ctx.lineTo(320,180);ctx.lineTo(0,180);ctx.fill()
    return pictOf(canvas)!
  }
  c.save()
  if(s.desk)paintDesk(c,w,h,img(0),s.frames===363,{},.4)
  else paint(c,w,h,s.frames===363,s.frames===363?{phase:'tiles',gap:7}:{},.89,img)
  c.restore()
  return true
}
