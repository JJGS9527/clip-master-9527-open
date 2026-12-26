// 分句时钟按字稿边界寻找动作切点。没有固定片长或逐镜镜号。
let transcript=[],shots=[],rests=Object.create(null)
const sceneLead=/^(?:接下来|首先|第[一二三四五六七八九十\d]+(?:章|步|节|个问题)|最后|下一步|那怎么|再来看|为什么|注意看|先来看|first\b|next\b|finally\b|now\b|but\b)/i
// 章号只消费一次。标题出现在停顿时，下一句仍可正常演示，不再放一张相同的章卡。
const leadChapter=/^(?:(?:接下来|下面|现在|我们|今天|正式|进入|来到|开始|讲到|继续|开始讲)[，,：:\s]*){0,3}(?:第\s*([零〇一二三四五六七八九十百两\d]{1,3})\s*[章课节篇](?!的|里|中|说过|提过|讲过|已经|提到|我们讲过|课后)|(?:chapter|lesson|part)\s+(\d{1,3})\b)/i;
const leadStep=/^(?:(?:接下来|下面|现在|我们|今天)[，,：:\s]*){0,2}(?:第\s*[零一二三四五六七八九十百两\d]{1,3}\s*步(?!的|里|中)|首先[，,：:\s]|最后[，,：:\s]|(?:step\s+\d+|first|finally)\b)/i;
function chapterPause(gap,s){
 if(gap<1.32||gap>=5.3)return false;
 if(leadChapter.test(s)||leadStep.test(s))return true;
 if(/^(?:请|可以|要|去|直接|我们|咱们|现在|想了解|想知道|想看|回到|先|只想|如果|还记得|准备|再看|跳转|看看|就|下面|接下来|看|要看|你|再).{0,14}第[一二三四五六七八九十百两\d]{1,3}[章节课篇]/.test(s)||/^(?:turn to|go to|return to|see|skip to|review|refer to|back to)\b/i.test(s))return false;
 return gap>=2.2&&!/^(?:刚才|还记得|回顾|回到|跳到|比如说|也就是|或者|也就是说|所以说|and\b|or\b)/i.test(s)
}
function ordinalIndex(key){
 if(!key)return 0;
 if(/^\d+$/.test(key))return +key;
 const digit=x=>Math.max(0,'零一二三四五六七八九'.indexOf(x==='两'?'二':x));
 let n=0,u=0;
 for(const c of key){
  if(c==='百'||c==='十'){n+=(u||1)*(c==='百'?100:10);u=0}
  else u=u*10+digit(c)
 }
 return n+u
}
function chapterTitle(full,next,prev){
 const clean=s=>s.replace(leadChapter,'').replace(leadStep,'').replace(/^[、，,。:：—.·\s]+/,'').replace(/^(?:接下来|下面|然后|再来|注意看|现在|今天|首先|最后|和我一起|我们一起来|我们一起|我给你看|我会|我想|我来|咱们|我们|你看一遍|先来看|来看看|跟我一起|大家看|一起|咱俩|首先)(?:[、，,:：\s]*)/,'').trim();
 const words=clean(full).replace(/^(?:和我一起|我们一起|咱们一起|跟我一起|你看一遍)/,'');
 if(!/[\u3400-\u9fff]/.test(full))return (words&&widthOf(words)<=17?words:englishExcerpt(words||next,{},prev)[0]||words||full);
 let ranked=[],serial=0;
 const add=(x,score)=>{
  const v=clean(x).trim();
  if(widthOf(v)>13.5||v.length<2||/^(?:放大|拿出|下一个|今天|接着|然后|下面|这里|最后|大家好|等一下|第二个|首先|我们|看一遍|先来|这次|最后一步|准备好了|这一次|(?:我)?先不说话|下一步|接下来|[一二三四五六七八九十\d]+秒)$/.test(v)||/[的把将从让和与在看这给个张说]$/.test(v))return;
  if(/^(?:我会|我们就|你得|我想|很多人|如果|还有|这么|你就|我先|你会|有人|咱们|你要)/.test(v))score-=3;
  if(/^(?:听|看|先看|做|用|检查|校对|按|改|读|打开|把|写|让|画|从|找|换|录|导|开始|处理|再看)/.test(v))score+=.86;
  if(/(?:出来|起来了|以后|之后|的时候|一下子)$/.test(v))score-=2.3;
  if(widthOf(v)>10)score-=1.8;
  ranked.push({v,score:score-serial++*.002})
 };
 for(const [i,s] of [words,clean(next)].entries()){
  for(const part of s.split(/[，。！？!?,；：:\s]+/)){
   if(!part)continue;
   const base=i?1.8:4.8;
   add(part,base);
   const short=part.replace(/^.*?(?:第一次让|用上|举例来说|主要讲|学习如何|来讲讲|一起来|来说说|学会|可以用|让我们|怎么做|怎样做|我们要|来看一下|比如说|我们来|先说说|来看看|来试试|第一步是)/,'');
   if(short!==part)add(short,base+.6);
   const topic=part.match(/人工智能|时间线|剪辑点|剪辑风格|素材库|开场白|录音|原声|分镜表|分镜|演示|节奏|灯光|色彩|视差|画面|构图|修改|入点|配音|剪辑|字幕|运镜|声音|导出|表格|文件夹|人声|脚本|标记|口误|关键帧|[A-Za-z][\w.-]{1,16}/);
   if(topic)add(topic[0],base-1.7)
  }
 }
 if(ranked.length)return ranked.sort((a,b)=>b.score-a.score)[0].v;
 const fallback=(words||clean(next)||full).split(/[。！？!?,，；：:\s]+/).find(q=>q.length>=2);
 return fallback&&widthOf(fallback)<=16?fallback:''
}

function clockedEdges(start,end,fps,transcript,mean,cap){
 const fr=n=>Math.round(fps*n);
 if(end-start<fr(2.3)||transcript.length>3300||mean>6.5)return null;
 const marks=new Map([[start,0],[end,0]]),force=[start],rest=Object.create(null);
 const patterns=[reTrain,reLand,reBrand,reDrink,reShelf,reWave,reNote,reEdit,reReview];
 function topic(s){
  if(transcript.length>200){
   if(/时间线|关键帧|播放|原片|屏幕|剪辑|镜头|操作|勾选/.test(s))return 1;
   if(/声音|原声|录音|剪掉|粗剪|波形|口误|听/.test(s))return 2;
   if(/分镜|脚本|字幕|文案|写|对话/.test(s))return 4;
   if(/远山|近景|风景|视差|山脊/.test(s))return 8;
   if(/文件夹|目录|工程|素材库/.test(s))return 16;
   if(/对比|审片|修改|位置/.test(s))return 32;
   return 0;
  }
  let v=0;for(let k=0;k<patterns.length;k++)if(patterns[k].test(s))v|=1<<k;
  return v
 }
 let prevTopic=0;
 for(let i=0;i<transcript.length;i++){
  const cur=transcript[i],prev=transcript[i-1],s=cur.text,t=cur.start;
  const gap=(t-(prev?prev.end:start))/fps;
  const now=topic(s);
  if(t<=start){prevTopic=now;continue}
  const last=prev?prev.text:'',english=!!s&&!/[\u3400-\u9fff]/.test(s)&&/[a-z]/i.test(s);
  let weight=.17-Math.min(.66,Math.max(0,gap)*1.26);
  if(/[。？!！?.]$/.test(last))weight-=english?1.24:.6;
  else if(english)weight+=/[,;:]$/.test(last)?.12:.81;
  if(english&&/^if\b/i.test(s))weight-=.5;
  if(/^(换你|现在换你|轮到你|我们下|再见|这[一]?节课|接下来介绍|大家好|直接进入|我们先|让我先|接着看|换成)/.test(s))weight-=1.29;
  if(/^(先别|然后再)?(急着)?剪/.test(s))weight-=.53;
  if(sceneLead.test(s)||/^(?:现在换|最后|这节|如果你|这时|好，|比如|闭上|再看|试试|讲|注意|接着|还可以|那么|接下来|第三|我先|先别|轮到)/.test(s))weight-=.79;
  if(/^(?:就|又|让它|和|还有|上面|下面的|跟着|一样|这一点|或者|起来|and |or |aren't |that |who |out |which |what )/i.test(s))weight+=.62;
  if(/^(?:上面的|下面的|其中的|随着|接着就|跟着|这个过程|水花|涟漪|同时|那一声|录下|听完|还是|也是)/.test(s)&&gap<.76)weight+=1.67;
  if(/^(?:它|它的|它们|接下来|你们|让它|先|就从|再听)/.test(s)&&end-t<fr(4.2))weight+=1.32;
  if(/^(?:(?:商品|产品|这辆|这段|一个).+的)?(?:试试|打开|选择|录下|动手|找个)/.test(s)&&end-t<fr(5.2))weight+=1.6;
  if(prev&&now&&prevTopic)weight+=prevTopic&now?.405:-.515;
  if(/^(讲|说到|演示|当我说|比如).{0,7}(声音|录音|动作|画面|对齐|剪辑|时间线|旁白)/.test(s))weight-=.74;
  if(/(声音|动作|听见|发生|位置|反应|哪里|瞬间).{0,5}(对齐|联系|一起|如何|同时|的点|时刻)/.test(last))weight+=1.48;
  if(!english&&/^先别|^之前|^再听|^下一句/.test(s))weight-=.41;
  if(prev&&prevTopic===now&&now>0&&/^[辆颗块台个辆]/.test(s))weight+=.4;
  if(prev&&now&&prevTopic&&!(prevTopic&now)&&/^(讲|比如|先听|打开|接着|现在|试试|看这|最后)/.test(s))weight-=.589;
  if(leadChapter.test(s))weight-=3.2;
  marks.set(t,weight);
  if(prev&&chapterPause(gap,s)&&prev.end-force.at(-1)>fr(1.3)&&end-t>fr(1.28)&&force.length<=43&&mean<6){
   force.push(prev.end,t);marks.set(prev.end,0);rest[prev.end]={next:t,text:s}
  }
  prevTopic=now
 }
 force.push(end);
 const stamps=[...marks.keys()].filter(t=>t>=start&&t<=end).sort((a,b)=>a-b);
 const choice=[start];
 for(let k=0;k<force.length-1;k++){
  let a=force[k],b=force[k+1];
  if(rest[a]){choice.push(b);continue}
  const points=[a],maxLen=fr(12),fill=t=>{
   let d=t-points.at(-1);
   while(d>maxLen){let next=points.at(-1)+Math.round(d/Math.ceil(d/fr(mean)));points.push(next);marks.set(next,.82);d=t-next}
   points.push(t);
  };
  for(const t of stamps)if(t>a&&t<b)fill(t);
  fill(b);
  const cost=[0],parent=[0],sz=points.length;
  for(let i=1;i<sz;i++){
   const to=points[i];let value=1e8,q=-1;
   for(let j=i-1;j>=0&&j>=i-41;j--){
    const d=to-points[j],duration=d/fps;
    if(d>maxLen)break;
    if(duration<1.34&&!(j===0&&i===sz-1))continue;
    let rate=(duration-mean)/mean;
    let v=cost[j]+.92+rate*rate*4.72+(duration<1.86?.19:0)+(to===b?0:marks.get(to));
    if(v<value){value=v;q=j}
   }
   cost.push(value);parent.push(q)
  }
  let i=sz-1;const seq=[];
  while(i>0){seq.push(points[i]);i=parent[i]}
  if(i<0)return null;
  choice.push(...seq.reverse())
 }
 if(choice.length>cap+1)return null;
 rests=rest;
 return choice
}

function divide({start,end,fps,cues}){
 transcript=cues.filter(x=>x.start<end&&x.end>start).map(c=>({start:Math.max(start,c.start),end:Math.min(end,c.end),text:safe(c.text,116)}));
 const cap=pack.rules.maxShots,span=end-start,limit=Math.floor(12*fps);
 if(span>limit*cap)throw Error('本段过长，请按章节拆分到每段不超过五十分钟')
 const mean=Math.max(3.32,span/(fps*192)),fr=x=>Math.round(x*fps);
 rests=Object.create(null);const choice=clockedEdges(start,end,fps,transcript,mean,cap);if(choice)return choice;
 const candidates=new Map([[end,0]]);
 let countPause=0;
 for(let i=0;i<transcript.length;i++){
  const t=transcript[i],p=transcript[i-1],gap=p?t.start-p.end:t.start-start;
  if(t.start>start){
   const bonus=(p&&/[。.!?？！]$/.test(p.text)?.43:0)+(sceneLead.test(t.text)?.7:0)+Math.min(gap/fps*2.15,.94);
   candidates.set(t.start,Math.max(0,bonus));
  }
  if(p&&chapterPause(gap/fps,t.text)&&p.end-start>=fr(1.25)&&countPause<22&&mean<6){
   candidates.set(p.end,2.9);rests[p.end]={next:t.start,text:t.text};countPause++;
  }
 }
 const points=[...candidates.keys()].sort((a,b)=>a-b),result=[start]
 let at=start,pi=0;
 while(at<end){
  const remain=end-at,slots=cap-result.length+1;
  const floor=Math.max(at+1,end-(slots-1)*limit),ceil=Math.min(at+limit,end)
  if(slots===1||remain<=limit&&remain<fr(mean*1.35)){result.push(end);break}
  const wait=rests[at],duration=wait?(wait.next-at)/fps:Math.max(mean,remain/Math.max(1,slots-14)/fps);
  let best=-1,rank=-1e9;
  while(pi<points.length&&points[pi]<=at)pi++;
  if(wait&&wait.next>=floor&&wait.next<=ceil){best=wait.next}
  else for(let k=pi;k<points.length&&points[k]<=ceil;k++){
   let b=points[k],len=(b-at)/fps;
   if(b<floor||(len<Math.min(1.7,mean*.49)&&b!==end)||(b<end&&(end-b)<fr(1.15)))continue;
   if(len>duration*1.84&&len>5.8&&b!==end)break;
   const weight=candidates.get(b)-Math.abs(len-duration)*.94-(b===end?.4:0)-(rests[b]?0:Math.max(0,len-duration-.9)*.25);
   if(weight>rank){best=b;rank=weight}
  }
  if(best<=at)best=bounded(at+fr(duration),floor,ceil);
  if(best<end&&end-best<fr(.6)&&end<=ceil)best=end;
  if(best<=at)throw Error('无法建立分句切点')
  result.push(best);at=best;
 }
 return result
}
const reTrain=/火车|列车|车头|车轮|轮子|轮心|上桥|桥头|车厢|铁轨|过桥|辐条|早班车|\b(train|railway|locomotive|railroad|steam engine)\b/i;
const reLand=/视差|分层|远山|近景|近处|天空|山脊|窗外|推近|景深|平移|取景|视野|风景|画纸|构图|运镜|树|前景|\b(parallax|foreground|landscapes?|mountains?|trees?)\b/i;
const reDrink=/咖啡|冰块|冰水|冰饮|杯子|水花|液面|杯中|水面|饮料|热茶|奶茶|\b(cups?|coffee|tea|glass|drink|ice|water)\b/i;
const reBrand=/商品|产品|衣服|上衣|卫衣|穿搭|服装|服饰|品牌|运动衫|销售|消费者|产品图|\b(customer|clothing|brands?|products?|hoodie|collecti(on|ons)|wear|shirts?|sportswear|consumer|sell|niche)\b/i
const reSpeech=/对话|聊天|问答|回复|问我|回答|提问|朋友|家人|反馈|他问|他说|她说|观点|\b(friends?|family|say|ask|opinion|likes?|dislike|yes|no|answer)\b/i
const reWave=/波形|口误|原声|音轨|回听|声音|旁白|配音|声量|音量|音效|音乐|节拍|静音|人声|犹豫|气口|停顿|口播|听见|听到|说了两次|起了.{0,3}次头|没说完|犹豫|录音|剪到|每一刀|切掉|\b(voice|sound|music|hear|vocal|audio|listen)\b/i
const reShelf=/文件夹|素材目录|目录结构|素材表|原始文件|归档|素材库|文件名|存档|拷贝|文件路径|换电脑|路径|导入|存放|\b(asset|library|folders?|directory|files?|import|package)\b/i
const reReview=/圈[出住起]|标记|修改意见|批注|审片|画一个框|标出来|重看|遮挡|改[字的]|盖住|对准|位置不对|修正|回退|验一下|截出来|\b(annotation|review|check|spot|fix)\b/i
const reEdit=/时间线|轨道|剪掉|剪出|粗剪|剪辑点|剪一刀|播放头|播放器|滚动|选中|快捷键|原片|参数|预览|工作区|操作界面|软件|拖动|字幕|剪辑软件|输出|渲染|导出|逐帧|勾选|勾上|预演|点开|取消选择|打开工程|新工程|暂停|\b(timeline|playhead|editor|software|preview|subtitle|render|export|trim)\b/i
const reNote=/文档|括号|手册|转录|指令|规则|提示词|要求|脚本|步骤|分镜|说明文件|写一列|转录|逐字稿|转写|写下|记下|一张纸|记问题|文案|笔记|记录|写进|设计稿|草图|画纸|稿子|\b(prompt|document|script|paper|write|sketch|designs?|draft|coding)\b/i
const reCompare=/两个版本|两种|两张|前后|另一[张边版]|左边[是和]|一边|右边[是我]|比较|对照|对比|差别|区别|改好以后|\b(versus|compared?|contrast|difference|before and after)\b/i
const tools=/\b(?:AI|GSmotion|Vibe Motion|Vibe Coding|[Cc]odex|Claude(?: Code)?|Remotion|ffmpeg|AGENTS\.md|GitHub|Blender)\b/i
const shortConcept=/时间线|剪辑点|字幕|节奏|视差|动效|原片|片名|剪辑高手|人工智能|配音|录音|口误|换画面|讲解|原声|声音|画面|改稿|教程|关键帧|动画|故事|摄影机|观众|审片|口播|构图|焦点|轨道|音乐|修改|瞬间|慢放|动作|素材|脚本|分镜|参数|文件|演示|封面|画幅|流程|想法|节拍|眼睛|入点|工作|经验|旅行|旅程|出发|车速/;
function englishExcerpt(text,row,prev){
 const stop=/^(?:do|does|give|did|go|have|make|first|let|find|get|out|put|are|is|am|was|it|i|your|you|he|she|of|for|his|my|this|that|than|a|as|the|and|in|on|there|here|to|more|sure|just|nothing|they|them|we|it's|don't|doesn't|can't|could|be|would|should|where|when|which|will|then|with|these|those|because|again|some|really|about|into|try|think|need|start|so|how|what|probably|why|hard|say|their|might|want|has|going|maybe|from|every|anything|something|not|have|why|back|fine|over|can|at|but|like|very|else|through|if|any|up|our|too|all|or|us|no|yes|used|unless|by|now|thats|that's|wants|its|who|you're|often|always|you'll|shouldn't|other|most|also|must|still|him|her|himself|ourselves|them|even|had|aren't|they're|such|kind|keep|shit|fucking|fuck|who's)$/i;
 const terms=[];
 const put=(s,value)=>{
  s=safe(s,36).trim().replace(/[.,!?;:]+$/,'');
  if(!s||s.length<3||s.length>22||widthOf(s)>11.8||!text.toLowerCase().includes(s.toLowerCase())||stop.test(s))return;
  const words=s.split(/\s+/g);if(words.length>3||words.some(t=>/^(shit|fuck|fucking|what|out|very|could|you're|if|that|your|the|would|you|also|so|i|way|thing|it|make|are|is|how|something|really|more|if|they|me|we|their|going|being|should|to|even|my|get|as|a|because|just|in|on|about|like|them|was|and|no|aren't|got)$/i.test(t))||stop.test(words.at(-1)))return;
  let points=value-((s.toLowerCase()===String(prev).toLowerCase())?5:0);
  if(words.length===1&&/^(person|people|another|said|someone|likely|stuff|specific|matter|matters|yourself|everything|everybody|going|simple|ready|others|four|three|real|right|able|question|having|mean|use|much|actually|lot|sure|saying)$/i.test(s))points-=2.4;
  terms.push({s,points})
 };
 put(row.headline,6.1);put(row.detail,4.39);put(row.object,4.5);
 const all=text.match(/[a-z][a-z0-9'-]{1,}/ig)||[];
 for(let i=0;i<all.length;i++){
  const t=all[i];if(stop.test(t))continue;
  put(t,2.2+.17*Math.min(t.length,11)-i*.037);
  const prev=all[i-1];
  if(prev&&!stop.test(prev)&&!/^(is|go|make|think|find|know|simple|try|see|start|one|likely|stuff|shame|more|good|four|three|matter|people|write|even|much|some|ask|always|longer)$/i.test(prev))put(prev+' '+t,5.44-i*.054)
 }
 terms.sort((a,b)=>b.points-a.points);
 let a=terms[0]?.s||'',b='';
 if(a)b=terms.find(t=>t.points>2.61&&!t.s.toLowerCase().includes(a.toLowerCase())&&!a.toLowerCase().includes(t.s.toLowerCase()))?.s||'';
 return [a,b]
}
// 只取同一句里可以独立读出的词。跨字幕的空格和半个单位都不进入题名。
function wholePhrase(v,t){
 if(!v||/[\u3400-\u9fff]\s+[\u3400-\u9fff]/.test(v))return false;
 if(/^(?:一[个张转]|一段|那个|这下|你看|我们先|拿这个|一旦我说|这中间|已经|可能|剩下的|只留|第一遍|我说|他说|她说|朋友说|那个时候|还是|听到|听了|你以为|有些|它们|它是|那就是|会有|[一二三四五六七八九十\d]+个)$/.test(v))return false;
 if(/(?:[把让将和与给跟在从到对还]|[一二三四五六七八九十百千万两\d]+个|时候的|第一遍的|了这|这[一二两]个|我想|就是说|一模)$/.test(v)&&!/(听到|看到|找到|说到|迟到|收到|碰到|注意到|买到|等到|看不到|刚好|对不对|不对|现在|存在|对齐|回到)$/.test(v))return false;
 const j=t.indexOf(v),rest=j>=0?t.slice(j+v.length):'';
 if(j>=0&&/(?:[零一二三四五六七八九十百千万两\d]+|[零一二三四五六七八九十百千万两\d]+个)$/.test(v)&&/^(?:个|秒|帧|像素|分钟|小时|倍|天|％|%|万|亿|元|毫秒)/.test(rest))return false;
 if(/[的或、，：]$/.test(v)&&rest&&!/^[。！？，\s]/.test(rest))return false;
 return true
}
function cleanExcerpt(t){
 const s=t.split(/[,，。？?!！、：\s]+/).filter(x=>x.length>1);
 for(const x of s){
  const q=x.replace(/^(?:那么|那就|最开始|这一次|如果你|例如|你可以|我会|我们可以|我们|需要|你看|让它|接下来|首先|这次|比如说|请|给你看|现在|一下|你再|你们|我给你看|我想要|我想|这时候|比如|就是|一共|先别|我把)+/,'');
  if(q.length>=2&&widthOf(q)<=10&&wholePhrase(q,t))return q
 }
 const amount=exact(t);
 if(amount&&widthOf(amount)<=10)return amount;
 return s.find(x=>widthOf(x)<=10&&wholePhrase(x,t))||''
}
function headline(t,row,previous){
 const text=safe(t,155),en=!/[\u3400-\u9fff]/.test(text),refs=[row.headline,row.detail,row.object,row.beat].map(v=>safe(v,22)).filter(v=>v.length>1&&widthOf(v)<=10&&text.toLowerCase().includes(v.toLowerCase())&&!/^(这个|那个|我们|这些|比如|你们|就是|这里|然后|这个时候|really|you|your|this|that|and|the|they|one|it|them|something|kind of|very)$/i.test(v));
 const phrases=text.split(/[，。？！!?,；：、]|\s+|(?:\s+(?:and|but|or)\s+)/i).map(s=>s.trim()).filter(q=>q.length>1);
 if(en){
  const pair=englishExcerpt(text,row,previous);
  if(pair[0])return pair
 }
 if(!en){
  const m=text.match(shortConcept); if(m)refs.push(m[0]);
  const propToken=text.match(/火车|车轮|桥头|咖啡|液面|冰块|水花|早班车|原声|片名|远山|近景|视差|音效|按帧|上桥|重音|口误|犹豫|时间线|预演|分镜|素材库|灯光|输入|文件夹|对齐|审片|录音|操作|观点|画面|镜头|效果|平移|移开|教程|剪辑/);
  if(propToken)refs.push(propToken[0]);
  const tag=text.match(tools);if(tag)refs.push(tag[0]);
  const alt=phrases.map(q=>q.replace(/^(比如说|这个时候|等一会儿|接下来|首先|我们|如果|或者|我会|你看|我把|然后|那就|这时|其实|不过|就是|可以|因为|所以|一下|你要|你想|比如|需要|注意|一个|现在|再来|打开|给你|下面|让它|\s)+/g,'').trim()).filter(q=>q.length>1&&widthOf(q)<=10);
  refs.push(...alt)
 }else{
  const tokens=text.match(/[A-Za-z][\w'-]+/g)||[];
  const nouns=tokens.filter(t=>!/^(the|that|this|they|there|we|let|go|are|am|and|or|who|for|your|from|you|just|than|about|have|then|would|was|has|our|it's|something|going|gonna|say|thing|what|like|very|will|should|but|can|make|with|shit|fucking|they're|they|don't|matter|need|does|out|more|is|in|to|do|so|had|not)$/i.test(t))
  refs.push(...nouns.sort((a,b)=>b.length-a.length))
 }
 const uniq=[...new Set(refs.map(x=>safe(x,24).replace(/[。！？!?,、，.；：]+$/g,'')).filter(x=>x&&!/^(无|没有|none|null|n\/a|那个|这个|把|有|你|我|给|所以|先|让|刚才|那里|我们|咱们|一下|应该|你看|可以|大家|然后|最后|我先|从|是|上|下|把它|里面|没有了|先别|的时候|一段话里|这一遍|以后|时候|只要|一起来|这次|其实|现在|我会|看这|第一|怎么|的|这两|这|第[一二三四五六七八九十]步)$/i.test(x)))];
 const readable=en?uniq:uniq.filter(x=>wholePhrase(x,text));
 let key=readable.find(x=>x!==previous)||readable[0]||(!en&&cleanExcerpt(text))||localText(text,en?7:8)||'…'
 if(key.length>18||widthOf(key)>10)key=localText(key,8)
 const second=readable.find(v=>v!==key&&!key.includes(v)&&!v.includes(key)&&v!==previous&&widthOf(v)<=8)||''
 return [key,second]
}
function beatMoment(c,row){
 // 在当前分句里找触发词，先按停连定位，再按词在分句中的位置估时
 const s=c.rows,t=s.map(a=>a.text).join(' '),anchor=itemText({text:t},row.beat,'')||c.head
 let cue=s.find(v=>v.text.toLowerCase().includes(anchor.toLowerCase()))
 if(!cue)return .31;
 const at=cue.text.toLowerCase().indexOf(anchor.toLowerCase()),u=Math.max(0,at)/Math.max(1,cue.text.length)
 return bounded((cue.start-c.start+u*(cue.end-cue.start))/(c.end-c.start),.105,.72)
}
function strikeMoment(p,regex,normal){
 for(const row of p.rows){
  const item=row.text.match(regex);
  if(!item)continue;
  const angle=(item.index+.28)/Math.max(1,row.text.length);
  return bounded((row.start-p.start+(row.end-row.start)*angle)/(p.end-p.start),.126,.758)
 }
 return normal
}


let planUntil;
function prepare(cm){
 const auto=cm.mode==='auto'&&cm.hostRatio>0;
 const ratio=cm.ratio,tall=ratio<.82;let chapter=0,inh=0,lastGuide=-2,streak=0,cursor=0;
 shots=[];
 planUntil=function(index){
 for(let i=shots.length;i<cuts.length&&i<=index;i++){
  const cut=cuts[i],a=cut.start,b=cut.end,prev=shots[i-1],row=decisions[i]||{},reserve=rests[a]&&rests[a].next===b,src=reserve?rests[a].text:cut.text;
  const text=safe(src,280),en=!/[\u3400-\u9fff]/.test(text);
  let [head,extra]=headline(text, reserve?{}:row,prev&&prev.head)
  while(cursor<transcript.length&&transcript[cursor].start<a)cursor++;
  const first=cursor;while(cursor<transcript.length&&transcript[cursor].start<b)cursor++;
  const rows=transcript.slice(first,cursor);
  const ordinal=leadChapter.exec(text),announced=!!ordinal&&!(prev&&prev.code==='act'&&prev.end===a&&prev.reserved);
  let section='';
  if(reserve||announced){
   const title=reserve?transcript[cursor]?.text:rows[0]?.text;
   const after=transcript[(reserve?cursor:first)+1];
   section=chapterTitle(title||text,after&&after.start-(reserve?b:a)<cm.fps*4.8?after.text:'',prev?.head);
   if(section){head=section;extra=''}
  }
  const p={reserved:!!reserve,start:a,end:b,focus:head,head,extra,rows,text,en,seed:noiseSeed(text+' '+a),kind:row.kind||'show',action:row.action||'reveal',present:'art',code:'cover',subject:'',chapter:0,guide:false}
  p.at=beatMoment(p,row);
  p.number=exact(text);
  p.ref=!!reLand.test(text);p.negative=/没有|不能|还没|不对|别|不要|错误|口误|打滑|慢了|失败|出错|卡住|偏了|错开|\b(no|not|never|don't|can't|isn't|wrong|mistake)\b/i.test(text);
  let code='';
  const last=i===cuts.length-1||i===cuts.length-2&&/下期|再见|下次见|换你|轮到|thanks|see you/i.test(text)
  const opening=!i, personal=/我觉得|我用|我会|我的|你有没有|我们可以|想想|为什么|你猜|我自己|想一想|你已经|你看到|个人|举个例子|\b(think|I |my |yourself|why|ever|personally)\b/i.test(text);
  if((reserve||announced)&&section){
   code='act';
  }else if(last&&cuts.length>2&&(/再见|下次|轮到你|换你了|现在换你|一起试|谢谢|结尾|下期|\b(see you|goodbye|thanks)\b/i.test(text)||row.kind==='close'))code='outro';
  else if(/时间线|剪辑点|勾上|勾选|预演|全演示动画/.test(text)&&!reReview.test(text)&&!reDrink.test(text)&&!reLand.test(text)&&!reNote.test(text))code='edit'
  else if(reReview.test(text)&&!reDrink.test(text)&&!reLand.test(text)&&!/口误|发音|起.+次头|没说完|犹豫|呼吸|没说清|第一遍|说了两次/.test(text))code='mark'
  else if(/\b(yes|no)\b/i.test(text)&&/say|says|said|ask|answer|feedback|opinion/i.test(text))code='chat'
  else if(/\b(?:draw(?:ing)? board|draw|drawing|drew|sketch|write|writing)\b/i.test(text)&&!reBrand.test(text))code='prompt'
  else if(/小窗|分屏|演示操作|真人(?:原声|口播)|讲观点/.test(text))code='desk'
  else if(reDrink.test(text))code='drink'
  else if(reBrand.test(text))code='collection'
  else if(reShelf.test(text))code='folder'
  else if(reTrain.test(text)&&!reWave.test(text)&&!reNote.test(text)&&!reCompare.test(text))code='travel'
  else if(reLand.test(text))code='land'
  else if(reCompare.test(text)||row.kind==='compare'&&p.extra)code='compare'
  else if(reNote.test(text))code='prompt'
  else if(reWave.test(text))code='mix'
  else if(reEdit.test(text))code='edit'
  else if(reTrain.test(text))code='travel'
  else if(reSpeech.test(text)||row.kind==='quote')code='chat'
  else if(p.number&&(row.kind==='number'||/[帧秒倍%％像年月日元度]|px|times|percent|users|分钟|分贝|千米|公里|[mgk]b|个(?:字|片段|图层|镜头|文件)|seconds?|hours?|years?|fps|pixels?|Hz|dB|LUFS/i.test(text)))code='data'
  else if((rows.length>=2&&/三件事|先.+再|首先|再来|目录|分成|第[一二三四五六七八九十]步|分开|流程|如下|分别|[、；]|\b(steps?|first|sequence|finally)\b/i.test(text)))code='steps';
  else if(prev&&['travel','land','drink','collection','edit','mix','mark'].includes(prev.code)&&/^(它|让它|然后|那一声|这一声|先把|这两|这时|再往|它们|再走|这个效果|那根|如果|你看|现在把|注意看|and then|it\b|they\b|if\b)/i.test(text)&&streak<2)code=prev.code
  else if(personal||row.kind==='opinion')code='desk'
  else code='cover'
  if(!reserve&&code!=='act'&&/^(?:如果你|所以|你看|你先|从|我)?[^\s]{0,12}(?:下期|再见|轮到你|现在换你|谢谢你)|\b(?:thank you|see you|goodbye)\b/i.test(text)&&i>=cuts.length-2)code='outro'
  if(code==='land'&&reTrain.test(text)&&!/(视差|远山|近景|天空|缩放|树|运镜)/.test(text))code='travel'
  const strong=/^(先看|看这|你看|这张)|片名|分屏|演示|位置|落在|压上|开进|过去|到桥|横坐标|具体|软件|[一二三四五六七八九十\d]+帧|左边|右边|选择|例子|输入|放大|修改|展开|碰到/.test(text)
  if(reserve&&!section){code='cover';p.head=cleanExcerpt(text)||prev?.head||p.head;p.extra=''}
  if(auto&&!reserve&&code!=='outro'&&code!=='act'){
   const host=opening||(code==='desk'&&!strong)||(!strong&&(row.kind==='opinion'||personal)&&inh>=1)||(!strong&&inh>=4&&!['land','drink','travel'].includes(code))
   if(host&&!(prev&&prev.code==='voice'&&streak>=2)){
    code='voice';p.present='full';inh=0
   }else if(['edit','mark','mix','prompt','folder','collection','steps','chat','data'].includes(code)){
    if(tall||!prev||prev.present!=='split'||inh<3)p.present='split';inh++;
   }else inh++;
  }
  if(!auto&&!reserve&&opening&&['edit','prompt','cover','desk','mix'].includes(code))code='cover'
  if(!reserve&&code!=='act'&&!auto&&/风格叫|用的风格|课题是|剪辑高手|今天.{0,5}讲|欢迎.{0,4}来到/.test(text))code='cover';
  if(prev&&prev.code===code&&streak>=2&&!['voice','act','outro'].includes(code)){
   if(code==='travel'&&/秒|距离|[帧秒像素]/.test(text))code=p.number?'data':'edit';
   else if(code==='land'&&/分层|视差|远山/.test(text))code='compare';
   else if(code==='collection')code='inspect';
   else if(code==='mark')code='prompt';
   else if(code==='mix')code='edit';
   else if(code==='chat')code='desk';
   else if(code==='folder')code='steps';
   else if(code==='drink')code='inspect';
   else if(code!=='travel')code=code==='cover'?'desk':'cover'
   if(['desk','cover','compare','inspect'].includes(code))p.present='art';
  }
  if(!auto&&code==='desk'&&prev&&prev.code==='desk')code='cover';
  if(!reserve&&code!=='act'&&/全演示动画|取消勾选|勾上|勾选.*动画/.test(text)){code='edit';p.present=auto?'split':'art'}
  if(!reserve&&code!=='act'&&!auto&&/(给你听|听听|示范|例子|再听|说话|录音|口误)/.test(text)&&/[嗯呃啊].{0,2}$/.test(text)){code='mix';p.present='art'}
  if(!reserve&&/\b(yes|no)\b/i.test(text)&&/\b(say|ask|response|answer|call|says)\b/i.test(text)&&!['voice','act','outro'].includes(code))code='chat';
  if(!reserve&&code==='edit'&&reWave.test(text)&&/口误|没说完|犹豫|起了.{0,3}次头|音轨|原声|录音|试听|口播|回听/.test(text)&&!/时间线|勾选|导入|预演/.test(text))code='mix';
  // 犹豫后的原句与重听仍在同一段声音上。示范结束后立即还给讲解画面。
  if(!reserve&&code!=='act'&&code!=='outro'&&prev&&!prev.reserved){
   const stammer=prev.code==='mix'&&/(?:^|[,，。！\s])(?:嗯+|呃+|额+|唔+|啊+)[，,。.！!？?\s]*$/.test(prev.text);
   const replay=/^(?:我们|来|你|大家|请|然后)?(?:再听|重听|回听|接着听|听听|重新听|只听)/.test(text)&&
      (prev.code==='mix'||prev.retake||/口误|换气|气口|犹豫|没说完|起了.{0,3}次头/.test(prev.text));
   const carry=prev.retake==='replay'&&prev.rows.length<=2&&prev.rows.at(-1)?.text.match(/(?:时候|等到|以后|然后|之前|这句|的话|遍|一遍|[，、])$/)&&
      !/^(?:接下来|现在|如果|不过|然后|第一|下面|最后|为什么|我们)/.test(text);
   const replayContext=(stammer||replay||carry)&&!(auto&&code==='voice');
   if(replayContext){
    code='mix';p.present=auto?'split':'art';p.retake=stammer?'take':replay?'replay':'tail'
   }
  }
  const noun=itemText(p,row.object,'')
  if(noun&&!/^(无|物体|角色|画面|人物|画框|视频|字幕|软件|数字|示例|观众|老师|镜头|人|文字|工程|素材|参数|编排|影像|声音|轮心|位置|句子|瞬间|时间|鼠标|原片|前景|节目|讲解员|标签|电脑|手机|步骤|发言|片名|图层|主角|手册|例子|动作|摄影师|作品|一个|朋友|意见|朋友们|系统|指令|我们|我|你|台词|按键|起点|过程|none|no|object|people|person|consumer|customer|product|friends?)$/i.test(noun)){
   p.subject=noun;
   const prop=objectType(noun)
   if(prop&&['cover','desk'].includes(code)&&!opening&&!/风格|真人|剪辑高手|剪辑软件|应用|勾选|操作|分屏|录音|时间线|演示/.test(text))code='inspect'
   // 常规风格只用包内图形。超出图形库的事物交给原话和讲解角色，不把未知实体画成通用图标。
   if(!prop&&code==='inspect'&&!objectType(text))code='desk'
  }
  if(code==='inspect'&&!p.subject)p.subject=p.head;
  if(code==='inspect'&&!objectType(p.subject)&&!objectType(p.text))code='desk';
  if(code==='act'){
   chapter=ordinalIndex(ordinal?.[1]||ordinal?.[2])||chapter+1;p.chapter=chapter;p.present='art';
   // 只给实际可见的章卡分配号码。
  }
  p.code=code;
  p.relation=row.action||'hold';p.variant=prev&&prev.code===code?prev.variant+1:0;
  p.guide=i-lastGuide>(cuts.length>140?2:1)&&/^(voice|prompt|folder|edit|mix|mark|steps|collection|outro|inspect|data|cover)$/.test(code)
  if(!reserve&&code!=='act'){
   // 专业术语优先。所有显示词仍须能在原话里找到。
   const byScene={edit:/全演示动画|预演编排|预演|勾选|剪辑点|时间线|成片|暂停|新工程|轨道|操作|导出|参数|窗口|工作区|播放器|软件/,travel:/早班车|小火车|火车|车轮|轮心|轮子|桥头|上桥|辐条|列车|车头|片名/,land:/视差|远山|景深|分层|近处的树|前景|近景|运镜|缩放/,drink:/冰块|落点|液面|水花|咖啡|杯子|奶茶|冰水/,mix:/口误|停顿|换气|犹豫|起了.{0,3}次头|没说完|重来|原声|试听|配音|声轨|音效|人声|声音|录音|每一刀|半个字/,mark:/圈起来|圈出|需要修改|片名|遮挡|修正|盖住|位置|标记/,prompt:/分镜|台词|逐字稿|录音|转录|脚本|稿子|说明文件|提示词|原话|检查|台本|字幕/,folder:/素材目录|素材库|文件夹|工程目录|路径|归档|导入/,outro:/轮到你了|轮到你|现在换你了|换你了|下次见|下期见|再见|谢谢/,desk:/真人口播|演示操作|观点|小窗|分屏/,cover:/风格|剪辑高手|真实|原片|图解/}
   const phrase=byScene[code]?.exec(text)?.[0];
   if(phrase&&(!p.head.includes(phrase)||widthOf(p.head)>6)&&(phrase!==prev?.head||p.head.length>8||p.head===prev?.head||code==='outro')){
    const last=p.head;p.head=phrase;
    if(p.extra.includes(phrase)||p.extra===phrase||!p.extra)p.extra=last!==phrase&&widthOf(last)<=7&&!last.includes(phrase)?last:''
   }
   if(p.extra&&p.head.includes(p.extra))p.extra='';
   if(code==='mix'&&/(?:段|条|播放|检查|原始|导入|听|准备|插入)录音/.test(text)){p.head=/原始录音/.test(text)?'原始录音':'录音';p.extra=''}
   if(code==='mix'&&/(?:剪掉|切掉|剪一刀|每一刀)/.test(text)){p.head=text.match(/每一刀|剪一刀|半个字|剪掉|切掉/)[0];p.extra=''}
   if(code==='edit'&&/时间线/.test(text)&&!/[剪切]辑点|勾选|动画/.test(text))p.head='时间线';
   if(code==='edit'&&/取消勾选/.test(text)){p.head='取消勾选';p.extra=''}
   if(code==='mix'&&/[嗯呃]$/.test(text)){p.head=text.split(' ').at(-1);p.extra=''}
   if(code==='cover'&&/剪辑高手/.test(text)){p.head='剪辑高手';p.extra=text.match(/口播|配音|教程|动效|字幕|片段/)?.[0]||''}
   if(p.en){
    const opinion=text.match(/\b(?:don['’]t|doesn['’]t|do not|does not|won['’]t|will not)\s+(?:like|agree|matter|work|fit)\b/i);
    const sign=text.match(/\b(?:say|said|says|answer|answered|tell)\s+(yes|no)\b/i);
    if(opinion&&/\b(?:like|agree|work)\b/i.test(opinion[0])){p.head=opinion[0];p.extra=''}
    if(sign){p.head=sign[1];p.extra=''}
    if(/[?]/.test(text)&&/\b(?:ask|say|said|says|tell)\b/i.test(text)&&/\b(?:fuck|shit|damn|crap)\b/i.test(text)){p.head='?';p.extra=''}
   }
   if(!p.en&&code==='prompt'&&/转录/.test(p.head))p.head='转录';
   if(!p.en&&code==='outro'&&p.head.length>4&&/换你了|轮到你/.test(p.head))p.head=p.head.replace(/^现在/,'');
   if(!p.en&&code==='mix'&&p.head.length>4&&/两次|两遍/.test(p.head))p.head=p.head.match(/两次|两遍/)[0];
   const named=text.match(/(?:名叫|名字叫|片名是|叫做|风格叫|节目是|风格是|主题是)[作，、,\s：“”「」]*([\u4e00-\u9fa5a-zA-Z0-9]{2,9})(?:[。 ]|$)/);
   if(named&&code==='cover'){p.head=named[1];p.extra=''}
   if(code==='travel')p.contact=strikeMoment(p,/压[上过]|碰到|过桥|接缝|上桥|撞击|到桥|落在|触地|交会|cross|touch/i,bounded(p.at,.31,.546));
   if(code==='drink')p.contact=strikeMoment(p,/溅[起开]|水花|液面|水面|碰到|落地|叮|溅到|splash|surface|contact/i,bounded(p.at,.37,.52));
   if(code==='mix'&&/口误|说了|起了|一遍|再听|没说完|重来/.test(text))p.at=strikeMoment(p,/圈[起住出]|没说完|犹豫|口误|起了|重复|这一遍/,p.at);
   if(/^(?:可我手里|上面的字|左边|这节课|刚才|这一遍|前半句话|这一步|用的风格叫|一下|它们|只是|其实|这时候|首先|我们|我的|听到|那个|然后|最后|一个|再听|下面|你看|在这里|大家|这种|例如|比如|现在|就是说|就|剪成一条|一段话里|说真的|的时候|只要|前面|接下来|往下看|给你|他|她|有了|左右|你觉得|我先|用户|东西|明白了|这段话|大概|不是|没有|这个|还是|注意看|试试|要是|你来|第[一二三四]步)$/.test(p.extra)||p.extra.length<2)p.extra='';
   if(p.en&&p.extra&&/^(?:person|people|someone|something|simple|matter|specific|work|piece|likely|need|opinion|afraid|another|thing|must)$/i.test(p.extra))p.extra='';
   if(p.en&&code==='chat'&&/\b(yes|no)\b/i.test(text)){
    p.head=text.match(/\b(?:yes|no)\b/i)[0];p.extra=''
   }
  }
  if(p.retake){
   const v=rows[0]?.text||'';
   if(v&&widthOf(v)<=11&&wholePhrase(v,text)&&!p.en){p.head=v;p.extra=''}
   else if(p.retake==='replay'){p.head=text.match(/再听一遍|再听|重听|回听|重新听/)?.[0]||p.head;p.extra=''}
  }
  if(!p.en&&code!=='act'){
   if(!wholePhrase(p.extra,text))p.extra='';
   if(!wholePhrase(p.head,text)){
    const label=cleanExcerpt(text)||p.extra;
    if(label)p.head=label
   }
   if(code==='data'&&p.number&&widthOf(p.number)<=10){p.head=p.number;p.extra=''}
  }
  if(p.head.includes(p.extra)||p.extra.includes(p.head))p.extra='';
  if(p.guide)lastGuide=i;
  p.wipe=!opening&&p.variant===0&&prev.code!=='act'&&/^(cover|steps|folder|compare)$/.test(code)&&p.seed%3===0;
  streak=p.variant+1;shots.push(p)
 }
 };
 // 先在当前位置按需编排。长时间线避免把全部镜头挤进同一次计算中。
 if(cuts.length<=24)planUntil(cuts.length-1);
 return []
}
