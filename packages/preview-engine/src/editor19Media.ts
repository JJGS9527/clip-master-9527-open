/** 情节素材合成。时间线、整片效果、动效窗口共用这一套坐标和局部时间。 */
import type { Ctx, Pict } from './pushKit'
import { weather } from './editor19Shot'

export const MEDIA_MODES = {
  world:'实景换场', contrast:'同镜反差', detail:'放大取证', cast:'角色接话', gallery:'画报接景',
  prop:'道具回应', climate:'天气入镜', case:'证物揭晓', vanish:'选中消失',
  screen:'操作特写', replay:'结果回放', model:'模型转台'
} as const
export type MediaMode=keyof typeof MEDIA_MODES
export type E19Visual = {
  periods?:number[];stagger?:number;caseTheme?:'folder'|'vinyl';unknownIndex?:number
  object?:{x?:number;y?:number;size?:number;angle?:number;reach?:number;alpha?:number;edgeY?:number;warmth?:number;projection?:'cup'|'alpha'|'none'}
  film?:number;take?:string;line?:string;names?:string[];keep?:number[];keepKeys?:number[][];keepFeather?:number;externalCast?:boolean
  mode:MediaMode; inputs?:string[]; count?:number; x?:number; y?:number; scale?:number; tempo?:number
  balance?:string;mount?:'album'|'street';revision?:number;layout?:string;side?:string;fit?:string;inset?:boolean;illustration?:string
  link?:boolean;prior?:number;elapsed?:number;action?:string;focus?:string;imageOnly?:boolean
  clean?:boolean; color?:string; cue?:number; phase?:number; caption?:string
}
type Box={x:number;y:number;w:number;h:number}
type Actor={raw:Pict;cut?:Pict;face:Box}
const clamp=(n:number)=>Math.max(0,Math.min(1,n))
const smooth=(n:number)=>{const p=clamp(n);return p*p*(3-2*p)}
export const bounds=(x:number,y:number,w:number,h:number)=>({x,y,w,h})
export function edge(c:Ctx,b:Box,r:number){
  c.beginPath();c.roundRect(b.x,b.y,b.w,b.h,Math.max(0,r))
}
export function place(c:Ctx,p:Pict,b:Box,fit=false,z=1,x=.5,y=.5,r=0){
  const k=(fit?Math.min:Math.max)(b.w/p.iw,b.h/p.ih)*z
  const w=p.iw*k,h=p.ih*k
  const box=bounds(b.x+(b.w-w)*x,b.y+(b.h-h)*y,w,h)
  c.save();edge(c,b,r);c.clip();c.drawImage(p.img,box.x,box.y,w,h);c.restore()
  return box
}
export function cursor(c:Ctx,x:number,y:number,S:number,k:number,accent:string){
  c.save();c.translate(x,y)
  const v=S*.052*(1-.24*Math.sin(Math.PI*clamp(k*3)))
  if(k>0&&k<1){c.save();c.globalAlpha*=1-k;c.strokeStyle=accent;c.lineWidth=S*.009;c.beginPath();c.arc(0,0,S*(.018+.09*k),0,7);c.stroke();c.restore()}
  c.scale(v,v);c.rotate(-.25)
  c.beginPath();c.moveTo(0,0);for(const [a,b] of [[.72,.78],[.4,.77],[.55,1.1],[.34,1.18],[.2,.83],[-.02,1.05]] as const)c.lineTo(a,b)
  c.closePath();c.fillStyle='white';c.strokeStyle='#10151c';c.lineJoin='round';c.lineWidth=.09;c.stroke();c.fill();c.restore()
}
export function paintMedia(c:Ctx,W:number,H:number,time:number,dur:number,s:E19Visual,media:Pict[],actor?:Actor,defaultColor='#ffdb54'){
  const pic=media[0]
  if(!pic)return
  const tall=H>W*1.12,S=Math.min(W,H),full=bounds(0,0,W,H)
  const t=Math.max(0,time),u=clamp(t/Math.max(.12,dur)),speed=s.tempo??1
  const enter=1-(1-clamp(t*speed/.48))**3,z=s.scale??1
  const accent=s.color||defaultColor,x=s.x??.5,y=s.y??.5,phase=s.phase??1
  const event=s.cue??.48,dt=(t-event)*speed
  const fill=(b:Box,color:string,r=0)=>{c.fillStyle=color;edge(c,b,r);c.fill()}
  const line=(b:Box,color:string,width:number,r=0)=>{c.strokeStyle=color;c.lineWidth=width;edge(c,b,r);c.stroke()}
  const backdrop=()=>{
    const grad=c.createRadialGradient(W*.52,H*.4,0,W*.52,H*.4,Math.max(W,H)*.75)
    grad.addColorStop(0,accent+'37');grad.addColorStop(1,'#101324')
    fill(full,'#111725');c.fillStyle=grad;c.fillRect(0,0,W,H)
  }
  const glass=(b:Box)=>{c.save();c.shadowColor='#0009';c.shadowBlur=S*.05;c.shadowOffsetY=.024*S;fill(b,'#151c2b',S*.016);c.restore()}
  const target=(X:number,Y:number)=>{
    const k=smooth(1+dt/.45);cursor(c,X+(1-k)*S*.2,Y+(1-k)*S*.16,S,dt/.45,accent)
  }
  const still=(p:Pict,b=full,zoom=1)=>place(c,p,b,false,zoom,x,y)
  c.save()
  if(s.mode==='world'||s.mode==='climate'){
    still(pic,full,Math.max(1,actor?.cut?1:z)+.07*u*speed+.06*(1-enter))
    if(actor?.cut){
      const k=z*(.96+.04*enter),cx=W*.5,cy=H
      c.save();c.translate(cx+S*.05*(1-enter),cy);c.scale(k,k);c.drawImage(actor.cut.img,-cx,-cy,W,H);c.restore()
    }
    if(actor&&!actor.cut){
      const b=bounds(W*.055,H*.18,W*(tall?.52:.36),H*(tall?.31:.54))
      glass(b);place(c,actor.raw,b,false,1,.5,.5,.026*S)
      line(b,accent,S*.005,.026*S)
    }
    if(s.mode==='climate')weather(c,W,H,t*speed,phase,Math.min(1,z)*enter)
  }else if(s.mode==='contrast'){
    const a=media[1]??pic,slide=smooth(dt/.52)
    still(pic,full,z*(1+.045*u))
    c.save();c.beginPath();c.moveTo(-W*.12,0);c.lineTo(W*1.15*slide,0);c.lineTo(W*(1.15*slide-.15),H);c.lineTo(-.2*W,H);c.clip()
    still(a,full,z*(1+.045*u));c.globalAlpha*=.13;fill(full,accent);c.restore()
  }else if(s.mode==='detail'){
    const b=still(pic,full,1.02+.05*u)
    // 动效窗口独立放大时让镜片略随倍率扩展，实物的边缘也能看清。原版整片沿用原镜径。
    const R=S*.224*enter*(s.clean?1+Math.min(.145,(z-1)*.11):1),tx=b.x+x*b.w,ty=b.y+y*b.h
    const cx=Math.max(R+8,Math.min(W-R-8,tx)),cy=Math.max(R+8,Math.min(.79*H-R,ty))
    c.save();c.beginPath();c.arc(cx,cy,R,0,7);c.clip()
    const k=1+z*enter
    c.drawImage(pic.img,cx-(tx-b.x)*k,cy-(ty-b.y)*k,b.w*k,b.h*k);c.restore()
    c.beginPath();c.arc(cx,cy,R,0,7);c.strokeStyle=accent;c.lineWidth=.009*S;c.stroke()
    c.beginPath();c.moveTo(cx+.71*R,cy+.71*R);c.lineTo(cx+1.13*R,cy+1.13*R);c.strokeStyle='#fff';c.lineCap='round';c.lineWidth=.024*S;c.stroke()
  }else if(s.mode==='cast'||s.mode==='case'){
    backdrop()
    const members=s.mode==='cast'&&actor?[actor.raw,...media]:media
    const count=members.length,gap=S*.017,top=H*.093
    const cols=count>4?3:tall&&count>1?2:count,rows=Math.ceil(count/cols)
    const w=(W*.93-(cols-1)*gap)/cols,h=(H*.66-(rows-1)*gap)/rows
    const active=Math.min(count-1,Math.max(0,phase-1))
    members.forEach((p,j)=>{
      const focus=j===active,anim=smooth((t*speed-.086*j)/.32)
      const b=bounds(W*.035+(j%cols)*(w+gap),top+Math.floor(j/cols)*(h+gap)+(1-anim)*H*.2-(focus?.018*H:0),w,h)
      c.save();c.globalAlpha=anim;glass(b)
      place(c,p,b,false,Math.max(1,z)*(focus?1.05+.05*u:1),x,y,.015*S)
      if(!focus){c.globalAlpha*=.48;fill(b,'#081021',.015*S)}
      else line(b,accent,.006*S,.015*S)
      c.restore()
    })
  }else if(s.mode==='gallery'){
    backdrop()
    const w=Math.min(W*.8,H*1.04)*z,h=Math.min(H*.68,w*1.21)
    const n=media.length,focus=Math.min(n-1,Math.floor(u*n))
    for(let j=0;j<n;j++){
      const k=(focus+j+1)%n,p=media[k]!,off=k-focus
      c.save();c.translate(W*x+off*w*.42,H*y-.065*H+S*.17*(1-enter));c.rotate(off*.145-.033+.052*u)
      const b=bounds(-w/2,-h/2,w,h)
      glass(b);fill(b,'#f8f3e9');place(c,p,bounds(b.x+S*.014,b.y+S*.014,w-S*.028,h-S*.028),false,1.015+.045*u)
      if(off){c.globalAlpha=.34;fill(b,'#161520')}
      c.restore()
    }
  }else if(s.mode==='prop'||s.mode==='model'){
    const obj=s.mode==='prop'
    if(obj&&actor)place(c,actor.raw,full)
    else if(!obj){
      backdrop();c.save();c.translate(.5*W,H*.68);c.scale(1,.21)
      for(let k=0;k<3;k++){c.strokeStyle=accent;c.globalAlpha=.55-k*.12;c.lineWidth=S*.005;c.beginPath();c.ellipse(0,0,S*(.28+k*.05)*z,S*(.28+k*.05)*z,0,t*speed+k,t*speed+5.4+k);c.stroke()}
      c.restore()
    }
    const q=S*z*(obj?.43:.69)*(enter+.12*Math.sin(enter*Math.PI))
    const isLeft=actor&&actor.face.x+actor.face.w/2>W*.5
    const cx=W*(s.x??(obj?(isLeft?.21:.79):.5)),cy=H*(s.y??.41)+Math.sin(t*4*speed)*.012*S
    c.save();c.translate(cx,cy);c.rotate(obj?.09*Math.sin(t*4*speed):0)
    c.shadowColor='#01061566';c.shadowBlur=.025*S;c.shadowOffsetY=.024*S
    place(c,pic,bounds(-q/2,-q/2,q,q),true,1,.5,.5,.03*S)
    c.restore()
  }else if(s.mode==='vanish'){
    // 使用同机位的空场或结果画面，点击后沿轮廓收走原人物。
    still(pic)
    if(actor){
      const k=1-smooth(dt/.28)
      c.save();c.translate(W*x,H*y);c.scale(k,k);c.globalAlpha=k
      c.shadowBlur=S*.017;c.shadowColor=accent
      c.drawImage((actor.cut??actor.raw).img,-W*x,-H*y,W,H);c.restore()
    }
    target(W*x,H*y)
  }else if(s.mode==='screen'){
    backdrop()
    const box=bounds(.048*W,.062*H,.904*W,.692*H)
    const frame=media[Math.min(media.length-1,Math.floor(Math.max(0,dt)*1.6)+(dt>0?1:0))]!
    const k=Math.min(box.w/frame.iw,box.h/frame.ih),w=k*frame.iw,h=k*frame.ih
    const b=bounds((W-w)/2,box.y+(box.h-h)*.5,w,h)
    glass(b)
    const out=place(c,frame,b,true,1+(z-1)*enter,x,y,S*.014)
    line(b,'#ffffffae',S*.004,S*.014)
    target(out.x+x*out.w,out.y+y*out.h)
  }else{
    // 竖拍人物放进横屏时保留完整头肩，左右用同一素材的暗景延展。
    if(W/H>1.3 && pic.iw/pic.ih<.83){
      c.save();c.filter='blur('+S*.023+'px)';still(pic,full,1.16);c.restore()
      fill(full,'#131721a6')
      const b=bounds(W*.265,0,W*.47,H)
      place(c,pic,b,false,Math.max(1,z)+.035*enter,x,y)
    }else still(pic,full,Math.max(1,z)+.06*enter)
  }
  // 只在有字幕的整片里为下方留对比，不遮挡证据或操作目标。
  if(actor && !s.clean){
    const g=c.createLinearGradient(0,.67*H,0,H);g.addColorStop(0,'#06071700');g.addColorStop(1,'#060717ae')
    c.fillStyle=g;c.fillRect(0,H*.67,W,H*.33)
  }
  if(s.caption){
    c.textAlign='center';c.textBaseline='middle';c.font='900 '+S*.052+'px "Microsoft YaHei",sans-serif'
    c.lineWidth=S*.009;c.lineJoin='round';c.strokeStyle='#0e1222';c.strokeText(s.caption,W*.5,H*.752,W*.88)
    c.fillStyle=accent;c.fillText(s.caption,W*.5,H*.752,W*.88)
  }
  c.restore()
}

