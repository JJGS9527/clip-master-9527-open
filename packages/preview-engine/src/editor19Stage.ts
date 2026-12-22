/** 第二版的实拍调度。整片与「动效 → 高级口播2」共享。旧工程走原合成器。 */
import type { Ctx, Pict } from './pushKit'
import { mark, path } from './editor19Art'
import { weather } from './editor19Shot'
import { bounds, cursor, edge, place, type E19Visual } from './editor19Media'
type Rect=ReturnType<typeof bounds>
export type Cast19={raw:Pict;cut?:Pict;ghost?:Pict;face:Rect;locked?:Rect;tile?:(c:Ctx,b:Rect,room:number,circle?:boolean,progress?:number)=>void}
const clamp=(v:number,a=0,b=1)=>Math.max(a,Math.min(b,v))
const smooth=(n:number)=>{const t=clamp(n);return t*t*(3-2*t)}
const out=(n:number)=>1-(1-clamp(n))**3
const seed=(n:number)=>{const v=Math.sin(n*183.14+8.7)*23841.15;return v-Math.floor(v)}
const tau=Math.PI*2
const dark='#101422'
const white='#fffcf5'
function fill(c:Ctx,b:Rect,col:string|CanvasGradient,r=0){
  c.fillStyle=col;edge(c,b,r);c.fill()
}
function rim(c:Ctx,b:Rect,col:string,l:number,r=0){
  c.lineWidth=l;c.strokeStyle=col;edge(c,b,r);c.stroke()
}
function circle(c:Ctx,x:number,y:number,r:number,col:string|CanvasGradient){
  c.beginPath();c.arc(x,y,r,0,tau);c.fillStyle=col;c.fill()
}
function soft(c:Ctx,b:Rect,r:number,S:number,col=dark){
  c.save();c.shadowColor='#05081280';c.shadowBlur=.035*S;c.shadowOffsetY=.022*S;fill(c,b,col,r);c.restore()
}
function glow(c:Ctx,x:number,y:number,r:number,col:string){
  const gr=c.createRadialGradient(x,y,0,x,y,r);gr.addColorStop(0,col);gr.addColorStop(1,'#070b1300')
  circle(c,x,y,r,gr)
}
function paper(c:Ctx,b:Rect,accent:string,pale=false){
  const gradient=c.createLinearGradient(0,0,b.w*.6,b.h)
  gradient.addColorStop(0,pale?'#f6ecda':'#1a2331');gradient.addColorStop(1,pale?'#d8ba9d':'#0a101a')
  fill(c,b,gradient);glow(c,b.w*.28,b.h*.16,Math.max(b.w,b.h)*.86,accent+'33')
}
function card(p:Pict,b:Rect){
  const k=Math.min(b.w/p.iw,b.h/p.ih)
  return bounds(b.x+(b.w-k*p.iw)/2,b.y+(b.h-k*p.ih)/2,k*p.iw,k*p.ih)
}
/** 一边保全原页，一边露出干净的同色背景。近景不把空白移进画面。 */
function image(c:Ctx,p:Pict,b:Rect,z:number,x:number,y:number,fit:boolean,r=0){
  const target=fit?card(p,b):b
  return place(c,p,target,false,Math.max(1,z),x,y,r)
}
function falloff(c:Ctx,W:number,H:number,bottom=.67,alpha='#030915ae'){
  const shade=c.createLinearGradient(0,H*bottom,0,H)
  shade.addColorStop(0,'#080b1500');shade.addColorStop(1,alpha)
  c.fillStyle=shade;c.fillRect(0,H*bottom,W,H*(1-bottom))
}
function focusLine(c:Ctx,x:number,y:number,r:number,accent:string,t:number){
  const s=.65+.35*out(t/.16)
  for(let i=0;i<3;i++){
    const a=-1.48+.52*i,dx=Math.cos(a),dy=Math.sin(a)
    const end=r*(i===1?1:.79)*s
    const p=[[x+dx*r*.21,y+dy*r*.21],[x+dx*end,y+dy*end]]
    path(c,p,dark,r*.185);path(c,p,accent,r*.092)
  }
}
/** 3 人是主讲位加两位来宾。5–9 路按行均分，最后一行也占满，不复制、不补黑格。 */
export function castBoxes19(W:number,H:number,count:number,caseFile:boolean,clean=false){
  const S=Math.min(W,H),gap=S*.015,top=clean?.035:.049
  const portraitCast=count===3&&!caseFile&&H>1.13*W&&!clean
  const space=bounds(.034*W,(portraitCast?.07:top)*H,.932*W,H*(portraitCast?.66:clean?.93:.708))
  const {x,y,w,h}=space,boxes:Rect[]=[]
  const tall=H>1.13*W
  if(count===3&&!caseFile&&tall){
    const a=.567
    boxes.push(bounds(x,y,(w-gap)*a,h))
    for(let j=0;j<2;j++)boxes.push(bounds(x+(w-gap)*a+gap,y+j*(h+gap)/2,(w-gap)*(1-a),(h-gap)/2))
    return boxes
  }
  if(count===3&&caseFile&&tall){
    // 长证物先纵列，再切局部。上下分配保留网页或照片的整体形状。
    boxes.push(bounds(x,y,w,(h-gap)*.46))
    for(let j=0;j<2;j++)boxes.push(bounds(x+j*(w+gap)*.5,y+(h-gap)*.46+gap,(w-gap)/2,(h-gap)*.54))
    return boxes
  }
  const rows=count<4?(count===2&&tall?2:1):count<=6?2:3
  const bh=(h-gap*(rows-1))/rows
  for(let j=0;j<rows;j++){
    const n=Math.ceil((count-boxes.length)/(rows-j)),bw=(w-gap*(n-1))/n
    for(let col=0;col<n;col++)boxes.push(bounds(x+col*(bw+gap),y+j*(bh+gap),bw,bh))
  }
  return boxes
}
// 证物保持原来的左右次序。发言人切换不动机位，物件切换则把中心空间让给当前证物。
export function evidenceCells19(W:number,H:number,n:number,active:number,previous:number,blend:number,clean=false){
  const boxes=castBoxes19(W,H,n,true,clean)
  if(H>1.13*W||n<2||n>3)return boxes
  const S=Math.min(W,H),g=S*.015,available=W*.932-(n-1)*g
  const selected=n===3?.50:.59,other=(1-selected)/(n-1)
  const cy=clean?.49:.404
  let pos=.034*W
  return boxes.map((_,i)=>{
    const k=Number(i===active)*blend+Number(i===previous)*(1-blend)
    const w=available*(other+(selected-other)*k)
    const h=Math.min(H*(clean?.89:.704),w*(1.34-.29*k))
    const box=bounds(pos,cy*H-h*.5,w,h)
    pos+=w+g
    return box
  })
}
function ensemble(c:Ctx,b:Rect,s:E19Visual,media:Pict[],actor:Cast19|undefined,t:number,accent:string){
  const {w:W,h:H}=b,S=Math.min(W,H),file=s.mode==='case'
  const cast=actor&&!file?[actor.raw,...media]:media,n=cast.length
  if(!n)return
  const active=clamp((s.phase??1)-1,0,n-1),previous=clamp((s.prior??active+1)-1,0,n-1)
  const blend=smooth(t/(file?.33:.235))
  const cells=file?evidenceCells19(W,H,n,active,previous,blend,s.clean):castBoxes19(W,H,n,false,s.clean)
  paper(c,b,file?'#ba8742':accent)
  const rotation=file?.032:0
  for(const idx of cast.map((_,i)=>i).sort((i,j)=>Number(i===active)-Number(j===active))){
    const p=cast[idx]!,cell=cells[idx]!
    const v=file&&s.fit==='contain'?card(p,cell):cell
    const selected=Number(active===idx)*blend+Number(previous===idx)*(1-blend)
    const land=s.link?1:out((t-.035*idx)/.29)
    const cx=v.x+v.w*.5,cy=v.y+v.h*.5
    const scale=1-(1-land)*.09-(1-selected)*(file?.078:.024)
    c.save()
    c.translate(cx,cy+S*.052*(1-land)-S*.007*selected)
    c.scale(scale,scale);c.rotate(rotation*(idx%2===0?-1:1)*(1.4-selected))
    c.translate(-cx,-cy)
    const r=file?S*.004:S*.022
    soft(c,v,r,S,file?'#fff2d8':'#151929')
    const gap=file?Math.min(.013*S,Math.min(v.w,v.h)*.075):.004*S
    const inner=bounds(v.x+gap,v.y+gap,v.w-gap*2,v.h-gap*2)
    c.save();edge(c,inner,r);c.clip()
    let tx=inner.x+inner.w*(s.x??.5),ty=inner.y+inner.h*(s.y??.5)
    if(file&&s.fit!=='contain'){
      const x=s.x??.5,y=s.y??.5
      const k=Math.max(inner.w/p.iw,inner.h/p.ih)*Math.max(1,s.scale??1)*(1+.018*selected)
      const w=p.iw*k,h=p.ih*k
      const left=inner.x+clamp(.5*inner.w-x*w,inner.w-w,0)
      const top=inner.y+clamp(.5*inner.h-y*h,inner.h-h,0)
      fill(c,inner,'#e4ddd0')
      c.drawImage(p.img,left,top,w,h)
      tx=left+w*x;ty=top+h*y
    }else if(!file&&actor?.tile&&idx===0)actor.tile(c,inner,H>W?.115:.13)
    else {
      if(file)fill(c,inner,'#17202d')
      const wide=!file&&inner.w/inner.h>p.iw/p.ih*1.58&&s.fit!=='cover'
      if(wide){
        c.save();c.globalAlpha*=.26;image(c,p,inner,1.18,.5,.46,false);c.restore()
      }
      image(c,p,inner,(s.scale??1)*(1+selected*(file?0:.018)),s.x??.5,s.y??.5,wide||s.fit==='contain')
    }
    if(selected<1){
      c.save();c.globalAlpha*=(1-selected)*(file?.435:.38)
      fill(c,inner,file?'#080c17':'#0a1624');c.restore()
    }
    if(file){
      const gradient=c.createRadialGradient(cx,cy,S*.08,cx,cy,Math.max(v.w,v.h)*.68)
      gradient.addColorStop(0,'#19151a00');gradient.addColorStop(1,'#170c147f');fill(c,inner,gradient)
    }
    c.restore()
    if(selected>.01){
      c.save();c.globalAlpha*=selected
      rim(c,v,accent,S*(file?.006:.005),r)
      if(file) {
        // 手绘圈选证物，不显示编号。
        const q=s.link&&active===previous?1:out(t/.32)
        mark(c,0,clamp(tx,v.x+v.w*.22,v.x+v.w*.78),clamp(ty,v.y+v.h*.2,v.y+v.h*.8),Math.min(v.w,v.h)*.24,accent,t,q)
      }else if(!s.link||previous!==active){
        if(t<.46) {
          c.globalAlpha*=1-smooth(t/.46)
          focusLine(c,v.x+v.w*.79,v.y+v.h*.25,Math.min(v.w,v.h)*.16,accent,t)
        }
      }
      c.restore()
    }
    c.restore()
  }
}
/** 画报的街景镜头。第一路是实拍街景，第二路是同一件商品的照片或透明转台。 */
function streetDisplay(c:Ctx,b:Rect,s:E19Visual,pics:Pict[],t:number,u:number,accent:string){
  const {w:W,h:H}=b,S=Math.min(W,H),tall=H>W*1.13
  const zoom=s.scale??1,sky=pics[0],print=pics[1]
  const arrive=out(t/.43),push=clamp(u*.5+t*.26),distance=1-arrive
  image(c,sky,b,1.045+.035*push,.52+.11*push,.48,false)
  fill(c,b,'#05132935')
  const h=Math.min(tall?.551*H:.677*H,W*.99)*zoom
  const w=Math.min(W*.803,h*(tall?.78:1.18))
  const x=W*(s.x??.49)+S*(.098*distance-.042*push),y=H*(s.y??(s.clean?.472:.418))+.038*S*distance
  const rimWidth=Math.max(S*.01,w*.021)
  const sign=x>W*.55?-1:1
  const yaw=sign*(.082-.044*push+.058*distance)
  const top=-h*.5,lt=-w*.5,thick=.042*w
  c.save();c.translate(x,y)
  const k=.94+.025*arrive+.05*push
  c.transform(k,-yaw,.018*sign,k,0,0)
  c.save();c.translate(0,h*.599);c.scale(1,.087)
  glow(c,.067*w,0,w*.784,'#0c1024db')
  c.restore()
  // 纵向灯箱骨架与投影。支脚压在地平线下方，前后边缘各保留透视厚度。
  const metal=c.createLinearGradient(lt,top,w*.49,h*.5)
  metal.addColorStop(0,'#435563');metal.addColorStop(.39,'#141c25')
  metal.addColorStop(.75,'#384652');metal.addColorStop(1,'#111723')
  fill(c,bounds(-.373*w,h*.48,w*.746,.087*h),metal)
  fill(c,bounds(-.429*w,h*.557,w*.878,.044*h),'#131924',.004*S)
  fill(c,bounds(-.43*w,h*.56,w*.863,.009*h),'#87939e')
  const frame=bounds(lt-rimWidth,top-rimWidth,w+2*rimWidth,h+2*rimWidth)
  const shifted=bounds(frame.x+sign*thick,frame.y+.014*h,frame.w,frame.h)
  soft(c,shifted,.018*S,S,'#18212b')
  fill(c,frame,metal,.018*S);rim(c,frame,'#8799a4',.0025*S,.018*S)
  const pane=bounds(lt,top,w,h)
  const light=c.createLinearGradient(0,top,0,h*.5)
  light.addColorStop(0,'#fff7e4');light.addColorStop(1,'#ceb99f')
  c.save();edge(c,pane,.006*S);c.clip();fill(c,pane,light)
  glow(c,-.1*w,-.12*h,h*.68,accent+'40')
  const v=card(print,bounds(lt+w*.027,top+h*.03,w*.946,h*.94))
  c.save();c.shadowColor='#170b1c66';c.shadowOffsetY=.033*S;c.shadowBlur=.037*S
  c.drawImage(print.img,v.x,v.y,v.w,v.h)
  c.restore()
  const rx=(-.57+1.2*push)*w
  const sheen=c.createLinearGradient(rx-w*.26,top,rx+w*.26,.034*h)
  sheen.addColorStop(0,'#fcf9f000');sheen.addColorStop(.48,'#fffefa34');sheen.addColorStop(.53,'#ffffff4d');sheen.addColorStop(.98,'#ffffff00')
  fill(c,pane,sheen)
  c.restore()
  rim(c,pane,'#fffefa8c',.003*S,.006*S)
  c.restore()
}
function pageSpread(c:Ctx,b:Rect,s:E19Visual,pics:Pict[],t:number,u:number,S:number,accent:string){
  if(s.mount==='street'&&pics.length>=2)return streetDisplay(c,b,s,pics,t,u,accent)
  const {w:W,h:H}=b
  paper(c,b,accent,true)
  const n=pics.length,tall=H>W
  // 单页停留后再收走。相邻页位置连续，翻到下一张才换遮挡顺序。
  const phase=u*n,k=clamp(Math.floor(phase),0,n-1)
  const p=k===n-1?0:smooth((phase-k-.65)/.35),at=k+p
  const w=Math.min(W*(n===1?.86:.74),H*1.32)*(s.scale??1)
  const h=(s.clean?.79:.63)*H
  const mat=.016*S
  const centerX=W*(s.x??.5),centerY=H*((s.y??.5)-(s.clean?0:.081))
  const order=pics.map((_,j)=>j).sort((a,y)=>Math.abs(y-at)-Math.abs(a-at))
  for(const j of order){
    const im=pics[j],off=j-at,dist=Math.abs(off)
    if(dist>1.45)continue
    const z=1-.13*Math.min(1,dist),fall=(s.link?0:1-out(t/.32))
    const dx=off*(tall?.48:.6)*w+(off<0?-1:1)*Math.sin(Math.min(dist,1)*Math.PI)*w*.37
    const frame=card(im,bounds(-w*.5,-h*.5,w,h))
    c.save();c.translate(centerX+dx,centerY+S*(.069*dist+.074*fall))
    c.rotate(clamp(off,-1,1)*.164-.027+.032*u+.07*fall);c.scale(z,z)
    const border=bounds(frame.x-mat,frame.y-mat,frame.w+2*mat,frame.h+mat*2.8)
    soft(c,border,S*.003,S,'#fffdf3');fill(c,frame,'#f3ebdc')
    place(c,im,frame,false,1+.027*clamp(phase-j))
    if(dist>0){c.globalAlpha*=.34*clamp(dist);fill(c,border,'#211c25')}
    c.restore()
  }
  if(!s.clean)falloff(c,W,H,.61,'#281728e3')
}
function inspection(c:Ctx,b:Rect,p:Pict,s:E19Visual,t:number,dur:number,accent:string){
  const {w:W,h:H}=b,S=Math.min(W,H),x=s.x??.5,y=s.y??.5
  const z=s.scale??1,pace=s.tempo??1,dt=(t-(s.cue??.24))*pace
  const show=s.link?1:out((dt+.06)/.31)
  const fit=s.fit==='contain'||(s.fit!=='cover' && Math.abs(Math.log((p.iw/p.ih)/(W/H)))>.48)
  paper(c,b,accent)
  const img=image(c,p,b,fit?1:1.015+.025*clamp(t/dur),x,y,fit)
  const tx=img.x+x*img.w,ty=img.y+y*img.h, r=S*(.238+.022*show)*(1+clamp((z-1)*.09,-.07,.12))
  const cx=clamp(tx,r+.025*S,W-r-.025*S),cy=clamp(ty,r+.025*S,H*(s.clean?.965:.763)-r)
  if(show<=0)return
  c.save();c.globalAlpha*=show*.36;fill(c,b,'#080b14');c.restore()
  c.save();c.translate(cx,cy);c.scale(.55+.45*show,.55+.45*show);c.globalAlpha*=show
  const handle=cx>W*.62?-1:1
  c.save();c.shadowColor='#020915a9';c.shadowBlur=S*.028;c.shadowOffsetY=S*.015
  const pts=[[handle*r*.66,r*.66],[handle*r*1.10,r*1.10]]
  path(c,pts,dark,r*.19);path(c,pts,accent,r*.105)
  circle(c,0,0,r,dark);c.restore()
  c.save();c.beginPath();c.arc(0,0,.954*r,0,tau);c.clip()
  // 钳制镜片内的源图，靠边的证据仍能看到；不把边外空白一起放大。
  const scale=Math.max(2*r/Math.min(img.w,img.h),1+z*show)
  const iw=img.w*scale,ih=img.h*scale
  c.drawImage(p.img,clamp(-x*iw,r-iw,-r),clamp(-y*ih,r-ih,-r),iw,ih)
  c.restore()
  c.beginPath();c.arc(0,0,r*.957,0,tau);c.lineWidth=r*.052;c.strokeStyle=accent;c.stroke()
  c.beginPath();c.arc(0,0,r*.88,3.52,4.42);c.strokeStyle='#fffef7bc';c.lineWidth=.023*r;c.stroke()
  c.restore()
}

function subject(c:Ctx,W:number,H:number,a:Cast19,k=1,dx=0,dy=0,opacity=1){
  const pic=a.cut??a.raw
  c.save();c.globalAlpha*=clamp(opacity);c.translate(W*.5+dx,H+dy)
  c.scale(k,k);c.drawImage(pic.img,-W*.5,-H,W,H);c.restore()
}
function arrival(c:Ctx,b:Rect,s:E19Visual,p:Pict,a:Cast19|undefined,t:number,accent:string){
  const {w:W,h:H}=b,S=Math.min(W,H),z=s.scale??1,x=s.x??.5,y=s.y??.5
  const k=out(t/.38),climate=s.mode==='climate'
  const travel=s.link?0:1-k,life=(s.elapsed??0)+t
  const drift=.042*Math.sin(life*.77)
  paper(c,b,accent)
  image(c,p,b,Math.max(1,a?.cut?1:z)+.057+.07*travel+drift,clamp(x+.09*Math.sin(life)),y,s.fit==='contain')
  if(climate){
    const j=s.phase??1,old=s.prior??j,blend=old===j?1:smooth(t/.45)
    if(blend<1)weather(c,W,H,life,old,.83*(1-blend))
    weather(c,W,H,life,j,.83*blend)
    glow(c,W*.18,H*.21,S*.78,j===3?'#fff2b356':'#24467448')
  }
  if(a?.cut){
    // 锚住地平线和脚底，连续换天气不重复飞入。背光只沿抠像边缘出现。
    c.save();c.shadowColor=climate&&s.phase!==3?'#95dbff8e':'#fff0c4ad'
    c.shadowBlur=.014*S;c.shadowOffsetX=-.004*S
    const locked=H>W*1.25&&a.face.w>W*.27
    subject(c,W,H,a,locked?Math.max(1,z)+.024*travel:z*(1-.018*travel),locked?0:S*.036*travel)
    c.restore()
  }else if(a){
    const tall=H>W,frame=bounds(.052*W,H*(tall?.42:.17),W*(tall?.48:.30),H*(tall?.31:.57))
    soft(c,frame,.024*S,S)
    c.save();edge(c,frame,.024*S);c.clip()
    if(a.tile)a.tile(c,frame,.14)
    else place(c,a.raw,frame)
    c.restore()
    rim(c,frame,'#fffdf4d4',.004*S,.024*S)
  }
  if(climate){
    const j=s.phase??1,amplitude=clamp(z,.3,1)
    c.save();c.globalAlpha*=amplitude*(s.link&&s.prior!==j?smooth(t/.32):1)
    for(let i=0;i<27;i++){
      const front=i%3===0,vy=j===1?.94:.12
      const y=((seed(i+91)+life*vy*(.83+seed(60+i)*.4))%1.23-.12)*H
      const x=((2.2+seed(i+44)+(j===1?-.21*y/W:Math.sin(life*1.3+i)*.052))%1)*W
      if(a&&x>a.face.x-.02*S&&x<a.face.x+a.face.w+.02*S&&y>a.face.y-.02*S&&y<a.face.y+a.face.h+.02*S)continue
      if(j===1)path(c,[[x,y],[x-S*.018,y+S*.086]],front?'#c8eaff6a':'#e0eeff42',S*(front?.004:.002))
      if(j===2)circle(c,x,y,S*(front?.008:.004),front?'#f2f7ffc9':'#f4faff80')
      if(j===3&&i<6)glow(c,x,y,S*(.018+.021*seed(i+2)),'#ffecb073')
    }
    c.restore()
  }
}
function compare(c:Ctx,b:Rect,s:E19Visual,p:Pict,q:Pict,t:number,u:number,accent:string){
  const {w:W,h:H}=b,S=Math.min(W,H)
  const k=smooth((t-(s.cue??.43))/.46),z=s.scale??1,x=s.x??.5,y=s.y??.5
  const paint=(im:Pict,warm:boolean)=>{
    paper(c,b,accent)
    image(c,im,b,Math.max(1,z)+.023*u,x,y,s.fit==='contain')
    // 财报、设计校样等需保原色。反转时冷暖方向跟随台词的情绪。
    if(s.balance!=='neutral'){
      const gold=s.balance==='cool'?!warm:warm
      fill(c,b,gold?'#ffac3a1a':'#0b245c25')
    }
  }
  if(k===0)return paint(p,false)
  if(k===1)return paint(q,true)
  paint(p,false)
  const line=Array.from({length:38},(_,i)=>[(1.29*k-.048)*W-H*.108*(i/37)+S*(seed(i+7)-.5)*.017,H*i/37])
  c.save();c.beginPath();c.moveTo(-S,0);for(const a of line)c.lineTo(a[0],a[1]);c.lineTo(-S,H);c.closePath();c.clip()
  paint(q,true);c.restore()
  path(c,line,'#08132475',.019*S);path(c,line,white,.013*S);path(c,line,accent,.006*S)
}
function prop(c:Ctx,b:Rect,s:E19Visual,p:Pict,a:Cast19|undefined,t:number,accent:string){
  const {w:W,h:H}=b,S=Math.min(W,H),z=s.scale??1
  if(a)subject(c,W,H,{...a,cut:undefined})
  const enter=out(t/.28),bounce=Math.sin(Math.PI*clamp((t-.1)/.29)),settle=Math.sin(t*2.86)
  const face=a?.locked??a?.face,tall=H>W
  const center=face?face.x+face.w*.5:W*.48
  let right=(s.x??(center<=W*.53?.79:.21))>.5
  let size=Math.min(S*.74,S*.483*z)
  const sideSpace=(onRight:boolean)=>face?(onRight?W-face.x-face.w:face.x):W
  if(face&&tall&&sideSpace(right)<.295*W&&sideSpace(!right)>sideSpace(right)+.025*W)right=!right
  const roomy=sideSpace(right)-.059*W
  if(face&&tall)size=Math.min(size,clamp(roomy,.276*W,.45*W)*(1+.19*(z-1)))
  const frame=card(p,bounds(0,0,size,size))
  const aim=s.x??(right?.78:.22)
  const pad=.612*frame.w
  let x=clamp((right===(aim>.5)?aim:1-aim)*W,pad+.01*W,W-pad-.01*W)
  let y=clamp((s.y??(tall?.568:.43))*H,.63*frame.h,H*(s.clean?.986:.754)-.6*frame.h)
  // 只用该句的平均头框决定道具侧别与高度，人物转头时物件不跟着跳。
  if(face && y-.54*frame.h<face.y+face.h && y+.54*frame.h>face.y-.2*face.h){
    const edge=right?face.x+face.w+.025*S:face.x-.025*S
    if(roomy>frame.w*.946)x=right?clamp(x,edge+.511*frame.w,W-pad):clamp(x,pad,edge-.511*frame.w)
    else {
      x=right?W-pad:pad
      y=tall?clamp(face.y-.25*face.h-.52*frame.h,.62*frame.h,H*.21):Math.min(H*.752-frame.h*.5,face.y+face.h+.51*frame.h+.032*S)
    }
  }
  const sign=right?1:-1
  c.save();c.translate(x+sign*S*(tall?.014:.066)*(1-enter),y+S*(.032*(1-enter)+.007*settle))
  c.rotate(sign*(.091+.23*(1-enter)-.119*bounce)+.013*settle)
  const k=.74+.26*enter+.09*bounce;c.scale(k,k)
  c.shadowColor='#080d21ac';c.shadowBlur=.02*S;c.shadowOffsetY=.019*S
  const draw=()=>c.drawImage(p.img,-.5*frame.w,-.5*frame.h,frame.w,frame.h)
  draw()
  c.shadowColor='#fffff4cc';c.shadowBlur=.002*S
  for(const [sx,sy] of [[-1,0],[0,-1],[1,0],[0,1]]){
    c.shadowOffsetX=sx*S*.004;c.shadowOffsetY=sy*S*.004;draw()
  }
  c.restore()
  if(a && t<.78){
    c.save();c.globalAlpha*=1-smooth((t-.34)/.44)
    focusLine(c,x+frame.w*.28,y-frame.h*.37,.13*S,accent,t)
    c.restore()
  }
}
function model(c:Ctx,b:Rect,s:E19Visual,p:Pict,t:number,accent:string){
  const {w:W,h:H}=b,S=Math.min(W,H),enter=out(t/.43)
  const k=(s.scale??1)*(.928+.072*enter)
  const cx=W*(s.x??.5),cy=H*(s.y??(s.clean?.47:.4))
  const pic=card(p,bounds(0,0,W*.93*k,H*(s.clean?.86:.727)*k))
  const floorY=cy+pic.h*.47
  paper(c,b,accent);glow(c,cx,cy,S*.73,accent+'3b')
  c.save();c.translate(cx,floorY);c.scale(1,.113)
  const plate=c.createLinearGradient(0,-pic.w*.52,0,pic.w*.52)
  plate.addColorStop(0,'#ffffff07');plate.addColorStop(1,'#ffffff45')
  circle(c,0,0,pic.w*.58,plate);glow(c,0,0,pic.w*.46,'#040915de')
  c.restore()
  c.save();c.translate(cx,cy+S*(.05*(1-enter)+.008*Math.sin(t*3)))
  c.shadowColor='#050a175a';c.shadowBlur=.026*S
  c.drawImage(p.img,-pic.w*.5,-pic.h*.5,pic.w,pic.h);c.restore()
}
function pointer(c:Ctx,b:Rect,x:number,y:number,dt:number,accent:string){
  if(dt>.48)return
  const S=Math.min(b.w,b.h),k=out((dt+.47)/.47)
  c.save();c.globalAlpha*=smooth((dt+.47)/.16)*(1-smooth((dt-.21)/.27))
  cursor(c,x+S*(1-k)*(x>b.w*.6?-.29:.29),y+S*(1-k)*.18,S,clamp(dt/.37),accent)
  c.restore()
}
/** 人物退场后稍停，再沿露出的真实背景推近。时间跟随镜头剩余长度，短镜不加速追赶。 */
export function revealZoom19(s:E19Visual,dt:number,dur:number){
  const pace=s.tempo??1
  const remain=dur-(s.cue??.48)-.55/pace
  const scale=clamp(s.scale??1,1,1.45)
  if(remain<.4||s.fit==='contain'||scale<=1)return 1
  return 1+(scale-1)*smooth((dt-.55)/(Math.max(.85,remain)*pace))
}
function vanish(c:Ctx,b:Rect,s:E19Visual,p:Pict,a:Cast19|undefined,dt:number,accent:string,dur:number){
  const {w:W,h:H}=b,S=Math.min(W,H)
  const x=clamp(s.x??.52,.04,.96)*W,y=clamp(s.y??.49,.08,.87)*H
  const gone=smooth(dt/.135),beat=Math.sin(clamp((dt+.122)/.19)*Math.PI)
  paper(c,b,accent)
  image(c,p,b,(1+.042*gone)*revealZoom19(s,dt,dur),.5,.5,s.fit==='contain')
  if(a){
    if(a.cut){
      // 原地退成剪影。肩膀碰到画幅的素材也不会缩成一个有硬边的矩形。
      const after=smooth((dt-.26)/.24)
      if(a.ghost&&dt>=0&&after<1){
        c.save();c.shadowColor=accent;c.shadowBlur=.009*S
        c.globalAlpha*=1-after
        c.drawImage(a.ghost.img,0,0,W,H)
        mark(c,3,a.face.x+a.face.w*.5,a.face.y+.44*a.face.h,Math.min(S*.164,a.face.h*.36),accent,dt,Math.min(1,gone*1.6))
        c.restore()
      }
      if(gone<1){
        c.save();c.shadowColor=accent;c.shadowBlur=S*(.004+.012*beat)
        subject(c,W,H,a,1+.018*beat,0,0,1-gone)
        c.restore()
      }
    }else subject(c,W,H,a,1+.032*beat,0,0,1-smooth(dt/.28))
  }
  if(dt>=0&&dt<.46){
    c.save();c.globalAlpha*=1-smooth(dt/.46)
    for(let j=0;j<11;j++){
      const ang=tau*j/11,d=S*(.05+(.16+.12*seed(j+5))*out(dt/.4))
      path(c,[[x+Math.cos(ang)*d,y+Math.sin(ang)*d],[x+Math.cos(ang)*(d+S*.047),y+Math.sin(ang)*(d+S*.047)]],j%2?accent:white,.009*S)
    }
    c.restore()
  }
  pointer(c,b,x,y,dt,accent)
}
function sourcePage(c:Ctx,b:Rect,s:E19Visual,media:Pict[],dt:number,t:number,accent:string){
  const {w:W,h:H}=b,S=Math.min(W,H),read=s.action==='read'||s.action==='recorded'
  const p=media[read||dt<0?0:Math.min(media.length-1,Math.floor(dt*1.6)+1)]
  const x=s.x??.5,y=s.y??.5,z=Math.max(1,s.scale??1)
  paper(c,b,accent)
  const pad=s.clean?.029:.046,box=bounds(W*pad,H*pad,W*(1-2*pad),H*(s.clean?1-2*pad:.717))
  const frame=s.fit==='cover'?box:card(p,box),round=.015*S
  soft(c,frame,round,S,'#fcfcfc')
  const k=s.action==='recorded'?1:read?out(t/.55):smooth((dt+.13)/.37)
  const zoom=1+(z-1)*k
  const shot=place(c,p,frame,false,zoom,x,y,round)
  rim(c,frame,'#ffffff70',.002*S,round)
  if(!read)pointer(c,b,shot.x+shot.w*x,shot.y+shot.h*y,dt,accent)
}
/** 两三个并列例子按说话顺序把空间让给当前画面，保留其他镜头的连续运动。 */
export function reelBoxes19(W:number,H:number,count:number,phase:number,previous:number,progress:number){
  if(count<=1)return [bounds(0,0,W,H)]
  const rows=H>W*1.24
  const total=rows?H:W
  const large=count===2?.59:rows?.47:.418
  const rest=(1-large)/(count-1),boxes:Rect[]=[]
  let start=0
  for(let i=0;i<count;i++){
    const active=Number(i+1===phase)*progress+Number(i+1===previous)*(1-progress)
    const end=i===count-1?total:Math.round(start+total*(rest+active*(large-rest)))
    boxes.push(rows?bounds(0,start,W,end-start):bounds(start,0,end-start,H))
    start=end
  }
  return boxes
}
function reel(c:Ctx,b:Rect,pics:Pict[],s:E19Visual,t:number){
  const {w:W,h:H}=b,n=pics.length
  const phase=clamp(Math.round(s.phase??1),1,n)
  const prev=clamp(Math.round(s.prior??phase),1,n)
  const p=smooth(t/.258),cells=reelBoxes19(W,H,n,phase,prev,p)
  fill(c,b,dark)
  pics.forEach((pic,j)=>{
    const v=cells[j]!
    const k=Number(j+1===phase)*p+Number(j+1===prev)*(1-p)
    const x=s.x??.5,y=s.y??.5
    const t0=(s.elapsed??0)+t
    const z=(s.scale??1)*(1+.023*Math.sin(Math.min(1,t0/1.34)*Math.PI*.5))
    c.save();edge(c,v,0);c.clip()
    const contain=s.fit==='contain'
    if(contain){
      c.save();c.globalAlpha=.31
      image(c,pic,v,1.18,x,y,false);c.restore()
    }
    image(c,pic,v,contain?1:z,x,y,contain)
    c.globalAlpha*=1-k
    fill(c,v,'#07101b82')
    c.restore()
  })
}
function play(c:Ctx,b:Rect,p:Pict,s:E19Visual,t:number,accent:string){
  const {w:W,h:H}=b,S=Math.min(W,H),x=s.x??.5,y=s.y??.5
  const fit=s.fit==='contain'||s.fit===undefined&&Math.abs(Math.log((p.iw/p.ih)/(W/H)))>.8
  if(fit){
    paper(c,b,accent)
    c.save();c.globalAlpha*=.38;c.filter='blur('+S*.032+'px)'
    image(c,p,b,1.21,x,y,false)
    c.restore()
    const frame=card(p,b)
    const portrait=p.iw/p.ih<.815&&W/H>1.36&&s.fit!=='contain'
    const actual=portrait?bounds(frame.x-frame.w*.135,0,frame.w*1.27,H):frame
    soft(c,actual,0,S)
    return image(c,p,actual,Math.max(1,s.scale??1),x,y,false)
  }
  image(c,p,b,Math.max(1,s.scale??1)+.036*(s.link?1:out(t/.71)),x,y,false)
}
export function paintDirected19(c:Ctx,W:number,H:number,time:number,dur:number,s:E19Visual,media:Pict[],actor?:Cast19,defaultColor='#ffda58'){
  const pic=media[0];if(!pic)return
  const b=bounds(0,0,W,H),S=Math.min(W,H),pace=s.tempo??1
  const sec=Math.max(0,time),t=sec*pace,u=clamp(sec/Math.max(.12,dur))
  const dt=(sec-(s.cue??.48))*pace,accent=s.color||defaultColor
  c.save();edge(c,b,0);c.clip()
  switch(s.mode){
    case 'climate':case 'world':arrival(c,b,s,pic,actor,t,accent);break
    case 'contrast':compare(c,b,{...s,cue:(s.cue??.43)*pace},pic,media[1]??pic,t,u,accent);break
    case 'detail':inspection(c,b,pic,s,sec,dur,accent);break
    case 'cast':case 'case':ensemble(c,b,s,media,actor,t,accent);break
    case 'gallery':pageSpread(c,b,s,media,t,u,S,accent);break
    case 'prop':prop(c,b,s,pic,actor,t,accent);break
    case 'model':model(c,b,s,pic,t,accent);break
    case 'vanish':vanish(c,b,s,pic,actor,dt,accent,dur);break
    case 'screen':sourcePage(c,b,s,media,dt,t,accent);break
    default:if(media.length>1)reel(c,b,media,s,t);else play(c,b,pic,s,t,accent)
  }
  if(!s.clean)falloff(c,W,H)
  if(s.caption){
    c.textAlign='center';c.textBaseline='middle';c.font='900 '+S*.055+'px "Microsoft YaHei",sans-serif'
    c.lineWidth=S*.009;c.lineJoin='round';c.strokeStyle='#0e1222';c.strokeText(s.caption,W*.5,H*.716,W*.86)
    c.fillStyle=accent;c.fillText(s.caption,W*.5,H*.716,W*.86)
  }
  c.restore()
}
