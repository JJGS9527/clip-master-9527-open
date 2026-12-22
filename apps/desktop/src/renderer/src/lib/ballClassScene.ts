/** 风格 9。课堂完全由可编辑的合成节点构成。镜头/手/身体的单位为毫米，台本按 30fps 保存。 */
import type { Scene3d, Scene3dParam } from '@kb/project-schema'
import { loadModelAsset, schoolStrokes, chalkPoint } from '@kb/preview-engine'
import { addNode, attachToScene, connect } from './scene3dGraph'
import { buildModelImport } from './scene3dModelBuild'
import scores from './classScores.json'

type V=[number,number,number]
type Lesson='a'|'r'
type Params=Record<string,Scene3dParam>
type Pose=[number,number,number,number,number,number,number]
type Pair=[number,number]
export const classTitles={a:'1+1 等于多少？',r:'“人”字是怎么来的？'}
export const classScores=scores
const mid=(a:number,b:number,u:number)=>a+(b-a)*u
const step=(v:number)=>Math.max(0,Math.min(1,v))
const bend=(v:number)=>{const t=step(v);return t*t*(3-2*t)}
function sample(t:number,points:Pair[],smooth=true){
  const i=points.findIndex(a=>a[0]>t)
  if(i===0)return points[0]![1]
  if(i<0)return points[points.length-1]![1]
  const a=points[i-1]!,b=points[i]!,k=(t-a[0])/(b[0]-a[0])
  return mid(a[1],b[1],smooth?bend(k):k)
}
export async function buildClassroom(lesson:Lesson,comp:{width:number;height:number;fps:number},subtitles=true){
  const {fps,width,height}=comp
  const ren=lesson==='r', score=scores[lesson], frames=Math.round(score.frames*fps/30),D=frames/fps
  let g:Scene3d={version:1,nodes:[],links:[]}
  const node=(type:string,name:string,params:Params,x:number,y:number)=>{
    const a=addNode(g,type,x,y,{name,params});g=a.graph;return a.id
  }
  const edit=(id:string,params:Params)=>{
    g={...g,nodes:g.nodes.map(n=>n.id===id?{...n,params:{...n.params,...params}}:n)}
  }
  const wire=(a:string,b:string,c:string,d:string)=>{g=connect(g,[a,b],[c,d])}
  const attach=(id:string)=>{g=attachToScene(g,id);return id}
  // 去掉直线上多余的采样点，保留笔尖拐点与硬切前后一帧。
  const key=(fn:(t:number,f:number)=>number,eps=.04):Scene3dParam=>{
    const values=Array.from({length:frames},(_,f)=>Math.round(fn(f/fps,f)*1000)/1000)
    if(values.every(v=>v===values[0]))return values[0]!
    const chosen=[0]
    const split=(a:number,b:number)=>{
      let diff=eps,at=0
      for(let i=a+1;i<b;i++){
        const d=Math.abs(values[i]!-mid(values[a]!,values[b]!, (i-a)/(b-a)))
        if(d>diff){diff=d;at=i}
      }
      if(at){split(a,at);chosen.push(at);split(at,b)}
    }
    split(0,frames-1);chosen.push(frames-1)
    return {keys:chosen.map(frame=>({frame,value:values[frame]!,ease:'linear'}))}
  }
  const k=(points:Pair[])=>key(t=>sample(t,points),.15)
  const base=node('merge3d','教室',{},800,100)
  const render=node('render3d','课堂镜头',{style:'standard',toneMapping:'neutral',exposure:.08},1060,110)
  const output=node('output','输出',{},1910,120)
  wire(base,'scene',render,'scene')
  wire(render,'image',output,'image')
  attach(node('studio','午后窗光',{background:'#ffeed7',shadowOpacity:39,shadowSoftness:6,keyElevation:51,keyAzimuth:229,keyIntensity:1.22},380,-790))
  let row=0
  const object=async(file:string,name:string,pos:V,angle=0,scale=1)=>{
    const asset=await loadModelAsset('builtin:office-'+file)
    if(!asset)throw Error('未加载课堂模型 '+name)
    const built=buildModelImport(g,asset,{x:-1950,y:row*265},null,comp,{position:pos,rotationY:angle,scale,name})
    const group=built.group||built.root
    g={...built.graph,nodes:built.graph.nodes.map(n=>n.id===group?{...n,name,x:-235-(row%2)*245,y:Math.floor(row/2)*142-850}:n)}
    row++
    return built.root
  }
  const boardY=1700
  await object('classroom','教室 · 书架和窗',[0,0,0])
  await object('blackboard','黑板和粉笔槽',[0,boardY,0])
  const panel=g.nodes.find(n=>n.params?.file==='builtin:office-blackboard'&&n.params?.part==='screen')
  const texture=g.links.find(l=>l.to[0]===panel?.id&&l.to[1]==='baseColor')?.from[0]
  if(!texture)throw Error('黑板纹理没有接入')
  const curve:Pair[]=ren?
   [[0,0],[3,10],[5.65,16],[7.8,21],[10.7,23],[13.97,34],[14.87,37],[15.68,45],[16.01,48],[16.62,54],[17.61,55],[19.77,60],[20.3,61],[22.66,67],[23.5,69],[24.57,74],[25.31,82],[25.64,85],[26.35,93],[D,100]]:
   [[0,0],[2,7],[3.18,10],[5.7,21],[6.1,23],[8.1,28],[10.3,33],[12.45,38],[13.22,39],[13.54,43],[13.68,46],[13.99,50],[15,53],[15.38,54],[16.12,59],[17,63],[18.8,69],[20.25,74],[21.28,86],[21.81,90],[D,100]]
  const progress=(t:number)=>sample(t,curve,false)
  const board=node('schoolBoard','手绘板书 · '+classTitles[lesson],{lesson,progress:key(progress,.001)},-955,-660)
  edit(texture,{flipY:'on'})
  wire(board,'image',texture,'image')
  await object('lectern','演示讲台',[475,0,821])
  if(ren){
    const toy=await object('woodfigure','小木人 · 看侧面',[465,1045,821])
    edit(toy,{scale:k([[0,0],[5.66,0],[6.07,108],[6.23,100],[13.55,100],[14.34,0]]),
      rotationY:k([[0,0],[6.49,0],[7.19,-95],[7.44,-90],[10.1,-90],[10.8,-81],[12.9,-90]]), positionX:k([[0,465],[10.35,465],[11.2,733]])})
  }else{
    for(const i of [0,1]){
      const t=i?12:10.30,q=i?16.18:15.41
      const a=await object(i?'greenapple':'redapple',i?'青苹果 · 第二个':'红苹果 · 第一个',[i?832:95,1045,818])
      edit(a,{positionX:k([[0,i?1011:-78],[t-.47,i?1011:-78],[t,i?832:95],[13.91,i?832:95],[14.77,i?661:289]]),
        positionY:key(v=>{
          const z=v-t
          if(z<0)return 1045+930*(1-step((z+.52)/.52)**2)
          if(z<.25)return 1045+64*Math.sin(Math.PI*z/.25)
          return 1045+154*Math.sin(Math.PI*step((v-q)/.40))
        }),rotationY:k([[t-.5,95],[t,-19],[t+.23,0],[14,i?0:20],[15,i?-40:38]]),
        scale:k([[0,0],[t-.58,0],[t-.43,100],[18.67,100],[19.2,0]])})
    }
  }
  // 整个老师挂在同一个父节点上。粉笔手相对球心活动，任何时候都不会被留在黑板另一头。
  const parent=attach(node('empty','小讲师老师 · 整体走位',{displaySize:250},389,-512))
  const child=(id:string,slot:number)=>{
    g={...g,links:g.links.filter(l=>!(l.from[0]===id&&l.to[0]===base))}
    wire(id,'scene',parent,'in'+slot)
  }
  const voice=(id:number)=>{
    const m=new Array<number>(score.frames).fill(0)
    const turns=score.lines.filter(l=>l.id===id)
    for(const l of turns)l.mouth.forEach((v,i)=>{m[l.a+i]=v})
    const jaw=(t:number)=>{
      const j=Math.round(t*30)
      return .16*(m[j-1]||0)+.67*(m[j]||0)+.17*(m[j+1]||0)
    }
    const act=(t:number)=>turns.reduce((v,l)=>Math.max(v,bend((t-l.a/30+.15)/.21)*bend((l.b/30+.15-t)/.23)),0)
    return {mouthOpen:key(jaw,1),mouthWidth:key(t=>98+act(t)*10*Math.sin(t*14),.8),talk:0,
      lookX:key(t=>19*Math.sin(2.9*t+id)+12*Math.sin(t*1.2),.7),lookY:key(t=>10*Math.sin(t*3.23+id),.7),idle:32,
      happy:key(t=>7+27*act(t),.8),surprised:key(t=>turns.reduce((v,l)=>Math.max(v,47*Math.sin(Math.PI*step((t-l.a/30+.13)/.51))),0),.8)}
  }
  const teacher=node('character','小讲师 · 红球老师',{fruit:'glassesBall',ballHands:false,hop:'off',bodyColor:'#e42128',positionY:-300,...voice(0),idle:0},52,-716)
  child(teacher,1)
  const left=await object('roundhand','左手 · 示意',[0,0,0])
  const right=await object('writehand','右手 · 握粉笔',[0,0,0])
  child(left,2);child(right,3)
  const strokes=schoolStrokes[lesson]
  const pose=(t:number)=>{
    const u=progress(t)
    const main=ren?sample(t,[[0,-825],[2.8,-1040],[5.6,-1050],[6.3,-825],[6.66,-1315],[10.52,-1165],[11.05,-814],[14,-1000],[17.7,-1090],[22,-799],[24,-350],[26.85,-1020],[29.74,-1126],[D,-1141]]):
      sample(t,[[0,-1150],[2,-1170],[6,-1120],[8.8,-811],[10.40,-770],[11.08,-1220],[12.61,-1238],[15.38,-1270],[17.28,-1270],[18.9,-1050],[19.86,-12],[21.86,-460],[23.5,-871]])
    const height=ren?1505:1515
    let i=strokes.findIndex(s=>u<=s.b)
    if(i<0)i=strokes.length-1
    const s=strokes[i]!,prev=strokes[i-1]
    const from=(i:number)=>curve.find(c=>c[1]===i)![0]
    const near=prev&&u<s.a&&from(s.a)-from(prev.b)<1?1:strokes.reduce((v,h)=>Math.max(v,bend((t-from(h.a)+.67)/.67)*bend((from(h.b)+.63-t)/.63)),0)
    let [x,y]=chalkPoint(s,u)
    let lift=0
    if(u<s.a&&prev){
      const z=(u-prev.b)/(s.a-prev.b)
      const before=chalkPoint(prev,prev.b)
      x=mid(before[0],x,bend(z));y=mid(before[1],y,bend(z))
      lift= Math.sin(Math.PI*z)*55
    }
    if(prev&&u<prev.b+.00001){[x,y]=chalkPoint(prev,prev.b)}
    // 下一笔很远时，先收笔再走过去。两组笔画之间老师可回身提问。
    // 两组之间只取相邻的落笔端点。短笔画的回收时间可能相互重叠。
    if(prev&&u<s.a&&from(s.a)-from(prev.b)>1.4){
      if(t<from(prev.b)+.63){[x,y]=chalkPoint(prev,prev.b);lift=0}
      else if(t>from(s.a)-.67){[x,y]=chalkPoint(s,s.a);lift=0}
    }
    const dy=Math.max(-78,Math.min(78,(457-y)*.55)),dx=Math.min(346+9*Math.cos(x/124),Math.sqrt(404**2-172**2-dy**2))
    const show=Math.sin(t*4.1)*27+65*Math.sin(t*1.61)
    return {
      x:mid(main,(x-800)*2-132-dx,near),
      y:mid(height+Math.sin(t*3.3)*23+13*Math.sin(t*7.1),boardY+(450-y)*2-62-dy,near),
      z:mid(475,332,near),
      yaw:mid(12+12*Math.sin(t*1.7),108,near),
      hx:mid(354,dx,near),hy:mid(-102+.86*show,dy,near),hz:mid(78,-172+lift,near),
      lx:mid(-345,-257,near),ly:mid(-88+64*Math.cos(t*3.1),-124,near),lz:mid(27,255,near)
    }
  }
  const takes=Array.from({length:frames},(_,f)=>pose(f/fps))
  const val=(p:keyof ReturnType<typeof pose>)=>key((_,f)=>takes[f]![p],.08)
  edit(parent,{positionX:val('x'),positionY:val('y'),positionZ:val('z')})
  edit(teacher,{rotationY:val('yaw')})
  edit(left,{positionX:val('lx'),positionY:val('ly'),positionZ:val('lz')})
  edit(right,{positionX:val('hx'),positionY:val('hy'),positionZ:val('hz')})

  const kids=['winkingBall','laughingBall','surprisedBall','angryBall']
  const names=['小黄 · 抢答','小蓝 · 提问','小绿 · 听讲','小紫 · 思考']
  for(const [i,fruit] of kids.entries()){
    const front=i<2,x=(i%2?-1:1)*(front?604:703),z=front?2450:3750
    await object('pupil','第'+(i+1)+'组 · 课桌',[x,0,z-537])
    const lines=score.lines.filter(l=>l.id===i+1)
    const jump=(t:number)=>lines.reduce((a,l)=>a+Math.sin(Math.PI*step((t-l.a/30+.12)/.51)),0)
    const t0=ren?3.06:2.02
    const duo=ren?28.51:23.8
    const raised=i===0?[[t0-.19,0],[t0+.12,96],[t0+.82,94],[t0+1.18,0]]:i===1?[[duo-.08,0],[duo+.16,92],[duo+.77,80],[duo+1,0]]:[]
    const side=i%2?1:-1
    const id=node('character',names[i]!,{
      fruit,scale:front?86:81,positionX:x,positionY:key(t=>641+78*jump(t)+9*Math.sin(3.7*t+i*2),.25),positionZ:z,
      rotationY:key(t=>180+-side*(11+5*Math.cos(1.33*t+i)+sample(t,[[duo-.3,0],[duo+.17,11],[D,3]])),.3),
      rotationZ:key(t=>side*(3*Math.sin(t*2.41+i)+6*jump(t)),.26),
      ballHands:true,handSize:88,hop:'off',eyeOpen:100,smile:68,...voice(i+1),
      ...(front?{gesture:'wave',gestureSide:'right',gestureAmount:k([[0,0],...raised as Pair[]])}:{}),
      ...(i===3?{think:65}:i===2?{happy:49}:{}),
      ...(i===0?{proud:k([[t0-.1,0],[t0+.42,60],[t0+1.35,10],[t0+1.63,0]])}:{})
    },326,90+i*171)
    attach(id)
  }
  const shots:Array<[number,Pose]>=[]
  // 画面宽度决定焦距。反打时从讲台后面拍学生，学生的视线回到老师身上。
  const shot=(t:number,x:number,y:number,w:number,side=0,up=0,z=0,dist=3450)=>{
    const actual=w*Math.max(1,Math.min(1.42,(width/height)/(16/9)))
    shots.push([t,[x+side,y+up,z+dist,x,y,z,36*Math.hypot(side,up,dist)/actual]])
  }
  const kidsShot=(t:number,pupil=0)=>shot(t,pupil*571,917,pupil?1540:2470,-pupil*263,186,2360,-1170)
  if(ren){
    shot(0,-84,1742,3580,190,94)
    kidsShot(2.99,1);kidsShot(4.58)
    shot(5.76,0,1480,3230,205,140,560,2400)
    shot(6.52,464,1501,1960,0,16,844,2480)
    kidsShot(7.71,-1)
    shot(8.86,462,1498,1990,32,99,769,2350)
    shot(10.68,0,1670,3560,54,24)
    shot(13.93,-534,1600,2860,479,29)
    kidsShot(17.4,1)
    shot(18.58,-150,1650,3480,-147,25)
    shot(20.01,0,1275,5650,-62,155,0,4350)
    shot(21.46,0,1648,3690,0,100)
    shot(23.25,485,1680,2990,460,1)
    shot(26.42,42,1615,3500,36,110);kidsShot(27.27,-1);kidsShot(28.45)
    shot(30.23,0,1635,3970,122,190)
  }else{
    shot(0,0,1275,5720,147,145,0,4360)
    shot(.84,0,1656,3860,138,230)
    kidsShot(1.93,1)
    shot(3.43,-251,1719,3470,102,57)
    kidsShot(5.03)
    shot(6,-201,1753,3560,-147,10)
    shot(8.96,-34,1484,2860,-123,213,540,2370)
    shot(10.64,463,1269,1690,145,437,845,2500)
    shot(12.93,-481,1734,2780,588,56)
    kidsShot(14.1,-1)
    shot(15.21,461,1300,1940,138,619,823,2060)
    kidsShot(17.32,1)
    shot(18.91,34,1841,3450,520,105)
    shot(21.58,57,1660,3670,205,250)
    shot(22.52,0,1360,5610,-210,145,0,4320)
    kidsShot(23.67,-1);kidsShot(25.14)
  }
  const cameraAt=(t:number,j:number)=>{
    let i=shots.findIndex(a=>a[0]>t)
    if(i<0)i=shots.length
    const [start,p]=shots[i-1]!
    const t1=shots[i]?.[0]??D
    const u=(t-start)/(t1-start),pan=(i%2?1:-1)
    return p[j]!+(j===0?pan*98*u:j===1?21*Math.cos(u*Math.PI):j===6?p[6]*.055*bend(u):0)
  }
  const cp:Params={mode:'target'}
  ;['positionX','positionY','positionZ','targetX','targetY','targetZ','focal'].forEach((s,j)=>{cp[s]=key(t=>cameraAt(t,j),.022)})
  const cam=node('camera','课堂机位 · 师生正反打',cp,804,-195)
  wire(cam,'camera',render,'camera')
  if(subtitles){
    const stack=node('layers2d','课堂对白',{},1590,130)
    const params:Params={}
    for(const [i,l] of score.lines.entries()){
      const txt=node('text',['老师','小黄','小蓝'][l.id]+' · 第'+(i+1)+'句',{
        text:l.text,color:['#fffbea','#ffe883','#9eeaff'][l.id]!,size:Math.round(Math.min(height*.059,width*.84/l.text.length)),weight:'800',
        strokeWidth:Math.max(3,Math.round(height*.009)),strokeColor:'#172438',align:'center',font:'Microsoft YaHei'
      },1210+(i%2)*180,370+Math.floor(i/2)*158)
      const name='in'+(i+1)
      wire(txt,'image',stack,name)
      params[name+'_offsetY']=Math.round(height*.389)
      params[name+'_opacity']=key(t=>100*bend((t-l.a/30+.075)/.076)*bend((l.b/30+.067-t)/.083))
    }
    edit(stack,params)
    wire(render,'image',stack,'in'+(score.lines.length+1));wire(stack,'image',output,'image')
  }else wire(render,'image',output,'image')
  return {graph:g,frames,shots:shots.length,board,teacher,parent,right,cam}
}
