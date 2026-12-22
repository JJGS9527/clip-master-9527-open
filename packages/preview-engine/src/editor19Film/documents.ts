import { box, focus, gradient, rect, shadow, txt, sat, out, ease, mix, tau, rand, linePath, shade,
  roman, bold, song, type Ctx, type Frame, type Film, type Rect, type Pict } from './kit'
/** 实际像素坐标内画铅笔圈。结尾多转一小段，线宽有铅笔的压力变化。 */
export function pencilRing(c:Ctx,x:number,y:number,w:number,h:number,t:number,col:string,width:number,tilt:number){
  const progress=sat(t)
  if(progress<=0)return
  c.save();c.translate(x,y);c.rotate(tilt)
  for(let m=0;m<3;m++){
    c.save();c.globalAlpha*=m===0?.95:.37
    c.beginPath()
    for(let j=0;j<=Math.ceil(122*progress);j++){
      const u=Math.min(progress,j/122),a=u*tau*1.102-.924
      const k=1+.026*Math.sin(3*a)+.011*Math.cos(7*a)+.01*rand(33*j+m)+.081*(1-u)
      const X=w*k*Math.cos(a)+.07*u*w,Y=h*(k-.069*m)*Math.sin(a)+.21*(.47-u)*h
      if(!j)c.moveTo(X,Y);else c.lineTo(X,Y)
    }
    c.strokeStyle=col;c.lineCap='round';c.lineJoin='round';c.lineWidth=width*(m===0?.79:.39);c.stroke()
    c.restore()
  }
  c.restore()
}
/** 聚焦资料，长页按给定的原文中心滚动。宽屏保持原页比例。 */
export function pageFilm(f:Film):Frame{
  const {c,b,W,H,S,P,pics,u,v,entry,o}=f,p=pics[0]!
  const dark=v.film===1
  const bg=o.back??(dark?'#0d191a':'#f7f0db')
  const target=box(0,0,W,H*(P?.729:.754))
  rect(c,b,bg)
  const center=v.y??.47
  const k=ease((u-(o.offset??.18))*(v.tempo??1)/.53),doc=box(P?0:.093*W,0,W*(P?1:.814),target.h)
  const start=Math.min(center,doc.h*.5/(p.ih*doc.w/p.iw))
  const z=mix(1,v.scale??1.086,k)
  if(!P){
    c.save();shadow(c,S,.92)
    rect(c,doc,'#ffffff');c.restore()
  }
  c.save();c.translate(0,(1-entry)*S*.048)
  if(v.fit==='contain'){
    const scale=Math.min(doc.w/p.iw,doc.h/p.ih)
    c.drawImage(p.img,(W-scale*p.iw)*.5,(doc.h-scale*p.ih)*.5,scale*p.iw,scale*p.ih)
  }else focus(c,p,doc,z,v.x??.5,mix(start,center,k))
  c.restore()
  return {paper:!dark,subY:H*(P?.811:.853)}
}
const buff='#f0e6d1',red='#c72f1a'
function daylight(c:Ctx,S:number,W:number,H:number,p:number){
  c.save();c.globalCompositeOperation='multiply'
  const g=gradient(c,-W*.21,H,-W*.21+S*1.38,H*.05,'#63431d63','#c3935431','#fbecb512','#eccd9743')
  rect(c,box(0,0,W,H),g)
  c.translate(-W*.30+S*.05*p,-.3*H);c.rotate(-.573)
  for(const a of [.03,.52,.995,1.51,2.02]){
    const x=a*S
    rect(c,box(x,0,S*.194,H*2.41),gradient(c,x,0,x+S*.194,0,'#63401c00','#684d311c','#63401c00'))
  }
  c.restore()
}
export function investigate(f:Film):Frame{
  const {c,W,H,S,P,b,t,u,dt,key,pics,v,o,caption,names}=f
  const p=pics[0]!,q=pics[1],background=o.back??buff,pen=v.color??red
  const X=v.x??.5,Y=v.y??.5
  rect(c,b,background)
  if(key==='paper'){
    if(q)focus(c,q,b,1+.07*u,.53,.56)
    const a=out((t+.15)*1.7*(v.tempo??1))
    const w=Math.min(P?W*.846:W*.48,H*(P?.643:.631)*p.iw/p.ih)*(o.strength??1)
    const h=w*p.ih/p.iw
    c.save();c.translate(W*(o.propX??(P?.498:.35))-(1-a)*.24*W,H*(o.propY??(P?.394:.416))+(1-a)*.032*H)
    c.rotate((o.angle??-.095)+.051*u)
    c.save();shadow(c,S,1.67)
    rect(c,box(-w*.54,-h*.53,w*1.08,h*1.06),o.ink??'#fdfbf1');c.restore()
    c.drawImage(p.img,-w*.5,-h*.5,w,h)
    // 铜丝回形针，颜色由墨迹色决定。
    c.save();c.translate(w*.402,-h*.461)
    const pin=Math.min(.92,h/(S*1.2),w/(S*.65));c.scale(pin,pin)
    c.rotate(-.218)
    c.strokeStyle=pen;c.lineWidth=(o.stroke??.006)*S;c.lineCap='round'
    c.beginPath();c.moveTo(.04*S,-.055*S);c.lineTo(.04*S,.031*S);c.arc(.02*S,.031*S,.02*S,0,Math.PI);c.lineTo(0,-.112*S);c.stroke()
    c.restore();c.restore()
    daylight(c,S,W,H,u);shade(c,b,H*.355,.84)
    return {subY:H*(P?.838:.87)}
  }
  if(key==='compare'&&q){
    const deploy=ease(dt*2.38+.35)
    for(let j=0;j<2;j++){
      const area=P?box(W*.035,H*(.064+j*.349),W*.93,H*.307):box(W*(.035+j*.486),H*.145,W*.445,H*.506)
      c.save()
      c.translate(area.x+area.w*.5+(j===1?1:-1)*(1-deploy)*S*.72,area.y+area.h*.5)
      c.rotate((j===0?-.032:.017)+u*.012)
      const bg=box(-area.w*.5,-area.h*.5,area.w,area.h)
      c.save();shadow(c,S,.93);rect(c,bg,o.ink??'#fffdf3');c.restore()
      const z=box(bg.x,bg.y,bg.w,bg.h*(P?.67:.656))
      focus(c,j===0?p:q,z,v.scale??1.31,j===0?X:o.offset??.432,Y)
      pageEdges(c,z)
      c.save();c.translate(0,.324*area.h);c.rotate(-.056)
      txt(c,names[j]??'',0,0,.099*S*(o.typeScale??1),.412*W,pen,o.typeface??'Segoe Print,Ink Free,'+roman,'italic 700')
      c.restore();c.restore()
    }
    daylight(c,S,W,H,u);return {paper:true,subY:H*(P?.82:.838)}
  }
  // 标记与原文始终共用同一个变化矩阵，在长横屏上也不会让圈跑到隔壁的行。
  const angle=(o.angle??-.047)+.022*u
  const burst=out((t+.08)*(v.tempo??1)/.73)
  const rawWidth=P?W*1.21:W*1.116
  const doc=box((W-rawWidth)*.5,H*-.081,rawWidth,H*(P?.659:.633))
  const z=mix(v.link?1.65:1,(v.scale??1.96)*(P?.928:.635),burst)
  const focusX=X
  const docC=W*.5,docY=H*(P?.321:.319)
  c.save();c.translate(docC,docY);c.rotate(angle);c.translate(-docC,-docY)
  c.save();shadow(c,S,1.16);rect(c,doc,'#fffdf7');c.restore()
  const a=focus(c,p,doc,z,focusX,Y,.5,(docY-doc.y)/doc.h)
  const fx=a.x+a.w*X,fy=a.y+a.h*Y
  const width=Math.max(.023,Math.min(.183,.012*(caption.length||5)+.012))*a.w
  const height=Math.max(.028*S,.022*a.h)
  // 外围纸张在焦外略淡，中部在原图上直接圈，不离开上下文。
  const g=c.createLinearGradient(0,doc.y,0,doc.y+doc.h)
  for(const [stop,col] of [[0,'#fdf3dfad'],[.29,'#fff3dc6b'],[.47,'#fff4e400'],[.69,'#fff4e400'],[1,'#fff3dee1']] as const)g.addColorStop(stop,col)
  rect(c,doc,g)
  pencilRing(c,fx,fy,width,height,ease((dt+.035)/.337),pen,(o.stroke??.0061)*S,-.094)
  c.restore()
  if(caption){
    c.save();c.translate(.54*W,H*(P?.685:.684));c.rotate(-.106)
    const q=out((dt-.045)/.325)
    c.save()
    c.beginPath();c.rect(-.32*S,-.169*S,.64*S*q,.34*S);c.clip()
    txt(c,caption,0,0,S*(P?.191:.169)*(o.typeScale??1),.621*S,o.ink??pen,o.typeface??'Ink Free,Segoe Print,'+roman,'italic 700')
    c.restore()
    if(dt>.23)linePath(c,[[-S*.153,S*.102],[mix(-.153,.17,ease((dt-.23)/.208))*S,S*.098]],pen,.0046*S)
    c.restore()
  }
  daylight(c,S,W,H,u)
  return {paper:true,subY:H*(P?.844:.881)}
}
const orange='#ff642b',blue='#76e5f4',navy='#092936'
function grade(c:Ctx,b:Rect,cool:boolean){
  c.save();c.globalCompositeOperation='multiply'
  rect(c,b,cool?'#60c3fbc9':'#ff7022bf');c.restore()
  rect(c,b,cool?'#04235424':'#d8611a24')
}
export function timeDial(c:Ctx,x:number,y:number,r:number,portion:number,line:string,paper:string,color:string,
  weight:number,rotation:number,family:string,scale=1,arc=12){
  c.save();c.translate(x,y)
  const turn=sat(portion)
  for(let j=0;j<arc;j++){
    const a=rotation+tau*j/arc-Math.PI*.5
    c.beginPath();c.arc(0,0,r,a+.025,a+tau/arc-.025);c.lineWidth=weight
    c.strokeStyle=j<Math.round(arc*turn)?color:paper+'35';c.stroke()
  }
  txt(c,line,0,r*.02,r*.451*scale,r*1.47,paper,family,'700')
  c.restore()
}
// 保留原图的中心行，翻页时让边缘被裁到的行逐渐退白。
function pageEdges(c:Ctx,b:Rect){
  const g=c.createLinearGradient(0,b.y,0,b.y+b.h)
  g.addColorStop(0,'#ffffff');g.addColorStop(.12,'#ffffff00')
  g.addColorStop(.86,'#ffffff00');g.addColorStop(1,'#ffffff')
  rect(c,b,g)
}
function compareFill(f:Film,p:Pict,b:Rect,cool:boolean,z=1){
  const neutral=f.v.balance==='neutral'
  focus(f.c,p,b,z,f.v.x??.5,f.v.y??.5)
  if(neutral)pageEdges(f.c,b)
  else grade(f.c,b,cool)
}
export function financial(f:Film):Frame{
  const {c,W,H,S,P,b,dt,u,t,v,i,o,pics,key,caption,line,names}=f,p=pics[0]!,q=pics[1]!
  const accent=v.color??orange,ice=o.shade??blue,black=o.ink??navy
  const cool=i===2,stock=o.back??'#ffefce'
  const footer=P?.815:.866
  if(key==='ledger'){
    const signal=cool?ice:accent,bg=cool?black:stock
    rect(c,b,bg)
    const dx=out((t+.08)*2.8)
    const page=P?box(.04*W,.073*H,W*.92,H*.407):box(.485*W,.071*H,W*.477,H*.651)
    c.save();c.translate(page.x+page.w*.5+(1-dx)*S*.33,page.y+page.h*.5);c.rotate((cool?.027:-.023)*(1-u*.39))
    const paper=box(-page.w*.5,-page.h*.5,page.w,page.h)
    c.save();shadow(c,S,1.39,'#0a132240');rect(c,paper,'#ffffff');c.restore()
    focus(c,p,paper,(v.scale??1)+.057*u,v.x??.5,(v.y??.44)-.043)
    c.restore()
    const x=P?W*.5:W*.238,cy=P?.596*H:.367*H
    c.save();c.translate(x,cy+(1-dx)*.09*S)
    txt(c,caption,0,0,(P?.228:.213)*S*(o.typeScale??1),W*(P?.856:.405),signal,o.typeface??'Impact,Bahnschrift,'+bold,'700')
    txt(c,line,0,S*.166,.055*S,.734*S*(o.typeScale??1),cool?stock:black,song,'650','center',S*.008)
    c.restore()
    return {paper:!cool,subY:footer*H}
  }
  if(key==='period'){
    rect(c,b,black)
    for(let j=0;j<2;j++){
      const area=P?box(0,H*(.027+.377*j),W,.364*H):box(W*.5*j,0,W*.5,H*.771)
      const elapsed=j===0?dt:dt-(o.reveal??v.stagger??1.633)
      const reveal=ease((elapsed+.018)/.42)
      const pale=j===0
      rect(c,area,pale?stock:black)
      const x=area.x+area.w*(P?.30:.5),y=area.y+area.h*(P?.51:.61),r=S*(P?.191:.19)
      const color=pale?accent:ice,fg=pale?black:stock
      const paper=P?box(W*.564,area.y+area.h*.152,W*.415,area.h*.63):box(area.x+area.w*.074,area.h*.046,area.w*.851,area.h*.22)
      c.save();shadow(c,S,.65);rect(c,paper,'white');c.restore()
      focus(c,j?q:p,paper,1.026,.5,j?(v.y??.44):.418)
      pageEdges(c,paper)
      const count=sat(Math.round(v.periods?.[2]??12),2,60)
      const portion=v.periods?(v.periods[j]??0)/count:pale?(o.arcA??.25):(o.arcB??1)
      timeDial(c,x,y,r,portion*ease((elapsed+.216)/.68),reveal>.18?(pale?caption:line):'',fg,color,(o.stroke??.038)*S,-.019,o.typeface??song,o.typeScale,count)
      if(P)txt(c,names[j]??'',W*.772,area.y+area.h*.859,.044*S,W*.387,fg,bold,'600')
      else txt(c,names[j]??'',x,area.y+area.h*.939,.047*S,.48*W,fg,bold,'600')
    }
    return {subY:H*footer}
  }
  if(key==='pair'){
    for(let j=0;j<2;j++){
      const area=P?box(0,j*.5*H,W,.5*H):box(j*.5*W,0,.5*W,H)
      focus(c,j?q:p,area,(v.scale??1.07)+.083*u,(j?v.y:v.x)??.5,.5)
      grade(c,area,j===1)
      shade(c,area,area.h*.58,o.strength??.66)
      txt(c,names[j]??'',area.x+area.w*.50,area.y+area.h*(P?.426:.524),S*(P?.088:.078)*(o.typeScale??1),area.w*.86,stock,o.typeface??bold,'850')
    }
    return {subY:H*footer}
  }
  const rev=v.balance==='warm'
  const sweep=ease((dt+.205)*(v.tempo??1)/.443)
  const neutral=v.balance==='neutral'
  const folded=neutral?(P?box(.04*W,H*.165,W*.92,H*.436):box(.074*W,H*.106,W*.852,H*.643)):b
  if(neutral){
    rect(c,b,gradient(c,0,0,W,H,'#1e4854',black,'#071f2f'))
    c.save();shadow(c,S,1.7,'#00121ec7')
    rect(c,box(folded.x-S*.008,folded.y-S*.018,folded.w+S*.016,folded.h+S*.036),'#fff')
    c.restore()
  }
  compareFill(f,p,folded,rev,neutral?1:1.035+u*.056)
  if(sweep>0){
    c.save()
    const w=.104*S*Math.sin(Math.PI*sweep),X=mix(W+S*.06,-S*.06,sweep)
    c.beginPath();c.moveTo(X+w,0);c.lineTo(W,0);c.lineTo(W,H);c.lineTo(X-w,H);c.closePath();c.clip()
    compareFill(f,q,folded,!rev,neutral?1:1.10-u*.079)
    c.restore()
    if(w>0){
      c.save()
      if(neutral){c.beginPath();c.rect(folded.x,folded.y,folded.w,folded.h);c.clip()}
      c.transform(1,0,-2*w/H,1,X+w,0)
      rect(c,box(-w,0,1.23*w,H),gradient(c,-w,0,.23*w,0,'#20170500','#20170562',stock,'#eee0b3','#75573850'))
      c.restore()
    }
  }
  if(!neutral)shade(c,b,H*.31,.67)
  return {subY:H*footer}
}
