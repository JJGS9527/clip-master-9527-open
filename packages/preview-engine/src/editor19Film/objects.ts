/** 道具喜剧、空场与可单独复用的实物贴纸。 */
import { cursor } from '../editor19Media'
import { box, rect, shade, glint, ellipse, txt, sat, ease, spring, mix, out, tau, rand, host, photo, focus,
  shadow, mono, bold, linePath, vignette, type Film, type Ctx, type Frame, type Pict } from './kit'

/** 印刷网点。把整个点阵放在一次路径里。 */
export function printDots(c:Ctx,w:number,h:number,spacing:number,tone:string,size=.2){
  c.save();c.fillStyle=tone;c.beginPath()
  for(let i=0;i<=h/spacing;i++){
    const y=i*spacing
    for(let j=0;j<=w/spacing;j++){
      const x=spacing*(j+(i&1)*.5)
      const r=spacing*size*(.64+.36*Math.cos(x/w*3.5+y/h*1.3))
      c.moveTo(x+r,y);c.arc(x,y,r,0,tau)
    }
  }
  c.fill();c.restore()
}
export function burst(c:Ctx,r:number,n:number,tint:string,ink:string,width:number){
  c.beginPath()
  for(let j=0;j<2*n;j++){
    const a=tau*j/(2*n),R=r*(j%2===0?1+.08*rand(j):.69+.1*rand(j))
    c.lineTo(R*Math.cos(a),R*Math.sin(a))
  }
  c.closePath();c.lineJoin='round';c.fillStyle=tint;c.fill();c.strokeStyle=ink;c.lineWidth=width;c.stroke()
}
/** 原生卡面，左侧圆形为可替换照片。 */
export function giftCard(c:Ctx,w:number,title:string,label:string,paper:string,ink:string,hot:string,p?:Pict,u=0,font=bold,scale=1){
  const h=w*.59,b=box(-w/2,-h/2,w,h)
  c.save();rect(c,b,paper,w*.045);c.clip()
  rect(c,box(-w*.5,-h*.25,w,.42*h),ink)
  c.save();c.translate(-.27*w,0)
  ellipse(c,0,0,.19*w,.19*w,hot)
  if(p){
    c.beginPath();c.arc(0,0,w*.173,0,tau);c.clip()
    focus(c,p,box(-w*.173,-w*.173,w*.346,w*.346),1.2+.14*u,.53,.57)
  }else{
    c.beginPath();c.arc(.069*w,-.015*w,.044*w,0,tau);c.strokeStyle=paper;c.lineWidth=.016*w;c.stroke()
    rect(c,box(-.095*w,-.062*w,.165*w,.126*w),paper,.029*w)
    ellipse(c,-w*.01,-.054*w,.071*w,.017*w,ink)
    rect(c,box(-.122*w,.079*w,.218*w,.012*w),paper,.006*w)
    for(const x of [-.04,0,.04]){
      c.beginPath();c.moveTo(x*w,-.087*w);c.bezierCurveTo((x-.024)*w,-.101*w,(x+.015)*w,-.115*w,x*w,-.135*w);c.strokeStyle=paper;c.lineWidth=.009*w;c.stroke()
    }
  }
  c.restore()
  txt(c,title,.179*w,-.021*w,.185*w*scale,.47*w,paper,'Arial Black,'+font,'900')
  txt(c,label,.179*w,.18*w,.078*w*scale,.45*w,ink,font,'900','center',w*.007)
  c.restore()
}
const coffeeInk='#151618',sheet='#fff9df',fruit='#ff4f27',yellow='#ffda2c',green='#007353'
function wallet(f:Film,p:Pict,x:number,y:number,w:number,tilt:number,text:string,fold=1){
  const {c,o}=f
  const h=w*p.ih/p.iw
  c.save();c.translate(x,y);c.rotate(tilt)
  c.scale(Math.max(.004,Math.abs(fold)),1)
  c.save();shadow(c,w,.89,'#41160070');c.drawImage(p.img,-w/2,-h/2,w,h);c.restore()
  if(text&&fold>0)txt(c,text,0,h*(o.offset??-.3),.135*w*(o.typeScale??1),w*.48,o.ink??sheet,o.typeface??('Arial Black,'+bold),'900')
  c.restore()
}
function beams(f:Film,x:number,y:number,n:number,col:string){
  const {c,S}=f
  c.save();c.translate(x,y)
  for(let j=0;j<n;j++){
    const a=tau*(j/n)+.13*Math.sin(f.t*2),r=S*(.40+rand(j)*.24),r1=2*S
    linePath(c,[[r*Math.cos(a),r*Math.sin(a)],[r1*Math.cos(a-.038),r1*Math.sin(a-.038)],
      [r1*Math.cos(a+.048),r1*Math.sin(a+.048)]],col,1,true)
  }
  c.restore()
}
export function comic(f:Film):Frame{
  const {c,W,H,S,P,b,v,pics,t,entry,dt,key,i,caption,line,u,o}=f,pic=pics[0]!
  const paper=o.ink??sheet,edge=o.shade??coffeeInk,hot=o.back??fruit,tint=v.color??yellow
  const snap=key==='snap',show=key==='reaction',punch=show&&i===1,faceX=W*(P?.49:.71)
  const y0=P?.81:.86
  if(snap){
    const k=1+.14*(1-entry)+.06*u
    focus(c,pic,b,k,.50,.57);shade(c,b,.34*H)
    return {subY:y0*H}
  }
  rect(c,b,punch?hot:key==='balance'?paper:tint)
  c.save();c.rotate(-.11)
  c.translate(-.13*S,-.03*S)
  printDots(c,W+S*.35,H+S*.32,(o.density??.017)*S,'#33060247',.295)
  c.restore()
  if(key==='gift'||show){
    if(punch||i===2)beams(f,faceX,H*.35,25,'#fff6bc6c')
    const push=punch?.21*(1-entry)+.08*Math.sin(Math.PI*sat(t/.47)):0
    // 惊讶时的推镜围绕眼睛上方展开，留住头顶和下巴。横版以人物侧面的实物为主。
    const k=(P?.94:1.108)+push
    const actor=host(f,faceX,H*(P?.929+push*.53:1+push*.769),k,paper,.013*S)
    if(!actor){
      c.save();c.translate(faceX,.32*H)
      burst(c,S*(P?.32:.29),13,hot,edge,.009*S)
      txt(c,'?',0,.01*S,.37*S,S*.68,paper,'Arial Black','900')
      c.restore()
    }
    if(f.a?.cut&&P){
      // 裁在印刷色块之内，人物下边缘自然收进前景，避开脸和下巴。
      linePath(c,[[0,H*.836],[W,.753*H],[W,H],[0,H]],green,0,true)
    }
    if(key==='gift'){
      const lift=spring((dt+.32)/.44)
      const w=P?.742*W:.774*S
      const x=P?W*.508:W*.285,y=P?H*.603:H*.456
      c.save();c.translate(x+(1-lift)*S*.35,y+(1-lift)*(P?S*.87:S*.56))
      c.rotate(-.135-.19*(1-lift)+.037*Math.sin(3*t))
      c.scale(.86+.14*lift,.86+.14*lift)
      c.save();c.fillStyle=edge;c.beginPath();c.roundRect(-w*.5+.018*S,-w*.295+.021*S,w,w*.59,w*.045);c.fill();c.restore()
      giftCard(c,w,caption,line,paper,green,hot,pic,u,o.typeface,o.typeScale)
      c.restore()
    }else{
      const w=S*(punch?.57:.715),x=P?(punch?.308:.606)*W:W*.277
      wallet(f,pic,x+(punch?-1:1)*(1-entry)*S*.19,H*(P?.612:.514)+S*.018*Math.sin(4*t),w,(punch?.16:-.14)+.06*Math.sin(2*t),caption)
      const size=S*(punch?.148:.142)*(1+.083*Math.sin(6*t))
      c.save();c.translate(W*(P?(punch?.81:.198):.49),H*(P?(punch?.214:.55):.206));c.rotate(punch?.14:-.19)
      burst(c,size,11,punch?tint:hot,edge,S*.006)
      txt(c,punch?'!':'?',0,S*.008,size*1.26,size,edge,'Arial Black','900')
      c.restore()
    }
  }else{
    const start=key==='flip',time=dt*(o.travel??1)
    const open=start?ease((time+.31)/.53):1
    const turn=start?Math.cos(Math.PI*open):1
    const pop=start?spring(t/.42):1+.12*Math.sin(Math.PI*sat((time+.04)/.34))
    const midY=P?.457:.448
    beams(f,W*.5,H*midY,21,start?'#ff672c61':'#ffa01267')
    const w=S*(P?1.115:1.04)*(o.strength??1)*pop*(start?1:1+.15*out((time+.16)/.55))
    if(start&&open<.5){
      c.save();c.translate(W/2,H*midY);c.rotate(.19-.6*open)
      c.scale(Math.max(.01,turn),1)
      const reverse=pics[1]
      if(reverse){
        const span=Math.min(w,S*.94*reverse.iw/reverse.ih)
        shadow(c,S,.92,'#41160065')
        photo(c,reverse,0,0,span,span*reverse.ih/reverse.iw)
      }else giftCard(c,.78*w,'','',paper,green,hot,undefined,0)
      c.restore()
    }else{
      const width=start&&pics[1]?Math.min(w,S*.94*pic.iw/pic.ih):w
      wallet(f,pic,W/2,H*midY,width,-.134+.08*Math.sin(t*2.8),time<0||start?caption:line,Math.abs(turn))
    }
    if(!start&&time>-.045){
      const h=spring((time+.045)/.33)
      if(h>0){
        c.save();c.translate(W*(P?.74:.746),H*(P?.563:.543));c.rotate(.16);c.scale(h,h)
        for(let j=0;j<2;j++){
          const r=S*(j?.059:.097),x=(j?-.125:0)*S,y=(j?.069:0)*S
          const points=[[0,-1.18],[.19,-.24],[.89,0],[.19,.21],[0,1.12],[-.18,.22],[-.88,0],[-.18,-.23]]
            .map(([a,b])=>[x+a!*r,y+b!*r])
          linePath(c,points,tint,1,true);linePath(c,[...points,points[0]!],edge,S*.006)
        }
        c.restore()
      }
    }
  }
  return {subY:H*y0}
}
function shadowProp(c:Ctx,x:number,y:number,w:number,h:number,k:number,angle:number,length:number){
  // 窗口在左，投影由杯底逐渐过渡到远端杯口。杯把的孔保留透光。以归一化单位投影，推近不露接缝。
  c.save();c.translate(x-w*.083,y-h*.014);c.rotate(angle);c.scale(w,h)
  c.globalAlpha*=k
  c.save();c.translate(-.012,0);c.scale(.415,.10)
  const foot=c.createRadialGradient(0,0,.04,0,0,.85)
  foot.addColorStop(0,'#1b0807be');foot.addColorStop(.55,'#2e110878');foot.addColorStop(1,'#40190500')
  ellipse(c,0,0,.9,.9,foot);c.restore()
  c.scale(length,1)
  for(let j=0;j<15;j++){
    const s=j/14,dy=(s-.5)*.091,dx=(rand(j*12)-.5)*.13
    const g=c.createLinearGradient(-.22,0,.98,.12)
    g.addColorStop(0,'#190a090c');g.addColorStop(.36,'#2a100d10');g.addColorStop(1,'#36190e0b')
    c.beginPath()
    c.moveTo(-.118,.072)
    c.bezierCurveTo(.084,.13,.434,.18+dy,.809+dx,.173+dy)
    c.bezierCurveTo(1.13+dx,.165+dy,1.127+dx,-.133+dy,.819+dx,-.146+dy)
    c.bezierCurveTo(.475,-.133+dy,.259,-.127,-.051,-.071)
    c.bezierCurveTo(-.21,-.09,-.364,.054,-.118,.072)
    c.fillStyle=g;c.fill()
    c.beginPath()
    c.ellipse(.68+dx,-.155+dy,.182,.065,.03,Math.PI*.9,Math.PI*2.08)
    c.strokeStyle='#3216050c';c.lineWidth=.033;c.stroke()
  }
  c.restore()
}
// 任意透明物件的轮廓投影。让影子从物件底部展开，沿光向压扁，远端衰减。
// 只保留一块小画布，视频道具每帧取当前轮廓。没有图像像素读回或跨镜头状态。
let mask:HTMLCanvasElement|undefined
function silhouette(c:Ctx,p:Pict,x:number,y:number,w:number,h:number,k:number,angle:number,length:number){
  if(typeof document==='undefined'||k<=0||w<=0||h<=0)return
  const layer=mask??=document.createElement('canvas')
  const s=Math.min(512/Math.max(w,h),1)
  const width=Math.max(1,Math.round(w*s)),height=Math.max(1,Math.round(h*s))
  if(layer.width!==width)layer.width=width
  if(layer.height!==height)layer.height=height
  const m=layer.getContext('2d')
  if(!m)return
  m.save()
  m.clearRect(0,0,width,height)
  m.drawImage(p.img,0,0,width,height)
  m.globalCompositeOperation='source-in'
  const g=m.createLinearGradient(0,0,0,height)
  g.addColorStop(0,'#2c1b1055');g.addColorStop(.52,'#27170e79');g.addColorStop(1,'#1b0a05cb')
  m.fillStyle=g;m.fillRect(0,0,width,height)
  m.restore()
  c.save();c.translate(x,y)
  c.globalAlpha*=k
  const foot=c.createRadialGradient(0,0,0,0,0,w*.44)
  foot.addColorStop(0,'#1b0a06a6');foot.addColorStop(1,'#3a1d0500')
  c.save();c.scale(1,.12);ellipse(c,0,0,w*.44,w*.44,foot);c.restore()
  c.rotate(angle);c.transform(.31,.39,-length,0,0,0)
  c.filter='blur('+Math.max(.9,w*.017)+'px)'
  c.drawImage(layer,-w*.5,-h,w,h)
  c.restore()
}
export function tabletop(f:Film):Frame{
  const {c,b,W,H,S,P,a,v,key,pics,dt,u,i,o}=f
  const bg=pics[0]!,prop=pics[1]
  const opening=key==='vanish',erase=key==='erase',rewind=key==='echo'
  const mag=v.scale??1
  const pan=opening?ease(dt*.39):key==='stillLife'&&v.cue!==undefined?ease(dt/1.63):1
  const zoom=mix(1,mag,pan)*(1+(opening||erase?0:.012*u))
  const tx=(v.x??.5)*W,ty=(v.y??.5)*H
  c.save();c.translate(tx,ty);c.scale(zoom,zoom);c.translate(-tx,-ty)
  // 横竖画幅都从同一盏窗光和空椅子出发。
  const detail=key==='pan'
  const lateral=detail?(P?.156:.5):P?.315:.5
  const table=focus(c,bg,b,1,lateral,.5)
  const shape=v.object
  // 以背景源图坐标定位前景遮挡，横竖裁切与推镜时仍然压在同一条桌沿。
  const desk=table.y+table.h*(shape?.edgeY??.498)
  const cupX=W*(o.propX??shape?.x??(P?.445:.56))+table.w*((P?.315:.5)-lateral),cupBase=H*(o.propY??shape?.y??(P?.634:.672))
  const w=(P?.364:.425)*S*(o.strength??shape?.size??1),h=w*(prop?prop.ih/prop.iw:1)
  if(opening&&a&&dt<.38){
    const remain=1-ease(dt/.228)
    const pos=W*(prop?(P?.574:.352):.50),bottom=prop?H*(P?.733:.883):H
    const scale=(prop?(P?.827:.99):1)*(1-.15*ease(dt/.20))
    c.save()
    if(prop){c.beginPath();c.rect(0,0,W,desk);c.clip()}
    if(a.cut){
      const warmth=shape?.warmth??0
      if(warmth>0)c.filter='sepia('+(warmth*.36)+') saturate('+(1+.09*warmth)+') contrast('+(1+.075*warmth)+')'
      if(dt>0&&a.ghost&&dt<.31){
        c.save();c.globalAlpha*=.45*(1-ease(dt/.31))
        host({...f,a:{...a,cut:a.ghost}},pos+S*.019,bottom,scale,'#ffffff');c.restore()
      }
      c.save();c.globalAlpha*=remain
      host(f,pos,bottom-H*.077*ease(dt/.2),scale,'#52250d57',S*.008);c.restore()
    }else{
      c.globalAlpha*=remain
      focus(c,a.raw,b,1.04,.5,.34)
    }
    c.restore()
    if(prop&&shape?.edgeY!==undefined&&remain>0){
      // 仅在人物还坐在桌前时压暗靠近身体的一小条木面，消失后恢复原始光线。
      c.save();c.beginPath();c.rect(0,desk,W,H-desk);c.clip()
      c.translate(pos,desk);c.scale(1,.074);c.globalAlpha*=remain
      const spill=c.createRadialGradient(0,0,.001,0,0,S*.4)
      spill.addColorStop(0,'#2b130c7a');spill.addColorStop(1,'#46260e00')
      ellipse(c,0,0,S*.4,S*.4,spill);c.restore()
    }
  }
  if(prop){
    const alpha=opening?1:erase||rewind?1-ease(dt/.094):i===2?0:1
    const shadowOpacity=o.offset??shape?.alpha??.94
    const light=o.angle??(shape?.angle===undefined?.181:shape.angle*Math.PI/180)
    const length=o.travel??shape?.reach??1
    const projection=shape?.projection??'cup'
    if(projection==='cup')shadowProp(c,cupX,cupBase,w,h,shadowOpacity,light,length)
    if(projection==='alpha')silhouette(c,prop,cupX,cupBase,w,h,shadowOpacity,light,length)
    if(alpha>0){
      c.save();c.globalAlpha*=alpha
      photo(c,prop,cupX,cupBase-h*(projection==='cup'?.439:.5),w,h)
      if(projection==='cup'){
        c.globalAlpha*=.22;ellipse(c,cupX-w*.068,cupBase+h*.011,w*.215,h*.022,'#9c3012')
      }
      c.restore()
    }
    if(erase&&dt>-.69&&dt<.48){
      const p=1-ease((dt+.64)/.58)
      c.save();c.globalAlpha*=ease((dt+.70)/.16)*(1-ease((dt-.22)/.24))
      cursor(c,cupX-w*.04+p*S*.42,cupBase-h*.43+p*S*.25,S,dt/.4,v.color??'#fff4d9');c.restore()
    }
  }
  if(opening&&dt>-.55&&dt<.44){
    const p=1-ease((dt+.47)/.48)
    c.save();c.globalAlpha*=ease((dt+.55)/.18)*(1-ease((dt-.18)/.26))
    cursor(c,W*(prop?(P?.57:.349):.50)+S*(.106+.24*p),H*.394+S*.26*p,S,dt/.41,'#fff5cd');c.restore()
  }
  c.restore()
  if(detail)glint(c,W*.19,H*.244,S*.695,'#ffecb72c')
  glint(c,-.063*W,.21*H,S*.52,'#ffd48039')
  vignette(c,W,H,'#280d054a');shade(c,b,(P?.31:.28)*H,.65)
  return {subY:H*(P?.822:.862)}
}

/** 票根形状和打孔沿用贴纸与对谈里的版本。 */
export function travelStub(c:Ctx,w:number,title:string,label:string,accent:string,paper:string,ink:string,size=1){
  const h=w*.383
  c.save()
  c.beginPath();c.roundRect(-w*.5,-h*.5,w,h,w*.027)
  for(const y of [-.5,.5]){c.moveTo(.266*w+.022*w,y*h);c.arc(.266*w,y*h,.022*w,0,tau)}
  c.clip('evenodd')
  rect(c,box(-.5*w,-.5*h,w,h),paper)
  rect(c,box(-.5*w,-.5*h,w,.274*h),accent)
  for(let j=1;j<12;j++)ellipse(c,.266*w,-h*.5+j*h/12,w*.003,w*.003,ink)
  txt(c,label,-w*.44,-h*.342,.045*w*size,.651*w,paper,mono,'700','left',.004*w)
  txt(c,title,-w*.446,.106*h,.12*w*size,.526*w,ink,bold,'900','left')
  c.translate(.385*w,.13*h);c.rotate(-Math.PI*.5)
  // 手绘飞机轮廓。
  const q=.072*w
  linePath(c,[[-1,0],[-.77,-.12],[-.4,-.12],[.19,-.91],[.362,-.91],[.084,-.12],[.6,-.11],[.86,-.35],
    [1,-.35],[.914,0],[1,.35],[.86,.35],[.6,.11],[.084,.12],[.362,.91],[.19,.91],[-.4,.12],[-.77,.12]].map(([x,y])=>[x!*q,y!*q]),ink,1,true)
  c.restore()
}
