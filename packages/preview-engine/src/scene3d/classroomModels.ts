/** 小球课堂。尺寸用毫米，交给内置模型库前转换为米。相同材质成批合并，便于在 3D 合成里改色。 */
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
type P=[number,number,number]
const tau=Math.PI*2
function kit(){
  const groups=new Map<string,T.BufferGeometry[]>()
  function add(color:string, geo:T.BufferGeometry, x:number,y:number,z:number, rx=0,ry=0,rz=0) {
    const gs=groups.get(color)??[]
    geo.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x,y,z)
    gs.push(geo.index?geo.toNonIndexed():geo)
    groups.set(color,gs)
  }
  function box(c:string,x:number,y:number,z:number,w:number,h:number,d:number,r=0,rz=0,ry=0){
    add(c,r?new RoundedBoxGeometry(w,h,d,2,r):new T.BoxGeometry(w,h,d),x,y,z,0,ry,rz)
  }
  function oval(c:string,x:number,y:number,z:number,w:number,h=w,d=w){
    add(c,new T.SphereGeometry(1,28,18).scale(w,h,d),x,y,z)
  }
  function rod(c:string,a:P,b:P,r:number,t=r){
    const v=new T.Vector3(...b).sub(new T.Vector3(...a))
    const g=new T.CylinderGeometry(t,r,v.length(),20)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),v.normalize()))
    add(c,g,(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2)
  }
  function parts(){
    return Array.from(groups.entries()).map(([color,gs],i)=>{
      const name='色块 '+(i+1)
      return {id:'m'+i,name,geometry:mergeGeometries(gs,false)!.scale(.001,.001,.001),
        material:{name,color,roughness:.61,doubleSided:true,...(color==='#c9f2fb'?{emissive:'#c9f2fb',emissiveIntensity:.62}:{})}}
    })
  }
  return {add,box,rod,oval,parts}
}
const maple='#e5a35a', honey='#ffc47a', oak='#ab633c', dark='#5a3629', paper='#fff5de', jade='#387f77',mint='#86c8ad',navy='#304668',coral='#f06044',gold='#ffc331'
const palette=[coral,gold,mint,'#5b94ce','#fff0cb']
function room(){
  const {box,rod,oval,add,parts}=kit()
  for(const z of [-180,5190]){
    box('#ffe6b7',0,1930,z,8500,3900,140)
    const sign=z<0?1:-1,front=z+sign*82
    box(mint,0,490,front,8500,980,32)
    for(let i=-15;i<=15;i++)box('#70ad99',i*278,480,front+sign*18,10,935,9)
    box(jade,0,968,front+sign*38,8500,68,56,14)
    box(oak,0,80,front+sign*35,8500,160,50)
    // 每个纸旗由两个面构成，有厚度，反打机位也能看见。
    for(let i=-11;i<=11;i++){
      const y=3040+i*i*2.7
      const f=new T.Shape()
      f.moveTo(-103,0);f.lineTo(0,-153);f.lineTo(103,0);f.closePath()
      const x=i*258
      add(palette[(i+15)%5]!,new T.ExtrudeGeometry(f,{depth:8,bevelEnabled:false}),x,y,front+sign*40,0,0,i*.021)
      rod(oak,[x-130,y-i*2.7,front+sign*40],[x+130,y+i*2.7,front+sign*40],6)
    }
  }
  box('#fff5de',0,3750,2500,8540,60,5700)
  for(const x of [-4160,4160]){
    box('#ffe6b7',x,1700,2500,100,4000,5600)
    const u=x*.978
    for(const z of [1050,3470]){
      box('#c9f2fb',u,2050,z,42,2010,2080)
      for(const yy of [1080,2220,3040])box(paper,u*.99,yy,z,85,70,2180,10)
      for(const s of [-1,0,1])box(paper,u*.99,2060,z+s*1040,90,2020,65)
      box(maple,u*.978,1060,z,270,70,2230,14)
    }
  }
  box('#b36a3f',0,-55,2550,8400,74,5300)
  for(let i=0;i<26;i++)box(i%2?'#df9f65':'#eba96f',0,-21,108+i*202,8400,42,199,6)
  // 教室后墙的书架、作业本与彩色收纳箱
  for(const side of [-1,1]){
    const x=side*1310
    box(oak,x,770,4920,2320,1510,190,15)
    for(const y of [125,575,1025,1475])box(honey,x,y,4810,2380,60,405,14)
    for(let i=0;i<3;i++){
      for(let j=0;j<4;j++)box(maple,x-1150+j*765,350+450*i,4830,46,415,330,6)
      for(let j=0;j<3;j++){
        if((i+j)%3===0){
          box(palette[(j+2)%5]!,x-770+j*765,300+i*450,4750,560,289,300,26)
          box(paper,x-770+j*765,316+i*450,4597,166,68,8,3)
        }else for(let k=0;k<6;k++){
          const h=210+((i*127+29*k+18*j)%157)
          box(palette[(i+j+k)%5]!,x-1010+765*j+85*k,160+h/2+i*450,4720,77,h,222,9)
        }
      }
    }
  }
  // 后墙的软木作品栏，画纸、山、夕阳和图钉
  box(oak,0,2240,5000,3820,1170,110,40)
  box('#ca8956',0,2240,4930,3710,1050,60,35)
  for(let j=-2;j<=2;j++){
    const x=j*690
    box(paper,x,2220,4885,559,708,26,11,j*.044)
    box('#97dce9',x,2220,4866,465,490,13,5)
    oval(gold,x-81,2320,4850,77,77,12)
    oval(palette[(j+4)%5]!,x+50,2080,4850,166,90,16)
    oval(jade,x-82,2045,4835,138,61,17)
    oval(coral,x,2543,4848,23)
  }
  // 正面时钟
  rod(jade,[2050,2310,-70],[2050,2310,12],282)
  rod(paper,[2050,2310,12],[2050,2310,32],243)
  for(let i=0;i<12;i++)box(navy,2050+205*Math.sin(tau*i/12),2310+205*Math.cos(tau*i/12),36,13,34,12,3,-tau*i/12)
  rod(navy,[2050,2310,44],[2181,2410,44],12)
  rod(navy,[2050,2310,44],[1947,2380,44],16)
  oval(coral,2050,2310,60,27)
  for(let j=0;j<3;j++){
    const y=2140-j*320
    box(paper,-2110,y,-50,510,269,27,8,.04-j*.05)
    const c=palette[j]!
    if(j===0)oval(c,-2110,y,-29,95,95,10)
    if(j===1)box(c,-2110,y,-29,165,165,17,5,.25)
    if(j===2)for(let i=0;i<3;i++)rod(c,[-2110+113*Math.sin(i*tau/3),y+110*Math.cos(i*tau/3),-24],[-2110+113*Math.sin((i+1)*tau/3),y+110*Math.cos((i+1)*tau/3),-24],14)
  }
  return {parts:parts()}
}
function board(){
  const {box,rod,parts}=kit()
  box(oak,0,0,-58,3380,1980,98,42)
  for(const side of [-1,1]){
    box(honey,side*1639,0,1,75,1938,57,14)
    box(honey,0,side*942,1,3262,78,57,14)
    box(dark,0,side*904,8,3220,12,29,4)
    box(dark,side*1603,0,8,12,1815,30,5)
  }
  box(maple,0,-935,86,3310,54,184,13)
  box(oak,1200,-873,99,248,63,117,12)
  box('#29494c',1200,-899,99,252,22,120,9)
  for(let i=0;i<4;i++)rod([paper,'#ffe950','#fe9396',paper][i]!,[-1340+160*i,-888,94],[-1220+160*i,-888,110],17)
  return {parts:parts()}
}
function desk(){
  const {box,rod,parts}=kit()
  for(const s of [-1,1]){
    box(jade,382*s,317,0,50,600,77,17)
    box(jade,382*s,45,0,82,72,515,15)
    for(const a of [-1,1])box('#284b50',382*s,43,251*a,90,84,83,13)
    rod(jade,[s*306,51,551],[s*306,453,551],28)
  }
  box(maple,0,600,553,765,75,604,32)
  box(oak,0,552,0,841,198,452,15)
  box(honey,0,674,0,974,75,581,26)
  box('#cf8844',0,623,0,928,30,541,10)
  for(const s of [-1,1]){
    box(mint,25+s*112,724,10,230,22,293,9)
    box(paper,25+s*106,744,10,207,28,281,8)
    for(let j=0;j<5;j++)box('#b6cec4',25+s*106,759,j*39-64,146,2,3)
  }
  rod(gold,[-347,730,130],[-301,730,-78],14)
  rod(oak,[-301,730,-78],[-295,730,-107],14,1)
  rod(coral,[-347,730,130],[-352,730,155],15)
  return {parts:parts()}
}
function table(){
  const {box,parts}=kit()
  box(oak,0,515,0,1280,910,497,30)
  box(jade,0,537,258,1136,708,32,15)
  box(honey,0,990,0,1410,110,641,39)
  box(maple,0,92,0,1340,121,573,21)
  return {parts:parts()}
}
function apple(green:boolean){
  const {add,rod,parts}=kit()
  const c=green?'#96d323':'#ee2834'
  const points=Array.from({length:41},(_,i)=>{
    const a=i*Math.PI/40
    return new T.Vector2(165*Math.sin(a)*(1-.14*Math.cos(a)),145-164*Math.cos(a)+23*Math.exp(-a*a*18)-46*Math.exp(-((a-Math.PI)**2)*9))
  })
  add(c,new T.LatheGeometry(points,48),0,0,0)
  rod(dark,[0,262,0],[32,380,9],13,9)
  add('#449642',new T.SphereGeometry(1,28,15).scale(81,30,41),-47,347,7,0,0,-.42)
  return {parts:parts()}
}
function figure(){
  const {oval,rod,parts}=kit()
  // 面向 +Z，向左转后同一侧的上下肢在镜头里重合。
  for(const s of [-1,1]){
    const x=s*69
    oval(navy,x,31,40,65,32,100)
    rod('#bd7642',[x,60,0],[x,405,0],43,54)
    oval(maple,x,223,0,48)
    rod(honey,[s*154,519,61],[s*154,274,162],35,31)
    oval(maple,s*154,527,61,48)
    oval(honey,s*154,270,166,40)
  }
  oval(navy,0,373,0,148,89,86)
  rod('#f0802f',[0,366,0],[0,567,68],120,129)
  rod(oak,[0,530,61],[0,651,95],50)
  oval(honey,0,729,119,137,147,131)
  oval(maple,0,710,246,27,25,27)
  for(const s of [-1,1])oval(dark,51*s,746,239,12,15,11)
  rod(jade,[0,820,119],[0,841,119],161)
  oval(jade,0,845,109,123,84,128)
  oval(gold,0,929,109,22)
  return {parts:parts()}
}
function hand(chalk:boolean){
  const {oval,rod,parts}=kit()
  oval('#ef2730',0,0,0,69)
  if(chalk){
    rod('#fff9e5',[132,62,-160],[-66,-31,80],18,21)
    rod('#ffc02b',[-36,-17,44],[-59,-28,72],21)
  }
  return {parts:parts()}
}
export const SCHOOL_MODELS=[
  ['classroom','教室 · 书架和窗',room],['blackboard','黑板 · 粉笔槽',board],['pupil','木课桌 · 笔记本',desk],
  ['lectern','演示讲台',table],['redapple','红苹果',()=>apple(false)],['greenapple','青苹果',()=>apple(true)],
  ['woodfigure','关节小木人',figure],['writehand','老师的粉笔手',()=>hand(true)],['roundhand','老师的圆球手',()=>hand(false)]
] as const

