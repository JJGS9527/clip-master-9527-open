// Optical motion study. The shipped .GSmotion holds declarative JSON only.
import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
const here=path.dirname(fileURLToPath(import.meta.url)), repo=process.env.REPO||path.resolve(here,'../..')
const sdk=path.join(repo,'docs/GSmotion-1.3'),name='光迹实验室'
const save=(f,v)=>{fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,JSON.stringify(v)+'\n')}
const put=(s,v)=>save(path.join(sdk,name,s),v)
const manifest={format:'GSmotion',formatVersion:'1.3.0',type:'style',name,id:'com.jianjigaoshou.lightlab',version:'1.0.0',
 author:'剪辑高手 · 风格实验室',description:'以一个物体贯穿一场原理实验。深空底色、琥珀光线、冰蓝采样点和分层光学图解，适合图形技术、物理及计算机科普。',
 tags:['原理实验','科技科普','全演示动画'],languages:['zh-CN','en'],aspectRatios:['16:9','3:4','9:16'],
 entry:{rules:'AI/rules.json',theme:'Design/theme.json',scenes:'Scenes/scenes.json'},permissions:[],dependencies:[],license:'可供剪辑高手项目使用和修改。仅含声明式动画，无第三方视频、字库或模型。'}
const theme={ink:'#061221',paper:'#F0F7FA',accent:'#FFC16C',signal:'#78E6FF',captions:{enabled:true,color:'$paper',background:'$ink',opacity:.56,y:.901,scale:.89}}
const A='$accent',B='$signal',W='$paper',D='$ink',M='#46758E',F='#183951',G='#ACCCDB'
const k=(at,x=0,y=0,scale=1,alpha=1,angle=0,ease='smooth')=>({at,x,y,scale,alpha,angle,ease})
const fade=(s=1,dir=1)=>[k(0,-16*dir,16,s*.95,0),k(.14,0,0,s,1,0,'out'),k(.75,3*dir,-4,s*1.017),k(.9,4*dir,-4,s*1.018),k(1,8*dir,-12,s,0)]
const obj=(id,name,x,y,draw,keys=fade(),z=.01)=>({id,name,x,y,z,draw,keys})
const text=(text,x,y,size,fill,maxWidth=535,weight=600,font='sans')=>({op:'text',text,x,y,size,fill,maxWidth,weight,font})
const box=(x,y,w,h,fill,radius=0)=>({op:'box',x,y,w,h,fill,radius})
const stroke=(x,y,w,h,stroke,width=2,radius=0)=>({op:'box',x,y,w,h,stroke,width,radius})
const dot=(x,y,w,fill,h=w)=>({op:'oval',x,y,w,h,fill})
const ring=(x,y,w,stroke,width=2,h=w)=>({op:'oval',x,y,w,h,stroke,width})
const line=(pts,stroke,width=2)=>({op:'path',x:0,y:0,stroke,width,commands:pts.map(([x,y],i)=>[i?'L':'M',x,y])})
const arrow=(x,y,u,v,c)=>{let a=Math.atan2(v-y,u-x);return line([[x,y],[u,v],[u-17*Math.cos(a+.52),v-17*Math.sin(a+.52)],[u,v],[u-17*Math.cos(a-.52),v-17*Math.sin(a-.52)]],c,3.6)}
const seq=(n,cb)=>Array.from({length:n},(_,i)=>cb(i))
const mesh=(x,y,size)=>({op:'mesh',x,y,size,yaw:-17,pitch:19,swing:17,vertices:[[-1,-1,-.27],[1,-1,-.27],[1,1,-.27],[-1,1,-.27],[-1,-1,.27],[1,-1,.27],[1,1,.27],[-1,1,.27]],triangles:[[0,1,2,F],[0,2,3,F],[0,1,5,A],[0,5,4,A],[0,3,7,B],[0,7,4,B],[3,2,6,M],[3,6,7,M],[1,2,6,M],[1,6,5,M],[4,5,6,'#236079'],[4,6,7,'#236079']]})
const grid=(n,m,d,col=M)=>[...seq(n+1,i=>line([[(i-n/2)*d,-m*d/2],[(i-n/2)*d,m*d/2]],col,2)),...seq(m+1,i=>line([[-n*d/2,(i-m/2)*d],[n*d/2,(i-m/2)*d]],col,2))]
const wing=x=>[box(x,0,119,78,'#145780',4),stroke(x,0,119,78,B,3,4),...seq(4,i=>box(x+(i-1.5)*24,0,2,76,M)),box(x,0,117,3,M)]
const orb=[box(0,0,273,15,M),...wing(-117),...wing(117),box(0,0,101,108,A,13),box(0,0,93,76,'#D68439',9),dot(0,0,81,D),ring(0,0,59,B,4),dot(0,0,41,F),dot(-5,-7,15,W),line([[0,-56],[0,-108]],A,5),dot(0,-109,12,A)]
const chip=[box(0,0,188,188,F,12),stroke(0,0,188,188,B,3,12),box(0,0,135,135,D,7),...seq(4,j=>seq(4,i=>box((i-1.5)*30,(j-1.5)*30,24,24,(i+j)%3?M:A,2))).flat(),...seq(6,i=>[box((i-2.5)*29,-103,10,14,G),box((i-2.5)*29,103,10,14,G)]).flat()]
const pixels=[...grid(5,5,40),...seq(5,i=>box((i-2)*40,(2-i)*40,32,32,A,4))]
const lens=[ring(-16,-14,176,W,9),line([[46,46],[113,113]],B,20),ring(-16,-14,116,M,3),dot(-16,-14,62,A),dot(-25,-24,17,W)]
const frames=[...seq(3,i=>[box((i-1)*44,(i-1)*25,228,132,D,7),stroke((i-1)*44,(i-1)*25,228,132,i===2?A:M,5,7)]).flat(),dot(51,25,57,B)]
const vectors=[...seq(3,i=>[dot(-102,(i-1)*70,17,M),arrow(-87,(i-1)*70,67,(i-1)*70-42,i===1?A:B),dot(90,(i-1)*70-48,25,W)]).flat()]
const catalog=[['orb','轨道卫星',['卫星','太空','轨道','天线'],orb],['lens','光学镜头',['放大','镜头','光学','颜色'],lens],['chip','计算芯片',['核心','计算','显卡','神经网络'],chip],['pix','像素格',['像素','分辨率','采样','细节'],pixels],['frame','连续画面',['帧','画面','显示','生成'],frames],['vec','位移矢量',['移动','位移','矢量','对齐'],vectors]].map(([id,name,terms,draw])=>({id,name,terms,draw}))
const director={seconds:5.8,maxHost:1,portraitY:.68,catalog,templates:[],atelier:{style:'Scientific optical instrument, precise geometric silhouettes, cool midnight blue enamel, polished amber metal, luminous cyan glass, crisp edges, restrained studio highlights',cool:'#81E3F3',shade:'#213E55',outline:1.3,offset:0,travel:.74,maxNew:48}}
const rules={director,interval:0,maxShots:200,minDuration:.25,rules:[]},scenes=[]
function scene(id,name,objects,opts={}){
 const stage={subject:'none',events:[],objects,camera:[{at:0,x:0,y:0,push:0},{at:.54,x:-3,y:-2,push:.012},{at:1,x:0,y:0,push:0}]}
 scenes.push({id,name,stage})
 rules.rules.push({id,scene:id,when:'always',label:name,duration:5.8,...opts})
}
for(const [layout,base] of [['wide',16/9],['compact',.75],['tall',.5625]])for(const kind of ['solo','pair','flow','swap']){
 const id=layout+'_'+kind,s=layout==='wide'?1.93:layout==='compact'?1.34:1.13,m=kind==='solo'?s:kind==='swap'?s:s*.6
 const gap=kind==='flow'?.224:.234
 const items=[obj('paper','天幕',.5,.5,[box(0,0,2400,1400,D)], [k(0)],0),
 obj('wash','轨道视差',.5,.52,[ring(0,0,base*734,F,2,363),ring(0,0,base*676,F,2,350),dot(-base*361,-31,9,B)], [k(0,0,0,1,.9,6),k(.55,0,0,1.04,1,-3),k(1,0,0,1,.87,-7)]),
 obj('lead','主题',.5,.139,[text('{{focus}}',0,0,layout==='wide'?76:48,W,base*808)]),
 obj('meaning','说明',.5,.739,[text('{{label}}',0,0,layout==='wide'?46:35,A,base*823)])]
 const anim=(side,swap)=>[k(0,-28,10,m*.81,0,-6),k(.17,0,0,m,1,2),k(.38,8,-8,m*1.03,1,5),k(.54,14*side,-4,m,swap?0:1,0),k(.83,0,0,m,swap?0:1,-4),k(1,18,0,m*.94,0,-8)]
 items.push(obj('primary','主体',kind==='solo'||kind==='swap'?.5:.5-gap,.456,orb,anim(-1,kind==='swap')))
 if(kind!=='solo')items.push(obj('secondary','对照',kind==='swap'?.5:.5+gap,.456,pixels,kind==='swap'?[k(0,0,0,m,0),k(.44,-16,4,m*.9,0),k(.59,0,0,m,1,4),k(.85,-4,-8,m,1,-2),k(1,0,-9,m,0)]:anim(1,false)))
 if(kind==='flow')items.push(obj('transfer','传递',.5,.456,[dot(0,0,28,A),ring(0,0,47,A,3)],[k(.1,-base*170,0,.44,0),k(.34,-base*117,0,.75,1),{...k(.73,base*134,0,.74,1),via:[-base*45,-132,base*45,-132]},k(.86,base*165,0,.37,0)]))
 director.templates.push({scene:id,layout,kind,base})
 scene(id,{solo:'光学特写',pair:'双物对照',flow:'轨迹传递',swap:'前后变换'}[kind],items)
}
// Dedicated, editable optical experiments over source footage.
const caption=(big=70,y=.297,x=.196)=>[obj('lead','原理名称',x,y,[text('{{focus}}',0,0,big,W,520,700)]),obj('explain','实验注释',x,y+.088,[text('{{label}}',0,0,32,A,523,500)])]
const at=(id,name,draw,keys=fade(),x=.196,y=.547,z=.015)=>obj(id,name,x,y,draw,keys,z)
const spec=(id,n,o)=>scene(id,n,o,{when:'keywords',keywords:[n]})
const pulse=[k(0,0,0,.47,0),k(.22,0,0,.77,1),k(.44,0,0,1.22,0),k(.51,0,0,.68,0),k(.71,0,0,.88,1),k(.93,0,0,1.37,0)]
// Match the moving antenna tip in the orthographic opening, including the gentle stage push.
const lockTip=[k(0,0,0,.62,0),k(.12,10,0,.68,.93),k(.22,31,0,.87,1),k(.34,59,0,.96,.76),k(.45,78,0,1.05,.42),k(.545,87,-5,1.14,0),k(.86,38,0,1,0)]
spec('look','观察目标',[...caption(58,.183,.212),at('tracking','定位天线末端',[ring(0,0,93,A,3)],lockTip,.312,.475)])
spec('title','研究主题',[...caption(156,.415,.217).map((o,i)=>({...o,y:i?.553:.416})),at('term','技术名称',[text('深度学习超级采样',0,0,33,G,512,500)],fade(),.217,.648)])
spec('density','像素密度',[...caption(85,.254),at('full','输出网格',grid(16,9,25),fade(),.196,.577),at('small','内部渲染网格',[...grid(16,9,12.5,B),box(0,0,188,113,F,2),text('25%',0,0,62,A,130)],[k(0,0,0,1,0),k(.61,0,0,1,0),k(.74,0,0,1,1),k(.88,-95,-51,1,1),k(1,-95,-51,1,0)],.196,.577)])
spec('cells','采样位置',[...caption(),at('cell','放大单个像素',[stroke(0,0,194,194,M,3),box(0,0,193,33,A),dot(0,0,18,D),dot(0,0,11,W)],fade(),.196,.59)])
spec('miss','遗漏细线',[...caption(),at('rows','相邻两排采样点',[...grid(4,2,86),...seq(8,i=>dot((i%4-1.5)*86,i<4?-43:43,12,B))],fade(),.196,.58),at('wire','细线穿过空隙',[box(0,0,394,9,A,4)],[k(0,0,-43,1,0),k(.18,0,-43),k(.45),k(.63),k(.79,0,0,1,0)],.196,.58)])
spec('jitter','亚像素偏移',[...caption(60),at('cell','像素范围',[stroke(0,0,194,194,M,4),...[[0,0],[32,32],[-40,-22],[26,-64]].map(([x,y])=>dot(x,y,12,B))],fade(),.196,.59),at('sample','逐帧错位',[ring(0,0,31,A,4),dot(0,0,15,W)],[k(0,0,0,1,0),k(.16),k(.34,32,32),k(.54,-40,-22),k(.72,26,-64),k(.91,26,-64),k(1,26,-64,1,0)],.196,.59)])
spec('ghost','重影示意',[...caption(58),...seq(3,i=>at('image'+i,'叠影',[stroke(0,0,199,117,i===2?A:M,4,12),dot(0,0,39,i===2?A:B)],[k(0,0,0,1,0),k(.18),k(.51,(i-1)*63,(1-i)*34,1,.38+.29*i),k(.85,(i-1)*77,(1-i)*38),k(1,(i-1)*77,(1-i)*38,1,0)],.196,.59))])
spec('vectors','运动矢量',[...caption(65,.256,.173),at('field','方向与位移',vectors,fade(1.16),.173,.55),at('back','历史重投影',[dot(0,0,16,A)],[k(0,90,-48,1,0),k(.16,90,-48),k(.47,90,-48),k(.73,-102,0),k(.94,-102,0),k(1,-102,0,1,0)],.173,.55,.05)])
spec('reveal','遮挡解除',[...caption(62,.213,.18),at('light','星光',[dot(0,0,27,W),ring(0,0,55,B,3)],fade(),.162,.527),at('occluder','遮挡物',[box(0,0,161,119,F,12),stroke(0,0,161,119,M,3,12)],[k(0,0,0,1,0),k(.16),k(.28),k(.49,133,0),k(.89,146,0),k(1,151,0,1,0)],.162,.527,.048)])
const network=[]
for(let i=0;i<4;i++){
 let x=.458+.136*i,n=[3,5,5,3][i],q=[5,5,3][i],dy=96
 if(i<3)network.push(obj('links'+i,'神经网络连接',x,.494,seq(n,a=>seq(q,b=>line([[0,(a-(n-1)/2)*dy],[240,(b-(q-1)/2)*dy]],M,1.6))).flat(),[k(0,0,0,1,0),k(.15+i*.06,0,0,1,.81),k(.8,0,0,1,.78),k(.97,0,0,1,0)],0))
 network.push(obj('neurons'+i,'计算节点',x,.494,seq(n,j=>[dot(0,(j-(n-1)/2)*dy,37,D),ring(0,(j-(n-1)/2)*dy,34,i===3?A:B,3),dot(0,(j-(n-1)/2)*dy,16,i===3?A:W)]).flat(),fade(),.044))
}
for(let i=0;i<3;i++)network.push(obj('data'+i,'数据传递',.458,.494,[dot(0,0,14,A),ring(0,0,26,A,2)],seq(3,j=>[k(.04+j*.303,0,(i-1)*96,.6,0),k(.11+j*.303,240,(1-i)*192),k(.19+j*.303,480,96*(i-1)),k(.27+j*.303,720,96*(i-1)),k(.31+j*.303,720,96*(i-1),.6,0)]).flat(),.05))
spec('learn','网络推理',[...caption(65,.314),at('silicon','运算芯片',chip,fade(.96),.196,.61),...network])
spec('compute','渲染成本',[...caption(57),at('processor','芯片封装',[mesh(0,0,95)],fade(),.196,.603),at('die','张量运算阵列',seq(16,j=>box((j%4-1.5)*32,(Math.floor(j/4)-1.5)*30,23,21,j%3?B:A,3)),fade(),.196,.59,.044)])
spec('compare','细节重建',[...caption(65),at('low','低分辨率',[...grid(4,4,34),...seq(4,i=>box((i-1.5)*34,(1.5-i)*34,30,30,A,3))],fade(),.123,.586),at('up','高分辨率',[...grid(8,8,17),...seq(8,i=>box((i-3.5)*17,(3.5-i)*17,15,15,B,2))],fade(),.272,.586),at('arrow','放大',[arrow(-29,0,29,0,W)],fade(),.196,.586)])
spec('extra','生成中间帧',[...caption(63,.29,.191),at('ends','渲染帧',[...[-1,1].flatMap(j=>[stroke(135*j,0,118,79,W,3,6),dot(135*j+22*j,-13*j,19,B)])],fade(),.191,.566),at('new','中间帧',[stroke(0,0,118,79,A,4,5),dot(0,0,23,A)],[k(0,0,-33,.84,0),k(.45,0,-33,.84,0),k(.61),k(.88),k(1,0,18,1,0)],.191,.566)])
spec('input','操作响应',[...caption(66),at('mouse','操作输入',[stroke(0,0,111,172,G,4,55),box(0,-43,14,35,A,6),line([[0,-84],[0,-61]],B,3)],fade(),.196,.59),at('key','单次输入',[ring(0,0,43,A,4)],pulse,.196,.546)])
spec('resolve','解答',[...caption(61,.389),at('answer','对照结论',[text('帧生成',0,0,61,W),text('补画面  ·  时间',0,87,32,B)],[k(0,0,20,1,0),k(.45,0,20,1,0),k(.6),k(.91),k(1,0,-10,1,0)],.196,.617)])
if(fs.existsSync(path.join(sdk,name,'Preview','demo.webm')))manifest.preview={cover:'Preview/cover.jpg',video:'Preview/demo.webm'}
put('manifest.json',manifest);put('AI/rules.json',rules);put('Design/theme.json',theme);put('Scenes/scenes.json',scenes)
console.log('templates',director.templates.length,'experiments',scenes.length-director.templates.length)
