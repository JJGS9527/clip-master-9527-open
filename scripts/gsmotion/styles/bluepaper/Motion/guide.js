// 纸片摄影师。机身、胶片盘、眼睛、围巾和手脚使用同一条根轨迹。
// 局部坐标原点在小摄影师中心，完整高度约 326。
function guide(m,x,y,sc,act='wave',hand=1,id='pilot',gaze=0){
 const h=m.h,a=sub(m,x,y,sc),step=act==='walk',speak=act==='talk',r=hand,at=h.plan.at;
 const cycles=h.long?1:bounded(Math.round(h.sec*(step?1.64:.6)),1,step?4:3);
 const stride=step?131:0,steps=cycles*4;
 function position(t){
  return [stride*(t-.5)*r,-(step?11:3)*Math.pow(Math.sin(Math.PI*cycles*t*(step?2:1)),2)]
 }
 function motion(fn,startScale=1,times){
  return (times||seq(steps+1,i=>i/steps)).map((t,i)=>{
   const [x,y]=position(t),g=fn?fn(t,i)||{}:{};
   return {at:fix(t),x:fix(x+(g.x||0)),y:fix(y+(g.y||0)),scale:fix(startScale*(g.k||1)),angle:g.a||0,alpha:g.alpha==null?1:g.alpha,ease:'smooth'}
  })
 }
 const draw=(suffix,name,u,v,z,shapes,anim,scale=1,custom)=>layer(a,id+suffix,'摄影师 · '+name,u,v,z,shapes,motion(anim,1,custom),scale);
 const arm=-r,other=r;
 draw('_floor','投影',0,158,.282,[oval(0,0,203,20,h.bg===I?'#02060D':N)],(t)=>({alpha:.23,k:.97+.03*Math.cos(t*Math.PI*2)}));
 for(const side of [-1,1]){
  const shape=[line([['M',0,-3],['Q',side*4,14,side*2,34]],I,20),
   fromEdge(-10,24,20,11,C,3),path([['M',-15,41],['Q',-13,31,-6,30],['L',16,30],['Q',40,30,38,49],['L',-16,49],['Z']],GOLD,I,4),
   fromEdge(-17,46,54,8,C,3,I,3),line([['M',13,32],['L',13,37],['M',19,32],['L',19,37]],C,3)];
  draw(side<0?'_foot_l':'_foot_r','步伐',side*31,103,.288,shape,t=>({a:step?side*r*25*Math.sin(t*Math.PI*2*cycles):0,y:step?-8*Math.max(0,side*Math.sin(t*Math.PI*2*cycles)):0}))
 }
 draw('_coat','蓝色外衣',0,53,.29,[
  path([['M',-45,-26],['Q',-57,1,-59,40],['Q',-55,64,0,62],['Q',55,64,59,40],['L',44,-27],['Z']],B,I,5),
  fromEdge(-33,20,66,32,N,11),fromEdge(-24,23,48,21,'#2D70CB',5),
  line([['M',-17,24],['L',-19,2],['M',17,24],['L',19,2]],C,4),oval(0,33,8,8,GOLD)
 ]);
 draw('_tie','围巾尾端',-36*r,38,.296,[
  path([['M',0,-3],['Q',-40*r,-10,-72*r,2],['Q',-93*r,14,-114*r,3],['L',-111*r,28],['Q',-78*r,31,-56*r,18],['Q',-20*r,12,0,31],['Z']],R,I,4),
  line([['M',-95*r,10],['L',-94*r,27]],GOLD,6)
 ],t=>({a:r*7*Math.cos(t*cycles*6.28)}));
 draw('_collar','围巾',0,46,.3,[fromEdge(-58,-6,116,24,R,11,I,4),line([['M',-40,1],['Q',6,12,34,6]],RED,3)]);
 const head=[fromEdge(-115,-43,33,69,N,8,I,4),fromEdge(85,-44,33,60,B,10,I,5),
  fromEdge(-99,-58,198,136,N,33,I,6),fromEdge(-96,-57,190,122,B,32),fromEdge(-87,-49,174,116,I,29),
  fromEdge(-78,-41,156,99,'#F4C997',22),fromEdge(-78,-39,156,93,'#FFDFB4',23),
  oval(-52,25,21,10,'#F19C7D'),oval(52,25,21,10,'#F19C7D'),
  fromEdge(67,-66,18,10,R,4,I,2),oval(-103,0,12,12,SKY),fromEdge(-57,67,33,4,SKY,2),
  line([['M',56,-52],['L',69,-52]],C,2),oval(102,-27,11,11,GOLD)];
 draw('_case','取景器',0,-38,.314,head);
 for(const side of [-1,1]){
  const x1=side*40,rad=side<0?42:36,wheel=[oval(0,0,rad*2,rad*2,N,I,5),oval(0,0,1.65*rad,1.65*rad,'#345C92',SKY,2),
    ...seq(5,j=>oval(Math.sin(j*Math.PI*2/5)*rad*.52,Math.cos(j*Math.PI*2/5)*rad*.52,rad*.45,rad*.45,I)),oval(0,0,10,10,GOLD,I,2)];
  draw(side<0?'_reel_l':'_reel_r','胶片盘',x1,-118+side*4,.302,wheel,t=>({a:side*28*Math.sin(t*cycles*3.14)}))
 }
 const blink=[0,.31,.34,.365,.7,.72,.746,.99,1],blinkAt=[2,5]
 for(const side of [-1,1]){
  const eye=[oval(0,0,21,32,I),oval(3,-7,8,9,C),oval(-4,7,3,3,SKY)];
  draw(side<0?'_eye_l':'_eye_r','目光',side*33+gaze,-33,.318,eye,(t,i)=>({k:blinkAt.includes(i)?.105:1,x:t<.4?0:4*r}),1,blink);
  draw(side<0?'_brow_l':'_brow_r','眉形',side*32,-57,.317,[line([['M',-10,0],['Q',0,-6,10,-1]],I,4)],t=>({y:-4*Math.sin(t*3.14159),a:side*8}))
 }
 const lip=[path([['M',-12,-4],['Q',0,-1,12,-4],['Q',8,19,-5,10],['Q',-10,8,-12,-4],['Z']],I),oval(0,7,13,6,'#ED7458')]
 if(speak&&!h.long){
  const time=seq(Math.min(58,Math.max(8,Math.trunc(10*h.sec))),i=>i/Math.min(58,Math.max(8,Math.trunc(10*h.sec)))).concat([1]);
  draw('_mouth','说话',1,-11,.32,lip,(t,i)=>({k:(h.plan.rows.some(c=>h.plan.start+t*(h.plan.end-h.plan.start)>=c.start&&h.plan.start+t*(h.plan.end-h.plan.start)<=c.end)?(i%2?.6:.98):.4)}),1,time)
 }else draw('_mouth','笑容',1,-10,.32,[line([['M',-11,-1],['Q',0,12,12,-2]],I,4)]);
 for(const side of [-1,1]){
  const active=side===r&&!step&&act!=='hold',extended=active&&act==='point';
  const dx=side*(extended?81:active?64:25),dy=extended?-15:active?-42:43;
  const d=[line([['M',0,0],['Q',side*24,27,dx,dy]],I,26),line([['M',0,0],['Q',side*24,27,dx,dy]],B,16),oval(dx,dy,36,35,C,I,4)];
  if(extended)d.push(line([['M',dx,dy-6],['L',dx+side*27,dy-8]],I,16),line([['M',dx,dy-6],['L',dx+side*27,dy-8]],C,10))
  else if(active)d.push(oval(dx-side*13,dy+2,15,18,C,I,3));
  draw(side<0?'_arm_l':'_arm_r',active?'手势':'手臂',side*47,66,active?.33:.292,d,t=>({a:step?-20*side*Math.sin(t*cycles*6.28):active?side*(extended?5*Math.sin(t*6.28):15*Math.sin(t*cycles*6.28)):3*side}));
 }
}
