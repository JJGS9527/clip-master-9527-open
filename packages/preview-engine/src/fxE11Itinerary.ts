import { P, clamp } from './motionLib/kit'
import { coverAt } from './fxAdHost'
import { numParam, strParam, boolParam, type MotionValues } from './motionParams'
import type { Pict, Ctx } from './fxWgKit'

const active = (stage:string) => ({ key:'passage', is:[stage] })
const part = (key:string) => ({ key, is:[true] })
const take = (kind:string) => ({ key:'passage', is:kind.split(' ') })

export function itineraryParams(scene:string) {
  switch(scene) {
    case 'gateposts': return [
      P.flag('tripleGate','三窗交给下一位行人',false),
      {...P.image('img2','驶过内窗的实景'),when:[part('tripleGate')]},
      {...P.image('img3','后半段透明行人'),when:[part('tripleGate')]},
      {...P.num('paneGap','竖窗间距／画宽',.038,0,.091,.002),when:[part('tripleGate')]},
      {...P.num('bloom','首次出现的曝光',.72,0,1,.01),when:[part('tripleGate')]},
      {...P.num('leadX','第一人位置／画宽',.63,.14,.86,.002),when:[part('tripleGate')]},
      {...P.num('followX','第二人位置／画宽',.693,.14,.86,.002),when:[part('tripleGate')]}
    ]
    case 'gridexit': return [
      P.flag('toEdges','中心缩小再退向四角',false),
      {...P.image('matte','画面中人物的透明层'),when:[part('toEdges')]},
      {...P.num('gapX','缝宽／画宽',.094,.012,.18,.001),when:[part('toEdges')]},
      {...P.num('gapY','缝高／画高',.132,.018,.24,.001),when:[part('toEdges')]},
      {...P.num('figureX','撤场人物中心／画宽',.545,.15,.85,.002),when:[part('toEdges')]},
      {...P.num('figureSize','撤场人物倍率',.91,.45,1.55,.005),when:[part('toEdges')]}
    ]
    case 'fallsduet': return [
      P.image('img','远处举手的透明人物（可选）'),
      P.num('leadAxis','近人中心在原图的横向位置',.423,.16,.84,.001),
      P.num('otherAxis','远人中心在原图的横向位置',.516,.16,.84,.001),
      P.num('approach','迎面推近幅度',1,.34,1.48,.01),
      P.num('lateSplit','退开后双人间隔／画宽',.386,.2,.63,.002),
      P.num('backlight','逆光暗部深度',.855,0,.98,.005)
    ]
    case 'quaywalk': return [
      P.image('matte','连续行人透明层'),
      P.pick('passage','取景衔接','left',[
        ['whole','人物位置不变'],['start','左侧新景先曝光'],['left','先换左半'],['under','先换下半'],
        ['bow','上半收口再过物件'],['near','从小景接到近景']
      ]),
      {...P.image('img','前一镜或移动物件'),when:[take('left under bow')]},
      P.num('walkX','人物落点／画宽',.47,.12,.88,.002),
      P.num('walkY','人物下沿／画高',1,.6,1.21,.002),
      P.num('walkSize','人物倍率',.526,.18,1.74,.002),
      {...P.num('closeSize','第二次入画倍率',.85,.45,1.8,.002),when:[active('near')]},
      {...P.num('seam','两景分界',.5,.19,.82,.002),when:[take('start left under bow')]},
      {...P.num('gleam','交接曝光',.6,0,1,.01),when:[{key:'passage',not:['whole']}]},
      {...P.flag('isCutout','物件带透明通道',true),when:[active('bow')]},
      {...P.num('objectSize','过场物件倍率',1,.37,1.65,.005),when:[active('bow')]},
      {...P.num('objectX','物件横向落点／画宽',.75,.11,.92,.002),when:[active('bow')]},
      {...P.num('objectY','物件纵向落点／画高',.5,.12,.89,.002),when:[active('bow')]},
      {...P.text('timing','动作位置（千分比，逗号分隔）','100,250,400,550,700,850'),when:[{key:'passage',not:['whole']}]}
    ]
    default:return []
  }
}
export function drawItinerary(c:Ctx,w:number,h:number,main:Pict,images:(Pict|null)[],scene:string,v:MotionValues,k:number){
  const n=(name:string,def:number)=>numParam(v,name,def)
  const second=images[0]??main,inner=images[1]??second,cast=images[3],other=images[2]??cast
  function picture(p:Pict,x=0,y=0,width=1,height=1) {
    coverAt(c,p.img,p.iw,p.ih,w*x,h*y,w*width,h*height,.5,.5)
  }
  function inside(x:number,y:number,width:number,height:number,fn:()=>void){
    if(width<=0||height<=0)return
    c.save();c.beginPath();c.rect(w*x,h*y,w*width,h*height);c.clip()
    fn();c.restore()
  }
  const flash=(opacity:number)=>{
    c.save();c.globalCompositeOperation='screen';c.globalAlpha*=clamp(opacity);c.fillStyle='#fff8e7'
    c.fillRect(0,0,w,h);c.restore()
  }
  // 三扇竖窗与 16:9 横窗不是同一个取景。后一个人物从闪亮那帧开始，一直走到六次连切结束。
  if(scene==='gateposts'){
    const glow=n('bloom',.72),gap=n('paneGap',.038)
    if(k<7){
      const col=(.895-gap*2)/3
      for(let j=0;j<3&&k>2*j;j++){
        inside(.0525+j*(col+gap),.067,col,.862,()=>{
          picture(second)
          if(k===1+j*2)flash(glow)
        })
      }
      if(cast)picture(cast,n('leadX',.63)-.414,.16)
    }else if(k<9){
      inside(.0525,.067,.895,.862,()=>{
        picture(inner,.0525,.067,.895,.862)
        if(k===7)flash(glow)
      })
    }else{
      if(other)picture(other,n('followX',.693)-.568,.19)
      if(k===9)flash(glow*.48)
    }
    return
  }
  if(scene==='gridexit'){
    // 每一帧都从同一幅实拍揭走十字，先收中间的方格，再从四角退出。
    picture(second)
    const gx=n('gapX',.094),gy=n('gapY',.132)
    const left=Math.min(.5,.074+k*.047)
    const top=Math.min(.5,.084+k*.047)
    const exit=clamp((k-9)/7)
    const X=(left-gx)*(1-exit),Y=(top-gy)*(1-exit)
    const horizon=(a:number,b:number)=>[[0,b],[a,1-2*a],[1-b,b]]
    if(k<16){
      const zoom=n('figureSize',.91)
      c.save();c.beginPath()
      for(const [l,W]of horizon(left,X))for(const [r,H]of horizon(top,Y)){
        if(W>0&&H>0)c.rect(w*l,h*r,w*W,h*H)
      }
      c.clip()
      picture(main)
      if(cast)picture(cast,n('figureX',.545)-zoom*.425,1-zoom,zoom,zoom)
      c.restore()
    }
    return
  }
  const passage=strParam(v,'passage','left'),cut=n('seam',.50),glow=n('gleam',.6)
  if(passage==='start'&&k)inside(0,0,cut,1,()=>flash(glow))
  if(passage==='left')inside(cut,0,1-cut,1,()=>{picture(second);if(k)flash(glow)})
  if(passage==='under'){
    inside(0,0,1,cut,()=>picture(second))
    if(!k)inside(0,cut,1,1-cut,()=>flash(glow))
  }
  if(passage==='bow'){
    if(!k)inside(0,0,1,cut,()=>flash(glow))
    if(k>=2){
      const obj=n('objectSize',1),cx=n('objectX',.75),cy=n('objectY',.5)
      if(boolParam(v,'isCutout',true)&&images[0]){
        c.save()
        if(k===2)c.filter='brightness(0) invert(1)'
        picture(second,cx-.5*obj,cy-.5*obj,obj,obj)
        c.restore()
      }else{
        const size=.285*obj
        inside(cx-size/2,cy-size/2,size,size,()=>{
          picture(second,cx-size/2,cy-size/2,size,size)
          if(k===2)flash(glow)
        })
      }
    }
  }
  if(cast){
    const close=passage==='near'&&k>0
    const z=close?n('closeSize',.85):n('walkSize',.526)
    c.save()
    if(close&&k===1)c.filter='brightness(0) invert('+glow+')'
    picture(cast,n('walkX',.47)-.425*z,n('walkY',1)-z,z,z)
    c.restore()
  }
}

// 按原片两位行人的头部和手臂位置标定。先让近处的人经过镜头，再留出左侧的举手空间。
export function drawFalls(c:Ctx,w:number,h:number,front:Pict|null,back:Pict|null,v:MotionValues,t:number,marks:number[]) {
  if(!front)return
  const n=(key:string,d:number)=>numParam(v,key,d)
  // 每个点给出远处和近处两组横坐标、人物上沿、倍率。动作曲线跟随可编辑的时刻表。
  const path=[
    [.187,.641,1.21, .535,.282,1.85],
    [.158,.675,1.15, .512,.173,2.87],
    [.137,.697,1.11, .545,.067,4.10],
    [.235,.613,1.12, .741,.205,3.17],
    [.329,.518,1.26, .905,.492,2.07],
    [.365,.089,1.73, .886,.513,1.55],
    [.32,.184,1.59, .879,.422,1.55],
    [.281,.218,1.58, .775,.394,1.46],
    [.309,.157,1.56, .703,.295,1.37],
    [.316,.075,1.58, .691,.294,1.39],
    [.304,.136,1.61, .702,.283,1.39],
    [.316,.127,1.62, .717,.318,1.42]
  ]
  const times=[0,...marks,1]
  const i=Math.max(0,Math.min(times.length-2,times.filter(x=>x<=t).length-1))
  const p=(i+clamp((t-times[i])/Math.max(.0001,times[i+1]-times[i])))*(path.length-1)/(times.length-1)
  const j=Math.min(path.length-2,Math.floor(p))
  const [a,b,z,x,y,r]=path[j].map((value,m)=>value+(p-j)*(path[j+1][m]-value))
  const shade=n('backlight',.855), part=clamp((p-4)/4)*(n('lateSplit',.386)-.386)/2
  c.save();c.globalAlpha*=shade*.31;c.fillStyle='#23364f';c.fillRect(0,0,w,h);c.restore()
  const cast=(p:Pict,axis:number,px:number,py:number,scale:number,dark:number)=>{
    c.save()
    c.filter='saturate(.54) brightness('+Math.max(.018,1-dark)+')'
    coverAt(c,p.img,p.iw,p.ih,w*(px-axis*scale),h*(py-.216*scale),w*scale,h*scale,.5,.5)
    c.restore()
  }
  if(back)cast(back,n('otherAxis',.516),a-part,b,z,shade*.91)
  cast(front,n('leadAxis',.423),x+(back?part:0),y,1+(r-1)*n('approach',1),shade)
}
