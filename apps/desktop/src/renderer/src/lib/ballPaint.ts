import type { ObjectChange } from '@kb/preview-engine'

type Ctx=CanvasRenderingContext2D
export type Op=[number,string,unknown[],[number,number,number,number,number,number]?,number?,[number,number,number,number]?,number?]
const font='"Douyin Sans","抖音美好体","Microsoft YaHei",sans-serif'

function strokeFill(ctx:Ctx,fill:string|undefined,stroke:string|undefined,width:number,e:ObjectChange){
  if(fill){ctx.fillStyle=e.tint??fill;ctx.fill()}
  if(stroke&&width>0){ctx.strokeStyle=fill?stroke:e.tint??stroke;ctx.lineWidth=width;ctx.stroke()}
}
function drawLabel(ctx:Ctx,p:unknown[],e:ObjectChange){
  const [original,n,col,special,accent,cartoon,w,h]=p as [string,number,string,string,string,number,number,number]
  const text=e.text??original
  if(!text)return
  ctx.save()
  ctx.translate(w/2,h/2)
  ctx.font='700 '+n+'px '+font
  ctx.letterSpacing=(e.spacing??0)+'px'
  ctx.textBaseline='middle'
  ctx.lineJoin='round'
  const width=ctx.measureText(text).width
  const scale=e.fontSize??1
  ctx.scale(scale*Math.min(1,(w-(cartoon?n*.15:0))/Math.max(.1,width)),scale)
  const x=-width*.5,y=cartoon?-n*.043:0
  if(cartoon){
    ctx.lineWidth=n*.156
    for(const [dy,color] of [[.073,'#063743'],[.032,'#052032'],[0,'#062839']] as const){
      ctx.strokeStyle=color;ctx.fillStyle=color
      ctx.strokeText(text,x,y+dy*n)
      ctx.fillText(text,x,y+dy*n)
    }
  }
  ctx.fillStyle=e.tint??col
  ctx.fillText(text,x,y)
  if(!e.tint&&special){
    ctx.fillStyle=accent
    let at=x
    for(const letter of text){
      if(special.includes(letter))ctx.fillText(letter,at,y)
      at+=ctx.measureText(letter).width
    }
  }
  ctx.restore()
}
export function drawCommand(ctx:Ctx,op:Op,e:ObjectChange,textures:Map<string,ImageBitmap>){
  const [,kind,p]=op
  ctx.beginPath()
  ctx.lineCap='round'
  ctx.lineJoin='round'
  if(kind==='label')return drawLabel(ctx,p,e)
  if(kind==='text'){
    const [s,x,y,fill,size,anchor,stroke,edge]=p as [string,number,number,string,number,string,number,string]
    ctx.font='700 '+size*(e.fontSize??1)+'px '+font
    ctx.letterSpacing=(e.spacing??0)+'px'
    ctx.textAlign=anchor?.[0]==='m'?'center':anchor?.[0]==='r'?'right':'left'
    ctx.textBaseline=anchor?.[1]==='m'?'middle':anchor?.[1]==='b'?'bottom':'top'
    if(stroke){ctx.strokeStyle=edge??'#000';ctx.lineWidth=stroke*2;ctx.strokeText(e.text??s,x,y)}
    ctx.fillStyle=e.tint??fill
    ctx.fillText(e.text??s,x,y)
    return
  }
  if(kind==='texture'){
    const [w,h,key,shape]=p as [number,number,string,string?]
    const tex=textures.get(key)
    if(!tex)throw Error('内置动画贴图丢失')
    if(shape==='oval'){ctx.ellipse(w/2,h/2,w/2,h/2,0,0,2*Math.PI);ctx.clip()}
    ctx.drawImage(tex,0,0,w,h)
    return
  }
  if(kind==='glow'){
    const g=ctx.createRadialGradient(100.5,100.5,0,100.5,100.5,100.5)
    const color=e.tint??String(p[0])
    for(let i=0;i<=16;i++)g.addColorStop(i/16,color.slice(0,7)+Math.round(255*(1-i/16)**1.91).toString(16).padStart(2,'0'))
    ctx.fillStyle=g
    ctx.fillRect(0,0,201,201)
    return
  }
  if(kind==='gradient'){
    const [w,h,colors]=p as [number,number,string[]]
    const gradient=ctx.createLinearGradient(0,0,0,h)
    colors.forEach((c,i)=>gradient.addColorStop(i/(colors.length-1),c))
    ctx.fillStyle=gradient;ctx.fillRect(0,0,w,h)
    if(e.tint){ctx.globalAlpha*=.48;ctx.fillStyle=e.tint;ctx.fillRect(0,0,w,h)}
    return
  }
  if(kind==='poly'||kind==='line'){
    const [points,color,third,width]=p as [number[],string,string|number,number]
    for(let i=0;i+1<points.length;i+=2)if(i===0)ctx.moveTo(points[i],points[i+1]);else ctx.lineTo(points[i],points[i+1])
    if(kind==='poly'){ctx.closePath();strokeFill(ctx,color,third as string,width,e)}
    else strokeFill(ctx,undefined,color,third as number,e)
    return
  }
  const [x0,y0,x1,y1,col,out,width,radius]=p as [number,number,number,number,string,string|number,number,number]
  const x=(x0+x1)/2,y=(y0+y1)/2,rx=Math.abs(x1-x0)/2,ry=Math.abs(y1-y0)/2
  if(kind==='arc'){
    ctx.ellipse(x,y,rx,ry,0,width*Math.PI/180,radius*Math.PI/180)
    strokeFill(ctx,undefined,col,out as number,e)
  }else{
    if(kind==='oval')ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2)
    else ctx.roundRect(x0,y0,x1-x0,y1-y0,Math.max(0,radius||0))
    strokeFill(ctx,col,out as string,width,e)
  }
}

export function transformObject(ctx:Ctx,e:ObjectChange,w:number,h:number,x=w/2,y=h/2){
  ctx.translate(x+(e.x??0)*w,y+(e.y??0)*h)
  ctx.rotate((e.angle??0)*Math.PI/180)
  ctx.scale(e.size??1,e.size??1)
  ctx.translate(-x,-y)
}
export function drawWide(key:string,ctx:Ctx,e:ObjectChange,story:CanvasImageSource,
  title:string,category:[string,string],original:boolean){
  ctx.save()
  ctx.globalAlpha=e.alpha??1
  const item=key==='ball-story',left=key==='ball-detail'
  const pivot=item?[1078,360]:left?[438,416]:key==='ball-category'?[775,56]:key==='ball-stripe'?[36,56]:[433,56]
  transformObject(ctx,e,1280,720,pivot[0],pivot[1])
  if(item||left){
    const src=story as HTMLCanvasElement
    const w=src.width,h=src.height
    if(item){
      if(original)ctx.drawImage(src,w*876/1280,0,w*404/1280,h,876,0,404,720)
      else ctx.drawImage(src,876,0,404,720)
    }else{
      if(original)ctx.drawImage(src,0,h*112/720,w*876/1280,h*608/720,0,112,876,608)
      else ctx.drawImage(src,0,h*585/1920,w,h*750/1920,0,112,876,608)
    }
  }else if(key==='ball-banner'){
    ctx.fillStyle=e.tint??'#101a2b';ctx.fillRect(0,0,876,112)
  }else if(key==='ball-stripe'){
    ctx.fillStyle=e.tint??category[1];ctx.beginPath();ctx.roundRect(30,27,11,58,5.5);ctx.fill()
  }else{
    const main=key==='ball-title'
    ctx.font='700 '+(main?54:29)*(e.fontSize??1)+'px '+font
    ctx.textBaseline='middle';ctx.textAlign=main?'left':'right'
    ctx.letterSpacing=(e.spacing??0)+'px'
    ctx.fillStyle=e.tint??(main?'#fffdf0':category[1])
    ctx.fillText(e.text??(main?title:category[0]),main?62:838,56,main?607:157)
  }
  ctx.restore()
}
