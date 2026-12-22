// Shared transcript-level analysis. Preserve word order and time, never rewrite an ASR quote.
type Word = {word:string;startMs:number;endMs:number}
type Line = {text:string;startMs:number;endMs:number}
const compact=(s:string)=>s.replace(/[\s，。！？、：；,.!?:;“”]/g,'')
const segmenter = typeof Intl.Segmenter==='function'?new Intl.Segmenter('zh',{granularity:'word'}):null
const skip=/^(?:第?[0-9一二三四五六七八九十两几]+[个次种条步份页项张块件支根处道组本把台]|什么|怎么|为什么|时候|就是|如果|这个|那个|我们|它们|他们|你们|这里|要是|自行|往上|往下|想象|小段|小团|两道|一团|一位|前面|那一|这一|一小|两个|那一段|那一个|一下|其实|这样|那么|看到|出来|原来|所以|然后|现在|还有|已经|自己|到底|一个|可能|比较|同时|容易|普通|需要|这样子|再看|一样|可以|很多|刚才|没有|因为|之间|东西|地方|发现|时候|原本|上去|起来|下来|真的|这样做|得很|往里|马上|几个|旁边|有点|另外|也会|感觉|应该|只是|正在|其中|哪些|当然|明明|不管|甚至|知道|觉得|清楚|非常|告诉|开始|首先|最后|你看|例如|不同|到底|张纸|反而|一件|一般|往往|虽然|上面|里面|本来)$/
export function weakFocus(s:string){return skip.test(s)||/^第[一二三四五六七八九十\d]+$/.test(s)}
const clues=/消失|变形|起毛|凹痕|压痕|重写|轻写|使劲儿?写|轻轻写|洇开|侧光|侧面|磨损|蒸发|压扁|带走|吸收|渗透|留在|滑动|融化|凝结|分层|变黑|受力|回弹|冷却|凝固|附着|扩散|变色|断裂|发光|摩擦|弯曲|折射|逆转|下沉|上浮|渗入|回流|起伏|变暗|撕裂|倾斜|裂开|分离|毛细|压出|变薄|反射|接触|沸腾|滴落|加速|溶解|渗进|膨胀|吸附|偏转|吸水|分解|透过|脱落|断开|翻转|形成|释放|压力|加热|复原|断层|翻到|传递|燃烧|转移|斜照|发热|晾干/
const whole=['恰恰','挥拍','挥手','气压','轮胎','打完','压进','这段','无规则','交换','几乎','一口气','得等','一小段','那一段','那一小段','先恢复','给它的','一小团','迎面','带走','辆车','自行车','汽车','公交车','外面','里头','真实','温度探头','压力计','胎压表','压强','绝对压强','等温','绝热压缩','升温','热量','做功','表针','进气阀','出气阀','打气筒','气缸','活塞','筒壁','体积','无规则','推过去','碰撞','气体','膨胀','球拍','室温','来不及','时间','这个时候','出不去','越来越','测量','回到','哪儿','摩擦力','标准大气压','浓度','毫米','毫升','厘米','分钟','公斤','千克','微米','千米','公里','纸面','同一','小碎片','小颗粒','停了一下','停了一下笔','一个字','一张纸','一支笔','主要是','笔尖','解释','墨水','石墨','纸也','新表面','纸上','之间','往里走','的时候','的时候','等水分','用力','表面','下一页','另一件','一件事','层与层','灰黑色','写下去','第二个','第一个','第三个','一根根','纤维','黑色','显微镜','接下来','原来','上去了','下来','一条条','压出了','压扁','摩擦','水分','蒸发','往旁边','贴近','上面','里面','温度计','大气压','二氧化碳','空气','滑动','同时','到底','普通','换成','摄氏度','百分之','不仅','因为','所以','方向','从而','出来','两件事','特别','发生','海平面','越来越','最后','没有','笔芯','石墨','一层一层','铅笔','橡皮屑','橡皮','钢笔','变形','明显','颜料','那一刻','工作原理','变成','还有','为什么','看得','干干净净','清清楚楚','靠近','一起']
function words(s:string){return segmenter?[...segmenter.segment(s)].filter(t=>t.isWordLike):[]}
export function concepts(texts:string[]){
 const counts=new Map<string,number>()
 for(const s of texts)for(const w of new Set(words(s).map(x=>x.segment))){
  if(w.length>=2&&w.length<=6&&!weakFocus(w))counts.set(w,(counts.get(w)||0)+1)
 }
 return (text:string)=>{
  const quantity=text.match(/(?:[一二三四五六七八九两]?十[一二三四五六七八九]?|[一二三四五六七八九两]|\d+(?:\.\d+)?)(?:毫升|毫米|摄氏度|千克|焦耳|厘米|千米|公斤|倍)/)?.[0]
  const subject=text.match(/标准大气压|绝对压强|绝热压缩|交换热量|温度探头|压力计|温度计|进气阀|出气阀|胎压表|快速膨胀|气体膨胀|体积减半|快速压缩|体积没变|升温|散热|等温|做功|传热|碰撞|无规则运动|反作用力|作用力|弹性形变|惯性|电阻|磁场|波长|频率|角速度|大气压/)?.[0]
  const hit=quantity||subject||text.match(clues)?.[0]
  const candidates=words(text).map(x=>x.segment).filter(k=>k.length>=2&&!weakFocus(k)&&/^[\u3400-\u9fff]+$/.test(k)&&(counts.get(k)||0)>1)
  const term=text.match(/(?:叫做|叫作|称作|称为|主要是|其实是)([\u3400-\u9fff]{2,6})$/)?.[1]
  const key=hit||(term&&!weakFocus(term)?term:'')||candidates.sort((a,b)=>(counts.get(b)||0)-(counts.get(a)||0))[0]
  return key?{keyword:key,score:hit?7:term?6:4,why:hit?'动作或结果':'解释对象'}:null
 }
}
export function brokenJoin(a:string,b:string){
 // A long relative clause may end before a demonstrative + classifier.
 // This keeps its verb and object together on narrow portrait captions.
 if(a.length>=8&&/的$/.test(a)&&/^(?:这|那|此)(?:一)?(?:段|条|种|份|个|次|颗|台|块|组|项|道)/.test(b))return false
 if(/[零〇一二两三四五六七八九十百千万0-9]$/.test(a)&&/^(?:[零〇一二两三四五六七八九十百千万0-9]+)?(?:升|毫升|秒|公斤|分[贝钟]|千克|米|厘米|千米|微米|毫米|摄氏度|标准大气压|度|赫兹|倍|焦耳|牛顿|回|次|瓦|伏|安培|个|[km]?Pa|℃|%)/i.test(b))return true
 if(/^(?:里的|里面的|上的|上吗|下来吗|的话|是怎么|都在)/.test(b)&&!/[。！？]$/.test(a))return true
 if(/(?:刚给|[原那这]个|无论|上面|怎么|刚才那|恰恰|完|一口|反应够|因为|完全|特别|要把|几乎|正要|想象|从来|足够|正在|越来越|得更|体积没)$/.test(a)&&!/^(?:以后|之后|之前|但|再|别|接着|然后|所以)/.test(b))return true
 if(/^(?:个|些|种|段|件|本|只|位|个|把|根|回|口|组|层|支|块|辆|条|双|页|次|道)\S/.test(b)&&/[这那一两每几]$/.test(a))return true
 return whole.some(w=>{for(let i=1;i<w.length;i++)if(a.endsWith(w.slice(0,i))&&b.startsWith(w.slice(i)))return true;return false})||
 /(?:[把将与在和及往从向对让因的或被跟]|比较|主要|或者|虽然|可|部分|普通|那条|那张|这张|这支|一[张支块条颗]|会|能够|可以|必须|不能|能否|需要)$/.test(a)&&!/不在|留在|存在|现在|似的|有的|一同|为了/.test(a)||
 /^(?:了|着|的|们|吗|呢|地|过了|里走|走等|面上)/.test(b) || /第[一二三四五六七八九\d]*$/.test(a)
}
export function clauseJoinIsBroken(left:string,right:string,natural:boolean){
  // A clause ending in 的 is often a complete predicate. Preserve nominal
  // compounds (…的时候) and distinguish overlapping tokens at real pauses.
  const predicate=natural&&/(?:[给送][它他她你我]|盯住|关注|注意|重要|做|找|说|讲|(.)\1|[怎这那]么.{1,5}|知道|看到|摸到|有用|相反|变化|决定|产生|一样)的$/.test(left)&&!/^(?:时候|原因|东西|人|话)/.test(right)
  const overlaps=natural&&/(?:变大|增大|放大|扩大|很大|更大)$/.test(left)&&/^气压/.test(right)
  return !predicate&&!overlaps&&brokenJoin(left,right)
}
// A shortest-path cut at actual word times. Hard semantic boundaries outweigh a noisy ASR segment.
export function semanticCues(seq:Word[],base:Line[],starts:number[],max=11,min=5):Line[]{
 if(!seq.length||!segmenter||max<6||seq.length>12000)return base
 const units=seq.map(w=>({...w,word:compact(w.word)})).filter(w=>w.word)
 const s=units.map(w=>w.word).join('')
 if(!s||s.length>18000||!/^[\u3400-\u9fff0-9a-zA-Z]+$/.test(s)||s!==compact(base.map(x=>x.text).join(''))||!/[一-龥]/.test(s))return base
 // Word-aligned scripts have explicit clause and sentence marks. The base
 // segmenter has already honoured them. A second run on stripped ASR text
 // can reorder the breaks across full stops and split words inside a clause.
 const punctuation=seq.map(t=>t.word).join('').match(/[，。！？；、：,!?;]/g)
 if(punctuation&&punctuation.length>=3&&punctuation.length*30>=s.length&&
    base.length>1&&base.every(c=>compact(c.text).length<=max&&c.endMs>c.startMs))return base
 const breaks=new Set(starts),boundary=new Set(words(s).map(x=>x.index))
 // Some ASR backends stamp the first two characters of a clause with
 // the same millisecond. Only the leftmost split is a sentence break.
 const pos=[0],cost=[0],prev=[-1],hard=new Set<number>(),penalty=[0],n=units.length
 for(let j=1;j<=n;j++){
  const a=units[j-1],b=units[j]
  pos[j]=pos[j-1]+a.word.length
  if(!b){penalty[j]=0;continue}
  const left=s.slice(Math.max(0,pos[j]-12),pos[j]),right=s.slice(pos[j],pos[j]+12)
  const gap=b.startMs-a.endMs
  if(gap>600)hard.add(j)
  const continuation=/^(?:最后|然后|接着|所以|首先|其次|但是|可是|第一|第二)$/.test(left.slice(-2))&&breaks.has(units[Math.max(0,j-2)].startMs)
  const natural=!continuation&&(breaks.has(b.startMs)&&b.startMs>a.startMs||gap>=165)
  const adverbial=/(?:来不及|赶不及|涉及|不及|普及|到达|提及)$/.test(left)&&!/^的/.test(right)
  const broken=!adverbial&&clauseJoinIsBroken(left,right,natural)
  const clear=natural&&!broken
  const tight=/^第[一二三四五六七八九十两]+个/.test(right)&&/可$/.test(left)
  const next=/^(等(?:水|它|到)|不过|可[是纸你一这]|虽然|这就|结果|其实|接下来|所以|于是|现在|为什么|但[是它]|第一|第二|第三|你觉得|再拿|而且|也就是|一件是|另一件|沿着|这可|可要是|如果|原来|却是|已经|颜色已经|能贴近|有些|尤其是)/.test(right)
  const head=/^(有人说|你猜|先看|假如|这[一两]回|这里|刚给|有时|先别|然后|再看|你能|那么|另一|一位|话说|接着|正好|可是|再来|你可能|里面|也就是说|我想|看起来|好在|那条|这条|那慢|会先|还是|可见|比如|气压|表针|它会|物理上|推着|真实的)/.test(right)
  const tail=/(?:了吗|的吗|了吧|是吗|会吗|为什么|吗|呢|了|呗|时候|的确|以为|可能|的问题|结束)$/.test(left)
  const fragment=/(?:还|先|如果|你|只|就|有|是|即将|因为|如|要是|很|而|刚|没|都|正在|正|能|怎样|一旦|往|开了个|叫|大约|大概|等气|看作|所谓|才|以及|怎么|那|这)$/.test(left)&&!tail
  penalty[j]=(broken||tight?115:0)+(continuation&&gap<420?32:0)+(/(?:理论|物理|实际|数学|科学)上$/.test(left)&&/^(?:把|将|给|称)/.test(right)?-44:0)+(/来不及$/.test(left)&&/^(?:交换|进行|完成|传递)/.test(right)?39:0)+(/的$/.test(left)&&/^(?:这|那|此)(?:一)?(?:段|种|组|条)/.test(right)?-11:0)+(/交换$/.test(left)&&/^热量/.test(right)?24:0)+(a.startMs===b.startMs?75:0)+(fragment&&!natural?25:0)+(!boundary.has(pos[j])&&!natural?44:0)+(clear?(/^(?:出[口入]|接着|所以|先看|假如|恰恰|得等|这回|把手|有人说|气压|为什么|你能|另[一外]|换成|回到|第二回|最后)/.test(right)?-53:-24):0)+(next&&!tight||head||tail?-9:0)+(/^(?:最后|要是|出口|恰恰|换成|是你|如果|会从)/.test(right)?-6:0)+(/走$/.test(left)&&/^等/.test(right)?-42:0)+(/^颜色已经|^主要是/.test(right)?-14:0)
 }
 for(let j=1;j<=n;j++){
  cost[j]=Infinity
  let crossed=0
  for(let i=j-1;i>=0;i--){
   const len=pos[j]-pos[i];if(len>max)break
   const voice=units[j-1].endMs-units[i].startMs
   // Include the safely available share of adjacent silence in the cost.
   // The final pass bounds it against the actual neighbouring captions.
   const duration=voice+Math.min(120,i?Math.max(0,units[i].startMs-units[i-1].endMs):0)+
      Math.min(155,j<n?Math.max(0,units[j].startMs-units[j-1].endMs):0)
   if(voice>=100){
    const tiny=(len<=2||len===3&&/^(?:多少|几个|哪一|什么|这样|有人|这个)/.test(s.slice(pos[i],pos[j])))&&duration<970&&!hard.has(j)&&j!==n
    const k=cost[i]+penalty[j]+crossed+(tiny?60:0)+5+Math.pow((len-max*.77)/3,2)+Math.max(0,min-len)*2.4+Math.max(0,850-duration)*.018+Math.max(0,740-duration)*.17+Math.max(0,len-duration*.0085)*4
    if(k<cost[j]){cost[j]=k;prev[j]=i}
   }
   if(hard.has(i))break
   if(penalty[i]<0)crossed+=penalty[i]<=-12?17:5
  }
 }
 if(!Number.isFinite(cost[n]))return base
 const out:Line[]=[]
 for(let j=n;j>0;){
  const i=prev[j]
  if(i==null||i>=j||i<0)return base
  const endMs=Math.min(units[j-1].endMs,units[j]?.startMs??Infinity)
  if(endMs<=units[i].startMs)return base
  out.push({text:s.slice(pos[i],pos[j]),startMs:units[i].startMs,endMs})
  j=i
 }
 out.reverse()
 // A short word group may be surrounded by unused silence. Borrow only
 // silence (never a neighbour's spoken time) and keep the lead below 120 ms.
 for(let i=0;i<out.length;i++){
  const x=out[i],goal=Math.min(820,Math.max(660,105*x.text.length))
  if(x.endMs-x.startMs>=goal)continue
  if(out[i+1])x.endMs+=Math.min(goal-(x.endMs-x.startMs),Math.max(0,out[i+1].startMs-x.endMs),155)
  if(i)x.startMs-=Math.min(goal-(x.endMs-x.startMs),Math.max(0,x.startMs-out[i-1].endMs),120)
 }
 return out
}
export function compactReturns<T extends {frame:number;state:string}>(input:T[],fps:number,hold=1.65){
 // Only remove a neutral reset when it is sandwiched between two presenter layouts.
 // Never extend a material past its actual duration.
 return input.filter((r,i)=>{
  if(r.state!=='wide'||!i||!input[i+1]||input[i+1].frame-r.frame>=fps*hold)return true
  return !['talk','close'].includes(input[i-1].state)||!['talk','close','title','mat','pair'].includes(input[i+1].state)
 })
}