import {focus, box, rect, photo, shade, gradient, ellipse, txt, shadow, mix, sat, ease, out,
  roman, song, linePath, vignette, type Film, type Frame, type Rect, type Pict} from './kit'
import { travelStub } from './objects'
/** 斜切反打。主讲位固定，情景演绎可单独指定仅用外部演员。 */
export function dialogue(f:Film):Frame|null{
  const {c,W,H,S,b,P,key,pics,v,u,a,i,dt,caption,line,t,o}=f
  const ink=o.shade??'#092233',accent=v.color??'#e55022',paper=o.ink??'#fff5d9'
  // 双人对切时下方的反应镜头只占约三分之一。主字幕降至肩膀以下，切到单人近景时保持同一阅读高度。
  const y=P?.856:.86
  if(key==='ticket'||key==='close'){
    const show=key==='ticket',scale=(v.scale??1)+(show?.078:.15)*u
    focus(c,pics[0]!,b,scale,v.x??.5,v.y??.37,.5,.37)
    if(show&&dt>-.22){
      const drop=1-out((dt+.22)/.22)
      const bounce=Math.sin(sat(dt/.23)*Math.PI)
      c.save()
      const w=S*(P?.733:.697)
      c.translate(W*(P?.5:.302)+drop*S*.26,H*(P?.611:.614)-drop*H*.64-.021*bounce*S)
      c.rotate(-.147+drop*.39-.026*bounce)
      const k=1-.063*bounce+.33*drop
      c.scale(k,k)
      shadow(c,S,.94)
      c.save();c.fillStyle='#0c0b0990';c.beginPath();c.roundRect(-w*.5,-.186*w,w,.383*w,w*.024);c.fill();c.restore()
      c.shadowColor='transparent'
      travelStub(c,w,caption,line,accent,paper,ink,o.typeScale)
      c.restore()
    }
    shade(c,b,.33*H);return {subY:H*y}
  }
  const include=!!a&&!v.externalCast
  const people:Array<Pict|undefined>=include?[a.raw,...pics]:pics
  if(people.length>4)return null
  const count=people.length
  const main=sat(i-(include?1:2),0,count-1)
  rect(c,b,ink)
  const pump=ease(t*(v.tempo??1)/.29)
  const last=v.link&&v.prior?sat(v.prior-(include?1:2),0,count-1):main
  const span=(j:number,cur:number)=>j===cur?(count===1?1:count===2?.653:count===3?.52:.43):
    (1-(count===2?.653:count===3?.52:.43))/(count-1)
  const length=P?H:W
  let start=0
  for(let j=0;j<count;j++){
    const p=people[j];if(!p)continue
    const delta=length*mix(span(j,last),span(j,main),pump)
    const end=start+delta,tilt=(o.angle??.058)*S
    const d1=!j?0:(j%2===1?tilt:-tilt),d2=j===count-1?0:(j%2===1?-tilt:tilt)
    const gap=j?S*.008:0
    const points=P?[[0,start+d1+gap],[W,start-d1+gap],[W,end-d2],[0,end+d2]]:
      [[start+d1+gap,0],[end+d2,0],[end-d2,H],[start-d1+gap,H]]
    c.save();c.beginPath()
    points.forEach(([x,y],idx)=>idx?c.lineTo(x!,y!):c.moveTo(x!,y!))
    c.closePath();c.clip()
    const r=P?box(0,start-Math.abs(d1),W,delta+Math.abs(d1)+Math.abs(d2)):
      box(start-Math.abs(d1),0,delta+Math.abs(d1)+Math.abs(d2),H)
    const active=j===main
    const x=j===0?v.x??.5:j===1?v.y??.5:j===2&&i===4?(v.x??.5):.51
    const zoom=Math.max(1,(v.scale??1)*(1+(active?.084*(1-pump)+.042*u:.017*u)))
    const isHost=include&&j===0
    if(isHost&&a?.tile){
      // 双人纵向反打中，原片的窄边在斜切区外延展。给发际和下颌留出同等空间。
      const margin=P&&count===2&&!active?.126:0
      a.tile(c,margin?box(r.x-margin*r.w,r.y-margin*r.h,r.w*(1+2*margin),r.h*(1+2*margin)):r,.10)
    }else focus(c,p,r,zoom,x,j===0?.355:.33,.5,j===2?.37:.39)
    if(!active)rect(c,r,o.back??(isHost?'#0d284e23':'#0d284e65'))
    else rect(c,r,'#fb7c1c0b')
    c.restore()
    if(j>0){
      const pts=P?[[0,start+d1+gap*.5],[W,start-d1+gap*.5]]:[[start+d1+gap*.5,0],[start-d1+gap*.5,H]]
      linePath(c,pts,paper,S*(o.stroke??.006))
    }
    start=end
  }
  shade(c,b,H*(P?.24:.27),.68)
  return {subY:H*y}
}
const cream='#fff7e3',green='#134338'
function albumPrint(f:Film,p:Pict,b:Rect,angle:number,scale:number,border:number,inside=false){
  const {c,S}=f
  c.save();c.translate(b.x+b.w*.5,b.y+b.h*.5);c.rotate(angle);c.scale(scale,scale)
  c.save();shadow(c,S,1,'#2f1a0e59')
  const x=-b.w*.5,y=-b.h*.5
  rect(c,box(x-border,y-border,b.w+2*border,b.h+2*border),f.o.back??cream);c.restore()
  if(inside)photo(c,p,0,0,b.w,b.h)
  else focus(c,p,box(x,y,b.w,b.h),1+.034*f.u,.5, p.ih>p.iw?.09:.5)
  c.restore()
}
export function album(f:Film):Frame{
  const {c,W,H,S,b,P,t,u,key,pics,v,entry,caption,line,dt,o}=f
  const p=pics[0]!,q=pics[1],r=pics[2]
  const paper=o.back??cream,ink=o.ink??green,accent=v.color??'#ec542f'
  const lead=o.typeface??roman
  const speed=v.tempo??1
  const footer=P?.817:.861
  rect(c,b,paper)
  if(key==='cover'){
    const h=P?H*.722:H,w=P?W:W*.785
    const area=P?box(0,0,W,h):box(W-w,0,w,h)
    focus(c,p,area,(v.scale??1)+.042*u,v.x??.5,v.y??.5)
    rect(c,area,gradient(c,0,0,0,h,'#091b333a','#f983440b','#2a130e57'))
    if(!P)rect(c,b,gradient(c,W*.21,0,W*.7,0,paper,paper+'c1',paper+'00'))
    const words=caption.trim().split(/\s+/),two=words.length>=2
    const color=P?paper:ink
    c.save();c.translate(0,(1-entry)*S*.052)
    if(P)shadow(c,S,.71,'#24151b6a')
    const size=S*(o.typeScale??1)
    if(two){
      txt(c,words[0]!,P?W*.43:W*.189,H*(P?.156:.21),size*(P?.223:.182),W*.46,color,lead,'italic 400')
      txt(c,words.slice(1).join(' '),W*(P?.5:.244),H*(P?.268:.405),size*(P?.238:.195),W*(P?.915:.427),color,lead,'italic 400')
    }else txt(c,caption,W*(P?.5:.275),H*(P?.236:.35),size*.201,W*(P?.9:.49),color,lead,'italic 400')
    c.restore()
    if(line)txt(c,line,W*(P?.5:.238),H*(P?.346:.576),size*.0398,W*(P?.78:.41),color,song,'600','center',S*.008)
    if(q){
      const cy=H*((P?.567:.53)+(o.offset??0)),width=S*(P?1.012:1.075)*(o.strength??1)*(1+.027*u-.056*(1-entry))
      const cx=W*(P?.488:.732)+(1-entry)*.087*S
      const base=cy+width*.274
      c.save();c.translate(cx,base);c.scale(1,.093)
      const sh=c.createRadialGradient(0,0,0,0,0,S*.51)
      sh.addColorStop(0,'#00000096');sh.addColorStop(1,'#00000000')
      ellipse(c,0,0,S*.61,S*.57,sh);c.restore()
      photo(c,q,cx,cy,width,width*.756)
    }
    if(!P)shade(c,b,.315*H,.82)
    return {paper:P,subY:H*footer}
  }
  if(key==='trip'&&q&&r){
    const y=P?H*.54:H*.72
    const zoom=out(t*speed/.49),count=out((dt+.24)*speed/.53)
    const top=P?box(0,0,W,H*.43):box(0,0,W*.62,H)
    focus(c,p,top,1+.06*u,.5,.48);rect(c,top,'#ba784419')
    if(!P)shade(c,top,.34*H)
    c.save()
    const angle=-.054*zoom
    if(P){c.translate(W*.50,y);c.rotate(angle);c.translate(-W*.5,-y)}
    const bg=P?box(-S*.09,H*.395,S*1.18,H*.33):box(W*.6,-S*.02,W*.45,H*1.04)
    rect(c,bg,paper)
    if(P)albumPrint(f,q,box(W*.054,H*.438,W*.60,H*.141),-.015,zoom,S*.003)
    else photo(c,q,W*.81,H*.225,W*.298,H*.23)
    const x=P?W*.292:W*.813,y1=P?.647*H:.458*H
    c.save();c.translate(x,y1);c.globalAlpha*=count
    txt(c,caption,0,0,.161*S*(o.typeScale??1),(P?.43:.508)*S,accent,lead,'italic 700')
    txt(c,line,0,.119*S,.042*S,.51*S,ink,song,'600')
    c.restore();c.restore()
    if(P)photo(c,r,W*.812+(1-zoom)*S*.24,H*.535,W*.304,H*.37,.076)
    else photo(c,r,W*.537+(1-zoom)*S*.24,H*.514,W*.22,H*.724,.075)
    if(!P){rect(c,box(0,H*.75,W,H*.25),paper)}
    return {paper:true,subY:H*footer}
  }
  if(key==='window'&&q){
    // 用车内片本身的取景孔过渡到街道。开到最宽时只剩真实的窗外。
    const k=ease((dt+.39)*speed/.91)
    const cx=W*(v.x??.5),cy=H*(v.y??(P?.407:.421))
    const span=P?S*.914:S*.612
    // 同一条斜向取景窗从车内推到街面。只裁原始白底，允许普通矩形实拍直接替换。
    const angle=o.angle??.524
    const zoom=1+.074*u,alpha=o.strength??1
    function mask(delta:number){
      const half=.35*span*zoom+delta
      c.translate(cx,cy);c.rotate(angle);c.beginPath()
      c.roundRect(-half,-half-span*.247*zoom,half*2,half*2+span*.494*zoom,half)
      c.clip();c.rotate(-angle);c.translate(-cx,-cy)
    }
    if(k<1){
      c.save();mask(0)
      const fit=span*zoom
      focus(c,p,box(cx-fit*.5,cy-fit*.60,fit,fit*1.20),1,.5,.5)
      c.restore()
    }
    if(k>0){
      // 软切发生在取景窗内，下一镜在同一个轮廓内扩到四个边角。
      c.save()
      if(k<1)mask(k*Math.hypot(W,H)*Math.max(.6,alpha))
      c.globalAlpha*=sat(k*15)
      focus(c,q,b,1+.11*(1-u),.5,.5);c.restore()
      shade(c,b,.35*H,.69*k)
    }
    return {paper:k<.128,subY:H*footer}
  }
  if(key==='spread'&&q&&r){
    const fold=out((u-(o.offset??.275))*2.95*speed),sweep=out((u-(o.reveal??.685))*3.85*speed)
    const base=P?box(W*.071,H*.091,W*.858,H*.60):box(W*.056,H*.091,W*.885,H*.64)
    const guide=gradient(c,0,0,W,H,o.shade??'#ebdcbf',o.ink??'#fff5db',o.shade??'#e6d6b4');rect(c,b,guide)
    albumPrint(f,r,base,-.056+.025*u,1,S*(o.stroke??.016))
    c.save()
    c.translate(0,(1-fold)*-H*.84);albumPrint(f,p,box(base.x,base.y+S*.036,base.w,base.h),.053,1,(o.stroke??.019)*S);c.restore()
    c.save();c.translate((1-sweep)*W*.99,0)
    const sq=S*(P?.55:.46)*(o.strength??1)
    albumPrint(f,q,box(W*.5-sq/2,H*(P?.451:.50)-sq*.5,sq,sq),o.angle??-.118,.97,(o.stroke??.013)*S)
    c.restore()
    return {paper:true,subY:H*footer}
  }
  if(key==='closeBook'&&q){
    // 反向翻页，纸背亮面只留在翻动的窄边。
    const k=o.reveal===undefined?ease((u-.43)/.32):ease(dt/o.reveal+.5)
    focus(c,q,b,1.025+.043*u,v.x??.5,.51)
    if(k<1){
      const boundary=W*(1-k)
      c.save();c.beginPath();c.rect(0,0,boundary,H);c.clip();focus(c,p,b,1.04+.044*u,v.y??.55,.5)
      const fold=S*(o.stroke??.172)*Math.sin(k*Math.PI)
      if(fold>.5){
        rect(c,box(boundary-fold,0,fold,H),gradient(c,boundary-fold,0,boundary,0,'#05030000','#08030045',(o.ink??'#fff0d9')+'d4',paper))
      }
      c.restore()
    }
    vignette(c,W,H,'#140e0c75');shade(c,b,.32*H);return {subY:H*footer}
  }
  // 通用跨页。每次只展示一个主体，人物或物件不会被一叠卡片盖住。
  const page=sat(Math.floor(u*pics.length),0,pics.length-1)
  const amount=ease((u*pics.length-page)*3.6)
  const area=box(.061*W,.063*H,W*.878,H*.649)
  albumPrint(f,pics[page]!,area,(1-amount)*.1+(page%2?-.022:.022),.98+amount*.02,S*.018,v.fit==='contain')
  if(caption)txt(c,caption,W*.5,H*.746,.048*S,W*.76,ink,song,'600')
  return {paper:true,subY:H*footer}
}
