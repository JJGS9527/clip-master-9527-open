/** 画面里出现的物件。贴纸窗口与整片调用同一份可缩放源稿，中心为原点，设计宽 240。 */
import type { Ctx } from './pushKit'
export const PROPS19 = {
  jersey:'运动上衣', hanger:'衣架', pencil:'打版铅笔', chat:'对话', people:'试穿反馈',
  receipt:'收据', chip:'芯片', card:'储值卡', chart:'数据比较', cloud:'天气', lens:'放大镜', swatch:'色样扇'
} as const
export type Prop19=keyof typeof PROPS19
export function suggestedProp(key:string):Prop19 | undefined {
  const table:[RegExp,Prop19][]=[
    [/芯片|算力|GPU|CPU|显卡/iu,'chip'],[/储值|余额|礼品卡|信用卡|刷卡/u,'card'],
    [/账单|财报|季报|年报|收据|票据|发票|利润表|合同/u,'receipt'],[/利率|成本|收入|现金流|占比|销售额|营收|增长/u,'chart'],
    [/天气|降雨|气温|风暴|下雨|放晴|云层/u,'cloud'],[/面料|配色|改色|换色|色卡|颜色/u,'swatch'],
    [/草图|草稿|设计|笔记|拿纸|画图|写下|打版/u,'pencil'],[/穿搭|街头|服饰|衣架|衣柜/u,'hanger'],
    [/运动服|运动衣|训练衫|衣服|上衣|球衣/u,'jersey'],[/顾客|消费者|买家|家人|朋友|人群|乘客/u,'people'],
    [/问题|反馈|实话|评价|回答|建议|意见|当面|说好|对话|追问/u,'chat'],[/证据|线索|推理|查找|细节|疑点|寻找|线索点/u,'lens']
  ]
  return table.find(([re])=>re.test(key))?.[1]
}
export function drawProp19(c:Ctx,symbol:Prop19,t:number,accent:string,ink:string,paper:string,pace=1,tilt=0,stroke=4){
  const play=t*pace, beat=Math.sin(play*3.1), wave=Math.sin(play*1.74)
  const poly=(pts:number[][],col:string,sw=stroke)=>{
    c.beginPath();pts.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y))
    if(col){c.closePath();c.fillStyle=col;c.fill()}
    if(sw){c.lineWidth=sw;c.strokeStyle=ink;c.stroke()}
  }
  const box=(x:number,y:number,w:number,h:number,r:number,col:string,sw=stroke)=>{
    c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=col;c.fill()
    if(sw){c.strokeStyle=ink;c.lineWidth=sw;c.stroke()}
  }
  const ellipse=(x:number,y:number,w:number,h:number,col:string,sw=stroke)=>{
    c.beginPath();c.ellipse(x,y,w,h,0,0,Math.PI*2);c.fillStyle=col;c.fill()
    if(sw){c.strokeStyle=ink;c.lineWidth=sw;c.stroke()}
  }
  const line=(pts:number[][],sw=stroke)=>poly(pts,'',sw)
  const shadow=(x:number,y:number,w:number)=>{c.save();c.globalAlpha*=.28;ellipse(x,y,w,7,ink,0);c.restore()}
  const star=(x:number,y:number,r:number)=>{
    c.save();c.translate(x,y);c.rotate(.3*wave)
    poly([[0,-r],[.25*r,-.19*r],[r,0],[.23*r,.19*r],[0,r],[-.2*r,.2*r],[-r,0],[-.22*r,-.22*r]],paper,stroke*.65);c.restore()
  }
  c.save();c.lineCap='round';c.lineJoin='round';c.rotate(tilt)
  c.translate(0,2*beat)
  switch(symbol){
    case 'jersey':{
      c.rotate(-.13+wave*.09)
      poly([[-32,-57],[-82,-35],[-103,9],[-61,26],[-48,7],[-48,66],[48,66],[48,7],[61,26],[103,9],[82,-35],[32,-57]],accent)
      poly([[-32,-57],[0,-49],[32,-57],[22,-34],[0,-23],[-21,-36]],paper)
      poly([[-92,-15],[-54,3],[-61,18],[-99,2]],paper,stroke*.67)
      poly([[92,-15],[54,3],[61,18],[99,2]],paper,stroke*.67)
      line([[-41,55],[42,55]],stroke*.5)
      poly([[11,-12],[34,-12],[34,6],[22,12],[11,6]],paper,stroke*.6)
      break
    }
    case 'hanger': {
      c.rotate(wave*.12)
      c.beginPath();c.arc(0,-41,19,Math.PI,Math.PI*2.5);c.lineTo(0,-9);c.strokeStyle=ink;c.lineWidth=stroke*2;c.stroke()
      c.lineWidth=stroke;c.strokeStyle=paper;c.stroke()
      poly([[0,-21],[99,27],[105,39],[96,47],[-96,47],[-105,39],[-99,27]],accent)
      poly([[0,0],[62,29],[-62,29]],paper,stroke*.65);star(68,-37,14+beat*2)
      break
    }
    case 'pencil':{
      c.rotate(-.105)
      box(-91,-55,142,120,6,ink);box(-96,-61,142,120,6,paper)
      line([[-74,-38],[-6,-38]],stroke*.75);line([[-74,-18],[-34,-18]],stroke*.75)
      const x=10+47*wave,y=15+5*Math.sin(x*.14)
      c.beginPath();c.moveTo(-76,18);for(let k=-75;k<x;k++)c.lineTo(k,15+5*Math.sin(k*.14))
      c.lineWidth=stroke;c.strokeStyle=ink;c.stroke()
      c.save();c.translate(x,y);c.rotate(.65+beat*.11)
      poly([[0,0],[-13,-29],[-13,-109],[13,-109],[13,-29]],'#ffdb9f')
      box(-13,-119,26,99,5,accent);box(-13,-110,26,16,2,paper)
      poly([[0,0],[-5,-10],[5,-10]],ink,1);c.restore();break
    }
    case 'chat':{
      box(-96,-53,126,78,24,paper);poly([[-73,24],[-77,43],[-48,25]],paper)
      for(let i=0;i<3;i++)ellipse(-68+i*31,-13+6*Math.sin(i+4*play),6,6,ink,0)
      box(-17,-13,115,69,22,accent);poly([[39,56],[69,69],[66,56]],accent)
      line([[20,22],[34,36],[60,9]],stroke*1.7);break
    }
    case 'people':{
      for(const j of [-1,1,0]){
        c.save();c.translate(62*j,j?-6:6+5*beat);c.scale(j?.77:1,j?.77:1)
        box(-46,1,92,53,22,j?paper:accent);ellipse(0,-22,33,35,j?accent:paper)
        ellipse(-11,-24,3.4,5,ink,0);ellipse(11,-24,3.4,5,ink,0)
        c.beginPath();c.arc(0,-18,11,.5,Math.PI-.5);c.lineWidth=stroke*.73;c.strokeStyle=ink;c.stroke();c.restore()
      }break
    }
    case 'receipt':{
      c.rotate(-.18+.06*beat);box(-44,-56,113,125,8,accent)
      poly([[-61,-67],[51,-67],[51,57],[32,47],[14,57],[-5,47],[-25,57],[-44,47],[-61,57]],paper)
      for(let i=0;i<4;i++){line([[-43,-43+19*i],[i===3?-23:3,-43+19*i]],stroke*.85);line([[21,-43+19*i],[32,-43+19*i]],stroke*.74)}
      ellipse(51,26+beat*5,30,30,accent);line([[37,27+beat*5],[48,36+beat*5],[66,15+beat*5]],stroke*1.35);break
    }
    case 'chip':{
      c.rotate(-.23+.09*wave)
      for(let i=0;i<4;i++){
        c.rotate(Math.PI/2);for(let n=-2;n<=2;n++)box(n*17-4,-66,8,21,2,paper,stroke*.62)
      }
      box(-53,-53,106,106,11,accent);box(-35,-35,70,70,4,ink)
      for(const x of [-1,1])for(const y of [-1,1])box(-11+15*x,-11+15*y,22,22,2,x*y>0?accent:paper,0)
      star(70,-29,12+3*beat);break
    }
    case 'card': {
      c.rotate(-.16+.075*wave)
      box(-87,-48,184,112,15,ink);box(-94,-57,184,112,15,accent)
      box(-92,-28,179,20,0,ink,0);box(-75,11,35,26,4,paper)
      line([[-22,32],[4,32]],stroke);ellipse(47,23,17,17,ink);ellipse(65,23,17,17,paper);break
    }
    case 'chart':{
      shadow(2,60,102)
      for(let j=0;j<3;j++){
        const x=-83+57*j,h=42+j*28+9*Math.sin(play*2.9-j)
        box(x,52-h,39,h,3,j===2?accent:paper)
        poly([[x,52-h],[x+12,42-h],[x+50,42-h],[x+39,52-h]],paper)
        poly([[x+39,52-h],[x+50,42-h],[x+50,42],[x+39,52]],ink)
      }break
    }
    case 'cloud':{
      ellipse(44+wave*7,-31,35,35,accent)
      c.beginPath();c.moveTo(-57,17);c.bezierCurveTo(-100,13,-104,-37,-53,-35);c.bezierCurveTo(-40,-86,29,-57,30,-26)
      c.bezierCurveTo(91,-39,92,18,51,17);c.closePath();c.fillStyle=paper;c.fill();c.strokeStyle=ink;c.lineWidth=stroke;c.stroke()
      for(let i=-1;i<2;i++){let y=30+((play*36+i*4+16)%18);poly([[i*42,y],[i*42-10,y+13],[i*42-5,y+19],[i*42+2,y+18]],accent)}
      break
    }
    case 'lens':{
      c.rotate(wave*.16);box(-89,-47,112,92,5,paper)
      for(let i=0;i<4;i++)line([[-72,i*17-26],[-13,i*17-26]],stroke*.8)
      const x=1+wave*17;c.translate(x,0)
      poly([[24,6],[79,52],[66,67],[14,16]],accent)
      ellipse(-6,-10,52,52,accent);ellipse(-6,-10,39,39,paper)
      line([[-24,-12],[-9,3],[14,-22]],stroke*1.5);break
    }
    case 'swatch':{
      c.translate(-52,48)
      for(let j=3;j>=0;j--){
        c.save();c.rotate(.03+j*(.42+wave*.045));box(-20,-109,42,127,5,paper)
        box(-15,-102,32,53,2,[accent,'#f78054','#81bdbc','#465985'][j],0)
        ellipse(0,0,5,5,ink,0);c.restore()
      }break
    }
  }
  c.restore()
}
