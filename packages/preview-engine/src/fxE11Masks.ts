import { E11_MASKS, e11Effect, type E11Mask } from '@kb/project-schema'
import { sceneTone, developLayer } from './fxE11Palette'
import { coverAt } from './fxAdHost'
import { effectFont, effectFontOptions } from './effectFonts'
import type { EffectAssetDef } from './effects'
import type { Eb3Painter } from './fxEb3'
import { pictOf, timeOf, type Ctx, type Pict, type Box } from './fxWgKit'
import { clamp, E, P } from './motionLib/kit'
import { boolParam, numParam, strParam, type MotionValues } from './motionParams'

const pace = (s:E11Mask) => s.mode==='arrival' ? .86 : s.mode==='fixed' ? .35 : .91
export const MASK_ASSETS: EffectAssetDef[] = E11_MASKS.map(s => {
  const m=s.mode, page=m==='folio', echo=m==='echoes'
  const label={when:[{key:'text',not:['']}]}
  const only=(...is:string[])=>({when:[{key:'look',is}]})
  return {
    id:e11Effect(m), name:s.name, category:'editor11', durationFrames:48,
    params:[
      sceneTone(),
      P.pick('look','段落动作','1',s.actions.map((a,i):[string,string]=>[String(i+1),a])),
      ...(m==='meridian' ? [] : [P.image('img',echo?'早相位透明视频':page?'第一张印片':'第二场景视频')]),
      ...(s.matte ? [P.image('matte','同步透明前景')] : []),
      ...(page||echo ? [P.image('img2',echo?'中相位透明视频':'第二张印片')] : []),
      ...(page ? [P.image('img3','末张印片'),P.num('width','印片宽度／画宽',.346,.2,.52,.002),
        P.num('tilt','散页倾角',8,0,23,1,'°'),P.num('border','纸边／画高',.012,0,.05,.001),
        P.num('shade','投影浓度',.54,0,1,.01),P.num('delay','印片错开／镜长',.14,.02,.22,.01)] : []),
      ...(m==='stationpass' ? [P.text('text','报站短题','河岸'),
        {...P.pick('font','站名字体','heavy',effectFontOptions()),...label},
        {...P.num('size','站名字号／画高',.23,.04,.39,.01),...label},
        {...P.num('x','站名中心横坐标',.5,.14,.86,.01),...label},
        {...P.num('y','站名中心纵坐标',.34,.16,.66,.01),...label},
        {...P.num('spacing','站名分隔／画宽',.2,0,.38,.01),...label},
        {...P.num('shade','文字投影浓度',.9,0,1,.01),...label}] : []),
      ...(m==='counter' ? [P.num('split','分界占比',.5,.24,.76,.01),
        {...P.num('tilt','斜边倾角',18,-35,35,1,'°'), ...only('3')}] : []),
      ...(m==='counter'||m==='pearl' ? [P.num('rim','边线／画高',.005,0,.03,.001)] : []),
      ...(m==='keys'||m==='meridian' ? [P.num('count','分区数量',m==='keys'?9:6,3,18,1),
        P.num('delay','错开总长／镜长',.32,.01,.6,.01)] : []),
      ...(m==='keys' ? [P.num('round','琴键圆角／键宽',.48,0,.5,.01),P.num('edge','键头亮边／画高',.008,0,.04,.001)] : []),
      ...(m==='pearl' ? [P.num('cx','圆心横坐标',.5,.15,.85,.01),P.num('cy','圆心纵坐标',.48,.15,.85,.01),
        {...P.num('count','小圆数量',9,3,21,1),...only('1','3')},{...P.num('spread','散布半径／画高',.54,.15,1.1,.01),...only('1','3')}] : []),
      ...(m==='arrival' ? [P.num('lead','人物提前量／镜长',.32,.05,.62,.01),
        P.num('travel','人物滑入距离／画宽',.16,0,.6,.01)] : []),
      ...(echo ? [P.num('travel','重影间距／画宽',.18,.05,.34,.01),P.num('opacity','重影透明度',.83,.1,1,.01)] : []),
      ...(m==='inside' ? [P.flag('fadeStart','入镜从人物原色渐起',true),P.flag('fadeEnd','出镜收回人物原色',true),P.num('opacity','映入强度',.94,.1,1,.01),P.num('shade','外景压暗',.23,0,.69,.01)] : []),
      ...(m==='meridian' ? [P.flag('restore','末拍恢复实景',false),P.color('blue','晨色','#1565bd'),P.color('gold','晚色','#ff902a'),P.num('opacity','时段色浓度',.61,.1,1,.01)] : []),
      ...(['keys','counter','pearl','folio','stationpass'].includes(m) ? [
        {...P.color('ink',page?'印纸颜色':m==='stationpass'?'站名颜色':'边线颜色',s.ink),...(m==='stationpass'?label:{})}] : []),
      P.num('finish','动作完成位置／镜长',pace(s),.22,1,.01)
    ]
  }
})

// 只测字带内的前景，不依赖上一帧。拖动、离线导出、逐帧预览得出同样的排版。
let occupancy: CanvasRenderingContext2D | null | undefined
export function subjectRange(fg:Pict,y:number,height:number,minCoverage=0,aspect=16/9){
  // 采样画布与合成使用同一画幅。竖屏压进横屏后会裁掉上下部分，标题就会按错误的肩线避让。
  const rows=Math.min(360,Math.max(32,Math.round(128/aspect)))
  if(!occupancy){
    const q=document.createElement('canvas')
    q.width=128; q.height=rows
    occupancy=q.getContext('2d',{willReadFrequently:true})
  }
  const g=occupancy
  if(!g)return null
  if(g.canvas.height!==rows)g.canvas.height=rows
  g.clearRect(0,0,128,rows)
  coverAt(g,fg.img,fg.iw,fg.ih,0,0,128,rows,.5,.5)
  const top=Math.max(0,Math.floor((y-height*.58)*rows)),bottom=Math.min(rows,Math.ceil((y+height*.58)*rows))
  if(bottom<=top)return null
  const pixels=g.getImageData(0,top,128,bottom-top).data
  // 字带边缘的孤立噪点会把整行字突然推开。可指定列覆盖率，旧版默认仍取所有轮廓。
  const support=new Uint8Array(128)
  const limit=Math.max(1,Math.ceil((bottom-top)*minCoverage))
  let lo=128,hi=-1
  for(let i=3;i<pixels.length;i+=4)if(pixels[i]>100){
    const x=(i>>2)%128
    if(++support[x]===limit){lo=Math.min(x,lo);hi=Math.max(x,hi)}
  }
  return hi>=lo&&hi-lo<116 ? [lo/128,(hi+1)/128] : null
}
let projection: HTMLCanvasElement | undefined
const rad = Math.PI/180
function paint(c:Ctx,w:number,h:number,hero:Pict,layers:(Pict|null)[],s:E11Mask,v:MotionValues,t:number) {
  const n=(k:string,d:number)=>numParam(v,k,d), str=(k:string,d:string)=>strParam(v,k,d)
  const m=s.mode, a=Number(str('look','1')), ink=str('ink',s.ink)
  const tone=str('treatment','classic'),modern=tone!=='classic'
  if(modern){
    hero=developLayer(hero,0,w,h,tone)
    // 回声的早、中两路也是透明视频，禁止把调色背景填入 alpha。
    layers=layers.map((p,j)=>p?developLayer(p,j<2&&m==='echoes'?5+j:j+1,w,h,tone):null)
  }
  const [alt,mid,last,fg]=layers
  const phase=clamp(t/n('finish',pace(s))), u=E.io2(phase)
  const ease=(lo:number,hi:number)=>E.io2(clamp((phase-lo)/(hi-lo)))
  const pic=(p:Pict,x=0,y=0,W=w,H=h,g=c)=>coverAt(g,p.img,p.iw,p.ih,x,y,W,H,.5,.5)
  const region=(p:Pict|null,path:()=>void,border=0)=>{
    c.save(); c.beginPath(); path(); c.clip(); pic(p??hero); c.restore()
    if (border>0) {c.lineWidth=border; c.strokeStyle=ink; c.stroke()}
  }
  const slope=(pos:number,shift:number)=>{
    const x=pos*(w+Math.abs(shift))-Math.abs(shift)*.5
    c.moveTo(-w,0); c.lineTo(x-shift*.5,0); c.lineTo(x+shift*.5,h); c.lineTo(-w,h); c.closePath()
  }
  pic(hero)
  if (m==='counter') {
    const split=n('split',.5), r=split*ease(0,.28)+(1-split)*ease(.66,1)
    const border=n('rim',.005)*h
    if(modern&&a!==3&&alt){
      // 保持两个完整的画面中心，分线越过中点后逐渐归回全画幅。
      c.save();c.beginPath();c.rect(a===2?0:r*w,a===2?r*h:0,w,h);c.clip()
      pic(hero,a===2?0:.38*r*w,a===2?.42*r*h:0);c.restore()
      c.save();c.beginPath();c.rect(0,0,a===2?w:r*w,a===2?r*h:h);c.clip()
      pic(alt,a===2?0:(r-1)*w*.4,a===2?(r-1)*h*.34:0);c.restore()
      if(border>0&&r>0&&r<1){
        c.fillStyle=ink
        if(a===2)c.fillRect(0,r*h-border*.5,w,border)
        else c.fillRect(r*w-border*.5,0,border,h)
      }
    }else region(alt,()=>a===2?c.rect(0,0,w,h*r):slope(r,a===3?h*Math.tan(rad*n('tilt',18)):0),border)
  } else if (m==='keys') {
    const count=n('count',9), delay=n('delay',.32), horizontal=a===2
    const width=(horizontal?h:w)/count, len=horizontal?w:h, r=width*n('round',.48)
    for(let i=0;i<count;i++) {
      const d=a===3 ? Math.abs(2*i/(count-1)-1) : i/(count-1)
      const k=E.io2(clamp((phase-delay*d)/(1-delay)))
      const back=a===3?i%2===0:horizontal
      if(modern&&k===0)continue
      const tip=modern?r*(1-ease(.68,.995)):r
      const y=back ? len-k*(len+tip) : -tip, extent=k*(len+tip)
      const path=()=>horizontal?c.roundRect(y,width*i,extent,width+1,tip):c.roundRect(width*i,y,width+1,extent,tip)
      if(modern&&alt){
        c.save();c.beginPath();path();c.clip()
        const slip=(1-k)*(back?1:-1)*len*.186
        pic(alt,horizontal?slip:0,horizontal?0:slip)
        if(k<.86){c.globalAlpha=(1-k)*.18;c.fillStyle=ink;c.fillRect(0,0,w,h)}
        c.restore()
        const stroke=h*n('edge',.008)*(1-k)
        if(stroke>0){c.strokeStyle=ink;c.lineWidth=stroke;c.stroke()}
      }else region(alt,path,h*n('edge',.008)*(1-k))
    }
  } else if(m==='pearl') {
    const x=w*n('cx',.5), y=h*n('cy',.48), count=n('count',9), rim=h*n('rim',.005)
    // 收圆时应从原画面向内关，外围露出的是下一镜。落定后继续取 alt 的下一帧。
    const closing=modern&&a===3&&!!alt
    if(closing&&alt)pic(alt)
    if(a!==2) for(let i=0;i<count;i++){
      const b=(i/count*2+t*.28)*Math.PI, d=n('spread',.54)*h*(.58+(i%3)*.21)*(1-ease(.46,1))
      const k=ease(i/count*.38,i/count*.38+.36)
      const X=x+d*Math.sin(b)*1.38,Y=y+d*Math.cos(b),R=k*h*(a===1?.14:.24)
      if(modern&&alt){
        const radius=R*(.68+((i*3)%7)*.063)*(1-ease(.7,1))
        if(radius<.25)continue
        const z=1.17+.23*Math.sin(i*2+u)
        c.save();c.beginPath();c.arc(X,Y,radius,0,2*Math.PI);c.clip()
        pic(closing?hero:alt,(1-z)*X,(1-z)*Y,w*z,h*z)
        const gleam=c.createRadialGradient(X-radius*.24,Y-radius*.31,0,X,Y,radius)
        gleam.addColorStop(0,'#f7fffe36');gleam.addColorStop(.34,'#cbfffa00');gleam.addColorStop(.89,'#388bb400');gleam.addColorStop(1,'#08264c55')
        c.fillStyle=gleam;c.fillRect(X-radius,Y-radius,2*radius,2*radius);c.restore()
        if(rim>0){c.strokeStyle=ink;c.lineWidth=rim*k;c.stroke()}
      }else region(alt,()=>c.arc(X,Y,R,0,Math.PI*2),rim*k)
    }
    const r=a===3?1-u:ease(a===2?0:.36,1)
    if(modern&&a===2&&u>0&&u<1&&rim>0){
      c.save();c.globalAlpha=.63*(1-u);c.strokeStyle=ink;c.lineWidth=rim*.73
      for(const ring of [1.2,1.39]){c.beginPath();c.arc(x,y,h*1.19*u*ring,0,Math.PI*2);c.stroke()}c.restore()
    }
    if(!modern||r>0)region(closing?hero:alt,()=>c.arc(x,y,r*Math.hypot(Math.max(x,w-x),Math.max(y,h-y)),0,Math.PI*2),modern&&r>=.999?0:rim)
  } else if(m==='folio'){
    const delay=n('delay',.14), border=h*n('border',.012), tilt=n('tilt',8)*rad
    const expand=ease(.68,1)
    if(modern){c.save();c.globalAlpha=.32*ease(0,.22)*(1-expand);c.fillStyle='#180d0a';c.fillRect(0,0,w,h);c.restore()}
    for(const [i,p] of [alt,mid,last].entries()){
      const k=ease(i*delay,i*delay+.22)
      if(!k)continue
      const center=i-1, zoom=i===2?expand:0
      const x=w*(.5+center*(a===2?.315:a===1?.235:.107)*(1-zoom))
      const y=h*(.49+(a===1?.085*Math.abs(center):a===2?0:center*.055)*(1-zoom)+.34*(1-k)+.01*zoom)
      const W=w*(n('width',.346)*(1-zoom)+zoom),H=h*(.59*(1-zoom)+zoom),b=border*(1-zoom)
      c.save();c.translate(x,y);c.rotate(tilt*(a===2?center*.17:a===3?(i===1?-1:.8):center)*(1-zoom)+tilt*(1-k))
      c.globalAlpha*=k
      c.shadowColor='rgba(4,6,14,'+n('shade',.54)+')';c.shadowBlur=.038*h;c.shadowOffsetY=.02*h
      c.fillStyle=ink;c.fillRect(-W*.5-b,-H*.5-b,W+2*b,H+2.7*b)
      c.shadowColor='transparent'
      c.beginPath();c.rect(-W*.5,-H*.5,W,H);c.clip()
      const scale=modern?1+.098*(1-zoom)*(1-k*.82):1
      pic(p??hero,-W*scale*.5,-H*scale*.5,W*scale,H*scale)
      if(modern&&k<1){c.fillStyle='#fff7e5';c.globalAlpha*=.65*(1-k);c.fillRect(-W*.5,-H*.5,W,H)}
      c.restore()
    }
  } else if(m==='stationpass') {
    const k=ease(.51,1), title=Array.from(str('text','河岸').trim()).slice(0,8)
    if(modern&&title.length&&k<1){
      const y=n('y',.34)*h, shade=c.createLinearGradient(0,y-h*.29,0,y+h*.29)
      shade.addColorStop(0,'#08122200');shade.addColorStop(.5,'#0913206b');shade.addColorStop(1,'#09132000')
      c.save();c.fillStyle=shade;c.globalAlpha=1-k;c.fillRect(0,0,w,h);c.restore()
    }
    if(title.length && k<1){
      c.save()
      const mid=Math.ceil(title.length/2)
      const parts=[title.slice(0,mid).join(''),title.slice(mid).join('')]
      const center=n('x',.5), em=n('size',.23), y=n('y',.34)+.09*(1-ease(0,.2))
      const gap=n('spacing',.2)/2+(modern?.043:0)
      const mask=fg?subjectRange(fg,y,em,modern?.135:0,w/h):null
      const lo=Math.min(center-gap,mask?mask[0]-.014:1)
      const hi=Math.max(center+gap,mask?mask[1]+.014:0)
      const safe=.057, room=Math.min(lo-safe,1-safe-hi)
      // 画面一侧被人物占满时，把短题合成一行，放在另一侧的留白里。
      const split=title.length>1 && room>=.095
      const left=lo>=1-hi, avail=split?room:Math.max(.12,left?lo-safe:1-safe-hi)
      c.font=effectFont(str('font','heavy'),em*h)
      const lines=split?parts:[title.join('')]
      const measured=Math.max(1,...lines.map(part=>c.measureText(part).width))
      const size=em*h*Math.min(1,avail*w/measured)
      c.font=effectFont(str('font','heavy'),size)
      c.textAlign='center'; c.textBaseline='middle'; c.fillStyle=ink
      c.shadowColor='rgba(0,0,0,'+n('shade',.9)+')'; c.shadowBlur=size*.09; c.shadowOffsetY=size*.027
      c.globalAlpha*=ease(0,.15)*(1-k)
      for(const [i,part] of lines.entries()){
        const side=split?i===0:left
        const half=c.measureText(part).width/(2*w)
        const x=side?Math.min(lo-half,(safe+lo)*.5+gap*.22):Math.max(hi+half,(1-safe+hi)*.5-gap*.22)
        const next=x+(side?-1:1)*k*.08
        const pos=modern?Math.max(safe+half,Math.min(1-safe-half,next)):next
        if(modern){
          c.strokeStyle='rgba(36,19,14,.56)';c.lineWidth=size*.032;c.strokeText(part,w*pos,y*h)
        }
        c.fillText(part,w*pos,y*h)
      }
      c.restore()
    }
    region(alt,()=>a===3?c.rect(0,(1-k)*h*.5,w,k*h):c.rect(a===2?w*(1-k):w*(1-k)*.5,0,k*w,h))
    if(fg){c.save();c.globalAlpha*=1-ease(.8,1);pic(fg);c.restore()}
  } else if(m==='arrival'){
    const lead=n('lead',.32),k=ease(lead,1)
    region(alt,()=>{
      if(a===2)c.arc(w*.45,h*.52,k*w,0,Math.PI*2)
      else if(a===3){c.translate(w,0);c.scale(-1,1);slope(k,-h*.41);c.scale(-1,1);c.translate(-w,0)}
      else slope(k,h*.18)
    })
    if(fg){
      const shift=(a===3?1:-1)*w*n('travel',.16)*(1-ease(0,lead))
      c.save();c.globalAlpha*=ease(0,modern?Math.min(lead*.58,.14):.19)
      if(modern&&k<1){c.shadowColor='rgba(9,15,25,'+.29*(1-k)+')';c.shadowBlur=h*.014;c.shadowOffsetX=-shift*.081}
      pic(fg,shift);c.restore()
    }
  } else if(m==='fixed'){
    region(alt,()=>a===1?c.rect(0,h*(1-u),w,h*u):a===2?slope(u,h*.3):c.rect((1-u)*w*.5,0,w*u,h))
    if(fg)pic(fg)
  } else if(m==='echoes'){
    const travel=n('travel',.18)*w
    if(fg&&!modern)pic(fg)
    for(const [i,p] of [alt,mid].entries()) if(p){
      const amount=ease(i*.14,.34+i*.14)*(1-ease(.57+i*.09,.89+i*.11))
      c.save();c.globalAlpha*=n('opacity',.83)*amount*(i?.96:.76)
      if(modern)c.filter=i?'saturate(.81) contrast(1.07)':'saturate(.23) brightness(1.12)'
      pic(p,amount*travel*(a===2?(i?1:-1):(2-i)*(a===1?-1:1)));c.restore()
    }
    if(fg&&modern)pic(fg)
  } else if(m==='inside' && fg && alt){
    const k=(boolParam(v,'fadeStart',true)?ease(0,.18):1)*(boolParam(v,'fadeEnd',true)?1-ease(.76,1):1)
    c.save();c.globalAlpha*=k*n('shade',.23);c.fillStyle='#030a1b';c.fillRect(0,0,w,h);c.restore()
    projection??=document.createElement('canvas')
    const q=projection
    if(q.width!==w||q.height!==h){q.width=w;q.height=h}
    const g=q.getContext('2d')!
    g.clearRect(0,0,w,h);g.save()
    if(a!==1){
      g.beginPath()
      if(a===2)g.rect(0,h*(1-ease(0,.63)),w,h)
      else g.rect(w*(u*1.18-.6),0,w*.53,h)
      g.clip()
    }
    if(modern){
      const z=1.19-.135*u
      g.filter='brightness(1.13) contrast(1.09)'
      pic(alt,-.5*w*(z-1),-.47*h*(z-1),w*z,h*z,g)
      g.filter='none'
    }else pic(alt,0,0,w,h,g)
    g.globalCompositeOperation='destination-in';pic(fg,0,0,w,h,g);g.restore()
    pic(fg);c.save();c.globalAlpha*=n('opacity',.94)*k*(1-.19*n('shade',.23));c.drawImage(q,0,0);c.restore()
  } else if(m==='meridian'){
    const count=n('count',6),delay=n('delay',.32),shift=a===2?.29*h:0
    for(let i=0;i<count;i++){
      const d=a===3?Math.abs(2*i/(count-1)-1):i/(count-1)
      const k=E.io2(clamp((phase-d*delay)/(1-delay)))
      const W=(w+shift)/count
      c.save();c.transform(1,0,shift/h,1,-shift,0);c.beginPath();c.rect(i*W,0,W+1,h);c.clip()
      c.setTransform(1,0,0,1,0,0)
      const tint=(cold:boolean,alpha:number)=>{
        const strength=n('opacity',.61)*alpha*(boolParam(v,'restore',false)?1-ease(.73,1):1)
        c.globalAlpha=strength
        c.globalCompositeOperation=cold?'multiply':'soft-light'
        const color=cold?str('blue','#1565bd'):str('gold','#ff902a')
        if(modern){
          const grade=c.createLinearGradient(0,0,0,h)
          grade.addColorStop(0,color);grade.addColorStop(.57,cold?'#81b0d0':'#ffc55c');grade.addColorStop(1,cold?'#665580':'#ba4332')
          c.fillStyle=grade;c.fillRect(0,0,w,h)
          c.globalCompositeOperation='color';c.globalAlpha=strength*.42
        }
        c.fillStyle=color;c.fillRect(0,0,w,h)
      }
      tint(a!==2,1-k);tint(a===2,k);c.restore()
    }
  }
}

export function maskPainters(layer:(source:HTMLCanvasElement|null, box:Box)=>Pict|null): Record<string,Eb3Painter> {
  return Object.fromEntries(E11_MASKS.map(s=>[e11Effect(s.mode), ((work,c,box,item,v,tools)=>{
    const hero=layer(tools.snapshot('e11-mask',work),box)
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

export function maskThumb(c:Ctx,id:string,w:number,h:number){
  const s=E11_MASKS.find(x=>e11Effect(x.mode)===id)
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
  c.save();paint(c,w,h,b,s.mode==='echoes'?[fg,fg,null,fg]:[a,b,a,fg],s,{},s.mode==='folio'?.55:.42);c.restore()
  return true
}
