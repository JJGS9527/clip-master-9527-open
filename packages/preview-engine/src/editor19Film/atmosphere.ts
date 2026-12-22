import { box, focus, glint, rect, vignette, shade, txt, sat, out, ease, gradient, photo, ellipse,
  host, rand, mono, roman, type Frame, type Film, type Ctx } from './kit'
/** 按物距调速度。空间镜头给背景和主讲人两种不同的移动幅度。 */
export function depth(f:Film):Frame{
  const {c,W,H,S,P,b,v,a,u,entry,dt,t,pics,key,caption,o}=f,p=pics[0]!
  const tint=v.color??'#fbd27f',ink=o.ink??'#ecfcfe'
  if(key==='impact'){
    const k=ease((dt+.15)/.161),j=Math.sin(sat(dt/.16)*Math.PI)
    focus(c,p,b,(v.scale??1)+k*.32+j*.033,v.x??.5,v.y??.5)
    if(dt>=0&&dt<.12)rect(c,b,'rgba(235,251,255,'+.23*(1-sat(dt/.12))+')')
    shade(c,b,S*.49);return {subY:H*(P?.812:.853)}
  }
  const scene=key==='location',z=v.scale??1
  const pivot=v.x??.5,tilt=v.y??.5
  const k=o.travel??1
  if(scene){
    focus(c,p,b,1+.035*(1-entry)+.076*k*u,pivot,tilt)
    rect(c,b,gradient(c,0,0,0,.53*H,'#04132eb8','#13284944','#05141713'))
    if(caption){
      const size=(P?.295:.342)*S*(o.typeScale??1)
      const X=P?.50*W:.685*W,Y=P?.169*H:.346*H
      c.save();c.translate(X,Y+(1-entry)*.04*S)
      c.shadowColor='#ffdb7d4d';c.shadowBlur=.052*S
      txt(c,caption,0,0,size,W*(P?.91:.53),tint,o.typeface??'Bahnschrift,'+mono,'700','center',-.008*S)
      c.restore()
    }
    if(a?.cut)host(f,(P?.5:.31)*W,H*(P?1.18:1.07),(P?1.13:1.33)*z,'#1430497a',S*.004)
    glint(c,.002*W,.285*H,.47*S,'#eb963943')
  }else if((v.fit==='contain'||caption||p.iw>p.ih*1.2&&v.scale!==undefined)){
    const move=out(u*.93)
    const size=(P?1.67:caption?1.236:1.41)*S*(.924+.152*move*k)*z
    rect(c,b,o.back??'#040505')
    const cy=H*(caption?(P?.401:.357):.486)
    // 光从实物边缘扫过。整个物件随真实焦距推进，不把画面当成一张悬浮卡。
    photo(c,p,W*.5,cy,size,size*(p.ih/p.iw),.038*(1-move))
    c.save();c.globalCompositeOperation='screen'
    glint(c,W*.32+S*.49*move,cy-S*.168,S*.35,'#e7b94535')
    glint(c,W*.19,cy+S*.138,S*.37,'#4fcaf51c')
    c.restore()
    if(caption){
      const r=.96+.04*entry
      c.save();c.translate(.5*W,H*(P?.678:.721));c.scale(r,r)
      txt(c,caption,0,0,S*(P?.174:.109)*(o.typeScale??1),W*.858,ink,o.typeface??'Bahnschrift,'+mono,'600','center',-.004*S)
      c.restore()
    }
  }else{
    const pace=(.052*(1-entry)+.145*u+.055*u*u*u)*k
    focus(c,p,b,z+pace,pivot,tilt)
    rect(c,b,'#003e581f')
    if(t<.14){c.save();c.globalAlpha*=.16*(1-ease(t/.135));rect(c,b,ink);c.restore()}
  }
  vignette(c,W,H,'#0012228a')
  shade(c,b,H*(P?.285:.27),.64)
  return {subY:H*(P?.823:.863)}
}
/** 晨光及挡风玻璃上的水滴。疏密、入射角、移动距离和透明度由上层传入。 */
export function rain(c:Ctx,W:number,H:number,seconds:number,amount:number,slope:number,color:string,opacity:number,radius=1){
  const S=Math.min(W,H),n=Math.round(59*amount)
  c.save()
  for(let j=0;j<n;j++){
    const v=rand(j*3.1+4.1),r=(.0027+v*v*.0128)*S*radius
    const drive=seconds*(.011+.026*rand(j+22))
    const y=(rand(j+13)+drive+Math.sin(drive*23+j)*.004)%1
    const x=(rand(94+j*2.1)+y*slope+1)%1
    c.save();c.translate(x*W,H*y)
    c.rotate(-slope*.58)
    c.globalAlpha*=opacity*(.47+.45*v)
    ellipse(c,0,0,r,r*1.17,'#102a4151')
    const g=c.createRadialGradient(r*.2,r*.61,0,0,0,r*1.32)
    g.addColorStop(0,'#e1f5ff89');g.addColorStop(.62,'#7394aa29');g.addColorStop(1,'#030a2c89')
    ellipse(c,0,0,r*.97,r*1.15,g)
    ellipse(c,-r*.35,-r*.58,r*.26,r*.164,color)
    c.restore()
  }
  c.restore()
}
function flakes(f:Film){
  const {c,W,H,S,t,o}=f
  for(let j=0;j<75*(o.density??1);j++){
    const r=S*(.0015+rand(j+653)*.005)
    const y=((rand(j+5)+t*(.067+.24*rand(j)))%1)*H
    ellipse(c,W*rand(j+3)+.04*S*Math.sin(j+t),y,r,r,'#f9ffffa1')
  }
}
/** 只复用一块临时透明画布。每帧重新取图并连续羽化云底，避开分条裁切形成的横纹。 */
let weatherBuffer:HTMLCanvasElement|undefined
function cloudEdge(f:Film,w:number,h:number,x:number){
  const {c,pics}=f,q=pics[1]!
  const k=Math.max(w/q.iw,h/q.ih)
  const sw=q.iw*k,sh=q.ih*k
  const z=Math.min(1,2048/Math.max(w,h))
  const nw=Math.max(1,Math.round(w*z)),nh=Math.max(1,Math.round(h*z))
  if(typeof document!=='undefined'){
    const layer=weatherBuffer??=document.createElement('canvas')
    if(layer.width!==nw)layer.width=nw
    if(layer.height!==nh)layer.height=nh
    const g=layer.getContext('2d')
    if(g){
      g.clearRect(0,0,nw,nh)
      g.save()
      g.scale(nw/w,nh/h)
      g.drawImage(q.img,(w-sw)*.47,(h-sh)*.33,sw,sh)
      g.globalCompositeOperation='destination-in'
      const fade=g.createLinearGradient(0,h*.33,0,h*.978)
      fade.addColorStop(0,'#000');fade.addColorStop(.34,'#000000df');fade.addColorStop(.73,'#00000034');fade.addColorStop(1,'#00000000')
      g.fillStyle=fade;g.fillRect(0,0,w,h)
      g.restore()
      c.drawImage(layer,x,0,w,h)
      return
    }
  }
  for(let j=0;j<96;j++){
    c.save();c.beginPath();c.rect(x,h*j/96,w,h/96+.18);c.clip()
    c.globalAlpha*=1-ease((j/96-.33)/.64)
    c.drawImage(q.img,x+(w-sw)*.47,(h-sh)*.33,sw,sh)
    c.restore()
  }
}
/** 连续观测。素材依次为主图、补充图、环境镜头。保留图表标题、坐标和原色，不虚构仪表数据。 */
function forecast(f:Film):Frame{
  const {c,W,H,S,P,b,v,u,o,pics,t}=f,[p,q,scene]=pics
  if(scene){
    focus(c,scene,b,1+.036*u,v.x??.58,v.y??.5)
    rect(c,b,'#10242f4f')
  }else rect(c,b,gradient(c,0,0,W,H,'#38677a','#16354b','#111f29'))
  const a=out((t+.084)*(v.tempo??1)/.49)
  const k=(o.strength??1)*(.918+a*.057+.044*u)
  const w=P?.894*W:(q?.87:.708)*W
  const ratio=q&&P?1.13:q?.294:.5625
  const h=w*ratio
  const radius=S*.032
  c.save()
  c.translate(W*.5,H*(P?.42:.422)+(1-a)*S*.172)
  c.scale(k,k)
  c.rotate((o.angle??-.046)*(1.17-.42*u))
  const x=-w/2,y=-h/2
  const outer=box(x-.014*S,y-.014*S,w+.028*S,h+.028*S)
  c.save();c.shadowBlur=.06*S;c.shadowOffsetY=.037*S;c.shadowColor='#030e19ad'
  rect(c,outer,o.back??'#101e29',radius);c.restore()
  c.beginPath();c.roundRect(x,y,w,h,radius*.62);c.clip()
  rect(c,box(x,y,w,h),o.ink??'#eef1f6')
  const panels=q?[p!,q]:[p!]
  for(const [i,pic] of panels.entries()){
    const width=w/(P?1:panels.length),height=h/(P?panels.length:1)
    const cx=x+width*(.5+(P?0:i)),cy=y+height*(.5+(P?i:0))
    photo(c,pic,cx,cy,width*.985,height*.985)
  }
  c.globalAlpha*=o.offset??.174
  const sx=-w*.87+u*w*1.87
  rect(c,box(x,y,w,h),gradient(c,sx-w*.32,y,sx+w*.32,y+h*.34,'#ffffff00','#ffffffad','#ffffff00'))
  c.restore()
  shade(c,b,H*.29,.64)
  return {subY:H*(P?.805:.865)}
}
export function weatherFilm(f:Film):Frame{
  const {c,W,H,S,P,b,t,v,u,key,caption,dt,i,elapsed,o,pics}=f,p=pics[0]!,q=pics[1]
  const center=v.x??.5,top=v.y??.5
  const light=i===3,opacity=o.strength??1,travel=o.travel??1
  if(key==='atlas')return forecast(f)
  if(key==='clouds'&&q){
    focus(c,p,b,(v.scale??1.12)+.17*u,center,.48)
    const k=o.reveal===undefined?ease((u-.42)/.59):ease(dt/o.reveal+.5)
    c.save();c.globalAlpha*=k
    focus(c,q,b,(o.strength??1.29)-.16*u,v.y??.5,.38)
    c.restore()
    shade(c,b,H*.28,o.offset??.59);return {subY:H*(P?.808:.856)}
  }
  const front=key==='front'&&q
  const phase=front?ease((dt+.47)*travel/1.69):light?0:v.link&&v.prior===3?ease(t/.79):1
  const span=elapsed*.012*travel
  const z=(v.scale??1)+Math.min(.18,span)
  focus(c,p,b,z,center,top)
  if(front){
    c.save()
    const h=H*(o.offset??.525),w=W*1.22,x=-W*.21+W*phase*.185
    c.globalAlpha*=.36+.57*phase
    // 云层沿地面平行掠过，以渐变消散到地平线。
    cloudEdge(f,w,h,x)
    rect(c,box(0,h*.67,W,h*.36),gradient(c,0,h*.67,0,h,'#1a3b4600','#3391be33','#1a3b4600'))
    c.restore()
    const cx=W*(1.54-2.09*phase)
    rect(c,b,gradient(c,cx-.36*W,H*.5,cx+.33*W,H*.6,'#25385600','#0e254744',(o.shade??'#172836')+'89'))
  }
  if(phase<1){
    c.save();c.globalAlpha*=(1-phase)*opacity
    glint(c,(.17+.052*u)*W,H*.23,S*.56,'#ffe0976e')
    glint(c,.28*W,.172*H,S*.142,'#ffeaad55')
    rect(c,b,gradient(c,0,0,0,H,'#ffd28422','#faad3e1c','#68431c33'));c.restore()
  }
  if(phase>0){
    c.save();c.globalAlpha*=phase*opacity
    rect(c,b,gradient(c,.3*W,0,W,H,'#24366328','#12436436','#03213344'))
    if(i===2)flakes(f)
    else if(!front&&!caption)rain(c,W,H,elapsed,o.density??.59,o.angle??-.163,v.color??'#ffffff',.68)
    c.restore()
  }
  if(caption){
    c.save();c.globalAlpha*=ease(t/.39)*(1-ease((u-.81)/.185))
    c.shadowColor='#1c4050c4';c.shadowBlur=.018*S
    txt(c,caption,W*.50,H*.33,S*.161*(o.typeScale??1),W*.76,o.ink??'#fff9e5',o.typeface??roman,'400','center',.017*S)
    c.restore()
  }
  shade(c,b,H*.29,.57)
  vignette(c,W,H,'#14233647');return {subY:H*(P?.801:.848)}
}
