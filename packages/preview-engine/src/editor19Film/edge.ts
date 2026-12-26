import type { Pict, Ctx } from '../pushKit'

/** 保留区使用原画布归一化坐标。每组 [镜内秒, 顶点下标, x, y] 只改一个点，
 * 点间独立插值。不能用前一帧状态，剪辑窗口任意跳转应和离线导出一致。 */
export function trackedContour19(original:number[],keys:number[][]|undefined,t:number):number[]{
  if(!keys?.length||t<=0)return original
  const mask=original.slice(),last=new Map<number,number>()
  for(const key of keys){
    const [at=0,which=-1,x=0,y=0]=key
    const i=which*2
    if(i<0||i+1>=mask.length)continue
    const start=last.get(i)??0
    if(t<=start||at<=start)continue
    const u=Math.min((t-start)/(at-start),1)
    mask[i]=mask[i]!*(1-u)+x*u
    mask[i+1]=mask[i+1]!*(1-u)+y*u
    last.set(i,at)
  }
  return mask
}

// 仅缓存一份图层，跳到另一画幅时重置尺寸。柔化的是保留区多边形，
// 既不磨人脸也不对已经抠好的发丝再做模糊。
let scratch:HTMLCanvasElement|undefined
export function cleanContour19(out:Ctx,p:Pict,keep:number[],edge:number,
  left:number,top:number,w:number,h:number,W:number,H:number):boolean{
  if(!(edge>0)||typeof document==='undefined')return false
  const k=Math.min(1,2560/Math.max(W,H))
  const pw=Math.max(1,Math.round(W*k)),ph=Math.max(1,Math.round(H*k))
  const cv=scratch??(scratch=document.createElement('canvas'))
  if(cv.width!==pw||cv.height!==ph){cv.width=pw;cv.height=ph}
  const c=cv.getContext('2d')
  if(!c)return false
  c.save()
  c.clearRect(0,0,pw,ph)
  c.drawImage(p.img,0,0,pw,ph)
  c.globalCompositeOperation='destination-in'
  const sigma=Math.min(edge,.02)*ph
  c.filter='blur('+sigma+'px)'
  const pad=Math.ceil(3.5*sigma)+1
  // 轮廓与画布齐边时不在画面边缘额外淡出。
  const frac=(a:number,s:number)=>a<=0?-pad:a>=1?s+pad:a*s
  c.beginPath()
  for(let i=0;i+1<keep.length;i+=2)c.lineTo(frac(keep[i]!,pw),frac(keep[i+1]!,ph))
  c.closePath()
  c.fillStyle='#fff'
  c.fill()
  c.restore()
  out.drawImage(cv,left,top,w,h)
  return true
}
