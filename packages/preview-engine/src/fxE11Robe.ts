import { coverAt } from './fxAdHost'
import { numParam, type MotionValues } from './motionParams'
import { P } from './motionLib/kit'
import type { Pict } from './fxWgKit'

// 旧工程仍按单路全身染色。新版按当前帧的透明层定位发丝、肩、腰和下摆。
const live = [{ key: 'treatment', not: ['classic'] }]
const when = [...live, { key: 'bodyZones', is: [true] }]
export const robeParams = () => [
  { ...P.flag('bodyZones','分区显影',false), when: live },
  { ...P.image('img2','山野纹理（可选）'), when },
  { ...P.image('img3','夜灯纹理（可选）'), when },
  { ...P.num('lightY','亮带纵向偏移／人高',0,-.35,.35,.005), when },
  { ...P.num('lightSpan','亮带纵向倍率',1,.42,1.85,.01), when },
  { ...P.num('liveMix','实拍纹理强度',.86,0,1,.01), when },
  { ...P.num('liveZoom','纹理取景倍率',1,.66,2.8,.01), when:[...when,{key:'liveMix',not:[0]}] },
  { ...P.num('personMix','原片透出量',.08,0,.9,.01), when },
]

let probe: CanvasRenderingContext2D | null | undefined
function measurements(fg:Pict,w:number,h:number){
  const rows=Math.min(280,Math.max(54,Math.round(192*h/w)))
  if(!probe){
    const c=document.createElement('canvas')
    c.width=192
    probe=c.getContext('2d',{willReadFrequently:true})
  }
  const g=probe
  if(!g)return {cx:w/2,top:0,height:h}
  if(g.canvas.height!==rows)g.canvas.height=rows
  g.clearRect(0,0,192,rows)
  coverAt(g,fg.img,fg.iw,fg.ih,0,0,192,rows,.5,.5)
  const a=g.getImageData(0,0,192,rows).data
  // 压缩在边上偶尔留下少量低透明度像素，按覆盖面积裁去离散噪声。
  const weight=new Int32Array(rows)
  let sum=0, x=0
  for(let j=0;j<rows;j++)for(let i=0;i<192;i++){
    const u=a[4*(j*192+i)+3]
    if(u<96)continue
    weight[j]+=u;sum+=u;x+=u*(i+.5)
  }
  if(!sum)return null
  let top=0,bottom=rows-1
  for(let s=0;top<bottom&&s+weight[top]<sum*.004;top++)s+=weight[top]
  for(let s=0;bottom>top&&s+weight[bottom]<sum*.004;bottom--)s+=weight[bottom]
  return {cx:x*w/(sum*192),top:top*h/rows,height:(bottom-top+1)*h/rows}
}

type Band=Array<[number, string]>
// 依次为日落、水草、黄昏、绿光、金浪、霓虹、白沫、浅滩、蓝冰、火线、灯影、金边和红霞。
// 坐标沿人物高度归一化，取景改变时亮带仍落在同一身体部位。第 0 个状态直接透原片。
const bands:Band[]=[
  [],
  [[0,'#ffbf59'],[.071,'#ed9426'],[.093,'#ad360f'],[.37,'#902c13'],[.438,'#ffad79'],[.485,'#cc5430'],[.60,'#702016'],[1,'#300e13']],
  [[0,'#cbdff6'],[.23,'#a3c2d5'],[.31,'#697a71'],[.41,'#828239'],[.49,'#23431b'],[.65,'#122408'],[.78,'#283806'],[.83,'#508c0c'],[1,'#195b04']],
  [[0,'#fffae9'],[.16,'#ffd350'],[.32,'#ffb000'],[.55,'#ffb012'],[.68,'#ff8209'],[.82,'#733417'],[1,'#3a160c']],
  [[0,'#12634f'],[.32,'#0fbb81'],[.53,'#2affbe'],[.76,'#00bf83'],[1,'#104339']],
  [[0,'#080507'],[.19,'#1c0906'],[.31,'#6b2609'],[.476,'#ff9700'],[.72,'#ffda55'],[1,'#ff7e00']],
  [[0,'#480518'],[.11,'#d90026'],[.34,'#ff1256'],[.62,'#c50062'],[.69,'#ee028c'],[.74,'#5b1a55'],[1,'#082b84']],
  [[0,'#fffdf6'],[.21,'#f7f3dc'],[.32,'#bbbca4'],[.49,'#79744f'],[.57,'#30302c'],[.8,'#181521'],[1,'#08080a']],
  [[0,'#a6a7a0'],[.155,'#aab4b4'],[.21,'#2a3944'],[.315,'#1a2429'],[.39,'#a59e91'],[.46,'#f5eadd'],[.534,'#969793'],[.583,'#29272a'],[1,'#0c0e14']],
  [[0,'#053965'],[.2,'#2d6987'],[.26,'#b4e3f3'],[.31,'#204a62'],[.372,'#baedfa'],[.6,'#92d4e6'],[.82,'#59abc6'],[1,'#416984']],
  [[0,'#ffbf00'],[.13,'#ff6600'],[.22,'#e92501'],[.31,'#651806'],[.399,'#160609'],[.83,'#080206'],[1,'#2b0704']],
  [[0,'#fffbf6'],[.11,'#d7e6e4'],[.19,'#16111d'],[.244,'#090b0f'],[.49,'#fa2c00'],[.68,'#ff631e'],[.8,'#d11e04'],[1,'#ef470f']],
  [[0,'#a77a27'],[.135,'#fff4be'],[.23,'#c18c2a'],[.41,'#53402a'],[.69,'#1f1819'],[1,'#0a0c10']],
  [[0,'#23040c'],[.31,'#67090e'],[.60,'#a00c0b'],[.74,'#df2312'],[.87,'#ed551b'],[.952,'#ffd784'],[1,'#571206']]
]
const textures=[0,0,1,0,1,0,2,1,0,0,2,2,1,2]
export function paintRobe(g:CanvasRenderingContext2D, w:number,h:number, fg:Pict,
                          src:Pict[], i:number,t:number, ink:string,v:MotionValues){
  const marks=measurements(fg,w,h)
  if(!marks)return
  const {cx,height}=marks
  const center=marks.top+(.5+numParam(v,'lightY',0))*height
  const span=height*numParam(v,'lightSpan',1)
  const start=center-span/2
  const gradient=g.createLinearGradient(cx,start,cx,center+span/2)
  for(const [y,color]of bands[i])gradient.addColorStop(y,color)
  g.fillStyle=gradient;g.fillRect(0,0,w,h)
  if(i===4||i===5||i===10){
    // 沿斜向波峰覆盖少量高光。右缘较暗，让双腿和手腕保留深浅。
    g.save()
    g.translate(cx,center+span*(i===10?-.319:i===4?.024:.24))
    g.rotate(i===10?.54:i===4?-.25:.05)
    g.scale(i===10?1:.22,i===10?.14:1)
    const glow=g.createRadialGradient(0,0,0,0,0,span*.47)
    glow.addColorStop(0,i===4?'#aaffed':ink)
    glow.addColorStop(1,'#00000000')
    g.globalCompositeOperation='screen';g.fillStyle=glow
    g.fillRect(-span,-span,2*span,2*span)
    g.restore()
  }
  if(i===6||i===11){
    // 两种霓虹反打。冷暖分界方向不同，保持头发和手掌的高光。
    g.save();g.translate(cx,center)
    g.rotate(i===6?-.02:-.40)
    const side=g.createLinearGradient(-span*.15,0,span*.18,0)
    const colors=i===6?['#e40055','#bb005b','#0d1826','#00bdaf']:['#fa410c','#ed3100','#071422','#0087d8']
    for(const [j,x]of [0,.31,.65,.95].entries())side.addColorStop(x,colors[j])
    g.fillStyle=side;g.globalAlpha=.89
    g.fillRect(-w,-span*.31,w*2,span*(i===6?.59:.54))
    g.restore()
  }
  const texture=src[textures[i]]??src[0]
  const scale=numParam(v,'liveZoom',1)*[1,1.03,.92,.81,1.18,.81,.85,1.07,1,.86,1.05,.91,1.04,.85][i]
  const width=Math.max(w,span*2.2)*scale,H=Math.max(h,span*1.28)*scale
  g.save()
  const detail=numParam(v,'liveMix',.86)
  if(detail>0){
    g.translate(cx,center)
    g.scale(i%2?-1:1,1)
    g.rotate(.055*(i%3-1))
    g.globalCompositeOperation='overlay'
    g.globalAlpha=detail
    g.filter='grayscale(.67) contrast(1.72) brightness(.90)'
    coverAt(g,texture.img,texture.iw,texture.ih,-width*(.44+.07*t),-H*(.5+.045*Math.sin(6*t+i)),width,H,.5,.5)
  }
  g.restore()
  g.save()
  g.globalCompositeOperation='soft-light';g.globalAlpha=.10;g.fillStyle=ink;g.fillRect(0,0,w,h)
  g.restore()
  g.globalCompositeOperation='destination-in';coverAt(g,fg.img,fg.iw,fg.ih,0,0,w,h,.5,.5)
}
