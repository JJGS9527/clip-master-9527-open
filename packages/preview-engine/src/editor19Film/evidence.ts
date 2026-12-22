import { box, rect, glint, ellipse, shade, photo, txt, gradient, ease, mix, out, sat, roman, song, mono,
  tau, rand, shadow, vignette, linePath, type Ctx, type Film, type Frame, type Pict } from './kit'
/** 唱片的纹路不随半径跳动，光斑保持在灯架上，标签随盘芯转动。 */
export function vinyl(c:Ctx,r:number,t:number,disc:string,label:string,hole:string,grooves=62,shine=.41,spin=.46){
  ellipse(c,0,0,r,r,disc)
  c.save();c.globalAlpha*=.41
  c.lineWidth=r*.002
  const n=Math.max(1,Math.round(grooves))
  for(let j=0;j<n;j++){
    c.beginPath();c.arc(0,0,r*(.339+.642*j/n),0,tau)
    c.strokeStyle='#ffffff'+(29+Math.floor(rand(j)*84)).toString(16).padStart(2,'0')
    c.stroke()
  }
  c.restore()
  const a=.129*t+.009*Math.sin(t*6)
  for(let j=0;j<3;j++){
    const v=j*2.3+.026*Math.sin(a)+.3
    for(let k=0;k<11;k++){
      const s=v+.034*k
      c.save();c.globalAlpha*=Math.sin(k*Math.PI/11)*shine
      c.beginPath();c.moveTo(0,0);c.arc(0,0,r,s,s+.036);c.closePath();c.fillStyle='#92859799';c.fill()
      c.restore()
    }
  }
  c.save();c.rotate(t*spin)
  ellipse(c,0,0,r*.318,r*.318,label)
  c.beginPath();c.moveTo(0,0);c.arc(0,0,r*.317,1.86,4.25);c.closePath();c.fillStyle='#00000025';c.fill()
  ellipse(c,r*.205,0,r*.045,r*.045,hole)
  ellipse(c,0,0,r*.029,r*.029,hole)
  c.restore()
}
export function splitPaper(c:Ctx,w:number,h:number,key:number,half:number,jag:number){
  const count=31
  c.beginPath();c.moveTo(half*w*.563,-h*.59);c.lineTo(.034*w,-.59*h)
  for(let i=0;i<=count;i++){
    const y=(i/count-.5)*h
    c.lineTo(w*(.018+Math.sin(i*.27+.1)*.022+jag*(rand(i+key)-.5)+.062*y/h),y)
  }
  c.lineTo(half*w*.563,.59*h);c.closePath()
}
function slip(c:Ctx,p:Pict,w:number,h:number,name:string,paper:string,red:string,ink:string,inkSize:number,family:string,unknown:boolean,unknownTag='?'){
  c.save()
  c.beginPath();const n=33
  for(let j=0;j<=n;j++)c.lineTo(w*(j/n-.5),-h*.484-(j%2)*w*.019)
  for(let j=n;j>=0;j--)c.lineTo(w*(j/n-.5),h*.484+(j%2)*w*.018)
  c.closePath()
  c.fillStyle=paper;c.fill();c.clip()
  const sh=gradient(c,0,-h*.48,w*.12,h*.5,'#ffe4c930','#2c0c0011','#fffbea96','#1f070016')
  rect(c,box(-w*.5,-h*.5,w,h),sh)
  txt(c,name,0,-.329*h,w*.128*inkSize,.815*w,ink,family,'800')
  c.save()
  const imageH=h*.303
  rect(c,box(-.438*w,-.227*h,.876*w,imageH),ink)
  if(p.ih>p.iw){
    // 实物原图只取主体，不能把另一张单据上的金额当作未知结果。
    const q=.876*w/p.iw
    const ph=imageH/q
    c.drawImage(p.img,0,(p.ih-ph)*.39,p.iw,ph,-.438*w,-.227*h,w*.876,imageH)
  }else photo(c,p,0,-.227*h+imageH*.5,w*.876,imageH)
  c.restore()
  c.save();c.setLineDash([w*.018,w*.015])
  linePath(c,[[-w*.418,h*.153],[w*.418,h*.153]],ink,w*.003)
  c.restore()
  if(unknown)txt(c,unknownTag,0,.309*h,.291*w,.74*w,red,roman,'italic 700')
  else{
    for(let j=0;j<48;j++){
      const x=-w*.372+j*w*.0155
      rect(c,box(x,h*.246,w*(.002+.009*rand(j*3)),.096*h),ink)
    }
    c.save();c.globalAlpha*=.64
    rect(c,box(-w*.325,h*.365,w*.65,h*.008),red);c.restore()
  }
  c.restore()
}
/** 记录证据变化，而非重新排版全部镜头。撕开后整张证物从画面中物理移除。 */
export function evidence(f:Film):Frame{
  const {c,W,H,S,b,P,t,u,v,i,key,dt,elapsed,o,pics,names}=f
  const paper=o.ink??'#f7ebcd',red=v.color??'#d53724',bg=o.back??'#341613',ink=o.shade??'#201717'
  rect(c,b,bg)
  const time=elapsed
  const end=key==='missing',open=key==='sleeve',rip=key==='rip'
  const count=pics.length,index=sat(i-1,0,count-1)
  const reveal=ease((dt+.06)*(o.travel??1)/.37)
  const missing=sat((v.unknownIndex??count)-1,0,count-1)
  if(v.caseTheme==='folder'){
    // 非音乐素材用无字档案夹，透明度受桌面灯光影响。沿用同一取证顺序。
    const w=Math.min(W*.91,S*1.52),h=Math.min(H*.79,S*1.27)
    c.save();c.translate(W*.49,H*.446);c.rotate(-.109+.034*ease(t/.8))
    shadow(c,S,1.18,'#080203c1')
    rect(c,box(-.48*w,-.538*h,.36*w,.201*h),'#ad7241',S*.025)
    rect(c,box(-.505*w,-.47*h,w,h),'#835334',S*.028)
    c.shadowColor='transparent'
    rect(c,box(-.494*w,-.45*h,.978*w,.96*h),gradient(c,-w/2,h/2,w/2,-h/2,'#493127','#885638','#5b392c'),S*.023)
    c.restore()
  }else{
    c.save();c.translate(W*(P?.219:.256),H*(P?.28:.465))
    shadow(c,S,1.04,'#080203c1')
    ellipse(c,0,0,.644*S,.644*S,'#100909')
    c.shadowColor='transparent'
    vinyl(c,.643*S,time,'#120e16',red,paper,o.density,undefined,o.offset);c.restore()
  }
  glint(c,W*.98,H*.063,S*.69,'#c00b0441')
  const lamp=gradient(c,W*.14,H*.12,W*.941,H*.58,'#10030c7d','#34050400','#fc493430','#15020a7d')
  rect(c,b,lamp)
  const stackW=S*(P?.425:.459),span=(P?.237:.415)*S
  const stackH=stackW*1.423
  const nx=P?.50*W:.556*W
  const center=P?.441*H:.428*H
  const ids=Array.from({length:count},(_,j)=>j).filter(j=>j!==index)
  ids.push(index)
  const blend=open?0:end?0:out((t+.029)/.386)
  const prior=v.link&&v.prior?v.prior-1:-1
  const target=P?.684:.486
  const tallH=target*S*1.423
  const midX=P?.5*W:.562*W
  const midY=P?.433*H:.416*H
  for(const j of ids){
    if(end&&j===missing)continue
    const focus=j===index
    const prev=!open&&j===prior&&v.link&&(!focus||rip)
    const join=end||open?0:rip&&focus?1:focus?blend:prev?1-blend:0
    const rem=end&&j===(missing>0?missing-1:missing+1)?1:0
    const offset=j-(count-1)*.5+(end?.022:0)
    const k=open?out((t+.16-j*.156)/.49):1
    if(k<=.001)continue
    const x=mix(nx+offset*span,midX,join)
    const y=mix(center+S*(P?.217*Math.abs(offset)-.064*j-.081:.08*Math.abs(offset)-.03*j),midY,join)-(1-k)*H*1.22
    const angle=mix(.185*offset+(1-k)*.34,.042*(j%2?-1:1),join)
    const width=mix(stackW,target*S,join)*(1+.022*u),height=mix(stackH,tallH,join)*(1+.022*u)
    const img=pics[j]!
    const draw=()=>slip(c,img,width,height,names[j]??'',paper,red,ink,o.typeScale??1,o.typeface??song,j===missing,o.glyph)
    c.save();c.translate(x,y);c.rotate(angle)
    if(rip&&focus&&reveal>0){
      const g=sat((dt*(o.travel??1)-.14)/.95)
      for(const side of [-1,1]){
        c.save();c.translate(side*S*(.092*reveal+g*.136),S*(side*reveal*.039+g*g*1.98))
        c.rotate(side*(.14*reveal+.57*g))
        splitPaper(c,width,height,13,side,o.strength??.081)
        c.clip();draw()
        c.restore()
      }
    }else{
      c.save();shadow(c,S,.76,'#0e0102bf')
      rect(c,box(-.496*width,-height*.473,width*.992,height*.95),paper);c.restore()
      draw()
      if(!open&&!end&&join<1){
        c.save();c.globalAlpha*=(1-join)*.66
        rect(c,box(-.501*width,-.496*height,width*1.003,height*.992),ink);c.restore()
      }
    }
    if(rem&&end)glint(c,.018*S,.23*S,.321*S,'#ffd38117')
    c.restore()
  }
  if(end){
    const h=out(t/.49)
    c.save();c.translate(nx+span*.85*(missing-(count-1)*.5),center+S*.037)
    c.rotate(.183);c.scale(h,h);c.shadowBlur=S*.018;c.shadowColor='#170400f0'
    txt(c,o.glyph??'?',0,0,S*.411,S*.314,paper,roman+','+mono,'italic 700');c.restore()
  }
  shade(c,b,S*(P?.577:.36),rip?.82:.65)
  vignette(c,W,H,'#14010ac3')
  return {subY:H*(P?.805:.861)}
}
