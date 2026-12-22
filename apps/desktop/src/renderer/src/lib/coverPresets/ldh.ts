/**
 * 李多慧参考那批封面预设（sheet31 ~ sheet40，参考「参考/剪辑风格参考/李多慧」根目录的 YouTube 缩略图，全是 16:9 横版）共用的帮手：
 * 按参考单位画的占位插画（换图格、抠图格）、YouTube 大字的描边投影、图标格、手绘箭头。
 *
 * ## 占位插画按「参考单位」画
 *
 * 横版参考放进更高的版面（4:3 / 3:4 / 9:16）时，整张参考原样挪到竖直正中，贴着参考上 / 下边的格子被拉到版面边上（kit.ts 的 bleedY）。
 * 占位插画要是按「格子的比例」画，格子一拉长里面的东西就跟着变形、变大（半身像在 9:16 里会大三倍）。
 * 这里的插画一律按参考卡单位（宽 100）画在格子自己的局部坐标里（0..w × 0..h），出图时整体 scale 到像素：
 * 格子多出来的高度按它贴着哪条边分 —— 贴顶的往上多出、贴底的往下多出、上下都贴的两头各一半，
 * 墙、地面、身子往外多画一截就不会露底。
 *
 * - Part 是一层：字符串 / 函数 = 局部单位里的 SVG 片段（坐标、线宽、模糊都按单位写）；
 *   Scene = art.ts 的 scene()，铺在原来那块（0..w × 0..h）里，人物物件按那块的比例摆；
 *   { full: Scene } = 铺满整个格子（拉长后也铺满），给底色、墙面渐变用。
 * - 各层的渐变 / 滤镜 id 自动加层号前缀，不会重名。
 */
import { scene, svgUrl, type Figure, type Scene, type Thing } from './art'
import { ICONS, type IconName } from './icons'
import { fullPath, photo, slotPx, type Board, type BoxOpt, type PhotoOpt, type TextOpt } from './kit'
import type { CoverImageLayer, CoverShapeLayer } from '../coverDraw'

/** 横版参考卡的高（单位） */
export const WIDE = 56.25
export const n2 = (v: number): string => String(Math.round(v * 100) / 100)
export type Pt = [number, number]

/** 一层片段的画布：w / h = 格子原来的大小（单位），top / bottom = 拉长后上下多出来的单位（片段可以往外画） */
export type Cv = { w: number; h: number; top: number; bottom: number }
export type Part = string | ((c: Cv) => string) | Scene | { full: Scene }

const SVG_PREFIX = 'data:image/svg+xml;charset=utf-8,'

function sceneInner(s: Scene, W: number, H: number, k: number): { defs: string; body: string } {
  const svg = decodeURIComponent(scene(s, Math.max(8, Math.round(W)), Math.max(8, Math.round(H))).slice(SVG_PREFIX.length)).replace(/(id="|url\(#|href="#)/g, `$1p${k}`)
  const m = /<defs>([\s\S]*)<\/defs>([\s\S]*)<\/svg>$/.exec(svg)
  return { defs: m?.[1] ?? '', body: m?.[2] ?? '' }
}

/**
 * 叠层占位插画（data URL）：W × H 是出图像素，w × h 是格子原来的大小（单位），
 * edge = 多出来的高度放哪头（'top' 全放上面、'bottom' 全放下面、'both' 两头各一半）
 */
export function art(parts: Part[], W: number, H: number, w: number, h: number, edge: 'top' | 'bottom' | 'both' = 'both'): string {
  const u = W / w
  const extra = Math.max(0, H / u - h)
  const top = edge === 'top' ? extra : edge === 'bottom' ? 0 : extra / 2
  const c: Cv = { w, h, top, bottom: extra - top }
  const oy = top * u
  const defs: string[] = []
  const body: string[] = []
  parts.forEach((p, k) => {
    if (typeof p === 'string' || typeof p === 'function') {
      const frag = (typeof p === 'string' ? p : p(c)).replace(/(id="|url\(#|href="#)/g, `$1q${k}`)
      body.push(`<g transform="translate(0 ${n2(oy)}) scale(${Math.round(u * 10000) / 10000})">${frag}</g>`)
      return
    }
    if ('full' in p) {
      const s = sceneInner(p.full, W, H, k)
      defs.push(s.defs)
      body.push(s.body)
      return
    }
    const s = sceneInner(p, W, h * u, k)
    defs.push(s.defs)
    body.push(`<g transform="translate(0 ${n2(oy)})">${s.body}</g>`)
  })
  return svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(W)}" height="${Math.round(H)}" viewBox="0 0 ${Math.round(W)} ${Math.round(H)}"><defs>${defs.join('')}</defs>${body.join('')}</svg>`)
}

/** 框原来多高（单位） */
const boxH = (o: BoxOpt): number => (o.y2 !== undefined ? o.y2 - o.y : (o.h ?? o.w))

/** 横版参考里的框贴着哪条边（拉长时多出来的高度放哪头） */
function edgeOf(b: Board, o: BoxOpt): 'top' | 'bottom' | 'both' {
  if (b.mid === undefined || o.keep) return 'both'
  const t = Math.abs(o.y) <= 0.01
  const bt = Math.abs(o.y + boxH(o) - b.ref) <= 0.01
  return t && !bt ? 'top' : bt && !t ? 'bottom' : 'both'
}

/** 满版底图（makeSpec 的 photo）：按参考单位画，换比例时整张参考居中、上下按 { full } 的底色铺满 */
export function bgArt(b: Board, parts: Part[]): string {
  const W = Math.round((1080 * 100) / b.short)
  const H = Math.round((1080 * b.H) / b.short)
  return art(parts, W, H, 100, b.ref)
}

export type CellOpt = Omit<PhotoOpt, keyof BoxOpt>

/** 一格照片（换图格）：占位插画按格子局部单位画 */
export function cellArt(b: Board, name: string, box: BoxOpt, parts: Part[], o: CellOpt = {}): CoverImageLayer {
  const [W, H] = slotPx(b, box)
  return photo(b, art(parts, W, H, box.w, boxH(box), edgeOf(b, box)), { name, ...box, ...o })
}

/** 拼贴里的一格照片（名字「照片 n」）：墙面 / 天空渐变 + 一团光 + 片段 + 可选的人 */
export function shot(b: Board, n: number, box: BoxOpt, sky: string[], o: { fig?: Figure | Figure[]; frag?: string; scene?: Scene; things?: Thing[] } = {}): CoverImageLayer {
  const h = boxH(box)
  const parts: Part[] = [{ full: { sky } }, glowAt('g', box.w * 0.7, h * 0.25, box.w * 0.35, h * 0.3, '#ffffff', 0.35, 3) + (o.frag ?? '')]
  if (o.scene) parts.push(o.scene)
  if (o.fig || o.things) parts.push({ sky: [], figures: o.fig ? (Array.isArray(o.fig) ? o.fig : [o.fig]) : [], things: o.things })
  return cellArt(b, `照片 ${n}`, box, parts)
}

/** 抠图格：透明底的人 / 物件（名字带「人像」按人像抠，带「产品 / 物件 / 美食」按主体抠） */
export function cutArt(b: Board, name: string, box: BoxOpt, parts: Part[], o: CellOpt = {}): CoverImageLayer {
  return cellArt(b, name, box, parts, o)
}

/** 装饰图（不算换图格、默认锁定）：压在照片上的取景界面、马赛克这类小图形 */
export function decoArt(b: Board, name: string, box: BoxOpt, parts: Part[], o: CellOpt = {}): CoverImageLayer {
  const [W, H] = slotPx(b, box)
  return photo(b, art(parts, W, H, box.w, boxH(box), edgeOf(b, box)), { name, ...box, deco: true, locked: true, ...o })
}

/**
 * 人像抠图格：fig 的 x / y / h 是格子原来那块的比例（y = 底边，半身像的身子往下一直画到画外）。
 * n 给了就是「人像 2」
 */
export function who(b: Board, box: BoxOpt, fig: Figure | Figure[], o: CellOpt & { n?: number; things?: Thing[] } = {}): CoverImageLayer {
  const { n, things, ...rest } = o
  return cutArt(b, `人像${n !== undefined ? ` ${n}` : ''}（换图后点「抠图」）`, box, [{ sky: [], figures: Array.isArray(fig) ? fig : [fig], things }], rest)
}

/** 产品抠图格（按主体抠）：label 默认「产品」 */
export function goods(b: Board, box: BoxOpt, parts: Part[], o: CellOpt & { n?: number; label?: string } = {}): CoverImageLayer {
  const { n, label, ...rest } = o
  return cutArt(b, `${label ?? '产品'}${n !== undefined ? ` ${n}` : ''}（换图后点「抠图」）`, box, parts, rest)
}

// ---------------------------------------------------------------------------
// 片段里常用的几笔（局部单位）
// ---------------------------------------------------------------------------

export const rr = (x: number, y: number, w: number, h: number, r: number, fill: string, extra = ''): string =>
  `<rect x="${n2(x)}" y="${n2(y)}" width="${n2(w)}" height="${n2(h)}" rx="${n2(r)}" fill="${fill}" ${extra}/>`
export const circ = (cx: number, cy: number, r: number, fill: string, extra = ''): string => `<circle cx="${n2(cx)}" cy="${n2(cy)}" r="${n2(r)}" fill="${fill}" ${extra}/>`
export const blurF = (id: string, sd: number): string =>
  `<defs><filter id="${id}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${n2(sd)}"/></filter></defs>`
/** 线性渐变（物体包围盒比例：默认从上到下） */
export const linG = (id: string, colors: string[], x2 = 0, y2 = 1): string =>
  `<defs><linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}">${colors.map((c, i) => `<stop offset="${n2(colors.length > 1 ? i / (colors.length - 1) : 0)}" stop-color="${c}"/>`).join('')}</linearGradient></defs>`
/** 糊开的一团光（局部单位） */
export const glowAt = (id: string, cx: number, cy: number, rx: number, ry: number, color: string, op = 1, sd = 4): string =>
  `${blurF(id, sd)}<ellipse cx="${n2(cx)}" cy="${n2(cy)}" rx="${n2(rx)}" ry="${n2(ry)}" fill="${color}" opacity="${n2(op)}" filter="url(#${id})"/>`
/** 一个图标画进片段里（icons.ts 的路径，视框 100）：中心 (cx, cy)、边长 s */
export function glyph(name: IconName, cx: number, cy: number, s: number, color: string, sw = 6.5): string {
  const def = ICONS[name]
  const k = s / 100
  const rule = 'rule' in def ? def.rule : undefined
  const paint = def.mode === 'fill' ? `fill="${color}"${rule ? ` fill-rule="${rule}"` : ''}` : `fill="none" stroke="${color}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"`
  return `<path d="${def.d}" ${paint} transform="translate(${n2(cx - s / 2)} ${n2(cy - s / 2)}) scale(${Math.round(k * 10000) / 10000})"/>`
}

/** 同一个种子出同一串 0..1 的数 */
export function rnd(seed: number): () => number {
  let a = (Math.floor(seed * 7907) ^ 0x3a9e1b) >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** 一排书（书架上的一层）：x0..x1、书脚 y、最高 h */
export function booksRow(seed: number, x0: number, x1: number, y: number, h: number, colors: string[]): string {
  const r = rnd(seed)
  let x = x0
  let out = ''
  while (x < x1) {
    const w = 0.5 + r() * 1.1
    const bh = h * (0.62 + r() * 0.38)
    const c = colors[Math.floor(r() * colors.length)] ?? colors[0] ?? '#888'
    if (r() < 0.12) x += 0.6 + r() * 1.5
    else out += rr(x, y - bh, Math.min(w, x1 - x), bh, 0.08, c)
    x += w + 0.08
  }
  return out
}

/** 书架：几层隔板 + 每层一排书（rows = 每层书脚的 y） */
export function shelf(seed: number, x0: number, x1: number, rows: number[], h: number, board: string, colors: string[]): string {
  return rows.map((y, i) => `${rr(x0 - 0.5, y, x1 - x0 + 1, 0.7, 0, board)}${booksRow(seed + i * 7, x0, x1, y, h, colors)}`).join('')
}

/**
 * 剪辑软件界面（局部单位，画在 x, y, w, h 的屏幕里）：左上素材格、正中预览窗（里面一个半身剪影）、右边一列菜单、底下几条时间线。
 * dark = 深色界面；clips = 时间线片段的颜色
 */
export function editorUi(seed: number, x: number, y: number, w: number, h: number, o: { dark?: boolean; clips?: string[]; wave?: string } = {}): string {
  const r = rnd(seed)
  const dark = o.dark ?? true
  const bg = dark ? '#15161b' : '#f3f3f6'
  const panel = dark ? '#22232b' : '#ffffff'
  const line = dark ? '#3a3c48' : '#d9dbe3'
  const clips = o.clips ?? ['#5b8cff', '#a66bff', '#ff6fb1', '#4fd3c4']
  let s = rr(x, y, w, h, Math.min(w, h) * 0.02, bg)
  // 顶栏
  s += rr(x, y, w, h * 0.06, 0, panel)
  // 素材格
  const gx = x + w * 0.03
  const gy = y + h * 0.1
  const cw = w * 0.075
  for (let i = 0; i < 3; i += 1)
    for (let j = 0; j < 3; j += 1) s += rr(gx + j * cw * 1.12, gy + i * cw * 0.72, cw, cw * 0.6, 0.2, ['#6c7a8c', '#8a6f5c', '#56708a', '#7d8f70'][Math.floor(r() * 4)] ?? '#6c7a8c')
  // 预览窗
  const vx = x + w * 0.34
  const vy = y + h * 0.09
  const vw = w * 0.36
  const vh = h * 0.42
  s += rr(vx, vy, vw, vh, 0.3, dark ? '#2c3340' : '#c9ced8')
  s += `<path d="M${n2(vx + vw * 0.3)} ${n2(vy + vh)}C${n2(vx + vw * 0.32)} ${n2(vy + vh * 0.72)} ${n2(vx + vw * 0.4)} ${n2(vy + vh * 0.66)} ${n2(vx + vw * 0.5)} ${n2(vy + vh * 0.66)}C${n2(vx + vw * 0.6)} ${n2(vy + vh * 0.66)} ${n2(vx + vw * 0.68)} ${n2(vy + vh * 0.72)} ${n2(vx + vw * 0.7)} ${n2(vy + vh)}Z" fill="#7a5a4a"/>`
  s += `<ellipse cx="${n2(vx + vw * 0.5)}" cy="${n2(vy + vh * 0.42)}" rx="${n2(vw * 0.08)}" ry="${n2(vh * 0.17)}" fill="#c99a7c"/>`
  // 右边菜单
  for (let i = 0; i < 8; i += 1) s += rr(x + w * 0.8, y + h * (0.11 + i * 0.055), w * (0.08 + r() * 0.08), h * 0.018, 0.1, line)
  // 时间线
  const ty = y + h * 0.58
  s += rr(x, ty - h * 0.02, w, 0.08, 0, line)
  for (let k = 0; k < 4; k += 1) {
    let cx = x + w * (0.02 + r() * 0.05)
    const row = ty + k * h * 0.085
    while (cx < x + w * 0.96) {
      const cw2 = w * (0.06 + r() * 0.16)
      s += rr(cx, row, Math.min(cw2, x + w * 0.97 - cx), h * 0.06, 0.25, clips[(k + Math.floor(r() * 2)) % clips.length] ?? '#5b8cff', 'opacity="0.92"')
      cx += cw2 + w * (0.005 + r() * 0.03)
    }
  }
  // 波形
  const wy = ty + h * 0.36
  let d = ''
  for (let i = 0; i < 90; i += 1) {
    const px = x + w * 0.02 + (w * 0.95 * i) / 90
    const a = h * (0.01 + 0.045 * r()) * (0.4 + 0.6 * Math.abs(Math.sin(i / 7)))
    d += `M${n2(px)} ${n2(wy - a)}V${n2(wy + a)}`
  }
  s += `<path d="${d}" stroke="${o.wave ?? '#3fd68a'}" stroke-width="${n2(w * 0.004)}"/>`
  // 播放头
  s += rr(x + w * 0.46, ty - h * 0.04, w * 0.004, h * 0.42, 0, '#ff4d4d')
  return s
}

/** 笔记本电脑（正面）：屏幕 x, y, w, h（单位），bezel 边框宽，底下一条机身；screen = 屏幕里的内容片段 */
export function laptop(x: number, y: number, w: number, h: number, screen: string, o: { bezel?: number; body?: string; base?: string } = {}): string {
  const bz = o.bezel ?? w * 0.018
  const body = o.body ?? '#1b1c21'
  const base = o.base ?? '#2a2b31'
  return (
    rr(x - bz, y - bz, w + bz * 2, h + bz * 2.6, bz * 1.2, body) +
    screen +
    `<path d="M${n2(x - bz * 4)} ${n2(y + h + bz * 1.6)}H${n2(x + w + bz * 4)}L${n2(x + w + bz * 6)} ${n2(y + h + bz * 3.4)}H${n2(x - bz * 6)}Z" fill="${base}"/>`
  )
}

/** 手机取景界面（横放，画在屏幕 x, y, w, h 里）：左右两列小图标、顶上时间码、右边红色录制键 */
export function cameraUi(x: number, y: number, w: number, h: number): string {
  let s = ''
  for (let i = 0; i < 5; i += 1) s += circ(x + w * 0.04, y + h * (0.18 + i * 0.16), h * 0.035, 'none', `stroke="#ffffff" stroke-width="${n2(h * 0.012)}" opacity="0.85"`)
  for (let i = 0; i < 4; i += 1) s += rr(x + w * 0.93, y + h * (0.12 + i * 0.2), w * 0.012, h * 0.11, 0.1, '#ffffff', 'opacity="0.7"')
  s += rr(x + w * 0.42, y + h * 0.035, w * 0.16, h * 0.08, h * 0.02, '#000000', 'opacity="0.35"')
  s += circ(x + w * 0.88, y + h * 0.55, h * 0.1, 'none', `stroke="#ffffff" stroke-width="${n2(h * 0.015)}"`)
  s += circ(x + w * 0.88, y + h * 0.55, h * 0.08, '#ff5a2a')
  return s
}

// ---------------------------------------------------------------------------
// 字
// ---------------------------------------------------------------------------

/**
 * 一组字的样式（展开进 text() 的参数）：照原样推断类型，里面写了的 color / size 展开后还是必填的
 * （写成 Partial<TextOpt> 的话展开后都变成可选，text() 收不下）
 */
export function style<T extends Partial<TextOpt>>(o: T): T {
  return o
}

/** YouTube 大字：白色思源黑体 900 + 深色描边 + 往下的投影 */
export const BIG = style({ font: 'sans', weight: 900, color: '#ffffff', stroke: '#141414', sw: 0.45, shadow: 1.4, shadowColor: 'rgba(0,0,0,0.6)', sy: 0.5 })
/** 只有投影的白字（压在照片上） */
export const SOFT = style({ font: 'sans', weight: 900, color: '#ffffff', shadow: 1.2, shadowColor: 'rgba(0,0,0,0.55)', sy: 0.3 })

// ---------------------------------------------------------------------------
// 图标格（应用图标、工具 logo 的位置：换成自己的图标）
// ---------------------------------------------------------------------------

/**
 * 一格「图标」：占位是一块渐变方块 + 一个通用图形（不画任何品牌的 logo），模板填空里换成自己的图标。
 * r = 圆角（单位），c = 方块的上下两色，g = 图形和颜色
 */
export function tile(b: Board, n: number, box: BoxOpt, c: [string, string], g: { icon: IconName; color: string; s?: number }, o: CellOpt = {}): CoverImageLayer {
  const h = boxH(box)
  const frag = `${linG('t', c, 0.4, 1)}${rr(-5, -5, box.w + 10, h + 10, 0, 'url(#t)')}${glyph(g.icon, box.w / 2, h / 2, Math.min(box.w, h) * (g.s ?? 0.56), g.color)}`
  return cellArt(b, `图标 ${n}（换成自己的图标）`, { ...box, keep: true }, [frag], { r: Math.min(box.w, h) * 0.22, ...o })
}

/** 手绘箭头（fullPath，版面单位）：从 a 经 c 弯到 z 的一笔 + 末端两撇。返回线和箭头两层 */
export function curveArrow(b: Board, a: Pt, c: Pt, z: Pt, o: { color: string; sw: number; head?: number; name?: string; shadow?: number }): CoverShapeLayer {
  const head = o.head ?? o.sw * 4
  const ang = Math.atan2(z[1] - c[1], z[0] - c[0])
  const p1: Pt = [z[0] - Math.cos(ang - 0.5) * head, z[1] - Math.sin(ang - 0.5) * head]
  const p2: Pt = [z[0] - Math.cos(ang + 0.5) * head, z[1] - Math.sin(ang + 0.5) * head]
  // fullPath 在横版放进更高的版面时自己把路径框挪到参考那一块，这里照参考坐标写
  const P = (p: Pt): string => `${n2(p[0])} ${n2(p[1])}`
  const d = `M${P(a)}Q${P(c)} ${P(z)}M${P(p1)}L${P(z)}L${P(p2)}`
  return fullPath(b, d, { name: o.name ?? '箭头', stroke: o.color, sw: o.sw, shadow: o.shadow, shadowColor: 'rgba(0,0,0,0.45)', locked: false })
}
