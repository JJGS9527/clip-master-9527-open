/** 案卷插图。以物件中心为原点，坐标范围约 300 × 160，透明底。 */
import { type Ctx } from './fxWgKit'
import { rule } from './casePaper'

export const CASE_PROPS: Array<[string, string]> = [
  ['pass', '工牌'],
  ['box', '纸箱'],
  ['building', '办公楼'],
  ['folder', '卷夹'],
  ['watch', '时钟'],
  ['coins', '筹码与硬币'],
  ['letter', '信件'],
  ['scales', '天平'],
  ['calendar', '台历'],
  ['lens', '放大镜'],
  ['handover', '交接钥匙'],
  ['lawbook', '法条书签'],
  ['checklist', '证据清单'],
  ['signing', '申请书与笔'],
  ['paystub', '工资凭条'],
  ['calculator', '计算器']
]
export function evidenceObject(
  c: Ctx,
  kind: string,
  x: number,
  y: number,
  z: number,
  p: number,
  m: number,
  ink: string,
  light: string,
  gold: string,
  stroke: number,
  scaleDetails = false
) {
  const turn = Math.PI * 2
  const pen = stroke
  // 旧版案卷保持固定的币缘与镜圈，期刊风格和独立贴纸的细节跟随笔触。
  const detail = scaleDetails ? stroke / 3.55 : 1
  const line = (x: number, y: number, u: number, v: number, col = light, w = pen) => rule(c, x, y, u, v, col, w)
  const path = (cmd: string, fill: string, border = gold, w = pen) => {
    const shape = new Path2D(cmd)
    if (fill) {
      c.fillStyle = fill
      c.fill(shape)
    }
    if (border) {
      c.strokeStyle = border
      c.lineWidth = w
      c.stroke(shape)
    }
  }
  const oval = (x: number, y: number, w: number, h: number, fill: string, edge = gold, b = pen) => {
    c.beginPath()
    c.ellipse(x, y, w, h, 0, 0, turn)
    if (fill) {
      c.fillStyle = fill
      c.fill()
    }
    c.lineWidth = b
    c.strokeStyle = edge
    c.stroke()
  }
  const block = (x: number, y: number, w: number, h: number, r: number, fill: string, border = light) => {
    c.beginPath()
    c.roundRect(x, y, w, h, r)
    c.fillStyle = fill
    c.fill()
    c.strokeStyle = border
    c.lineWidth = pen
    c.stroke()
  }
  c.save()
  c.translate(x, y + (1 - p) * 18)
  c.globalAlpha *= p
  c.scale(z, z)
  c.lineJoin = 'round'
  c.lineCap = 'round'
  const tint = (a: number, draw: () => void) => {
    c.save()
    c.globalAlpha *= a
    draw()
    c.restore()
  }
  if (kind === 'pass') {
    c.rotate(-0.21 + 0.02 * m)
    path('M-60 -35 C-178 -145 -195 63 -93 56 L-71 38', '', '' + gold, 8)
    c.translate(16, 5)
    block(-88, -53, 176, 110, 9, ink, gold)
    block(-88, -49, 176, 110, 9, ink, light)
    block(-22, -41, 44, 6, 3, gold, gold)
    oval(-46, -2, 13, 13, light, light)
    path('M-70 35 Q-68 14 -46 14 Q-23 14 -22 35Z', light, light)
    line(-1, -5, 60, -5, gold, 6)
    line(-1, 11, 43, 11)
    for (let j = 0; j < 13; j++) line(j * 5, 25, j * 5, 38, light, j % 4 === 1 ? 4 : 1.5)
  } else if (kind === 'box') {
    c.translate(-8, 0)
    c.rotate(-0.03 + 0.02 * m)
    path('M-85 -42 L-3 -78 L88 -45 L9 -4Z', ink)
    path('M-85 -42 L9 -4 V80 L-85 38Z', ink, light)
    path('M9 -4 L88 -45 V38 L9 80Z', ink, gold)
    tint(0.25, () => path('M9 -4 L88 -45 V38 L9 80Z', gold))
    path('M-53 -56 L-36 -63 L55 -27 V6 L45 5 L37 16 V-19Z', gold)
    for (let j = 0; j < 11; j++) {
      const x = -72 + j * 3
      line(x, -2 + j * 1.25, x, 22 + j * 1.25, light, j % 3 === 0 ? 3 : 1.3)
    }
    line(-37, 31, -6, 45)
    line(-37, 20, -16, 29)
  } else if (kind === 'building') {
    c.transform(1, 0, -0.04, 1, 0, 0)
    path('M-115 62V-15L-62 -32V61 M57 60V-49L104 -29V62', ink, light)
    path('M-65 67V-54L6 -81L70 -56V67Z', ink)
    line(6, -80, 6, 66, gold)
    for (const side of [-1, 1])
      for (let i = 0; i < 4; i++)
        for (let j = 0; j < 7; j++) {
          const x = 6 + side * (12 + i * 14.4),
            y = -60 + 5 * i + j * 15
          tint((j * 7 + i + side * 2 + 7) % 5 === 0 ? 0.96 : 0.43, () => line(x, y, x, y + 7, i % 2 ? light : gold, 6))
        }
    for (const side of [-1, 1])
      for (let j = 0; j < 5; j++) {
        const y = -6 + 13 * j
        line(76 * side, y, 96 * side, y + 5, light, 2)
      }
  } else if (kind === 'watch') {
    oval(0, 0, 75, 75, ink, gold, 4)
    oval(0, 0, 66, 66, ink, light, 1.4)
    for (let i = 0; i < 60; i++) {
      const a = (i * turn) / 60,
        x = Math.cos(a),
        y = Math.sin(a),
        r = i % 5 === 0 ? 49 : 58
      line(x * r, y * r, x * 62, y * 62, light, i % 5 === 0 ? 3 : 1)
    }
    line(0, 0, -31, -21, light, 6)
    line(0, 0, 35, -36, light, 4)
    const a = m * 1.4 + 1.1
    line(-11 * Math.cos(a), -11 * Math.sin(a), 57 * Math.cos(a), 57 * Math.sin(a), gold, 2)
    oval(0, 0, 5, 5, gold)
  } else if (kind === 'letter') {
    c.rotate(0.12 - 0.02 * m)
    path('M-104 -13L-6 -76Q0 -80 7 -76L104 -13V71H-104Z', ink, gold)
    block(-82, -44 - 19 * p, 164, 75, 3, light, light)
    for (let i = 0; i < 3; i++) line(-60, -27 - 19 * p + i * 14, 39 + (i % 2) * 19, -27 - 19 * p + i * 14, ink, 3)
    path('M-104 -13L0 42L104 -13V71H-104Z', ink, gold)
    line(-104, 71, -25, 30, light)
    line(104, 71, 25, 30, light)
  } else if (kind === 'coins') {
    const stack = (x: number, y: number, N: number) => {
      for (let i = 0; i < N; i++) {
        const yy = y - i * 11
        path('M' + (x - 48) + ' ' + (yy - 12) + 'h96v12a48 13 0 0 1 -96 0Z', ink, gold, 1.9)
        for (let k = -5; k <= 5; k++)
          line(
            x + 8 * k,
            yy + Math.sqrt(1 - (k * k) / 36) * 12 - 8,
            x + 8 * k,
            yy + Math.sqrt(1 - (k * k) / 36) * 12 - 2,
            gold,
            1.35
          )
      }
      oval(x, y - N * 11, 48, 13, ink, gold, 2.4 * detail)
      oval(x, y - N * 11, 34, 8, '', light, 1.1 * detail)
    }
    stack(26, 45, 10)
    stack(-54, 57, 5)
    c.translate(91, 18)
    c.rotate(0.19 + 0.065 * m)
    oval(0, 0, 37, 47, ink, gold, 4 * detail)
    oval(0, 0, 30, 39, ink, light, 1.4 * detail)
    line(-11, -9, 0, -18, gold, 5)
    line(0, -18, 0, 19, gold, 5)
    line(-10, 19, 10, 19, gold, 5)
  } else if (kind === 'scales') {
    line(0, -66, 0, 63, gold, 6)
    path('M-56 72L-40 58H40L56 72Z', ink, light)
    const b = (1 - p) * 14 + m * 3
    line(-94, -42 - b, 94, -42 + b, gold, 4)
    for (const d of [-1, 1]) {
      const h = -42 + b * d
      c.save()
      c.translate(87 * d, h)
      line(0, 0, -39, 69)
      line(0, 0, 39, 69)
      path('M-43 69Q0 118 43 69Z', ink, gold, 3)
      oval(0, 0, 5, 5, gold)
      c.restore()
    }
    oval(0, -42, 11, 11, ink, gold, 4)
  } else if (kind === 'calendar') {
    c.rotate(-0.075 + 0.018 * m)
    block(-90, -55, 180, 126, 8, ink, gold)
    block(-90, -65, 180, 127, 8, ink, light)
    line(-89, -31, 89, -31, gold)
    for (let i = -2; i <= 2; i++) block(i * 33 - 3, -76, 6, 21, 3, ink, gold)
    for (let j = 0; j < 4; j++)
      for (let i = 0; i < 7; i++) {
        const x = -68 + i * 22.5,
          y = -15 + j * 20
        if (j === 2 && i === 4) oval(x, y, 10, 10, '', gold)
        line(x - 3, y, x + 3, y, j === 2 && i === 4 ? gold : light, 4)
      }
  } else if (kind === 'handover') {
    c.rotate(-.23 + .068*m)
    oval(-90,-5,44,44,ink,light,pen*1.4)
    oval(-90,-5,37,37,'',gold,pen*.7)
    path('M-48 -21H94L115 0L97 16H86L77 7L67 16H44L34 4L23 16H-49Z',ink,light,pen*1.32)
    line(-33,-7,91,-7,gold,pen*1.53)
    oval(-40,0,27,27,ink,gold,pen*1.43)
    oval(-43,0,11,11,ink,light)
    c.rotate(-.27-.08*m)
    path('M-77 23L-55 18H55Q62 18 62 25V62Q62 69 55 69H-55L-77 51Z',ink,gold)
    oval(-56,41,6,6,ink,light)
    line(-35,42,38,42,light,pen*1.7)
  } else if (kind === 'lawbook') {
    c.rotate(-.054 + m*.025)
    path('M-114 -34Q-69 -58 0 -32Q64 -60 115 -34L125 59Q68 40 0 71Q-58 40 -125 59Z',ink,light,pen*1.45)
    path('M-105 -53Q-65 -75 0 -46L0 55Q-53 29 -113 45Z',ink,gold)
    path('M0 -46Q58 -75 105 -53L113 45Q59 29 0 55Z',ink,gold)
    for(const sign of [-1,1]){
      c.save()
      c.scale(sign,1)
      for(let i=0;i<5;i++){
        const y=-21+i*13
        path('M16 '+y+'q30 -12 '+(i===4?'44 -10':'75 -8'),'',light,i===0?pen*1.6:pen*.73)
      }
      c.restore()
    }
    path('M55 -62L74 -61L76 -6L66 -15L57 -5Z',gold)
    line(0,-46,0,55,light)
  } else if (kind === 'checklist'||kind === 'signing'){
    c.translate(-10,0)
    c.rotate(-.063+.025*m)
    block(-77,-67,152,136,4,ink,gold)
    block(-68,-74,153,137,4,ink,light)
    line(-47,-53,41,-53,gold,pen*1.58)
    if(kind==='checklist'){
      for(let i=0;i<3;i++){
        const y=-24+i*33
        block(-48,y-10,19,19,3,ink)
        line(-13,y-1,i===0?48:36,y-1,light,pen*.8)
        const f=Math.min(1,Math.max(0,(p-.2*i)*1.7))
        tint(f,()=>path('M-46 '+y+'l7 6 15 -18','',gold,pen*1.5))
      }
      c.rotate(.11+m*.07)
      line(100,33,131,66,light,pen*4.5)
      oval(76,12,35,35,ink,gold,pen*1.42)
      line(54,4,95,4,light,pen*1.1)
      line(54,17,82,17,light)
      path('M57 28L91 -13Q107 17 79 35Z',gold+'32','')
    }else{
      for(let i=0;i<3;i++)line(-47,-30+17*i,i===2?18:52,-30+17*i,light,pen*.78)
      line(-48,46,37,46,gold)
      c.translate(12*p+3*m,0)
      path('M22 40L31 11L108 -61L124 -45L48 28Z',ink,light,pen*1.5)
      path('M22 40L31 11L48 28Z',gold)
      line(96,-49,112,-33,gold,pen*1.4)
      line(113,-24,82,5,light,pen*1.4)
    }
  } else if (kind === 'paystub'){
    c.rotate(-.101+.045*m)
    block(-107,-48,198,112,5,ink,gold)
    block(-99,-63,202,110,4,ink,light)
    line(-98,-33,103,-33,light)
    line(-75,-49,-21,-49,gold,pen*1.6)
    for(let i=0;i<3;i++){
      line(-74,-16+i*21,-32,-16+i*21,light,pen*.8)
      line(-6,-16+i*21,21,-16+i*21,gold)
    }
    c.translate(76,26-14*(1-p))
    oval(0,0,45,45,ink,gold,pen*1.35)
    oval(0,0,36,36,'',light,pen*.69)
    path('M-16 -19L0 -1L16 -19M0 -1V23M-17 1H17M-17 11H17','',gold,pen*1.58)
  } else if (kind === 'calculator'){
    c.rotate(-.14+m*.048)
    block(-67,-66,136,150,11,ink,gold)
    block(-67,-76,136,150,11,ink,light)
    block(-51,-60,104,34,4,ink,gold)
    for(let i=0;i<4;i++){
      block(33-i*16,-51,9,17,2,ink,i===0?gold:light)
    }
    for(let j=0;j<3;j++)for(let i=0;i<4;i++){
      const r=i===3&&j===2,x=-50+i*28,y=-12+j*26
      block(x,y,18,17,3,r?gold:ink,i===3?gold:light)
      if(r){line(x+4,y+6,x+14,y+6,ink,pen*.58);line(x+4,y+11,x+14,y+11,ink,pen*.58)}
    }
  } else if (kind === 'lens') {
    c.translate(-13 + 9 * m, -9)
    c.rotate(-0.18 + 0.065 * m)
    line(45, 46, 110, 110, light, 16 + 6 * detail)
    line(45, 46, 110, 110, ink, 16)
    line(50, 65, 76, 91, gold, 3)
    oval(0, 0, 62, 62, ink, gold, 7 * detail)
    oval(0, 0, 52, 52, ink, light, 2 * detail)
    path('M-37 -14 Q-29 -36 -8 -39', '', gold, 5)
    tint(0.25, () => path('M-37 33L33 -36Q57 0 15 31Q-8 54 -37 33Z', light, ''))
  } else {
    c.rotate(-0.11 + 0.03 * m)
    path('M-104 -57H-33L-18 -42H94V59H-104Z', ink, gold, 3)
    block(-85, -29, 161, 82, 4, ink, light)
    line(-77, -18, 61, -18)
    line(-77, -10, 70, -10)
    path('M-108 -6H110L91 71H-92Z', ink, gold, 4)
    block(-44, 13, 88, 29, 4, ink, light)
    line(-30, 27, 30, 27, gold)
  }
  c.restore()
}
