/** 小桔的时间轴协议。单独的参数空间，旧的球形角色、简笔小人与外部骨骼不读取这些通道。 */
export const XIAOJU_FILE = 'builtin:xiaoju'
export const XIAOJU_PRESET = { file: XIAOJU_FILE, positionY: -435, scale: 51, actions: '0 idle', shading: 'standard' } as const
export const XIAOJU_MOVES = [
  ['idle', '自然站立'], ['talk', '讲解'], ['idea', '灵光一闪'], ['wave', '挥手'],
  ['show', '请看这里'], ['nod', '点头'], ['wonder', '歪头思考'], ['rest', 'A 姿']
] as const

export const XIAOJU_COLORS = [
  ['skin', '脸部', '#fff6ef'], ['hair', '短发', '#242021'], ['shine', '发丝挑染', '#135052'],
  ['pin', '橘子发夹', '#ff8715'], ['jacket', '灯芯绒夹克', '#ab4817'], ['tee', '内搭', '#fff8e9'],
  ['pants', '长裤', '#e9d9c6'], ['shoe', '运动鞋', '#fff2dc'], ['trim', '鞋侧饰条', '#125855'],
  ['ink', '手和脖子', '#262224']
] as const

// 各项依次是左右眼高度、笑眼弯度、两侧眉高、眉峰倾斜、嘴角、左右嘴角差、张口、嘴宽、眼神偏移与红晕。
// 眼、眉和嘴各自插值，整张脸只有一套笔画，换表情时不会叠出两双眼睛。
const recipes = [
  ['juBase', '自然', [1,1,0, 0,0,0, .56,.08,0,1.02,0,0]],
  ['juBeam', '眯眼笑', [0,0,1, .25,.25,0, 1,0,.05,1.23,0,.65]],
  ['juLaugh', '开怀笑', [0,0,.84, .8,.8,.12, .93,0,.93,1.23,0,.85]],
  ['juWink', '眨单眼', [1,0,.9, .48,-.24,-.22, .74,.56,0,1.1,-.1,.4]],
  ['juSpark', '有主意', [1.07,1.15,0, .18,1,-.26, .62,.44,.17,1,0,.2]],
  ['juAsk', '好奇', [.83,1.14,0, -.4,1,.4, .05,.25,.2,.69,.68,0]],
  ['juWow', '惊讶', [1.32,1.32,0, 1,1,.1, 0,0,.88,.48,0,.2]],
  ['juDoubt', '怀疑', [.49,.78,0, -.55,.73,-.32, -.21,.33,0,.9,-.85,0]],
  ['juResolve', '认真', [.82,.82,0, -.4,-.4,-.87, .03,0,0,.84,0,0]],
  ['juMad', '生气', [.68,.68,0, -.43,-.43,-1.12, -.69,0,.23,.95,0,.8]],
  ['juLost', '委屈', [.88,.88,0, .16,.16,1, -.85,0,0,.76,0,.58]],
  ['juSigh', '无奈', [0,0,-.56, .16,.3,.85, -.15,-.45,.18,.81,0,.18]],
  ['juShy', '害羞', [.58,.55,0, .2,.23,.58, .54,-.14,0,.73,.72,1]],
  ['juCool', '得意', [.52,.55,0, .87,-.15,-.35, .45,-.85,0,1.14,.3,0]]
] as const
export const XIAOJU_EMOTIONS = recipes.slice(1).map(([key, label]) => ({ key, label }))
export type XiaojuFace = { shape: number[]; x: number; y: number; width: number; closed: number; stroke: number; pin: boolean }

export function xiaojuFaceAt(read: (key: string, fallback: number) => number, pin: boolean): XiaojuFace {
  const shape: number[] = recipes[0][2].map(() => 0)
  let sum = 0
  for (const [key,, values] of recipes.slice(1)) {
    const amp = Math.min(1, Math.max(0, read(key, 0) * .01))
    if (!amp) continue
    sum += amp
    values.forEach((v,i) => { shape[i] += v * amp })
  }
  recipes[0][2].forEach((v,i) => { shape[i] = (shape[i] + v * Math.max(0,1-sum)) / Math.max(1,sum) })
  const val = (k: string, base: number, min: number, max: number) => Math.min(max, Math.max(min, read(k,base))) / 100
  return { shape, x: val('juGazeX',0,-100,100), y: val('juGazeY',0,-100,100),
    closed: val('juClosed',0,0,100), width: val('mouthWidth',100,30,200), stroke: val('juStroke',100,60,160), pin }
}

/** 透明墨线贴在椭球前方的弧形 UV 上，脸本身是有厚度的白色头部。 */
export function drawXiaojuFace(g: CanvasRenderingContext2D, size: number, face: XiaojuFace, blink: number, mouth: number, driven: boolean): void {
  const [left,right,arc,bL,bR,slant,smile,skew,jaw,span,gaze,blush] = face.shape
  const ink = '#231d25'
  const shut = Math.max(blink,face.closed)
  const open = driven ? mouth : jaw
  g.clearRect(0,0,size,size)
  g.save()
  g.scale(size/128,size/128)
  g.lineCap='round'
  g.lineJoin='round'
  g.fillStyle=g.strokeStyle=ink
  function line(x:number,y:number,cx:number,cy:number,ex:number,ey:number,weight:number):void {
    g.lineWidth=weight*face.stroke
    g.beginPath()
    g.moveTo(x,y)
    g.quadraticCurveTo(cx,cy,ex,ey)
    g.stroke()
  }
  for (const s of [-1,1]) {
    if (blush>.005) {
      const x=64+34*s
      g.save()
      g.translate(x,79);g.scale(1,.54)
      const tint=g.createRadialGradient(0,0,0,0,0,14)
      tint.addColorStop(0,'rgba(241,107,76,'+blush*.66+')')
      tint.addColorStop(1,'rgba(250,133,114,0)')
      g.fillStyle=tint;g.fillRect(-14,-14,28,28)
      g.restore()
    }
    const lift=(s<0?bL:bR)
    const bx=64+s*21
    const by=50-8*lift
    line(bx-8*s,by-5*slant,bx,by-4.7-2*lift,bx+9*s,by+5*slant,2.6)
    const x=bx+5.5*face.x+4.5*gaze
    const y=68.6-5*face.y
    const eye=(s<0?left:right)*(1-shut)
    const closure=Math.max(0,1-eye*3.1)
    if(closure<1){
      g.beginPath()
      g.ellipse(x,y,3.96*face.stroke**.32,Math.max(1.12,9.2*eye),-.028*s,0,Math.PI*2)
      g.fill()
    }
    if(closure>0) {
      const w=4+4*closure
      const bend=arc*(1-shut)*8+shut*1.5
      line(x-w,y+2,x,y+2-bend,x+w,y+2,2.62*closure)
    }
  }
  line(63.6,78.1,58,83.3,65,84.9,2.05)
  const width=Math.min(28,14.7*span*face.width*(1+.13*open))
  const y=98-3*smile
  const y1=y+skew*5,y2=y-skew*5
  const top=y+smile*14-8*open
  const bottom=top+open*31
  g.beginPath()
  g.moveTo(64-width,y1)
  g.quadraticCurveTo(64,top,64+width,y2)
  g.quadraticCurveTo(64,bottom,64-width,y1)
  g.fill()
  g.lineWidth=2.36*face.stroke
  g.stroke()
  if(open>.27){
    g.clip()
    g.fillStyle='#d77569'
    g.beginPath()
    g.ellipse(64,(bottom+y)/2+3,width*.63,open*8,0,0,Math.PI*2)
    g.fill()
  }
  g.restore()
}
