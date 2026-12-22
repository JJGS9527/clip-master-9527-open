/** 黑框眼镜球办公室投屏。图形现场绘制，进度由工程的帧关键帧决定，倒放和逐帧导出一致。 */
import { drawSchoolBoard } from './schoolBoard'
export const SCIENCE_DEMOS = [
  { id: 'robot', label: '机器人的反应' },
  { id: 'echo', label: '两种解释' },
  { id: 'choice', label: '选择的岔路' },
  { id: 'horizon', label: '观测窗口' },
  { id: 'signal', label: '光信号往返' },
  { id: 'receiver', label: '接收机调谐' }
] as const
export type ScienceDemo = typeof SCIENCE_DEMOS[number]['id']
export const SCIENCE_DEFAULTS = {
  demo: 'robot', title: '它会害怕吗？', left: '输入', right: '回应', accent: '#ffb75e',
  secondary: '#5ee6cd', ink: '#f5f6eb', paper: '#0b1d32', font: 'Microsoft YaHei',
  fontScale: 100, scale: 100, weight: 100, density: 100, progress: 45, glow: 60, angle: 0,
  distance: 10, unit: '年', offsetX: 0, offsetY: 0
}
export type ScienceBoard = typeof SCIENCE_DEFAULTS
type G = CanvasRenderingContext2D
const TAU = 2 * Math.PI
const clamp = (v: number) => Math.max(0, Math.min(1, v))
const smooth = (v: number) => clamp(v) ** 2 * (3 - 2 * clamp(v))
const rand = (i: number) => Math.abs(Math.sin(174.37 * i + 2.19) * 1384.38) % 1

export function drawScienceBoard(g: G, d: ScienceBoard): void {
  if(d.demo==='classAdd'||d.demo==='classRen')return drawSchoolBoard(g,d)
  const W = g.canvas.width, H = g.canvas.height
  const t = clamp(d.progress / 100), phase = TAU * t
  const { ink, accent: sun, secondary: sea, paper } = d
  const alpha = (a: number, f: () => void) => { g.save(); g.globalAlpha *= clamp(a); f(); g.restore() }
  const box = (x: number, y: number, w: number, h: number, radius: number, fill: string) => {
    g.fillStyle = fill; g.beginPath(); g.roundRect(x, y, w, h, radius); g.fill()
  }
  const dot = (x: number, y: number, r: number, color: string | CanvasGradient) => {
    g.fillStyle = color; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill()
  }
  const stroke = (color: string, w: number) => { g.lineWidth = w * d.weight / 100; g.strokeStyle = color; g.stroke() }
  const circle = (x: number, y: number, r: number, color: string, w = 3, end = TAU) => {
    g.beginPath(); g.arc(x, y, r, -TAU / 4, end - TAU / 4); stroke(color, w)
  }
  const line = (x: number, y: number, X: number, Y: number, color: string, w = 4) => {
    g.beginPath(); g.moveTo(x, y); g.lineTo(X, Y); stroke(color, w)
  }
  const lamp = (x: number, y: number, r: number, color: string) => {
    const grad = g.createRadialGradient(x,y,0,x,y,r)
    grad.addColorStop(0, color)
    grad.addColorStop(1, /^#[0-9a-f]{6}$/i.test(color) ? color + '00' : 'transparent')
    alpha(d.glow / 100, () => dot(x,y,r,grad))
  }
  const label = (text: string, x: number, y: number, size: number, color: string, maxW: number) => {
    g.textAlign = 'center'; g.textBaseline = 'middle'
    g.font = 'bold ' + (size * d.fontScale / 100) + 'px "' + d.font + '",sans-serif'
    g.fillStyle = color; g.fillText(text, x, y, maxW)
  }
  function planet(x: number, y: number, radius: number, color: string, shift: number) {
    lamp(x,y,radius*1.55,color)
    const gradient = g.createRadialGradient(x-radius*.44, y-radius*.54, 1, x,y,radius)
    gradient.addColorStop(0,ink); gradient.addColorStop(.35,color); gradient.addColorStop(1,paper)
    dot(x,y,radius,gradient)
    g.save(); g.clip(); g.translate(x,y); g.rotate(-.32)
    for (let i = -4; i <= 4; i++) {
      const dy = radius * i * .2
      alpha(.22, () => {
        g.beginPath(); g.moveTo(-radius,dy)
        g.bezierCurveTo(-radius*.3,dy+radius*.55,radius*.3,dy+radius*.16,radius,dy)
        stroke(i%2 ? paper : color, radius*.1)
      })
    }
    g.restore()
    circle(x,y,radius,color,2)
    const phi = phase + shift
    dot(x+Math.cos(phi)*radius*1.32,y+Math.sin(phi)*radius*1.32,8,ink)
  }
  function bot(x: number, y: number, r: number, color: string) {
    g.save(); g.translate(x,y+7*Math.sin(phase)); g.scale(r,r)
    line(0,-90,0,-151,color,9); lamp(0,-155,49,sun); dot(0,-155,14,sun)
    box(-179,-31,358,75,25,color)
    box(-156,-104,312,222,63,ink)
    box(-133,-81,266,169,48,paper)
    const blink = 1 - .92*Math.exp(-(((t-.41)*44)**2))
    for(const x of [-56,56]) {
      const pos = x + 10 * Math.sin(phase)
      lamp(pos,-16,40,color)
      box(pos-13,-16-25*blink,26,50*blink,12,color)
    }
    g.beginPath(); g.moveTo(-28,55);g.quadraticCurveTo(0,55-45*smooth(t*3),28,55);stroke(color,7)
    g.restore()
  }
  g.save(); g.setTransform(W/1600,0,0,H/900,0,0)
  g.fillStyle=paper;g.fillRect(0,0,1600,900)
  g.lineCap='round';g.lineJoin='round'
  lamp(770,460,660,paper)
  for(let i=0;i<140*d.density/100;i++){
    alpha(.13+.25*rand(i+7)+.1*Math.sin(phase+i),()=>dot(50+1500*rand(i),200+480*rand(i+451),1+2*rand(i+2),ink))
  }
  alpha(.26,()=>{line(100,177,1500,177,ink,2);line(100,718,1500,718,ink,2)})
  line(100,177,101+1399*t,177,sea,5)
  label(d.title,800,102,68,ink,1400)
  g.save();g.translate(800+d.offsetX,450+d.offsetY);g.rotate(d.angle*TAU/360);g.scale(d.scale/100,d.scale/100)
  g.translate(-800,-450)
  switch(d.demo){
    case 'robot': {
      const down = smooth(t*4-.35)*(1-smooth(t*5-2.2))
      lamp(379,452,215,sun)
      box(221,408,316,134,56,ink);box(245,421,268,100,42,paper)
      box(265,331+down*76,228,142-down*31,42,sun)
      const cy=391+down*76
      g.beginPath();g.arc(379,cy,32,-1,Math.PI+1);stroke(paper,9)
      line(379,cy-42,379,cy-7,paper,9)
      for(let j=0;j<12;j++){
        const h=6+43*Math.sin(j*.91+phase*2)**2*smooth(t*3-.5)
        line(636+j*28,450-h,636+j*28,450+h,j<15*t?sea:ink,9)
      }
      bot(1210,456,1.2,sea)
      break
    }
    case 'echo': {
      for(const [i,color] of [sea,sun].entries()){
        const x = 385+830*i
        lamp(x,426,210,color)
        for(let k=0;k<3;k++)alpha(.25,()=>circle(x,426,139+k*25,color,2))
        if(i){
          g.save();g.translate(x,426);g.rotate(Math.sin(phase)*.22)
          for (let k=0;k<8;k++){g.rotate(TAU/8);box(-16,-114,32,46,7,color)}
          circle(0,0,75,color,34);circle(0,0,29,ink,7);g.restore()
        }else{
          const pulse=1+.085*Math.sin(3*phase)
          g.save();g.translate(x,416);g.scale(pulse,pulse)
          g.beginPath();g.moveTo(0,100);g.bezierCurveTo(-212,-40,-73,-142,0,-53);g.bezierCurveTo(73,-142,212,-40,0,100);g.fillStyle=color;g.fill();g.restore()
        }
        for(let k=0;k<19;k++){
          const h=6+34*Math.sin(k*.83+phase*2)**2
          line(x-162+k*18,648-h,x-162+k*18,648+h,ink,7)
        }
      }
      for(const y of [429,464])line(743,y,857,y,ink,13)
      break
    }
    case 'choice': {
      for(const [i,clr] of [sea,sun].entries()){
        const side=i?1:-1
        const at=(p:number)=>[800+side*410*smooth(p),618-p*314] as const
        alpha(.35,()=>{g.beginPath();g.moveTo(800,618);g.bezierCurveTo(800,515,800+side*410,406,800+side*410,304);stroke(clr,6)})
        const [x,y]=at(smooth(t*1.6))
        for(let k=0;k<13;k++) {
          const [a,b]=at(smooth(t*1.6)*(k/13))
          alpha(k/15,()=>dot(a,b,5,clr))
        }
        circle(800+side*410,304,56,clr,5)
        alpha(i?1-.83*smooth(t*6-4):1,()=>{lamp(x,y,109,clr);dot(x,y,24,ink);circle(x,y,37,clr,6)})
      }
      bot(800,608,.52,sea)
      break
    }
    case 'horizon': {
      const radius=104+120*smooth(t*1.5)
      lamp(640,452,radius,sea)
      for(let k=0;k<440*d.density/100;k++) {
        const a=k*2.4+phase*.055, r=Math.sqrt(rand(k+151))*335
        const x=640+Math.cos(a)*r*1.48, y=452+Math.sin(a)*r*.64
        const visible=Math.hypot(x-640,y-452)<radius
        alpha(visible ? .82 : .13, () => dot(x, y, rand(k) * 3 + 1, k % 4 ? ink : sun))
      }
      circle(640,452,radius,sea,5);planet(640,452,41,sea,0)
      g.save();g.setLineDash([9,14]);circle(1220,452,152,sun,5);g.restore()
      label('?',1220,458,136,sun,200)
      break
    }
    case 'signal': {
      planet(238,454,98,sea,0);planet(1362,454,98,sun,3)
      for(let k=0;k<=20;k++){
        const x=390+41*k
        line(x,413,x,k%5===0?383:400,ink,2)
      }
      for(let i=0;i<2;i++){
        const a=i?1210:390,b=i?390:1210,y=i?535:446,c=i?sun:sea
        const p=clamp(2*t-i),x=a+(b-a)*p
        alpha(.3,()=>line(a,y,b,y,ink,5))
        if(p>0){line(a,y,x,y,c,7);lamp(x,y,66,c);dot(x,y,15,ink)}
        const dx=i?22:-22
        line(b,y,b+dx,y-19,c,5);line(b,y,b+dx,y+19,c,5)
      }
      label(String(Math.floor(t*2*d.distance+.001))+' '+d.unit,800,304,83,ink,470)
      break
    }
    case 'receiver': {
      const center=385+830*t
      const on=Math.exp(-(((t-.68)*7)**2))
      lamp(center,441,125,sea)
      for(let i=0;i<=96;i++){
        const x=175+13*i, h=8+rand(i)*24+Math.exp(-(((x-949)/65)**2))*176
        line(x,556,x,556-h,Math.abs(x-center)<90?sea:ink,7)
      }
      line(center,282,center,600,sun,5);dot(center,282,13,sun)
      for(let i=0;i<3;i++)alpha(on,()=>circle(949,386,52+50*i,sea,4))
      break
    }
  }
  g.restore()
  label(d.left,390,792,54,sea,685);label(d.right,1210,792,54,sun,685)
  g.restore()
}
