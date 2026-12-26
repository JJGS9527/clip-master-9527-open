import { coverAt } from './fxAdHost'
import { clamp } from './motionLib/kit'
import type { Ctx, Pict } from './fxWgKit'

// 取景器里有另一条随时间播放的素材。外框只随外景走，不跟着屏内切换重新推进。
export function cameraBack(c:Ctx,w:number,h:number,inside:Pict,frameX:number,frameY:number,size:number,open=1,dive=0){
  const W=size*w,H=size*h*(1.13-.13*dive)
  const X=Math.max(.03*w,Math.min(frameX-W/2,.97*w-W)),Y=Math.max(.04*h,Math.min(frameY-H/2,.96*h-H))
  c.save()
  c.translate(X+W*.5,Y+H*.5)
  c.scale(W,W)
  c.rotate(-.022*(1-dive))
  const body=c.createLinearGradient(0,-.5,0,.5)
  body.addColorStop(0,'#484341');body.addColorStop(.16,'#262223');body.addColorStop(.68,'#161618');body.addColorStop(1,'#0d0d0e')
  const plate=(x:number,y:number,a:number,b:number,r:number,fill:string|CanvasGradient)=>{
    c.beginPath();c.roundRect(x,y,a,b,r);c.fillStyle=fill;c.fill()
  }
  c.shadowColor='#170c0785';c.shadowBlur=.07*W;c.shadowOffsetY=.035*W
  plate(-.66,-.452,1.59,1.04,.075,body)
  c.shadowColor='transparent'
  plate(-.22,-.599,.465,.227,.045,body)
  plate(-.149,-.563,.327,.135,.027,'#0d1012')
  plate(-.109,-.545,.247,.097,.026,'#393036')
  plate(.456,-.528,.274,.098,.026,body)
  for(let i=0;i<12;i++)plate(.472+i*.021,-.52,.006,.069,.002,'#08090a')
  plate(-.553,-.377,1.107,.76,.021,'#101012')
  plate(-.526,-.345,1.052,.69,.014,'#040406')
  const dial=(x:number,y:number,r:number,ink:string)=>{
    c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=ink;c.fill()
  }
  dial(.726,.095,.14,'#363639');dial(.726,.095,.117,'#161618');dial(.726,.095,.06,'#37363a')
  dial(.671,-.23,.048,'#383838');dial(.81,-.23,.043,'#161618')
  dial(.79,-.382,.014,'#f8aa60')
  c.beginPath();c.roundRect(-.5,-H/W/2,1,H/W,.006);c.clip()
  c.save();c.globalAlpha=open;c.scale(1/W,1/W)
  coverAt(c,inside.img,inside.iw,inside.ih,-W/2,-H/2,W,H,.5,.5)
  c.restore()
  const sheen=c.createLinearGradient(-.46,-.31,.44,.34)
  sheen.addColorStop(0,'#fff3');sheen.addColorStop(.52,'#fff0');sheen.addColorStop(1,'#08061121')
  c.globalAlpha=1-dive;c.fillStyle=sheen;c.fillRect(-.5,-.5,1,1)
  c.restore()
}

// 栅条从实拍本身取色。每次只亮起一组，文字由同一张底片反向镂空。
export function keySlots(c:Ctx,w:number,h:number,inside:Pict,step:number,progress:number,leadKeys=0) {
  const group=step>=17?2:step>=15?1:0
  const flash=step===13||step===15||step===17
  // 起始键数只管开场留出的图像。三组白键仍然按原始组内拍点显隐。
  for(let i=0;i<Math.min(Math.max(step,leadKeys),12);i++){
    c.save()
    c.beginPath();c.roundRect((.143+i*.0599)*w,.064*h,.052*w,.879*h,.026*w);c.clip()
    if(flash&&i%3===group){
      c.fillStyle='#fff';c.fillRect(0,0,w,h)
    }else{
      const z=1+.035*clamp(progress)
      coverAt(c,inside.img,inside.iw,inside.ih,(1-z)*w*.5,(1-z)*h*.5,w*z,h*z,.5,.5)
      c.fillStyle='#351b3373';c.fillRect(0,0,w,h)
    }
    c.restore()
  }
}

// 反光镜有弧边、支臂和压暗的外壳。倒影内部才跟随切点换片，镜身在整段里连续移动。
export function rearMirror(c:Ctx,w:number,h:number,p:Pict,time:number){
  c.save()
  c.translate(w*(.513-.012*time),h*(.486+.013*Math.cos(time*3)))
  c.rotate(.045-.026*time)
  c.scale(w,h)
  c.shadowOffsetY=h*.012;c.shadowBlur=h*.045;c.shadowColor='#07060aab'
  const outline=()=>{
    c.beginPath();c.moveTo(-.245,-.22)
    c.bezierCurveTo(-.214,-.346,.102,-.36,.235,-.268)
    c.bezierCurveTo(.292,-.23,.278,.15,.227,.232)
    c.bezierCurveTo(.2,.283,.011,.298,-.102,.288)
    c.bezierCurveTo(-.218,.276,-.265,.083,-.245,-.22)
    c.closePath()
  }
  c.fillStyle='#131418';c.beginPath();c.moveTo(.13,.24);c.lineTo(.443,.42);c.lineTo(.536,.34);c.lineTo(.211,.055);c.closePath();c.fill()
  const rim=c.createLinearGradient(0,-.35,.03,.31)
  rim.addColorStop(0,'#07070b');rim.addColorStop(.055,'#5e616a');rim.addColorStop(.15,'#22262c');rim.addColorStop(1,'#08080d')
  c.fillStyle=rim;c.save();c.scale(1.163,1.19);outline();c.fill();c.restore()
  c.shadowColor='transparent'
  c.fillStyle='#090a10';c.save();c.scale(1.037,1.057);outline();c.fill();c.restore()
  outline();c.clip()
  c.save();c.scale(1/w,1/h)
  coverAt(c,p.img,p.iw,p.ih,-w*.28,-h*.348,w*.566,h*.67,.48,.5)
  c.restore()
  const gleam=c.createLinearGradient(-.26,-.13,.22,.14)
  gleam.addColorStop(0,'#c9e8ff66');gleam.addColorStop(.33,'#afebff19');gleam.addColorStop(.53,'#caefff07');gleam.addColorStop(1,'#091e3640')
  c.fillStyle=gleam;c.fillRect(-.37,-.45,.74,.9)
  c.restore()
}

// 桌面镜头按铰链展开，屏幕和下一镜共用预卷。推到底时屏幕与下一帧的取景完全重合。
export function workDesk(c:Ctx,w:number,h:number,p:Pict,b:Pict,d:Pict,step:number,lift:number,zoom:number,proofWhite=false){
  if(!step)return
  const z=1+(1/.479-1)*zoom,tilt=.13+.87*lift
  c.save();c.translate(w*.5,h*(.349+.151*zoom));c.scale(w*z,h*z);c.translate(-.5,-.349)
  const pad=(x:number,y:number,W:number,H:number,r:number,color:string|CanvasGradient)=>{
    c.fillStyle=color;c.beginPath();c.roundRect(x,y,W,H,r);c.fill()
  }
  const cast=()=>{c.shadowColor='#1d0e03a0';c.shadowBlur=.035*h;c.shadowOffsetY=.014*h}
  const paint=(f:Pict,x:number,y:number,W:number,H:number,R:number)=>{
    c.save();c.beginPath();c.roundRect(x,y,W,H,R);c.clip()
    c.scale(1/w,1/h);coverAt(c,f.img,f.iw,f.ih,x*w,y*h,W*w,H*h,.5,.5);c.restore()
  }
  c.save();cast();pad(.168,.519,.673,.399,.023,'#a98c6a');c.restore()
  c.strokeStyle='#e5c7a6ad';c.setLineDash([.002,.003]);c.lineWidth=.001
  c.beginPath();c.roundRect(.176,.53,.657,.377,.016);c.stroke();c.setLineDash([])
  if(step>=3){
    const proof=(f:Pict,x:number,y:number,a:number,appear:number)=>{
      c.save();c.translate(x,y);c.rotate(a);cast()
      pad(-.081,-.129,.162,.253,.005,'#fff7e8');c.shadowColor='transparent'
      if(!proofWhite||step!==appear)paint(f,-.075,-.119,.15,.201,.001)
      c.restore()
    }
    if(step>=3)proof(b,.122,.622,-.151,3)
    if(step>=4)proof(d,.863,.684,.118,4)
  }
  if(step>=5){
    c.save();c.translate(.874,.336);c.scale(h/w,1);cast()
    const circle=(r:number,color:string)=>{c.fillStyle=color;c.beginPath();c.arc(0,0,r,0,Math.PI*2);c.fill()}
    circle(.152,'#ebe3cf');pad(.061,-.028,.098,.057,.025,'#fffbf3');circle(.108,'#fff7e7')
    c.shadowColor='transparent';circle(.097,'#bd9d74');circle(.089,'#562914');circle(.085,'#361a0b')
    c.strokeStyle='#f4e2cd6a';c.lineWidth=.005;c.beginPath();c.arc(0,0,.077,3.1,4.73);c.stroke()
    if(proofWhite&&step===5)circle(.152,'#fff7e8')
    c.restore()
  }
  if(step<2){c.restore();return}
  const base=c.createLinearGradient(.24,.62,.74,.9)
  base.addColorStop(0,'#a29d9b');base.addColorStop(.3,'#e5e5e7');base.addColorStop(1,'#9d999a')
  c.save();cast();c.fillStyle=base;c.beginPath();c.moveTo(.248,.595);c.lineTo(.752,.595);c.lineTo(.803,.879);c.quadraticCurveTo(.805,.898,.787,.898)
  c.lineTo(.213,.898);c.quadraticCurveTo(.195,.898,.197,.879);c.fill();c.restore()
  for(let j=0;j<5;j++){
    const dx=.0322+.00083*j
    for(let i=0;i<14;i++){
      if(j===4&&i>3&&i<10)continue
      pad(.5+(i-7)*dx,.616+.029*j,dx*(j===4&&i===3?6.9:.91),.024,.003,'#252428')
    }
  }
  pad(.418,.769,.164,.095,.007,'#938e91');pad(.419,.771,.162,.091,.006,'#c5c2c2')
  c.save();c.translate(.5,.588);c.scale(1,tilt);c.translate(-.5,-.588)
  cast();pad(.247,.069,.506,.537,.018,'#bfbdba')
  c.shadowColor='transparent';pad(.249,.072,.502,.529,.016,'#111116')
  pad(.2605,.1095,.479,.479,.004,'#09090b')
  if(step>=7)paint(p,.2605,.1095,.479,.479,.002)
  const reflection=c.createLinearGradient(.274,.066,.643,.61)
  reflection.addColorStop(0,'#ffffed46');reflection.addColorStop(.41,'#fef7ff0e');reflection.addColorStop(.42,'#ffffff00');reflection.addColorStop(1,'#05112a1b')
  c.globalAlpha=1-zoom;pad(.2605,.1095,.479,.479,.004,reflection)
  pad(.498,.086,.004,.007,.003,'#464751');c.restore();c.restore()
}

// 61 和 62 共用同一套天空选区。先用亮度与蓝色分量估计天空，建筑的纹理与运动车流单独保留。
// 上下两行是实测色带的两端。夜色到晨光的过渡沿天际线展开，避免白云和塔身同时染成纯色。
const weather=[
  [0x001120,0x092b3a],[0x619b86,0xb8ca7f],[0x948a62,0xd7c048],
  [0x00a1b2,0x33d2b7],[0xa47a85,0xe0b282],[0x00a686,0x09dd7e],
  [0x886dbb,0xcfa7c5],[0x00a35d,0x81da2f],[0x0082c2,0x6cbacb],
  [0x92844e,0xe0c30c],[0x007ac6,0x00c0d8],[0xb96140,0xfda502],
  [0x00787c,0x00c38e],[0x754759,0xdc7660],[0x2d4c60,0x908d8c],[0x0f3145,0x51676f]
].map(pair=>pair.map(rgb=>[rgb>>16,(rgb>>8)&255,rgb&255]))
let weatherCanvas:HTMLCanvasElement|undefined
export function towerSky(c:Ctx,w:number,h:number,source:Pict,step:number,fade:number,short=false){
  const layer=weatherCanvas??=document.createElement('canvas')
  const W=Math.min(768,w),H=Math.round(W*h/w)
  if(layer.width!==W||layer.height!==H){layer.width=W;layer.height=H}
  const g=layer.getContext('2d',{willReadFrequently:true})!
  coverAt(g,source.img,source.iw,source.ih,0,0,W,H,.5,.5)
  const frame=g.getImageData(0,0,W,H),px=frame.data
  const order=[3,7,1,5,8,2,6,0,4,9]
  const keys=[1,6,4,8,1,3,14,2,1,6]
  const slots=new Uint8Array(10)
  if(short)slots.fill([0,13,11,4][step])
  else if(step>=18)slots.fill(Math.min(15,step-17))
  else{
    const shift=Math.max(0,step-10)
    for(let i=0;i<Math.min(step,10);i++)slots[(order[i]+shift*3)%10]=keys[(i+shift)%10]
  }
  // 末段连续消光。起始夜景保持点亮塔身的暖光。
  const dusk=step===32?clamp(fade):0
  for(let y=0;y<H;y++){
    const v=y/H,blend=clamp(v*1.49),gate=clamp((.934-v)*5.2)
    for(let column=0;column<10;column++){
      const phase=slots[column]
      const [top,base]=weather[phase]
      const energy=phase===0?0:(phase>=14?.54:1)*(1-dusk)
      const tone=(j:number)=>(top[j]+(base[j]-top[j])*blend)*(1-dusk)+(weather[0][0][j]*(1-blend)+weather[0][1][j]*blend)*dusk
      const R=tone(0),G=tone(1),B=tone(2)
      const left=Math.round(column*W/10),right=Math.round((column+1)*W/10)
      for(let x=left;x<right;x++){
        const off=(y*W+x)*4,r=px[off],green=px[off+1],b=px[off+2]
        const sky=gate*clamp((b-100+(b-r)*.72)/77)*clamp((b-r+32)/42)
        const light=(.36+.64*energy)*(1-sky)
        const amber=clamp((r-green-2)*.045)*clamp((r-38)*.027)*(1-sky)
        const haze=(.68+.35*b/255)*(.99-.22*x/W)*sky
        const cloud=sky*clamp((r-138)/107)*(12+41*energy)
        px[off]=r*light+R*haze+cloud+amber*(100-60*energy)
        px[off+1]=green*light+G*haze+cloud+amber*15
        px[off+2]=b*light+B*haze+cloud+(1-energy)*(1-sky)*9
      }
    }
  }
  g.putImageData(frame,0,0)
  c.save()
  c.drawImage(layer,0,0,w,h)
  c.globalAlpha=.088;c.globalCompositeOperation='overlay'
  coverAt(c,source.img,source.iw,source.ih,0,0,w,h,.5,.5)
  c.restore()
}

// 行人灯始终按灯心对齐。转场会改变遮光罩的透视角，图形本身不离开对位点。
export function pedestrian(c:Ctx,h:number,x:number,y:number,size:number){
  c.save()
  c.translate(x,y);c.scale(h*size,h*size)
  const shade=c.createLinearGradient(-.49,-.52,.47,.61)
  shade.addColorStop(0,'#534947');shade.addColorStop(.38,'#211d1b');shade.addColorStop(.82,'#1a1818');shade.addColorStop(1,'#5e4839')
  c.shadowBlur=.024*h;c.shadowColor='#150b08ad';c.fillStyle='#4f4641'
  c.fillRect(-.75,-.174,.29,.12)
  c.fillStyle=shade;c.beginPath();c.roundRect(-.506,-.498,1.015,1.014,.053);c.fill()
  c.shadowColor='transparent'
  c.fillStyle='#111214';c.beginPath();c.roundRect(-.431,-.43,.87,.855,.05);c.fill()
  for(const px of [-.466,.474])for(const py of [-.454,.46]){
    c.beginPath();c.arc(px,py,.012,0,Math.PI*2);c.fillStyle='#a89f8c';c.fill()
  }
  c.lineJoin='round';c.lineCap='round'
  c.fillStyle='#fffee5';c.shadowBlur=.01*h;c.shadowColor='#fffbd8';c.strokeStyle='#fffbdf';c.lineWidth=.083
  c.beginPath();c.arc(.06,-.295,.075,0,Math.PI*2);c.fill()
  c.beginPath();c.moveTo(.023,-.147);c.lineTo(-.025,.046)
  c.lineTo(.119,.172);c.lineTo(.151,.315);c.moveTo(-.027,.03);c.lineTo(-.182,.302)
  c.moveTo(-.202,.016);c.lineTo(-.116,-.114);c.lineTo(.027,-.16);c.lineTo(.199,-.011);c.stroke()
  c.globalAlpha=.25;c.shadowColor='transparent'
  for(let i=0;i<31;i++){c.fillStyle='#000';c.fillRect(-.421,-.413+.027*i,.85,.004)}
  c.restore()
}

// 在低分辨率下沿亮天到暗山的梯度找一条连续边界。每列只允许小步移动，过滤建筑、树梢等离群点。
// 输出仍直接裁切第二机位的当前帧，不缓存某一帧的轮廓或像素。
let ridgeBuffer: HTMLCanvasElement | undefined
export function mountainReveal(c:Ctx,w:number,h:number,land:Pict,offset:number) {
  const W=224,H=126
  if(!ridgeBuffer){
    ridgeBuffer=document.createElement('canvas')
    ridgeBuffer.width=W;ridgeBuffer.height=H
  }
  const g=ridgeBuffer.getContext('2d',{willReadFrequently:true})!
  g.clearRect(0,0,W,H)
  g.save()
  g.scale(W/w,H/h)
  coverAt(g,land.img,land.iw,land.ih,0,0,w,h,.5,.5)
  g.restore()
  const pixels=g.getImageData(0,0,W,H).data
  const value=new Float32Array(W*H),from=new Int16Array(W*H)
  const energy=new Float32Array(W*H)
  const lo=18,hi=H-15
  for(let p=0;p<value.length;p++)
    value[p]=(77*pixels[4*p]+150*pixels[4*p+1]+29*pixels[4*p+2])/256
  for(let x=0;x<W;x++)for(let y=lo;y<=hi;y++){
    const p=y*W+x
    const change=.5*(value[p-2*W]+value[p-W]-value[p+2*W]-value[p+W])
    let best=x?-Infinity:0,prev=y
    if(x)for(let z=Math.max(lo,y-3);z<=Math.min(hi,y+3);z++){
      const v=energy[z*W+x-1]-3.5*Math.abs(z-y)
      if(v>best){best=v;prev=z}
    }
    energy[p]=best+Math.min(105,Math.max(0,change))-.16*Math.abs(y-.56*H)
    from[p]=prev
  }
  let y=lo
  for(let z=lo+1;z<=hi;z++)if(energy[z*W+W-1]>energy[y*W+W-1])y=z
  const top=new Int16Array(W)
  for(let x=W-1;x>=0;x--){
    top[x]=y
    y=from[y*W+x]
  }
  c.save()
  c.beginPath();c.moveTo(0,h)
  for(let x=0;x<W;x++){
    const smooth=(top[Math.max(0,x-1)]+2*top[x]+top[Math.min(W-1,x+1)])/4
    c.lineTo(w*x/(W-1),h*clamp((smooth+1.4)/H+offset))
  }
  c.lineTo(w,h);c.closePath();c.clip()
  coverAt(c,land.img,land.iw,land.ih,0,0,w,h,.5,.5)
  c.restore()
}

// 十六拍色格重复两轮。位置以 4×4 的行优先序记，颜色只还原在同一底片的选中区域。
const colorsByBeat = [
  '569a','0569a','03569a','012369',
  '0123de','02578ade','0123456789abcdef','0134689be',
  '03478b','013457b','0145abe','14569abde',
  '0123456789abcdef','0123478bde','0123de','12478bde'
]
export function colorTiles(c:Ctx,w:number,h:number,source:Pict,beat:number,fade:number,gap:number,ink:string,
  tint=0,clear=.1,leftTone='#fa9639',rightTone='#3ed3dd'){
  const close=beat>=33
  const order=colorsByBeat[beat>=32?0:beat%16]
  c.save()
  if(close){
    c.fillStyle=ink;c.fillRect(0,0,w,h)
  }else{
    c.save()
    c.globalCompositeOperation='saturation'
    c.globalAlpha*=clamp(fade)
    c.fillStyle='#777';c.fillRect(0,0,w,h)
    c.restore()
  }
  c.beginPath()
  for(const id of order){
    const i=parseInt(id,16)
    c.rect(w*(i%4)/4,h*Math.floor(i/4)/4,w*.25,h*.25)
  }
  c.clip()
  coverAt(c,source.img,source.iw,source.ih,0,0,w,h,.5,.5)
  // 暗枝、天空等低饱和区域在还色的第一格容易看不见切换。只给当帧打开的格子分色。
  // color 保留底片层次，叠一点同色滤光提起暗部。中央保留人物本色，历史工程仍默认零混合。
  if(tint>0){
    const half=clamp(clear)*.5
    c.save()
    c.globalCompositeOperation='color'
    c.globalAlpha*=clamp(tint)
    for(const right of [false,true]){
      const x=right?w:0,end=w*(.5+(right?half:-half))
      const color=right?rightTone:leftTone
      const wash=c.createLinearGradient(x,0,end,0)
      wash.addColorStop(0,color)
      wash.addColorStop(.46,color)
      wash.addColorStop(1,/^#[a-f0-9]{6}$/i.test(color)?color+'00':'transparent')
      c.fillStyle=wash
      c.fillRect(Math.min(x,end),0,Math.abs(x-end),h)
      // 纯色相映射对近黑的树荫不起作用。使用同一遮罩，在每一格打开时让阴影也显色。
      c.save()
      c.globalCompositeOperation='screen'
      c.globalAlpha*=.18
      c.fillRect(Math.min(x,end),0,Math.abs(x-end),h)
      c.restore()
    }
    c.restore()
  }
  const pad=h*gap*(close?1.85:1)
  if(pad>0){
    c.fillStyle=ink
    c.globalAlpha*=close?.97:.39
    for(let j=1;j<4;j++){
      c.fillRect(w*j/4-pad/2,0,pad,h)
      c.fillRect(0,h*j/4-pad/2,w,pad)
    }
  }
  c.restore()
}

// 左上到右下，再从右上回到左下。中心窗最后再压一次，后续两次曝光都只作用于它。
const crossPositions=[[24,25],[58,40],[97,54],[136,69],[170,84],[170,25],[136,40],[58,69],[24,84]]
export function crossPrints(c:Ctx,w:number,h:number,cards:Pict[],step:number,scale:number,exposure:number,paper:string){
  c.save()
  c.fillStyle=paper;c.fillRect(0,0,w,h)
  const sequence=[0,1,2,3,4,5,6,7,8,2]
  for(let j=0;j<Math.min(step,sequence.length);j++){
    const id=sequence[j]
    const p=cards[id]??cards[id%4]
    const [x,y]=crossPositions[id]
    const width=w*62/256*scale,height=h*35/144*scale
    const l=w*(x+31)/256-width/2,top=h*(y+17.5)/144-height/2
    const lit=step===j+1||(j===9&&(step===12||step===14))
    c.save()
    c.beginPath();c.rect(l,top,width,height);c.clip()
    coverAt(c,p.img,p.iw,p.ih,l,top,width,height,.5,.5)
    if(lit){
      c.globalCompositeOperation='screen'
      c.globalAlpha*=clamp(exposure)
      coverAt(c,p.img,p.iw,p.ih,l,top,width,height,.5,.5)
      c.fillStyle='#fff5e4'
      c.globalAlpha*=.46
      c.fillRect(l,top,width,height)
    }
    c.restore()
  }
  c.restore()
}
