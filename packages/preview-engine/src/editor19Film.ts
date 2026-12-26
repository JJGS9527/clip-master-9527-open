/** 九种拍法进入同一个时间线。选择由新分镜显式保存，老工程不推断或改写。 */
import { sat, out, ease, rect, box, bold, song, sans, hand, live, type Ctx, type Film, type Tuning,
  type Frame, type Pict } from './editor19Film/kit'
import { depth, weatherFilm } from './editor19Film/atmosphere'
import { pageFilm, financial, investigate } from './editor19Film/documents'
import { album, dialogue } from './editor19Film/editorial'
import { comic, tabletop } from './editor19Film/objects'
import { locationPresenter } from './editor19Film/presenter'
import { evidence } from './editor19Film/evidence'
import type { E19Visual } from './editor19Media'
import type { Cast19 } from './editor19Stage'

const painters:ReadonlyArray<(f:Film)=>Frame|null>=[depth,financial,investigate,dialogue,album,comic,weatherFilm,evidence,tabletop]
export function paintFilm19(c:Ctx,W:number,H:number,time:number,dur:number,v:E19Visual,pics:Pict[],a?:Cast19,o:Tuning={}):Frame|null{
  const render=painters[(v.film??0)-1]
  if(!render||!v.take||!pics[0]||pics.length<(v.count??1)||!(W>1&&H>1))return null
  const t=Math.max(0,time),D=Math.max(.01,dur),u=sat(t/D),speed=v.tempo??1
  const f:Film={c,W,H,S:Math.min(W,H),b:box(0,0,W,H),P:H>1.17*W,t,D,u,elapsed:t*speed+(v.elapsed??0),speed,
    entry:out(t*speed/.369),dt:(t-(v.cue??.38))*speed,v,pics,a,i:v.phase??1,key:v.take,caption:v.caption??'',line:v.line??'',names:v.names??[],o}
  c.save()
  try{
    c.beginPath();c.rect(0,0,W,H);c.clip()
    c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high'
    if(v.take==='anchor')return locationPresenter(f)
    if(v.take==='live')return live(f)
    if(v.take==='page')return pageFilm(f)
    return render(f)
  }finally{c.restore()}
}

type Font={family:string;size:number;weight:string;em:number;ink:string;accent:string;bright:string;press:string;space:number}
const fonts:Font[]=[
  {family:bold,size:.055,weight:'800',em:1.21,ink:'#f6fcff',accent:'#94efe9',bright:'#182c39',press:'#066a7a',space:.015},
  {family:sans,size:.056,weight:'700',em:1.16,ink:'#f8f4e7',accent:'#ffc492',bright:'#09293c',press:'#c23917',space:.015},
  {family:song,size:.057,weight:'750',em:1.12,ink:'#fff7df',accent:'#ffe6a5',bright:'#251f19',press:'#ad271b',space:.02},
  {family:bold,size:.056,weight:'850',em:1.21,ink:'#fff9e7',accent:'#ffd9a9',bright:'#192732',press:'#b12814',space:.01},
  {family:song,size:.055,weight:'700',em:1.13,ink:'#fffbea',accent:'#ffe19f',bright:'#1e372c',press:'#ae3d21',space:.05},
  {family:bold,size:.067,weight:'900',em:1.17,ink:'#fffaf0',accent:'#ffde2a',bright:'#1d151f',press:'#d33523',space:.006},
  {family:song,size:.052,weight:'620',em:1.08,ink:'#fffcf2',accent:'#c9f6ff',bright:'#132838',press:'#12577e',space:.074},
  {family:'"FangSong",'+song,size:.059,weight:'700',em:1.18,ink:'#fff7de',accent:'#ffb096',bright:'#26170e',press:'#d63b1e',space:.046},
  {family:sans,size:.053,weight:'700',em:1.10,ink:'#fffdf3',accent:'#ffe5ad',bright:'#27160b',press:'#a13425',space:.025}
]
export type FilmText19={family?:string;ink?:string;accent?:string;glow?:number}
/** 主字幕只负责读原话。用字重、字距和入场节拍区分风格，按实际测宽缩放，保留词序。 */
export function filmCaption19(c:Ctx,W:number,H:number,n:number,text:string,t:number,pos:{x:number;y:number},scale:number,paper:boolean,reading:boolean,o:FilmText19={}){
  const style=fonts[n-1]
  if(!style)return false
  if(!text||scale<=0)return true
  const S=Math.min(W,H),P=H>W
  const {family,weight,em,space}=style
  const x=sat(pos.x,W*.235,W*.765)
  const limit=Math.min(2*Math.min(x-W*.055,W*.945-x),S*(P?.877:1.47))
  const letters=text.replace(/\*\*/g,'')
  const size=S*style.size*scale*(letters.length<=6?1.13:1)*(P?1:.938)
  const p=sat(t/(n===6?.159:n===7?.378:.249))
  const lift=1-out(p)
  let width=0
  c.save()
  c.textBaseline='middle';c.textAlign='center';c.lineJoin='round';c.lineCap='round'
  const chunks=text.split('**').map((word,j)=>{
    const key=j%2===1
    const h=size*(key?em:1)
    const face=o.family?o.family+','+family:n===3&&key&&letters.length<7?hand:family
    const font=(key&&[3,5,7].includes(n)?'800':weight)+' '+h+'px '+face
    c.font=font
    if('letterSpacing' in c)c.letterSpacing=space*h+'px'
    const w=word?c.measureText(word).width:0
    const X=width+w*.5
    width+=w
    return {word,key,h,w,X,font}
  }).filter(a=>a.word)
  const k=Math.min(1,limit/(width+size*.12),H*(reading?.071:.114)/(size*em))
  const y=sat(pos.y,H*.05+size*em*k*.52,H*.943-size*em*k*.52)
  const gain=n===6?.116:n===4?.06:.029
  const push=1+gain*Math.sin(Math.PI*p)
  c.translate(x,y+size*(n===4?.21:n===5?.148:.099)*lift)
  c.scale(k,k)
  if(n===6&&!reading)c.rotate(-.03-.022*lift)
  const dark=o.ink??(paper?style.bright:style.ink)
  const bright=o.accent??(paper?style.press:style.accent)
  if(n===4&&!reading&&!paper){
    c.save();c.transform(1,0,-.135,1,0,0)
    rect(c,box(-width*.5-size*.28,-size*.687,width+size*.56,1.439*size),'#071c2ee8')
    c.restore()
  }
  for(const chunk of chunks){
    const {word,key,h,X,font}=chunk
    const col=key?bright:dark
    const pulse=key?push:1
    c.save();c.translate(X-width*.5,h*.032-.046*h*(pulse-1))
    c.scale(pulse,pulse)
    if(n===8&&key)c.rotate(-.046*lift)
    c.font=font
    if('letterSpacing' in c)c.letterSpacing=space*h+'px'
    if(!paper&&n!==4){
      if(n===6){
        c.strokeStyle='#18151a';c.lineWidth=h*.18;c.strokeText(word,h*.045,h*.066)
        c.lineWidth=h*.134;c.strokeText(word,0,0)
      }else{
        c.save();c.shadowColor='#000000d6';c.shadowBlur=.145*h;c.shadowOffsetY=.042*h
        c.lineWidth=(n===1?.055:.038)*h;c.strokeStyle='#070d12a8';c.strokeText(word,0,0);c.restore()
      }
    }
    if(n===7||n===5)c.globalAlpha*=.74+.26*ease(p)
    if(o.glow&&o.glow>0){c.shadowColor=col;c.shadowBlur=o.glow*h;c.shadowOffsetX=0;c.shadowOffsetY=0}
    c.fillStyle=col;c.fillText(word,0,0)
    c.restore()
  }
  c.restore()
  return true
}
