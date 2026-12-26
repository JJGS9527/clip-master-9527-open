function objectType(s){
 const books=/书|卷|手册|稿|文件|便签|纸|笔记|清单|book|note|paper|card|pdf/i,
 gear=/镜头|相机|摄影|素材|照片|桌面|摄像|手机|电脑|屏幕|代码|网页|按钮|插画|动画|话筒|耳机|camera|screen|phone|laptop|lens|mic\b/i;
 if(reTrain.test(s))return 'train';if(reDrink.test(s))return 'drink';if(reLand.test(s))return 'hill';
 if(reBrand.test(s)||/衣|衫|布料|裤|帽/.test(s))return 'shirt';
 if(gear.test(s))return 'cam';if(books.test(s))return 'book';
 if(/钟|时间|秒表|时刻|计时|clock|timer|watch/i.test(s))return 'clock'
 if(/笔|草稿|绘画|画线|pencil|pen|drawing/i.test(s))return 'pencil'
 if(/灯|光线|灯泡|light|bulb/i.test(s))return 'lamp'
 if(/信|卡片|邮件|消息|envelope|mail|message/i.test(s))return 'letter'
 if(/波形|音轨|耳朵|声音|音乐|voice|audio/i.test(s))return 'audio'
 if(/轮|圆|轨道|球|太阳|图形|点|wheel|circle|ball/i.test(s))return 'wheel'
 return ''
}
function shirt(palette=0){
 const hi=[B,'#D55034','#F0C271'][palette%3],sh=['#0C377B','#9C332A','#BC7741'][palette%3],stroke=palette===0?N:I;
 const d=[line([['M',-9,-115],['C',-11,-136,17,-135,11,-116],['Q',9,-109,0,-107],['L',0,-98],['L',-70,-72],['L',68,-72],['L',0,-98]],I,4),
 path([['M',-29,-91],['L',-82,-72],['L',-123,-21],['L',-82,13],['L',-61,-8],['L',-64,109],['Q',0,120,64,109],['L',61,-9],['L',84,12],['L',122,-23],['L',83,-72],['L',30,-91],['Z']],hi,stroke,4),
 path([['M',-29,-90],['Q',0,-60,30,-90],['Q',27,-49,0,-51],['Q',-27,-55,-29,-90],['Z']],sh,stroke,3),
 line([['M',-26,-85],['Q',0,-59,27,-85]],C,3),
 path([['M',-63,-29],['L',-49,69],['L',-35,57],['L',-44,109],['L',-62,107],['Z']],sh),
 path([['M',61,-26],['Q',30,49,60,104],['L',63,30],['Z']],sh),
 line([['M',-114,-31],['L',-76,1],['M',114,-32],['L',77,0],['M',-59,98],['Q',0,107,59,98]],C,3)];
 if(palette%3===1)d.push(fromEdge(-41,-33,82,74,C,4),oval(10,-11,23,23,R),poly([[-36,32],[-12,-8],[8,16],[19,0],[37,32]],I))
 else if(palette%3===0)d.push(line([['M',-67,-69],['Q',-54,-12,-21,-16],['M',64,-70],['Q',54,-16,28,-16]],SKY,4),oval(27,-26,22,24,C),poly([[18,-20],[28,-34],[35,-20]],B))
 else d.push(fromEdge(-36,-4,72,8,I,3),fromEdge(-36,11,72,8,C,3))
 return d
}
function prop(type,v=0){
 if(type==='shirt')return shirt(v)
 if(type==='hill')return [oval(53,-45,85,85,'#F6B663'),poly([[-137,62],[-38,-76],[35,0],[78,-39],[139,62]],B),poly([[-72,-29],[-38,-76],[-6,-40],[-31,-49],[-43,-30],[-49,-44]],C),poly([[-140,72],[-87,0],[-23,45],[30,-9],[148,72]],N)]
 if(type==='book')return [fromEdge(-92,-91,178,219,I,10),fromEdge(-87,-98,170,210,C,7,I,3),fromEdge(-95,-112,168,212,B,8,I,5),fromEdge(-78,-109,6,203,N,2),fromEdge(-55,-78,105,57,P,1),line([['M',-40,-61],['L',38,-61],['M',-40,-45],['L',11,-45]],I,4),poly([[26,99],[26,133],[39,121],[51,132],[51,99]],R)]
 if(type==='pencil')return [poly([[-117,87],[-91,24],[66,-102],[112,-54],[-53,69]],GOLD,I,4),poly([[-117,87],[-91,24],[-86,44],[-63,47],[-53,69]],'#FDDFAD',I,2),poly([[-117,87],[-104,58],[-88,79]],I),poly([[65,-102],[89,-121],[134,-73],[111,-53]],R,I,4),line([['M',-76,43],['L',80,-85]],C,7)]
 if(type==='letter')return [fromEdge(-127,-91,254,182,C,12,I,5),poly([[-124,-88],[0,9],[124,-88]],L,N,4),line([['M',-116,79],['L',-27,-12],['M',117,79],['L',27,-12]],N,4),oval(0,0,42,42,R,I,3)]
 if(type==='lamp')return [path([['M',-38,48],['C',-38,20,-84,4,-84,-49],['C',-84,-155,84,-155,84,-49],['C',84,-3,38,14,38,48],['Z']],GOLD,I,5),line([['M',-15,54],['L',-26,-20],['L',-3,0],['L',23,-23],['L',12,54]],C,6),fromEdge(-42,47,84,46,N,7),fromEdge(-27,94,54,14,B,6),line([['M',-31,66],['L',31,60],['M',-31,81],['L',31,75]],SKY,4)]
 if(type==='clock')return [oval(0,8,238,238,N),oval(0,0,225,225,C,I,6),...seq(12,i=>{let a=Math.PI*i/6;return line([['M',93*Math.cos(a),93*Math.sin(a)],['L',101*Math.cos(a),101*Math.sin(a)]],N,5)}),line([['M',-47,-38],['L',0,0],['L',19,-82]],I,9),oval(0,0,21,21,R)]
 if(type==='audio')return [oval(0,0,239,239,I,B,8),oval(0,0,189,189,null,D,4),oval(0,0,151,151,null,D,4),oval(0,0,124,124,null,D,3),oval(0,0,85,85,R),oval(0,0,15,15,C)]
 if(type==='wheel')return [oval(0,0,232,232,N,I,6),oval(0,0,193,193,B,C,6),...seq(6,i=>{let a=i*3.141593/3;return line([['M',0,0],['L',89*Math.cos(a),89*Math.sin(a)]],C,11)}),oval(0,0,46,46,GOLD,I,5)]
 if(type==='train')return [fromEdge(-96,-38,201,92,R,17,I,5),fromEdge(-96,-93,85,111,RED,4,I,5),fromEdge(-85,-79,59,46,L,5,I,4),fromEdge(-108,-105,110,15,I,4),fromEdge(55,-84,26,56,I,3),fromEdge(45,-88,46,13,GOLD,4,I,3),fromEdge(-108,39,224,16,N,5),...[-65,8,72].map(x=>oval(x,62,54,54,I,C,4)),line([['M',-65,62],['L',8,62]],GOLD,7)]
 if(type==='drink')return [poly([[-90,-81],[90,-81],[65,119],[-65,119]],C,N,6),poly([[-79,-41],[79,-41],[59,110],[-59,110]],'#87432A'),oval(0,-43,158,25,'#C67837'),fromEdge(-53,-61,46,39,'#EFB880',6),fromEdge(8,-77,52,56,'#FFD99F',5),line([['M',44,92],['L',59,-12]],C,7)]
 return [fromEdge(-65,-104,98,43,N,8,I,5),fromEdge(-136,-73,272,174,B,21,I,6),fromEdge(-135,-20,270,75,N,3),fromEdge(-108,-90,35,18,R,4,I,4),fromEdge(70,-54,40,21,C,4),oval(-8,10,157,157,C,I,7),oval(-8,10,125,125,I,D,7),oval(-8,10,95,95,N,SKY,4),oval(-8,10,67,67,K),oval(-28,-16,23,23,C),oval(14,37,13,13,SKY),fromEdge(-121,69,25,14,GOLD,3)]
}
function vectorFor(plan){
 const t=objectType(plan.subject)||objectType(plan.text);
 return {ops:prop(t,plan.seed%3),generated:false}
}
// 反馈语境中的同伴头像。避免把对话一律画成重复的信封。
function peerGroup(n=2){
 const ops=[];
 const portrait=(x,y,s,shade,shirt,hair,bangs)=>{
  const k=subdraw=>{
   const d={...subdraw,x:x+s*(subdraw.x||0),y:y+s*(subdraw.y||0)};
   if(d.op==='path')d.commands=d.commands.map(row=>row.map((v,i)=>i?fix(v*s):v));
   else{d.h*=s;d.w*=s;if(d.radius)d.radius*=s}
   if(d.width)d.width*=s;
   return d
  };
  const art=[
   path([['M',-72,98],['Q',-69,30,0,35],['Q',70,30,73,98],['Z']],shirt,N,4),
   box(0,38,33,38,shade,14,I,4),
   oval(0,-19,108,126,shade,N,4),
   bangs?path([['M',-54,-5],['C',-85,-88,-14,-105,29,-86],['Q',79,-69,51,-4],['L',35,-41],['Q',12,-27,-3,-37],['Q',-12,-27,-35,-38],['Z']],hair,N,4):
   path([['M',-55,-6],['Q',-79,-62,-46,-78],['Q',-24,-111,17,-92],['Q',48,-98,63,-75],['L',49,-57],['Q',65,-46,52,-7],['L',27,-59],['Q',0,-32,-44,-39],['Z']],hair,N,4),
   oval(-21,-15,8,14,N),oval(21,-15,8,14,N),line([['M',-12,8],['Q',0,20,13,7]],N,4),
   line([['M',-41,94],['L',-41,78],['M',41,94],['L',41,78]],N,3)
  ];
  ops.push(...art.map(k))
 };
 if(n===1)portrait(0,-4,1.08,'#F3C49E',GOLD,N,true)
 if(n>=2){portrait(-54,-13,.88,'#C68B67',R,'#493A3E',false);portrait(55,4,1,'#FFDCB2',GOLD,N,true)}
 if(n>=3)portrait(1,69,.604,'#E3AA82',B,'#5D3830',false)
 return ops
}
function reaction(p){
 const text=p.text;
 if(/family|家人|父母|家庭/.test(text))return peerGroup(3)
 if(/friends?|同伴|同事|朋友/.test(text))return peerGroup(2)
 if(/反馈|喜欢|认可|意见|(?:like|likes|yes|no|agree|dislike|choice|feedback)\b/i.test(text)){
  const neg=p.negative,outline=neg?R:B;
  return [oval(0,6,214,214,C,N,6),oval(0,6,186,186,null,outline,6),...[-1,1].map(x=>oval(x*36,-16,15,26,I)),
   line(neg?[['M',-38,54],['Q',0,12,38,54]]:[['M',-42,27],['Q',0,73,42,27]],outline,8)]
 }
 return prop('letter');
}

function panelSketch(p,kind){
 if(p.code==='chat'){
  if(/\b(family|friends?|ask|answer)\b|家人|朋友|回答|反馈/.test(p.text))return prop('letter');
  if(/draw|sketch|write|纸|写|稿/.test(p.text))return prop('pencil');
  if(/喜欢|赞同|不同意|\bagree|likes?|dislike\b/i.test(p.text))return peerGroup(1);
  return prop('audio')
 }
 if(p.code==='collection'){
  return [path([['M',-111,-70],['L',39,-70],['L',117,0],['L',39,71],['L',-111,71],['Z']],C,N,6),oval(54,0,25,25,null,B,6),box(-68,0,33,139,R,2),
   line([['M',54,-1],['Q',127,-149,149,-98],['Q',176,-44,54,0]],N,6),
   ...seq(6,i=>box(-29+i*11,7,3+i%3,59-(i%2)*13,N))]
 }
 if(p.code==='mix'&&/口误|删|删除|一刀|剪辑点/.test(p.text))return [line([['M',-48,58],['L',71,-101],['L',42,-86],['L',-56,36],['Z']],C,8),line([['M',53,56],['L',-73,-106],['L',-58,-64],['L',44,55]],N,16),oval(-62,70,55,66,null,RED,16),oval(61,70,55,66,null,RED,16),oval(0,-12,24,24,GOLD,I,4)];
 if(p.code==='edit'&&/勾选|预演|开关|选中/.test(p.text))return [box(0,0,132,132,C,16,N,6),line([['M',-47,6],['L',-11,38],['L',75,-61]],B,18)];
 if(p.code==='folder')return prop('book')
 return prop(kind,p.seed%3)
}
