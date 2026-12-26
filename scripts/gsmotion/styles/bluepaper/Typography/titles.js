// 标题与转场。大字、章节、目录、数字与尾页各用一套节奏。
function heading(m,text,x,y,w,height,ink,id,at){
 const h=m.h,rows=linesOf(text,Math.max(3,Math.round(w/height*1.04)));
 const size=bounded(Math.min(height,w/.88/Math.max(...rows.map(widthOf))),36,height);
 const alt=ink===I?B:ink===P?'#FFF2B8':ink;
 for(let j=0;j<rows.length;j++){
  const shift=j-(rows.length-1)/2,token=rows[j]||'…';
  const t=at+j*.055;
  layer(m,id+'_title_'+j,j?'标题 · 下行':'标题 · 上行',x+shift*17,y+shift*size*1.095,.205,[
   txt(token,0,0,size,w,j?alt:ink,'serif',860,Math.min(2,size*.012))],
   h.short?popIn(0,.125,12):fly(t,t+.165,j?33:-23,14))
 }
}
function coverScene(h,m){
 const p=h.plan,t=h.tall||h.square,s=h.tall?.72:h.square?.864:1;
 const light=!h.n||p.seed%3===0;
 base(h,light?P:B);
 const k=h.ink,strong=light?B:P;
 if(!light)scatter(h,.77*h.W,262,Math.min(660,h.W*.53),406,P,.019,.15);
 const aux=p.extra||'';
 const duo=!!aux&&widthOf(aux)<=8;
 if(duo&&!t){
  const x=-185,y=-54,size=bounded(890/Math.max(1,widthOf(p.head)*.86),92,204);
  layer(m,'first','标题 · 上半',x,y-58,.151,[txt(p.head,0,0,size,843,strong,'serif',770)],fly(.001,.19,-53,6));
  const tt=bounded(p.at,.14,.314);
  layer(m,'second','标题 · 下半',x+130,y+132,.158,[txt(aux,0,0,Math.min(size*.89,152),706,light?I:C,'serif',775)],fly(tt,tt+.166,29,12));
  if(light)layer(m,'underline','朱砂笔触',x+145,y+224,.17,[drawnLine(-232,0,474,R,11)],writeOn(tt+.13,tt+.36));
  guide(m,474,91,1.002,!h.n?'wave':'point',-1);
  if(!h.n||p.kind==='section')ping(h,tt,'light-sweep',-27,0,-3)
 }else{
  const w=t?h.tall?575:817:706,d=t?0:-234,y=t?-97:-14;
  const size=t?132:200;
  heading(m,p.head,d,y-(duo?36:0),w,size,strong,'cover',.012);
  if(duo){
   const center=t?50:157;
   layer(m,'extra','标题 · 补句',d,center,.226,[txt(aux,0,0,t?56:66,w*.93,light?I:GOLD,'serif',850)],fly(.158,.334,32,13))
  }
  guide(m,t?4:410,t?188:32,t?(duo?.58:.88):1.268,p.seed%3===0&&t?'walk':'wave',-1)
 }
 camera(h,.019)
}
function chapterScene(h,m){
 const p=h.plan,id=typeof p.chapter==='string'&&isNaN(+p.chapter)?p.chapter:pad2(p.chapter||1);
 const t=h.tall||h.square;
 base(h,I);
 const size=t?236:264,w=t?412:590;
 layer(m,'ordinal','章节空心字',0,-85,.085,[
   txt(id,0,0,size,w,'#8596A9','serif',600,3.5),txt(id,0,0,size,w,'#0B1D35','serif',600,0)
  ],[{at:0,y:25,alpha:0},{at:.236,y:0,alpha:1,ease:'out'},{at:.86,alpha:1},{at:1,alpha:.07,y:-11}]);
 const headline=p.head.match(/^第.{1,3}[步章节课篇]$/)&&p.extra?p.extra:p.head;
 layer(m,'act','章节题名',0,112,.152,[txt(headline,0,0,t?78:93,h.tall?536:h.square?805:1108,C,'serif',800)],
  [{at:.052,y:20,alpha:0},{at:.239,alpha:1,ease:'out'},{at:.852,alpha:1},{at:1,alpha:.04,y:-11}]);
 ping(h,.083,'whoosh-soft',-25,0,-4)
}
function stepsScene(h,m){
 const p=h.plan,t=h.tall||h.square;
 base(h,B);
 const list=smallPieces(p,4),n=list.length,idx=Math.max(0,n-1);
 const arr=list.length?list:[p.head];
 const s=t?h.tall?.74:.91:1,x=t?-157:-367;
 const y=-(arr.length-1)*49*s;
 const width=t?h.tall?281:368:462;
 const maxTime=t?.71:.65;
 for(let i=0;i<arr.length;i++){
  const label=arr[i],tt=bounded(p.rows[i]?(p.rows[i].start-p.start)/(p.end-p.start):.07+i*.18,.014,maxTime);
  const clean=label.length>23?localText(label,10):label;
  const sz=bounded(width/Math.max(1,widthOf(clean)*.825),31,67*s);
  const shapes=[txt(clean,0,0,sz,width,i===idx?C:FROST,'serif',760)];
  layer(m,'bullet_'+i,'讲解顺序',x,y+i*98*s,.149,shapes,[{at:0,alpha:.31},{at:tt,alpha:.52},{at:tt+.112,alpha:1,scale:1.055,ease:'out'}])
 }
 const u=sub(m,t?h.tall?157:227:255,0,t?h.tall?.442:.682:1);
 layer(u,'board','右侧演示纸',0,0,.052,[box(10,14,636,517,N,7),box(0,0,636,517,C,6),box(0,-16,597,448,'#B6D8E4',4)]);
 const obj=objectType(p.text)||'book';
 layer(u,'object','演示对象',0,-32,.102,prop(obj,p.seed%3),[{at:.018,alpha:0,y:51,angle:-15},{at:.214,alpha:1,angle:4,ease:'out'},{at:1,angle:-2}],1.386);
 if(!h.speaker)guide(u,228,148,.891,'point',-1);
 if(n>=2)ping(h,.19,'swipe',-24,0,2);
 camera(h,.01);
}
function dataScene(h,m){
 const p=h.plan,t=h.tall||h.square,primary=p.number||p.head;
 // 数量和所指的动作应在同一句，避免把下一句的名词移到这个数下面。
 const source=p.number?p.rows.find(r=>r.text.includes(primary))?.text||'':'';
 const short=source.split(/[，、,。！？!?]/).find(v=>v.includes(primary))||source;
 const related=p.number?([short,p.head,p.extra].find(s=>s&&s!==primary&&s.includes(primary)&&source.includes(s)&&widthOf(s)<=12)||''):p.extra;
 base(h,p.variant%2?P:B);
 const pale=h.bg===P,w=t?h.tall?556:806:960;
 const art=h.guide&&!h.speaker,x=t?0:art?-156:0;
 const size=t?161:219;
 layer(m,'number','原话数字',x,-64,.172,[txt(primary,0,0,size,w,pale?B:C,'serif',780)],fly(.01,.198,0,39));
 if(related)layer(m,'unit','数字所指',x,111,.174,[txt(related,0,0,t?63:76,w*.89,pale?I:FROST,'serif',840)],fly(.102,.261,16,11));
 if(art&&!t)guide(m,462,85,1.07,'point',-1);
 if(/钟|秒|帧|time|seconds?|minutes?|hours?/.test(p.text)){
  const u=bounded(widthOf(primary)*size*.39,126,w*.45);
  layer(m,'tick','数字的落点',x,49,.178,[drawnLine(-u,0,2*u,RED,7)],writeOn(.14,.39));
  ping(h,.184,'click',-23,-.05,4)
 }
 camera(h,.025);
}
function outroScene(h,m){
 const p=h.plan,t=h.tall||h.square;
 base(h,B);
 const scale=h.tall?.657:h.square?.92:1;
 const mat=sub(m,t?0:-181,t?-69:0,scale);
 layer(mat,'mount','片尾相纸',0,0,.069,[box(13,18,783,534,N,2),box(0,0,783,534,P,3),box(0,-23,738,444,'#B3D5DD',2),txt(p.extra||p.head,0,231,32,630,N,'serif',800)],fly(.008,.16,0,28));
 if(h.auto){
  layer(mat,'speaker','片尾讲解原片',0,-23,.079,[{op:'media',slot:'presenter',x:0,y:0,w:738,h:444,radius:2}],fly(.008,.16,0,28));
  h.face={object:'speaker',height:2.79,center:.416};
 }else{
  layer(mat,'window','远方与山路',0,-23,.078,[oval(128,-48,191,191,GOLD),poly([[-368,28],[-172,-116],[-36,11],[57,-27],[203,97],[313,45],[368,111],[368,221],[-368,221]],'#6495A8'),
    poly([[-367,66],[-198,110],[-18,55],[226,126],[319,86],[367,119],[367,221],[-367,221]],D),box(0,196,736,50,N)],fly(.008,.16,0,28));
  guide(mat,0,-12,1.027,'wave',1)
 }
 if(t)layer(m,'invitation','邀请结语',0,h.tall?191:244,.177,[txt(p.head,0,0,68,h.tall?558:811,P)],fly(.027,.21,0,23));
 else{
  heading(m,p.head,431,h.auto?-105:-12,360,111,P,'invitation',.02);
  if(h.auto)guide(m,439,156,.831,'wave',-1)
 }
}
