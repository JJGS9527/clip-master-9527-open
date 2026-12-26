// 屏内演示只有剧情需要的片段与操作，不复制软件界面。
function bench(h,m,bg,solid=false){
 const p=h.plan,up=h.tall||h.square;
 base(h,bg);
 const blue=bg===B,muted=bg===I,side=up?0:-189;
 const ww=up?(h.tall?556:753):493;
 if(!solid&&blue)scatter(h,h.W*.13,213,Math.min(514,h.W*.37),298,P,.019,.094);
 if(up){
  layer(m,'demo_tag','演示重点',0,-230,.25,[txt(p.head,0,0,h.tall?81:99,ww,h.ink)],fly(.005,.176,0,18));
 }else{
  const pilot=!h.speaker&&h.guide,mid=pilot?-117:-41;
  heading(m,p.head,436,mid,364,96,h.ink,'demo',.015);
  if(pilot)guide(m,443,155,.85,'point',-1);
  else if(p.extra&&!/^(?:眼睛|软件|观众|听到|嗯|这个|讲解|地方)$/.test(p.extra))layer(m,'annotation','补充原话',440,mid+155,.254,[txt(p.extra,0,0,47,345,blue?GOLD:muted?SKY:B,'sans',700)],popIn(.09,.29,9));
 }
 return sub(m,side,up?57:0,h.tall?.735:h.square?.835:1)
}
function toolbar(m,mode='edit',head=''){
 const h=m.h,a=[box(10,14,805,533,h.bg===P?'#C6C1AD':'#081939',21),box(0,0,805,533,I,21,C,5),
 box(0,-213,802,3,'#395275',1),...[-365,-343,-321].map((x,i)=>oval(x,-238,12,12,[RED,GOLD,'#7DD2C0'][i])),
 poly([[-12,-126],[-12,-111],[8,-119]],P)];
 if(head)a.push(txt(head,0,-238,25,523,C,'sans',650));
 if(mode==='edit'){
  a.push(box(-271,-80,201,218,N,7),box(106,-80,508,217,'#B5D6E5',7),oval(203,-119,113,113,'#FFC06F'),
  poly([[-145,-6],[22,-117],[118,-61],[153,-93],[354,14],[354,26],[-145,24]],'#5077A2'),
  poly([[-144,-15],[-89,-47],[-53,-22],[65,-82],[171,-19],[256,-53],[356,-21],[355,25],[-144,24]],N),
  ...seq(3,i=>{const x=-330+i*60;return box(x,-131,51,62,[L,C,GOLD][i],3)}),
  ...seq(4,i=>{const w=[143,101,123,88][i];return box(-351+w/2,-74+22*i,w,5,SKY,2)}));
 }
 layer(m,'window','演示窗口',0,0,.052,a);
}
function waveform(x,y,w,h,n,seed,shade,rows,part){
 if(cuts.length>110)n=Math.min(n,54);
 const r=rng(seed),ops=[];
 for(let i=0;i<n;i++){
  const u=i/(n-1),a=x+w*u,t=part?(part.start+u*(part.end-part.start)):0;
  const quiet=part&&rows?.length&&!rows.some(c=>c.start<=t&&t<=c.end);
  const amp=quiet?.055:(.28+.72*r())*(.21+.79*Math.abs(Math.sin(19*u)*.63+.36*Math.sin(u*35)));
  const v=Math.max(1,h*amp);ops.push(['M',a,y-v],['L',a,y+v*(.68+r()*.39)])
 }
 return line(ops,shade,Math.max(1,Math.min(6,.58*w/n)))
}
function tracks(m,p,wide){
 const h=m.h;
 const old=wide?[-20,59,179]:[112,159,212],f=wide?1.73:1;
 const d=[],i0=-342,stretch=686;
 const a=wide?0:1;
 d.push(box(0,old[0]-39*f,728,2,D));
 const marks=[];
 for(let j=0;j<=42;j++){
  const x=stretch*j/42-343,y=old[0]-38*f;
  marks.push(['M',x,y],['L',x,y+(j%6?6:15)])
 }
 d.push(line(marks,SKY,2));
 const v=wide?[GOLD,'#E87D4E',GOLD,GOLD]:[B,D,'#5A94E7',B],stops=[0,.32,.49,.75,1];
 for(let i=0;i<4;i++){
  let x=i0+stretch*stops[i],w=(stops[i+1]-stops[i])*stretch-4;
  d.push(box(x+w/2,old[0],w,38*f,v[i],4))
  if(!wide)d.push(...seq(i%2===0?4:2,j=>box(x+14+j*20,old[0]-3,12,15,L,2)))
  else d.push(waveform(x+10,old[0],w-20,27,Math.round(w/7),i+1,N))
 }
 d.push(box(0,old[1],686,39*f,'#246C75',4),waveform(i0+5,old[1],stretch-10,16*f,110,p.seed,'#B7FFE0',p.rows,p));
 if(!wide){
  d.push(box(-199,old[2],283,44,'#745BA7',4),box(-12,old[2],79,44,'#745BA7',4),box(188,old[2],300,44,'#745BA7',4));
  d.push(txt('T',-317,old[2],26,40,C,'serif',900),txt('T',62,old[2],26,40,C,'serif',900))
 }else{
  d.push(box(0,old[2]-17,686,84,N,5),waveform(i0+9,old[2]-17,stretch-19,34,117,p.seed+71,SKY,p.rows,p))
 }
 layer(m,'timeline','多轨排列',0,0,.081,d);
 return old
}
function editScene(h,m){
 if(/全演示动画|取消勾选|勾上|勾选.*动画/.test(h.plan.text)){studioControl(h,m);return}
 const p=h.plan,wide=p.code==='mix',paper=p.variant%2||(p.seed%7===0);
 const v=bench(h,m,wide?B:paper?P:I),a=bounded(p.at,.26,.675);
 const trim=/没说完|说了两次|起了.{0,3}次头|圈|口误|删|剪掉|重复|不要|剪一刀|剪辑点|选中|剪出|分割|犹豫|cut|remove|trim/i.test(p.text)
 toolbar(v,wide?'mix':'edit',p.extra);
 if(wide){
  layer(v,'monitor','声场与响度',0,-153,.077,[oval(-304,0,61,61,RED),poly([[-311,-13],[-311,13],[-287,0]],C),box(47,0,576,75,N,6),
    waveform(-226,0,541,32,103,p.seed+371,'#9FD8F3',p.rows,p)]);
  const s=seq(9,i=>({at:i/8,x:-227+540*i/8,ease:'linear'}));
  layer(v,'meter','试听头',0,-153,.09,[box(0,0,3,87,GOLD),oval(0,-43,10,10,GOLD)],s)
 }else{
  const obj=objectType(p.text.replace(/时间线|剪辑点|重点|放大|两点|一点|时间轴|点开|点一下|先点/g,''));
  if(obj&&obj!=='cam')layer(v,'film','播放器 · 当前物件',106,-64,.079,prop(obj,p.seed%3),fly(.03,.24,42),.62)
  else if(p.extra||h.tall||h.square)layer(v,'film','播放器 · 样题',107,-80,.079,[txt(p.extra||p.head,0,1,47,416,N,'serif',850,5),txt(p.extra||p.head,0,0,47,416,C,'serif',850,0)],popIn(.04,.24,17));
  else layer(v,'film','播放器 · 所选片段',93,-68,.079,prop('cam'),settled(-9),.53);
 }
 const y=tracks(v,p,wide),y0=wide?-80:71,height=wide?301:174,x1=trim?-122:-241+p.at*451;
 const pos=trim?-9:x1;
 const marker=[box(0,height/2,4,height,RED),poly([[-11,-6],[11,-6],[11,6],[0,15],[-11,6]],RED)];
 const prev=wide&&/移|前|后|错|接缝|落在|第.+帧/.test(p.text);
 const keys=prev?[{at:0,x:108},{at:a-.13,x:108},{at:a+.11,x:0,ease:'out'}]:
  [{at:0,x:-309-pos},{at:a,x:0,ease:'linear'},{at:a+.16,x:0},{at:1,x:(313-pos)*.77,ease:'linear'}];
 layer(v,'head','定位剪辑点',pos,y0,.147,marker,keys);
 if(trim){
  const height=wide?73:47;
  if(/圈|标出|标记|批注/.test(p.text))layer(v,'proof','圈出要删去的语气词',-64,y[0],.155,[line([['M',41,-38],['C',-71,-86,-116,5,-52,43],['C',78,97,137,-45,28,-48],['Q',8,-52,-34,-41]],RED,7)],[{at:a-.145,alpha:0,scale:1.3},{at:a-.053,alpha:1,ease:'out'},{at:a+.062,alpha:1},{at:a+.16,alpha:0}]);
  layer(v,'choose','选中片段',-65,y[0],.146,frameBox(112,height,GOLD,4,4),[{at:a-.12,scale:.7,alpha:0},{at:a,scale:1,alpha:1,ease:'out'}]);
  layer(v,'lift','移走重复段',-65,y[0],.15,[box(0,0,111,height-6,I,3)],[{at:a+.095,alpha:0},{at:a+.18,alpha:1}]);
  layer(v,'lifted','剪下的一段',-65,y[0],.155,[box(0,0,111,height-6,R,4),waveform(-48,0,96,height*.38,20,97,C)],
    [{at:a+.07,alpha:0},{at:a+.102,alpha:.98},{at:a+.30,x:36,y:-135,angle:12,alpha:0,ease:'out'}]);
  ping(h,a+.102,'click',-20,-.09,2)
 }else if(prev){
  layer(v,'sync','撞击位置',pos,y[2]-18,.132,[box(0,0,13,76,GOLD,5),oval(0,0,28,28,GOLD)],popIn(a-.09,a+.035,7));
  ping(h,a+.11,'click',-19,.08,-7)
 }else{
  layer(v,'tool','指向调节位置',pos,wide?44:y[0],.19,[pointerShape()],[{at:0,x:164,y:109,alpha:0},{at:a*.78,x:5,y:-5,alpha:1,ease:'out'},
   {at:a,scale:.82},{at:a+.09,scale:1},{at:a+.24,alpha:0,x:-14,y:15}]);
  if(!wide&&h.n%2===0)ping(h,a,'click',-24,0,0);
 }
 camera(h,.016);
}
function markScene(h,m){
 const p=h.plan,prior=shots[h.n-1],multi=/挡|盖|遮|移|改|回退/.test(p.text);
 const train=reTrain.test(p.text)||prior&&prior.code==='travel';
 const v=bench(h,m,p.variant?I:B),a=bounded(p.at,.25,.45);
 toolbar(v,'proof',p.extra);
 const ops=[box(0,16,739,399,'#E5CC99',6),oval(160,-68,161,161,'#F06742'),
  poly([[-369,65],[-283,-36],[-212,23],[-53,-129],[130,91],[269,-16],[369,103],[369,215],[-369,215]],'#8CA8B3'),
  poly([[-120,-66],[-53,-129],[16,-47],[-35,-68],[-54,-60],[-68,-83]],C),
  poly([[-369,104],[-242,13],[-121,123],[-8,55],[123,124],[287,54],[369,101],[369,215],[-369,215]],'#336293'),
  box(0,169,737,92,N),box(0,138,737,8,I)];
 layer(v,'film_frame','审片画面',0,0,.069,ops);
 layer(v,'hero','画内主体',-80,81,.082,prop(train?'train':objectType(p.text)||'cam'),stat,.525);
 const head=p.head,ink=I;
 layer(v,'film_title','标题 · 修正位置',141,-63,.092,[txt(head,0,0,56,310,ink)],multi?
   [{at:0},{at:a+.22,x:0},{at:a+.425,x:-303,y:-16,ease:'out'}]:stat);
 const x=multi?141:-78,y=multi?-65:79,w=multi?341:190;
 layer(v,'selection','框选需复核的位置',x,y,.118,frameBox(w,127,RED,7,5),[{at:a-.144,scale:.7,alpha:0},{at:a,alpha:1,scale:1,ease:'out'},{at:a+.237,alpha:1},{at:a+.355,alpha:0}]);
 layer(v,'markup','铅笔圈线',x,y,.122,[line([['M',80,-70],['C',-20,-116,-w*.57,-75,-w*.56,12],['C',-w*.57,130,w*.63,119,w*.55,-13],['C',w*.51,-82,-34,-109,-76,-51]],R,7)],
  [{at:a,reveal:.32,alpha:0},{at:a+.17,reveal:.713,alpha:1},{at:a+.25,alpha:1},{at:a+.36,alpha:0}]);
 layer(v,'cursor','指示落点',x+w*.5,y+62,.144,[pointerShape()],[{at:.01,x:57,y:122,alpha:0},{at:a-.01,alpha:1,ease:'out'},{at:a+.23},{at:a+.432,x:multi?-303:59,y:multi?-16:55,alpha:multi?1:0,ease:'out'},{at:.99,x:multi?-309:66,y:21,alpha:0}]);
 ping(h,a,'click',-19,.17,1);
 if(multi)ping(h,a+.27,'swipe',-26,-.11,-3);
 camera(h,.015);
}
function smallPieces(p,n=3){
 const src=p.rows.map(row=>row.text).join(' / ')||p.text;
 const parts=src.split(/[。！？，、；。?!,/|]/).map(q=>q.trim()).filter(q=>q&&widthOf(q)>=1.6&&q.length<64);
 const s=[];for(const q of [...parts,p.head,p.extra]){if(q&&s.every(t=>!t.includes(q)&&!q.includes(t)))s.push(q)}
 return s.slice(0,n)
}
function pagesScene(h,m){
 const p=h.plan,folder=p.code==='folder',a=bounded(p.at,.21,.6);
 const v=bench(h,m,folder?B:p.variant%2?I:P),tokens=smallPieces(p,3);
 if(folder){
  const folderBack=[path([['M',-279,-123],['Q',-278,-150,-251,-150],['L',-97,-150],['L',-43,-111],['L',253,-111],['Q',281,-109,281,-86],['L',267,183],['L',-248,183],['Z']],'#E19038',I,5)];
  layer(v,'folder_back','文件夹 · 夹层',0,47,.076,folderBack);
  for(let j=-1;j<=1;j++){
   const c=[SKY,C,'#FFD999'][j+1],d=tinyPage(0,0,215,263,N,c);
   const t0=.025+(j+1)*.065;
   const type=j===1?'audio':j===-1?'cam':'book';
   const face=sub(v,j*149,-65,.6);
   layer(v,'page_'+(j+1),'分类存放的纸页',j*157,-52,.088+.004*j,d,[
    {at:t0,y:85,x:-j*58,angle:0},{at:t0+.23,angle:j*14,y:-34,ease:'out'},{at:.88,y:-2,angle:j*11,ease:'smooth'}]);
  }
  layer(v,'folder_front','文件夹 · 翻盖',0,84,.105,[
   path([['M',-307,-81],['Q',-310,-108,-275,-108],['L',278,-108],['Q',307,-107,303,-81],['L',274,117],['Q',269,143,248,143],['L',-237,143],['Q',-269,137,-271,110],['Z']],GOLD,I,5),
   box(0,15,389,84,P,7),txt(p.extra||p.head,0,16,48,345,N,'sans',800)],settled(8,0));
  ping(h,.092,'swipe',-22,-.16,-4)
 }else{
  layer(v,'sheet_back','稿纸背页',-5,4,.05,[box(0,0,660,491,h.bg===I?SKY:'#80A4C9',4,I,3)],[{at:0,angle:-7},{at:1,angle:-5}]);
  layer(v,'sheet','主稿与折角',0,0,.067,[
   box(0,0,659,491,C,4,I,4),poly([[252,-242],[327,-242],[327,-168]],h.bg),
   poly([[251,-242],[327,-168],[251,-168]],'#C4CECF',I,3),
   ...seq(5,i=>box(0,-102+i*66,523,2,'#D4DDD4')),box(-233,-173,34,8,R,2),box(-171,-173,71,8,B,2)]);
  const rows=tokens.length?tokens:[p.head];
  for(let i=0;i<rows.length;i++){
   const y=-77+91*i,tt=.018+i*(.41/rows.length),n=p.en?18:14;
   const text=rows[i],sz=Math.min(54,475/Math.max(1,widthOf(text)));
   const color=i===0?B:I;
   const show=widthOf(text)>n?text.slice(0,Math.max(2,Math.floor(text.length*n/widthOf(text))))+'…':text;
   layer(v,'line_'+i,'摘录原话',-4,y,.074,[txt(show,0,0,Math.max(31,sz),495,color,'sans',730)],writeOn(tt,tt+.223));
  }
  const yy=-42;
  const len=bounded(widthOf(rows[0])*50,123,455),left=-len/2;
  layer(v,'underline','圈出关键句',0,yy,.079,[drawnLine(left,0,len,RED,7)],[{at:a,reveal:.5-len/2000,alpha:.95},{at:a+.249,reveal:.5+len/2000,alpha:1,ease:'out'}]);
  layer(v,'pencil','铅笔 · 同步划线',0,yy,.135,prop('pencil'),[{at:0,x:left+35,y:-64,alpha:0},{at:a,x:left+66,y:-49,alpha:1},{at:a+.249,x:len/2+64,y:-49,ease:'out'},{at:1,x:307,y:141,angle:-26,ease:'smooth'}],.56);
 }
 camera(h,.019)
}
function studioControl(h,m){
 const p=h.plan,revert=/取消|关闭|不选|不勾|去掉勾|uncheck|turn off/i.test(p.text),
 show=/全演示|动画|真人口播|取消勾选/.test(p.text),preview=/预演|编排|应用到/.test(p.text);
 const v=bench(h,m,revert?B:P),a=bounded(strikeMoment(p,/取消|勾[上选]|打开|选中|启用|开启|check|toggle/i,p.at),.245,.57);
 const z=bounded(strikeMoment(p,/预演|试播|预览|试着|查看|preview/i,.779),a+.179,.864);
 const name=show?'全演示动画':p.head,head=p.en?'Preview':'编排依据';
 const focus=show?(p.en?'Animation':name):p.head,sub=show?(p.en?'Narration':'仅保留原声'):p.extra;
 const marks=[box(11,14,781,509,'#1C3152',23),box(0,0,781,509,I,22,C,5),box(0,-172,774,3,D),
  ...[-346,-321,-296].map((x,i)=>oval(x,-211,13,13,[RED,GOLD,'#8BCFA5'][i])),
  txt(show?'AI 剪辑风格':head,6,-210,35,427,C,'sans',760),
  box(-212,8,274,299,N,12),box(-212,-11,244,209,'#224C81',8),
  txt(p.en?'Audio':'口播',-213,115,30,182,FROST,'sans',720),
  waveform(-310,-9,193,63,33,p.seed,'#C7E4F4',p.rows,p),
  box(141,-78,337,76,N,9),box(-1,-78,37,37,I,6,SKY,3),
  txt(focus,139,-78,36,215,C,'sans',730)];
 if(sub)marks.push(txt(sub,136,-8,27,312,L,'sans',670));
 const label=preview?(p.en?'Preview':'预演编排'):(p.en?'Apply':'应用到时间线');
 marks.push(box(136,96,319,73,preview?B:'#335F8E',9),txt(label,136,96,30,296,C,'sans',790));
 layer(v,'gs_panel','参数面板示意',0,0,.073,marks);
 const mark=[box(0,0,40,40,B,6,C,3),line([['M',-12,-1],['L',-4,9],['L',13,-9]],C,5)];
 layer(v,'toggle','勾选状态',-1,-78,.082,mark,revert?[{at:0},{at:a,alpha:1},{at:a+.047,alpha:0,scale:.73}]:[{at:a-.03,alpha:0,scale:.73},{at:a+.05,alpha:1,scale:1,ease:'out'}]);
 const keys=[{at:.001,x:111,y:119,alpha:.31},{at:a-.044,x:1,y:0,alpha:1,ease:'out'},{at:a,x:0,y:0,scale:.76},{at:a+.052,x:0,y:0,scale:1,ease:'out'}];
 if(preview){
  keys.push({at:z-.032,x:174,y:192,via:[64,-6,176,72],ease:inkEase},{at:z,x:174,y:193,scale:.78},{at:z+.061,x:174,y:192});
  layer(v,'apply','显示预演反馈',136,96,.123,[box(0,0,318,73,null,9,C,5)],[{at:z-.015,alpha:0},{at:z+.04,alpha:1,ease:'out'}]);
  ping(h,z,'click',-22,.11,4);
 }
 layer(v,'pointer','指向当前操作',-4,-78,.148,[pointerShape()],keys,1.3);
 ping(h,a,'click',-20,-.05,0);
}
