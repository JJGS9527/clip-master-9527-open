// 物件特写与人物对谈。换稿时只使用本句实体，未知物件交给宿主的矢量绘图。
function inspectScene(h,m){
 const p=h.plan,t=h.tall||h.square;
 const vector=vectorFor(p),tall=h.tall,sun=p.seed%3===0;
 base(h,sun?B:P);
 const x=t?0:245,y=t?55:10;
 const k=t?1.4:1.85;
 const long=vector.generated;
 const place=/(放|落|丢|掉|塞入|drop|fall|down)/i.test(p.text)||p.action==='drop',
   slide=/推|走|滑|移动|横移|拖|slide|move|push/i.test(p.text)||p.action==='slide';
 if(t)layer(m,'captioned','物件名称',0,-222,.199,[txt(p.head,0,0,tall?75:93,tall?548:816,h.ink)],popIn(.005,.201));
 else {
  heading(m,p.head,-324,p.extra?-44:-12,521,138,h.ink,'prop',.01);
  if(p.extra)layer(m,'detail','物件注记',-312,146,.212,[txt(p.extra,0,0,44,443,sun?GOLD:B,'sans',720)],fly(.106,.26,0,20));
 }
 const rad=t?409:575;
 layer(m,'spot','纸上聚光',x,y,.075,[oval(0,0,rad,rad,sun?P:'#BCD4E9')],settled(-5));
 const contact=bounded(p.at,.31,.593),feet=y+116*k;
 layer(m,'floor','落地投影',x,feet,.101,[oval(0,0,156*k,19*k,'#315984')],place?[{at:0,alpha:.06,scale:.44},{at:contact,alpha:.27,scale:1},{at:contact+.21,alpha:.22}]:[{at:0,alpha:.2}])
 const motion=place?[{at:0,y:-165,angle:-8,alpha:0},{at:.085,y:-152,angle:-7,alpha:1},{at:contact,ease:[.6,.01,1,1]},
   {at:contact+.09,y:-26,angle:2,ease:'out'},{at:contact+.19}]:slide?[{at:0,x:-92,angle:-4},{at:.76,x:50,ease:inkEase},{at:1,x:44}]:
   [{at:0,y:12,angle:-5,scale:.96},{at:.26,y:-12,angle:2,scale:1,ease:'out'},{at:1,angle:-2,scale:1.05}];
 let weight=k;
 if(long){
  let w=1,hh=1;
  for(const d of vector.ops){
   if(d.op==='path')for(const v of d.commands){for(let i=1;i<v.length;i+=2){w=Math.max(w,Math.abs(v[i]+d.x));hh=Math.max(hh,Math.abs(v[i+1]+d.y))}}
   else{w=Math.max(w,Math.abs(d.x)+d.w/2);hh=Math.max(hh,Math.abs(d.y)+d.h/2)}
  }
  weight=bounded(Math.min(155*k/w,127*k/hh),.03,2.5)
 }
 layer(m,'item',safe(p.subject||p.head,21)+' · 实物',x,y,.178,vector.ops,motion,weight);
 if(place)ping(h,contact,'pop',-23,.1,-7);
 else if(p.action==='select')ping(h,.092,'click',-22);
 if(!long&&p.guide&&!t)guide(m,537,152,.72,'point',-1);
 camera(h,.013)
}
function chatScene(h,m){
 const p=h.plan,t=h.tall||h.square,bg=p.variant%2===1?P:B;
 base(h,bg);
 const u=t?h.tall?.67:.91:1,gx=t?0:-245;
 const a=bounded(p.at,.24,.56),two=p.extra&&Math.abs(widthOf(p.extra)-widthOf(p.head))<8;
 const talk=(id,x,y,text,r,at,c,ink,w)=>{
  const scale=t?u:1,half=w/2;
  const d=[box(11,13,w,142,N,49),box(0,0,w,142,c,49),poly([[-(half-78)*r,49],[-(half-14)*r,105],[-(half-38)*r,28]],c),txt(text,0,0,74,w-94,ink,'serif',850,1)];
  layer(m,id,'对话摘录',x,y,.108,d,[{at,scale:.79,alpha:0,y:20},{at:at+.14,scale:1,alpha:1,ease:'out'}],scale);
 };
 const words=smallPieces(p,2);
 talk('talk_l',t?22:175,t?-159:-130,p.head,1,.005,C,I,t?713:711);
 if(two)talk('talk_r',t?-25:277,t?-25:86,p.extra,-1,a,bg===P?B:GOLD,bg===P?C:I,t?669:617);
 if(h.speaker){
  const x=t?0:-343,y=t?184:105;
  layer(m,'feedback','听取意见',x,y,.179,reaction(p),fly(.032,.214,43),t?.875:1.48)
 }else guide(m,t?-51:-358,t?164:29,t?.78:1.43,'talk',1);
 if(two)ping(h,a,'pop',-24,.2,1);
 camera(h,.017);
}
function deskScene(h,m){
 const p=h.plan,t=h.tall||h.square,bg=p.seed%3?P:B,side=p.seed%3===2?-1:1;
 base(h,bg);
 if(bg===B)scatter(h,h.W*.65,283,Math.min(730,h.W*.45),393,P,.02,.11);
 const x=t?0:-333*side;
 const y=t?90:45,k=t?.86:1;
 const u=sub(m,x,y,k);
 layer(u,'backlight','工作室窗光',0,0,.047,[oval(0,0,482,482,bg===P?'#C6DDE3':SKY)]);
 guide(u,-19*side,-25,1.31,'talk',side);
 layer(u,'table','纸上工作台',0,174,.336,[poly([[-235,-109],[224,-109],[273,3],[-290,3]],'#D49555',N,5),box(-9,17,563,32,'#A35335',4,N,5),
  poly([[-121,-84],[22,-94],[81,-26],[-102,-12]],C,N,2),line([['M',-82,-67],['L',-3,-74],['M',-74,-46],['L',26,-52]],I,4)]);
 layer(u,'desk_lamp','阅读灯',-164*side,28,.278,[
  box(0,61,81,13,N,7),line([['M',0,59],['L',-41*side,-45],['L',-6*side,-108]],N,11),
  oval(-41*side,-45,23,23,GOLD,N,4),path([['M',-6*side,-109],['Q',56*side,-121,63*side,-49],['L',-37*side,-68],['Z']],R,I,4),oval(13*side,-57,54,15,'#FFD782')]);
 layer(u,'inkpot','铅笔与笔筒',169*side,90,.348,[line([['M',0,-4],['L',-17,-83]],GOLD,12),line([['M',8,0],['L',30,-88]],R,12),box(0,4,64,70,B,8,N,4),box(0,7,67,16,C)]);
 if(t)layer(m,'read','案头讲解重点',0,-209,.227,[txt(p.head,0,0,89,h.tall?571:813,h.ink)],fly());
 else {
  heading(m,p.head,273*side,-41,632,140,h.ink,'read',.018);
  if(p.extra)layer(m,'fine','同期信息',263*side,142,.228,[txt(p.extra,0,0,49,505,bg===B?GOLD:B,'sans',800)],fly(.09,.27,0,19))
 }
 camera(h,.021)
}
function collectionScene(h,m){
 const p=h.plan,t=h.tall||h.square,a=bounded(p.at,.236,.49),bg=p.variant%2===0?P:B;
 base(h,bg);
 const w=t?h.tall?.61:.83:1,anchor=sub(m,0,t?89:70,w);
 const hi=t?h.tall?570:780:1092;
 layer(m,'store_title','产品要点',0,t?-192:-214,.108,[txt(p.head,0,0,t?92:113,hi,h.ink,'serif',850)],fly(.012,.213,0,28));
 layer(anchor,'rack','衣架',0,-202,.062,[box(0,0,889,14,N,7),oval(-451,0,26,26,R),oval(451,0,26,26,R),box(-388,-61,7,125,N),box(388,-61,7,125,N)]);
 const pickIndex=p.variant%3;
 const cues=p.rows.map(c=>(c.start-p.start)/(p.end-p.start));
 for(let i=0;i<3;i++){
  let selected=i===pickIndex,r=i-1,off=r*317,keys;
  const at=bounded(cues[i]||i*.105,0,.69);
  if(p.variant>0){
   keys=selected?[{at:0,angle:-4},{at:a,angle:0},{at:a+.238,x:-off,y:6,scale:1.184,ease:'out'}]:
    [{at:0},{at:a},{at:a+.209,x:83*r,y:3,scale:.9,alpha:.13,ease:'out'}]
  } else keys=[{at,angle:r*7,alpha:0,y:-52},{at:at+.182,angle:-r*2,alpha:1,ease:'out'},{at:1,angle:0}];
  layer(anchor,'wear_'+i,'服装样本',off,-29,selected?.132:.104,shirt((i+1)%3),keys,1.27)
 }
 if(p.variant&&p.extra&&p.extra!==p.head&&!(t&&h.speaker))layer(m,'opinion','选择依据',0,t?271:279,.243,[txt(p.extra,0,0,t?35:41,549,bg===P?N:C,'sans',700)],fly(a+.062,a+.23,14))
 if(h.guide&&!h.speaker&&!t)guide(m,535,169,.712,'point',-1)
 camera(h,.016)
}
function compareScene(h,m){
 const p=h.plan,t=h.tall||h.square,both=/(一样|同一|不变|保持|保留)/.test(p.text);
 const landscape=p.ref||reTrain.test(p.text)||/画面|放大|右边|左边/.test(p.text);
 const kind=objectType(p.text)||'book';
 base(h,p.variant%2?B:P);
 const k=t?h.tall?.59:.795:1,delta=315*k;
 const duet=sub(m,0,t?75:39,k);
 layer(m,'headline','对照重点',0,t?-182:-233,.19,[txt(p.head,0,0,t?78:101,t?h.tall?580:791:1104,h.ink)],popIn(.017,.195,19));
 for(let i=0;i<2;i++){
  const r=i*2-1,x=r*273,start=.016+.134*i;
  const cp=sub(duet,x,0,1),paper=landscape?'#FFE5C4':'#DAEAF0';
  const face=[...onPaper(0,0,505,448,C,paper,[]),txt(i?(p.en?'B':'乙'):(p.en?'A':'甲'),0,181,38,185,N,'serif',800)];
  layer(cp,'panel_'+i,'对照相纸',0,0,.046,face,fly(start,start+.18,41*r,6));
  if(landscape){
   const view=sub(cp,0,-29,.93);
   const far=[oval(89,-80,114,114,RED),poly([[-210,57],[-73,-121],[95,41],[165,-42],[224,85],[-210,85]],'#719BB1'),
    poly([[-141,-39],[-73,-121],[-1,-56],[-51,-66],[-78,-59],[-86,-84]],C),
    poly([[-208,64],[-126,-36],[-9,33],[83,-35],[222,56],[222,128],[-208,128]],'#406892')];
   const cond=[{at:start,alpha:0,scale:.88},{at:start+.19,alpha:1,scale:.91,ease:'out'}];
   const anim=i&&!both;
   layer(view,'hill_'+i,'远山',0,0,.08,far,cond.concat([{at:1,x:anim?-22:0,scale:anim?.91:1.064}]));
   layer(view,'trees_'+i,'近树',0,0,.117,[pines(47,117,5,24,158,N,21),box(0,128,420,11,N,1)],cond.concat([{at:1,x:anim?-42:0,scale:anim?.91:1.064}]));
   if(reTrain.test(p.text))layer(view,'loc_'+i,'同一台车',-50,88,.12,prop('train'),[{at:start,alpha:0,x:-72},{at:start+.18,alpha:1,x:-42},{at:1,x:78}],.4)
  }else layer(cp,'sample_'+i,'样本',0,-20,.091,prop(kind,i&&both?0:i),[{at:start,alpha:0,angle:i?10:-15},{at:start+.22,alpha:1,angle:0,ease:'out'},{at:1,angle:i?1:-7,scale:i?1.09:.92}],1.087);
 }
 ping(h,.16,'swipe',-23,.14,1);
 camera(h,.013)
}
