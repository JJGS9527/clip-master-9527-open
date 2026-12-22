/** 动态重音不改变口语的阅读顺序。只处理新版默认九种排法，手工指定其他排法走原有组件。 */
import type { Ctx } from './pushKit'
import type { TrackStyle } from './trackStyles'
import type { ChestKind } from './trackKit'
type Piece={word:string;key:boolean}
const allowed=new Set<ChestKind>(['keyBig','keyBigSmallAbove','keyBigSmallBelow','keySandwich','centerKey','keySpaced','keyDot','keyGlow','keyTilt'])
const clamp=(x:number,a=0,b=1)=>Math.max(a,Math.min(x,b))
/** 只有句首或句尾才换到单独一排，中间的词保留在原位。中英混排保留空格。 */
export function subtitleRows19(marked:string,kind:ChestKind,oneLine=false){
  const parts=marked.split('**').map((word,i)=>({word,key:i%2===1})).filter(p=>p.word.length)
  if(!oneLine&&parts.length===2){
    if(kind==='keyBigSmallAbove'&&parts[1].key||kind==='keyBigSmallBelow'&&parts[0].key||kind==='keySandwich')return parts.map(part=>[part])
  }
  return [parts]
}
export function subtitle19(c:Ctx,W:number,H:number,st:TrackStyle,kind:ChestKind,text:string,t:number,pos:{x:number;y:number},scale:number,split:boolean,light:boolean,role?:string){
  if(!allowed.has(kind))return false
  if(!text)return true
  const {cfg}=st,pen=light?st.penFull:st.pen
  const rows=subtitleRows19(text,kind,split)
  const short=Array.from(text.replace(/\*\*/g,'')).length<=5
  const tall=H>W,S=Math.min(W,H)
  const x=clamp(pos.x,.235*W,.765*W)
  const width=Math.min(2*Math.min(x-.051*W,W*.949-x),S*(tall?.89:1.49))
  const height=Math.min(H*(split?.097:rows.length>1?.196:.142),2*(H*.967-pos.y))
  const cfgFont=(key:boolean)=>'"'+(key?cfg.head:cfg.family).replace(/"/g,'')+'","Microsoft YaHei",sans-serif'
  const font=(piece:Piece,sz:number)=>(piece.key?cfg.headW:Math.max(650,cfg.bodyW))+' '+sz+'px '+cfgFont(piece.key)
  const keySize=kind==='centerKey'&&short?1.41:kind==='keySpaced'?1.22:kind==='keyBig'?1.38:1.29
  const defaultSize=S*(tall?.056:.053)*scale*(role==='hook'&&short?1.09:1)
  const pulse=clamp(t/.235),pop=Math.sin(Math.PI*pulse)
  c.save()
  const plans=rows.map(row=>{
    let w=0,h=0
    const parts=row.map(p=>{
      const size=defaultSize*(p.key?keySize:rows.length===2?.815:short?1.105:1)
      c.font=font(p,100)
      const letters=kind==='keySpaced'&&p.key?Array.from(p.word):[p.word]
      const units=letters.map(word=>({word,w:c.measureText(word).width*size/100}))
      const gap=.06*size
      const span=units.reduce((v,letter)=>v+letter.w,0)+gap*(units.length-1)+size*.056
      const offset=w;w+=span;h=Math.max(h,size)
      return {p,units,offset,size,gap,span}
    })
    return {parts,w,h}
  })
  const naturalH=plans.reduce((v,k)=>v+k.h,0)+defaultSize*(rows.length>1?.21:0)
  const k=Math.min(1,width/(Math.max(1,...plans.map(r=>r.w))*1.046),Math.max(1,height)/(naturalH*1.065))
  const y=clamp(pos.y,.052*H+naturalH*k*.5,H*.948-naturalH*k*.5)
  c.translate(x,y+defaultSize*.09*(1-pulse)**3);c.scale(k,k)
  let top=-naturalH/2
  c.lineJoin='round';c.lineCap='round';c.textAlign='center';c.textBaseline='middle'
  for(const row of plans){
    for(const item of row.parts){
      const {p,size,span,offset,units,gap}=item
      c.save();c.translate(offset-row.w/2+span/2,top+row.h/2+size*.057+(row.h-size)*.15)
      if(p.key){
        const jump=1+.046*pop
        c.translate(0,-pop*.048*size);c.scale(jump,jump)
        if(kind==='keyTilt')c.rotate(-.026-.048*pop)
        if(kind==='keyDot'){
          c.fillStyle=pen.accent
          c.beginPath();c.arc(0,-size*.603,size*(.047+.037*pop),0,Math.PI*2);c.fill()
        }
      }
      c.font=font(p,size)
      const col=p.key?pen.accent:pen.ink
      c.fillStyle=col
      const weight=size*(p.key?.024:.019)
      let left=-span/2+size*.028
      for(const unit of units){
        const at=left+unit.w*.5
        c.save()
        if(!light){
          c.strokeStyle='#060817eb';c.lineWidth=weight*2.76
          const shadow=cfg.textShadow??0
          if(shadow>0){
            c.shadowColor='#050717bc';c.shadowBlur=size*shadow*.72;c.shadowOffsetY=size*.069
          }
          c.strokeText(unit.word,at,0)
        }
        c.restore()
        if(p.key&&(kind==='keyGlow'||cfg.glowK>0)){
          c.shadowBlur=size*((kind==='keyGlow'?.124:0)+cfg.glowK*.11)
          c.shadowColor=pen.accent
        }
        c.lineWidth=weight;c.strokeStyle=col;c.strokeText(unit.word,at,0);c.fillText(unit.word,at,0)
        left+=unit.w+gap
      }
      c.restore()
    }
    top+=row.h+defaultSize*.21
  }
  c.restore()
  return true
}
