/** 只给动效面板提供的取景示例。画面用本地矢量绘制，绝不写进工程或在导出缺图时兜底。 */
import { box, ellipse, gradient, rect, linePath, txt, rand, bold, type Ctx, type Pict } from './kit'

const cache=new Map<string,Pict>()
function landscape(c:Ctx,w:number,h:number,night:boolean){
  const sun=night?'#c7eaff':'#ffe18c'
  rect(c,box(0,0,w,h),gradient(c,0,0,0,h,...(night?['#0c203a','#4284a4','#0c253d']:['#a5354d','#ffb76f','#466175'])))
  ellipse(c,.64*w,.315*h,.115*w,.115*w,sun)
  for(let j=0;j<24;j++){
    const x=j*w/23,y=h*(.47+rand(j*5)*.31)
    rect(c,box(x,y,w*.071,h-y),j%3===0?'#37435b':'#15293a')
    for(let k=1;k<=7;k++)if(rand(j*37+k)>.43)rect(c,box(x+.012*w,y+k*.04*h,.014*w,.018*h),sun)
  }
  linePath(c,[[0,h],[.61*w,h*.71],[.68*w,h*.71],[w*.87,h]],'#716c71',0,true)
  linePath(c,[[w*.454,h],[.645*w,h*.71]],sun,.009*w)
}
function sketch(c:Ctx,w:number,h:number,key:string){
  const b=box(0,0,w,h)
  if(key==='speaker'){
    const x=.5*w
    ellipse(c,x,.54*h,.252*w,.33*h,'#201f39')
    ellipse(c,x,.97*h,.46*w,.318*h,'#246788')
    rect(c,box(.44*w,.478*h,.12*w,.219*h),'#efb489',.03*w)
    ellipse(c,x,.391*h,.195*w,.156*h,'#fccba2')
    ellipse(c,x,.289*h,.204*w,.071*h,'#211e34')
    for(const z of [-1,1])ellipse(c,x+z*.076*w,.409*h,.014*w,.011*h,'#201d32')
    c.strokeStyle='#bf5d47';c.lineWidth=w*.012;c.beginPath();c.arc(x,.451*h,w*.035,.12,2.96);c.stroke()
  }else if(key==='report'||key==='letter'){
    const hot=key==='report'?'#be402e':'#147483'
    rect(c,b,'#fffdf2');rect(c,box(.11*w,.12*h,w*.49,h*.052),hot)
    for(let j=0;j<12;j++){
      const y=h*(.236+.054*j)
      if(j===4)rect(c,box(.35*w,y-.012*h,.27*w,h*.039),'#ffda64')
      for(let k=0;k<4;k++)rect(c,box((.102+.206*k)*w,y,w*(.146+.031*rand(j*7+k)),.014*h),'#273747')
    }
  }else if(key==='left'||key==='right'){
    const left=key==='left',x=(left?.528:.456)*w
    rect(c,b,left?'#278286':'#ee885c')
    ellipse(c,x,.926*h,w*.42,.35*h,left?'#ffd481':'#173048')
    ellipse(c,x,.397*h,.183*w,.238*h,'#1c253c')
    ellipse(c,x,.416*h,.136*w,.182*h,left?'#f3b281':'#ad6244')
    for(const z of [-1,1])ellipse(c,x+(z*.063+(left?.017:-.017))*w,.41*h,.014*w,.018*h,'#101828')
    c.strokeStyle='#1c2638';c.lineWidth=w*.009;c.beginPath();c.arc(x,.462*h,w*.037,.24,2.83);c.stroke()
  }else if(key==='car'){
    linePath(c,[[.08*w,.659*h],[.11*w,.461*h],[.271*w,.397*h],[.42*w,.224*h],[.733*w,.219*h],[.898*w,.437*h],[.96*w,.646*h]],'#dc531d',0,true)
    linePath(c,[[.35*w,.413*h],[.46*w,.268*h],[.711*w,.268*h],[.797*w,.408*h]],'#253847',0,true)
    for(const x of [.284*w,.761*w]){
      ellipse(c,x,.653*h,w*.102,w*.102,'#121c27')
      ellipse(c,x,.653*h,w*.048,w*.048,'#ffedba')
    }
  }else if(key==='card'){
    c.save();c.translate(w*.5,h*.5);c.rotate(-.04)
    rect(c,box(-.34*w,-.435*h,w*.685,h*.568),'#087e64',w*.028)
    rect(c,box(-.428*w,-.117*h,w*.856,h*.528),'#e5522b',w*.048)
    rect(c,box(-.392*w,-.081*h,w*.784,h*.45),'#ff8538',w*.044);c.restore()
  }else if(key==='coffee'){
    c.beginPath();c.arc(.68*w,.57*h,.152*w,0,Math.PI*2);c.lineWidth=w*.061;c.strokeStyle='#a51c28';c.stroke()
    rect(c,box(.138*w,.248*h,.559*w,.58*h),'#cc352e',w*.127)
    ellipse(c,.42*w,.29*h,.279*w,.108*h,'#fff3dd')
    ellipse(c,.42*w,.303*h,.243*w,.085*h,'#432119')
  }else if(key==='button'||key==='key'){
    if(key==='key')rect(c,b,'#132336')
    c.save();c.translate(w*.5,h*.5);c.rotate(-.12)
    for(let i=0;i<2;i++)rect(c,box(-.298*w,h*(-.272-i*.053),.61*w,h*.61),i?'#da9730':'#774b1b',w*.068)
    rect(c,box(-.253*w,-.275*h,.523*w,h*.498),'#ffd177',w*.057)
    txt(c,'↵',0,-.01*h,.416*h,w*.52,'#2d2630','Arial,'+bold,'800');c.restore()
  }else if(key==='table'){
    rect(c,b,gradient(c,0,0,0,h,'#7c5447','#ffdda1'))
    rect(c,box(0,h*.492,w,h*.508),'#d99762')
    for(let i=0;i<4;i++)linePath(c,[[i*w*.34,0],[(i*.34-.32)*w,h]],'#ffe4a773',w*.092)
  }else landscape(c,w,h,key==='evening')
}
const gallery:Record<string,string[]>={
  anchor:['evening','speaker'],dolly:['button'],impact:['key'],fold:['evening','street'],period:['report','letter'],trace:['report'],
  ticket:['street'],duel:['left','right'],cover:['street','car'],trip:['street','report','letter'],
  window:['street','evening'],balance:['card'],atlas:['letter','report','evening'],front:['street','evening'],
  rip:['street','letter','evening'],erase:['table','coffee'],page:['letter'],ledger:['report'],
  pair:['street','evening'],paper:['letter','table'],compare:['letter','report'],spread:['letter','report','street'],
  closeBook:['street','evening'],flip:['card','button'],clouds:['street','evening'],receipt:['letter','report','key']
}
export function filmExamples19(take:string){
  if(typeof document==='undefined')return []
  return (gallery[take]??[]).flatMap(key=>{
    const hit=cache.get(key)
    if(hit)return [hit]
    const cv=document.createElement('canvas')
    const iw=cv.width=480,ih=cv.height=key==='report'||key==='letter'?576:key==='coffee'?480:key==='speaker'?710:320
    const ctx=cv.getContext('2d')
    if(!ctx)return []
    sketch(ctx,iw,ih,key)
    const res={img:cv,iw,ih}
    cache.set(key,res)
    return [res]
  })
}
