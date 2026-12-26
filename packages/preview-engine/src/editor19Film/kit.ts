/** 构图单位为当前成片像素。画面和时间计算均无随机状态，倒放或定位到任意一帧可复现。 */
import type { Ctx, Pict } from '../pushKit'
import type { Cast19 } from '../editor19Stage'
import { trackedContour19, cleanContour19 } from './edge'
import { bounds, place, type E19Visual } from '../editor19Media'
export { bounds as box, place }
export type { Ctx, Pict }
export type Rect=ReturnType<typeof bounds>
export type Frame={paper?:boolean;subX?:number;subY?:number}
export type Tuning={
  presenter?:import('./presenter').PresenterLook
  typeface?:string;typeScale?:number;ink?:string;shade?:string;angle?:number;strength?:number
  density?:number;offset?:number;travel?:number;stroke?:number;reveal?:number;back?:string
  glyph?:string;propX?:number;propY?:number;arcA?:number;arcB?:number
}
export type Film={
  c:Ctx;W:number;H:number;S:number;P:boolean;b:Rect;t:number;D:number;u:number
  elapsed:number;speed:number;entry:number;dt:number;v:E19Visual;pics:Pict[];a?:Cast19
  i:number;key:string;caption:string;line:string;names:string[];o:Tuning
}
export const sans='"HarmonyOS Sans SC","Microsoft YaHei",sans-serif'
export const bold='"Noto Sans SC","Microsoft YaHei",sans-serif'
export const song='"Noto Serif SC","SimSun",serif'
export const hand='"KaiTi","Noto Serif SC",serif'
export const roman='Georgia,"Times New Roman",'+song
export const mono='Consolas,"Cascadia Mono",'+sans
export const tau=Math.PI*2
export const sat=(x:number,a=0,z=1)=>Math.min(z,Math.max(a,x))
export const mix=(a:number,b:number,p:number)=>a+(b-a)*p
export const ease=(x:number)=>{const u=sat(x);return u*u*(3-2*u)}
export const out=(x:number)=>1-(1-sat(x))**3
export const spring=(x:number)=>{const p=sat(x);return 1+(p-1)**2*(3*(p-1)+2)}
export const rand=(k:number)=>{const v=44173*Math.sin(k*117.137+8.23);return v-Math.floor(v)}
export function rect(c:Ctx,b:Rect,col:string|CanvasGradient,r=0){
  c.fillStyle=col
  if(!r){c.fillRect(b.x,b.y,b.w,b.h);return}
  c.beginPath();c.roundRect(b.x,b.y,b.w,b.h,r);c.fill()
}
export function ellipse(c:Ctx,x:number,y:number,w:number,h:number,col:string|CanvasGradient){
  c.beginPath();c.ellipse(x,y,Math.max(.01,w),Math.max(.01,h),0,0,tau);c.fillStyle=col;c.fill()
}
export function linePath(c:Ctx,points:number[][],col:string,width=1,close=false){
  c.beginPath()
  for(const [j,p] of points.entries())if(j)c.lineTo(p[0]!,p[1]!);else c.moveTo(p[0]!,p[1]!)
  if(close){c.closePath();c.fillStyle=col;c.fill()}
  else{c.lineWidth=width;c.strokeStyle=col;c.lineJoin='round';c.lineCap='round';c.stroke()}
}
export function gradient(c:Ctx,x:number,y:number,X:number,Y:number,...colors:string[]){
  const g=c.createLinearGradient(x,y,X,Y)
  colors.forEach((k,j)=>g.addColorStop(j/Math.max(1,colors.length-1),k))
  return g
}
/** 材质漫反射只在局部衰减，避免把每个镜头都套进同一暗色背景。 */
export function glint(c:Ctx,x:number,y:number,r:number,col:string){
  const g=c.createRadialGradient(x,y,0,x,y,r)
  g.addColorStop(0,col);g.addColorStop(1,col.slice(0,7)+'00')
  c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2)
}
export function shade(c:Ctx,b:Rect,size:number,k=.59){
  const g=c.createLinearGradient(0,b.y+b.h-size,0,b.y+b.h)
  g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(1,'rgba(0,0,0,'+k+')')
  rect(c,bounds(b.x,b.y+b.h-size,b.w,size),g)
}
export function vignette(c:Ctx,W:number,H:number,tint='#140e15a8'){
  const g=c.createRadialGradient(.5*W,.44*H,Math.min(W,H)*.22,.5*W,.44*H,Math.hypot(W,H)*.57)
  g.addColorStop(0,tint.slice(0,7)+'00');g.addColorStop(1,tint)
  rect(c,bounds(0,0,W,H),g)
}
export function txt(c:Ctx,text:string,x:number,y:number,size:number,max:number,color:string,
  font=sans,weight='700',align:CanvasTextAlign='center',tracking=0){
  if(!text||max<=0||size<=0)return
  c.save();c.translate(x,y)
  c.font=weight+' '+size+'px '+font;c.textAlign=align;c.textBaseline='middle'
  if(tracking&&'letterSpacing' in c)c.letterSpacing=tracking+'px'
  const k=Math.min(1,max/Math.max(1,c.measureText(text).width))
  c.scale(k,k);c.fillStyle=color;c.fillText(text,0,0);c.restore()
}
export function shadow(c:Ctx,S:number,strength=1,col='#180a0a85'){
  c.shadowBlur=.034*S*strength;c.shadowOffsetY=.019*S*strength;c.shadowColor=col
}
/** 围绕素材中 (u,v) 而非剩余裁口取景。r 返回归一化坐标对应的实际像素矩形。 */
export function focus(c:Ctx,p:Pict,b:Rect,z=1,u=.5,v=.5,px=.5,py=.5){
  const k=Math.max(1,z)*Math.max(b.w/p.iw,b.h/p.ih),w=k*p.iw,h=k*p.ih
  const r=bounds(b.x+sat(px*b.w-u*w,b.w-w,0),b.y+sat(py*b.h-v*h,b.h-h,0),w,h)
  c.save();c.beginPath();c.rect(b.x,b.y,b.w,b.h);c.clip();c.drawImage(p.img,r.x,r.y,w,h);c.restore()
  return r
}
export function photo(c:Ctx,p:Pict,x:number,y:number,w:number,h:number,angle=0){
  const k=Math.min(w/p.iw,h/p.ih)
  c.save();c.translate(x,y);c.rotate(angle);c.drawImage(p.img,-k*p.iw/2,-k*p.ih/2,k*p.iw,k*p.ih);c.restore()
}
export function host(f:Film,x:number,bottom:number,k:number,tint:string,offset=0){
  const {c,W,H,a}=f
  if(!a?.cut)return false
  const p=a.cut,face=a.locked??a.face
  const cx=(face.x+face.w*.5)/W
  const w=W*k,h=H*k
  c.save()
  if(offset){c.shadowOffsetX=offset;c.shadowOffsetY=offset*.7;c.shadowColor=tint;c.shadowBlur=0}
  const left=x-w*sat(cx,.12,.88),top=bottom-h
  const keep=f.v.keep?trackedContour19(f.v.keep,f.v.keepKeys,f.t):undefined
  if(keep&&keep.length>=6){
    if(cleanContour19(c,p,keep,f.v.keepFeather??0,left,top,w,h,W,H)){
      c.restore()
      return true
    }
    // 在人物层局部限定取样范围，随人物平移缩放。只剪外溢的家具和灯具，不修改原始素材或已有透明通道。
    c.beginPath()
    for(let j=0;j<keep.length-1;j+=2)c.lineTo(left+w*keep[j]!,top+h*keep[j+1]!)
    c.closePath();c.clip()
  }
  c.drawImage(p.img,left,top,w,h)
  c.restore()
  return true
}
export function live(f:Film):Frame{
  const {c,pics,b,u,v,S,H,W,P}=f,p=pics[0]!
  if(v.fit==='contain'){
    rect(c,b,f.v.film===3||f.v.film===5?'#f6efdc':'#0c1116')
    place(c,p,b,true,v.scale??1)
  }else focus(c,p,b,(v.scale??1)+.05*u,v.x??.5,v.y??.5)
  const film=v.film??0
  if(film===1){
    rect(c,b,'#02304f2a');vignette(c,W,H,'#040f26a2')
  }else if(film===3){
    rect(c,b,'#bb793c24')
  }else if(film===5){
    rect(c,b,'#fe923509')
  }
  shade(c,b,S*(P?.55:.34),.6)
  return {subY:H*(P?(film===4?.856:.808):.855)}
}
