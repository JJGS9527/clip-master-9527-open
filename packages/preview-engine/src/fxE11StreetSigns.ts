import type { ScoreAction } from '@kb/project-schema'
import { P } from './motionLib/kit'
import { effectFont, effectFontOptions } from './effectFonts'
import type { Ctx } from './fxWgKit'
import { numParam, strParam, type MotionValues } from './motionParams'

const stamped=new Set<ScoreAction>(['travelcut','wingtile','walkghost','postflash','flash','whip','redgrid','redframe'])
const marked=[{key:'sideWords',not:['']}]
export const signParams=(a:ScoreAction)=>{
  if(a==='signal')return [
    P.pick('signalFace','信号灯样式','glare',[['glare','光晕'],['round','圆灯'],['count','倒计时'],['palm','停步灯']]),
    {...P.text('digits','灯牌数字','3'),when:[{key:'signalFace',is:['count']}]},
    {...P.num('pole','立杆偏移／灯宽',0,-.65,.65,.01),when:[{key:'signalFace',not:['glare']}]},
    {...P.color('housing','灯壳颜色','#211c1c'),when:[{key:'signalFace',not:['glare']}]}
  ]
  if(stamped.has(a))return [
    P.text('sideWords','左右小题（用 / 分隔）',''),
    {...P.pick('sideFont','小题字体','heavy',effectFontOptions()),when:marked},
    {...P.color('sideInk','小题字色','#df1b17'),when:marked},
    {...P.num('sideSize','小题高度／画高',.078,.021,.19,.001),when:marked},
    {...P.num('sideY','小题纵向位置',.489,.11,.89,.005),when:marked},
    {...P.num('sideX','小题距边／画宽',.137,.1,.33,.005),when:marked}
  ]
  return []
}

export function stationWords(c:Ctx,w:number,h:number,words:string,ink:string,font:string,size:number,x=.137,y=.489){
  if(!words.trim())return
  const parts=words.split(/[／/]/)
  c.save()
  c.font=effectFont(font,size*h)
  c.shadowBlur=.009*h;c.shadowColor='#2202009d'
  c.strokeStyle='#ffe9ccdc';c.lineWidth=.0036*h;c.textAlign='center';c.textBaseline='middle'
  c.fillStyle=ink
  const max=Math.min(.228,1.74*x)*w
  for(const side of [0,1]){
    const line=parts.length===1?parts[0]:parts[side]
    const X=w*(side?1-x:x),Y=h*y
    c.strokeText(line,X,Y,max);c.fillText(line,X,Y,max)
  }
  c.restore()
}

export function sideCaption(c:Ctx,w:number,h:number,v:MotionValues){
  const words=strParam(v,'sideWords','')
  if(!words)return
  stationWords(c,w,h,words,strParam(v,'sideInk','#df1b17'),strParam(v,'sideFont','heavy'),
    numParam(v,'sideSize',.078),numParam(v,'sideX',.137),numParam(v,'sideY',.489))
}

// 跳切时灯心坐标不随背景移动。灯芯使用同一像素网格，五次切换仍可逐镜改样式、颜色和字号。
export function trafficLight(c:Ctx,h:number,x:number,y:number,em:number,color:string,face:string,v:MotionValues){
  const unit=Math.min(.56,em)*h
  const pole=numParam(v,'pole',0)
  const housing=strParam(v,'housing','#211c1c')
  c.save()
  c.translate(x,y);c.scale(unit,unit)
  c.fillStyle=housing
  c.fillRect(pole-.043,.41,.086,h/unit)
  c.fillRect(Math.min(pole,0)-.061,.37,Math.abs(pole)+.122,.11)
  c.shadowBlur=h*.016;c.shadowColor='#100b0aab'
  c.beginPath();c.roundRect(-.448,-.49,.896,.98,.074);c.fill()
  c.shadowColor='transparent'
  const rim=c.createLinearGradient(-.43,-.46,.42,.466)
  rim.addColorStop(0,'#928071');rim.addColorStop(.34,'#353034');rim.addColorStop(1,'#0b0b0c')
  c.lineWidth=.023;c.strokeStyle=rim;c.stroke()
  c.fillStyle='#0a090e'
  c.beginPath();c.roundRect(-.398,-.435,.796,.861,.05);c.fill()
  const glow=c.createRadialGradient(0,0,.035,0,0,.493)
  glow.addColorStop(0,color);glow.addColorStop(1,'#07040800')
  c.fillStyle=glow;c.globalAlpha=.33;c.fillRect(-.43,-.447,.86,.894)
  c.fillStyle=color;c.globalAlpha=1;c.shadowColor=color;c.shadowBlur=.05*unit
  if(face==='palm'){
    c.translate(.01,.07)
    c.beginPath();c.roundRect(-.18,-.11,.36,.34,.09);c.fill()
    for(let j=0;j<4;j++){
      const y0=[-.31,-.37,-.327,-.256][j]
      c.beginPath();c.roundRect(-.173+j*.09,y0,.076,.09-y0,.038);c.fill()
    }
    c.save();c.rotate(-.73);c.fillRect(-.19,-.272,.09,.294);c.restore()
    c.fillRect(-.106,.16,.22,.105);c.translate(-.01,-.07)
  }else if(face==='count'){
    c.save();c.scale(.001,.001);c.textAlign='center';c.textBaseline='middle'
    c.font='bold 752px Consolas, monospace'
    c.fillText(Array.from(strParam(v,'digits','3')).slice(0,2).join(''),0,17,677)
    c.restore()
  }else{
    c.beginPath();c.arc(0,0,.297,0,Math.PI*2);c.fill()
    c.save();c.globalAlpha=.37;c.strokeStyle='#fffcdf';c.lineWidth=.025
    c.beginPath();c.arc(-.01,-.01,.242,3.49,4.65);c.stroke();c.restore()
  }
  c.shadowColor='transparent';c.fillStyle='#08041077'
  for(let i=0;i<21;i++)c.fillRect(-.386,-.39+.038*i,.772,.011)
  for(let i=0;i<20;i++)c.fillRect(-.363+.038*i,-.395,.011,.79)
  c.restore()
}
