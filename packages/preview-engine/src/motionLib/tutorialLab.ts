/** 实剪教程共用的独立动效。这里不画软件窗口。窗口、视频、音频都在真实素材轨。 */
import { fontString } from '../fontKit'
import type { MotionAssetDef } from '../motion'
import type { MotionParamCond, MotionParamDef, MotionValues } from '../motionParams'

type Params = MotionParamDef[]
type C = CanvasRenderingContext2D
type When = MotionParamCond[]
const on = (key: string, ...is: (string | boolean)[]): When => [{ key, is }]
const visible = (key: string): When => [{ key, not: [0] }]
const txt = (key: string, label: string, value: string, when?: When): MotionParamDef =>
  ({ key, label, type: 'text', group: 'text', default: value, when })
const hue = (key: string, label: string, value: string, when?: When): MotionParamDef =>
  ({ key, label, type: 'color', group: 'look', default: value, when })
const num = (key: string, label: string, min: number, max: number, value: number, step = 1,
  when?: When, group: 'look' | 'anim' | 'transform' = 'look'): MotionParamDef =>
  ({ key, label, type: 'range', group, min, max, hardMin: min, hardMax: max, default: value, step, when })
const menu = (key: string, label: string, items: string[][], when?: When): MotionParamDef =>
  ({ key, label, type: 'select', group: 'look', options: items.map(([value, label]) => ({value,label})), default: items[0][0], when })
const anim = (key: string, label: string, max: number, value: number, when?: When) =>
  num(key,label,0,max,value,.01,when,'anim')
const unit = (x: number) => Math.min(1, Math.max(0, x))
const fast = (x: number) => 1 - (1-unit(x))**3

function motion(id: string, name: string, note: string, params: Params,
  draw: (c: C,p: number,w: number,h: number,n: (k:string)=>number,s: (k:string)=>string,sec: number)=>void,
  transparent = true): MotionAssetDef {
  const defaults = Object.fromEntries(params.map(d => [d.key,d.default]))
  return { id, name, category: 'tutorial', note, ownParams: params, ownsText: true, animated: true, transparent,
    durationFrames: 120,
    draw(c,p,w,h,v: MotionValues = {}) {
      const n = (k:string) => Number.isFinite(Number(v[k])) ? Number(v[k]) : Number(defaults[k])
      const s = (k:string) => String(v[k] ?? defaults[k] ?? '')
      c.save()
      draw(c,unit(p),w,h,n,s, Number(v.__clipSec) || 4)
      c.restore()
    }
  }
}
const position = (x: number, y: number): Params => [
  num('anchorX','内容中心 X',0,1,x,.005,undefined,'transform'),
  num('anchorY','内容中心 Y',0,1,y,.005,undefined,'transform')
]
const font = menu('face','字体',[['douyin','抖音美好体'],['sans','黑体'],['serif','宋体'],['round','圆体'],['kai','楷体']])

// 大面积渐变只做布光，让录屏的暗部和留给字幕的位置区分开。
const wash = motion('eb6t-lab-light','实剪 · 双光背景','给素材留出解释区。两个光源的位置、色温和移动可分开调整。',[
  hue('paper','底色','#10182b'), hue('lit','主光色','#256674'), hue('fill','辅光色','#403875'),
  num('lightX','主光 X',-.5,1.5,.14,.01), num('lightY','主光 Y',-.5,1.5,.24,.01),
  num('fillX','辅光 X',-.5,1.5,.96,.01), num('fillY','辅光 Y',-.5,1.5,.84,.01),
  num('spread','主光半径',.08,3,1.3,.01), num('bounce','辅光半径',.08,3,1,.01),
  num('bright','主光亮度',0,1,.84,.01),num('soft','辅光亮度',0,1,.65,.01),
  anim('drift','移动幅度',.5,.09),num('period','往返用时（秒）',.3,48,9,.1,visible('drift'),'anim')
],(c,p,w,h,n,s,sec)=>{
  c.fillStyle=s('paper')
  c.fillRect(0,0,w,h)
  const a=p*sec*2*Math.PI/n('period')
  const light=(x:number,y:number,r:number,tint:string,alpha:number,t:number)=>{
    const cx=w*(x+n('drift')*Math.sin(t)),cy=h*(y+n('drift')*Math.cos(t))
    const glow=c.createRadialGradient(cx,cy,0,cx,cy,Math.min(w,h)*r)
    glow.addColorStop(0,tint)
    glow.addColorStop(1,tint+'00')
    c.fillStyle=glow
    c.globalAlpha=alpha
    c.fillRect(0,0,w,h)
  }
  light(n('lightX'),n('lightY'),n('spread'),s('lit'),n('bright'),a)
  light(n('fillX'),n('fillY'),n('bounce'),s('fill'),n('soft'),-a+.5)
},false)

const plate=on('finish','stamp','block')
const printing=on('enter','rise','snap','bounce','type')
const ink=motion('eb6t-lab-ink','实剪 · 问句与揭晓','一句话一个焦点。强调词必须在原句里。A/B 盲测揭晓、听辨问题和反转都可分开改。',[
  txt('phrase','上屏文字','同一句话  听清了吗？'),txt('stress','强调原词','听清'),
  ...position(.5,.46),font,num('weight','字重',300,900,800,100,on('face','sans','serif','round','kai')),
  num('typeSize','字号',12,620,116),num('maxWidth','最大行宽',.04,1,.83,.005),
  num('slant','倾角',-60,60,-3,.5),num('tracking','字距',-12,50,1,.5),
  hue('ink','文字颜色','#fff6d9'),hue('hot','强调色','#ffe164',[{key:'stress',not:['']}]),
  menu('finish','字面',[['press','套印立体字'],['plain','净字'],['stamp','圈边印章'],['block','实色衬底']]),
  num('depth','套印厚度',0,36,10,1,on('finish','press')),
  hue('side','套印底色','#962141',[...on('finish','press'),...visible('depth')]),
  num('outline','文字描边',0,25,3,.5),hue('edge','描边色','#171a26',visible('outline')),
  num('blur','文字投影',0,56,8,1),hue('cast','投影颜色','#080c16',visible('blur')),
  hue('plate','印章或衬底颜色','#e94b37',plate),num('pad','内边距',1,92,22,1,plate),
  num('radius','衬底圆角',0,72,15,1,plate),num('rim','印章边宽',1,24,6,1,on('finish','stamp')),
  menu('enter','入场',[['snap','盖下'],['rise','上浮'],['bounce','弹跳'],['type','逐字弹入'],['still','直接出现']]),
  anim('lead','出现延迟（秒）',5,0), anim('attack','入场用时（秒）',3,.22,printing),
  anim('amplitude','入场幅度',2,.44,printing), anim('lag','逐字错开（秒）',.4,.035,on('enter','type')),
  anim('pulse','停留呼吸幅度',.35,.018),num('tempo','呼吸周期（秒）',.2,8,1.4,.05,visible('pulse'),'anim'),
  anim('exit','退场用时（秒）',2,.09)
],(c,p,w,h,n,s,sec)=>{
  const phrase=s('phrase').trim()
  if(!phrase) return
  const chars=Array.from(phrase), stress=s('stress').trim(), from=stress?phrase.indexOf(stress):-1
  const t=p*sec-n('lead'), u=Math.min(w,h)/1080, kind=s('enter'), finish=s('finish')
  if(t<0)return
  const step=kind==='type'?Math.min(n('lag'),Math.max(0,sec-n('lead'))*.49/Math.max(1,chars.length-1)):0
  const dur=Math.max(.001, Math.min(n('attack'),(sec-n('lead')-step*(chars.length-1))*.7))
  const fade=n('exit')?unit((1-p)*sec/Math.min(n('exit'),Math.max(.01,sec*.35))):1
  const amp=n('amplitude'), q=kind==='still'?1:unit((t+1/60)/dur), e=fast(q)
  const scale=1+n('pulse')*Math.sin(Math.PI*2*t/n('tempo'))+(kind==='snap'?(1-e)*amp:
    kind==='bounce'?-Math.cos(q*2.7*Math.PI)*(1-q)**2*amp*.48:0)
  c.font=fontString({family:s('face'),weight:n('weight'),size:n('typeSize')})
  c.textAlign='center'
  c.textBaseline='middle'
  c.lineJoin='round'
  const widths=chars.map(ch=>c.measureText(ch).width), tracking=n('tracking')
  const width=widths.reduce((a,b)=>a+b,0)+tracking*(chars.length-1)
  const pad=finish==='stamp'||finish==='block'?n('pad'):0
  const fit=Math.min(u,w*n('maxWidth')/Math.max(1,width+2*pad+n('outline')))
  c.translate(w*n('anchorX'),h*n('anchorY')+(kind==='rise'?(1-e)*amp*fit*n('typeSize'):0))
  c.rotate(n('slant')*Math.PI/180)
  c.scale(fit*scale,fit*scale)
  c.globalAlpha=fade*(kind==='type'?1:.35+.65*e)
  if(pad){
    const a=width+2*pad, b=n('typeSize')+pad*1.46
    c.beginPath()
    c.roundRect(-a/2,-b/2,a,b,n('radius'))
    if(finish==='stamp'){
      c.lineWidth=n('rim')
      c.strokeStyle=s('plate')
      c.stroke()
    }else{
      c.fillStyle=s('plate')
      c.fill()
    }
  }
  let left=-width/2, index=0
  chars.forEach((ch,i)=>{
    const pop=kind==='type'?fast((t-i*step+1/60)/dur):1
    if(pop>0){
      c.save()
      c.translate(left+widths[i]/2,(1-pop)*amp*n('typeSize'))
      c.globalAlpha*=pop
      const depth=finish==='press'?n('depth'):0
      c.shadowBlur=n('blur')*u
      c.shadowColor=s('cast')
      c.shadowOffsetY=n('blur')*.4*u
      if(depth>0){
        c.fillStyle=s('side')
        for(let j=depth;j>0;j-=2){
          c.fillText(ch,-j*.48,j)
          c.shadowBlur=0
          c.shadowOffsetY=0
        }
      }
      if(n('outline')>0){
        c.strokeStyle=s('edge')
        c.lineWidth=n('outline')*2
        c.strokeText(ch,0,0)
        c.shadowBlur=0
        c.shadowOffsetY=0
      }
      c.fillStyle=from>=0&&index>=from&&index<from+stress.length?s('hot'):s('ink')
      c.fillText(ch,0,0)
      c.restore()
    }
    left+=widths[i]+tracking
    index+=ch.length
  })
})

// 每个声部分开。事件以相对秒保存，随机定位和正常播放时运动状态相同。
const pad=motion('eb6t-lab-pad','实剪 · 按音符触发的鼓垫','从一条原声轨提取起音时刻。独立使用时可修改秒数，逗号分隔。',[
  txt('label','声部','底鼓'),txt('hits','起音秒数','0,0.5,1,1.25,1.5,2,2.5,3,3.5,3.75'),
  ...position(.5,.5),font,num('keySize','鼓垫宽度',24,900,300),num('keyRatio','高宽比',.28,1.55,.66,.01),
  num('corner','圆角比例',0,.5,.24,.01),num('depth','键程比例',.02,.4,.14,.01),
  num('typeSize','字高比例',.1,.85,.43,.01),hue('letter','字色','#1c252c'),
  hue('shell','键底','#122232'),hue('cap','键帽','#6ee7cd'),hue('spark','敲击色','#fff6bb'),
  num('rim','描边',0,20,3,.5),hue('trim','描边色','#fbfffc',visible('rim')),
  num('shadow','投影大小',0,80,18),hue('cast','投影色','#09131c',visible('shadow')),
  num('travel','按下幅度',0,1,.9,.01,undefined,'anim'),
  num('release','回弹用时（秒）',.04,1.2,.19,.01,undefined,'anim'),
  num('glow','敲击发光',0,1,.86,.01),num('lightSize','光晕半径',1,170,58,1,visible('glow')),
  num('tilt','键帽倾角',-40,40,0,.5)
],(c,p,w,h,n,s,sec)=>{
  const now=p*sec, u=Math.min(w,h)/1080
  let age=Infinity
  for (const raw of s('hits').split(/[,，\s]+/)) {
    const at=Number(raw)
    if(raw && at>=0 && at<=now+.0001)age=Math.min(age,Math.max(0,now-at))
  }
  const t=unit(age/n('release')), lit=(1-t)**2, travel=lit*Math.cos(5*t)
  const a=n('keySize'),b=a*n('keyRatio'),z=b*n('depth'),r=n('corner')*Math.min(a,b)
  c.translate(w*n('anchorX'),h*n('anchorY'))
  c.scale(u,u)
  c.rotate(n('tilt')*Math.PI/180)
  const rect=(y:number,height:number,rad:number,tint:string)=>{
    c.beginPath(); c.roundRect(-a/2,y,a,height,rad)
    c.fillStyle=tint; c.fill()
  }
  c.save()
  c.shadowColor=s('cast')
  c.shadowBlur=n('shadow')*u
  c.shadowOffsetY=n('shadow')*.45*u
  rect(-b/2,b+z,r,s('shell'))
  c.restore()
  c.translate(0,z*n('travel')*travel)
  c.save()
  c.shadowColor=s('cap')
  c.shadowBlur=n('lightSize')*lit*u*n('glow')
  rect(-b/2,b,r,s('cap'))
  c.restore()
  c.save()
  c.globalAlpha=lit*n('glow')
  c.fillStyle=s('spark')
  c.fill()
  c.restore()
  const grad=c.createLinearGradient(0,-b/2,0,b/2)
  grad.addColorStop(0,'#ffffff80')
  grad.addColorStop(.42,'#ffffff08')
  grad.addColorStop(1,'#0d184234')
  c.fillStyle=grad
  c.fill()
  if(n('rim')>0){ c.lineWidth=n('rim'); c.strokeStyle=s('trim'); c.stroke() }
    c.font=fontString({family:s('face'),weight:700,size:b*n('typeSize')})
  c.textAlign='center';c.textBaseline='middle';c.fillStyle=s('letter')
  c.fillText(s('label'),0,0,a*.86)
})

// 直接用音乐关键帧插值驱动振膜。标注的是片段线性音量，不冒充采样响度。
const cone=motion('eb6t-lab-cone','实剪 · 音量振膜','用音量关键帧驱动喇叭。数字是线性音量百分比。',[
  ...position(.5,.47),num('level','线性音量',0,2,.8,.01,undefined,'anim'),
  num('diameter','音箱直径',60,900,389),num('ring','包边宽度',1,32,7,.5),
  hue('body','箱体','#252134'),hue('cone','振膜','#4d4a70'),hue('edge','亮边','#ffcd69'),
  hue('core','防尘帽','#161527'),hue('light','反光','#fff6d8'),
  num('stroke','振动幅度',0,.36,.127,.001,undefined,'anim'),
  num('speedHz','振动频率（次 / 秒）',.4,12,3.1,.1,visible('stroke'),'anim'),
  menu('meter','音量文字',[['show','显示'],['hide','隐藏']]),
  txt('prefix','数字前的文字','音乐 ',on('meter','show')), {...font,when:on('meter','show')},
  num('typeSize','字号',16,260,74,1,on('meter','show')), hue('textInk','字色','#fff5d4',on('meter','show')),
  num('gap','文字间距',0,195,27,1,on('meter','show')),num('widthLimit','最大行宽',.08,1,.4,.005,on('meter','show'))
],(c,p,w,h,n,s,sec)=>{
  const u=Math.min(w,h)/1080, r=n('diameter')/2, level=n('level')
  const wave=Math.sin(p*sec*Math.PI*2*n('speedHz'))*n('stroke')*level
  c.translate(w*n('anchorX'),h*n('anchorY'));c.scale(u,u)
  const circle=(radius:number,fill:string|CanvasGradient)=>{
    c.fillStyle=fill;c.beginPath();c.arc(0,0,radius,0,2*Math.PI);c.fill()
  }
  const turn=(a:string,b:string,d:string)=>{
    const g=c.createLinearGradient(-r*.38,-r,r*.38,r)
    g.addColorStop(0,a);g.addColorStop(.56,b);g.addColorStop(1,d)
    return g
  }
  circle(r,turn(s('light'),s('edge'),s('body')))
  const inside=r-Math.min(r*.28,n('ring'))
  circle(inside,s('body'))
  circle(inside*.91,turn(s('body'),s('cone'),s('light')))
  circle(inside*.84,turn(s('light'),s('cone'),s('body')))
  const face=inside*(.35+wave*.2)
  const hollow=c.createRadialGradient(0,0,face,0,0,inside*.77)
  hollow.addColorStop(0,s('core'));hollow.addColorStop(.86,s('cone'));hollow.addColorStop(1,s('body'))
  circle(inside*.77,hollow)
  circle(face,turn(s('cone'),s('core'),s('body')))
  c.lineWidth=Math.min(r*.05,n('ring')*.53);c.strokeStyle=s('edge');c.stroke()
  c.fillStyle=s('light')
  c.beginPath();c.ellipse(-face*.36,-face*.46,face*.17,face*.071,-.6,0,2*Math.PI);c.fill()
  if(s('meter')==='show'){
    c.font=fontString({family:s('face'),weight:700,size:n('typeSize')})
    c.fillStyle=s('textInk');c.textAlign='center';c.textBaseline='middle'
    c.fillText(s('prefix')+Math.round(level*100)+'%',0,r+n('gap')+n('typeSize')/2,w*n('widthLimit')/u)
  }
})
export const TUTORIAL_LAB_MOTIONS = [wash,ink,pad,cone]
