// 纸景台。以纸上距离驱动视差、车轮与曲柄，时间线倒拖也能回到同一位置。
function ridge(x0,y0,w,k,color){
 const r=rng(937+k),a=[['M',x0,y0+130]];
 for(let i=0;i<=28;i++)a.push(['L',x0+w*i/28,y0+64*Math.sin(i*1.78+k)-Math.floor(r()*104)])
 a.push(['L',x0+w,1340],['L',x0,1340],['Z']);return path(a,color)
}
function pines(x,y,num,gap,size,color,seed){
 if(cuts.length>110&&num>10){num=11;gap*=1.64;size*=1.2}
 const r=rng(seed),steps=[];
 for(let i=0;i<num;i++){
  const s=size*(.26+.74*r()),X=x+(i+r()*.47)*gap,Y=y-r()*30;
  steps.push(['M',X-.28*s,Y],['L',X-.12*s,Y-.31*s],['L',X-.22*s,Y-.31*s],['L',X-.09*s,Y-.58*s],['L',X-.15*s,Y-.58*s],['L',X,Y-s],['L',X+.16*s,Y-.54*s],['L',X+.1*s,Y-.54*s],['L',X+.22*s,Y-.26*s],['L',X+.12*s,Y-.26*s],['L',X+.27*s,Y],['Z']);
 }
 return path(steps,color)
}
function fluff(x,y,w,c){
 return path([['M',-w*.52,0],['Q',-w*.46,-w*.13,-w*.3,-w*.12],['C',-w*.22,-w*.3,w*.02,-w*.36,w*.12,-w*.15],['Q',w*.29,-w*.2,w*.34,-w*.07],['L',w*.52,0],['Z']],c,null,0,x,y)
}
function scenic(m,rails){
 const h=m.h,p=h.plan,t=h.tall||h.square,s=t?.58:1,sky='#FFE6B7',sun=rails?RED:'#EE7044',q=t?209:385;
 base(h,sky,false);
 const deep=/-|.*近景|拉远|推近|视差|前景/.test(p.text),delta=rails?84:deep?240:136;
 const drift=n=>[{at:0,x:n*delta*.46},{at:1,x:-n*delta*.54,ease:'linear'}];
 layer(m,'atmosphere','天空渐层',0,-60,.01,[
   {op:'field',x:0,y:0,w:3470,h:2150,grain:.35,low:'#C3E0E2',high:'#FFE9C6',waves:[[0,2,0,.27],[.05,1,0,2]]}
 ]);
 layer(m,'sun','暖色日轮',q,-137,.03,[oval(0,0,t?158:226,t?158:226,sun)],drift(.08));
 layer(m,'clouds','流云',0,0,.042,[fluff(q,-104,t?126:191,C),fluff(-q-146,-72,213,C),fluff(-147,-105,163,C),fluff(q+215,-237,142,C)],drift(.34));
 const birds=[];for(let j=0;j<4;j++){
  const u=35*j,v=j%2*10-Math.floor(j/2)*20;
  birds.push(['M',u-14,v-6],['Q',u-7,v-6,u,v+3],['Q',u+3,v-7,u+11,v-10])
 }
 layer(m,'birds','飞鸟',t?8:107,-177,.045,[line(birds,N,3)],[{at:0,x:-27,y:10},{at:1,x:36,y:-25,ease:'linear'}],t?.72:1);
 layer(m,'far','山脊 · 远',0,0,.05,[ridge(-1460,72,2920,1,'#92B5CB'),ridge(-1430,131,2870,12,'#668FAC')],drift(.24));
 layer(m,'peak','山巅与积雪',-164*s,0,.055,[
  poly([[-377,139],[-134,-102],[-68,-34],[-9,-77],[172,139]],'#7E9FB5'),
  poly([[-134,-102],[-68,-34],[-9,-77],[166,137],[-202,137],[-106,16]],'#4E7FAD'),
  poly([[-196,-40],[-134,-102],[-83,-50],[-118,-65],[-134,-51],[-147,-73]],P),
  poly([[-60,-40],[-9,-77],[51,-6],[11,-26],[1,-11],[-16,-53]],C)],drift(.37));
 layer(m,'woods','中景松林',0,0,.075,[ridge(-1301,174,2602,8,'#38699A'),...seq(3,i=>pines(-1260+i*828,199,18,46,122,'#255388',34+i)),box(0,720,2700,1050,'#255388')],drift(.65));
 if(rails){
  let bridge=[],r=[];for(let j=-5;j<=5;j++){
   const x=j*229;
   bridge.push(['M',x-116,460],['L',x-116,177],['L',x+116,177],['L',x+116,460],['L',x+91,460],['L',x+91,364],['C',x+91,196,x-91,196,x-91,364],['L',x-91,460],['Z']);
   r.push(['M',x-91,379],['L',x-91,352],['C',x-91,210,x+91,210,x+91,352],['L',x+91,379])
  }
  layer(m,'bridge','高架桥与轨道',0,0,.105,[path(bridge,'#F2BC87'),line(r,'#AB4938',14),box(0,200,2730,13,'#AB4938'),box(0,177,2730,17,I),box(0,168,2730,4,C)],drift(1));
 } else {
  layer(m,'water','谷底水面',0,0,.107,[path([['M',-1160,143],['C',-424,86,92,212,1200,130],['L',1290,800],['L',-1178,780],['Z']],'#93C5D3'),
    ...seq(8,j=>{const w=70+h.rand()*195;return box(-231+j*82,185+j*11,w,3,C,1)})],drift(.83));
 }
 const x=t?392:735;
 let border=[poly([[-1650,73],[-x,149],[-.42*x,280],[.51*x,271],[x,149],[1650,55],[1650,1510],[-1650,1510]],N),pines(-x-160,239,6,46,242,N,5),pines(x-142,237,7,43,277,N,71)];
 layer(m,'near','前景 · 深蓝松林',0,0,.241,border,drift(1.92));
 layer(m,'ground','近处山坡',0,0,.255,[ridge(-1710,446,3420,11,'#091F41'),pines(-x-149,371,8,52,187,'#091F41',1),pines(x-124,378,8,49,203,'#091F41',2)],drift(2.55));
 if(!rails||!p.variant)camera(h,rails?.013:.038,0,-2);
 return delta
}
function spinKeys(delta,dx,r){
 const degrees=delta/r*180/Math.PI,out=[{at:0,x:-dx/2,angle:0}];
 for(let j=30;j<degrees;j+=60){
  const t=j/degrees;out.push({at:t-.000002,x:dx*(t-.5),angle:30,ease:'linear'},{at:t,x:dx*(t-.5),angle:-30,ease:'linear'})
 }
 out.push({at:1,x:dx/2,angle:(degrees+30)%60-30,ease:'linear'});return out
}
function trainScene(h,m){
 const p=h.plan,t=h.tall||h.square,track=scenic(m,true),size=h.tall?.79:h.square?.93:1.09;
 const close=/辐条|顺时针|轮心|轮子|绕自己|车轮.*[转圈]|滚动|打滑|wheel|roll/i.test(p.text)&&h.n>0;
 const sc=close?size*1.44:size;
 const x=t?18:60,y=166-sc*31,d=h.tall?216:h.square?361:496,dx=close?d*.67:d,run=(dx+track)/sc;
 const car=sub(m,x,y,sc),notch=dx/sc,move=[{at:0,x:-notch*.5},{at:1,x:notch*.5,ease:'linear'}];
 const cab=[box(-7,-46,256,61,'#DF4935',29,I,5),fromEdge(-144,-122,107,114,'#E45B3A',5,I,5),
  fromEdge(-135,-112,80,53,N,5,I,5),fromEdge(-131,-109,33,45,'#A8DBE8',3),fromEdge(-93,-109,34,45,'#D7E9EA',3),
  fromEdge(-158,-134,130,17,N,7,I,4),box(-93,-126,112,4,'#5D88B4',2),
  fromEdge(-42,-89,161,39,R,12,I,4),fromEdge(86,-123,25,35,N,5,I,4),fromEdge(77,-134,44,17,GOLD,4,I,4),
  fromEdge(5,-110,32,21,N,9,I,4),fromEdge(-32,-77,134,6,'#FF9E62',3),
  ...[-21,43,74].map(x=>box(x,-55,9,62,'#A22F2A',3)),box(118,-55,19,60,N,7,I,3),
  oval(125,-64,20,23,'#FFE595',I,4),fromEdge(-153,-30,295,20,I,5),
  fromEdge(-150,-24,280,5,'#FFBD55',2),poly([[113,-11],[140,-11],[161,22],[119,22]],RED,I,4),
  line([['M',132,-8],['L',144,17],['M',122,-8],['L',130,17]],N,4),
  fromEdge(-152,-12,264,25,N,4),fromEdge(-126,-48,63,6,GOLD,3)];
 layer(car,'engine','机车 · 车身',0,0,.164,cab,move);
 if(!h.tall&&!close)layer(car,'trailer','车厢与连接钩',-265,0,.158,[
  box(112,-6,41,11,I,4),fromEdge(-96,-104,192,102,'#C44C30',8,I,5),fromEdge(-104,-115,207,16,N,4,I,4),
  ...[-68,-21,25,70].map(x=>box(x,-70,30,40,L,5,N,4)),box(0,-28,180,7,GOLD,2),
  box(0,-6,202,17,I,4),...[-61,61].flatMap(x=>[oval(x,6,48,48,I,C,3),oval(x,6,15,15,GOLD)])],move);
 const spin=spinKeys(run,notch,31),a=run/31;
 for(const [i,u] of [-102,-31,40,103].entries()){
  const spokes=[];for(let j=0;j<6;j++){const phi=j*Math.PI/3;spokes.push(['M',0,0],['L',22*Math.cos(phi),22*Math.sin(phi)])}
  layer(car,'wheel_'+i,'车轮 · 匀速滚动',u,0,.177,[oval(0,0,62,62,I),oval(0,0,51,51,'#B43726',C,3),line(spokes,'#FFCE81',4),oval(0,0,14,14,GOLD,I,3)],spin);
 }
 const rotations=seq(53,i=>{const t=i/52,A=a*t;return {at:t,x:(t-.5)*notch+13*Math.cos(A),y:13*Math.sin(A),ease:'linear'}});
 layer(car,'rod','随曲柄旋转的连杆',-31,0,.179,[box(0,0,144,9,C,4,I,2),...[-71,0,71].map(x=>oval(x,0,13,13,P,I,3))],rotations);
 if(close)layer(car,'pin','白色辐条端点',103,0,.18,[oval(0,0,10,10,C,N,1.4)],seq(53,i=>{let t=i/52,A=a*t;return {at:t,x:notch*(t-.5)+19*Math.cos(A),y:19*Math.sin(A),ease:'linear'}}))
 for(let j=0;j<5;j++){
  const from=.168*j,to=from+.323,lambda=Math.min(1,(1-from)/.323),x0=notch*(from-.5),start=x0+99;
  layer(car,'steam_'+j,'烟羽 · 扩散',99,-136,.155,[
   oval(0,0,60,38,C),oval(7,-14,32,30,C),oval(-14,-8,35,32,C)
  ],[{at:from,x:x0,y:0,scale:.09,alpha:0},{at:from+.045,x:x0-8,y:-12,scale:.53,alpha:.92,ease:'out'},
   {at:Math.min(1,to),x:x0-78*lambda,y:-86*lambda,scale:1.67*lambda,alpha:1-lambda,ease:'linear'}])
 }
 const intro=!h.n||/片名|标题在|亮了|上桥.*名|title/i.test(p.text);
 const hit=bounded(p.contact??.43,.22,.721);
 const seam=x+103*sc+dx*(hit-.5);
 layer(m,'joint','车轮接触的桥头',seam,0,.11,[
   box(-773,246,1546,123,'#40555D'),box(-773,191,1546,21,'#98683F'),
   box(-1,201,17,63,I,3),box(-1,198,7,41,GOLD,2),oval(-1,204,5,5,I)],
  [{at:0,x:track*hit},{at:1,x:track*(hit-1),ease:'linear'}]);
 const title=intro?itemText(p,p.text.match(/早班车|小火车|火车|列车|班车|train/i)?.[0],p.head):p.head;
 const width=t?384:650,pos=t?-84:-255,when=intro?hit:.025;
 layer(m,'headline','纸景标题',pos,-194,.267,[txt(title,0,0,t?76:103,width,N)],intro?[{at:0,alpha:0,y:46},{at:when,alpha:0,y:46},{at:when+.155,alpha:1,y:0,ease:'out'}]:fly(.01,.16,-16));
 if(intro||/接缝|压上|上桥|撞击/.test(p.text))ping(h,hit,'click',-18,0,-5);
}
function landScene(h,m){
 const p=h.plan,t=h.tall||h.square;scenic(m,false);
 const a=t?-74:-239,w=t?413:708;
 layer(m,'land_title','景别名称',a,-182,.262,[txt(p.head,0,0,t?79:104,w,N)],popIn(.02,.23,18));
 if(!/前景|近景|松树|树|平移/.test(p.text))return;
 layer(m,'spruce','近景树梢',0,0,.278,[pines(t?260:462,306,5,54,240,I,17)],[{at:0,x:164},{at:1,x:-136,ease:'linear'}]);
}
function glassScene(h,m){
 const p=h.plan,t=h.tall||h.square,v=h.tall,g=sub(m,t?16:243,t?40:9,t?.81:1),ice=bounded((p.contact??p.at)-.018,.27,.655);
 base(h,p.variant%2?B:P);
 const ground=h.bg===B?N:'#B9D4DD',shade=h.bg===B?P:'#F5BF5B';
 layer(g,'disc','背光',0,-22,.08,[oval(0,0,538,538,shade)],settled(-5));
 layer(g,'shadow','桌面投影',11,229,.091,[oval(0,0,455,48,ground),oval(0,0,266,30,N)]);
 layer(g,'glass','玻璃杯',0,0,.095,[
  path([['M',-160,-133],['L',-121,198],['Q',-116,241,0,239],['Q',114,238,121,198],['L',160,-133],['Z']],'#DEF3F4',I,6),
  oval(0,-133,320,64,C,I,6),oval(0,-134,301,48,'#BAE1E5',N,2),
  path([['M',-139,-61],['L',-108,193],['Q',-100,224,0,222],['Q',101,221,108,192],['L',139,-61],['Z']],'#814022'),
  oval(0,-61,278,54,'#BC6F2F'),oval(0,-64,258,37,'#D18C4C'),
  ...[-73,21,82].map((x,i)=>box(x,i===1?24:47,64,66,'#BF7137',12,'#E2944E',3)),
  line([['M',-81,173],['L',-91,111],['M',-74,188],['Q',-61,197,-37,198]],'#DEA462',7)]);
 layer(g,'ice','冰块 · 下落回浮',-3,-65,.115,[box(0,0,97,94,'#97D1E6',14,N,4),
  poly([[-43,25],[-41,-38],[38,-40],[24,-27],[-15,-21]],C),poly([[-25,40],[23,-2],[42,5],[40,39]],'#D8F5F9'),
  oval(-15,0,14,15,C),oval(-2,15,7,7,C)],
  [{at:0,x:36,y:-244,angle:12},{at:ice-.23,x:31,y:-232,angle:16},{at:ice,x:8,y:-44,angle:24,ease:[.48,0,.78,.52]},
   {at:ice+.088,x:1,y:49,angle:13,ease:'out'},{at:ice+.179,x:-2,y:-15,angle:21,ease:'smooth'},{at:ice+.246,x:-5,y:2,angle:20}]);
 layer(g,'front','咖啡表面与杯壁反光',0,0,.124,[
  path([['M',-136,-57],['Q',0,-13,136,-57],['L',109,182],['Q',100,215,0,212],['Q',-99,216,-107,181],['Z']],'#854225'),
  path([['M',-131,-47],['Q',-55,-11,18,-34],['Q',26,101,92,173],['Q',-13,208,-104,171],['Z']],'#A45729'),
  line([['M',-136,-52],['Q',-3,-9,136,-52]],'#FADF97',6),
  line([['M',-138,-104],['L',-115,83],['M',120,-98],['L',110,-25],['M',86,159],['L',93,100]],C,9),
  line([['M',-154,-126],['Q',1,-74,154,-125]],N,4),line([['M',-138,-127],['Q',-83,-109,-33,-108]],C,6)]);
 const hit=ice+.018;
 layer(g,'splash','液面涟漪',0,-49,.137,[oval(0,0,225,55,null,'#FFF0B8',5)],[{at:hit,alpha:0,scale:.12},{at:hit+.06,alpha:1,scale:.74},{at:hit+.165,alpha:0,scale:1.13}]);
 for(let i=0;i<6;i++){
  const r=i%2===0?-1:1,a=i/6,d=153-111*a,reach=68+125*a;
  layer(g,'drop_'+i,'溅起的水珠',r*34,-65,.14,[oval(0,0,17-6*a,23-7*a,'#C26C2C',N,2)],[{at:hit,alpha:0,scale:.2},{at:hit+.025,alpha:1,x:r*(5+a*12),y:-19,angle:r*23},
   {at:hit+.27-a*.066,x:r*reach,y:35,via:[r*(reach*.245),-d*2.1,r*(reach*.67),-d*1.15],ease:'linear',alpha:0,angle:-r*16}])
 }
 ping(h,hit,'pop',-18,.19,-6);
 if(t)layer(m,'what','落点名词',-186,-219,.267,[txt(p.head,0,0,61,244,h.ink)],fly());
 else heading(m,p.head,-329,-47,539,145,h.ink,'drink',.01);
 camera(h,.019);
}
