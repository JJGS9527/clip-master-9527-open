// 蓝纸片场 · 统一纸色、镜头坐标与动作时钟。
// 所有绘图以高 1000 为绝对单位。子画布继承位置和比例，不继承前一镜的位移。
const I='$ink',B='$accent',P='$paper',R='$signal',C='#FBF8EC',K='#08162E',
  N='#102950',D='#254A78',L='#A6C9EA',SKY='#78A8D8',RED='#F56540',GOLD='#F5B354',FROST='#DDE9EF';
const fix=n=>Math.round(n*1000)/1000, bounded=(v,min,max)=>Math.max(min,Math.min(max,v));
const seq=(n,fn)=>Array.from({length:n},(_,i)=>fn(i));
function noiseSeed(s){let h=137;for(let i=0;i<s.length;i++)h=(Math.imul(h,33)+s.charCodeAt(i))>>>0;return h}
function rng(seed){let r=seed>>>0;return ()=>((r=(Math.imul(r,1664525)+1013904223)>>>0)/4294967296)}
const pad2=n=>String(n).padStart(2,'0');
const stat=[{at:0}], outEase=[.15,.8,.26,1],inkEase=[.33,0,.18,1];
const popIn=(u=.02,v=.22,dy=28)=>[{at:u,y:dy,alpha:0,scale:.94},{at:v,y:0,alpha:1,scale:1,ease:'out'}];
const fly=(u=.02,v=.24,dx=36,dy=0)=>[{at:u,x:dx,y:dy,alpha:0},{at:v,x:0,y:0,alpha:1,ease:outEase}];
const settled=(dy=-12,dx=0)=>[{at:0},{at:1,x:dx,y:dy,ease:'smooth'}];
const writeOn=(a=.02,b=.36)=>[{at:a,reveal:.02,alpha:.3},{at:b,reveal:1,alpha:1,ease:'out'}];
function frameState(o,plan){
 const tall=o.ratio<.82, square=!tall&&o.ratio<1.22, W=o.ratio*1000;
 const z={subject:'none',events:[],objects:[]};
 const h={W,ratio:o.ratio,auto:o.mode==='auto'&&o.hostRatio>0,hostRatio:o.hostRatio,
     sec:(plan.end-plan.start)/o.fps,fps:o.fps,n:o.index,short:plan.end-plan.start<o.fps*1.6,
     tall,square,z,plan,long:cuts.length>110,ink:I,bg:P,guide:plan.guide,rand:rng(plan.seed),marks:0,serial:0};
 return h
}
function plane(h,cx,cy,k=1){return {h,x:cx,y:cy,k}}
function sub(m,x,y,k=1){return plane(m.h,m.x+x*m.k,m.y+y*m.k,m.k*k)}
function full(h){return plane(h,0,0,1)}
// Compensate the native z projection at rest. Motion still responds to camera parallax.
function layer(m,id,name,x,y,z,draw,keys=stat,factor=1){
 if(!draw.length)return;
 const h=m.h,z0=fix(z),k=m.k,e=1-z0*.48;
 const normalized=keys.map(v=>{
  const t={...v,scale:bounded(fix((v.scale==null?1:v.scale)*factor*k*e),.01,5)};
  if(v.x!=null)t.x=fix(v.x*k*e); if(v.y!=null)t.y=fix(v.y*k*e);
  if(v.via)t.via=v.via.map(a=>fix(a*k*e));
  if(!t.x)delete t.x;if(!t.y)delete t.y;
  if(t.alpha===1)delete t.alpha;if(t.angle)t.angle=fix(t.angle);else delete t.angle;
  if(t.scale===1)delete t.scale;if(t.ease==="smooth")delete t.ease;
  return t
 });
 const o={id,name,x:Math.round(1e6*bounded((m.x+x*k)/h.W,-1,2))/1e6,y:Math.round(1e6*bounded((m.y+y*k)/1000,-1,2))/1e6,z:z0,draw,keys:normalized};
 h.z.objects.push(o);return o
}
function ping(h,at,sfx,gain=-19,pan=0,pitch=0){
 if(h.marks>=4||h.sec<.62||!sfx||at*h.sec>h.sec-.06)return;
 const e={id:'sound_'+(++h.marks),at:bounded(fix(at),0,1),sound:{sfx,gain,pan,pitch}};
 h.z.events.push(e);return e.id
}
function camera(h,strength=.021,dx=0,dy=0){
 if(h.sec<1.6||h.locked||h.speaker||h.z.subject!=='none')return;
 h.z.camera=[{at:0,x:0,y:0,push:0},{at:1,x:dx,y:dy,push:strength,ease:'smooth'}]
}
function base(h,color,grain=true){
 h.bg=color;h.ink=color===I||color===B?P:I;
 const w=Math.min(3820,h.W*1.36),c=color===B?['#1047A0',B,.5]:color===P?['#E9E6D9',C,.65]:color===I?['#040D1F','#102547',.24]:[color,color,0];
 const draw=grain&&c[2]?[{op:'field',x:0,y:0,w,h:1270,low:c[0],high:c[1],grain:c[2],waves:[[3.8,1.4,0,2],[2,-2.4,0,.5],[4,7,0,5]]}]:[box(0,0,w,1270,color)];
 layer(full(h),'stock','纸面底色',h.W/2,500,0,draw);
}
function reserve(h){
 const auto=h.auto&&h.plan.present==='split',k=h.tall?Math.min(h.W/700,.95):Math.min(h.W/1350,1.33);
 const h0=h.tall?(auto?482:625):h.square?741:763;
 const origin=h.tall?(auto?242:369):h.square?418:433;
 const m=plane(h,h.W/2,origin,Math.min(h.W/(h.tall?688:h.square?1010:1340),h0/(h.tall?630:620)));
 m.w=h.W/m.k;m.ht=h0/m.k;h.m=m;h.speaker=auto;
 h.capPos=h.tall?(auto?.534:.708):h.square?.86:.87;
 return m
}
function partCaption(h){
 const hh=h.tall?Math.min(.81,h.ratio*1.28):h.square?.845:.895;
 return {style:'card',color:'#FFFEFB',strokeColor:'#0B1223',bgColor:'#0A101A',weight:800,scale:hh,
  y:h.capPos,maxWidth:h.tall?.91:.816,bgOpacity:.79,bgRadius:.035,bgPad:.42,strokeWidth:0,shadowBlur:.015,shadowY:.014}
}
// 只突出有含义的量。先匹配完整单位，不把「一个」「一次」这类短语当作数据。
// 数字可用中英文、正负号和小数点。避免从型号、时间码和跨分句的片段里拆数。
const quantity=/(?:第|大约|约|近|负|正|[+−-])?(?:百分之)?(?:\d+(?:[.,]\d+)*|[零〇一二三四五六七八九十两百千万亿]{1,14}(?:点[零〇一二三四五六七八九]+)?|半)(?:[ \t]?(?:(?:分半钟?|个?半(?:小时|月|世纪|工作日)|(?:分钟|小时|秒钟|秒|年|天|米)半)|(?:分(?:[零〇一二三四五六七八九十两]+|\d{1,2})秒)|(?:个)?(?:像素点|像素|帧率|小时|月|百分点|镜头|片段|图层|节点|轨道|关键帧|音节|步骤|字符|字节|样本|文件|工作日)|(?:亿|万|千|百)?(?:公斤|毫升|公里每小时|米每秒|厘米|毫米|分钟|毫秒|微秒|秒钟|秒|帧|分贝|天|年|周|岁|万元|元|美元|人次|人|倍|张|页|条轨道|个字|字|首歌|公里|度|米|克|吨|升|赫兹|千赫兹|千瓦|瓦|折|成|%|％|°)|亿|万|分(?!比|之|镜|开|屏|层|钟|辨|割|享|为|清|别|类|布|解|散|析|段|成|组)|次(?!数)|(?:pixels?|frames?|hours?|minutes?|milliseconds?|seconds?|years?|times|percent|dollars?|fps|dpi|px|msec|ms|secs?|mins?|[kmGT]?Hz|db(?:fs|tp)?|LUFS|[KMGT]?B|km|cm|mm|kg|s)(?![a-z])))?/gi;
function exact(s,d=0){
 const text=String(s||'');
 quantity.lastIndex=0;
 let m;
 while((m=quantity.exec(text))){
  const a=m.index,b=a+m[0].length,v=m[0],left=text.slice(Math.max(0,a-4),a),right=text.slice(b,b+4);
  if(/^(?:百|千|万|亿)分$/.test(v))continue;
  if((v==='千万'||v==='万一')&&/^(?:别|不|要|记|注意|小心|不要|还|有)/.test(right))continue;
  if(/^[零〇一二三四五六七八九十两百千万亿半点]+$/.test(v)&&!/^[零〇一二三四五六七八九十两百千万亿]+[万亿]$/.test(v))continue;
  if(/^(?:第|约|近|正|负|大约|[+−-])[零〇一二三四五六七八九十两百千万亿半点\d.]+$/.test(v))continue;
  if(/^(?:第)?[一1](?:次|张|人|镜头|个镜头|个片段|个字|字|页|分|天|年|周|成)$/.test(v))continue;
  if(/^(?:这|那|每|同|任意|最后|下|上)$/.test(left)&&/^[一1](?:帧|秒|次|个)/.test(v))continue;
  if(/^第/.test(v)&&!/(帧|秒|张|页|分钟|天|个字|年|次|位|个镜头)$/.test(v))continue;
  if(/^(?:第)?\d+(?:[.,]\d+)*$/.test(v)){
   if(/[a-z\d.:：/]/i.test(left.slice(-1))||/^[a-z个项次章节步号种片元组位行台段幅颗部块套张遍类版点\d/:：]/i.test(right)||/^[.,]\d/.test(right))continue
  }
  if(/[a-z\d]$/i.test(left)&&/^\d/.test(v))continue;
  if(/^个/.test(right)&&!/(?:万|亿)$/.test(v)||/^(?:第)?[一两二三四五六七八九十]+字$/.test(v)&&/^[幕体号]/.test(right))continue;
  if(v.length>22||widthOf(v)>13)continue;
  if(d--===0)return v
 }
 return ''
}
function safe(s,k=46){return Array.from(String(s||'').replace(/[<>{}|\u0000-\u001f]/g,' ').replace(/\s+/g,' ').trim()).slice(0,k).join('')}
const widthOf=s=>[...s].reduce((c,x)=>c+(/[a-zA-Z0-9]/.test(x)?.57:/[^\x00-\x7f]/.test(x)?1:.32),0);
function localText(s,n=8){
 const v=safe(s).replace(/^[\s，。、“”！？,.!?]+|[\s，。、“”！？,.!?]+$/g,'');
 if(!v)return '';
 if(!/[\u3400-\u9fff]/.test(v))return v.split(/\s+/).slice(0,Math.max(1,Math.min(4,Math.round(n/2)))).join(' ').slice(0,Math.max(12,n*2+3));
 return [...v].slice(0,n).join('')
}
function linesOf(s,n=5){
 if(widthOf(s)<=n+.46)return [s];
 const en=!/[\u3400-\u9fff]/.test(s),a=en?s.split(' '):[...s];let m=Math.ceil(a.length/2);
 // 中文优先在停顿处分行，不把助词、数量单位与英语单词截开。
 if(!en){
  const split=s.match(/^(.{1,8}?)[，、：；,;:]\s*(.{1,8})$/u);
  if(split&&Math.max(widthOf(split[1]),widthOf(split[2]))<=n+1.2)return [split[1],split[2]];
  if(widthOf(s)<=n+1.04)return [s];
  let best=Infinity;
  for(let i=1;i<a.length;i++){
   const l=a.slice(0,i).join(''),r=a.slice(i).join(''),ll=widthOf(l),rr=widthOf(r);
   let rank=Math.abs(ll-rr)+Math.max(0,Math.max(ll,rr)-n)*.9;
   if(a.length>3&&(i<2||a.length-i<2))rank+=9;
   if(/^[了着过吗呢吧的们，、。：！？…]/u.test(r)||/[把让从将与和在第这那每]$/u.test(l))rank+=3.1;
   if(/[a-z\d]$/i.test(l)&&/^[a-z\d]/i.test(r))rank+=10;
   if(/[零一二三四五六七八九十百千万两\d]$/u.test(l)&&/^(?:秒|帧|分|个|次|倍|天|元|年|月|万|％|%|像素|点|毫秒)/u.test(r))rank+=7;
   if(/个$/u.test(l)&&/^(?:像素|片段|镜头|字|图层|小时|月)/u.test(r))rank+=9;
   if(rank<best){m=i;best=rank}
  }
 }
 if(en&&a.length>2)for(let i=1;i<a.length;i++)if(Math.abs(a.slice(0,i).join(' ').length-s.length*.5)<Math.abs(a.slice(0,m).join(' ').length-s.length*.5))m=i;
 if(a.length<2)return[s];
 return [a.slice(0,m).join(en?' ':''),a.slice(m).join(en?' ':'')]
}
function itemText(p,word,fallback){
 const w=safe(word,28).replace(/[，。！？、!?,.;]+$/g,'')
 return w&&p.text.toLowerCase().includes(w.toLowerCase())?w:fallback
}
