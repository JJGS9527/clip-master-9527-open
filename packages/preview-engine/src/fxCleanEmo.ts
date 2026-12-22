/**
 * 干净零件库 · 情绪元素（e01–e32）：爱心、晕、哭、冒汗、生气、问号……
 * 全是实心填充的扁平图形，不描边，符号用正常的颜色（红心、蓝色汗珠、金黄星星…），只有字和版面要求低饱和，情绪符号不受这个限制。
 * 位置跟着脸走：where = tr 头右上（默认）/ tl 头左上 / top 头顶 / r 脸右边 / l 脸左边 / face 脸上（泪、腮红、星星眼按眼睛 / 脸颊画）。
 * 出场：轻轻弹出来，停着的时候各自循环动（跳、飘、转、闪），最后 0.3 秒淡掉。
 */
import { circle, drawLine, easeOut, easeSoft, hash, prog, ring, rrPath, soft, withAlpha, type Box, type Env } from './fxCleanKit'

/** 情绪色：符号用正常的颜色（红心是红的、汗珠是蓝的、星星是金黄的），一眼认得出 */
const C = {
  rose: '#ff4d6d',
  roseDeep: '#e63946',
  blue: '#4dabf7',
  blueDeep: '#1c7ed6',
  red: '#f03e3e',
  amber: '#ffc93c',
  amberDeep: '#f59f00',
  sage: '#40c057',
  grey: '#adb5bd',
  greyDeep: '#495057',
  white: '#ffffff',
  ink: '#212529',
  lilac: '#9775fa'
}

export type EmoIn = { face: Box; where: string; age: number; life: number; size?: number }
type Pt = { x: number; y: number }
export type EmoDesign = { id: string; key: string; name: string; draw: (e: Env, p: Pt, s: number, age: number, face: Box) => void }

const D: EmoDesign[] = []
const add = (id: string, key: string, name: string, draw: EmoDesign['draw']): void => {
  D.push({ id, key, name, draw })
}

/** 爱心（实心）：中心 x,y，宽 s */
function heart(e: Env, x: number, y: number, s: number, color: string): void {
  const { ctx } = e
  ctx.fillStyle = color
  ctx.beginPath()
  const w = s / 2
  ctx.moveTo(x, y + w * 0.9)
  ctx.bezierCurveTo(x - w * 1.25, y + w * 0.05, x - w * 0.95, y - w * 0.95, x, y - w * 0.35)
  ctx.bezierCurveTo(x + w * 0.95, y - w * 0.95, x + w * 1.25, y + w * 0.05, x, y + w * 0.9)
  ctx.fill()
}
/** 水滴（尖朝上） */
function drop(e: Env, x: number, y: number, s: number, color: string): void {
  const { ctx } = e
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.moveTo(x, y - s * 0.6)
  ctx.bezierCurveTo(x + s * 0.12, y - s * 0.3, x + s * 0.42, y - s * 0.05, x + s * 0.42, y + s * 0.18)
  ctx.arc(x, y + s * 0.18, s * 0.42, 0, Math.PI)
  ctx.bezierCurveTo(x - s * 0.42, y - s * 0.05, x - s * 0.12, y - s * 0.3, x, y - s * 0.6)
  ctx.fill()
}
/** 星形（n 个角） */
function star(e: Env, x: number, y: number, r: number, color: string, n = 5, inner = 0.45, rot = -Math.PI / 2): void {
  const { ctx } = e
  ctx.fillStyle = color
  ctx.beginPath()
  for (let i = 0; i < n * 2; i += 1) {
    const rr = i % 2 ? r * inner : r
    const a = rot + (i * Math.PI) / n
    if (i) ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr)
    else ctx.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr)
  }
  ctx.closePath()
  ctx.fill()
}
/** 四角闪光 */
const sparkle = (e: Env, x: number, y: number, r: number, color: string): void => star(e, x, y, r, color, 4, 0.22)
/** 实心圆角条（以中心 + 角度画） */
function rbar(e: Env, x: number, y: number, len: number, th: number, ang: number, color: string): void {
  const { ctx } = e
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(ang)
  ctx.fillStyle = color
  rrPath(ctx, -len / 2, -th / 2, len, th, th / 2)
  ctx.fill()
  ctx.restore()
}
/** 云朵 */
function cloud(e: Env, x: number, y: number, s: number, color: string): void {
  circle(e.ctx, x - s * 0.28, y + s * 0.05, s * 0.24, color)
  circle(e.ctx, x, y - s * 0.08, s * 0.32, color)
  circle(e.ctx, x + s * 0.3, y + s * 0.04, s * 0.26, color)
  e.ctx.fillStyle = color
  rrPath(e.ctx, x - s * 0.5, y, s, s * 0.3, s * 0.15)
  e.ctx.fill()
}
const bob = (age: number, f = 2.4, a = 0.06): number => Math.sin(age * f) * a

add('e01', 'heart', '爱心（一颗灰玫瑰色爱心一跳一跳）', (e, p, s, age) => {
  const beat = 1 + Math.max(0, Math.sin(age * 7)) * 0.1
  soft(e.ctx, s * 0.2, 0.18, s * 0.04, () => heart(e, p.x, p.y, s * beat, C.rose))
  circle(e.ctx, p.x - s * 0.17, p.y - s * 0.12, s * 0.07, 'rgba(255,255,255,0.55)')
})
add('e02', 'hearts', '爱心飘飘（三颗小爱心往上飘）', (e, p, s, age) => {
  for (let i = 0; i < 3; i += 1) {
    const k = (age * 0.6 + i / 3) % 1
    e.ctx.globalAlpha = Math.sin(k * Math.PI)
    heart(e, p.x + (i - 1) * s * 0.42 + Math.sin(age * 2 + i) * s * 0.08, p.y + s * 0.4 - k * s * 1.1, s * (0.42 + i * 0.08), i === 1 ? C.rose : C.roseDeep)
  }
  e.ctx.globalAlpha = 1
})
add('e03', 'broken', '心碎（一颗心裂成两半往下掉）', (e, p, s, age) => {
  const k = easeOut(prog(age, 0.35, 0.6))
  const { ctx } = e
  for (const side of [-1, 1]) {
    ctx.save()
    ctx.translate(p.x + side * k * s * 0.12, p.y + k * s * 0.12)
    ctx.rotate(side * k * 0.25)
    ctx.beginPath()
    ctx.rect(side < 0 ? -s : 0, -s, s, s * 2)
    ctx.clip()
    heart(e, 0, 0, s, C.greyDeep)
    ctx.restore()
  }
})
add('e04', 'dizzy', '晕（一圈螺旋在头上转）', (e, p, s, age) => {
  const { ctx } = e
  ctx.save()
  ctx.translate(p.x, p.y)
  ctx.rotate(age * 4)
  for (let i = 0; i < 26; i += 1) {
    const a = i * 0.48
    const r = s * (0.06 + i * 0.016)
    circle(ctx, Math.cos(a) * r, Math.sin(a) * r * 0.75, s * (0.035 + i * 0.0018), C.lilac)
  }
  ctx.restore()
})
add('e05', 'stars', '冒星星（三颗小星绕着头顶转）', (e, p, s, age) => {
  for (let i = 0; i < 3; i += 1) {
    const a = age * 2.6 + (i * Math.PI * 2) / 3
    const x = p.x + Math.cos(a) * s * 0.7
    const y = p.y + Math.sin(a) * s * 0.22
    star(e, x, y, s * (0.2 + (Math.sin(a) + 1) * 0.04), C.amber)
  }
})
add('e06', 'tears', '流泪（两只眼睛下面泪珠往下掉）', (e, _p, s, age, f) => {
  for (const side of [-1, 1]) {
    const x = f.x + f.w / 2 + side * f.w * 0.2
    const k = (age * 0.9 + (side > 0 ? 0.4 : 0)) % 1
    e.ctx.globalAlpha = 1 - k * 0.6
    drop(e, x, f.y + f.h * 0.5 + k * f.h * 0.35, s * 0.32, C.blue)
  }
  e.ctx.globalAlpha = 1
})
add('e07', 'sweat', '冒汗（太阳穴一颗大汗珠慢慢滑）', (e, p, s, age) => {
  const y = p.y + ((age * 0.25) % 0.4) * s
  drop(e, p.x, y, s * 0.6, C.blue)
  circle(e.ctx, p.x - s * 0.08, y + s * 0.05, s * 0.06, 'rgba(255,255,255,0.6)')
})
add('e08', 'anger', '生气（一个十字青筋，一胀一胀）', (e, p, s, age) => {
  const k = 1 + Math.max(0, Math.sin(age * 8)) * 0.12
  const r = s * 0.28 * k
  for (let i = 0; i < 4; i += 1) {
    const a = (i * Math.PI) / 2 + Math.PI / 4
    rbar(e, p.x + Math.cos(a) * r, p.y + Math.sin(a) * r, s * 0.34 * k, s * 0.12, a + Math.PI / 2, C.red)
  }
})
add('e09', 'question', '问号（一个圆泡里的问号，上下浮）', (e, p, s, age) => {
  const y = p.y + bob(age) * s
  soft(e.ctx, s * 0.2, 0.15, s * 0.04, () => circle(e.ctx, p.x, y, s * 0.46, C.white))
  drawLine(e.ctx, '?', p.x, y + s * 0.02, 'center', { size: s * 0.62, weight: 800, color: C.blueDeep })
})
add('e10', 'exclaim', '感叹号（一个粗感叹号 + 两边几道短线）', (e, p, s, age) => {
  const k = 1 + Math.max(0, Math.sin(age * 6)) * 0.06
  drawLine(e.ctx, '!', p.x, p.y, 'center', { size: s * 0.9 * k, weight: 900, color: C.red })
  for (const side of [-1, 1]) for (let i = -1; i <= 1; i += 1) rbar(e, p.x + side * s * 0.42, p.y - s * 0.2 + i * s * 0.18, s * 0.18, s * 0.06, i * side * 0.4, C.red)
})
add('e11', 'sparkle', '闪光（几颗四角星一闪一闪）', (e, p, s, age) => {
  const pts = [
    [0, 0, 0.4],
    [0.55, -0.35, 0.24],
    [-0.45, 0.35, 0.2],
    [0.4, 0.45, 0.16]
  ]
  pts.forEach(([dx, dy, r], i) => {
    const tw = 0.6 + 0.4 * Math.sin(age * 5 + i * 1.7)
    sparkle(e, p.x + (dx as number) * s, p.y + (dy as number) * s, s * (r as number) * tw, i % 2 ? C.amber : C.white)
  })
})
add('e12', 'bulb', '灵感灯泡（灯泡亮起 + 一圈短光芒）', (e, p, s, age) => {
  const { ctx } = e
  const on = 0.75 + 0.25 * Math.sin(age * 4)
  for (let i = 0; i < 7; i += 1) {
    const a = -Math.PI + (i / 6) * Math.PI
    rbar(e, p.x + Math.cos(a) * s * 0.62, p.y - s * 0.08 + Math.sin(a) * s * 0.62, s * 0.18 * on, s * 0.06, a, C.amber)
  }
  soft(ctx, s * 0.3, 0.3 * on, 0, () => circle(ctx, p.x, p.y - s * 0.08, s * 0.32, C.amber), '212,176,114')
  ctx.fillStyle = C.grey
  rrPath(ctx, p.x - s * 0.14, p.y + s * 0.2, s * 0.28, s * 0.2, s * 0.05)
  ctx.fill()
})
add('e13', 'thumb', '点赞（一个圆形徽章里竖大拇指）', (e, p, s, age) => {
  const { ctx } = e
  const k = 1 + Math.max(0, Math.sin(age * 5)) * 0.06
  soft(ctx, s * 0.2, 0.18, s * 0.04, () => circle(ctx, p.x, p.y, s * 0.5 * k, C.sage))
  ctx.fillStyle = C.white
  rrPath(ctx, p.x - s * 0.2, p.y - s * 0.02, s * 0.36, s * 0.26, s * 0.06)
  ctx.fill()
  rrPath(ctx, p.x - s * 0.02, p.y - s * 0.3, s * 0.13, s * 0.32, s * 0.06)
  ctx.fill()
  rrPath(ctx, p.x - s * 0.3, p.y - s * 0.02, s * 0.08, s * 0.26, s * 0.03)
  ctx.fill()
})
add('e14', 'haha', '哈哈（两个「哈」字一上一下地跳）', (e, p, s, age) => {
  for (let i = 0; i < 2; i += 1) {
    const y = p.y - Math.abs(Math.sin(age * 6 + i * 1.4)) * s * 0.2
    drawLine(e.ctx, '哈', p.x + (i - 0.5) * s * 0.6, y + i * s * 0.18, 'center', { size: s * 0.5, weight: 800, color: i ? C.amberDeep : C.red })
  }
})
add('e15', 'blush', '脸红（两边脸颊两团淡粉 + 几道小竖线）', (e, _p, s, _age, f) => {
  for (const side of [-1, 1]) {
    const x = f.x + f.w / 2 + side * f.w * 0.3
    const y = f.y + f.h * 0.62
    e.ctx.save()
    e.ctx.globalAlpha *= 0.55
    e.ctx.fillStyle = C.rose
    e.ctx.beginPath()
    e.ctx.ellipse(x, y, f.w * 0.13, f.w * 0.07, 0, 0, Math.PI * 2)
    e.ctx.fill()
    e.ctx.restore()
    for (let i = -1; i <= 1; i += 1) rbar(e, x + i * f.w * 0.05, y, s * 0.12, s * 0.035, Math.PI / 2, C.roseDeep)
  }
})
add('e16', 'music', '音符（两个音符摇摇摆摆往上飘）', (e, p, s, age) => {
  const { ctx } = e
  for (let i = 0; i < 2; i += 1) {
    const k = (age * 0.5 + i * 0.5) % 1
    const x = p.x + (i ? s * 0.35 : -s * 0.2) + Math.sin(age * 3 + i) * s * 0.08
    const y = p.y + s * 0.3 - k * s * 0.8
    ctx.globalAlpha = Math.sin(k * Math.PI)
    ctx.save()
    ctx.translate(x, y)
    ctx.fillStyle = i ? C.blueDeep : C.lilac
    ctx.beginPath()
    ctx.ellipse(0, 0, s * 0.13, s * 0.1, -0.4, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillRect(s * 0.09, -s * 0.42, s * 0.05, s * 0.42)
    ctx.fillRect(s * 0.09, -s * 0.42, s * 0.18, s * 0.06)
    ctx.restore()
  }
  ctx.globalAlpha = 1
})
add('e17', 'zzz', '困（Z Z Z 往右上飘）', (e, p, s, age) => {
  for (let i = 0; i < 3; i += 1) {
    const k = (age * 0.45 + i / 3) % 1
    e.ctx.globalAlpha = Math.sin(k * Math.PI)
    drawLine(e.ctx, 'Z', p.x + k * s * 0.6, p.y + s * 0.3 - k * s * 0.9, 'center', { size: s * (0.3 + k * 0.25), weight: 800, color: C.blueDeep })
  }
  e.ctx.globalAlpha = 1
})
add('e18', 'fire', '燃（一团火苗跳动）', (e, p, s, age) => {
  const { ctx } = e
  const fl = (k: number, w: number, h: number, c: string): void => {
    const sw = Math.sin(age * 9 + k) * w * 0.12
    ctx.fillStyle = c
    ctx.beginPath()
    ctx.moveTo(p.x + sw, p.y - h)
    ctx.bezierCurveTo(p.x + w * 0.6, p.y - h * 0.4, p.x + w * 0.55, p.y + h * 0.35, p.x, p.y + h * 0.4)
    ctx.bezierCurveTo(p.x - w * 0.55, p.y + h * 0.35, p.x - w * 0.6, p.y - h * 0.4, p.x + sw, p.y - h)
    ctx.fill()
  }
  fl(0, s * 0.8, s * 0.6, C.red)
  fl(1.3, s * 0.5, s * 0.4, C.amber)
})
add('e19', 'cold', '冷（一片雪花慢慢转）', (e, p, s, age) => {
  for (let i = 0; i < 3; i += 1) rbar(e, p.x, p.y, s * 0.9, s * 0.08, age * 0.8 + (i * Math.PI) / 3, C.blue)
  for (let i = 0; i < 6; i += 1) {
    const a = age * 0.8 + (i * Math.PI) / 3
    const x = p.x + Math.cos(a) * s * 0.3
    const y = p.y + Math.sin(a) * s * 0.3
    rbar(e, x, y, s * 0.22, s * 0.06, a + Math.PI / 4, C.blue)
    rbar(e, x, y, s * 0.22, s * 0.06, a - Math.PI / 4, C.blue)
  }
})
add('e20', 'shock', '震惊（头顶一圈放射的短楔形一胀一胀）', (e, p, s, age) => {
  const { ctx } = e
  const k = 1 + Math.sin(age * 10) * 0.08
  ctx.fillStyle = C.greyDeep
  for (let i = 0; i < 7; i += 1) {
    const a = -Math.PI + 0.25 + (i / 6) * (Math.PI - 0.5)
    const r0 = s * 0.4 * k
    const r1 = s * 0.75 * k
    ctx.beginPath()
    ctx.moveTo(p.x + Math.cos(a - 0.08) * r0, p.y + Math.sin(a - 0.08) * r0)
    ctx.lineTo(p.x + Math.cos(a) * r1, p.y + Math.sin(a) * r1)
    ctx.lineTo(p.x + Math.cos(a + 0.08) * r0, p.y + Math.sin(a + 0.08) * r0)
    ctx.closePath()
    ctx.fill()
  }
})
add('e21', 'check', '对（绿色圆里一个对勾）', (e, p, s) => {
  const { ctx } = e
  soft(ctx, s * 0.2, 0.18, s * 0.04, () => circle(ctx, p.x, p.y, s * 0.46, C.sage))
  ctx.fillStyle = C.white
  ctx.beginPath()
  const pts = [
    [-0.24, 0.0],
    [-0.08, 0.17],
    [0.25, -0.17],
    [0.18, -0.24],
    [-0.08, 0.03],
    [-0.17, -0.07]
  ]
  pts.forEach(([a, b], i) => (i ? ctx.lineTo(p.x + (a as number) * s, p.y + (b as number) * s) : ctx.moveTo(p.x + (a as number) * s, p.y + (b as number) * s)))
  ctx.closePath()
  ctx.fill()
})
add('e22', 'cross', '错（红色圆里一个叉）', (e, p, s, age) => {
  const shake = Math.sin(age * 18) * s * 0.03 * (1 - prog(age, 0.3, 0.4))
  soft(e.ctx, s * 0.2, 0.18, s * 0.04, () => circle(e.ctx, p.x + shake, p.y, s * 0.46, C.red))
  rbar(e, p.x + shake, p.y, s * 0.5, s * 0.1, Math.PI / 4, C.white)
  rbar(e, p.x + shake, p.y, s * 0.5, s * 0.1, -Math.PI / 4, C.white)
})
add('e23', 'stareye', '星星眼（两只眼睛上各一颗闪着的星）', (e, _p, s, age, f) => {
  for (const side of [-1, 1]) {
    const tw = 0.85 + 0.15 * Math.sin(age * 7 + side)
    star(e, f.x + f.w / 2 + side * f.w * 0.2, f.y + f.h * 0.42, s * 0.24 * tw, C.amber)
  }
})
add('e24', 'think', '思考（一串小圆点连到一朵想法云，云里三个点）', (e, p, s, age) => {
  circle(e.ctx, p.x - s * 0.5, p.y + s * 0.5, s * 0.06, C.white)
  circle(e.ctx, p.x - s * 0.35, p.y + s * 0.3, s * 0.09, C.white)
  soft(e.ctx, s * 0.2, 0.14, s * 0.03, () => cloud(e, p.x, p.y - s * 0.05, s * 0.95, C.white))
  for (let i = 0; i < 3; i += 1) circle(e.ctx, p.x + (i - 1) * s * 0.2, p.y + s * 0.02, s * 0.05 * (0.7 + 0.3 * Math.sin(age * 5 - i)), C.grey)
})
add('e25', 'dots', '无语（三个点一个一个出来）', (e, p, s, age) => {
  for (let i = 0; i < 3; i += 1) {
    const k = easeSoft(prog(age % 2.4, i * 0.3, 0.25))
    circle(e.ctx, p.x + (i - 1) * s * 0.3, p.y, s * 0.09 * k, C.greyDeep)
  }
})
add('e26', 'crown', '皇冠（一顶金驼色小皇冠，轻轻晃）', (e, p, s, age) => {
  const { ctx } = e
  ctx.save()
  ctx.translate(p.x, p.y)
  ctx.rotate(Math.sin(age * 2) * 0.06)
  ctx.fillStyle = C.amber
  ctx.beginPath()
  ctx.moveTo(-s * 0.45, s * 0.2)
  ctx.lineTo(-s * 0.45, -s * 0.2)
  ctx.lineTo(-s * 0.22, s * 0.02)
  ctx.lineTo(0, -s * 0.3)
  ctx.lineTo(s * 0.22, s * 0.02)
  ctx.lineTo(s * 0.45, -s * 0.2)
  ctx.lineTo(s * 0.45, s * 0.2)
  ctx.closePath()
  ctx.fill()
  circle(ctx, 0, -s * 0.34, s * 0.06, C.amberDeep)
  circle(ctx, -s * 0.45, -s * 0.24, s * 0.05, C.amberDeep)
  circle(ctx, s * 0.45, -s * 0.24, s * 0.05, C.amberDeep)
  ctx.restore()
})
add('e27', 'rain', '乌云（头顶一朵灰云在下小雨）', (e, p, s, age) => {
  for (let i = 0; i < 5; i += 1) {
    const k = (age * 1.4 + hash(i) * 1) % 1
    e.ctx.globalAlpha = 1 - k
    rbar(e, p.x + (i - 2) * s * 0.18, p.y + s * 0.25 + k * s * 0.55, s * 0.14, s * 0.04, Math.PI / 2, C.blue)
  }
  e.ctx.globalAlpha = 1
  cloud(e, p.x, p.y, s, C.grey)
})
add('e28', 'sun', '开心太阳（一颗小太阳，光芒慢慢转）', (e, p, s, age) => {
  for (let i = 0; i < 8; i += 1) {
    const a = age * 1.2 + (i * Math.PI) / 4
    rbar(e, p.x + Math.cos(a) * s * 0.5, p.y + Math.sin(a) * s * 0.5, s * 0.18, s * 0.07, a, C.amber)
  }
  circle(e.ctx, p.x, p.y, s * 0.3, C.amber)
  circle(e.ctx, p.x - s * 0.1, p.y - s * 0.04, s * 0.03, C.ink)
  circle(e.ctx, p.x + s * 0.1, p.y - s * 0.04, s * 0.03, C.ink)
  ring(e.ctx, p.x, p.y + s * 0.02, s * 0.12, s * 0.035, C.ink, 0.3, Math.PI - 0.3)
})
add('e29', 'bolt', '闪电（一道闪电闪两下）', (e, p, s, age) => {
  const on = Math.floor(age * 6) % 3 !== 1 ? 1 : 0.35
  const { ctx } = e
  ctx.globalAlpha *= on
  ctx.fillStyle = C.amber
  ctx.beginPath()
  ctx.moveTo(p.x + s * 0.1, p.y - s * 0.5)
  ctx.lineTo(p.x - s * 0.25, p.y + s * 0.05)
  ctx.lineTo(p.x - s * 0.02, p.y + s * 0.05)
  ctx.lineTo(p.x - s * 0.12, p.y + s * 0.5)
  ctx.lineTo(p.x + s * 0.27, p.y - s * 0.08)
  ctx.lineTo(p.x + s * 0.03, p.y - s * 0.08)
  ctx.closePath()
  ctx.fill()
  ctx.globalAlpha /= on
})
add('e30', 'flower', '小花（一朵五瓣小花慢慢转）', (e, p, s, age) => {
  for (let i = 0; i < 5; i += 1) {
    const a = age * 0.7 + (i * Math.PI * 2) / 5
    circle(e.ctx, p.x + Math.cos(a) * s * 0.22, p.y + Math.sin(a) * s * 0.22, s * 0.17, C.rose)
  }
  circle(e.ctx, p.x, p.y, s * 0.14, C.amber)
})
add('e31', 'hundred', '一百分（一个圆章写着 100）', (e, p, s, age) => {
  const k = easeSoft(prog(age, 0, 0.35))
  e.ctx.save()
  e.ctx.translate(p.x, p.y)
  e.ctx.scale(k, k)
  soft(e.ctx, s * 0.2, 0.18, s * 0.04, () => circle(e.ctx, 0, 0, s * 0.48, C.red))
  ring(e.ctx, 0, 0, s * 0.4, s * 0.03, 'rgba(255,255,255,0.7)')
  drawLine(e.ctx, '100', 0, s * 0.02, 'center', { size: s * 0.34, weight: 800, color: C.white })
  e.ctx.restore()
})
add('e32', 'sigh', '叹气（嘴边飘出一团小白气）', (e, _p, s, age, f) => {
  const k = (age * 0.5) % 1
  const x = f.x + f.w * 0.9 + k * s * 0.6
  const y = f.y + f.h * 0.8 - k * s * 0.15
  e.ctx.globalAlpha = 0.85 * (1 - k)
  cloud(e, x, y, s * (0.5 + k * 0.4), C.white)
  e.ctx.globalAlpha = 1
})

export const EMO_DESIGNS: readonly EmoDesign[] = D
const BY_ID = new Map<string, EmoDesign>()
for (const d of D) {
  BY_ID.set(d.id, d)
  BY_ID.set(d.key, d)
}
/** 按编号（e05）或名字（dizzy）找 */
export const emoDesign = (id: string): EmoDesign | undefined => BY_ID.get(id.trim().toLowerCase())

/** 放在脸的哪个位置（画布像素） */
function anchor(face: Box, where: string, s: number): { x: number; y: number } {
  const cx = face.x + face.w / 2
  switch (where) {
    case 'tl':
      return { x: face.x - s * 0.15, y: face.y - s * 0.35 }
    case 'top':
      return { x: cx, y: face.y - s * 0.75 }
    case 'r':
      return { x: face.x + face.w + s * 0.55, y: face.y + face.h * 0.35 }
    case 'l':
      return { x: face.x - s * 0.55, y: face.y + face.h * 0.35 }
    case 'face':
      return { x: cx, y: face.y + face.h * 0.5 }
    default:
      return { x: face.x + face.w + s * 0.15, y: face.y - s * 0.35 }
  }
}

/** 画一个情绪元素：弹出 0.3 秒 → 循环动 → 最后 0.3 秒淡掉 */
export function drawEmo(e: Env, id: string, m: EmoIn): void {
  const d = emoDesign(id)
  if (!d) return
  const s = m.size ?? Math.min(e.S * 0.16, Math.max(e.S * 0.09, m.face.w * 0.5))
  const p = anchor(m.face, m.where, s)
  const pin = easeSoft(prog(m.age, 0, 0.32))
  const out = 1 - easeOut(prog(m.age, m.life - 0.3, 0.3))
  if (out <= 0.01 || pin <= 0.01) return
  const { ctx } = e
  ctx.save()
  ctx.translate(p.x, p.y)
  ctx.scale(pin, pin)
  ctx.translate(-p.x, -p.y)
  withAlpha(e, out, (ee) => d.draw(ee, p, s, m.age, m.face))
  ctx.restore()
}
