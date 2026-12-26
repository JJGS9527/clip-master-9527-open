// 人物和图解共用舞台。连续分屏由宿主在整段 12%、50%、88% 取景一次。
function presentScene(h,m){
 const p=h.plan,w=h.W,t=h.tall,sq=h.square;
 const left=h.plan.variant%2===1,side=left?-1:1;
 const cut=!t&&!sq&&h.n>0&&h.ratio>=1.51&&h.hostRatio>1.26&&p.variant===0;
 h.z.subject=cut?'cutout':'source';
 h.capPos=t?.693:.855;
 const board=full(h);
 if(cut){
  const crop=.265*Math.min(1,h.ratio/1.78);
  h.z.matteWindow=[crop,1-crop,.058];
  const texture=[{op:'field',x:0,y:0,w:Math.min(3700,w*1.16),h:1130,low:'#0943A3',high:B,grain:.63,waves:[[3.8,1.4,0,1],[2.1,-4.8,0,.55],[10,6,0,5]]}];
  layer(board,'backdrop','人物背后 · 钴蓝',w*.5,500,-.26,texture);
  scatter(h,w*.17,304,w*.33,451,C,-.18,.19);
  scatter(h,w*.83,718,w*.32,461,P,-.18,.18);
  const words=linesOf(p.head,4);
  const l=words[0]||p.head,r=words[1]||p.extra;
  const big=bounded(538/Math.max(2,widthOf(l),widthOf(r||'')*.78),72,244);
  layer(board,'behind_l','人物背后 · 重音',w*.192,356,-.09,[txt(l,0,0,big,w*.319,C,'serif',810)],fly(.025,.214,-73,8));
  if(r)layer(board,'behind_r','人物背后 · 补句',w*.813,457,-.085,[txt(r,0,0,big*.79,w*.285,C,'serif',810)],fly(.164,.321,56,6));
  if(p.guide)guide(board,w*.817,677,.664,'point',-1)
 }else if(t){
  // 横片转竖片先按脸定位，侧面不加挡脸的标题。
  if(h.hostRatio>h.ratio*1.3){
   h.z.subject='none';
   layer(board,'speaker','全屏讲解',w*.5,500,.003,[{op:'media',x:0,y:0,w,h:1000,slot:'presenter',radius:0}]);
   h.face={object:'speaker',height:3.35,center:.425}
  }else{
   layer(board,'paper_title','上沿关键词',w*.5,83,.038,[txt(p.head,2,3,49,w*.717,N,'serif',800,6),txt(p.head,0,0,49,w*.717,C)],fly(.02,.171,0,17));
  }
 }else{
  const width=Math.min(w*.269,427),pos=w*.5+side*w*.325;
  const pair=linesOf(p.head,4);
  const second=pair[1]||p.extra;
  const word=(v,y,color,id,u)=>layer(board,id,'口播 · 关键词',pos,y,.123,[txt(v,0,0,Math.min(sq?72:118,width/Math.max(1,widthOf(v)*.863)),width,P,'serif',820,10),txt(v,0,0,Math.min(sq?72:118,width/Math.max(1,widthOf(v)*.863)),width,color,'serif',820)],fly(u,u+.165,35*side,-8));
  word(pair[0],second?212:243,I,'first',.04);
  if(second)word(second,sq?306:354,B,'second',bounded(p.at,.166,.47));
  if(p.guide&&!sq)guide(board,w*.5+w*.263*side,578,.631,'point',-side);
 }
}
function inset(h){
 const {plan:p,W:w}=h,t=h.tall||h.square,u=full(h);
 const mediaW=t?Math.min(h.tall?w*.494:w*.435,426):Math.min(w*.238,479),mediaH=t?(h.tall?310:280):518;
 const y=t?787:438,x=t?w*.693:w*.838;
 const z=.358;
 const prev=shots[h.n-1],next=shots[h.n+1],from=prev?.present!=='split',to=next?.present!=='split';
 const keys=!from&&!to?stat:[{at:0,y:from?17:0,alpha:from?.44:1},{at:.104,alpha:1,y:0,ease:'out'},
  {at:.9,alpha:1},{at:1,alpha:to?.79:1}];
 const rim=h.bg===P?I:P;
 layer(u,'window_rim','人物小窗相纸',x,y,z,[box(6,7,mediaW+11,mediaH+11,N,11),box(0,0,mediaW+11,mediaH+11,rim,11)],keys);
 layer(u,'speaker','讲解员 · 连续取景',x,y,z+.005,[{op:'media',x:0,y:0,w:mediaW,h:mediaH,slot:'presenter',radius:6}],keys);
 h.face={object:'speaker',height:t?2.883:3.24,center:.431};
 if(t){
  const edge=w*.224,k=Math.min(1,w/558);
  const snippet=p.code==='chat'?p.text.match(/\b(?:real friends|friends?|opinion|family|designs?|paper|agree|choice|feedback|people|discussion|question)\b|意见|朋友|家人|问题|建议|反馈|同事|家长|同伴|想法/i)?.[0]:null;
  const phrase=snippet&&!p.head.includes(snippet)&&p.extra!==snippet?snippet:p.extra||p.head;
  const rows=linesOf(phrase,5);
  const title=rows.length===1?[txt(rows[0],0,0,46*k,w*.351,h.ink,'serif',850)]:rows.map((word,j)=>txt(word,0,(j-.5)*43*k,40*k,w*.351,h.ink,'serif',850));
  layer(u,'note','人物对侧 · 关键词',edge,684,.359,title,fly(.014,.186,0,9));
  const kind=objectType(p.text)||({collection:'shirt',edit:'cam',mark:'pencil',mix:'audio',folder:'book',prompt:'pencil',steps:'book',data:'clock',chat:'letter'})[p.code]||'cam';
  layer(u,'vignette','同期物件',edge,842,.37,panelSketch(p,kind),[{at:0,angle:-7,y:8},{at:.47,angle:2,y:-8},{at:1,angle:0}],k*.631);
 }
}
function afterword(h){
 // 纯动画竖画幅，在字幕下方留一次无障碍的视觉回看，不重复同一标题。
 const p=h.plan;
 if(!h.tall||h.speaker||p.code==='voice'||p.code==='act'||p.code==='outro')return;
 const u=full(h),w=h.W,k=bounded(w/562,.784,1.126),present=h.z.objects.some(o=>o.id==='pilot_case');
 const cue=!['chat','data','cover','steps','desk'].includes(p.code)&&p.extra&&p.extra!==p.head?p.extra:smallPieces(p,4).find(v=>v!==p.head&&!v.includes(p.head)&&v!==p.extra&&widthOf(v)<=9);
 const c=p.code==='travel'||p.code==='land'?P:h.ink,at=bounded(p.at,.055,.54);
 const inside=h.z.objects.length,ink=h.z.objects.reduce((s,o)=>s+o.draw.length,0);
 const spot=cue?w*.731:w*.5;
 if(!present&&inside<=26&&ink<=139&&p.guide&&p.code!=='inspect')guide(u,spot,855,k*.53,'point',-1);
 else{
  const kind=({drink:'drink',land:'hill',travel:'wheel',collection:'shirt',prompt:'pencil',desk:'letter',chat:'letter',edit:'cam',mark:'pencil',mix:'audio',steps:'book',folder:'book',data:'clock'})[p.code]||objectType(p.text)||'';
  if((!kind||p.code==='inspect'||p.code==='drink')&&!cue)return;
  if(kind&&p.code!=='inspect'&&p.code!=='drink'&&ink<=209){
   layer(u,'foot_prop','末行插图',spot,859,.346,prop(kind,(p.seed+1)%3),[{at:.013,y:12,angle:-5,alpha:0},{at:.194,alpha:1,angle:2,ease:'out'},{at:1,angle:-1}],k*.479);
  }else if(cue){
   layer(u,'foot_note','同期短句',w*.5,853,.345,[txt(cue,0,0,39*k,w*.78,c,'serif',800)],fly(at,at+.148,0,12));return
  }
 }
 if(!cue)return;
 const rows=linesOf(cue,4);
 layer(u,'foot_note','同期短句',w*.343,855,.345,rows.map((t,j)=>txt(t,0,(j-(rows.length-1)/2)*47*k,40*k,w*.467,c,'serif',800)),fly(at,at+.148,0,12));
}
const make={voice:presentScene,cover:coverScene,act:chapterScene,steps:stepsScene,inspect:inspectScene,desk:deskScene,folder:pagesScene,edit:editScene,mix:editScene,mark:markScene,prompt:pagesScene,compare:compareScene,land:landScene,travel:trainScene,drink:glassScene,collection:collectionScene,chat:chatScene,data:dataScene,outro:outroScene};
const instructions={voice:'原声讲述，关键词落在人物旁边',cover:'大字错位分拍入画',act:'在停顿处换到深色章节页',steps:'目录随讲解逐项点亮',inspect:'实体图形移入聚光区',desk:'小摄影师在案头讲解',folder:'分类纸页从夹层里展开',edit:'在时间线上定位与选择',mix:'试听并对齐声轨',mark:'框选需要检查的区域',prompt:'摘录原话并划出关键句',compare:'两幅相纸同时展示差别',land:'分层移动，近景越过远山',travel:'车体平移带动车轮和连杆',drink:'冰块触液，水花扩开后回落',collection:'衣架上逐件陈列样本',chat:'两段反馈错开出现',data:'从原话中提取数字',outro:'收回相纸，交给观众'};
function compose(o){
 planUntil(o.index+1);
 const p=shots[o.index],h=frameState(o,p),m=reserve(h);
 if(h.speaker&&!h.tall){
  if(h.square){m.y=237;m.k=Math.min(h.W/1020,455/620);h.capPos=.531}
  else {m.x=h.W*.364;m.k=Math.min(h.W*.68/1330,711/620)}
 }
 make[p.code](h,m);
 if(h.speaker)inset(h);
 else afterword(h);
 addMark(h);
 const result={scene:p.code,focus:safe(p.head,28)||'…',label:safe(p.extra||p.head,28)||'…',action:instructions[p.code],stage:h.z,caption:partCaption(h)};
 if(h.face)result.frameFace=h.face;
 if(p.subject)result.art=safe(p.subject,24);
 return result
}
