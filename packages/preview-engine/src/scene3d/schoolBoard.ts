import type { ScienceBoard } from './scienceBoard'
type Pt=[number,number]
type Stroke={a:number;b:number;pts:Pt[]}
const clamp=(t:number)=>Math.min(1,Math.max(0,t))
function bez(a:Pt,b:Pt,c:Pt,d:Pt):Pt[]{
  return Array.from({length:43},(_,i)=>{
    const u=i/42,v=1-u
    const f=(k:0|1)=>v*v*v*a[k]+3*v*v*u*b[k]+3*v*u*u*c[k]+u*u*u*d[k]
    return [f(0),f(1)]
  })
}
// 1600×900 板面。写字和手的位置共享弧长插值，抬笔间隔不连线。
export const schoolStrokes:Record<'a'|'r',Stroke[]>={
  a:[
    {a:39,b:43,pts:[[591,291],[591,439]]},
    {a:46,b:50,pts:[[515,362],[665,362]]},
    {a:74,b:86,pts:[...bez([1130,317],[1140,194],[1345,249],[1276,347]),...bez([1276,347],[1251,383],[1160,419],[1126,462]),[1309,462]]}
  ],
  r:[
    {a:37,b:45,pts:bez([635,246],[740,398],[758,486],[750,610])},
    {a:48,b:54,pts:bez([691,341],[679,405],[633,506],[586,547])},
    {a:74,b:82,pts:bez([1188,254],[1171,427],[1129,536],[982,609])},
    {a:85,b:93,pts:bez([1172,354],[1203,460],[1265,566],[1380,605])}
  ]
}
const dist=(p:Pt,q:Pt)=>Math.hypot(p[0]-q[0],p[1]-q[1])
function partial(points:Pt[],u:number):Pt[]{
  const out=[points[0]!]
  let left=clamp(u)*points.reduce((s,q,i)=>i?s+dist(points[i-1]!,q):0,0)
  for(let i=1;i<points.length;i++){
    const p=points[i-1]!,q=points[i]!,seg=dist(p,q)
    if(left<seg){
      const t=left/seg
      out.push([p[0]+t*(q[0]-p[0]),p[1]+t*(q[1]-p[1])])
      break
    }
    out.push(q);left-=seg
  }
  return out
}
export function chalkPoint(s:Stroke,v:number):Pt{
  const part=partial(s.pts,(v-s.a)/(s.b-s.a))
  return part[part.length-1]!
}
let dust:HTMLCanvasElement|undefined
function texture(){
  if(dust)return dust
  const c=document.createElement('canvas'); c.width=800;c.height=450
  const g=c.getContext('2d')!
  let seed=7917
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  for(let i=0;i<33000;i++){
    g.fillStyle=i%2?'rgba(245,248,213,.056)':'rgba(8,30,23,.07)'
    g.fillRect(rand()*800,rand()*450,rand()*1.8,rand()*1.3)
  }
  for(let i=0;i<42;i++){
    g.strokeStyle='rgba(229,253,219,.013)';g.lineWidth=rand()*19+1;g.lineCap='round'
    const x=rand()*800,y=rand()*450
    g.beginPath();g.moveTo(x,y);g.quadraticCurveTo(x+92,y-37,x+134,y-31);g.stroke()
  }
  dust=c
  return c
}
export function drawSchoolBoard(g:CanvasRenderingContext2D,d:ScienceBoard){
  const p=d.progress,ren=d.demo==='classRen',W=d.ink,Y=d.accent,G=d.secondary,R='#ff9b82'
  g.save();g.setTransform(g.canvas.width/1600,0,0,g.canvas.height/900,0,0)
  g.fillStyle=d.paper;g.fillRect(0,0,1600,900)
  const bg=g.createRadialGradient(880,340,80,800,430,944)
  bg.addColorStop(0,'rgba(106,174,137,.12)');bg.addColorStop(1,'rgba(1,13,19,.27)')
  g.fillStyle=bg;g.fillRect(0,0,1600,900)
  g.lineCap='round';g.lineJoin='round'
  const path=(pts:Pt[],w=8,c=W,u=1)=>{
    if(u<=0)return
    const points=u<1?partial(pts,u):pts
    g.strokeStyle=c;g.lineWidth=w
    g.beginPath();points.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.stroke()
    g.save();g.globalAlpha*=.45;g.lineWidth=w*.21
    g.beginPath();points.forEach(([x,y],i)=>i?g.lineTo(x+1.5,y+w*.53+1.6*Math.sin(i)):g.moveTo(x,y+w*.53));g.stroke()
    g.restore()
  }
  const text=(v:string,x:number,y:number,n=54,c=W)=>{
    g.font='bold '+n+'px "KaiTi","STKaiti","Microsoft YaHei",sans-serif'
    g.textAlign='center';g.textBaseline='middle';g.fillStyle=c;g.fillText(v,x,y)
  }
  const alpha=(v:number,f:()=>void)=>{if(v<=0)return;g.save();g.globalAlpha*=clamp(v);f();g.restore()}
  const star=(x:number,y:number,r:number,c=Y)=>{
    path(Array.from({length:11},(_,i)=>[x+Math.sin(i*.628)*(i%2?.47:1)*r,y-Math.cos(i*.628)*(i%2?.47:1)*r]),5,c)
  }
  const ring=(x:number,y:number,w:number,h:number,c:string,u=1)=>path(Array.from({length:56},(_,i)=>[x+w*Math.cos(i*.117),y+h*Math.sin(i*.117)-7*Math.cos(i*.117)]),7,c,u)
  const tween=(a:number,b:number)=>clamp((p-a)/(b-a))
  text(ren?'识字课':'数学课',181,96,54,G)
  path([[71,138],[185,132],[280,135]],5,G)
  text(ren?'“人” 字是怎么来的？':'一 加 一  等 于 几 ？',861,110,74,W)
  star(1416,108,34);star(1495,69,17,G)
  path([[335,174],[930,171],[1490,175]],3,'#669689')
  if(!ren){
    const one=(x:number)=>path([[x-57,315],[x,261],[x-2,460]],21,W)
    one(391);one(797)
    for(const j of [330,400])path([[918,j],[1048,j]],17,W)
    alpha(1-tween(8,11)+tween(23,27)-tween(35,39),()=>{
      path([[591,291],[591,439]],18,Y);path([[515,362],[665,362]],18,Y)
    })
    alpha(1-tween(69,73),()=>{
      path(bez([1156,315],[1151,186],[1420,274],[1257,358]),21,Y)
      path([[1257,358],[1222,379],[1222,399]],21,Y)
      ring(1221,458,10,10,Y)
    })
    alpha(tween(8,13)*(1-tween(23,26)),()=>{text('11 ?',610,643,138,Y);ring(614,644,214,99,R,tween(12,19))})
    alpha(tween(24,28)*(1-tween(35,38)),()=>ring(591,361,126,123,R))
    const apple=(x:number,y:number,c:string,t:number)=>{
      if(t<=0)return
      g.save();g.translate(x,y)
      path([...bez([0,-41],[-106,-93],[-77,100],[0,69]),...bez([0,69],[87,104],[109,-94],[0,-41])],9,c,t)
      path([[0,-47],[-6,-87]],7,Y,t)
      path(bez([1,-54],[52,-52],[48,-103],[1,-54]),6,G,t)
      path([[-40,-20],[-45,-8]],6,W,t)
      g.restore()
    }
    apple(392,651,R,tween(64,67));apple(796,651,'#c0f784',tween(65,68))
    path([[548,641],[634,641]],10,G,tween(64,68));path([[591,597],[591,684]],10,G,tween(64,68))
    alpha(tween(65,68),()=>{text('1',393,797,65);ring(393,794,48,46,G,tween(54,59))})
    alpha(tween(65,68),()=>{text('2',798,797,65);ring(798,794,48,46,G,tween(59,64))})
    alpha(tween(65,69),()=>{path([[922,646],[1033,646],[1003,622],[1033,646],[1001,670]],9,G);apple(1162,645,R,1);apple(1323,645,'#c0f784',1)})
    path([[1108,509],[1210,502],[1328,508]],8,Y,tween(86,89))
  }else{
    const strokes=schoolStrokes.r
    alpha((1-tween(14,18)),()=>{
      g.save();g.translate(-313,0)
      for(const s of strokes.slice(2))path(s.pts,28,Y)
      g.restore();text('两条腿？',831,705,70,G)
      path([[1039,643],[1126,692],[1118,659],[1126,692],[1084,696]],7,R,tween(1,7))
    })
    alpha(tween(19,26),()=>{
      alpha(1-.72*tween(34,44),()=>{
        ring(647,279,49,54,W)
        path([[677,325],[716,452],[718,603],[668,606]],17,W)
        path([[678,349],[599,496]],15,Y)
      })
      if(p<37)text('侧面',664,735,53,G)
      alpha(tween(23,27)*(1-tween(35,38)),()=>{
        text('手臂',403,410,52,Y)
        path([[479,405],[546,410],[589,453],[584,424],[589,453],[555,448]],7,Y)
        text('身体',1004,461,51,G)
        path([[930,457],[770,470],[802,486],[770,470],[795,450]],7,G)
      })
    })
    alpha(tween(37,44),()=>{text('古字形示意',676,734,50,W);star(484,734,17)})
    alpha(tween(54,58)*(1-tween(66,72)),()=>{
      ring(630,447,108,142,Y,tween(55,61))
      text('手臂',958,409,58,Y);path([[882,406],[759,414],[793,389],[759,414],[789,431]],7,Y)
    })
    alpha(tween(59,65)*(1-tween(69,73)),()=>{text('象 形',1198,577,94,G);path([[1082,654],[1297,649]],6,Y,tween(62,67))})
    alpha(tween(69,73),()=>{
      path([[802,424],[911,424],[882,397],[911,424],[882,451]],8,G)
      g.save();g.setLineDash([12,14])
      for(const x of [968,1181,1394])path([[x,222],[x,644]],3,'#80a996')
      for(const y of [222,433,644])path([[968,y],[1394,y]],3,'#80a996')
      g.restore()
      text('今天的写法',1185,725,52,G)
      if(p>78)text('撇',1034,297,45,Y)
      if(p>90)text('捺',1316,363,45,W)
    })
  }
  schoolStrokes[ren?'r':'a'].forEach((s,i)=>path(s.pts,ren?21:19,ren&&i%2===0?W:Y,(p-s.a)/(s.b-s.a)))
  g.drawImage(texture(),0,0,1600,900)
  g.restore()
}
