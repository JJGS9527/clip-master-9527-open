/** 只合成主画面。字幕和 MG 在外层独立画，独立视频效果使用同一合成器。 */
import { label, land, mark, path } from './editor19Art'
type C = CanvasRenderingContext2D
type Face = { x:number; y:number; w:number; h:number }
type TilePainter = (c:C,win:Face,room:number)=>void
type Blit = (c:C,cut:boolean)=>void
const tau=Math.PI*2
function random(i:number){const x=Math.sin(i*243.41+147.5)*37485.233;return x-Math.floor(x)}
export function scenery(c:C,W:number,H:number,t:number,phase:number){
  const S=Math.min(W,H)
  const g=c.createLinearGradient(0,0,0,H)
  const colors=phase===1?['#10204b','#704988','#f5ad96']:phase===2?['#243758','#f7ac83','#ffdda6']:['#080e24','#272b69','#cd6586']
  colors.forEach((v,i)=>g.addColorStop(i*.5,v))
  c.fillStyle=g;c.fillRect(0,0,W,H)
  for(let j=0;j<118;j++){
    c.fillStyle='rgba(255,249,220,'+(.52+.37*Math.sin(j*3+t))+')'
    c.fillRect((random(j)*W+t*S*.002)%W,random(252+j)*H*.72,S*(.001+j%3*.0008),S*.002)
  }
  if(phase!==3){
    c.save();c.translate(W*.22+S*.025*Math.sin(t*.4),H*.26)
    const r=S*(phase===1?.159:.091)
    c.rotate(-.4)
    const planet=c.createRadialGradient(-r*.54,-r*.65,0,0,0,r)
    planet.addColorStop(0,'#fff3c8');planet.addColorStop(.52,phase===1?'#f2a099':'#fff9cf');planet.addColorStop(1,phase===1?'#774168':'#ffcc97')
    c.fillStyle=planet;c.shadowColor='#ffcca1';c.shadowBlur=r*.34
    c.beginPath();c.arc(0,0,r,0,tau);c.fill()
    if(phase===1){c.strokeStyle='#ffd9baab';c.lineWidth=.094*r;c.beginPath();c.ellipse(0,0,r*1.55,r*.24,0,-.9,4.1);c.stroke()}
    c.restore()
    for(let j=0;j<5;j++){
      c.beginPath();c.moveTo(0,H)
      for(let k=0;k<=120;k++){
        const u=k/120+.013*t*(j+1)
        c.lineTo(W*k/120,H*(.48+.105*j)+S*(.06*Math.cos(12*u+j)+.032*Math.sin(32*u+2*j)+.006*Math.cos(u*211)))
      }
      c.lineTo(W,H);c.fillStyle=['#93537388','#794c6c','#503959','#302745','#18182e'][j]!;c.fill()
    }
  }else{
    for(let j=0;j<3;j++)for(let i=0;i<23;i++){
      const x=((i/21+t*.003*(j+1))%1.1-.05)*W,w=W/21
      const y=H*(.45+.145*j-random(i+45*j)*.33)
      c.fillStyle=['#393563','#20264a','#10142a'][j]!;c.fillRect(x,y,w,H-y)
      for(let a=0;a<4;a++) for(let b=0;b<28;b++){
        if(random(i*23+a*773+b+j*441)<.65)continue
        c.fillStyle=b%3?'#ffca8196':'#97c7f981';c.fillRect(x+w*(a+.45)/4,y+(b+1)*S*.018,w*.085,S*.007)
      }
    }
  }
}
export function weather(c:C,W:number,H:number,t:number,j:number,intensity:number) {
  const S=Math.min(W,H)
  c.save();c.globalAlpha*=intensity
  if(j===3){
    const g=c.createRadialGradient(W*.8,H*.16,0,W*.8,H*.16,S*.82)
    g.addColorStop(0,'#fffce1df');g.addColorStop(.18,'#ffd79963');g.addColorStop(1,'#ffb36100')
    c.fillStyle=g;c.fillRect(0,0,W,H)
    c.translate(W*.8,H*.16);c.rotate(.06*Math.sin(t))
    for(let a=0;a<16;a++){c.rotate(tau/16);c.fillStyle='#fff7be0c';c.beginPath();c.moveTo(0,0);c.lineTo(S,.08*S);c.lineTo(S,-.08*S);c.fill()}
  }else{
    const rain=j===1
    c.fillStyle=rain?'#09285855':'#d9f1ff2a';c.fillRect(0,0,W,H)
    for(let i=1;i<=148;i++){
      const z=.4+random(i),y=((random(174+i)+t*(rain?.83:.13)*z)%1.13-.07)*H
      const x=((3+random(i+760)+(rain?-y*.17/W:.031*Math.cos(i+t*z)))%1)*W
      if(rain)path(c,[[x,y],[x-S*.009*z,y+S*.05*z]],'#d4f7ff83',z*S*.0018)
      else {c.beginPath();c.fillStyle='#ffffffb9';c.arc(x,y,z*z*S*.0036,0,tau);c.fill()}
    }
  }
  c.restore()
}
export function storyShot(c:C,W:number,H:number,face:Face,style:number,phase:number,t:number,dur:number,accent:string,title:string,blit:Blit,matte:boolean,strength=1,enter=.29,leave=.25,fixedTile?:TilePainter,directed=false){
  if(!phase||!strength)return
  const S=Math.min(W,H),x=face.x+.5*face.w,y=face.y+.42*face.h
  const a=land(t/enter)*land((dur-t)/leave)*strength
  const rect=(x:number,y:number,w:number,h:number,col:string)=>{c.fillStyle=col;c.fillRect(x,y,w,h)}
  function draw(dx=0,dy=0,zoom=1,cut=false,mirror=false){
    c.save();c.translate(x+dx,y+dy);c.scale(mirror?-zoom:zoom,zoom);c.translate(-x,-y);blit(c,cut);c.restore()
  }
  function tile(X:number,Y:number,w:number,h:number,z:number,mirror=false){
    c.save();c.beginPath();c.rect(X,Y,w,h);c.clip()
    // 拼格直接从原画面取景。高亮只改变边框，不推拉人像，也不复用全屏的跟踪镜头。
    if(fixedTile){
      if(mirror){c.translate(2*X+w,0);c.scale(-1,1)}
      fixedTile(c,{x:X,y:Y,w,h},style===5&&title&&phase===1?.27:.1)
      c.restore()
      return
    }
    const k=Math.max(w/Math.max(1,2*Math.min(x,W-x)),h/Math.max(1,2*Math.min(y,H-y)),Math.min(w/Math.max(1,face.w*1.7),h/Math.max(1,face.h*1.6)))*z
    draw(X+w/2-x,Y+h/2-y,k,false,mirror);c.restore()
  }
  const shade=(col:string)=>rect(0,0,W,H,col)
  c.save();c.globalAlpha*=a
  if(style===1){
    if(matte){scenery(c,W,H,t,phase);draw(0,0,1,true)}
    else{
      // 无蒙版时保留原人物，用场景围出一个推近的取景窗。
      scenery(c,W,H,t,phase)
      c.save();c.beginPath();c.roundRect(W*.16,H*.105,W*.68,H*.8,S*.2);c.clip()
      tile(.16*W,.105*H,.68*W,.8*H,1);c.restore()
    }
  }else if(style===2||style===8){
    const film=style===8
    c.save()
    if(!film&&phase===3){c.beginPath();c.rect(0,0,W*(.48+.42*Math.sin(t*2)),H);c.clip()}
    c.filter=film?['grayscale(1) contrast(1.32)','contrast(1.2) saturate(.62) brightness(.78)','sepia(.41) contrast(1.12) saturate(1.28)'][phase-1]!:phase===2?'sepia(.27) saturate(1.23)':'saturate(.34) contrast(1.17)'
    draw(0,0,film?1.02+.075*land(t*.4):1)
    c.filter='none';shade(film?(phase===1?'#1a19231a':phase===2?'#00498641':'#ffa2521a'):phase===2?'#ff943329':'#2362a23a');c.restore()
    if(film){
      const grad=c.createRadialGradient(x,y,S*.16,x,y,Math.max(W,H)*.67)
      grad.addColorStop(0,'#04081200');grad.addColorStop(1,'#05040cdc');c.fillStyle=grad;c.fillRect(0,0,W,H)
      for(let i=0;i<310;i++){const k=i+Math.floor(t*12)*311;rect(random(k)*W,random(k+883)*H,S*.0015,S*.002,'#fffee73c')}
      if(phase===2)mark(c,8,x+face.w*.47,y+face.h*.25,S*.058,accent,t,a)
    }
  }else if(style===3||style===6){
    const detail=style===3
    const X=x+(detail&&phase!==3?-.19*face.w:0),Y=y+(detail?-.09*face.h:.31*face.h)
    const radius=Math.min(.185*S,face.w*(detail?.56:.33))
    if(directed&&!detail){
      // 只在重读拍上沿面部中心推近，之后交还原来的表演。不会把嘴切成单独一块。
      const pulse=Math.sin(Math.PI*unitTime(Math.max(0,t),Math.min(dur,.51)))
      const k=1+a*(phase===1?.137:phase===3?.094:.06)*pulse*pulse*(face.w>W*.31?.5:1)
      c.save();c.translate(x,y);c.scale(k,k);c.translate(-x,-y);blit(c,false);c.restore()
    }else if(phase!==2){
      c.save();c.beginPath();c.arc(X,Y,radius*a,0,tau);c.clip()
      const z=1+(detail?.6:.32)*a*(.88+.12*Math.cos(t*10))
      c.translate(X,Y);c.scale(z,z);c.translate(-X,-Y);blit(c,false);c.restore()
    }
    if(detail){
      if(phase!==3)mark(c,phase===1?8:0,X,Y,radius*(phase===1?1.16:1),accent,t,a)
      else for(const side of [-1,1])mark(c,0,x+side*.195*face.w,Y,.25*face.w,accent,t,a)
    }else{
      const r=Math.min(S*.075,face.w*.28)
      const side=directed&&x>W*.51?-1:1
      const fitX=(v:number)=>directed?Math.max(r*1.27,Math.min(W-r*1.27,v)):v
      mark(c,phase,fitX(Math.max(r,Math.min(W-r,x+side*face.w*.71))),y-face.h*.27+Math.sin(t*7)*.07*r,r*a,accent,t)
      if(phase!==3)mark(c,phase===1?7:2,fitX(x-side*face.w*.66),y-.04*face.h,r*.76*a,accent,t)
    }
  }else if(style===4){
    const nx=phase===1&&H>W?1:phase===3?3:2,ny=phase===1&&W>=H?1:phase===3?3:2
    const w=W/nx,h=H/ny,pad=S*.004
    const live=Math.floor(t*1.45)%(nx*ny)
    shade('#101421')
    for(let j=0;j<nx*ny;j++){
      const X=j%nx*w,Y=Math.floor(j/nx)*h
      if(j===live)rect(X,Y,w,h,accent)
      const inset=pad*2
      tile(X+inset,Y+inset,w-2*inset,h-2*inset,1,j%2===1)
      if(j!==live)rect(X,Y,w,h,j%2?'#08132859':'#320a1a41')
    }
  }else if(style===5){
    if(phase===2)scenery(c,W,H,t,3)
    else {const g=c.createLinearGradient(0,0,0,H);g.addColorStop(0,phase===3?'#87786c':'#c79e89');g.addColorStop(.54,'#f4eade');g.addColorStop(1,'#7f604c');c.fillStyle=g;c.fillRect(0,0,W,H)}
    const w=Math.min(W*.84,H*(phase===2?1.2:.57)),h=Math.min(H*.7,w*(phase===2?.57:1.23))
    c.translate(W*.5,H*(phase===2?.422:.43));c.rotate(phase===1?-.078+.035*land(t):0)
    if(phase===2){for(const side of [-1,1])rect(side*w*.34-S*.012,h/2,S*.024,H,'#202136')}
    if(phase===3){
      for(const side of [-1,1]){const left=side*w*1.18-w*.42;rect(left-S*.013,-h*.4,w*.84+S*.026,h*.8,'#4a3024');tile(left,-h*.38,w*.84,h*.76,1.06,true)}
    }
    c.shadowBlur=S*.042;c.shadowColor='#110a0b88';c.shadowOffsetY=S*.023
    const rim=S*(phase===1?.012:.025)
    rect(-w/2-rim,-h/2-rim,w+rim*2,h+rim*2,phase===1?'#fffaf2':phase===2?'#172139':'#533d2e')
    c.shadowColor='transparent';tile(-w/2,-h/2,w,h,1)
    if(title){
      const yy=phase===1?-h*.39:h*.38
      rect(-w*.5,yy-h*.11,w,h*.22,phase===3?'#fff9edec':'#0d102386')
      label(c,title,0,yy,h*.13,w*.92,phase===3?'#31221c':'#fff9f1',900,phase===1?'Noto Serif SC':'Noto Sans SC')
    }
  }else if(style===7)weather(c,W,H,t,phase,1)
  else if(style===9){
    const moment=phase===1?land(t/.3)*land((Math.min(1.64,dur)-t)/.26):Math.sin(Math.PI*unitTime(t,dur))
    if(matte){
      // 空镜以风格场景替代原背景，避免残留原片中的人影。
      const field=c.createRadialGradient(W*.5,H*.41,0,W*.5,H*.52,Math.max(W,H)*.83)
      field.addColorStop(0,'#4258de');field.addColorStop(1,'#11153b')
      c.fillStyle=field;c.fillRect(0,0,W,H)
      if(phase===2)for(const side of [-1,1]){
        c.save();c.globalAlpha*=.53;draw(side*S*.25*moment,0,.92,true);c.restore()
      }
      if(phase===1)c.globalAlpha*=1-moment
      draw(phase===3?S*.26*moment*(t<dur/2?1:-1):0,0,1,true)
    }else{
      if(phase===1){c.globalAlpha*=moment;scenery(c,W,H,t,3)}
      else for(const side of [-1,1]){c.save();c.globalAlpha*=.58*moment;draw(S*side*.18*moment,0,1.08,false,phase===3);c.restore()}
    }
    if(phase!==1)mark(c,7,x+face.w*.7,y,S*.067*moment,accent,t)
  }
  c.restore()
}
function unitTime(t:number,dur:number){return Math.max(0,Math.min(1,t/Math.max(.1,dur)))}
