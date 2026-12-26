import { coverAt } from './fxAdHost'
import { effectFont } from './effectFonts'
import { subjectRange } from './fxE11Masks'
import { clamp, E } from './motionLib/kit'
import type { Ctx, Pict } from './fxWgKit'

interface Behind {
  title:string; note?:string; center:number; gap:number; y:number; font:string; size:number
  subScale:number; lineGap:number; color:string; reveal:number
}

/** 两侧留白按当前透明层在字带内的覆盖计算。按整组词、同字号排版，不把半个字藏进脸里。 */
export function castTitle(c:Ctx,w:number,h:number,matte:Pict|null,options:Behind){
  const {title,note,center,gap,y,font,size,subScale,lineGap,color,reveal}=options
  const words=title.trim().split(/\s+/).filter(Boolean)
  if(!words.length)return
  const units=words.length>1?words:Array.from(words[0])
  const joiner=words.length>1&&/[a-z]/i.test(title)?' ':''
  const max=Math.min(size,h*(note ? .56/(1+lineGap+subScale):.53))
  const noteH=note?max*(lineGap+subScale):0
  const axis=clamp(y,h*.062+max/2,h*.938-max/2-noteH)
  const pad=.061*w
  const band=matte?subjectRange(matte,(axis+noteH*.5)/h,(max+noteH)/h,.092,w/h):null
  const safe=gap*.5*w
  const l=Math.max(0,Math.min(center*w-safe,band?(band[0]-.012)*w:w))
  const r=Math.min(w,Math.max(center*w+safe,band?(band[1]+.012)*w:0))
  const room=[Math.max(0,l-pad),Math.max(0,w-pad-r)]
  const width=(s:string,em:number)=>{c.font=effectFont(font,em);return c.measureText(s).width}
  const fit=(word:string,em:number,limit:number)=>Math.min(1,limit/Math.max(1,width(word,em)))*em
  const left=room[0]>=room[1]
  let strings=[title],em=fit(title,max,Math.max(...room))
  let spaces=[left?0:1]
  if(units.length>1&&Math.min(...room)>=w*.11){
    const mid=Math.ceil(units.length/2)
    const parts=[units.slice(0,mid).join(joiner),units.slice(mid).join(joiner)]
    const target=Math.min(...parts.map((part,i)=>fit(part,max,room[i])))
    if(target>=em*.83&&target>=Math.min(max,h*.078)){
      strings=parts;em=target;spaces=[0,1]
    }
  }
  // 近景填满字带时，把题字留在头顶的安全区。保留动态前景在最上层。
  if(em<h*.043&&room[0]+room[1]<w*.22){
    strings=[title];spaces=[2];em=fit(title,Math.min(max,h*.14),w-2*pad)
  }
  const mainY=spaces[0]===2?h*.138:axis
  const pos=(i:number,needed:number)=>{
    const side=spaces[i]
    if(side===2)return w*.5
    const inset=-(1-reveal)*Math.min(.19*w,needed*.72)
    return side?Math.min(w-pad-needed*.5,r+needed*.5+inset+w*.014):
      Math.max(pad+needed*.5,l-needed*.5-inset-w*.014)
  }
  const draw=(word:string,x:number,y:number,em:number,opacity:number)=>{
    c.save()
    c.globalAlpha*=opacity
    c.font=effectFont(font,em);c.textAlign='center';c.textBaseline='middle'
    c.shadowColor='#150f18bd';c.shadowBlur=h*.012;c.shadowOffsetY=h*.004
    c.fillStyle=color;c.fillText(word,x,y);c.restore()
  }
  for(const [i,part]of strings.entries()){
    const ww=width(part,em)
    draw(part,pos(i,ww),mainY,em,1)
  }
  if(note){
    const posIndex=strings.length===2&&room[1]>room[0]*1.5?1:0
    const limit=spaces[posIndex]===2?w-2*pad:room[spaces[posIndex]]
    const ww=width(strings[posIndex],em)
    const sub=fit(note,em*subScale,Math.min(limit,Math.max(ww,w*.19)))
    const x=pos(posIndex,Math.max(ww,width(note,sub)))
    draw(note,x,mainY+(em+sub)*.5+lineGap*em,sub,E.out3(clamp((reveal-.18)/.72)))
  }
}

/** 后视镜边框留在汽车上，内景在同一位置连续换景。出镜由内侧曲面逐渐铺平。 */
export function driveGlass(c:Ctx,w:number,h:number,p:Pict,cx:number,cy:number,width:number,
  edge:number,opening:number,dir:number,matched:boolean){
  const a=opening,b=1-a
  const x=cx*b+w*(.5*a+dir*.03*Math.sin(Math.PI*a)),y=cy*b+h*.5*a
  const W=width*b+w*a,H=Math.min(h*.72,width*.696)*b+h*a
  const rim=Math.max(.001,edge)*b
  c.save();c.translate(x,y);c.rotate(-.051*b)
  const housing=(grow:number)=>{
    const u=W*.5+grow,v=H*.5+grow
    c.beginPath();c.moveTo(-u,-v*(1-.18*b))
    c.bezierCurveTo(-u,-v,-.75*u,-v,u*(1-.13*b),-v)
    c.quadraticCurveTo(u,-v,u,-v*(1-.29*b))
    c.lineTo(u,v*(1-.31*b));c.quadraticCurveTo(u,v,u*(1-.33*b),v)
    c.lineTo(-u*(1-.18*b),v);c.quadraticCurveTo(-u,v,-u,v*(1-.24*b));c.closePath()
  }
  if(b>.001){
    c.save();c.globalAlpha*=b
    c.fillStyle='#171a21';c.strokeStyle='#0d1116';c.lineWidth=.108*H
    c.beginPath();c.moveTo(W*.29,H*.39);c.lineTo(W*.59,H*.68);c.lineTo(w,H*.79);c.stroke()
    c.shadowColor='#030508a9';c.shadowBlur=h*.05;c.shadowOffsetY=h*.02
    housing(h*.037*b+rim);c.fill();c.shadowColor='#0000'
    const g=c.createLinearGradient(0,-H*.5,0,H*.5)
    g.addColorStop(0,'#91a6ad');g.addColorStop(.18,'#0b0f18');g.addColorStop(.82,'#222930');g.addColorStop(1,'#839693')
    c.fillStyle=g;housing(h*.021*b+rim);c.fill()
    c.fillStyle='#0c1116';housing(rim);c.fill()
    c.restore()
  }
  housing(0);c.clip()
  const zoom=1+.038*b+(matched?0:.16)*Math.sin(Math.PI*a)
  coverAt(c,p.img,p.iw,p.ih,-W*.5,-H*.5,W,H,.5,.5,zoom)
  const shine=c.createLinearGradient(-W*.45,-H*.4,W*.51,H*.41)
  shine.addColorStop(0,'#e4f7ff52');shine.addColorStop(.47,'#88c8ee09');shine.addColorStop(1,'#0d203846')
  c.globalAlpha*=b;c.fillStyle=shine;c.fillRect(-W*.5,-H*.5,W,H)
  c.restore()
}
