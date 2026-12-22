/**
 * 干净零件库 · 背景（b01–b32）。主画面缩小、分屏、标题页时露出来的那一层。
 * 都是低饱和配色（跟着配色 pal 走），横平竖直；会动的背景动得很慢，energy 越大动得越明显（律动图文一直在流动）。
 * host：口播画面（模糊 / 暗化 / 双色调那几种用）。
 */
import { bar, blurredPict, circle, coverPict, hash, mix, mkCanvas, rgba, type Env, type Pict } from './fxCleanKit'

export type BgIn = { host: Pict | null; hostKey: string }
export type BgDesign = { id: string; name: string; draw: (e: Env, b: BgIn) => void }

const D: BgDesign[] = []
const add = (id: string, name: string, draw: BgDesign['draw']): void => {
  D.push({ id, name, draw })
}
/** 背景动的速度：安静时也有一点点，energy 1 时快三倍 */
const spd = (e: Env): number => 0.25 + e.energy * 0.75
const fill = (e: Env, c: string): void => {
  e.ctx.fillStyle = c
  e.ctx.fillRect(0, 0, e.W, e.H)
}
function vgrad(e: Env, a: string, b: string): void {
  const g = e.ctx.createLinearGradient(0, 0, 0, e.H)
  g.addColorStop(0, a)
  g.addColorStop(1, b)
  e.ctx.fillStyle = g
  e.ctx.fillRect(0, 0, e.W, e.H)
}
function radial(e: Env, x: number, y: number, r: number, c: string, a: number): void {
  const g = e.ctx.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, rgba(c, a))
  g.addColorStop(1, rgba(c, 0))
  e.ctx.fillStyle = g
  e.ctx.fillRect(x - r, y - r, r * 2, r * 2)
}
/** 纸颗粒（缓存一张小噪点图平铺） */
let grainCv: HTMLCanvasElement | null = null
function grain(e: Env, a: number): void {
  if (!grainCv) {
    grainCv = mkCanvas(160, 160)
    const c = grainCv?.getContext('2d')
    if (c && grainCv) {
      const img = c.createImageData(160, 160)
      for (let i = 0; i < img.data.length; i += 4) {
        const v = 110 + hash(i * 0.37) * 145
        img.data[i] = v
        img.data[i + 1] = v
        img.data[i + 2] = v
        img.data[i + 3] = 255
      }
      c.putImageData(img, 0, 0)
    }
  }
  if (!grainCv) return
  const p = e.ctx.createPattern(grainCv, 'repeat')
  if (!p) return
  e.ctx.save()
  e.ctx.globalAlpha = a
  e.ctx.globalCompositeOperation = 'multiply'
  e.ctx.fillStyle = p
  e.ctx.fillRect(0, 0, e.W, e.H)
  e.ctx.restore()
}
const line = (e: Env, dark = 0.07): string => (e.pal.dark ? rgba('#ffffff', dark * 0.8) : rgba(e.pal.ink, dark))

add('b01', '纯色（配色的底色）', (e) => fill(e, e.pal.bg))
add('b02', '上下渐变（底色到第二底色）', (e) => vgrad(e, e.pal.bg, e.pal.bg2))
add('b03', '中心柔光（底色 + 中间一团浅光，缓慢呼吸）', (e) => {
  fill(e, e.pal.bg2)
  radial(e, e.W / 2, e.H * 0.45, Math.max(e.W, e.H) * (0.62 + Math.sin(e.t * 0.6 * spd(e)) * 0.04), e.pal.light, 0.95)
})
add('b04', '左右渐变（左浅右深）', (e) => {
  const g = e.ctx.createLinearGradient(0, 0, e.W, 0)
  g.addColorStop(0, e.pal.light)
  g.addColorStop(1, e.pal.bg2)
  e.ctx.fillStyle = g
  e.ctx.fillRect(0, 0, e.W, e.H)
})
add('b05', '细网格（浅底 + 一层很淡的细网格，慢慢平移）', (e) => {
  fill(e, e.pal.bg)
  const g = e.S * 0.06
  const off = (e.t * g * 0.15 * spd(e)) % g
  e.ctx.fillStyle = line(e)
  for (let x = -off; x < e.W; x += g) e.ctx.fillRect(x, 0, 1, e.H)
  for (let y = -off; y < e.H; y += g) e.ctx.fillRect(0, y, e.W, 1)
})
add('b06', '点阵（浅底 + 一层规整的小圆点）', (e) => {
  fill(e, e.pal.bg)
  const g = e.S * 0.045
  const off = (e.t * g * 0.12 * spd(e)) % g
  for (let y = g / 2 - off; y < e.H + g; y += g) for (let x = g / 2; x < e.W; x += g) circle(e.ctx, x, y, e.S * 0.0028, line(e, 0.16))
})
add('b07', '横线本（浅底 + 一行行淡横线 + 左边一道竖线）', (e) => {
  fill(e, e.pal.light)
  const g = e.S * 0.055
  e.ctx.fillStyle = line(e, 0.08)
  for (let y = g * 2; y < e.H; y += g) e.ctx.fillRect(0, y, e.W, Math.max(1, e.S * 0.0015))
  e.ctx.fillStyle = rgba(e.pal.accent, 0.35)
  e.ctx.fillRect(e.S * 0.1, 0, Math.max(1, e.S * 0.002), e.H)
})
add('b08', '纸纹（底色 + 细细的纸颗粒）', (e) => {
  fill(e, e.pal.bg)
  grain(e, 0.18)
})
add('b09', '柔焦光斑（几团很淡的圆形光斑慢慢漂）', (e) => {
  vgrad(e, e.pal.bg, e.pal.bg2)
  for (let i = 0; i < 9; i += 1) {
    const sp = spd(e) * 0.05
    const x = ((hash(i * 3.1) + e.t * sp * (0.3 + hash(i) * 0.5)) % 1.2) * e.W - e.W * 0.1
    const y = (0.15 + hash(i * 7.7) * 0.75) * e.H + Math.sin(e.t * 0.4 + i) * e.S * 0.02
    radial(e, x, y, e.S * (0.08 + hash(i * 1.9) * 0.12), i % 2 ? e.pal.accent : e.pal.light, 0.22)
  }
})
add('b10', '极光（两三团大色雾缓慢流动）', (e) => {
  fill(e, e.pal.bg)
  const t = e.t * 0.12 * spd(e)
  radial(e, e.W * (0.3 + Math.sin(t) * 0.15), e.H * (0.3 + Math.cos(t * 0.8) * 0.1), Math.max(e.W, e.H) * 0.55, e.pal.accent, 0.28)
  radial(e, e.W * (0.75 + Math.cos(t * 0.9) * 0.12), e.H * (0.7 + Math.sin(t * 1.1) * 0.1), Math.max(e.W, e.H) * 0.5, e.pal.accent2, 0.24)
  radial(e, e.W * 0.5, e.H * (0.5 + Math.sin(t * 0.6) * 0.15), Math.max(e.W, e.H) * 0.4, e.pal.light, 0.4)
})
add('b11', '上下分色（上大半底色，下面一截第二底色）', (e) => {
  fill(e, e.pal.bg)
  e.ctx.fillStyle = e.pal.bg2
  e.ctx.fillRect(0, e.H * 0.62, e.W, e.H * 0.38)
})
add('b12', '左右分栏（左边一栏第二底色）', (e) => {
  fill(e, e.pal.bg)
  e.ctx.fillStyle = e.pal.bg2
  e.ctx.fillRect(0, 0, e.W * 0.38, e.H)
})
add('b13', '同心圆（中心一圈圈很淡的圆环慢慢外扩）', (e) => {
  fill(e, e.pal.bg)
  const g = e.S * 0.09
  const off = (e.t * g * 0.2 * spd(e)) % g
  const R = Math.hypot(e.W, e.H) * 0.6
  for (let r = off; r < R; r += g) {
    e.ctx.fillStyle = line(e, 0.06)
    e.ctx.beginPath()
    e.ctx.arc(e.W / 2, e.H * 0.42, r + 1, 0, Math.PI * 2)
    e.ctx.arc(e.W / 2, e.H * 0.42, Math.max(0, r - 1), Math.PI * 2, 0, true)
    e.ctx.fill()
  }
})
add('b14', '水波横纹（一组很淡的横向波纹慢慢流）', (e) => {
  fill(e, e.pal.bg)
  const g = e.S * 0.07
  e.ctx.fillStyle = line(e, 0.07)
  for (let y = g; y < e.H; y += g) {
    e.ctx.beginPath()
    const th = Math.max(1.2, e.S * 0.002)
    for (let x = 0; x <= e.W; x += e.S * 0.02) {
      const yy = y + Math.sin(x / (e.S * 0.12) + e.t * 0.8 * spd(e) + y * 0.01) * e.S * 0.008
      if (x === 0) e.ctx.moveTo(x, yy)
      else e.ctx.lineTo(x, yy)
    }
    for (let x = e.W; x >= 0; x -= e.S * 0.02) {
      const yy = y + th + Math.sin(x / (e.S * 0.12) + e.t * 0.8 * spd(e) + y * 0.01) * e.S * 0.008
      e.ctx.lineTo(x, yy)
    }
    e.ctx.closePath()
    e.ctx.fill()
  }
})
add('b15', '竖条纹（宽窄相间的很淡竖条）', (e) => {
  fill(e, e.pal.bg)
  const g = e.S * 0.08
  e.ctx.fillStyle = line(e, 0.035)
  for (let x = 0; x < e.W; x += g) e.ctx.fillRect(x, 0, g / 2, e.H)
})
add('b16', '淡棋盘（很淡的大方格交替）', (e) => {
  fill(e, e.pal.bg)
  const g = e.S * 0.12
  e.ctx.fillStyle = line(e, 0.03)
  for (let y = 0, r = 0; y < e.H; y += g, r += 1) for (let x = (r % 2) * g; x < e.W; x += g * 2) e.ctx.fillRect(x, y, g, g)
})
add('b17', '模糊口播（口播画面磨砂 + 一层底色雾）', (e, b) => {
  fill(e, e.pal.bg)
  const p = blurredPict(b.host, `bg17:${b.hostKey}`, Math.floor(e.t * 4))
  if (p) coverPict(e.ctx, p, { x: 0, y: 0, w: e.W, h: e.H }, { zoom: 1.08 })
  e.ctx.fillStyle = rgba(e.pal.bg, 0.45)
  e.ctx.fillRect(0, 0, e.W, e.H)
})
add('b18', '暗化口播（口播画面磨砂压暗）', (e, b) => {
  fill(e, '#1b1b1b')
  const p = blurredPict(b.host, `bg18:${b.hostKey}`, Math.floor(e.t * 4))
  if (p) coverPict(e.ctx, p, { x: 0, y: 0, w: e.W, h: e.H }, { zoom: 1.08 })
  e.ctx.fillStyle = 'rgba(16,16,16,0.55)'
  e.ctx.fillRect(0, 0, e.W, e.H)
})
add('b19', '单色口播（口播画面去色磨砂 + 配色色调）', (e, b) => {
  fill(e, e.pal.bg2)
  const p = blurredPict(b.host, `bg19:${b.hostKey}`, Math.floor(e.t * 4), 64)
  if (p) {
    e.ctx.save()
    e.ctx.filter = 'grayscale(1)'
    coverPict(e.ctx, p, { x: 0, y: 0, w: e.W, h: e.H }, { zoom: 1.06 })
    e.ctx.restore()
  }
  e.ctx.save()
  e.ctx.globalCompositeOperation = 'multiply'
  e.ctx.fillStyle = mix(e.pal.accent, '#ffffff', 0.45)
  e.ctx.fillRect(0, 0, e.W, e.H)
  e.ctx.restore()
})
add('b20', '四角柔色（四个角各一团淡色，缓慢交换）', (e) => {
  fill(e, e.pal.light)
  const t = e.t * 0.2 * spd(e)
  const R = Math.max(e.W, e.H) * 0.7
  radial(e, 0, 0, R, e.pal.accent, 0.22 + Math.sin(t) * 0.06)
  radial(e, e.W, 0, R, e.pal.accent2, 0.2 + Math.cos(t) * 0.06)
  radial(e, 0, e.H, R, e.pal.accent2, 0.18 + Math.cos(t * 1.2) * 0.05)
  radial(e, e.W, e.H, R, e.pal.accent, 0.2 + Math.sin(t * 0.8) * 0.06)
})
add('b21', '漂浮几何（几块淡色圆 / 方块慢慢漂，横平竖直）', (e) => {
  fill(e, e.pal.bg)
  for (let i = 0; i < 8; i += 1) {
    const sp = 0.02 * spd(e)
    const x = ((hash(i * 5.3) + e.t * sp * (0.4 + hash(i * 2.2))) % 1.15) * e.W - e.W * 0.07
    const y = (0.08 + hash(i * 9.1) * 0.84) * e.H + Math.sin(e.t * 0.5 + i * 1.3) * e.S * 0.02
    const r = e.S * (0.03 + hash(i * 4.4) * 0.06)
    const c = rgba(i % 3 ? e.pal.accent : e.pal.accent2, 0.12)
    if (i % 2) circle(e.ctx, x, y, r, c)
    else {
      e.ctx.fillStyle = c
      e.ctx.fillRect(x - r, y - r, r * 2, r * 2)
    }
  }
})
add('b22', '窗格光（几道竖直的柔和光带慢慢移动）', (e) => {
  vgrad(e, e.pal.bg2, e.pal.bg)
  for (let i = 0; i < 4; i += 1) {
    const x = ((i / 4 + e.t * 0.01 * spd(e)) % 1) * e.W * 1.3 - e.W * 0.15
    const w = e.W * 0.12
    const g = e.ctx.createLinearGradient(x, 0, x + w, 0)
    g.addColorStop(0, rgba(e.pal.light, 0))
    g.addColorStop(0.5, rgba(e.pal.light, 0.45))
    g.addColorStop(1, rgba(e.pal.light, 0))
    e.ctx.fillStyle = g
    e.ctx.fillRect(x, 0, w, e.H)
  }
})
add('b23', '影棚（上墙下地：墙面渐变 + 一道地平线柔影）', (e) => {
  vgrad(e, e.pal.light, e.pal.bg)
  const y = e.H * 0.7
  const g = e.ctx.createLinearGradient(0, y - e.S * 0.05, 0, e.H)
  g.addColorStop(0, rgba(e.pal.bg2, 0))
  g.addColorStop(0.3, rgba(e.pal.bg2, 0.8))
  g.addColorStop(1, e.pal.bg2)
  e.ctx.fillStyle = g
  e.ctx.fillRect(0, y - e.S * 0.05, e.W, e.H - y + e.S * 0.05)
  radial(e, e.W / 2, e.H * 0.4, Math.max(e.W, e.H) * 0.45, '#ffffff', 0.35)
})
add('b24', '暗角（底色 + 四周轻轻压暗）', (e) => {
  fill(e, e.pal.bg)
  const g = e.ctx.createRadialGradient(e.W / 2, e.H / 2, Math.min(e.W, e.H) * 0.3, e.W / 2, e.H / 2, Math.hypot(e.W, e.H) * 0.6)
  g.addColorStop(0, 'rgba(0,0,0,0)')
  g.addColorStop(1, e.pal.dark ? 'rgba(0,0,0,0.5)' : rgba(e.pal.ink, 0.16))
  e.ctx.fillStyle = g
  e.ctx.fillRect(0, 0, e.W, e.H)
})
add('b25', '网点渐变（从上到下越来越大的规整小圆点）', (e) => {
  fill(e, e.pal.bg)
  const g = e.S * 0.036
  for (let y = g / 2; y < e.H; y += g) {
    const k = y / e.H
    for (let x = g / 2 + ((Math.round(y / g) % 2) * g) / 2; x < e.W; x += g) circle(e.ctx, x, y, g * 0.42 * k * k, line(e, 0.1))
  }
})
add('b26', '色块拼接（三块低饱和大色块横竖拼在一起）', (e) => {
  fill(e, e.pal.bg)
  const s = Math.sin(e.t * 0.3 * spd(e)) * 0.02
  e.ctx.fillStyle = e.pal.bg2
  e.ctx.fillRect(0, 0, e.W * (0.42 + s), e.H * 0.55)
  e.ctx.fillStyle = rgba(e.pal.accent, 0.18)
  e.ctx.fillRect(e.W * (0.42 + s), e.H * 0.55, e.W * (0.58 - s), e.H * 0.45)
  e.ctx.fillStyle = rgba(e.pal.accent2, 0.14)
  e.ctx.fillRect(0, e.H * 0.55, e.W * (0.42 + s), e.H * 0.45)
})
add('b27', '方格纸（细格 + 每五格一道深一点的线）', (e) => {
  fill(e, e.pal.light)
  const g = e.S * 0.025
  let i = 0
  for (let x = 0; x < e.W; x += g, i += 1) {
    e.ctx.fillStyle = line(e, i % 5 ? 0.04 : 0.09)
    e.ctx.fillRect(x, 0, 1, e.H)
  }
  i = 0
  for (let y = 0; y < e.H; y += g, i += 1) {
    e.ctx.fillStyle = line(e, i % 5 ? 0.04 : 0.09)
    e.ctx.fillRect(0, y, e.W, 1)
  }
})
// 以前是六道细横条：横贯画面的细条看着像没填内容的占位条 / 进度条（用户反馈），改成几团又宽又柔的横向色雾
add('b28', '流动横带（几团宽而柔的横向淡色光带左右慢慢流动，没有细线）', (e) => {
  fill(e, e.pal.bg)
  const { ctx } = e
  for (let i = 0; i < 4; i += 1) {
    const y = (0.16 + i * 0.23 + Math.sin(e.t * 0.17 * spd(e) + i * 2.1) * 0.025) * e.H
    // 左右来回飘（不循环回绕，免得一团光突然从这头跳到那头）
    const x = e.W * (0.5 + 0.38 * Math.sin(e.t * 0.07 * spd(e) * (i % 2 ? 1 : -1) + hash(i) * 6.28))
    const rx = e.W * (0.5 + hash(i * 3.7) * 0.25)
    const ry = e.H * (0.06 + hash(i * 5.3) * 0.05)
    const c = i % 2 ? e.pal.accent : e.pal.accent2
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(rx / ry, 1)
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, ry)
    g.addColorStop(0, rgba(c, e.pal.dark ? 0.2 : 0.14))
    g.addColorStop(1, rgba(c, 0))
    ctx.fillStyle = g
    ctx.fillRect(-ry, -ry, ry * 2, ry * 2)
    ctx.restore()
  }
})
add('b29', '升腾微粒（很小的浅色圆点慢慢往上飘）', (e) => {
  vgrad(e, e.pal.bg, e.pal.bg2)
  for (let i = 0; i < 46; i += 1) {
    const sp = (0.015 + hash(i * 1.3) * 0.03) * spd(e)
    const y = (1.05 - ((hash(i * 2.9) + e.t * sp) % 1.1)) * e.H
    const x = hash(i * 7.3) * e.W + Math.sin(e.t * 0.7 + i) * e.S * 0.01
    circle(e.ctx, x, y, e.S * (0.002 + hash(i * 5.1) * 0.004), rgba(e.pal.dark ? '#ffffff' : e.pal.accent, 0.35))
  }
})
add('b30', '内页（四周底色、里面一块浅色内页，像杂志版心）', (e) => {
  fill(e, e.pal.bg2)
  const m = e.S * 0.045
  e.ctx.fillStyle = e.pal.light
  e.ctx.fillRect(m, m, e.W - m * 2, e.H - m * 2)
})
add('b31', '聚光（深色底 + 正中一束柔光）', (e) => {
  fill(e, e.pal.dark ? e.pal.bg : '#22252a')
  radial(e, e.W / 2, e.H * 0.36, Math.max(e.W, e.H) * (0.55 + Math.sin(e.t * 0.5 * spd(e)) * 0.03), e.pal.dark ? e.pal.light : '#4a4f57', 0.9)
})
add('b32', '刻度尺（浅底 + 底边一排慢慢走的刻度）', (e) => {
  fill(e, e.pal.bg)
  const g = e.S * 0.02
  const off = (e.t * g * 0.6 * spd(e)) % (g * 10)
  const y = e.H - e.S * 0.05
  for (let i = -10, x = -off; x < e.W + g; x += g, i += 1) {
    const big = (((i % 10) + 10) % 10) === 0
    bar(e.ctx, x, y - (big ? e.S * 0.03 : e.S * 0.014), Math.max(1, e.S * 0.0018), big ? e.S * 0.03 : e.S * 0.014, line(e, big ? 0.22 : 0.12), false)
  }
  e.ctx.fillStyle = line(e, 0.12)
  e.ctx.fillRect(0, y, e.W, Math.max(1, e.S * 0.0018))
})

export const BG_DESIGNS: readonly BgDesign[] = D
const BY_ID = new Map(D.map((d) => [d.id, d]))
export const bgDesign = (id: string): BgDesign => BY_ID.get(id) ?? (D[1] as BgDesign)
export function drawBg(e: Env, id: string, b: BgIn): void {
  e.ctx.save()
  bgDesign(id).draw(e, b)
  e.ctx.restore()
}
