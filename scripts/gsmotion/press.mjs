import {mkdirSync,writeFileSync,existsSync} from 'node:fs'
import {dirname,join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {catalog,Y,K,P,R,N,D,A,B,W,H,box,oval,path,poly,line,text,words,label} from './press-art.mjs'
const here=dirname(fileURLToPath(import.meta.url))
const root=existsSync(join(here,'gsmotion.cjs'))?join(here,'真话印社'):join(here,'../../docs/GSmotion-1.3/真话印社')
const save=(f,data)=>{const dest=join(root,f);mkdirSync(dirname(dest),{recursive:true});writeFileSync(dest,JSON.stringify(data)+'\n')}
const name='真话印社'
const manifest={format:'GSmotion',formatVersion:'1.3.0',type:'style',id:'com.jianjigaoshou.press',
  version:'1.3.0',name,author:'剪辑高手 · 风格实验室',
  description:'套色印刷、肩后大字与分层手绘。本机 AI 按原声即时绘制新物体、编排空间关系与运动路径。可保留讲述人或使用全演示动画。',
  tags:['空间口播','动态信息图','全演示动画'],languages:['zh-CN','en'],
  aspectRatios:['9:16','16:9','1:1','3:4','4:3','4:5','5:4','2:3','3:2','21:9','2:1','1:2','16:10','10:16','9:19.5','2.39:1'],
  entry:{rules:'AI/rules.json',theme:'Design/theme.json',scenes:'Scenes/scenes.json'},
  permissions:[],dependencies:[],license:'可修改设计。包中只含声明数据，不含第三方真人音视频。'}
const theme={accent:'#FFDE37',signal:'#FF5339',paper:'#FFF4D7',ink:'#191714',
  captions:{enabled:true,color:'#FFFFFF',background:K,opacity:.74,scale:1.08,y:.885}}
const director={seconds:5.7,portraitY:.677,maxHost:2,catalog,templates:[],
  atelier:{style:'Playful editorial screen print, solid sunny yellow vermilion turquoise cream inks, smooth broad black contour, crisp simple shapes and small highlights',
    cool:'#65D7CD',shade:'#174651',outline:2.7,offset:3.5,travel:.96,maxNew:64}}
const scenes=[],rules={director,interval:0,maxShots:256,minDuration:.3,rules:[]}
const k=(at,x=0,y=0,scale=1,alpha=1,angle=0,ease='smooth',via)=>({at,x,y,scale,alpha,angle,ease,via})
const obj=(id,name,x,y,draw,keys=[k(0)],z=.01)=>({id,name,x,y,z,draw,keys})
const cam=(at,push=0,x=0,y=0,roll=0)=>({at,push,x,y,roll})
const names={host:'肩后大字',inset:'讲述与插画',solo:'特写解说',swap:'前后变化',flow:'动态传递',pair:'双物对照',scale:'局部放大'}
const move=(a,b,z=1,side=1,ang=0)=>[k(a,side*26,19,z*.91,.01,ang+side*4),k(a+(b-a)*.095,0,0,z,1,ang,'out'),k(a+(b-a)*.76,-side*3,-4,z*1.015,1,ang-side*.8),k(b,side*9,14,z*.95,b===1?.79:0,ang+side*2)]
const dynamic=(size,phase=1,drift=22)=>[k(0,-57*phase,56,size*.73,.1,-12*phase),k(.12,0,0,size,1,3*phase,'out'),k(.26,drift*phase,-16,size*1.035,1,-2*phase),k(.39,5,6,size*.97,1,2),k(.53,-drift*phase,-8,size*1.02,1,-4),k(.7,4,-17,size*.97,1,3),k(.84,drift*phase,7,size*1.04,1,-3),k(1,0,-4,size,1,3)]
for(const [layout,base] of [['tall',.5625],['compact',.84],['wide',1.56]])for(const kind of Object.keys(names)){
 const tall=layout==='tall',wide=layout==='wide',host=kind==='host',inset=kind==='inset'
 if(host&&!tall)continue
 const id=layout+'_'+kind,full=!inset&&!host
 const dark=['swap','flow','scale','inset'].includes(kind),bg=dark?N:P,color=dark?P:K
 const camera=host?[cam(0),cam(.24,.042,5,-6),cam(.55,.067,-6,-14),cam(.82,.043,3,-8),cam(1)]:
  inset?[cam(0),cam(.34,.028,6,-3),cam(.77,.038,-5,5),cam(1)]:
  [cam(0,.008),cam(.24,.055,5,-10,-.5),cam(.49,.03,-7,5,.35),cam(.77,.067,5,7,-.4),cam(1,.015)]
 const events=[{id:'arrive',at:.105,sound:{sfx:['pair','solo'].includes(kind)?'pop':'whoosh-soft',gain:host?-25:-27,pan:-.12}},
   {id:'turn',at:.515,...(full&&kind!=='solo'?{sound:{sfx:kind==='flow'?'swipe':'click',gain:-28,pan:.12}}:{})}]
 const dots=(x,y,c,sign)=>obj('halftone'+(sign<0?'a':'b'),'套印网点',x,y,[path(Array.from({length:35},(_,i)=>{
   const a=(i%7-3)*18,b=(Math.floor(i/7)-2)*18,r=(3+i%7)*.5
   return [['M',a-r,b],['C',a-r,b-1.33*r,a+r,b-1.33*r,a+r,b],['C',a+r,b+1.33*r,a-r,b+1.33*r,a-r,b],['Z']]
 }).flat(),c)],[k(0,0,25,1.1,.36,sign*16),k(.55,29*sign,-48,1.32,.49,sign*6),k(1,-9*sign,13,1.18,.4,sign*20)],host?-.17:.012)
 const q=[],put=(...o)=>q.push(...o)
 if(host){
   put(obj('wash','底片暖调',.5,.5,[box(0,0,1600,1600,'#382019')],[k(0,0,0,1,.08),k(.2,0,0,1,.27),k(.83,0,0,1,.29),k(1,0,0,1,.09)],-.37),dots(.16,.155,Y,-1))
   put(obj('lead','肩后主标题',.5,.105,words('{{focus}}',64,Y,431),[k(0,-27,147,.76,.035,-5),k(.071,-6,15,.955,1,-1.8,'out'),k(.178,1,0,1,1,-1.4),k(.68,-3,1,1.018,1,.8),k(.93,2,0,1,1,-1),k(1,19,132,.8,0,2)],-.095))
   put(obj('primary','主要图案',.5,.54,[oval(0,0,60,60,P)],[k(0,16,21,.4,0,-6),k(.14,0,0,.76,1,4,'out'),k(.29,-8,-6,.81,1,-5),k(.4,0,0,.75,1,2),k(.56,-135,2,.61,1,-6,'smooth',[-39,-38,-96,-22]),k(.77,-139,-6,.64,1,4),k(.92,-136,0,.63,1,-2),k(1,-136,18,.6,0)]),
   obj('tag','黄纸结论',.625,.55,label('{{label}}',31,Y,254),move(.446,.987,1,1,-2),.045))
 }else{
   put(obj('paper','纸色',.5,.5,[box(0,0,3800,1900,bg),oval(-base*505,40,base*328,650,dark?'#16303A':'#FFEEC4')]),dots(.04,.145,dark?A:H,-1),dots(.95,.795,dark?A:H,1))
   // The sweeping edge is deliberately larger than the frame. All illustration slots remain within the stage.
   put(obj('sweep','纸张叠色',.5,.91,[path([['M',-1900,63],['Q',-300,-160,1,-54],['Q',505,95,1900,-135],['L',1900,700],['L',-1900,700],['Z']],dark?B:H)],
    [k(0,-154,55,1,.47,-3),k(.49,137,8,1,.58,3),k(1,-165,4,1,.47,-1)],.013))
   const headY=tall?.122:.137,headSize=tall?60:wide?93:75,headMax=tall?427:wide?1080:662
   put(obj('lead','标题',.5,headY,[text('{{focus}}',0,0,headSize,color,headMax,1.4)],
    [k(0,-13,12,.965,.92,-2),k(.125,0,0,1,1,-.7,'out'),k(.7,4,-2,1.012,1,.36),k(1,-4,6,.995,1,-1)],.036))
   const detailY=tall?.566:.743,detailW=tall?393:wide?717:551
   put(obj('tag','结论',.5,detailY,label('{{label}}',tall?36:wide?62:51,Y,detailW),move(.401,1,1,1,-2),.051))
   const mid=tall?.345:.435,s=tall?1.31:wide?1.92:1.73
   const gap=wide?.17:.218
   const baseArt=[oval(0,0,126,126,Y)]
   const spot=(x,y,r)=>obj('disc','套色圆版',x,y,[oval(0,0,r,r,dark?D:'#F7DBA2'),oval(-r*.055,-r*.035,r*.91,r*.91,undefined,dark?B:H,2.7)],
    [k(0,12,8,.59,.54),k(.18,0,-6,1,.98,9,'out'),k(.51,-17,12,1.07,.92,-15),k(.81,12,1,.96,.94,12),k(1,-4,6,1.08,1,-4)],.015)
   if(inset){
     put(spot(.736,mid,s*151),obj('speaker','讲述人',.25,mid,[{op:'media',slot:'presenter',w:base*413,h:tall?284:406,x:0,y:0,radius:22}],
     [k(0,0,-7,.98),k(.41,0,3,1.035),k(1,0,-3,1)],.024),
     obj('primary','图案',.736,mid,baseArt,dynamic(tall?.93:wide?1.79:1.27,1,9),.035))
   }
   if(kind==='solo'||kind==='scale'){
     put(spot(.5,mid,s*162),obj('primary','重点图案',.5,mid,baseArt,
      kind==='solo'?dynamic(s,1,24):[k(0,-42,8,s*.55,.85,-8),k(.16,-12,-7,s*.83,1,-3,'out'),k(.36,21,7,s*.91,1,5),k(.54,0,4,s*1.15,1,-5,'smooth',[38,-35,5,-31]),k(.67,-11,-3,s*1.05,1,3),k(.86,8,4,s*1.105,1,-1),k(1,0,0,s,1,2)],.028))
     for(const sign of [-1,1])put(obj('orbit'+(sign<0?'a':'b'),'环绕墨点',.5,mid,[oval(0,0,23,23,sign<0?R:Y,K,3),oval(-3,-4,6,6,P)],
      Array.from({length:17},(_,j)=>{const a=(j/16*1.4+(sign<0?0:1))*Math.PI;return k(j/16,Math.cos(a)*s*133,Math.sin(a)*s*100,.75+.21*Math.cos(a),1,0,'linear')}),.017))
   }
   if(kind==='swap'){
     put(spot(.5,mid,s*160),
      obj('primary','变化前',.5,mid,baseArt,[k(0,-31,32,s*.73,.84,-8),k(.13,0,0,s),k(.27,12,-10,s*1.03,1,6),k(.4,-3,8,s*.97,1,-2),k(.54,-143,26,s*.63,0,-13)],.026),
      obj('secondary','变化后',.5,mid,baseArt,[k(.4,132,24,s*.57,0,14),k(.56,-7,-5,s*1.023,1,-5,'out'),k(.67,7,5,s*.96,1,3),k(.83,12,-8,s*1.047,1,-3),k(1,0,4,s,1,3)],.028))
   }
   if(kind==='pair'||kind==='flow'){
     const f=kind==='flow',r=tall?.85:wide?1.72:1.23,dx=base*gap*1000
     put(obj('primary','起点',.5-gap,mid,baseArt,[k(0,dx*.78,17,r*.69,.8,-7),k(.18,dx*.35,-6,r*1.08,1,-3),k(.35,0,8,r,1,-6),k(.57,6,-7,r*.96,1,4),k(.78,-7,7,r*.97,1,-5),k(1,5,-4,r,1,3)],.027),
     obj('secondary','对照',.5+gap,mid,baseArt,[k(.218,38,-29,r*.65,0,7),k(.388,0,10,r,1,4,'out'),k(.52,4,-8,r*1.06,1,1),k(.66,-7,4,r*.95,1,-3),k(.85,4,-4,r*1.07,1,4),k(1,2,5,r,1,-1)],.028),
     obj('link','关联符号',.5,mid,[text(f?'→':'&',0,0,tall?41:65,dark?Y:R,tall?37:74,1.4)],move(.3,1),.022))
     if(f)for(let j=0;j<3;j++)put(obj('transfer_'+j,'传递墨点',.5,mid,[oval(0,0,17,17,j%2?A:Y,K,2.3)],
       [k(.14+j*.13,-dx,0,.36,0),k(.25+j*.13,-dx*.65,-r*83,.87,1),k(.47+j*.13,dx*.68,-r*79,1,1,0,'smooth',[-dx*.43,-r*157,dx*.48,-r*154]),k(.61+j*.13,dx,0,.33,0)],.019))
   }
 }
 director.templates.push({scene:id,kind,layout,base})
 scenes.push({id,name:({tall:'竖',compact:'方',wide:'横'})[layout]+' · '+names[kind],stage:{subject:host?'cutout':'none',events,camera,objects:q}})
 rules.rules.push({id,scene:id,label:names[kind],duration:director.seconds,when:'always'})
}
save('manifest.json',manifest);save('Design/theme.json',theme);save('AI/rules.json',rules);save('Scenes/scenes.json',scenes)
