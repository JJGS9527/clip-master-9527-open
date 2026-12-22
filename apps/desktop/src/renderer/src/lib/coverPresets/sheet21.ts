/**
 * 封面预设 · 第五批 · 品牌广告风六款（横版 16:9，参考「排版参考1/封面」FrdKm 合集）：
 * 新品隆重上市（黑底聚光 + 抠图金表）、业务增长（海军蓝 + 柱状图 + 抠图西装女士）、创新科技 2026（青黑科技底 + 发光平台上的抠图手机）、
 * 逃离日常（日落海滩满版照片 + 草帽白裙背影）、大师课系列（米白 / 墨绿斜切 + 抠图眼镜男士 + 证书徽章）、焕亮好肌肤（粉米色满版面部特写 + 抠图精华瓶）。
 *
 * 每款都是：左上小 logo + 「YOUR BRAND」品牌字，中文衬线（或粗黑体）大字两行，细线 / 小菱形，字距拉开的小字，英文原标题留作小字点缀。
 * 合集卡片约 5:4，这里按 16:9 重排（上下收紧、字块略缩，左右照原位置）；卡片下面的金色类目标签是合集展示用的，不做。
 * 抠图格：01 的腕表、03 的手机、06 的精华瓶是「产品」（按主体抠），02、05 的人按人像抠，换图后点「抠图」；
 * 04 的人、06 的面部特写画在满版底图里，整张换成自己的照片（06 左边压了一层粉米色渐变，换了照片字照样看得清）。
 */
import { scene, svgUrl, type Figure, type Scene } from './art'
import { item, person, product, type CellOpt } from './batch5'
import {
  boardPx,
  ellipse,
  full,
  fullPath,
  gridDotsD,
  icon,
  line,
  makeSpec,
  path,
  photo,
  rand,
  rect,
  slotPx,
  text,
  type Board,
  type BoxOpt,
  type CoverPresetDef,
  type TextOpt
} from './kit'
import type { CoverImageLayer, CoverShapeLayer, CoverTextLayer } from '../coverDraw'

const WIDE = 56.25
const n2 = (v: number): string => String(Math.round(v * 100) / 100)
const BRAND = 'YOUR BRAND'

type Pt = [number, number]

// ---------------------------------------------------------------------------
// 字：品牌字、字距拉开的小字、细线 + 小菱形
// ---------------------------------------------------------------------------

/** 品牌字：logo 右边一行字距略开的小字 */
function brand(b: Board, o: { x: number; y: number; color: string; fitW?: number }): CoverTextLayer {
  return text(b, BRAND, { name: '品牌名', x: o.x, y: o.y, pin: 'left', size: 2.4, fitW: o.fitW ?? 15.5, ls: 0.16, weight: 500, color: o.color })
}

/** 字距拉开的小字（副标题、按钮字、英文点缀），默认钉左 */
function small(b: Board, t: string, o: Partial<TextOpt> & { x: number; y: number; color: string }): CoverTextLayer {
  return text(b, t, { name: '小字', pin: 'left', size: 2.4, ls: 0.8, weight: 500, ...o })
}

/** 分隔线：x0 → x1 一道细线，at 处断开放一颗小菱形 */
function divider(b: Board, o: { x0: number; x1: number; at: number; y: number; color: string; dia?: string; sw?: number }): CoverShapeLayer[] {
  const d = 0.8
  const sw = o.sw ?? 0.14
  return [
    line(b, { name: '分隔线（左）', x1: o.x0, y1: o.y, x2: o.at - d - 0.7, y2: o.y, color: o.color, sw }),
    path(b, 'M50 0L100 50L50 100L0 50Z', { name: '小菱形', x: o.at - d, y: o.y - d, w: d * 2, h: d * 2, vb: [100, 100], fill: o.dia ?? o.color, locked: true }),
    line(b, { name: '分隔线（右）', x1: o.at + d + 0.7, y1: o.y, x2: o.x1, y2: o.y, color: o.color, sw })
  ]
}

// ---------------------------------------------------------------------------
// 占位插画：scene() 和自己拼的 SVG 片段叠成一张
// ---------------------------------------------------------------------------

/** 一层插画：Scene 走 art.ts 的 scene()；字符串是直接拼的 SVG 片段（像素坐标） */
type Part = Scene | string

const SVG_PREFIX = 'data:image/svg+xml;charset=utf-8,'

const svgOf = (W: number, H: number, inner: string): string =>
  svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${inner}</svg>`)

/** 几层叠成一张占位图：每层 scene 的 id 加上层号前缀（各层的渐变、滤镜 id 会重名） */
function compose(parts: Part[], W: number, H: number): string {
  const defs: string[] = []
  const body: string[] = []
  parts.forEach((p, k) => {
    if (typeof p === 'string') {
      body.push(p)
      return
    }
    const svg = decodeURIComponent(scene(p, W, H).slice(SVG_PREFIX.length)).replace(/(id="|url\(#|href="#)/g, `$1q${k}`)
    const m = /<defs>([\s\S]*)<\/defs>([\s\S]*)<\/svg>$/.exec(svg)
    defs.push(m?.[1] ?? '')
    body.push(m?.[2] ?? '')
  })
  return svgOf(W, H, `<defs>${defs.join('')}</defs>${body.join('')}`)
}

/**
 * 满版插画的坐标换算：按参考卡单位（宽 100、高 56.25）画，u = 每单位多少像素，
 * oy = 更高的版面里参考卡往下平移了多少单位（16:9 是 0，上下多出来的地方天空 / 地面接着铺）
 */
type Map = {
  u: number
  oy: number
  W: number
  H: number
  X: (x: number) => string
  Y: (y: number) => string
  L: (v: number) => string
  /** scene() 用的画面比例 */
  fy: (y: number) => number
  fh: (h: number) => number
}

function mapOf(W: number, H: number): Map {
  const u = W / 100
  const oy = (H / u - WIDE) / 2
  return {
    u,
    oy,
    W,
    H,
    X: (x) => n2(x * u),
    Y: (y) => n2((y + oy) * u),
    L: (v) => n2(v * u),
    fy: (y) => ((y + oy) * u) / H,
    fh: (h) => (h * u) / H
  }
}

/** 参考卡单位写的路径（只用 M / L / C / Q / Z，数字都是 x y 成对）→ 插画像素 */
function pd(m: Map, d: string): string {
  let i = 0
  return d.replace(/-?\d*\.?\d+/g, (v) => (i++ % 2 === 0 ? m.X(Number(v)) : m.Y(Number(v))))
}

const blurDef = (id: string, sd: string): string =>
  `<filter id="${id}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${sd}"/></filter>`

/** 装饰插画（光束、光晕、柱状图）：铺满整张、锁定，不算换图格 */
function decoArt(b: Board, name: string, draw: (m: Map) => string, o: { opacity?: number } = {}): CoverImageLayer {
  const box = { x: 0, y: 0, w: 100, y2: WIDE }
  const [W, H] = slotPx(b, box)
  return photo(b, svgOf(W, H, draw(mapOf(W, H))), { name, ...box, deco: true, locked: true, ...o })
}

/** 满版底图（换图格「底图」） */
function boardArt(b: Board, draw: (m: Map) => Part[]): string {
  const [W, H] = boardPx(b)
  return compose(draw(mapOf(W, H)), W, H)
}

/** 抠图格（占位是透明底的插画，可以带自己拼的 SVG 片段）。名字照 batch5 的规矩起 */
function cutoutArt(b: Board, name: string, box: BoxOpt, draw: (W: number, H: number) => Part[], o: CellOpt = {}): CoverImageLayer {
  const [W, H] = slotPx(b, box)
  return photo(b, compose(draw(W, H), W, H), { name, ...box, ...o })
}

type Box = { x: number; y: number; w: number; y2: number }

/**
 * 抠图格里的人：cx = 人的中线、y0 = 人物局部坐标 0 那一行、k = 每个局部单位多少参考卡单位。
 * 贴着上 / 下边的格子在更高的版面里拉到版面边上（照 kit 的规矩），这里按拉过的格子算，人照样大小、照样位置
 */
function fig(b: Board, box: Box, g: Omit<Figure, 'x' | 'y' | 'h'> & { cx: number; y0: number; k: number }): Figure {
  const mid = b.mid ?? 0
  const top = box.y <= 0.01 ? 0 : box.y + mid
  const bottom = Math.abs(box.y2 - WIDE) <= 0.01 ? b.H : box.y2 + mid
  const hh = bottom - top
  const { cx, y0, k, ...rest } = g
  return { ...rest, x: (cx - box.x) / box.w, y: (y0 + 100 * k + mid - top) / hh, h: (100 * k) / hh }
}

/** 一根直箭头（fullPath 用，版面单位）：杆从 a 到箭头底，箭头尖在 t */
function arrowD(a: Pt, t: Pt, head: number, half: number): { shaft: string; head: string } {
  const len = Math.hypot(t[0] - a[0], t[1] - a[1])
  const dx = (t[0] - a[0]) / len
  const dy = (t[1] - a[1]) / len
  const cx = t[0] - dx * head
  const cy = t[1] - dy * head
  return {
    shaft: `M${n2(a[0])} ${n2(a[1])}L${n2(cx + dx * 0.3)} ${n2(cy + dy * 0.3)}`,
    head: `M${n2(t[0])} ${n2(t[1])}L${n2(cx - dy * half)} ${n2(cy + dx * half)}L${n2(cx + dy * half)} ${n2(cy - dx * half)}Z`
  }
}

/** 圆弧（fullPath 用，版面单位）：圆心 (cx, cy)、半径 r，从 a0 度画到 a1 度（0 = 右，顺时针） */
function arcD(cx: number, cy: number, r: number, a0: number, a1: number): string {
  const p = (a: number): string => `${n2(cx + Math.cos((a * Math.PI) / 180) * r)} ${n2(cy + Math.sin((a * Math.PI) / 180) * r)}`
  return `M${p(a0)}A${n2(r)} ${n2(r)} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${p(a1)}`
}

// ---------------------------------------------------------------------------
// 01 新品隆重上市：黑底，一束暖光从上面斜照下来，右边一块金色腕表（抠图产品，带落影）；
// 左上金色皇冠 + 品牌字，白色衬线大字两行（第一行后面跟一行字距拉开的英文原标题），金色细线 + 小菱形、字距拉开的小字，
// 左下金色「立即探索」+ 一截短下划线；右上、左下、右下几道金色细斜线
// ---------------------------------------------------------------------------

/** 聚光：上面一团暖光、往右下斜着散开的一束光，表下面地上一抹反光 */
function spotlight(m: Map): string {
  const top = -m.oy - 1
  return (
    `<defs><linearGradient id="u1b" gradientUnits="userSpaceOnUse" x1="0" y1="${m.Y(top)}" x2="0" y2="${m.Y(54)}">` +
    `<stop offset="0" stop-color="#ffd99c" stop-opacity="0.62"/><stop offset="0.5" stop-color="#e6ae6a" stop-opacity="0.16"/><stop offset="1" stop-color="#e6ae6a" stop-opacity="0"/></linearGradient>` +
    `${blurDef('u1f', m.L(1.6))}${blurDef('u1g', m.L(3.2))}</defs>` +
    `<path d="${pd(m, `M37 ${top}L51 ${top}L94 56L62 56Z`)}" fill="url(#u1b)" filter="url(#u1f)"/>` +
    `<ellipse cx="${m.X(44.5)}" cy="${m.Y(-0.5)}" rx="${m.L(9)}" ry="${m.L(4.5)}" fill="#ffdca2" opacity="0.6" filter="url(#u1g)"/>` +
    `<ellipse cx="${m.X(76)}" cy="${m.Y(50.5)}" rx="${m.L(22)}" ry="${m.L(3.6)}" fill="#c8964e" opacity="0.4" filter="url(#u1g)"/>`
  )
}

const newCollection: CoverPresetDef = {
  id: 'cv-u01',
  name: '新品隆重上市',
  style: '黑金聚光 · 抠图腕表',
  tags: ['lux', 'wide'],
  wide: true,
  build: (b) => {
    const gold = '#d4b06a'
    return makeSpec(b, {
      bg: '#010202',
      layers: [
        full(b, { name: '底色', fill: '#0b0a08', fill2: '#000000', radial: true }),
        decoArt(b, '聚光', spotlight),
        fullPath(b, 'M84.5 0L100 10.8M90 0L100 7M27 56.25L41.5 45.6M32.5 56.25L45 47.1M87 56.25L100 46.7', {
          name: '金色斜线',
          stroke: gold,
          sw: 0.14,
          opacity: 0.85
        }),
        ellipse(b, { name: '落地暗影', x: 64, y: 48.4, w: 26, h: 4, fill: 'rgba(0,0,0,0.85)', fill2: 'rgba(0,0,0,0)', radial: true }),
        product(b, { x: 61.5, y: 5, w: 32, h: 45, rot: 8 }, item('watch', '#d6aa4c', '#22201d', '#0c0c0e'), { shadow: 2.4 }),
        icon(b, 'crown', { name: '皇冠', cx: 12.6, cy: 4.6, size: 5, color: '#f2d894', color2: '#b8893a', angle: 0 }),
        brand(b, { x: 5, y: 9.4, color: gold }),
        text(b, '新品', { name: '主标题（上）', x: 5, y: 18.6, pin: 'left', size: 9, fitW: 18.5, font: 'serif', weight: 600, color: '#ffffff' }),
        small(b, 'NEW COLLECTION', { name: '英文点缀', x: 26.5, y: 19.6, size: 2.3, font: 'cormorant', ls: 0.55, color: gold }),
        text(b, '隆重上市', { name: '主标题（下）', x: 5, y: 28.6, pin: 'left', size: 9, fitW: 37, font: 'serif', weight: 600, color: '#ffffff' }),
        ...divider(b, { x0: 5, x1: 42, at: 23.5, y: 36.4, color: gold }),
        small(b, '经典永恒 · 优雅新生', { name: '副标题', x: 5, y: 40.6, ls: 0.85, color: '#f2efe8' }),
        small(b, '立即探索  DISCOVER NOW', { name: '按钮字', x: 5, y: 48.6, size: 2.2, ls: 0.3, color: gold }),
        line(b, { name: '下划线', x1: 5, y1: 51.3, x2: 17, y2: 51.3, color: gold, sw: 0.14 })
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 02 业务增长：深海军蓝底，右边一排往右越来越高的蓝灰柱子 + 一根往右上冲的箭头（都在人身后），右侧抠图西装女士半身；
// 左上菱形 logo + 品牌字，白色超粗黑体两行（上大下小）、一道细线、字距拉开的小字，白色细描边方框按钮
// ---------------------------------------------------------------------------

/** 人身后的柱状图（每根上亮下暗）和一团蓝光 */
function bizBars(m: Map): string {
  let bars = ''
  let caps = ''
  for (let i = 0; i < 11; i += 1) {
    const x = 36.5 + i * 5.45
    const top = 46.5 - i * 3.7
    bars += `<rect x="${m.X(x)}" y="${m.Y(top)}" width="${m.L(3.5)}" height="${n2(m.H - (top + m.oy) * m.u)}"/>`
    caps += `<rect x="${m.X(x)}" y="${m.Y(top)}" width="${m.L(3.5)}" height="${m.L(0.3)}"/>`
  }
  return (
    `<defs><linearGradient id="u2g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b9c9df" stop-opacity="0.55"/><stop offset="1" stop-color="#b9c9df" stop-opacity="0.03"/></linearGradient>` +
    `${blurDef('u2b', m.L(6))}</defs>` +
    `<ellipse cx="${m.X(76)}" cy="${m.Y(20)}" rx="${m.L(28)}" ry="${m.L(24)}" fill="#2b4c7c" opacity="0.4" filter="url(#u2b)"/>` +
    `<g fill="url(#u2g)">${bars}</g><g fill="#d6e0ec" opacity="0.5">${caps}</g>`
  )
}

const scaleBusiness: CoverPresetDef = {
  id: 'cv-u02',
  name: '业务增长实战方法论',
  style: '海军蓝 · 抠图职业照',
  tags: ['know', 'lux', 'wide'],
  wide: true,
  build: (b) => {
    const box = { x: 50, y: 0, w: 50, y2: WIDE }
    const arrow = arrowD([38, 45.5], [96, 4.3], 4.2, 2.3)
    return makeSpec(b, {
      bg: '#020d1c',
      layers: [
        full(b, { name: '底色', fill: '#020c1b', fill2: '#0e223d', angle: 90 }),
        decoArt(b, '柱状图', bizBars),
        fullPath(b, arrow.shaft, { name: '上涨箭头', stroke: '#b4c2d4', sw: 0.9, opacity: 0.8 }),
        fullPath(b, arrow.head, { name: '箭头尖', fill: '#c4d0de', opacity: 0.9 }),
        person(b, box, fig(b, box, { kind: 'bust', cx: 75.5, y0: 3.5 - 10 * 0.4, k: 0.4, tone: ['#5a3c2e', '#0e1830'], rim: 'rgba(150,180,225,0.55)' })),
        path(b, 'M50 2L98 50L50 98L2 50Z M50 24L76 50L50 76L24 50Z M50 38L62 50L50 62L38 50Z', {
          name: 'logo',
          x: 5,
          y: 2.9,
          w: 4.6,
          h: 4.6,
          vb: [100, 100],
          rule: 'evenodd',
          fill: '#ffffff',
          locked: true
        }),
        brand(b, { x: 11.6, y: 5.2, color: '#ffffff' }),
        text(b, '业务增长', { name: '主标题（上）', x: 5, y: 15.4, pin: 'left', size: 10, fitW: 41, weight: 900, color: '#ffffff' }),
        text(b, '实战方法论', { name: '主标题（下）', x: 5, y: 26.4, pin: 'left', size: 7.5, fitW: 37.5, weight: 900, color: '#ffffff' }),
        line(b, { name: '细线', x1: 5, y1: 33.4, x2: 48, y2: 33.4, color: 'rgba(255,255,255,0.42)', sw: 0.16 }),
        small(b, '策略 · 增长 · 成就', { name: '副标题', x: 5, y: 37.8, ls: 1, color: '#f2f4f8' }),
        rect(b, { name: '按钮框', x: 5, y: 43.2, w: 20, h: 6, stroke: 'rgba(255,255,255,0.9)', sw: 0.16 }),
        text(b, '立即观看', { name: '按钮字', x: 15, y: 46.2, size: 2.3, ls: 0.35, weight: 500, color: '#ffffff' })
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 03 创新科技 2026：近黑的青黑底，右上几圈同心弧线，右边一部往右倾斜的发光手机（抠图产品）立在一块发光的青色平台上；
// 左上青色 logo + 品牌字，白色超粗黑体 + 青色超大「2026」，一道青线、青色小字，左下一小块点阵
// ---------------------------------------------------------------------------

/** 手机正面（屏幕朝外）：金属边框、黑屏、屏幕中间一圈发光的青色圆环 */
function phoneSvg(W: number, H: number): string {
  const r = W * 0.16
  return (
    `<defs><linearGradient id="u3f" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#d8e0e6"/><stop offset="0.35" stop-color="#5e6870"/><stop offset="0.7" stop-color="#232a30"/><stop offset="1" stop-color="#8e9aa2"/></linearGradient>` +
    `<linearGradient id="u3s" x1="0" y1="0" x2="0.5" y2="1"><stop offset="0" stop-color="#0d2630"/><stop offset="1" stop-color="#010507"/></linearGradient>` +
    `${blurDef('u3g', n2(W * 0.04))}<clipPath id="u3c"><rect x="${n2(W * 0.065)}" y="${n2(H * 0.03)}" width="${n2(W * 0.87)}" height="${n2(H * 0.94)}" rx="${n2(r * 0.8)}"/></clipPath></defs>` +
    `<rect x="${n2(W * 0.975)}" y="${n2(H * 0.22)}" width="${n2(W * 0.02)}" height="${n2(H * 0.08)}" rx="${n2(W * 0.01)}" fill="#7a868e"/>` +
    `<rect x="${n2(W * 0.02)}" y="${n2(H * 0.008)}" width="${n2(W * 0.96)}" height="${n2(H * 0.984)}" rx="${n2(r)}" fill="url(#u3f)" stroke="#5ae6f8" stroke-opacity="0.55" stroke-width="${n2(W * 0.008)}"/>` +
    `<rect x="${n2(W * 0.065)}" y="${n2(H * 0.03)}" width="${n2(W * 0.87)}" height="${n2(H * 0.94)}" rx="${n2(r * 0.8)}" fill="url(#u3s)"/>` +
    `<g clip-path="url(#u3c)"><circle cx="${n2(W * 0.5)}" cy="${n2(H * 0.45)}" r="${n2(W * 0.3)}" fill="none" stroke="#2fe2f7" stroke-width="${n2(W * 0.07)}" filter="url(#u3g)" opacity="0.85"/>` +
    `<path d="M${n2(W * 0.8)} 0L${n2(W * 0.2)} ${n2(H)}" stroke="#ffffff" stroke-opacity="0.05" stroke-width="${n2(W * 0.3)}"/></g>` +
    `<circle cx="${n2(W * 0.5)}" cy="${n2(H * 0.45)}" r="${n2(W * 0.3)}" fill="none" stroke="#a6f6ff" stroke-width="${n2(W * 0.014)}"/>` +
    `<circle cx="${n2(W * 0.5)}" cy="${n2(H * 0.45)}" r="${n2(W * 0.2)}" fill="none" stroke="#2fe2f7" stroke-opacity="0.3" stroke-width="${n2(W * 0.007)}"/>` +
    `<rect x="${n2(W * 0.43)}" y="${n2(H * 0.45 - W * 0.07)}" width="${n2(W * 0.14)}" height="${n2(W * 0.14)}" rx="${n2(W * 0.04)}" fill="none" stroke="#8cf0ff" stroke-opacity="0.5" stroke-width="${n2(W * 0.008)}"/>` +
    `<rect x="${n2(W * 0.37)}" y="${n2(H * 0.05)}" width="${n2(W * 0.26)}" height="${n2(H * 0.022)}" rx="${n2(H * 0.011)}" fill="#000000"/>`
  )
}

const innovation: CoverPresetDef = {
  id: 'cv-u03',
  name: '创新科技 2026',
  style: '青色科技 · 抠图手机',
  tags: ['know', 'dark', 'lux', 'wide'],
  wide: true,
  build: (b) => {
    const cyan = '#1ec8de'
    const arcs = [
      arcD(75, 26, 17, 200, 335),
      arcD(75, 26, 23, 185, 300),
      arcD(75, 26, 23, 318, 382),
      arcD(75, 26, 30, 168, 250),
      arcD(75, 26, 30, 275, 350),
      arcD(75, 26, 38, 195, 330),
      arcD(75, 26, 47, 212, 300)
    ].join('')
    const plate = 'M50 46.6L69 37.6L98.5 44.6L78 54Z'
    // 手机格：框按手机竖着放的样子给，整格转 28° 斜靠在平台上
    const phoneBox = { x: 64, y: 4.5, w: 20, h: 42, keep: true }
    const phonePx = slotPx(b, phoneBox)
    return makeSpec(b, {
      bg: '#010407',
      layers: [
        full(b, { name: '底色', fill: '#031117', fill2: '#000204', radial: true }),
        ellipse(b, { name: '青色背光', x: 44, y: -14, w: 70, h: 80, fill: 'rgba(0,90,112,0.38)', fill2: 'rgba(0,90,112,0)', radial: true }),
        fullPath(b, arcs, { name: '同心弧线', stroke: cyan, sw: 0.12, opacity: 0.3 }),
        ellipse(b, { name: '平台光', x: 54, y: 39, w: 42, h: 15, fill: 'rgba(30,200,230,0.32)', fill2: 'rgba(30,200,230,0)', radial: true }),
        fullPath(b, plate, { name: '发光平台', fill: 'rgba(0,60,78,0.45)', stroke: '#3ae6f8', sw: 0.26, shadow: 1.6, shadowColor: cyan, sy: 0 }),
        fullPath(b, 'M53.2 46.7L69.2 39.2L95 45.2L78 53Z', { name: '平台内框', stroke: cyan, sw: 0.1, opacity: 0.5 }),
        ellipse(b, { name: '手机背光', x: 58, y: 2, w: 34, h: 46, fill: 'rgba(30,190,220,0.2)', fill2: 'rgba(30,190,220,0)', radial: true }),
        photo(b, svgOf(...phonePx, phoneSvg(...phonePx)), { name: '产品（换图后点「抠图」）', ...phoneBox, rot: 28, shadow: 2 }),
        path(b, 'M10 10H90V90H10Z M26 74L72 28 M52 28H72V48 M26 46L40 32 M54 74L74 54', {
          name: 'logo',
          x: 5,
          y: 3.1,
          w: 4.2,
          h: 4.2,
          vb: [100, 100],
          stroke: cyan,
          sw: 0.28,
          locked: true
        }),
        brand(b, { x: 11.4, y: 5.2, color: cyan }),
        text(b, '创新科技', { name: '主标题（上）', x: 5, y: 15.4, pin: 'left', size: 10, fitW: 41, weight: 900, color: '#ffffff' }),
        text(b, '2026', { name: '主标题（下）', x: 4.6, y: 27.6, pin: 'left', size: 12, fitW: 33, weight: 900, color: cyan, shadow: 1, shadowColor: 'rgba(30,200,222,0.45)', sy: 0 }),
        small(b, 'INNOVATION\nFUTURE TECH', { name: '英文点缀', x: 40.5, y: 27.8, size: 1.9, ls: 0.5, lh: 1.7, color: 'rgba(255,255,255,0.6)' }),
        line(b, { name: '细线', x1: 5, y1: 36.6, x2: 46, y2: 36.6, color: 'rgba(30,200,222,0.6)', sw: 0.16 }),
        small(b, '未来已来 · 智领新程', { name: '副标题', x: 5, y: 40.6, ls: 0.9, color: cyan }),
        fullPath(b, gridDotsD(5.2, 45.6, 8, 4, 1.9, 0.2), { name: '点阵', fill: cyan, opacity: 0.45 })
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 04 逃离日常：满版日落海滩（海面一道金色反光、右边城市天际线和棕榈树、左下暗色树丛、右下栏杆），
// 右侧戴宽檐草帽的白裙女生背影（画在照片里）；左边压暗，左上太阳线稿 + 品牌字，白色衬线大字两行，
// 细线 + 小菱形、字距拉开的小字，左下定位图标 + 两行小字
// ---------------------------------------------------------------------------

/** 海浪：靠岸几道糊开的白浪 */
function wavesSvg(m: Map): string {
  let d = ''
    ;[35.5, 37.3, 38.8, 40].forEach((y, i) => {
      const x0 = -1
      const x1 = 50 + i * 3
      d += pd(m, `M${x0} ${y}Q${(x0 + x1) / 2} ${y - 0.7} ${x1} ${y + 0.4}`)
    })
  return `<defs>${blurDef('u4w', m.L(0.12))}</defs><path d="${d}" fill="none" stroke="#fff1dc" stroke-opacity="0.6" stroke-width="${m.L(0.22)}" filter="url(#u4w)"/>`
}

/** 沙滩：海面下沿一道往右收的暖色沙地 */
function sandSvg(m: Map): string {
  return (
    `<defs><linearGradient id="u4s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c88e56"/><stop offset="1" stop-color="#6a4428"/></linearGradient></defs>` +
    `<path d="${pd(m, 'M-1 40.6C18 40 40 39.6 64 40.6L64 52L-1 52Z')}" fill="url(#u4s)"/>`
  )
}

/** 左下一片暗色树丛（一团团起伏的剪影） */
function bushesSvg(m: Map): string {
  const r = rand(41)
  const bottom = WIDE + m.oy + 1
  let d = `M-1 ${n2(bottom)}L-1 45`
  let x = -1
  while (x < 62) {
    const w = 2.5 + r() * 4
    const y = 44 + (x / 62) * 5 + (r() - 0.5) * 3
    d += `Q${n2(x + w / 2)} ${n2(y - 2 - r() * 2)} ${n2(x + w)} ${n2(y)}`
    x += w
  }
  d += `L${n2(x)} ${n2(bottom)}Z`
  return `<path d="${pd(m, d)}" fill="#1b120a"/>`
}

/** 右下栏杆：一道往右上斜的扶手 + 一根根栏杆，下面是暗的露台 */
function railingSvg(m: Map): string {
  const y = (x: number): number => 57.5 - (x - 42) * 0.288
  const bottom = WIDE + m.oy + 1
  let bars = ''
  for (let x = 44; x <= 100; x += 2.3) bars += pd(m, `M${n2(x)} ${n2(y(x))}L${n2(x)} ${n2(y(x) + 4.6)}`)
  return (
    `<path d="${pd(m, `M42 ${n2(y(42) + 4.6)}L100 ${n2(y(100) + 4.6)}L100 ${n2(bottom)}L42 ${n2(bottom)}Z`)}" fill="#1e140c"/>` +
    `<path d="${bars}" stroke="#2b1b10" stroke-width="${m.L(0.32)}"/>` +
    `<path d="${pd(m, `M42 ${n2(y(42) + 4.6)}L100 ${n2(y(100) + 4.6)}`)}" stroke="#2b1b10" stroke-width="${m.L(0.4)}"/>` +
    `<path d="${pd(m, `M42 ${n2(y(42))}L100 ${n2(y(100))}`)}" stroke="#2b1b10" stroke-width="${m.L(0.7)}"/>` +
    `<path d="${pd(m, `M42 ${n2(y(42) - 0.3)}L100 ${n2(y(100) - 0.3)}`)}" stroke="#c08450" stroke-opacity="0.55" stroke-width="${m.L(0.14)}"/>`
  )
}

/** 戴宽檐草帽、披长发、穿白色长裙的背影（左边迎着夕阳勾一道暖光） */
function womanSvg(m: Map): string {
  const dress = 'M69 25C70 23.6 73 23 75.6 23C78.2 23 81.4 23.6 82.4 25L84 33.4L81.2 34.2C81.2 36 80.6 37 80.6 38C84 44 88.4 50 91.4 58L61.6 58C64.4 50 67.6 44 71 38C71 37 70.4 36 70.4 34.2L67.6 33.4Z'
  return (
    `<defs><linearGradient id="u4d" x1="0" y1="0" x2="0.3" y2="1"><stop offset="0" stop-color="#f6ede0"/><stop offset="0.6" stop-color="#e2d0b8"/><stop offset="1" stop-color="#b89a7c"/></linearGradient>` +
    `${blurDef('u4r', m.L(0.35))}</defs>` +
    `<path d="${pd(m, 'M68.4 33.6C68.6 37 68.8 41 69.6 45.4L71.2 45.2C70.8 41 70.6 37 70.6 34Z M83.2 33.6C83.4 37 83.6 41 83.4 45L81.8 45C81.6 41 81.4 37 81.2 34Z')}" fill="#b07650"/>` +
    `<path d="${pd(m, dress)}" fill="url(#u4d)"/>` +
    `<path d="${pd(m, 'M73.3 23.3L78 23.3L75.7 30.4Z')}" fill="#b47850"/>` +
    `<path d="${pd(m, 'M72.4 15C71.8 20 72 26 72.8 31.6L78.8 31.6C79.6 26 79.8 20 79.2 15Z')}" fill="#3a2416"/>` +
    `<ellipse cx="${m.X(75.8)}" cy="${m.Y(16.4)}" rx="${m.L(3.3)}" ry="${m.L(3.8)}" fill="#3a2416"/>` +
    `<path d="${pd(m, 'M71.6 15.2C71.6 11.2 73.6 9.8 75.8 9.8C78 9.8 80 11.2 80 15.2Z')}" fill="#e6d3b2"/>` +
    `<path d="${pd(m, 'M71.6 13.6L80 13.6L80 15.2L71.6 15.2Z')}" fill="#1e1612"/>` +
    `<ellipse cx="${m.X(75.8)}" cy="${m.Y(15.5)}" rx="${m.L(9.6)}" ry="${m.L(2.2)}" fill="#efe0c2"/>` +
    `<ellipse cx="${m.X(75.8)}" cy="${m.Y(15.9)}" rx="${m.L(9)}" ry="${m.L(1.5)}" fill="#c9b08a" opacity="0.5"/>` +
    `<path d="${pd(m, 'M68 33.4L69 25C70 23.6 73 23 75.6 23 M70.4 34.2C70.6 36 71 37 71 38C67.6 44 64.4 50 61.6 58')}" fill="none" stroke="#ffd59a" stroke-opacity="0.8" stroke-width="${m.L(0.3)}" filter="url(#u4r)"/>`
  )
}

const escapeInStyle: CoverPresetDef = {
  id: 'cv-u04',
  name: '逃离日常 奔赴海岸',
  style: '日落海滩 · 衬线大字',
  tags: ['travel', 'story', 'lux', 'wide'],
  wide: true,
  build: (b) => {
    const gold = '#f0d29a'
    const sunX = 0.6
    return makeSpec(b, {
      bg: '#6a4630',
      photo: boardArt(b, (m) => [
        {
          sky: ['#4e3828', '#a0683a', '#e8a052', '#f8c070', '#f8c070'],
          glow: [
            { x: sunX, y: m.fy(26), r: 0.36, color: 'rgba(255,212,140,0.85)', sy: 0.5 },
            { x: 0.1, y: m.fy(3), r: 0.35, color: 'rgba(36,24,16,0.5)' }
          ],
          clouds: { color: '#5e3c2a', y: m.fy(7), n: 6, seed: 5, opacity: 0.5, spread: 0.06 },
          sun: { x: sunX, y: m.fy(26.2), r: 0.022, color: '#fff6de', halo: 'rgba(255,232,180,0.6)' },
          skyline: [
            { y: m.fy(28.6), h: m.fh(3), color: '#b8784c', x: [0.54, 0.7], seed: 9 },
            { y: m.fy(28.6), h: m.fh(8), color: '#94603e', x: [0.8, 1.02], seed: 4 }
          ],
          water: { y: m.fy(28.5), top: '#f0b468', bottom: '#7a4c2c', shine: 'rgba(255,240,200,0.9)', sunX }
        },
        wavesSvg(m),
        sandSvg(m),
        {
          sky: [],
          things: [
            { kind: 'palm', x: 0.925, y: m.fy(37), h: m.fh(36), color: '#1c140d', color2: '#22180f', accent: '#1c140d' },
            { kind: 'palm', x: 0.55, y: m.fy(51), h: m.fh(14), color: '#1a110a', color2: '#1e140c', accent: '#1a110a' },
            { kind: 'palm', x: 0.06, y: m.fy(52), h: m.fh(12), color: '#1a110a', color2: '#1e140c', accent: '#1a110a' }
          ]
        },
        bushesSvg(m),
        railingSvg(m),
        womanSvg(m)
      ]),
      layers: [
        rect(b, { name: '左侧压暗', x: 0, y: 0, w: 60, y2: WIDE, fill: 'rgba(34,20,10,0.5)', fill2: 'rgba(34,20,10,0)', angle: 90 }),
        icon(b, 'sun', { name: '太阳 logo', cx: 7.4, cy: 5.4, size: 5.2, color: gold, sw: 0.32 }),
        brand(b, { x: 12.3, y: 5.4, color: '#f6e2b8' }),
        text(b, '逃离日常', { name: '主标题（上）', x: 5, y: 15.6, pin: 'left', size: 9, fitW: 36, font: 'serif', weight: 600, color: '#ffffff', shadow: 0.8, shadowColor: 'rgba(50,24,8,0.45)' }),
        text(b, '奔赴海岸', { name: '主标题（下）', x: 5, y: 26.4, pin: 'left', size: 9, fitW: 36, font: 'serif', weight: 600, color: '#ffffff', shadow: 0.8, shadowColor: 'rgba(50,24,8,0.45)' }),
        ...divider(b, { x0: 5, x1: 41, at: 23, y: 33.8, color: gold }),
        small(b, '奢享旅行 · 珍藏回忆', { name: '副标题', x: 5, y: 37.9, ls: 1.05, color: '#ffffff' }),
        icon(b, 'pin', { name: '定位', cx: 6.6, cy: 48.8, size: 3.8, color: gold, sw: 0.34 }),
        small(b, '探索非凡之旅', { name: '地点（上）', x: 9.6, y: 47.3, size: 2.3, ls: 0.45, color: '#ffffff' }),
        small(b, 'EXPLORE THE EXTRAORDINARY', { name: '地点（下）', x: 9.6, y: 50.4, size: 1.7, ls: 0.3, color: 'rgba(255,255,255,0.85)' })
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 05 大师课系列：左边米白、右边深墨绿，斜着切开；右侧戴眼镜的男士半身（抠图人像），右下压一枚细描边的圆形证书徽章；
// 左上柱子 logo + 品牌字，深墨绿衬线大字两行（第二行后面跟英文原标题），细线 + 小菱形、两行小字，
// 底部一块深墨绿斜切底板上白色小字
// ---------------------------------------------------------------------------

/** 眼镜（人物局部坐标，跟着 bustMale 的脸）：两块圆角镜框 + 鼻梁 + 镜腿 */
const GLASSES =
  '<g fill="none" stroke="#141414" stroke-width="1.5"><rect x="38.4" y="33.4" width="10.2" height="7.6" rx="2.6"/><rect x="51.4" y="33.4" width="10.2" height="7.6" rx="2.6"/>' +
  '<path d="M48.6 36Q50 34.9 51.4 36M38.4 35.4L36.4 34.8M61.6 35.4L63.6 34.8"/></g>'

/** 证书徽章里的奖章：一圈花边 + 中间圆 + 两条飘带 */
function medalD(): string {
  const pts: string[] = []
  for (let i = 0; i < 32; i += 1) {
    const a = (i / 32) * Math.PI * 2
    const rr = i % 2 ? 30 : 34
    pts.push(`${n2(50 + Math.cos(a) * rr)} ${n2(38 + Math.sin(a) * rr)}`)
  }
  return `M${pts.join('L')}Z M50 18A20 20 0 1 1 49.99 18Z M50 26A12 12 0 1 1 49.99 26Z M36 64L26 96L38 89L44 99L50 70Z M64 64L74 96L62 89L56 99L50 70Z`
}

const masterclass: CoverPresetDef = {
  id: 'cv-u05',
  name: '大师课系列',
  style: '墨绿斜切 · 证书徽章',
  tags: ['know', 'lux', 'wide'],
  wide: true,
  build: (b) => {
    const ink = '#15302f'
    const cream = 'rgba(234,228,214,0.88)'
    const box = { x: 46, y: 0, w: 54, y2: WIDE }
    const g = fig(b, box, { kind: 'bustMale', cx: 78, y0: 1.5 - 12 * 0.535, k: 0.535, tone: ['#6e6258', '#07090b'], rim: 'rgba(214,226,226,0.4)' })
    const bc = { x: 85.5, y: 42.6 }
    return makeSpec(b, {
      bg: '#efebe5',
      layers: [
        full(b, { name: '底色', fill: '#f2efea', fill2: '#e7e2da', angle: 0 }),
        path(b, 'M61 0H100V56.25H47Z', { name: '墨绿斜切', x: 0, y: 0, w: 100, y2: WIDE, vb: [100, WIDE], fill: '#0f2a2d', fill2: '#04131a', angle: 90, locked: true }),
        cutoutArt(b, '人像（换图后点「抠图」）', box, (W, H) => {
          const sc = (g.h * H) / 100
          return [
            { sky: [], figures: [g] },
            `<g transform="translate(${n2(g.x * W - 50 * sc)} ${n2(g.y * H - 100 * sc)}) scale(${n2(sc)})">${GLASSES}</g>`
          ]
        }),
        fullPath(b, 'M3.5 46.4H52.6L50.6 52.6H1.5Z', { name: '底板', fill: '#0c2528', stroke: 'rgba(232,226,212,0.3)', sw: 0.12 }),
        small(b, '专家授课 · 实战 · 蜕变', { name: '底板字', x: 6, y: 49.5, size: 2.3, ls: 0.7, color: '#ffffff' }),
        ellipse(b, { name: '徽章', x: bc.x - 9.6, y: bc.y - 9.6, w: 19.2, fill: 'rgba(3,16,19,0.6)', stroke: cream, sw: 0.16 }),
        ellipse(b, { name: '徽章内圈', x: bc.x - 8.7, y: bc.y - 8.7, w: 17.4, stroke: cream, sw: 0.08, opacity: 0.6 }),
        path(b, medalD(), { name: '奖章', x: bc.x - 2.3, y: bc.y - 7.6, w: 4.6, h: 4.6, vb: [100, 100], rule: 'evenodd', fill: '#e8e2d4', locked: true }),
        text(b, '结业证书', { name: '徽章字（上）', x: bc.x, y: bc.y + 0.9, size: 2.4, ls: 0.2, weight: 700, color: '#ffffff' }),
        text(b, 'CERTIFICATE', { name: '徽章字（中）', x: bc.x, y: bc.y + 3.8, size: 1.45, ls: 0.35, weight: 500, color: 'rgba(255,255,255,0.85)' }),
        text(b, '随课附赠', { name: '徽章字（下）', x: bc.x, y: bc.y + 6.2, size: 1.8, ls: 0.2, weight: 400, color: 'rgba(255,255,255,0.85)' }),
        path(b, 'M8 24L50 6L92 24Z M12 28H88V33H12Z M18 37H30V78H18Z M44 37H56V78H44Z M70 37H82V78H70Z M10 82H90V90H10Z', {
          name: 'logo',
          x: 5,
          y: 2.8,
          w: 4.4,
          h: 4.4,
          vb: [100, 100],
          fill: ink,
          locked: true
        }),
        brand(b, { x: 11.4, y: 5.1, color: '#1f3133' }),
        text(b, '大师课', { name: '主标题（上）', x: 5, y: 15.8, pin: 'left', size: 10, fitW: 30.5, font: 'serif', weight: 900, color: ink }),
        text(b, '系列', { name: '主标题（下）', x: 5, y: 26.6, pin: 'left', size: 10, fitW: 20.3, font: 'serif', weight: 900, color: ink }),
        small(b, 'MASTERCLASS SERIES', { name: '英文点缀', x: 27, y: 27.6, size: 1.8, font: 'cormorant', ls: 0.3, color: ink, opacity: 0.8 }),
        ...divider(b, { x0: 5, x1: 25, at: 17.5, y: 33.6, color: '#77746a', dia: '#8b6a3e', sw: 0.12 }),
        small(b, '向顶尖者学习', { name: '副标题（上）', x: 5, y: 37.6, size: 2.3, ls: 0.6, color: '#1f2b2d' }),
        small(b, '成就更好的未来', { name: '副标题（下）', x: 5, y: 41.2, size: 2.3, ls: 0.6, color: '#1f2b2d' })
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 06 焕亮好肌肤：粉米色底，右边一张女生面部特写（满版照片，左边压一层粉米色渐变），右下一瓶精华（抠图产品，带落影）；
// 左上花朵 logo + 品牌字，玫瑰棕衬线大字两行（第一行后面跟英文原标题），细线、字距拉开的小字，左下两行小字
// ---------------------------------------------------------------------------

/**
 * 面部特写占位：脑后一大团深棕头发（左边垂下几缕）、略歪着头的脸（亮面在左上）、脖子和左肩，
 * 只画淡淡的眉毛和嘴唇，看得出「这里是一张脸的大特写」就够了
 */
function faceSvg(m: Map): string {
  const bottom = WIDE + m.oy + 1
  return (
    `<defs><radialGradient id="u6f" cx="0.4" cy="0.38" r="0.7"><stop offset="0" stop-color="#f6d6c2"/><stop offset="0.65" stop-color="#e6ae90"/><stop offset="1" stop-color="#cc8e70"/></radialGradient>` +
    `<linearGradient id="u6n" x1="0" y1="0" x2="1" y2="0.6"><stop offset="0" stop-color="#e6b296"/><stop offset="1" stop-color="#b8795c"/></linearGradient>` +
    `<linearGradient id="u6h" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4a2c1e"/><stop offset="1" stop-color="#26150c"/></linearGradient>` +
    `${blurDef('u6b', m.L(0.5))}${blurDef('u6s', m.L(1.2))}</defs>` +
    `<ellipse cx="${m.X(73)}" cy="${m.Y(15)}" rx="${m.L(21)}" ry="${m.L(21)}" fill="url(#u6h)"/>` +
    `<path d="${pd(m, 'M84 10C92 12 100 16 101 24L101 46C96 44 90 40 87 34Z')}" fill="url(#u6h)"/>` +
    `<path d="${pd(m, `M60 30C60 38 59 43 57 47C50 50 44 53 40 ${n2(bottom)}L101 ${n2(bottom)}L101 50C94 47 86 45 80 43C78 38 77 34 76.5 30Z`)}" fill="url(#u6n)"/>` +
    `<ellipse cx="${m.X(68)}" cy="${m.Y(36)}" rx="${m.L(8)}" ry="${m.L(2.6)}" fill="#a0624a" opacity="0.4" filter="url(#u6s)"/>` +
    `<g transform="rotate(-8 ${m.X(67)} ${m.Y(19.5)})"><ellipse cx="${m.X(67)}" cy="${m.Y(19.5)}" rx="${m.L(11)}" ry="${m.L(15)}" fill="url(#u6f)"/>` +
    `<path d="${pd(m, 'M59.5 13.6Q62.5 12 65.5 13.2M69.5 13.2Q72.5 12 75.5 13.6')}" fill="none" stroke="#4a2c1e" stroke-opacity="0.75" stroke-width="${m.L(0.55)}" stroke-linecap="round" filter="url(#u6b)"/>` +
    `<path d="${pd(m, 'M66.6 16.5Q66 21 64.8 23.2Q66.6 24.2 68.6 23.4')}" fill="none" stroke="#b97a60" stroke-opacity="0.5" stroke-width="${m.L(0.35)}" filter="url(#u6b)"/>` +
    `<path d="${pd(m, 'M63 27.6Q66.8 26.4 70.6 27.6Q66.8 30.6 63 27.6Z')}" fill="#c4675c" opacity="0.8" filter="url(#u6b)"/>` +
    `<ellipse cx="${m.X(61)}" cy="${m.Y(20)}" rx="${m.L(3.4)}" ry="${m.L(2.2)}" fill="#ffffff" opacity="0.35" filter="url(#u6s)"/></g>` +
    `<path d="${pd(m, 'M55.5 17C57 7 65 3 74 3.5C83 4 89 9 90 17C86 10 79 7.5 71 8.5C63 9.5 58.5 13 55.5 17Z')}" fill="url(#u6h)"/>` +
    `<path d="${pd(m, 'M56 10C51.5 18 50.5 28 52.5 36C53 40 51.8 43 50.6 46 M57 14C53.5 22 53 32 54.6 40')}" fill="none" stroke="#3a2216" stroke-width="${m.L(0.7)}" stroke-linecap="round" filter="url(#u6b)"/>`
  )
}

const radiantSkin: CoverPresetDef = {
  id: 'cv-u06',
  name: '焕亮好肌肤',
  style: '粉米面部特写 · 抠图精华',
  tags: ['beauty', 'warm', 'lux', 'wide'],
  wide: true,
  build: (b) => {
    const rose = '#8a5747'
    const brown = '#4b3530'
    const blush = '#eadbd4'
    return makeSpec(b, {
      bg: blush,
      photo: boardArt(b, (m) => [
        {
          sky: ['#ecdcd5', '#e5d0c7', '#d9bfb3'],
          dir: 'h',
          glow: [{ x: 0.72, y: m.fy(18), r: 0.32, color: 'rgba(255,240,232,0.6)' }]
        },
        faceSvg(m)
      ]),
      layers: [
        rect(b, { name: '左侧留白', x: 0, y: 0, w: 30, y2: WIDE, fill: blush, opacity: 0.92 }),
        rect(b, { name: '左侧渐变', x: 30, y: 0, w: 30, y2: WIDE, fill: 'rgba(234,219,212,0.92)', fill2: 'rgba(234,219,212,0)', angle: 90 }),
        product(b, { x: 80.5, y: 26.5, w: 15, h: 28.5 }, item('dropper', '#f3d6c6', '#c88c70', '#faf7f3', 0.98), { shadow: 1.6 }),
        path(b, 'M50 90C30 80 22 60 28 40C40 48 48 64 50 90Z M50 90C70 80 78 60 72 40C60 48 52 64 50 90Z M50 86C40 66 40 40 50 16C60 40 60 66 50 86Z M50 90C30 92 12 82 6 64C22 62 38 72 50 90Z M50 90C70 92 88 82 94 64C78 62 62 72 50 90Z', {
          name: 'logo',
          x: 4.8,
          y: 2.6,
          w: 5,
          h: 5,
          vb: [100, 100],
          stroke: rose,
          sw: 0.2,
          locked: true
        }),
        brand(b, { x: 12, y: 5.2, color: '#5e4038' }),
        text(b, '焕亮', { name: '主标题（上）', x: 5, y: 16, pin: 'left', size: 10, fitW: 20, font: 'serif', weight: 600, color: rose }),
        small(b, 'RADIANT SKIN', { name: '英文点缀', x: 27.5, y: 16.9, size: 2.2, font: 'cormorant', ls: 0.55, color: rose }),
        text(b, '好肌肤', { name: '主标题（下）', x: 5, y: 27, pin: 'left', size: 10, fitW: 30, font: 'serif', weight: 600, color: rose }),
        line(b, { name: '细线', x1: 5, y1: 34.6, x2: 25, y2: 34.6, color: '#a27c6e', sw: 0.14 }),
        small(b, '透亮 · 修护 · 悦己', { name: '副标题', x: 5, y: 38.6, ls: 1, color: brown }),
        small(b, '奢享护肤', { name: '小字（上）', x: 5, y: 47, size: 2.3, ls: 0.6, color: brown }),
        small(b, '为每一个你', { name: '小字（下）', x: 5, y: 50.6, size: 2.3, ls: 0.6, color: brown })
      ]
    })
  }
}

export const SHEET21: CoverPresetDef[] = [newCollection, scaleBusiness, innovation, escapeInStyle, masterclass, radiantSkin]
