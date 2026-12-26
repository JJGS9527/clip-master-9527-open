/** 人像排版·工业说明书，人物广告海报。旧工程未带 posterMode 时仍走原底板。 */
import type { Eb3Painter, Eb3Tools } from './fxEb3'
import { fontFamilyOf } from './fontKit'
import { B, R, T, sec, timeOf, pictOf, type Pict, type Box } from './fxWgKit'
import { numParam as num, strParam as str, type MotionValues, type MotionParamDef } from './motionParams'
import { rotoFileOf, rotoFrameAt } from './rotoMasks'
import { mkCanvas } from './fxCleanKit'
import { drawHost, hostContent, hostFocus } from './fxEb7TfLayout'

const only=[{key:'posterMode', is:[true]}]
export const POSTER_PARAMS:MotionParamDef[]=[
  B('posterMode','海报主讲','look',false),
  ...[
    T('posterScript','海报分镜 · 秒数、构图与黑橙字（JSON）',''),
    R('posterSize','标题字号倍率','text',.65,1.12,.01,1),
    R('posterTilt','标题右倾角','text',0,22,.5,12,'°'),
    R('posterBold','加粗（相对字号）','text',0,.065,.001,.008),
    R('posterGap','标题与人物的间距（画宽比）','text',0,.065,.001,.018),
    R('posterCenter','人物水平中心（片源比例）','transform',.1,.9,.001,.5),
    R('posterFace','面部高度（片源比例）','transform',.07,.65,.001,.22),
    R('posterZoom','主讲景别倍率','transform',.86,1.18,.01,1),
    R('posterEdge','边缘消杂（横向占比）','look',0,.06,.002,.032),
    R('posterSlope','橙色斜面倾角','look',6,32,.5,18,'°'),
    R('posterRise','橙色斜面上移','look',-.14,.18,.005,0),
    R('posterFloat','推近幅度','anim',0,.09,.002,.033),
    sec(R('posterTypeSec','关键词入场时长','anim',.14,.85,.01,.40)),
    sec(R('materialBlendSec','实拍进出时长','anim',.12,.85,.01,.36))
  ].map(def=>({...def,when:only}))
]
type Mode='sides'|'crown'|'offset'|'close'|'film'|'diagram'|'scene'
type Cue={at:number;until:number;mode:Mode;black:string;orange:string;focusX?:number;focusY?:number}
type Pose={cx:number;top:number;scale:number}
type Context=CanvasRenderingContext2D
const limit=(v:number,lo=0,hi=1)=>Math.max(lo,Math.min(hi,v))
const mix=(a:number,b:number,k:number)=>a+(b-a)*k
const ease=(x:number)=>{const t=limit(x);return t*t*t*(10+t*(-15+6*t))}
const split=(c?:Cue)=>c?.mode==='diagram'||c?.mode==='scene'
const scriptCache=new Map<string,Cue[]>()
function scriptOf(v:MotionValues){
  const raw=str(v,'posterScript','')
  let list=scriptCache.get(raw)
  if(list)return list
  try{
    const items=JSON.parse(raw)
    if(Array.isArray(items)){
      list=items.filter(r=>r&&Number.isFinite(r.at)&&r.until>r.at&&Number.isFinite(r.until))
        .map(r=>({...r,black:String(r.black??''),orange:String(r.orange??'')})).sort((a,b)=>a.at-b.at)
    }
  }catch{ /* 允许在面板逐字编辑 */ }
  if(!list?.length)list=[{at:0,until:1e6,mode:'crown',black:'',orange:str(v,'titleText','')}]
  if(scriptCache.size>24)scriptCache.clear()
  scriptCache.set(raw,list)
  return list
}
let grainTile:HTMLCanvasElement|null=null
function grain(ctx:Context,W:number,H:number,k:number){
  if(k<=0)return
  if(!grainTile){
    grainTile=mkCanvas(256,256)
    const c=grainTile?.getContext('2d')
    if(!c)return
    const pix=c.createImageData(256,256)
    let s=7569
    for(let i=0;i<pix.data.length;i+=4){
      s=(1664525*s+1013904223)>>>0
      pix.data[i]=pix.data[i+1]=pix.data[i+2]=s>>>24
      pix.data[i+3]=255
    }
    c.putImageData(pix,0,0)
  }
  if(!grainTile)return
  const pat=ctx.createPattern(grainTile,'repeat')
  if(!pat)return
  ctx.save();ctx.globalAlpha*=limit(k*1.55,0,.075);ctx.fillStyle=pat;ctx.fillRect(0,0,W,H);ctx.restore()
}
type Sheet={cut:HTMLCanvasElement;mask:HTMLCanvasElement;pix:ImageData}
let sheet:Sheet|undefined
/** Work from the underlying video, never a second recompressed portrait or the previous frame. */
function trimLeaks(pixels:Uint8ClampedArray,w:number,h:number,fraction:number){
  // Bridge isolated intrusions from the outermost image edge. Do not shrink a
  // silhouette that legitimately stays outside the frame, e.g. both shoulders.
  const band=Math.round(w*fraction)
  if(band<2)return
  for(const side of [-1,1]){
    const pos=(x:number,y:number)=>4*(y*w+(side===-1?x:w-1-x))+3
    const edges=new Int32Array(h)
    for(let y=0;y<h;y++){
      let x=0
      while(x<band*4&&pixels[pos(x,y)]<115)x++
      edges[y]=x
    }
    let start=-1
    for(let y=0;y<h;y++){
      if(edges[y]<band){
        if(start<0)start=y
        continue
      }
      if(start<0)continue
      const count=y-start
      if(start>2&&count<h*.235&&edges[start-1]<band*2&&edges[y]<band*2){
        for(let z=start;z<y;z++){
          const edge=mix(edges[start-1],edges[y],(z-start+1)/(count+1))
          if(edges[z]>edge-1.8)continue
          for(let x=0;x<edge+1;x++)pixels[pos(x,z)]*=limit((x-edge+1.45)/2.45)
        }
      }
      start=-1
    }
  }
}
function cutout(snap:HTMLCanvasElement,src:Box,v:MotionValues,t:number){
  const file=str(v,'__posterRoto','')
  if(!file)return null
  const time=num(v,'__posterIn',0)+t
  const frame=rotoFrameAt(file,time)
  if(!frame||frame==='pending'||!frame.present)return null
  const w=Math.round(src.w),h=Math.round(src.h)
  if(w<2||h<2)return null
  if(!sheet||sheet.cut.width!==w||sheet.cut.height!==h||sheet.mask.width!==frame.w||sheet.mask.height!==frame.h){
    const cut=mkCanvas(w,h),mask=mkCanvas(frame.w,frame.h)
    const pix=mask?.getContext('2d')?.createImageData(frame.w,frame.h)
    if(!cut||!mask||!pix)return null
    sheet={cut,mask,pix}
  }
  const {cut,mask,pix}=sheet
  const g=cut.getContext('2d')
  if(!g)return null
  const data=pix.data
  for(let i=0;i<frame.alpha.length;i++)data[4*i+3]=frame.alpha[i]
  trimLeaks(data,frame.w,frame.h,num(v,'posterEdge',.032))
  mask.getContext('2d')?.putImageData(pix,0,0)
  g.save()
  g.globalCompositeOperation='copy'
  g.drawImage(snap,src.x,src.y,src.w,src.h,0,0,w,h)
  g.globalCompositeOperation='destination-in'
  g.imageSmoothingEnabled=true
  g.imageSmoothingQuality='high'
  g.drawImage(mask,0,0,w,h)
  g.restore()
  return cut
}
type Silhouette={top:number;center:number;left:number;right:number}
const framing=new Map<string,Silhouette>()
function threeFrames(file:string,start:number,end:number,baseTop:number,center:number){
  const key=file+'|'+start+'|'+end+'|'+center
  const hit=framing.get(key)
  if(hit)return hit
  const data=rotoFileOf(file)?.header
  if(!data)return {top:baseTop,center,left:center-.204,right:center+.204}
  const samples=[.16,.50,.84].map(p=>limit(Math.round((mix(start,end,p)-data.times[0])*data.fps),0,data.count-1))
  const boxes=samples.map(i=>data.boxes[i]).filter(b=>!!b)
  const heads=boxes.filter(b=>b[1]>=0&&b[1]<.48)
  const top=heads.length?heads.reduce((sum,b)=>sum+b[1],0)/heads.length:baseTop
  // Measure the upper silhouette at the temples, not a hand near the frame edge.
  let total=0,n=0,left=center,right=center
  for(const i of samples){
    const f=rotoFrameAt(file,data.times[i])
    if(!f||f==='pending')continue
    const y=Math.floor(Math.min(.93,top+.115)*f.h)
    let l=0,r=f.w-1
    while(l<r&&f.alpha[y*f.w+l]<145)l++
    while(r>l&&f.alpha[y*f.w+r]<145)r--
    const middle=(l+r)/(2*f.w)
    if(r-l>.08*f.w&&Math.abs(middle-center)<.17){
      total+=middle;n++
      // Reserve both sides of the head once for this shot. A presenter leaning
      // to the right needs more space there, even if the face crop stays fixed.
      for(let row=Math.max(0,Math.floor(top*f.h));row<Math.min(f.h,(top+.249)*f.h);row+=2){
        let a=0,b=f.w-1
        const offset=row*f.w
        while(a<b&&f.alpha[offset+a]<100)a++
        while(b>a&&f.alpha[offset+b]<100)b--
        if(b-a<.085*f.w||b-a>.61*f.w||a/f.w>center||b/f.w<center)continue
        left=Math.min(left,a/f.w)
        right=Math.max(right,(b+1)/f.w)
      }
    }
  }
  const pose={top,center:n?limit(total/n,center-.045,center+.045):center,
    left:Math.min(left,center-.176),right:Math.max(right,center+.176)}
  if(framing.size>128)framing.clear()
  framing.set(key,pose)
  return pose
}
function picture(v:MotionValues,t:number,tools:Eb3Tools):Pict|null{
  const at=str(v,'__materialAt','').split(',')
  let index=-1,last=-Infinity
  at.forEach((s,i)=>{
    if(s!==''&&Number(s)<=t+.00052&&Number(s)>=last){last=Number(s);index=i}
  })
  return pictOf(tools.image(str(v,index>0?'img'+(index+1):'img',''))??null)
}
function placePicture(ctx:Context,p:Pict,b:Box,contain:boolean,zoom:number,x=.5,y=.5){
  const z=(contain?Math.min:Math.max)(b.w/p.iw,b.h/p.ih)*(contain?1:zoom)
  const w=p.iw*z,h=p.ih*z
  ctx.save()
  ctx.beginPath();ctx.rect(b.x,b.y,b.w,b.h);ctx.clip()
  ctx.drawImage(p.img,b.x+(b.w-w)*limit(x),b.y+(b.h-h)*limit(y),w,h)
  ctx.restore()
}
function letters(ctx:Context,text:string,x:number,y:number,w:number,h:number,col:string,v:MotionValues,alpha:number,stack=false){
  if(!text||alpha<.002||w<=0||h<=0)return
  const angle=Math.tan(num(v,'posterTilt',12)*Math.PI/180)
  const bold=num(v,'posterBold',.008)
  ctx.save()
  const max=200
  ctx.font='900 '+max+'px '+fontFamilyOf('sans')
  ctx.textBaseline='alphabetic';ctx.textAlign='left'
  const lines=stack?Array.from(text):[text]
  const bounds=lines.map(line=>ctx.measureText(line))
  const widths=bounds.map(m=>Math.max(5,m.actualBoundingBoxLeft+m.actualBoundingBoxRight||m.width))
  const heights=bounds.map(m=>Math.max(1,m.actualBoundingBoxAscent+m.actualBoundingBoxDescent||max))
  const width=Math.max(...widths),height=heights.reduce((a,b)=>a+b,0)+(lines.length-1)*max*.075
  const size=limit(num(v,'posterSize',1),.65,1.12)
  // With stacked glyphs the shear is reset at each line. Bound it by one
  // glyph, not by the entire stack, to avoid squeezing dense ideographs.
  const slantHeight=stack?Math.max(...heights):height
  const sy=Math.min(h/height,w/((width+angle*slantHeight*.73)*(stack?.985:.76)))*size
  const sx=Math.min((w-angle*slantHeight*sy*.96)/(width+max*bold),sy*1.05)*size**.18
  ctx.translate(x,y)
  ctx.transform(Math.max(sx,.01),0,-angle*sy,sy,0,0)
  ctx.globalAlpha*=limit(alpha)
  ctx.fillStyle=ctx.strokeStyle=col
  ctx.lineWidth=max*bold;ctx.lineJoin='round'
  let yy=-height/2
  for(let i=0;i<lines.length;i++){
    const xx=-widths[i]/2+bounds[i].actualBoundingBoxLeft+(stack?angle*sy/Math.max(.01,sx)*(yy+heights[i]/2):0)
    const baseline=yy+bounds[i].actualBoundingBoxAscent
    if(bold>0)ctx.strokeText(lines[i],xx,baseline)
    ctx.fillText(lines[i],xx,baseline)
    yy+=heights[i]+max*.075
  }
  ctx.restore()
}
function pair(ctx:Context,c:Cue,v:MotionValues,x:number,y:number,w:number,h:number,ink:string,orange:string,alpha:number,p:number){
  const a=c.black,b=c.orange
  const size=(s:string)=>Array.from(s).reduce((t,k)=>t+(/[a-z0-9.%]/i.test(k)?.6:1),0)
  const k=limit(size(a)/Math.max(.01,size(a)+size(b)),a?.14:0,b?.86:1)
  const pad=a&&b?Math.min(w*.028,h*.21):0
  const L=(w-pad)*k,R=w-pad-L
  letters(ctx,a,x-w/2+L/2-(1-p)*w*.08,y,L,h,ink,v,alpha)
  letters(ctx,b,x+w/2-R/2+(1-p)*w*.08,y,R,h,orange,v,alpha)
}

export const paintIndustrialPoster:Eb3Painter=(work,ctx,box,item,v,tools)=>{
  const snap=tools.snapshot('eb2-industrial-portrait',work)
  if(!snap)return
  const W=work.width,H=work.height,A=W/H,V=A<.92
  const frames=scriptOf(v)
  const t=timeOf(item),sourceTime=Math.max(0,item.time??0)
  let i=0
  while(i+1<frames.length&&frames[i+1].at<=sourceTime+.00001)i++
  const cue=frames[i],prev=frames[i-1],next=frames[i+1]
  const span=Math.max(.08,cue.until-cue.at),age=t-cue.at,remain=cue.until-t
  const typeSec=Math.min(num(v,'posterTypeSec',.40),span*.35)
  const morph=Math.min(num(v,'morphSec',.55),span*.42)
  const blend=Math.min(num(v,'materialBlendSec',.36),span*.34)
  const k=prev?ease(age/Math.max(.17,morph)):1
  const ink=str(v,'ink','#171615'),accent=str(v,'accent','#ff500c'),paper=str(v,'paper','#F3EFEA')
  const f=str(v,'__posterRoto',''),first=num(v,'__posterIn',0)
  const src=hostContent(snap,item.clipId)
  const focus=hostFocus(item.face,src,box)
  const cx=num(v,'posterCenter',focus.fx),face=num(v,'posterFace',focus.fh)
  const main=threeFrames(f,first,first+(item.duration??cue.until),Math.max(0,focus.fy-face*.82),cx)
  const actual=src.w/src.h
  const hasMat=split(cue)||cue.mode==='film'
  const pic=hasMat?picture(v,sourceTime,tools):null
  const full=cue.mode==='film'
  const inSplit=split(cue)
  const isPoster=(c?:Cue)=>!!c&&!split(c)&&c.mode!=='film'
  // Reveal the adjacent poster once, inside the insert's actual time range.
  // No overlap decoding, no image in a new position for a single frame.
  const reveal=Math.min(blend,span*.32)
  const inWipe=hasMat&&isPoster(prev)&&age<reveal
  const outWipe=hasMat&&isPoster(next)&&remain<reveal
  const portion=(!inWipe&&!outWipe)?1:ease((inWipe?age:remain)/reveal)
  const push=1+num(v,'matPush',.04)*ease(age/span)
  ctx.save()
  ctx.imageSmoothingEnabled=true
  ctx.imageSmoothingQuality='high'
  if(full&&pic&&portion>.9999){
    placePicture(ctx,pic,{x:0,y:0,w:W,h:H},false,push,cue.focusX,cue.focusY)
    ctx.restore();return
  }
  const cut=v.__posterAlpha===true?snap:cutout(snap,src,v,sourceTime)
  const scene=(stage:Cue,under=false)=>{
  const textCue=stage, head=split(stage)
  const run=under||(prev&&!isPoster(prev)&&isPoster(cue))
  const p=run?1:prev?1-Math.pow(1-limit(age/typeSec),4):.86+.14*ease(age/typeSec)
  const opening=prev&&!run?ease(age/Math.max(.1,typeSec*.65)):1
  const fadeText=under?1:Math.min(opening,next&&isPoster(cue)&&isPoster(next)?ease(remain/Math.min(.155,typeSec*.48)):1)
  const tilt=Math.tan(num(v,'posterSlope',18)*Math.PI/180)
  const drift=num(v,'posterFloat',.033)
  const curve=(1-Math.cos(t*.83))*.5
  const ramp=(head ? (V ? .881 : .935) : V ? .60 : .79)-
    (head ? limit(num(v,'posterRise',0),-.055,.018) : num(v,'posterRise',0))+drift*.34*(curve-.5)
  const half=head?limit(tilt*.413,.105,.154):Math.min(.33,tilt*A*.5*(V?Math.min(1.91,1.09/A):.67))
  ctx.fillStyle=paper;ctx.fillRect(0,0,W,H)
  ctx.fillStyle=accent
  ctx.beginPath();ctx.moveTo(0,(ramp+half)*H);ctx.lineTo(W,(ramp-half)*H)
  ctx.lineTo(W,H);ctx.lineTo(0,H);ctx.closePath();ctx.fill()
  grain(ctx,W,H,num(v,'grain',.012))
  const axis=stage.mode==='offset'
  // Adjacent diagrams share a fixed three-sample crop for the complete run.
  let begin=i,end=i
  if(head){while(begin>0&&split(frames[begin-1]))begin--;while(split(frames[end+1]))end++}
  const crop=head?threeFrames(f,first+frames[begin].at,first+frames[end].until,main.top,cx):main
  const mainTop=crop.top
  const scaleByFace=limit(.222/Math.max(.1,face),.85,1.14)
  const pose=(c:Cue):Pose=>{
    if(split(c))return V?{cx:.744,top:.669,scale:.55}:{cx:.785,top:.17,scale:1.13}
    if(!V)return {cx:c.mode==='offset'?.686:.50,top:c.mode==='offset'?.068:.047,scale:c.mode==='close'?2.32:1.99}
    switch(c.mode){
      case 'offset':return {cx:.707,top:.163,scale:1.115}
      case 'crown':return {cx:.5,top:.235,scale:1.055}
      case 'close':return {cx:.5,top:.112,scale:1.41}
      default:return {cx:.5,top:.123,scale:1.12}
    }
  }
  const a=pose(stage),from=!under&&isPoster(prev)&&isPoster(stage)?pose(prev):a
  const zoom=head?1:limit(num(v,'posterZoom',1),.86,1.18)*(1+drift*curve)
  const px=mix(from.cx,a.cx,k),top=mix(from.top,a.top,k)
  const target=mix(from.scale,a.scale,k)*zoom*scaleByFace
  const height=Math.max((1.008-top)/Math.max(.38,1-mainTop),Math.min(target,V?1.55:2.54))
  const width=height*actual/A
  const hostX=px-(head?crop.center:cx)*width
  const hostY=top-mainTop*height
  const art=ink
  if(!head){
    if(!cut){
      // Explicit matte:false or missing mask. A full-bleed, uncropped title area
      // takes the place of the cutout. Keep this fallback free of card furniture.
      drawHost(ctx,snap,src,V?{x:0,y:H*.277,w:W,h:H*.723}:{x:W*.51,y:0,w:W*.49,h:H},focus,{})
      pair(ctx,textCue,v,V?W*.5:W*.25,V?H*.132:H*.415,W*(V?.88:.445),H*.16,art,accent,fadeText,p)
    }else if(!V&&!axis||V&&textCue.mode==='sides'){
      const vert=V
      const margin=vert?.045:.064
      const guard=threeFrames(f,first+stage.at,first+stage.until,main.top,cx)
      const gap=num(v,'posterGap',.018)
      const wc=limit(width,V?.87:.47,V?1.48:1.28)
      const clear=(amount:number)=>limit(Math.max(.201,amount)*wc+gap,V?.182:.09,V?.308:.238)
      const L=.5-margin-clear(cx-guard.left),R=.5-margin-clear(guard.right-cx)
      // Use the smaller box for matched letter heights, with room beside the hair.
      const side=Math.min(L,R)
      const y=H*(V?.267:.416)
      const pad=(1-p)*W*.056
      letters(ctx,textCue.black,W*(margin+L/2)-pad,y,side*W,(V?.3:.268)*H,art,v,fadeText,vert&&textCue.black.length>1)
      letters(ctx,textCue.orange,W*(1-margin-R/2)+pad,y,side*W,(V?.3:.268)*H,accent,v,fadeText,vert&&textCue.orange.length>1)
    }else if(axis){
      const x=V?.285:.25
      letters(ctx,textCue.black,W*x-W*.06*(1-p),H*(V?.155:.27),W*(V?.467:.425),H*(V?.127:.219),art,v,fadeText)
      letters(ctx,textCue.orange,W*(V?.236:.243)+W*.04*(1-p),H*(V?.305:.525),W*(V?.376:.393),H*(V?.135:.222),accent,v,fadeText)
    }else pair(ctx,textCue,v,W*.5,H*.133-H*.025*(1-p),W*.9,H*.152,art,accent,fadeText,p)
  }
  if(cut){
    ctx.drawImage(cut,hostX*W,hostY*H,width*W,height*H)
  }else if(head){
    drawHost(ctx,snap,src,V?{x:W*.526,y:H*.668,w:W*.474,h:H*.332}:{x:W*.62,y:0,w:W*.38,h:H},focus,{})
  }
  if(head){
    if(V){
      // Keyword sits on the opposite side of the speaker. No numbers, card, figure label or line.
      letters(ctx,textCue.black,W*.255-W*.026*(1-p),H*.710,W*.394,H*.076,art,v,fadeText)
      letters(ctx,textCue.orange,W*.262+W*.014*(1-p),H*.798,W*.398,H*.076,accent,v,fadeText)
    }else pair(ctx,textCue,v,W*.301,H*.798,W*.464,H*.096,art,accent,fadeText,p)
    if(pic&&inSplit){
      ctx.save()
      const m=cue.mode==='diagram'
      const topBox=V?{x:0,y:0,w:W,h:H*.552}:{x:0,y:0,w:W*.575,h:H*.71}
      if(m||!V){
        ctx.fillStyle=paper
        ctx.fillRect(topBox.x,topBox.y,topBox.w,topBox.h)
      }
      // Keep the labels intact on both sides of a technical diagram.
      placePicture(ctx,pic,topBox,m,push,cue.focusX,cue.focusY)
      ctx.restore()
    }
  }
  }
  if(portion<1){
    scene(inWipe?prev:next,true)
    // A cut through the diagonal, never a translucent video ghost on the face.
    ctx.save()
    ctx.beginPath()
    if(full){
      const edge=1.18*portion
      ctx.moveTo(0,0);ctx.lineTo(W*edge,0);ctx.lineTo(W*(edge-.18),H);ctx.lineTo(0,H)
    }else{
      const edge=1.115*portion
      ctx.moveTo(0,0);ctx.lineTo(W,0);ctx.lineTo(W,H*(edge-.115));ctx.lineTo(0,H*edge)
    }
    ctx.closePath();ctx.clip()
  }
  if(full&&pic)placePicture(ctx,pic,{x:0,y:0,w:W,h:H},false,push,cue.focusX,cue.focusY)
  else scene(cue)
  if(portion<1)ctx.restore()
  ctx.restore()
}
