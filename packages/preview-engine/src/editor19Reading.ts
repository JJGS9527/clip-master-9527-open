/** 人物叙事 · 竖屏实拍/演示。人物框与连续演示的分段取景同步，阅读区不跟着脸跳动。 */
import type { Ctx, Pict } from './pushKit'
import type { TrackStyle } from './trackStyles'
import { bounds, edge, place, type E19Visual } from './editor19Media'
import { paintDirected19, type Cast19 } from './editor19Stage'
import { drawProp19, PROPS19, suggestedProp, type Prop19 } from './editor19Props'
type Window = ReturnType<typeof bounds>
const clamp=(v:number,min=0,max=1)=>Math.min(max,Math.max(min,v))
const ease=(t:number)=>{const k=clamp(t);return k*k*(3-2*k)}
const lineFace=(family:string)=>'"'+family.replace(/"/gu,'')+'","Microsoft YaHei",sans-serif'
export function mobileAreas19(W:number,H:number,right:boolean){
  const square=H<1.51*W
  const top=H*(square?.445:.46)
  const window=bounds(W*(right?.522:.053),H*.61,W*.425,H*.315)
  const note=bounds(W*(right?.053:.523),H*.612,W*.425,H*.308)
  return {window,note,top,subY:top+H*.061}
}
function chunks(s:string){
  const chars=Array.from(s.trim())
  if(chars.length<7)return [s]
  let mid=Math.ceil(chars.length*.5)
  const legalBreak=(n:number)=>!/^[a-zA-Z\d.]{2}$/.test((chars[n-1]??'')+(chars[n]??''))
  const k=[mid,mid-1,mid+1,mid-2,mid+2].find(n=>legalBreak(n))
  if(k===undefined)return [s]
  return [chars.slice(0,k).join('').trim(),chars.slice(k).join('').trim()].filter(Boolean)
}
function noteText(c:Ctx,text:string,rect:Window,st:TrackStyle,t:number){
  const lines=chunks(text),{x,y,w,h}=rect,cf=st.cfg
  c.save();c.translate(x+w/2,y+h*.5)
  const font=(size:number)=>cf.headW+' '+size+'px '+lineFace(cf.head)
  c.font=font(100)
  const sz=Math.min(h*.79/lines.length,w*.26,100*w*.978/Math.max(...lines.map(s=>c.measureText(s).width),1))
  const k=ease(t/.21),factor=.945+.055*k
  c.scale(factor,factor)
  c.textAlign='center';c.textBaseline='middle'
  c.font=font(sz);c.lineJoin='round';c.lineWidth=sz*.036
  c.shadowColor='#07061689';c.shadowBlur=.055*sz;c.shadowOffsetY=.052*sz
  for(const [i,v] of lines.entries()){
    c.fillStyle=i===lines.length-1?st.pen.accent:'#fffaf0'
    c.strokeStyle=c.fillStyle
    const offset=sz*(1.16*(i-(lines.length-1)*.5)+.07+.09*(1-k))
    c.strokeText(v,0,offset);c.fillText(v,0,offset)
  }
  c.restore()
}
function proof(c:Ctx,slot:Window,s:E19Visual,pics:Pict[],t:number,key:string,st:TrackStyle){
  const {x,y,w,h}=slot
  const kind:Prop19|undefined=s.illustration==='source'?undefined
    :s.illustration&&Object.hasOwn(PROPS19,s.illustration)?s.illustration as Prop19:suggestedProp(key)
  const accent=st.pen.accent
  c.save()
  if(kind){
    const k=ease(t/.26),scale=Math.min(w*.93/240,h*.95/210)*(.84+.16*k)
    c.translate(x+.5*w,y+h*(.52+.065*(1-k)));c.scale(scale,scale)
    drawProp19(c,kind,t,accent,'#111624','#fff9ef',s.tempo??1,-.04,4)
  }else{
    // 没有对应图形时，截取同一事件当前帧的局部。对比、选证物、点击后跟随本次选中项。
    const dt=(t-(s.cue??.48))*(s.tempo??1)
    const index=s.mode==='case'?(s.phase??1)-1:s.mode==='screen'&&dt>=0&&s.action!=='read'&&s.action!=='recorded'?Math.floor(dt*1.6)+1:s.mode==='contrast'&&dt>.25?1:0
    const p=pics[clamp(index,0,pics.length-1)]
    const b=bounds(x+.045*w,y+.038*h,.91*w,.88*h)
    const r=.048*w
    c.save();c.shadowColor='#080b1684';c.shadowBlur=w*.071;c.shadowOffsetY=h*.041
    edge(c,b,r);c.fillStyle='#ffffff20';c.fill();c.restore()
    place(c,p,b,s.mode==='model',s.mode==='model'?1:1.42,s.x??.5,s.y??.5,r)
    edge(c,b,r);c.strokeStyle='#fff9ec99';c.lineWidth=.006*w;c.stroke()
  }
  c.restore()
}
function participant(c:Ctx,W:number,H:number,frame:Window,a:Cast19,progress:number){
  const mix=(x:number,y:number)=>x+(y-x)*progress
  const win=bounds(frame.x*progress,frame.y*progress,mix(W,frame.w),mix(H,frame.h))
  const radius=progress*W*.04
  c.save()
  c.shadowColor='#0409148c';c.shadowBlur=.044*W;c.shadowOffsetY=.015*W
  edge(c,win,radius);c.fillStyle='#121722';c.fill();c.restore()
  c.save();edge(c,win,radius);c.clip()
  if(a.tile)a.tile(c,win,.126,false,progress)
  else place(c,a.raw,win)
  c.restore()
  if(progress>0){
    c.save();c.globalAlpha*=progress;edge(c,win,radius);c.lineWidth=.004*W;c.strokeStyle='#fff6e4ac';c.stroke();c.restore()
  }
}
/** 连续演示只替换上方素材和同侧的图解，人物在整个段落使用同一个三帧平均取景框。 */
export function paintReading19(c:Ctx,W:number,H:number,t:number,dur:number,s:E19Visual,pics:Pict[],a:Cast19,style:TrackStyle,sub:string,fromHost:boolean,toHost:boolean){
  const {top,window,note,subY}=mobileAreas19(W,H,s.side==='right')
  const grad=c.createLinearGradient(W,top,0,H)
  grad.addColorStop(0,style.cfg.paper);grad.addColorStop(1,'#0b0e18')
  c.fillStyle=grad;c.fillRect(0,0,W,H)
  paintDirected19(c,W,top,t,dur,{...s,clean:true,caption:''},pics,undefined,style.pen.accent)
  const key=s.focus||s.caption||sub.match(/\*\*(.+?)\*\*/)?.[1]||''
  const word=s.imageOnly?'':key
  const hasImage=s.inset!==false
  const titleHeight=hasImage?Math.min(note.h*(word.length>6?.42:.337),W*.195):note.h
  if(word)noteText(c,word,bounds(note.x,note.y,note.w,titleHeight),style,t)
  if(hasImage){
    const delta=word?titleHeight:0
    proof(c,bounds(note.x,note.y+delta,note.w,note.h-delta),s,pics,t,key,style)
  }
  const span=Math.min(.238,dur*.24)
  const progress=Math.min(fromHost?ease(t/span):1,toHost?ease((dur-t)/span):1)
  participant(c,W,H,window,a,progress)
  return {subY:H*.776+(subY-H*.776)*progress,subX:W/2}
}
