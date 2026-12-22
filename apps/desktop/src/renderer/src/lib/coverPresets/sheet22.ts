/**
 * 封面预设 · 第五批 · 艺术风格六款（横版 16:9，参考「排版参考1/封面」QFSB3 合集）：
 * 抽象艺术（黑底几何拼块）、水彩时光（白纸水彩晕染）、复古记忆（牛皮纸拼贴 + 老照片）、
 * 梦境漫游（紫色星空 + 悬浮岛神殿 + 石阶）、插画世界（米黄底扁平插画侧脸）、艺术影像（颜料泼溅 + 黑白侧脸）。
 *
 * 合集卡片约 6:5，这里按 16:9 重排：满版的色块 / 底纹按原来的方位上下收紧；人物、神殿、拱门这些成组的图形
 * 在卡片坐标里照参考量着画，整组等比缩小后摆回原来的方位（tf），不压扁；字照原来的位置和宽度。
 * 卡片下面「✦ Abstract ——」这类类目标签是合集展示用的，不做。
 *
 * 01 / 02 / 04 / 05 全是形状和插画（色块、叶子、侧脸都是路径；水彩晕染、云海是自己拼的 SVG 装饰图），没有换图格。
 * 03 的三张老照片 + 一张风景照、06 的侧脸人像是普通照片格（模板填空里换图），上面各压一块「饱和度」混合的灰块：
 * 换上彩色照片也是黑白的，不要黑白就把那块灰块删掉。这一组没有抠图格。
 */
import { grain, svgUrl, type Figure, type Scene } from './art'
import { cell } from './batch5'
import {
  boardPx,
  crackD,
  dotsD,
  ellipse,
  full,
  fullImage,
  fullPath,
  leafD,
  line,
  makeSpec,
  path,
  photo,
  rand,
  rect,
  slotPx,
  starburstD,
  text,
  type Board,
  type BoxOpt,
  type CoverPresetDef,
  type PaintOpt
} from './kit'
import type { CoverBlend, CoverShapeLayer } from '../coverDraw'

const WIDE = 56.25
const n2 = (v: number): string => String(Math.round(v * 100) / 100)

type Pt = [number, number]

// ---------------------------------------------------------------------------
// 路径帮手（坐标都是绝对坐标：tf 只认 M L H V C S Q T A Z）
// ---------------------------------------------------------------------------

const polyD = (pts: Pt[]): string => `M${pts.map(([x, y]) => `${n2(x)} ${n2(y)}`).join('L')}Z`

function circD(cx: number, cy: number, r: number): string {
  return `M${n2(cx - r)} ${n2(cy)}A${n2(r)} ${n2(r)} 0 1 1 ${n2(cx + r)} ${n2(cy)}A${n2(r)} ${n2(r)} 0 1 1 ${n2(cx - r)} ${n2(cy)}Z`
}

/** 拱 / 半圆：圆心 (cx, y)、半径 r 的上半圆，两条腿再往下伸 down */
function archD(cx: number, y: number, r: number, down = 0): string {
  return `M${n2(cx - r)} ${n2(y + down)}V${n2(y)}A${n2(r)} ${n2(r)} 0 0 1 ${n2(cx + r)} ${n2(y)}V${n2(y + down)}Z`
}

/** 一组图形整体换位置：卡片坐标（在合集卡片上量的，宽 100）里的路径，绕 (ax, ay) 缩放 s 倍，(ax, ay) 落到版面上的 (tx, ty) */
type Tf = { ax: number; ay: number; s: number; tx: number; ty: number }

function tf(d: string, t: Tf): string {
  const tok = d.match(/[A-Za-z]|-?\d*\.?\d+/g) ?? []
  const X = (i: number): string => n2(t.tx + (Number(tok[i]) - t.ax) * t.s)
  const Y = (i: number): string => n2(t.ty + (Number(tok[i]) - t.ay) * t.s)
  let out = ''
  let cmd = ''
  let i = 0
  while (i < tok.length) {
    const k = tok[i] ?? ''
    if (/[A-Za-z]/.test(k)) {
      cmd = k
      out += k
      i += 1
    } else if (cmd === 'H') {
      out += `${X(i)} `
      i += 1
    } else if (cmd === 'V') {
      out += `${Y(i)} `
      i += 1
    } else if (cmd === 'A') {
      out += `${n2(Number(tok[i]) * t.s)} ${n2(Number(tok[i + 1]) * t.s)} ${tok[i + 2]} ${tok[i + 3]} ${tok[i + 4]} ${X(i + 5)} ${Y(i + 6)} `
      i += 7
    } else {
      out += `${X(i)} ${Y(i + 1)} `
      i += 2
    }
  }
  return out.trim()
}

/** 版面上的一块图形（版面单位的路径 + 它的范围 [x0, y0, x1, y1]）：要渐变的图形用它，渐变按这一块的范围铺，不是整张 */
function shapeAt(
  b: Board,
  d: string,
  box: [number, number, number, number],
  o: PaintOpt & { name?: string; opacity?: number; blend?: CoverBlend; rule?: 'evenodd'; rot?: number }
): CoverShapeLayer {
  const [x0, y0, x1, y1] = box
  return path(b, tf(d, { ax: x0, ay: y0, s: 1, tx: 0, ty: 0 }), {
    x: x0,
    y: y0,
    w: x1 - x0,
    h: y1 - y0,
    vb: [Math.round((x1 - x0) * 100) / 100, Math.round((y1 - y0) * 100) / 100],
    keep: true,
    locked: true,
    ...o
  })
}

/** 撕边的色块 / 颜料块：椭圆 (rx, ry) 上取 n 个点，半径随机伸缩 jag，折线连起来（边是毛的） */
function blobD(seed: number, cx: number, cy: number, rx: number, ry: number, o: { n?: number; jag?: number; rot?: number } = {}): string {
  const r = rand(seed)
  const n = o.n ?? 22
  const jag = o.jag ?? 0.3
  const rot = ((o.rot ?? 0) * Math.PI) / 180
  const pts: Pt[] = []
  for (let i = 0; i < n; i += 1) {
    const a = (i / n) * Math.PI * 2 + (r() - 0.5) * (Math.PI / n)
    const k = 1 - jag + r() * jag * 2
    const x = Math.cos(a) * rx * k
    const y = Math.sin(a) * ry * k
    pts.push([cx + x * Math.cos(rot) - y * Math.sin(rot), cy + x * Math.sin(rot) + y * Math.cos(rot)])
  }
  return polyD(pts)
}

/** 撕边的纸片：矩形四条边每隔一小段抖一下 */
function tornD(seed: number, x0: number, y0: number, x1: number, y1: number, jag = 0.5): string {
  const r = rand(seed)
  const pts: Pt[] = []
  const edge = (ax: number, ay: number, bx: number, by: number): void => {
    const len = Math.hypot(bx - ax, by - ay)
    const n = Math.max(2, Math.round(len / 1.4))
    const nx = -(by - ay) / len
    const ny = (bx - ax) / len
    for (let i = 0; i < n; i += 1) {
      const t = i / n
      const j = (r() - 0.5) * jag * 2
      pts.push([ax + (bx - ax) * t + nx * j, ay + (by - ay) * t + ny * j])
    }
  }
  edge(x0, y0, x1, y0)
  edge(x1, y0, x1, y1)
  edge(x1, y1, x0, y1)
  edge(x0, y1, x0, y0)
  return polyD(pts)
}

/** 一团颜料点：中间一块毛边的圆 + 四周甩出去的几颗小点 */
function splatD(seed: number, cx: number, cy: number, r0: number): string {
  const r = rand(seed + 50)
  let d = blobD(seed, cx, cy, r0, r0, { n: 16, jag: 0.35 })
  const drops = 6 + Math.floor(r() * 6)
  for (let i = 0; i < drops; i += 1) {
    const a = r() * Math.PI * 2
    const dist = r0 * (1.3 + r() * 1.8)
    d += circD(cx + Math.cos(a) * dist, cy + Math.sin(a) * dist, r0 * (0.06 + r() * 0.2))
  }
  return d
}

/** 甩出去的颜料细线（滴画那种）：n 条弯来弯去的开口曲线（描边用），在 area 里随机起笔 */
function flingD(seed: number, n: number, area: [number, number, number, number], len: [number, number]): string {
  const r = rand(seed)
  const [x0, y0, x1, y1] = area
  let d = ''
  for (let i = 0; i < n; i += 1) {
    let x = x0 + (x1 - x0) * r()
    let y = y0 + (y1 - y0) * r()
    let a = r() * Math.PI * 2
    const segs = 3 + Math.floor(r() * 3)
    const l = (len[0] + (len[1] - len[0]) * r()) / segs
    d += `M${n2(x)} ${n2(y)}`
    for (let k = 0; k < segs; k += 1) {
      a += (r() - 0.5) * 1.6
      const cx = x + Math.cos(a) * l * 0.6
      const cy = y + Math.sin(a) * l * 0.6
      a += (r() - 0.5) * 1.2
      x = cx + Math.cos(a) * l * 0.6
      y = cy + Math.sin(a) * l * 0.6
      d += `Q${n2(cx)} ${n2(cy)} ${n2(x)} ${n2(y)}`
    }
  }
  return d
}

/** 四角星芒（实心）：中心 (cx, cy)、半径 r，四条弧边往里收 */
function sparkD(cx: number, cy: number, r: number): string {
  return `M${n2(cx)} ${n2(cy - r)}Q${n2(cx)} ${n2(cy)} ${n2(cx + r)} ${n2(cy)}Q${n2(cx)} ${n2(cy)} ${n2(cx)} ${n2(cy + r)}Q${n2(cx)} ${n2(cy)} ${n2(cx - r)} ${n2(cy)}Q${n2(cx)} ${n2(cy)} ${n2(cx)} ${n2(cy - r)}Z`
}

/** 月牙：圆 (cx, cy, r) 被右上方偏开的圆 (ox, oy, r2) 咬掉一块 */
function crescentD(cx: number, cy: number, r: number, ox: number, oy: number, r2: number): string {
  const dx = ox - cx
  const dy = oy - cy
  const d = Math.hypot(dx, dy)
  const a = (r * r - r2 * r2 + d * d) / (2 * d)
  const h = Math.sqrt(Math.max(0, r * r - a * a))
  const px = cx + (a * dx) / d
  const py = cy + (a * dy) / d
  const i1: Pt = [px - (h * dy) / d, py + (h * dx) / d]
  const i2: Pt = [px + (h * dy) / d, py - (h * dx) / d]
  return `M${n2(i1[0])} ${n2(i1[1])}A${n2(r)} ${n2(r)} 0 1 1 ${n2(i2[0])} ${n2(i2[1])}A${n2(r2)} ${n2(r2)} 0 0 0 ${n2(i1[0])} ${n2(i1[1])}Z`
}

/** 邮票齿孔边（局部路径，视框 w × h）：四条边一排半圆缺口 */
function perfD(w: number, h: number, r: number, step: number): string {
  const nx = Math.max(1, Math.round(w / step))
  const ny = Math.max(1, Math.round(h / step))
  const sx = w / nx
  const sy = h / ny
  const A = `A${n2(r)} ${n2(r)} 0 0 0`
  let d = 'M0 0'
  for (let i = 0; i < nx; i += 1) d += `L${n2(sx * (i + 0.5) - r)} 0${A} ${n2(sx * (i + 0.5) + r)} 0`
  d += `L${n2(w)} 0`
  for (let i = 0; i < ny; i += 1) d += `L${n2(w)} ${n2(sy * (i + 0.5) - r)}${A} ${n2(w)} ${n2(sy * (i + 0.5) + r)}`
  d += `L${n2(w)} ${n2(h)}`
  for (let i = nx - 1; i >= 0; i -= 1) d += `L${n2(sx * (i + 0.5) + r)} ${n2(h)}${A} ${n2(sx * (i + 0.5) - r)} ${n2(h)}`
  d += `L0 ${n2(h)}`
  for (let i = ny - 1; i >= 0; i -= 1) d += `L0 ${n2(sy * (i + 0.5) + r)}${A} 0 ${n2(sy * (i + 0.5) - r)}`
  return `${d}Z`
}

/** 一段波浪线（邮戳的注销线）：从 (x0, y) 到 x1，振幅 amp、一个波长 wl */
function waveD(x0: number, x1: number, y: number, amp: number, wl: number): string {
  let d = `M${n2(x0)} ${n2(y)}`
  for (let x = x0; x < x1 - 0.01; x += wl / 2) {
    const k = Math.round((x - x0) / (wl / 2)) % 2 ? 1 : -1
    d += `Q${n2(x + wl / 4)} ${n2(y + amp * k * 2)} ${n2(Math.min(x1, x + wl / 2))} ${n2(y)}`
  }
  return d
}

/** 平滑的闭合曲线：经过各点的中点，点本身当控制点（水彩色团、云朵的轮廓） */
function smoothPts(pts: Pt[]): string {
  const n = pts.length
  const mid = (p: Pt, q: Pt): Pt => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]
  const first = mid(pts[n - 1] as Pt, pts[0] as Pt)
  let d = `M${n2(first[0])} ${n2(first[1])}`
  for (let i = 0; i < n; i += 1) {
    const p = pts[i] as Pt
    const m = mid(p, pts[(i + 1) % n] as Pt)
    d += `Q${n2(p[0])} ${n2(p[1])} ${n2(m[0])} ${n2(m[1])}`
  }
  return `${d}Z`
}

// ---------------------------------------------------------------------------
// 01 抽象艺术：黑底几何拼块 —— 左上洋红 / 橙 / 明黄三角，梅紫、深蓝、大橙三个圆叠在上中，右边紫 / 洋红 / 橙红三角，
// 下面一个大明黄三角上扣着一个黑色半圆，左下橙三角、红半圆、紫条、深蓝块；右上几道细金斜线（带箭头）、细线小圆环、颗粒；
// 左中白色粗黑体中文 + 白色细英文
// ---------------------------------------------------------------------------
const abstractArt: CoverPresetDef = {
  id: 'cv-v01',
  name: '抽象艺术',
  style: '几何拼块 · 黑底',
  tags: ['zen', 'wide'],
  wide: true,
  build: (b) => {
    const gold = '#e2b457'
    const magenta = '#d1338a'
    const yellow = '#f4b41c'
    const black = '#141117'
    // 细金斜线：五道平行线往右上出画（起笔一道比一道靠下、靠左），最下面那道起笔处一个小箭头
    let rays = ''
    for (let i = 0; i < 5; i += 1) {
      const x0 = 82.5 + i * 0.95 - i * i * 0.55
      const y0 = 25 + i * 1.05 + i * i * 0.5
      rays += `M${n2(x0)} ${n2(y0)}L101 ${n2(y0 - (101 - x0) * 0.9)}`
    }
    const ax = 82.5 + 4 * 0.95 - 16 * 0.55
    const ay = 25 + 4 * 1.05 + 16 * 0.5
    rays += `M${n2(ax + 1.3)} ${n2(ay - 0.25)}L${n2(ax)} ${n2(ay)}L${n2(ax + 0.35)} ${n2(ay - 1.25)}`
    return makeSpec(b, {
      bg: black,
      layers: [
        fullPath(b, polyD([[0, 0], [11, 0], [11, 11]]), { name: '暗粉三角', fill: '#7c4466', opacity: 0.8 }),
        fullPath(b, polyD([[11, 0], [29, 0], [11, 11.5]]), { name: '橙三角（左上）', fill: '#f2901e' }),
        fullPath(b, polyD([[4, 16.5], [29, 0], [29, 16.5]]), { name: '洋红三角（左上）', fill: magenta }),
        fullPath(b, polyD([[29, 0], [55, 0], [29, 16.5]]), { name: '明黄三角（上）', fill: yellow }),
        ellipse(b, { name: '梅紫圆', x: 31, y: 13.5, w: 16, h: 16, fill: '#8a2667' }),
        ellipse(b, { name: '深蓝圆', x: 43.5, y: 5, w: 23, h: 23, fill: '#1f2c6b' }),
        ellipse(b, { name: '大橙圆', x: 62.5, y: -0.5, w: 25, h: 25, fill: '#f0601f' }),
        fullPath(b, polyD([[59.5, 32], [82, 21], [82, 43]]), { name: '紫三角', fill: '#7d3ea6' }),
        fullPath(b, polyD([[82, 21], [100, 32], [100, 43], [82, 43]]), { name: '洋红块（右）', fill: '#c8337e' }),
        fullPath(b, polyD([[84, 43], [100, 33.5], [100, 43]]), { name: '橙红三角（右）', fill: '#d8352b' }),
        fullPath(b, polyD([[15, 36.5], [47, 36.5], [47, WIDE], [15, WIDE]]), { name: '深蓝块', fill: '#26307a' }),
        fullPath(b, polyD([[17, 44], [29, 36.5], [29, WIDE], [17, WIDE]]), { name: '紫条', fill: '#8b40b0' }),
        fullPath(b, polyD([[0, 26.5], [14, 36.5], [0, 42]]), { name: '橙三角（左）', fill: '#f2a01e' }),
        fullPath(b, archD(8.5, 44, 8.5), { name: '红半圆', fill: '#d63a26' }),
        fullPath(b, polyD([[3, 53], [17, 45], [17, 53]]), { name: '红三角（左下）', fill: '#d8343e' }),
        fullPath(b, polyD([[55, 30.5], [29, WIDE + 0.5], [84, WIDE + 0.5]]), { name: '大明黄三角', fill: yellow }),
        fullPath(b, archD(63, WIDE + 0.5, 11), { name: '黑半圆', fill: black }),
        fullPath(b, polyD([[64, 43.5], [89, WIDE + 0.5], [64, WIDE + 0.5]]), { name: '洋红三角（下）', fill: magenta }),
        fullPath(b, rays, { name: '细金斜线', stroke: gold, sw: 0.16 }),
        fullPath(b, circD(74.4, 32.4, 0.32) + circD(77, 30.8, 0.25), { name: '金点', fill: gold }),
        fullPath(b, circD(74.6, 39.4, 1.5) + circD(89.5, 48.5, 3.8), { name: '细线圆环', stroke: gold, sw: 0.22 }),
        fullPath(b, dotsD(5, 260, [0, 0, 100, WIDE], 0.04, 0.17), { name: '颗粒', fill: 'rgba(255,236,210,0.32)' }),
        fullImage(grain(720, Math.round((720 * b.H) / 100), { alpha: 0.7, freq: 0.75, seed: 3 }), { name: '颗粒纹理', blend: 'multiply', opacity: 0.85 }),
        text(b, '抽象艺术', { name: '主标题', x: 6, y: 22.6, pin: 'left', size: 11, fitW: 46, weight: 900, color: '#f6f2ea' }),
        text(b, 'Abstract Art', { name: '英文', x: 6.5, y: 31.8, pin: 'left', size: 4.5, fitW: 32, weight: 400, color: '#f6f2ea' })
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 02 水彩时光：白纸上粉 / 蓝 / 紫的水彩晕染（大块糊开的色团、边缘深一圈、四周溅几颗小水点），右边一大片深蓝，
// 左中留白处一抹淡粉；深蓝宋体大字 + 深蓝斜体英文 + 一条细线中间一个小圆点
// ---------------------------------------------------------------------------

/** 一团水彩：x, y, r（16:9 版面单位）、颜色、不透明度 */
type Wash = [number, number, number, string, number]

const WASHES: Wash[] = [
  // 上沿：左上一大片粉，中间粉紫，右上蓝紫
  [14, 3, 14, '#ee9cbc', 0.5],
  [31, 1, 10, '#f2b0c6', 0.45],
  [44, 5, 8, '#e3a0c8', 0.42],
  [4, 15, 10, '#6e86cc', 0.5],
  [56, 3, 10, '#f0a8c2', 0.45],
  [69, 7, 10, '#9a9ad8', 0.45],
  [83, 3, 11, '#7d8fd2', 0.5],
  [97, 7, 9, '#e6a6c6', 0.45],
  // 右边：越往下越深的一大片蓝，中间夹一块粉
  [88, 19, 13, '#4e6cc2', 0.6],
  [76, 23, 8, '#8f9ad8', 0.45],
  [65, 31, 8, '#f2a8c0', 0.45],
  [95, 34, 12, '#3c5cb4', 0.66],
  [81, 41, 10, '#6278c6', 0.5],
  [97, 51, 12, '#2a4696', 0.72],
  [85, 54, 9, '#3e5cb0', 0.62],
  [71, 48, 7, '#9c8cd2', 0.45],
  // 下沿：左下蓝、粉，往右蓝紫
  [6, 49, 12, '#4a68be', 0.62],
  [20, 55, 10, '#7a88cc', 0.5],
  [25, 45, 9, '#ee98b6', 0.48],
  [37, 53, 10, '#6c7cc8', 0.52],
  [51, 55, 9, '#9a88cc', 0.48],
  [59, 46, 7, '#f0a8c0', 0.45],
  [2, 33, 6, '#e8a0c0', 0.42]
]

/**
 * 水彩晕染（装饰图，按整张版面的像素出图）：每团色是一圈平滑的随机轮廓，滤镜里先用噪点把边推毛，
 * 再「原图 × 1.8 − 糊开 × 1」—— 里面淡、边上一圈深，就是水彩干了以后的水痕；每团里再叠两小团，四周溅几颗水点。
 * 更高的版面（9:16 这些）色团的位置按比例往上下拉开，大小不变
 */
function watercolorSvg(W: number, H: number, washes: Wash[], seed: number): string {
  const u = W / 100
  const ky = H / WIDE
  const r = rand(seed)
  const body: string[] = []
  const blob = (cx: number, cy: number, rr: number, color: string, op: number): void => {
    const pts: Pt[] = []
    const n = 13
    for (let i = 0; i < n; i += 1) {
      const a = (i / n) * Math.PI * 2 + (r() - 0.5) * 0.4
      const k = 0.72 + r() * 0.5
      pts.push([(cx + Math.cos(a) * rr * k) * u, cy * ky + Math.sin(a) * rr * k * 0.85 * u])
    }
    body.push(`<path d="${smoothPts(pts)}" fill="${color}" fill-opacity="${n2(op)}" filter="url(#wc)"/>`)
  }
  // 左中留白处一抹淡粉（不走水痕滤镜，只糊开）
  body.push(`<ellipse cx="${n2(32 * u)}" cy="${n2(27 * ky)}" rx="${n2(30 * u)}" ry="${n2(16 * u)}" fill="#f5c3d2" opacity="0.4" filter="url(#ws)"/>`)
  // 先铺一层糊开的底色（颜料洇开的那一圈），水痕色团叠在上面
  for (const [x, y, rr, color, op] of washes) {
    body.push(`<ellipse cx="${n2(x * u)}" cy="${n2(y * ky)}" rx="${n2(rr * 1.25 * u)}" ry="${n2(rr * 1.05 * u)}" fill="${color}" opacity="${n2(op * 0.5)}" filter="url(#wf)"/>`)
  }
  let drops = ''
  for (const [x, y, rr, color, op] of washes) {
    blob(x, y, rr, color, Math.min(0.85, op + 0.12))
    blob(x + (r() - 0.5) * rr * 0.6, y + (r() - 0.5) * rr * 0.5, rr * 0.55, color, op * 0.75)
    blob(x + (r() - 0.5) * rr * 0.8, y + (r() - 0.5) * rr * 0.6, rr * 0.35, color, op * 0.8)
    const k = 2 + Math.floor(r() * 3)
    for (let i = 0; i < k; i += 1) {
      const a = r() * Math.PI * 2
      const dist = rr * (0.95 + r() * 0.6)
      const dr = (0.12 + r() * r() * 0.45) * u
      drops += `<circle cx="${n2((x + Math.cos(a) * dist) * u)}" cy="${n2(y * ky + Math.sin(a) * dist * u * 0.85)}" r="${n2(dr)}" fill="${color}" opacity="${n2(Math.min(0.9, op + 0.2))}"/>`
    }
  }
  const defs =
    `<filter id="wc" x="-25%" y="-25%" width="150%" height="150%" color-interpolation-filters="sRGB">` +
    // 大起伏推一遍、细碎的再推一遍（边是毛的）→ 水痕（边深里浅）→ 乘一层细噪点（颜料沉在纸纹里的颗粒）
    `<feTurbulence type="fractalNoise" baseFrequency="${(0.9 / (u * 12)).toFixed(5)}" numOctaves="2" seed="${seed}" result="t"/>` +
    `<feDisplacementMap in="SourceGraphic" in2="t" scale="${n2(u * 4.6)}" xChannelSelector="R" yChannelSelector="G" result="d0"/>` +
    `<feTurbulence type="fractalNoise" baseFrequency="${(0.9 / (u * 2.2)).toFixed(5)}" numOctaves="3" seed="${seed + 1}" result="t2"/>` +
    `<feDisplacementMap in="d0" in2="t2" scale="${n2(u * 1.6)}" xChannelSelector="R" yChannelSelector="G" result="d"/>` +
    `<feGaussianBlur in="d" stdDeviation="${n2(u * 0.7)}" result="s"/>` +
    `<feComposite in="d" in2="s" operator="arithmetic" k1="0" k2="1.8" k3="-1" k4="0" result="e"/>` +
    `<feTurbulence type="fractalNoise" baseFrequency="${(0.9 / (u * 0.6)).toFixed(5)}" numOctaves="2" seed="${seed + 2}" result="g"/>` +
    `<feColorMatrix in="g" type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  1.6 0 0 0 -0.3" result="gn"/>` +
    `<feComposite in="e" in2="gn" operator="arithmetic" k1="0.7" k2="0.55" k3="0" k4="0" result="gr"/>` +
    `<feGaussianBlur in="gr" stdDeviation="${n2(u * 0.04)}"/></filter>` +
    `<filter id="ws" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="${n2(u * 4)}"/></filter>` +
    `<filter id="wf" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="${n2(u * 2.2)}"/></filter>` +
    `<filter id="wd"><feGaussianBlur stdDeviation="${n2(u * 0.03)}"/></filter>`
  return svgUrl(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>${defs}</defs>${body.join('')}<g filter="url(#wd)">${drops}</g></svg>`
  )
}

const watercolor: CoverPresetDef = {
  id: 'cv-v02',
  name: '水彩时光',
  style: '水彩晕染 · 宋体',
  tags: ['warm', 'wide'],
  wide: true,
  build: (b) => {
    const ink = '#1f2a5c'
    const [W, H] = boardPx(b)
    return makeSpec(b, {
      bg: '#f8f3ef',
      layers: [
        fullImage(grain(540, Math.round((540 * b.H) / 100), { alpha: 0.08, freq: 0.9, seed: 4 }), { name: '纸纹', blend: 'multiply' }),
        fullImage(watercolorSvg(W, H, WASHES, 7), { name: '水彩晕染' }),
        text(b, '水彩时光', { name: '主标题', x: 5.5, y: 24.5, pin: 'left', size: 12, fitW: 52, font: 'serif', weight: 900, color: ink }),
        text(b, 'Watercolor Moments', { name: '英文', x: 7.5, y: 33.3, pin: 'left', size: 4, fitW: 45, font: 'cormorant', weight: 500, italic: true, color: ink }),
        line(b, { name: '细线', x1: 10.5, y1: 38.6, x2: 48.5, y2: 38.6, color: ink, sw: 0.14 }),
        ellipse(b, { name: '小圆点', x: 28.9, y: 38, w: 1.2, h: 1.2, fill: ink })
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 03 复古记忆：做旧牛皮纸（深浅几块撕边纸片、水渍、四角压暗、纸纹），左上三张连着的黑白老照片（白边），
// 右上斜放的黑白风景照（宽白边），右上角红邮票、几笔线稿；中间暗红宋体大字 + 深棕衬线英文；
// 下面一排：票根、深色碎纸、第二张票根（编号）、圆形邮戳 + 波浪注销线、红色圆印章
// ---------------------------------------------------------------------------

/** 老照片的占位：灰调室内、一两个人的半身剪影 */
function oldPhoto(figures: Figure[]): Scene {
  return {
    sky: ['#a9a49b', '#6b665f'],
    glow: [{ x: 0.35, y: 0.3, r: 0.55, color: 'rgba(232,228,220,0.55)' }],
    figures,
    vignette: 0.55
  }
}

const vintage: CoverPresetDef = {
  id: 'cv-v03',
  name: '复古记忆',
  style: '牛皮纸拼贴 · 老照片',
  tags: ['zen', 'wide'],
  wide: true,
  build: (b) => {
    const ink = '#3a281a'
    const red = '#b3342b'
    const lady: [string, string] = ['#e2ded6', '#26241f']
    const man: [string, string] = ['#d2cdc4', '#1c1a17']
    const shots: Array<{ box: BoxOpt; figures: Figure[] }> = [
      {
        box: { x: 4.2, y: 2.8, w: 14, h: 15.6, rot: -2.5 },
        figures: [
          { kind: 'bust', x: 0.3, y: 1.04, h: 0.82, tone: lady },
          { kind: 'bustMale', x: 0.72, y: 1.06, h: 0.92, tone: man }
        ]
      },
      { box: { x: 19.4, y: 2.2, w: 14, h: 15.6, rot: -0.8 }, figures: [{ kind: 'bustMale', x: 0.52, y: 1.04, h: 0.9, tone: man }] },
      {
        box: { x: 34.4, y: 2.5, w: 13.6, h: 15.2, rot: 1.6 },
        figures: [
          { kind: 'bustMale', x: 0.3, y: 1.06, h: 0.9, tone: man },
          { kind: 'bust', x: 0.74, y: 1.04, h: 0.8, tone: lady }
        ]
      }
    ]
    const land: BoxOpt = { x: 64, y: 8.6, w: 31.5, h: 21, rot: 5 }
    const stamp: BoxOpt = { x: 86.2, y: 1.2, w: 10, h: 11.6, rot: 4 }
    const scx = 91.2
    const scy = 7
    const ticket1: BoxOpt = { x: 2.5, y: 40.8, w: 24, h: 12.4, rot: -3 }
    const ticket2: BoxOpt = { x: 50.5, y: 43.4, w: 18.5, h: 11.4, rot: 1.5 }
    let ticks = ''
    for (let k = 0; k < 36; k += 1) {
      const a = (k / 36) * Math.PI * 2
      ticks += `M${n2(86 + Math.cos(a) * 5.7)} ${n2(46 + Math.sin(a) * 5.7)}L${n2(86 + Math.cos(a) * 6.3)} ${n2(46 + Math.sin(a) * 6.3)}`
    }
    const waves = [31.4, 33.8, 36.2, 38.6].map((y) => waveD(77.2, 96.5, y, 0.32, 3.2)).join('')
    return makeSpec(b, {
      bg: '#c29c69',
      layers: [
        full(b, { name: '牛皮纸', fill: '#e8d3a8', fill2: '#c6a372', radial: true }),
        fullPath(b, tornD(2, -1, -1, 101, 1.6, 0.4), { name: '撕边纸条（上）', fill: '#ead8b4', opacity: 0.9 }),
        fullPath(b, tornD(3, 1.5, 0.6, 50.5, 20.8, 0.5), { name: '浅色纸片（照片下）', fill: '#ecdcba', opacity: 0.9 }),
        fullPath(b, tornD(4, 55, 27.5, 101, 43, 0.6), { name: '浅色纸片（右）', fill: '#e6d2ab', opacity: 0.85 }),
        fullPath(b, tornD(5, -1, 38, 47, 57, 0.6), { name: '浅色纸片（左下）', fill: '#e9d6b0', opacity: 0.8 }),
        fullPath(b, tornD(6, 83, 29, 101, 57, 0.5), { name: '深色纸片（右下）', fill: '#c49a62', opacity: 0.75 }),
        fullPath(b, tornD(14, 52, -1, 66, 14, 0.5), { name: '深色纸片（上）', fill: '#c9a46e', opacity: 0.6 }),
        fullPath(b, blobD(7, 12, 30, 9, 5, { jag: 0.25 }) + blobD(8, 60, 50, 7, 4, { jag: 0.3 }) + blobD(9, 78, 22, 5, 7, { jag: 0.25 }) + blobD(15, 47, 30, 6, 4), {
          name: '水渍',
          fill: 'rgba(130,86,40,0.16)'
        }),
        fullImage(grain(540, Math.round((540 * b.H) / 100), { alpha: 0.28, freq: 0.75, seed: 6 }), { name: '纸纹', blend: 'multiply' }),
        full(b, { name: '四角压暗', fill: 'rgba(70,40,16,0)', fill2: 'rgba(70,40,16,0.34)', radial: true }),
        fullPath(b, 'M57 10L62 4.5L66.5 9L71.5 3L76 8.5L80.5 5.5M62 4.5L64 12L71 10.5L66.5 9M71 10.5L78.5 12.6M71.5 3L73 0.8M64 12L62.5 14.5', {
          name: '线稿',
          stroke: ink,
          sw: 0.13,
          opacity: 0.85
        }),
        fullPath(b, circD(62, 4.5, 0.32) + circD(71.5, 3, 0.32) + circD(64, 12, 0.32) + circD(71, 10.5, 0.32), { name: '线稿圆点', fill: ink, opacity: 0.85 }),
        ...shots.flatMap((s, i) => [
          cell(b, `老照片 ${i + 1}`, s.box, oldPhoto(s.figures), { edge: '#efe7d6', ew: 0.7, shadow: 0.9 }),
          rect(b, { name: `黑白（老照片 ${i + 1}）`, ...s.box, fill: '#808080', blend: 'saturation' })
        ]),
        cell(
          b,
          '风景照',
          land,
          {
            sky: ['#dcdad4', '#a9a69f'],
            clouds: { color: '#ffffff', y: 0.22, n: 5, seed: 3, opacity: 0.5 },
            mountains: [
              { y: 0.62, amp: 0.36, color: '#5e5c58', color2: '#8a8781', seed: 4, n: 5 },
              { y: 0.74, amp: 0.24, color: '#2e2d2a', color2: '#4e4c48', seed: 9, n: 6 }
            ],
            water: { y: 0.74, top: '#a8a59e', bottom: '#5e5b56', shine: 'rgba(255,255,255,0.45)', sunX: 0.5 },
            ground: { y: 0.86, top: '#3e3c38', bottom: '#1e1d1b' },
            vignette: 0.45
          },
          { edge: '#f1ece2', ew: 1.1, shadow: 1.2 }
        ),
        rect(b, { name: '黑白（风景照）', ...land, fill: '#808080', blend: 'saturation' }),
        path(b, perfD(10, 11.6, 0.4, 1.25), { name: '邮票', ...stamp, vb: [10, 11.6], fill: '#eee2c4', shadow: 0.5, shadowColor: 'rgba(60,35,15,0.4)', locked: true }),
        rect(b, { name: '邮票（红）', x: stamp.x + 1.1, y: stamp.y + 1.1, w: 7.8, h: 9.4, rot: 4, fill: red }),
        rect(b, { name: '邮票内框', x: stamp.x + 1.7, y: stamp.y + 1.7, w: 6.6, h: 8.2, rot: 4, stroke: '#f3e6c8', sw: 0.1 }),
        text(b, '邮', { name: '邮票字', x: scx, y: scy - 0.5, size: 4.2, font: 'serif', weight: 900, color: '#f3e6c8', rot: 4 }),
        text(b, '8分', { name: '邮票面值', x: scx + 0.25, y: scy + 3.4, size: 1.4, weight: 700, color: '#f3e6c8', rot: 4 }),
        fullPath(b, circD(71, 35.2, 5.4) + circD(71, 35.2, 4.2), { name: '邮戳', stroke: ink, sw: 0.24, opacity: 0.8 }),
        fullPath(b, waves, { name: '注销线', stroke: ink, sw: 0.22, opacity: 0.75 }),
        text(b, 'POST', { name: '邮戳字', x: 71, y: 34, size: 1.5, font: 'mono', weight: 600, color: ink, opacity: 0.8 }),
        text(b, '1986', { name: '邮戳日期', x: 71, y: 36.6, size: 1.7, font: 'mono', weight: 600, color: ink, opacity: 0.8 }),
        rect(b, { name: '票根', ...ticket1, fill: '#e3cfa6', stroke: '#4a3420', sw: 0.22, shadow: 0.5, shadowColor: 'rgba(60,35,15,0.35)' }),
        rect(b, { name: '票根内框', x: 3.5, y: 41.8, w: 22, h: 10.4, rot: -3, stroke: '#4a3420', sw: 0.1 }),
        line(b, { name: '票根撕线', x1: 20.2, y1: 41.6, x2: 20.8, y2: 52.2, color: '#4a3420', sw: 0.1 }),
        text(b, 'ADMIT ONE', { name: '票根字', x: 11.6, y: 45, size: 2.4, font: 'mono', weight: 700, color: '#3a2616', rot: -3 }),
        text(b, '入场券 · 1986', { name: '票根小字', x: 11.8, y: 49.2, size: 1.6, weight: 700, color: '#3a2616', rot: -3 }),
        text(b, 'No.\n0417', { name: '票根编号', x: 23.4, y: 46.6, size: 1.4, font: 'mono', weight: 600, color: '#3a2616', rot: -93, lh: 1.1 }),
        fullPath(b, tornD(10, 31, 47.6, 44.5, 55.6, 0.35), { name: '深色碎纸', fill: '#55381f' }),
        fullPath(b, splatD(11, 35, 51, 1.6) + splatD(12, 41, 53.5, 1) + blobD(13, 38.5, 49.5, 2.2, 1.2), { name: '墨渍', fill: '#22140a', opacity: 0.85 }),
        rect(b, { name: '票根 2', ...ticket2, fill: '#e8d8b4', stroke: '#4a3420', sw: 0.18, shadow: 0.5, shadowColor: 'rgba(60,35,15,0.35)' }),
        text(b, 'ADMIT ONE', { name: '票根 2 字', x: 56.4, y: 45.8, size: 1.6, font: 'mono', weight: 700, color: '#3a2616', rot: 1.5 }),
        text(b, 'NO. 23788', { name: '票根 2 编号', x: 59.8, y: 51, size: 2.5, font: 'mono', weight: 700, color: '#3a2616', rot: 1.5 }),
        fullPath(b, circD(86, 46, 6.8), { name: '印章外圈', stroke: red, sw: 0.55, opacity: 0.95 }),
        fullPath(b, circD(86, 46, 5.2) + ticks, { name: '印章内圈', stroke: red, sw: 0.18, opacity: 0.95 }),
        path(b, starburstD(14, 1.3, 3.4, 5), { name: '印章花', x: 82.6, y: 42.6, w: 6.8, h: 6.8, vb: [6.8, 6.8], fill: red, opacity: 0.95, locked: true }),
        text(b, '复古记忆', { name: '主标题', x: 6, y: 26.4, pin: 'left', size: 11, fitW: 46, font: 'serif', weight: 900, color: '#7a1c19' }),
        text(b, 'Vintage Memories', { name: '英文', x: 7, y: 35.2, pin: 'left', size: 4, fitW: 43, font: 'cormorant', weight: 500, color: '#2c1f14', stroke: '#2c1f14', sw: 0.05 })
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 04 梦境漫游：紫色星空（上深下浅）+ 左上月牙 + 几颗星芒，四周蓬松的云海；
// 右上悬浮岛（草皮、岩石底、垂下的根）上一座白色神殿，一路往上的石阶从左下接到岛上，
// 右下另一块浮石上的拱门里透出暖光，右上一只红气球；左中白色宋体大字 + 白色斜体英文 + 细线菱形装饰
// ---------------------------------------------------------------------------

/**
 * 星空、云海（装饰图，按整张版面的像素出图）：front = 只画压在石阶、浮石前面的那几朵云。
 * 云是一团团圆（每个圆上白下淡紫的渐变）按高矮排成馒头形、糊开一点；更高的版面在参考卡下面接一片云海
 */
function dreamSvg(b: Board, front: boolean): string {
  const [W, H] = boardPx(b)
  const u = W / 100
  const mid = b.mid ?? 0
  const P = (v: number): string => n2(v * u)
  const PY = (y: number): string => n2((y + mid) * u)
  const defs: string[] = [
    `<linearGradient id="cw" x1="0" y1="0" x2="0" y2="1"><stop offset="0.12" stop-color="#ffffff"/><stop offset="0.6" stop-color="#e0d6ef"/><stop offset="1" stop-color="#a493cc"/></linearGradient>`,
    `<filter id="cb" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="${n2(u * 0.22)}"/></filter>`,
    `<filter id="cs" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="${n2(u * 1.1)}"/></filter>`
  ]
  const body: string[] = []
  const puff = (cx: number, cy: number, w: number, h: number, seed: number): void => {
    const r = rand(seed)
    // 两层小圆：底下一层淡紫的（云的暗面，往下错一点），上面一层上白下紫的（受光面），小圆多、大小不一才蓬松
    const n = Math.round(8 + w / 1.3)
    const balls: Array<[number, number, number]> = []
    for (let i = 0; i < n; i += 1) {
      const t = r()
      const env = Math.sqrt(Math.max(0.05, 1 - (2 * t - 1) ** 2))
      const rr = h * (0.12 + 0.24 * env) * (0.6 + 0.8 * r())
      balls.push([cx + (t - 0.5) * w, cy - env * h * (0.15 + 0.6 * r()) + rr * 0.4, rr])
    }
    balls.sort((p, q) => p[1] - q[1])
    body.push(`<ellipse cx="${P(cx)}" cy="${PY(cy + h * 0.2)}" rx="${P(w * 0.55)}" ry="${P(h * 0.32)}" fill="#a596cc" opacity="0.7" filter="url(#cs)"/>`)
    body.push(`<g fill="#9686c2" opacity="0.85" filter="url(#cb)">${balls.map(([x, y, rr]) => `<circle cx="${P(x + rr * 0.15)}" cy="${PY(y + rr * 0.3)}" r="${P(rr)}"/>`).join('')}</g>`)
    body.push(`<g fill="url(#cw)" filter="url(#cb)">${balls.map(([x, y, rr]) => `<circle cx="${P(x)}" cy="${PY(y)}" r="${P(rr * 0.92)}"/>`).join('')}</g>`)
  }
  if (!front) {
    defs.push(
      `<linearGradient id="sk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1b1f5c"/><stop offset="0.38" stop-color="#363a8a"/><stop offset="0.72" stop-color="#6e5fb0"/><stop offset="1" stop-color="#b39ad2"/></linearGradient>`,
      `<radialGradient id="gw"><stop offset="0" stop-color="rgb(255,178,128)" stop-opacity="0.45"/><stop offset="1" stop-color="rgb(255,178,128)" stop-opacity="0"/></radialGradient>`,
      `<radialGradient id="gl"><stop offset="0" stop-color="rgb(214,196,250)" stop-opacity="0.4"/><stop offset="1" stop-color="rgb(214,196,250)" stop-opacity="0"/></radialGradient>`,
      `<radialGradient id="gm"><stop offset="0" stop-color="rgb(255,246,214)" stop-opacity="0.3"/><stop offset="1" stop-color="rgb(255,246,214)" stop-opacity="0"/></radialGradient>`
    )
    body.push(`<rect width="${W}" height="${H}" fill="url(#sk)"/>`)
    body.push(`<ellipse cx="${P(70)}" cy="${PY(22)}" rx="${P(30)}" ry="${P(22)}" fill="url(#gl)"/>`)
    body.push(`<ellipse cx="${P(88)}" cy="${PY(42)}" rx="${P(17)}" ry="${P(15)}" fill="url(#gw)"/>`)
    body.push(`<circle cx="${P(21)}" cy="${PY(6.6)}" r="${P(9)}" fill="url(#gm)"/>`)
    // 星星：参考卡上半截撒一片，更高的版面上面多出来的天也有
    const sr = rand(3)
    let stars = ''
    for (let i = 0; i < 120; i += 1) {
      const y = -mid + (mid + 36) * sr()
      stars += `<circle cx="${P(sr() * 100)}" cy="${PY(y)}" r="${P(0.06 + sr() * sr() * 0.18)}" opacity="${n2(0.4 + 0.6 * sr())}"/>`
    }
    body.push(`<g fill="#ffffff">${stars}</g>`)
    // 几缕横着的薄云
    body.push(
      `<g fill="#d9cdf0" opacity="0.5" filter="url(#cs)"><ellipse cx="${P(10)}" cy="${PY(27)}" rx="${P(13)}" ry="${P(1.2)}"/><ellipse cx="${P(52)}" cy="${PY(36)}" rx="${P(10)}" ry="${P(1)}"/><ellipse cx="${P(92)}" cy="${PY(27)}" rx="${P(9)}" ry="${P(1)}"/></g>`
    )
    puff(84, 9, 30, 11, 21)
    puff(99, 3, 16, 9, 22)
    puff(70, 14.5, 16, 5.5, 23)
    puff(-1, 42, 18, 10, 24)
    puff(9, 50, 32, 13, 25)
    puff(78, 53, 34, 11, 26)
    puff(97, 47, 16, 9, 27)
    puff(46, 56, 28, 7, 28)
    puff(22, 56, 30, 9, 29)
    if (mid > 0) {
      // 参考卡下面多出来的一截：接一片云海，石阶的下端埋进云里
      defs.push(`<linearGradient id="sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d8cdef"/><stop offset="1" stop-color="#8f7cc2"/></linearGradient>`)
      body.push(`<rect x="0" y="${PY(55)}" width="${W}" height="${n2(H - (55 + mid) * u)}" fill="url(#sea)"/>`)
      for (let k = 0; k < 7; k += 1) puff(-4 + k * 18, 56, 24, 7, 40 + k)
    }
  } else {
    puff(31, 58.5, 26, 6.5, 31)
    puff(60, 59, 20, 5.5, 32)
    puff(90, 58.5, 26, 7, 33)
    if (mid > 0) for (let k = 0; k < 6; k += 1) puff(4 + k * 19, 61, 22, 6, 50 + k)
  }
  return svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>${defs.join('')}</defs>${body.join('')}</svg>`)
}

/** 一路往上的石阶：bot / top = [左边 x, 右边 x, y]，每级一块踢面（深）+ 一块踏面（浅），越往上越窄、越矮；左下沿一条侧面 */
function stairsD(n: number, bot: [number, number, number], top: [number, number, number]): { tread: string; riser: string; nose: string; side: string } {
  const at = (k: number): [number, number, number] => {
    const v = k / n
    const t = 0.6 * v + 0.4 * (1 - (1 - v) ** 2)
    return [bot[0] + (top[0] - bot[0]) * t, bot[1] + (top[1] - bot[1]) * t, bot[2] + (top[2] - bot[2]) * t]
  }
  let tread = ''
  let riser = ''
  let nose = ''
  const edge: Pt[] = []
  const under: Pt[] = []
  for (let k = 0; k < n; k += 1) {
    const [l0, r0, y0] = at(k)
    const [l1, r1, y1] = at(k + 1)
    const rise = (y0 - y1) * 0.5
    riser += polyD([[l0, y0], [r0, y0], [r0, y0 - rise], [l0, y0 - rise]])
    tread += polyD([[l0, y0 - rise], [r0, y0 - rise], [r1, y1], [l1, y1]])
    nose += `M${n2(l0)} ${n2(y0 - rise)}L${n2(r0)} ${n2(y0 - rise)}`
    edge.push([l0, y0])
    under.push([l0 - 0.4 * (1 - k / n), y0 + 1 + 2.6 * (1 - k / n)])
  }
  const [lt, , yt] = at(n)
  edge.push([lt, yt])
  under.push([lt, yt + 1])
  return { tread, riser, nose, side: polyD([...edge, ...under.reverse()]) }
}

// 04 的成组图形（卡片坐标）：悬浮岛 + 神殿、拱门 + 浮石、气球
const T4_ISLAND: Tf = { ax: 68, ay: 30, s: 0.8, tx: 67, ty: 20.5 }
const T4_ARCH: Tf = { ax: 85, ay: 56, s: 0.72, tx: 88, ty: 40 }
const T4_BALLOON: Tf = { ax: 91, ay: 26, s: 0.72, tx: 92.5, ty: 15.5 }

const ISLAND_ROCK =
  'M53 30C53.5 33 55.5 36 57 39C58.5 43 60.5 49 62 53C62.8 55.5 63.6 57.5 64.2 59.5C65.2 56 66.4 52 68.2 48.5C70.5 44 73 41 76.5 38C80 35 83 32.5 84.6 29.5C80 32 74 33 68 33C61 33 56 32 53 30Z'
const ISLAND_GRASS = 'M52.5 29C55 26.6 66 25.6 74 26C80 26.3 84 27.2 85 28.8C84.4 30.6 80 32 70 32.6C60 33 54 31.4 52.5 29Z'

function templeParts(): { body: string; shade: string; dark: string } {
  let cols = ''
  let colShade = ''
  for (let i = 0; i < 7; i += 1) {
    const x = 57.4 + (i * (76.6 - 57.4 - 1.3)) / 6
    cols += polyD([[x, 19.7], [x + 1.3, 19.7], [x + 1.3, 25.8], [x, 25.8]])
    colShade += polyD([[x + 0.85, 19.7], [x + 1.3, 19.7], [x + 1.3, 25.8], [x + 0.85, 25.8]])
  }
  return {
    dark: 'M57.2 19.6H76.8V25.8H57.2Z',
    body:
      cols +
      'M56.4 17.4H77.6V19.8H56.4Z' +
      'M55.8 17.6L67 12.2L78.2 17.6Z' +
      'M56.2 25.6H77.8V26.8H56.2Z' +
      'M55.4 26.6H78.6V28H55.4Z',
    shade: colShade + 'M58.6 17L67 13.3L75.4 17Z' + 'M56.4 18.9H77.6V19.8H56.4Z' + 'M55.4 27.4H78.6V28H55.4Z'
  }
}

const dreamscape: CoverPresetDef = {
  id: 'cv-v04',
  name: '梦境漫游',
  style: '星空云海 · 悬浮神殿',
  tags: ['story', 'wide'],
  wide: true,
  build: (b) => {
    const cream = '#f7f0dc'
    const glow = { shadow: 1.2, shadowColor: 'rgba(24,20,80,0.55)' }
    const st = stairsD(24, [5, 35, 57.6], [57, 62, 22.6])
    const temple = templeParts()
    const I = (d: string): string => tf(d, T4_ISLAND)
    const A = (d: string): string => tf(d, T4_ARCH)
    const Bl = (d: string): string => tf(d, T4_BALLOON)
    const archOuter = 'M78.4 68.5V50.5A6.3 6.3 0 0 1 91 50.5V68.5Z'
    const archInner = 'M80.9 68.5V51A3.8 3.8 0 0 1 88.5 51V68.5Z'
    const sparkles = sparkD(41, 8, 0.9) + sparkD(47.5, 3, 0.6) + sparkD(33, 4.5, 0.5) + sparkD(8, 10.5, 0.6) + sparkD(55, 9.5, 0.45) + sparkD(4.5, 3.5, 0.5)
    return makeSpec(b, {
      bg: '#2e2d78',
      layers: [
        fullImage(dreamSvg(b, false), { name: '星空云海' }),
        fullPath(b, crescentD(21, 6.6, 3.4, 22.8, 5.5, 2.9), { name: '月牙', fill: '#f6eccd', shadow: 2, shadowColor: 'rgba(255,240,200,0.75)', sy: 0 }),
        fullPath(b, sparkles, { name: '星芒', fill: '#ffffff', shadow: 1, shadowColor: 'rgba(255,255,255,0.85)', sy: 0 }),
        // 悬浮岛 + 神殿
        shapeAt(b, I(ISLAND_ROCK), [54, 20.5, 80.5, 44.5], { name: '悬浮岛（岩石）', fill: '#7d6f99', fill2: '#2e2850', angle: 0 }),
        fullPath(b, I('M53 30C56 32 60 33 63 33L61 40L57.5 39C56 36 54 33 53 30ZM68 33L66 41L70 44C72 41 74 39 76.5 38L73 34Z'), { name: '岩石（受光面）', fill: '#9b8fbb', opacity: 0.55 }),
        fullPath(b, I('M58 38L63 42L61 47M66 40L68 46L66 51M72 37L74 42M61 33.5L59.5 37'), { name: '岩石纹', stroke: '#4a4070', sw: 0.12 }),
        fullPath(b, I('M57.5 39C57 42 57.5 45 57 48M60 44C60 47 60.6 50 60.2 53M70 43C70.4 46 70 49 70.6 51M76 38C76.3 41 75.8 43 76.2 45M64 57C64 60 64.3 62 64 64'), {
          name: '垂下的根',
          stroke: '#3f5a42',
          sw: 0.12,
          opacity: 0.85
        }),
        fullPath(b, I(ISLAND_GRASS), { name: '悬浮岛（草皮）', fill: '#668a52' }),
        fullPath(b, I(circD(54, 28.6, 1.4) + circD(56, 27.7, 1.2) + circD(82.5, 27.8, 1.4) + circD(84.5, 28.6, 1.1) + circD(79.5, 27.4, 1)), { name: '灌木', fill: '#4f7244' }),
        fullPath(b, I(temple.dark), { name: '神殿（内殿）', fill: '#6a6292' }),
        fullPath(b, I(temple.body), { name: '神殿', fill: '#efe9f3', shadow: 1.2, shadowColor: 'rgba(255,250,240,0.45)', sy: 0 }),
        fullPath(b, I(temple.shade), { name: '神殿（暗面）', fill: '#b8afd0' }),
        // 石阶
        fullPath(b, st.side, { name: '石阶（侧面）', fill: '#3e365e' }),
        fullPath(b, st.riser, { name: '石阶（踢面）', fill: '#463d6c' }),
        fullPath(b, st.tread, { name: '石阶（踏面）', fill: '#9488b4', fill2: '#c8bedc', angle: 90 }),
        fullPath(b, st.nose, { name: '石阶（边沿高光）', stroke: '#ece6f4', sw: 0.12, opacity: 0.85 }),
        // 拱门 + 浮石
        shapeAt(b, A('M66.2 70C67 74 69 78 71 82C72 85 73 87 74 90H106V70.6C92 72.2 76 72.4 66.2 70Z'), [74.4, 49.6, 103, 65], {
          name: '浮石',
          fill: '#6e6290',
          fill2: '#2a2446',
          angle: 0
        }),
        fullPath(b, A('M66 68.5C72 66.6 86 66 106 67.2V71C92 72.4 76 72.6 66 70.6Z'), { name: '浮石（草皮）', fill: '#627f50' }),
        ellipse(b, { name: '门前暖光', x: 80.5, y: 45, w: 13, h: 7, fill: 'rgba(255,206,140,0.7)', fill2: 'rgba(255,206,140,0)', radial: true }),
        shapeAt(b, A(archInner), [83.7, 37.8, 89.2, 49.4], {
          name: '拱门暖光',
          fill: '#f39a6c',
          fill2: '#ffeaa6',
          angle: 0,
          shadow: 3,
          shadowColor: 'rgba(255,186,120,0.95)',
          sy: 0
        }),
        fullPath(b, A(archOuter + archInner), { name: '拱门', fill: '#3d3656', stroke: '#5c5480', sw: 0.1, rule: 'evenodd' }),
        // 气球
        fullPath(b, Bl('M91 32.6C90 35 92.4 37 91.4 40'), { name: '气球线', stroke: 'rgba(240,235,250,0.75)', sw: 0.08 }),
        shapeAt(b, Bl('M91 21C93.6 21 95.2 23.2 95.2 26C95.2 29 93.2 31.2 91 31.6C88.8 31.2 86.8 29 86.8 26C86.8 23.2 88.4 21 91 21Z'), [89.5, 11.9, 95.6, 19.8], {
          name: '红气球',
          fill: '#ff6a52',
          fill2: '#b81e1e',
          angle: 30
        }),
        fullPath(b, Bl('M90.4 31.5L91.6 31.5L91 32.6Z'), { name: '气球结', fill: '#a01818' }),
        ellipse(b, { name: '气球高光', x: 90.6, y: 12.9, w: 1.2, h: 1.8, rot: 20, fill: 'rgba(255,255,255,0.4)' }),
        fullImage(dreamSvg(b, true), { name: '前景云' }),
        text(b, '梦境漫游', { name: '主标题', x: 3.5, y: 18.6, pin: 'left', size: 10, fitW: 40, font: 'serif', weight: 900, color: cream, ...glow }),
        text(b, 'Dreamscape', { name: '英文', x: 6, y: 27.4, pin: 'left', size: 4.5, fitW: 28, font: 'cormorant', weight: 500, italic: true, color: cream, ...glow }),
        line(b, { name: '装饰线（左）', x1: 7.5, y1: 32.4, x2: 18.8, y2: 32.4, color: cream, sw: 0.12 }),
        line(b, { name: '装饰线（右）', x1: 23.2, y1: 32.4, x2: 34.5, y2: 32.4, color: cream, sw: 0.12 }),
        path(b, 'M50 0L100 50L50 100L0 50Z', { name: '装饰菱形', x: 20.1, y: 31.5, w: 1.8, h: 1.8, stroke: cream, sw: 0.12, locked: true }),
        fullPath(b, circD(21, 32.4, 0.32) + circD(6.9, 32.4, 0.22) + circD(35.1, 32.4, 0.22), { name: '装饰点', fill: cream })
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 05 插画世界：米黄底扁平插画 —— 左上深青块里套橙 / 米 / 深青三道拱，旁边黄色滴落圆点、深青大叶子、橙叶、青黄两个半圆；
// 右边深青侧脸的女人（深色长发往左后飘、橙色耳坠、黄色衣服），身后一个大橙圆 + 一撮小黑点；
// 右下青色、黑色两枝叶子、一朵橙红的花，左下黄 / 深青 / 橙三道拱 + 一片深青叶；左中深色粗黑体中文 + 英文
// ---------------------------------------------------------------------------

/** 05 的几组图形（卡片坐标）：左上的拱、中上的叶枝、右边的人和花草、左下的拱 */
const T5_TL: Tf = { ax: 0, ay: 0, s: 0.66, tx: 1.5, ty: 0 }
const T5_MID: Tf = { ax: 25, ay: 0, s: 0.86, tx: 26, ty: -3.5 }
const T5_WOMAN: Tf = { ax: 100, ay: 85, s: 0.76, tx: 97.5, ty: 61 }
const T5_BL: Tf = { ax: 0, ay: 85, s: 0.64, tx: 0, ty: 56.25 }

const HAIR_BACK =
  'M66.7 11.6C64.5 9.4 61 8.6 57.5 9.2C52.5 10 49 12.6 47.2 16.4C45.8 19.4 46.6 21.6 44.6 23.8C42.6 26 40.2 26.4 39.6 29.4C39 32.2 40.4 33.8 38.4 36.2C37.4 37.4 35.8 38.2 35 39.4C37.6 40.4 40.6 39.2 43 39.8C45.6 40.4 48.4 40.6 50.6 39.2C53 37.8 54.8 36 58 35.2C59.5 34.8 60.8 34.6 61.6 34.4L62 26C60.5 23 61.5 18 66.7 11.6Z'
const FACE =
  'M66.7 11.5C69.5 12.5 71 14.5 71.5 17C71.8 18.5 72 19.5 72.6 20.8C73.3 22 74.2 23 74.6 23.9C74.4 24.6 73.6 25 72.9 25.2C73.2 25.7 73.4 26.2 73.3 26.6C73 27 72.5 27.3 72.3 27.6C72.8 28 73.1 28.4 72.9 28.9C72.5 29.4 72.3 30 72.2 30.8C72 31.8 71 32.8 69.5 33.2C68.3 33.5 67.6 33.8 67.6 34.5L68.6 44.5L60.6 44.5L61 33.5C60 32 58.5 30 57.5 27.5C56.8 25 56.6 22.5 57.5 20.5C59 18 61 16.5 63 15.3C64.6 14.3 66 13 66.7 11.5Z'
const HAIR_FRONT = 'M66.9 11.6C66 13.5 64.5 14.8 62.5 15.8C60.5 17 58.8 18.5 57.6 20.6C57 22 56.8 23.5 56.9 25L55 26C54 20 55 14 58 11.5C61 9.6 64.5 9.8 66.9 11.6Z'

const illustration: CoverPresetDef = {
  id: 'cv-v05',
  name: '插画世界',
  style: '扁平插画 · 侧脸',
  tags: ['warm', 'wide'],
  wide: true,
  build: (b) => {
    const ink = '#182634'
    const navy = '#1d4866'
    const teal = '#2b6e80'
    const orange = '#e8592a'
    const yellow = '#f2a71e'
    const black = '#14202a'
    const L = (d: string): string => tf(d, T5_TL)
    const M = (d: string): string => tf(d, T5_MID)
    const Wm = (d: string): string => tf(d, T5_WOMAN)
    const B = (d: string): string => tf(d, T5_BL)
    const leaves = (list: Array<[number, number, number, number]>): string => list.map(([x, y, len, deg]) => leafD(x, y, len * 1.3, len * 0.42, deg)).join('')
    return makeSpec(b, {
      bg: '#f4e7cd',
      layers: [
        fullImage(grain(540, Math.round((540 * b.H) / 100), { alpha: 0.14, freq: 0.85, seed: 5 }), { name: '纸纹', blend: 'multiply' }),
        // 左上的拱
        fullPath(b, L('M4 39V4C10 3.5 15 3.5 17 6L18.5 9.5C19.5 11.5 21.5 12.5 23 13V39Z'), { name: '深青块', fill: navy }),
        fullPath(b, L(archD(11.5, 26, 7.5, 13)), { name: '橙拱', fill: orange }),
        fullPath(b, L(archD(11.5, 28, 4.6, 11)), { name: '米色拱', fill: '#f4dcc0' }),
        fullPath(b, L(archD(11.5, 30, 2.4, 9)), { name: '深青拱', fill: '#163a56' }),
        fullPath(b, L(archD(31, 39, 7)), { name: '青半圆', fill: teal }),
        fullPath(b, L(archD(35.5, 39, 4.2)), { name: '黄半圆', fill: yellow }),
        fullPath(b, L(circD(23.5, 8.5, 4) + 'M21.2 11.6C22.6 13.2 23.4 14.8 23.8 16.8C24.4 14.8 25.2 13.2 26 11.6Z'), { name: '黄色滴落圆点', fill: yellow }),
        fullPath(b, L(circD(28.5, 11, 1.3)), { name: '黑点', fill: ink }),
        fullPath(b, L(circD(26.5, 20.5, 2)), { name: '墨绿点', fill: '#1f3d3a' }),
        // 中上的叶枝
        fullPath(b, M('M27 33C29 27 33 19 41 8'), { name: '叶枝', stroke: navy, sw: 0.36 }),
        fullPath(b, M(leafD(33.5, 17, 16, 5, -50)), { name: '深青大叶', fill: navy }),
        fullPath(b, M(leafD(35, 15.5, 11, 1.8, -52)), { name: '大叶高光', fill: '#4b88a2' }),
        fullPath(b, M(leafD(29.5, 27, 10, 3.2, -28)), { name: '橙叶', fill: orange }),
        fullPath(b, M(circD(49.5, 5.5, 0.5) + circD(51.2, 6.8, 0.4)), { name: '小黑点', fill: ink }),
        // 右边：大橙圆、人、花草
        fullPath(b, Wm(circD(80, 15, 13)), { name: '大橙圆', fill: '#ec6a2c' }),
        fullPath(b, Wm(dotsD(9, 34, [85, 17, 96, 28], 0.25, 0.55)), { name: '黑点群', fill: ink }),
        fullPath(b, Wm(circD(59, 4.5, 2)), { name: '黄点', fill: yellow }),
        fullPath(b, Wm(circD(72, 39, 1)), { name: '橙点', fill: orange }),
        fullPath(b, Wm(HAIR_BACK + 'M46 38.5C44.5 41 45.5 43.5 48 44.5C46.8 42.8 47 40.8 49 39.5Z'), { name: '长发', fill: '#17283a' }),
        fullPath(b, Wm('M52.5 15.5C49 19.5 49.5 22.5 46.5 25.5C44 28 43.5 31 42 34M56.5 18.5C54 22.5 54.5 26 51.5 29.5C49.5 32 48.5 34.5 46.5 37'), { name: '发丝', stroke: '#47708e', sw: 0.12 }),
        fullPath(b, Wm(FACE), { name: '侧脸', fill: '#2b6c7b' }),
        fullPath(b, Wm(HAIR_FRONT), { name: '头发（头顶）', fill: '#17283a' }),
        fullPath(b, Wm('M57.2 22.4C59.2 21.8 60.2 23.6 59.8 25.4C59.4 27 58 27.6 57.4 27.2Z'), { name: '耳朵', fill: '#245c6a' }),
        fullPath(b, Wm('M68.4 18.8C69.2 19.6 70.4 19.7 71.2 19'), { name: '闭眼', stroke: ink, sw: 0.16 }),
        fullPath(b, Wm(circD(59.6, 26.4, 0.9) + circD(59.4, 30, 2.6)), { name: '耳坠', fill: yellow }),
        fullPath(b, Wm('M58 41.5C61 43.5 66 44 69.5 43L76 47.5L72 60L58 58Z'), { name: '肩颈', fill: '#2b6c7b' }),
        fullPath(b, Wm('M42.5 52C45 46.5 51.5 43.6 60.5 43.6L66.5 56L72.5 45.8C77.5 47 81 50 83 54L86.5 87H33C35.5 76 38.5 62 42.5 52Z'), { name: '黄色衣服', fill: '#f0a62a' }),
        fullPath(b, Wm('M49 58C52 66 53 74 52 86M60.5 62C62 70 64 78 66 86'), { name: '衣褶', stroke: '#d68a1a', sw: 0.3 }),
        fullPath(b, Wm(leafD(36, 87, 22, 7, -28)), { name: '橙色叶（下）', fill: '#ec6a2e' }),
        fullPath(b, Wm(leafD(83, 87, 28, 8.5, -74)), { name: '橙红叶（右下）', fill: '#e8572e' }),
        fullPath(b, Wm('M70 86C71 76 73 66 76.5 55'), { name: '黑叶枝', stroke: black, sw: 0.32 }),
        fullPath(
          b,
          Wm(leaves([[76, 57, 8, -115], [75, 61.5, 9, -20], [73.8, 66.5, 9, -150], [73, 71.5, 10, -12], [71.8, 76.5, 9, -165], [71.2, 81, 9, 5]])),
          { name: '黑叶', fill: black }
        ),
        fullPath(b, Wm('M79 86C82 70 86 52 89.5 30'), { name: '青叶枝', stroke: teal, sw: 0.36 }),
        fullPath(
          b,
          Wm(leaves([[89.3, 31, 8, -72], [88.6, 36, 9, -150], [88, 40.5, 9, -25], [87.1, 45.5, 10, -160], [86.4, 50.5, 10, -15], [85.3, 56, 10, -165], [84.4, 61.5, 10, -10], [83.2, 67, 9, -170], [82.2, 72.5, 9, -8]])),
          { name: '青叶', fill: teal }
        ),
        fullPath(b, Wm('M57 63C57.5 70 58 76 58 86'), { name: '花茎', stroke: teal, sw: 0.3 }),
        fullPath(b, Wm(leafD(57, 63, 8.5, 2.8, -90) + leafD(57, 63, 7.5, 2.6, -132) + leafD(57, 63, 7.5, 2.6, -48) + leafD(57, 63, 6.5, 2.3, -168) + leafD(57, 63, 6.5, 2.3, -12)), {
          name: '橙红花',
          fill: '#e4532c'
        }),
        fullPath(b, Wm(leafD(57.5, 80, 12, 3.8, -150) + leafD(58, 78, 11, 3.4, -105)), { name: '青叶（下）', fill: '#3a8a98' }),
        // 左下的拱
        fullPath(b, B(archD(13, 75, 11, 11)), { name: '黄拱', fill: yellow }),
        fullPath(b, B(archD(11, 76, 8.5, 10)), { name: '深青拱（下）', fill: navy }),
        fullPath(b, B(archD(8, 79, 5, 7)), { name: '橙拱（下）', fill: orange }),
        fullPath(b, B(leafD(28, 87, 25, 7.5, -62)), { name: '深青叶（左下）', fill: navy }),
        fullPath(b, B('M31.5 80L35 72.5M33.5 81.5L38 75M30 77L33 70.5'), { name: '叶脉', stroke: '#9cc0cc', sw: 0.1 }),
        fullPath(b, B(circD(25, 66, 0.8) + circD(25.6, 68.4, 0.6)), { name: '小圆点', fill: navy }),
        text(b, '插画世界', { name: '主标题', x: 3.5, y: 31.6, pin: 'left', size: 11, fitW: 44, weight: 900, color: ink }),
        text(b, 'Illustration World', { name: '英文', x: 4.5, y: 39.9, pin: 'left', size: 4, fitW: 36, weight: 500, color: ink })
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 06 艺术影像：橙、蓝、黑、白的颜料块撕边拼贴底，右边黑白人像侧脸（照片格 + 饱和度灰块去色），
// 颜料块压过照片左边和右边的头发，满版甩着白 / 黑 / 橙的细线和颜料点，脸上几道白色裂纹；
// 左上细线星芒，左下压暗处白色粗宋体大字 + 白色衬线英文
// ---------------------------------------------------------------------------

/**
 * 06 的人像占位：灰调背景上朝左的侧脸（借 05 那张侧脸的轮廓，左右翻过来）：浅灰的脸、深色长发。
 * 按格子实际的像素尺寸出图；更高的版面格子铺满整个高度，脸仍在参考卡那一段
 */
function portraitArt(b: Board, box: BoxOpt): string {
  const [cw, ch] = slotPx(b, box)
  const u = boardPx(b)[0] / 100
  const mid = b.mid ?? 0
  // 05 的卡片坐标 → 这一格的像素：鼻尖 (74.6, 23.9) 落在版面 x 49，额头 y 11.5 落在 y 3，放大 1.55 倍、左右翻
  const k = 1.55 * u
  const tx = (49 - box.x) * u + 74.6 * k
  const ty = (3 + mid) * u - 11.5 * k
  const shoulder = 'M58 41.5C61 43.5 66 44 69.5 43L84 50L92 90H30L40 50C46 46 53 43.5 58 41.5Z'
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${cw}" height="${ch}" viewBox="0 0 ${cw} ${ch}"><defs>` +
    `<linearGradient id="pb" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#262626"/><stop offset="0.22" stop-color="#6e6e6e"/><stop offset="0.5" stop-color="#5a5a5a"/><stop offset="1" stop-color="#1c1c1c"/></linearGradient>` +
    `<linearGradient id="pf" x1="1" y1="0" x2="0" y2="0.3"><stop offset="0" stop-color="#f2f2f2"/><stop offset="1" stop-color="#9c9c9c"/></linearGradient>` +
    `<linearGradient id="pn" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8a8a8a"/><stop offset="1" stop-color="#4a4a4a"/></linearGradient></defs>` +
    `<rect width="${cw}" height="${ch}" fill="url(#pb)"/>` +
    `<g transform="matrix(${n2(-k)} 0 0 ${n2(k)} ${n2(tx)} ${n2(ty)})">` +
    `<path d="${shoulder}" fill="#2c2c2c"/><path d="${HAIR_BACK}" fill="#1a1a1a"/><path d="${FACE}" fill="url(#pf)"/>` +
    `<path d="M62 33.5L68.3 44.5L62 44.5Z" fill="url(#pn)" opacity="0.8"/><path d="${HAIR_FRONT}" fill="#1a1a1a"/>` +
    `<path d="M57.2 22.4C59.2 21.8 60.2 23.6 59.8 25.4C59.4 27 58 27.6 57.4 27.2Z" fill="#8c8c8c"/>` +
    `<path d="M68.4 18.8C69.2 19.6 70.4 19.7 71.2 19" fill="none" stroke="#3a3a3a" stroke-width="0.25"/>` +
    `<path d="M72.3 27.6L71.2 27.8" stroke="#555" stroke-width="0.3"/></g></svg>`
  return svgUrl(svg)
}

/** 一片撕边颜料块：area 里随机撒 n 块，每块大小在 size 之间；一块是三团错开的毛边椭圆拼起来的，轮廓不规整 */
function patchesD(seed: number, n: number, area: [number, number, number, number], size: [number, number], jag = 0.3): string {
  const r = rand(seed)
  const [x0, y0, x1, y1] = area
  let d = ''
  for (let i = 0; i < n; i += 1) {
    const s = size[0] + (size[1] - size[0]) * r()
    const cx = x0 + (x1 - x0) * r()
    const cy = y0 + (y1 - y0) * r()
    for (let k = 0; k < 3; k += 1) {
      const ss = s * (0.5 + 0.5 * r())
      d += blobD(seed * 100 + i * 3 + k, cx + (r() - 0.5) * s * 1.2, cy + (r() - 0.5) * s * 0.8, ss * (0.9 + 0.4 * r()), ss * (0.55 + 0.4 * r()), {
        n: 24,
        jag,
        rot: r() * 180
      })
    }
  }
  return d
}

/** 细线星芒：八个尖（横竖四个长、斜着四个短），外轮廓 + 中心连到每个尖的细线 */
function compassD(cx: number, cy: number, R: number): { outline: string; facets: string } {
  const pts: Pt[] = []
  let facets = ''
  for (let i = 0; i < 16; i += 1) {
    const a = (i / 16) * Math.PI * 2 - Math.PI / 2
    const rr = i % 2 ? R * 0.12 : i % 4 === 0 ? R : R * 0.42
    const p: Pt = [cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]
    pts.push(p)
    if (i % 2 === 0) facets += `M${n2(cx)} ${n2(cy)}L${n2(p[0])} ${n2(p[1])}`
  }
  return { outline: polyD(pts), facets }
}

const artisticVision: CoverPresetDef = {
  id: 'cv-v06',
  name: '艺术影像',
  style: '颜料泼溅 · 黑白人像',
  tags: ['dark', 'wide'],
  wide: true,
  build: (b) => {
    const orange = '#e9862c'
    const blue = '#2f5f9e'
    const cream = '#ece3d3'
    const black = '#111111'
    const red = '#d8462a'
    const white = '#f3ede3'
    const pic: BoxOpt = { x: 37, y: 0, w: 63, h: WIDE }
    const star = compassD(8.5, 7.6, 5)
    return makeSpec(b, {
      bg: '#161616',
      layers: [
        // 左边的颜料拼贴：橙铺左上、左下，蓝夹在中间，白在上中，黑压在中间一道和字的那一片
        fullPath(b, patchesD(1, 10, [0, -2, 30, 30], [5, 9]), { name: '橙色颜料', fill: orange }),
        fullPath(b, patchesD(3, 11, [16, -2, 46, 50], [4, 7]) + patchesD(4, 3, [0, 30, 10, 44], [2.5, 4]), { name: '蓝色颜料', fill: blue }),
        fullPath(b, patchesD(5, 8, [28, -2, 46, 28], [3, 6]) + patchesD(6, 2, [0, 22, 10, 30], [2, 3.5]), { name: '白色颜料', fill: cream }),
        fullPath(b, patchesD(7, 3, [0, 24, 26, 30], [2.5, 4.5]) + patchesD(8, 10, [0, 31, 42, 47], [4.5, 7]), { name: '黑色颜料', fill: black }),
        fullPath(b, patchesD(2, 5, [0, 47, 26, 58], [4, 7]), { name: '橙色颜料（左下）', fill: orange }),
        fullPath(b, patchesD(9, 12, [0, 0, 46, 56], [0.8, 1.8]), { name: '橙色碎块', fill: orange }),
        fullPath(b, patchesD(10, 10, [0, 0, 46, 56], [0.8, 1.8]), { name: '蓝色碎块', fill: blue }),
        fullPath(b, patchesD(19, 10, [0, 0, 46, 56], [0.6, 1.4]), { name: '白色碎块', fill: cream }),
        photo(b, portraitArt(b, pic), { name: '人像（侧脸）', ...pic }),
        rect(b, { name: '黑白（人像）', ...pic, fill: '#808080', blend: 'saturation' }),
        rect(b, { name: '照片左边过渡', x: 37, y: 0, w: 13, h: WIDE, fill: '#181818', fill2: 'rgba(24,24,24,0)', angle: 90, opacity: 0.9 }),
        // 压过照片的颜料：左边一道盖住接缝，右边几块盖在头发上，下面一片白
        fullPath(b, patchesD(11, 7, [35, -2, 44, 58], [2.5, 4.5]) + patchesD(12, 4, [88, 24, 101, 58], [3, 6]), { name: '蓝色颜料（前）', fill: blue }),
        fullPath(b, patchesD(13, 5, [35, -2, 44, 30], [2, 4]) + patchesD(14, 4, [52, 46, 78, 57], [2.5, 5]), { name: '白色颜料（前）', fill: cream }),
        fullPath(b, patchesD(15, 6, [35, 26, 45, 58], [3, 5]), { name: '黑色颜料（前）', fill: black }),
        fullPath(b, patchesD(16, 5, [34, 14, 44, 50], [1.5, 3]), { name: '橙色颜料（前）', fill: orange }),
        fullPath(b, patchesD(17, 5, [82, 4, 101, 44], [3, 6]) + patchesD(18, 2, [70, 36, 80, 48], [2, 3]), { name: '橙红颜料', fill: red }),
        fullPath(b, crackD([[48, 1], [53, 9], [51, 17], [57, 26], [55, 34]], 3, 1.6) + crackD([[62, 4], [60, 14], [66, 22]], 5, 1.4) + crackD([[70, 30], [64, 40], [68, 50]], 7, 1.5), {
          name: '白色裂纹',
          stroke: white,
          sw: 0.09,
          opacity: 0.75
        }),
        fullPath(b, flingD(71, 44, [0, 0, 100, WIDE], [8, 24]), { name: '白色甩线', stroke: white, sw: 0.11, opacity: 0.85 }),
        fullPath(b, flingD(72, 18, [0, 0, 100, WIDE], [6, 18]), { name: '黑色甩线', stroke: '#0d0d0d', sw: 0.24 }),
        fullPath(b, flingD(73, 10, [0, 0, 60, WIDE], [6, 16]), { name: '橙色甩线', stroke: orange, sw: 0.18 }),
        fullPath(b, dotsD(74, 90, [0, 0, 100, WIDE], 0.08, 0.45) + splatD(80, 45, 16, 1.1) + splatD(81, 20, 33, 0.9) + splatD(82, 72, 46, 1.3), { name: '白色颜料点', fill: white }),
        fullPath(b, dotsD(75, 70, [0, 0, 100, WIDE], 0.08, 0.5) + splatD(83, 30, 14, 1.4) + splatD(84, 86, 50, 1.3), { name: '黑色颜料点', fill: '#0d0d0d' }),
        fullPath(b, dotsD(76, 40, [0, 0, 55, WIDE], 0.1, 0.5), { name: '橙色颜料点', fill: orange }),
        fullPath(b, star.outline, { name: '星芒', fill: '#161616', stroke: white, sw: 0.12 }),
        fullPath(b, star.facets, { name: '星芒细线', stroke: white, sw: 0.07 }),
        text(b, '艺术影像', { name: '主标题', x: 4, y: 36.4, pin: 'left', size: 9.5, fitW: 40, font: 'serif', weight: 900, color: white, shadow: 1.6, shadowColor: 'rgba(0,0,0,0.85)' }),
        text(b, 'Artistic Vision', { name: '英文', x: 4.3, y: 43.8, pin: 'left', size: 4.2, fitW: 35, font: 'cormorant', weight: 500, color: white, stroke: white, sw: 0.04, shadow: 1.2, shadowColor: 'rgba(0,0,0,0.85)' })
      ]
    })
  }
}

export const SHEET22: CoverPresetDef[] = [abstractArt, watercolor, vintage, dreamscape, illustration, artisticVision]
