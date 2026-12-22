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
  ['lens', '放大镜']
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
  stroke: number
) {
  const turn = Math.PI * 2
  const pen = stroke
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
      oval(x, y - N * 11, 48, 13, ink, gold, 2.4)
      oval(x, y - N * 11, 34, 8, '', light, 1.1)
    }
    stack(26, 45, 10)
    stack(-54, 57, 5)
    c.translate(91, 18)
    c.rotate(0.19 + 0.065 * m)
    oval(0, 0, 37, 47, ink, gold, 4)
    oval(0, 0, 30, 39, ink, light, 1.4)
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
  } else if (kind === 'lens') {
    c.translate(-13 + 9 * m, -9)
    c.rotate(-0.18 + 0.065 * m)
    line(45, 46, 110, 110, light, 22)
    line(45, 46, 110, 110, ink, 16)
    line(50, 65, 76, 91, gold, 3)
    oval(0, 0, 62, 62, ink, gold, 7)
    oval(0, 0, 52, 52, ink, light, 2)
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
