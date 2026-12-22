/**
 * 封面预设 · 第五批 · 美妆 / Vlog YouTube 横版六款（横版 16:9，参考「排版参考1/封面」截图
 * 031331 / 031449 / 031514 / 031529 / 031544 / 031627）：
 * 01 平价 vs 贵妇（031331）：左淡紫右淡黄的横向渐变底，中间两手各拿一支腮红刷的女生（抠图），左右各两件抠图单品
 *    （左：平价唇釉瓶 + 刷头；右：金盖唇釉瓶 + 金色刷头），上方两组黑色超粗字；
 * 02 一周 vlog（031449）：五格照片拼贴（左上、左下、中间竖条、右上、右下，白色细缝），中间白色斜体粗字带投影横跨；
 * 03 在洛杉矶的 24 小时（031514）：粉色遮阳棚水果摊照片当底图，左边几件斜放的抠图软管 + 一个举手机自拍的小人、
 *    上中一杯抹茶、右下一个喝抹茶的自拍大头（都是白边），白色手绘爱心 / 星星 / 小勾，中下白色斜体粗字；
 * 04 离不开的好物（031529）：客厅照片底 + 坐在沙发上的女生（白色细描边），四周十件斜放的白边抠图小物，中间一行白色斜体粗字；
 * 05 发光身体护理流程（031544）：暖米色室内（木纹竖条柜），中间裹着浴巾的女生（白边），四周七件白边抠图身体护理产品，
 *    旁边几行白色斜体小标注，顶部白色斜体超粗大字；
 * 06 整理前 vs 整理后（031627）：左边乱糟糟的化妆品抽屉、右边整齐的亚克力货架（两个照片格），中间摊着手的女生（抠图），
 *    左右上方粉色圆润粗字 + 白色粗描边 + 深色投影。
 *
 * 截图自带的时长角标不做；英文标题都换成中文（02 留 vlog），品牌字（e.l.f.、eos、BYOMA、Dior…）都不写，只画成色块和几道字线。
 * 抠图格（名字带「抠图」的格子）换完图点「抠图」：名字带「人像」的按人像抠，「产品 / 美食」按主体抠
 * （01 的四件唇釉、03 的四支软管和抹茶、04 的十件小物、05 的七件身体护理产品）。
 * 其余是普通照片格：02 的五张照片、06 的左右两张货架照片；03 / 04 / 05 的室内、街景是满版底图。
 *
 * 占位插画照 sheet26 的路子：按参考卡单位画的 SVG 片段（坐标就是参考上量出来的 x / y），
 * 格子在更高的版面里拉长时，按格子贴着参考卡的哪条边决定多出来的高度在上还是在下，墙、地面、身子都往外多画了一截。
 * 斜放的单品在自己的框里立着画（局部坐标 0..w × 0..h），整格用 rot 转过去。
 */
import { svgUrl } from './art'
import type { CellOpt } from './batch5'
import { boardPx, ellipse, full, fullPath, makeSpec, photo, rand, slotPx, text, type Board, type BoxOpt, type CoverPresetDef, type TextOpt } from './kit'
import type { CoverImageLayer } from '../coverDraw'

const WIDE = 56.25
const n2 = (v: number): string => String(Math.round(v * 100) / 100)
const r3 = (v: number): number => Math.round(v * 1000) / 1000

type Pt = [number, number]

// ---------------------------------------------------------------------------
// 占位插画：按参考卡单位画的 SVG 片段（照 sheet26）
// ---------------------------------------------------------------------------

/** 自己拼的 SVG 片段（像素坐标，画面 W × H） */
type Frag = (W: number, H: number) => string

/** 几层片段叠成一张占位图（data URL） */
function art(parts: Frag[], W: number, H: number): string {
  return svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${parts.map((p) => p(W, H)).join('')}</svg>`)
}

/** 框的高（参考卡单位） */
function boxH(box: BoxOpt): number {
  return box.h ?? (box.y2 !== undefined ? box.y2 - box.y : box.w)
}

/**
 * 格子在更高的版面里往哪边长：贴着参考卡上边的往上长、贴着下边的往下长、上下都贴的两头一样长（kit 的 bleedY），
 * 插画就得照着把参考卡那一截放在格子的下面 / 上面 / 正中
 */
function anchorOf(box: BoxOpt): 'top' | 'bottom' | 'mid' {
  if (box.keep) return 'top'
  const top = Math.abs(box.y) <= 0.01
  const bottom = Math.abs(box.y + boxH(box) - WIDE) <= 0.01
  return top && bottom ? 'mid' : top ? 'bottom' : 'top'
}

/** 按参考卡单位画的片段（坐标就是参考卡上的 x / y）放进格子：按格子宽等比放大，竖直方向照 anchorOf 对齐 */
function units(box: BoxOpt, svg: string): Frag {
  const anchor = anchorOf(box)
  return (W, H) => {
    const k = W / box.w
    const rest = H - boxH(box) * k
    const ty = anchor === 'bottom' ? rest : anchor === 'mid' ? rest / 2 : 0
    return `<g transform="translate(0 ${n2(ty)}) scale(${r3(k)}) translate(${n2(-box.x)} ${n2(-box.y)})">${svg}</g>`
  }
}

/** 一格（照片格或抠图格，看名字）：占位插画是按参考卡单位画的 SVG 片段 */
function uCell(b: Board, name: string, box: BoxOpt, svg: string, o: CellOpt = {}): CoverImageLayer {
  return photo(b, art([units(box, svg)], ...slotPx(b, box)), { name, ...box, ...o })
}

/** 满版底图：按参考卡单位画（横版参考在更高的版面里竖直居中，上下多画的墙和地面接着露出来） */
function boardArt(b: Board, svg: string): string {
  return art([units({ x: 0, y: 0, w: 100, h: WIDE }, svg)], ...boardPx(b))
}

/** 中心 (cx, cy)、宽高 w × h、转 rot 度的框（斜放的单品） */
function cbox(cx: number, cy: number, w: number, h: number, rot = 0): BoxOpt {
  return { x: r3(cx - w / 2), y: r3(cy - h / 2), w, h, rot: rot || undefined }
}

const WHITE_EDGE: CellOpt = { edge: '#ffffff', ew: 0.7 }

/** 斜放的单品抠图格：local 是在框里立着画的（局部坐标 0..w × 0..h），整格按 box.rot 转过去 */
function goods(b: Board, n: number, box: BoxOpt, local: string, o: CellOpt = WHITE_EDGE, label = '产品'): CoverImageLayer {
  return uCell(b, `${label} ${n}（换图后点「抠图」）`, box, `<g transform="translate(${n2(box.x)} ${n2(box.y)})">${local}</g>`, o)
}

/** 多边形路径（参考卡单位） */
const poly = (pts: Pt[]): string => `M${pts.map(([x, y]) => `${n2(x)} ${n2(y)}`).join('L')}Z`

/** 竖直方向的线性渐变（参考卡单位，从 y1 到 y2） */
const vgrad = (id: string, y1: number, y2: number, c1: string, c2: string): string =>
    `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="${y1}" x2="0" y2="${y2}"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient>`

/** 按物体自己的宽从左到右的渐变（金属、玻璃、塑料瓶身的横向反光），vertical = 从上到下 */
function grad(id: string, colors: string[], vertical = false): string {
    const stops = colors.map((c, i) => `<stop offset="${r3(i / Math.max(1, colors.length - 1))}" stop-color="${c}"/>`).join('')
    return `<linearGradient id="${id}" x1="0" y1="0" x2="${vertical ? 0 : 1}" y2="${vertical ? 1 : 0}">${stops}</linearGradient>`
}

/** 一排竖线（瓶盖的竖纹、柜门的竖条）：x0..x1 每 step 一条，从 y0 到 y1 */
function vlines(x0: number, x1: number, step: number, y0: number, y1: number): string {
  let d = ''
  for (let x = x0; x <= x1 + 1e-6; x += step) d += `M${n2(x)} ${n2(y0)}V${n2(y1)}`
  return d
}

/** 一排横线（木板缝、条纹）：y0..y1 每 step 一条，从 x0 到 x1 */
function hlines(y0: number, y1: number, step: number, x0: number, x1: number): string {
  let d = ''
  for (let y = y0; y <= y1 + 1e-6; y += step) d += `M${n2(x0)} ${n2(y)}H${n2(x1)}`
  return d
}

const GOLD = ['#8a5a22', '#f4d89a', '#b4823a', '#f0cc84', '#9a6a2c']

// ---------------------------------------------------------------------------
// 全身站姿剪影（照 sheet26：局部坐标 100 × 100，头顶在 y 3.6、脚底在 100、中线 x 50）
// ---------------------------------------------------------------------------

const WALK = {
  head: 'M50 3.6C53.6 3.6 55.8 6.4 55.8 10.2C55.8 14.2 53.4 17 50 17C46.6 17 44.2 14.2 44.2 10.2C44.2 6.4 46.4 3.6 50 3.6Z',
  neck: 'M47.6 15.5H52.4V20.4H47.6Z',
  /** 上衣 + 两条胳膊 + 两条腿一笔（分色靠渐变的硬色标：腰线在 y 53） */
  body:
    'M40 21.6C42 20 45.5 19.4 50 19.4C54.5 19.4 58 20 60 21.6C62 23 62.8 26 63.2 30L64.6 44C64.9 47 64.4 49.5 63.4 50L61.8 50.3' +
    'C61.2 47 60.8 42 60.4 36L59.6 32L60.2 52L58.8 97.6L53 97.6L50.6 58H49.4L47 97.6L41.2 97.6L39.8 52L40.4 32L39.6 36' +
    'C39.2 42 38.8 47 38.2 50.3L36.6 50C35.6 49.5 35.1 47 35.4 44L36.8 30C37.2 26 38 23 40 21.6Z',
  cap: 'M44.2 10.6C43.8 5.6 46.6 3.2 50 3.2C53.4 3.2 56.2 5.6 55.8 10.6C54.8 7.6 52.8 6.6 50 6.6C47.2 6.6 45.2 7.6 44.2 10.6Z',
  long: 'M44.4 8C43 14 42.6 22 43.4 30L46.4 28.6C46 22 46 15 46.8 10ZM55.6 8C57 14 57.4 22 56.6 30L53.6 28.6C54 22 54 15 53.2 10Z',
  shoes: 'M52.6 96.4H60.2C61.6 96.4 62.2 98.2 61.6 99.2C61.2 99.8 60.6 100 60 100H52.4ZM47.4 96.4H39.8C38.4 96.4 37.8 98.2 38.4 99.2C38.8 99.8 39.4 100 40 100H47.6Z'
}

/** 一身穿搭的颜色：上衣、裤子、肤色、头发、长发、鞋；stripe = 上衣 / 下装上的横条纹 */
type Outfit = {
  top: string
  bottom: string
  skin?: string
  hair?: string
  long?: boolean
  shoes?: string
  stripe?: { color: string; on: 'top' | 'bottom'; gap?: number }
}

/** 站姿剪影的 SVG（transform 把局部坐标放到位；id = 渐变 / 裁切的 id，同一张图里别重名） */
function walkerSvg(id: string, o: Outfit, transform: string): string {
  const hair = o.hair ?? '#1e1814'
  const st = o.stripe
  const stripes = st
    ? `<clipPath id="${id}c"><path d="${WALK.body}"/></clipPath><path clip-path="url(#${id}c)" d="${st.on === 'top' ? hlines(23, 52, st.gap ?? 3, 30, 70) : hlines(55, 96, st.gap ?? 3.4, 30, 70)}" stroke="${st.color}" stroke-width="1.3"/>`
    : ''
  return (
    `<defs><linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="100">` +
    `<stop offset="0" stop-color="${o.top}"/><stop offset="0.53" stop-color="${o.top}"/><stop offset="0.535" stop-color="${o.bottom}"/><stop offset="1" stop-color="${o.bottom}"/>` +
    `</linearGradient></defs><g transform="${transform}">` +
    `<path d="${WALK.body}" fill="url(#${id})"/>${stripes}` +
    `<path d="${WALK.neck}" fill="${o.skin ?? '#c89a7c'}"/><path d="${WALK.head}" fill="${o.skin ?? '#c89a7c'}"/>` +
    `<path d="${WALK.cap}" fill="${hair}"/>${o.long ? `<path d="${WALK.long}" fill="${hair}"/>` : ''}` +
    `<path d="${WALK.shoes}" fill="${o.shoes ?? '#151515'}"/></g>`
  )
}

/** 站姿剪影按参考卡单位放：中线 cx、头顶 top、脚底 foot，sx = 横向胖瘦 */
function walkU(id: string, cx: number, top: number, foot: number, o: Outfit, sx = 1): string {
  const sc = (foot - top) / 96.4
  const tf = `translate(${n2(cx - 50 * sc * sx)} ${n2(foot - 100 * sc)}) scale(${r3(sc * sx)} ${r3(sc)})`
  return walkerSvg(id, o, tf)
}

// ---------------------------------------------------------------------------
// 手绘涂鸦（fullPath 用，参考卡单位）
// ---------------------------------------------------------------------------

/** 手绘爱心（线稿，尾巴交叉一下）：中心 (cx, cy)、宽约 s */
function heartD(cx: number, cy: number, s: number): string {
  const P = (x: number, y: number): string => `${n2(cx + x * s)} ${n2(cy + y * s)}`
  return (
    `M${P(0.06, 0.46)}C${P(-0.2, 0.22)} ${P(-0.62, -0.04)} ${P(-0.5, -0.36)}C${P(-0.4, -0.62)} ${P(-0.06, -0.58)} ${P(0, -0.24)}` +
    `C${P(0.08, -0.6)} ${P(0.42, -0.62)} ${P(0.52, -0.36)}C${P(0.62, -0.04)} ${P(0.2, 0.22)} ${P(-0.04, 0.5)}`
  )
}

/** 五角星（线稿）：中心 (cx, cy)、外半径 r */
function starD(cx: number, cy: number, r: number, rot = 0): string {
  const pts: Pt[] = []
  for (let i = 0; i < 10; i += 1) {
    const a = ((i * 36 + rot - 90) * Math.PI) / 180
    const rr = i % 2 ? r * 0.45 : r
    pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr])
  }
  return poly(pts)
}

/** 小勾 */
const checkD = (x: number, y: number, s: number): string => `M${n2(x)} ${n2(y)}L${n2(x + s * 0.35)} ${n2(y + s * 0.4)}L${n2(x + s)} ${n2(y - s * 0.45)}`

/** 卷发蓬起来的外沿：沿着椭圆 (cx, cy, rx, ry) 从 a0 到 a1 度（0 = 右、90 = 下、270 = 上）排 n 个小圆，半径 r0..r1 */
function curlRing(cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, n: number, r0: number, r1: number, color: string, seed: number): string {
  const r = rand(seed)
  let s = ''
  for (let i = 0; i < n; i += 1) {
    const a = ((a0 + ((a1 - a0) * i) / Math.max(1, n - 1)) * Math.PI) / 180
    s += `<circle cx="${n2(cx + Math.cos(a) * rx)}" cy="${n2(cy + Math.sin(a) * ry)}" r="${n2(r0 + (r1 - r0) * r())}" fill="${color}"/>`
  }
  return s
}

/** 白色斜体粗字带投影（02 ~ 05 的主标题） */
const WHITE_ITALIC: Omit<TextOpt, 'x' | 'y' | 'size'> = {
  font: 'sans',
  weight: 900,
  italic: true,
  color: '#ffffff',
  shadow: 0.9,
  shadowColor: 'rgba(0,0,0,0.5)',
  sx: 0.25,
  sy: 0.45
}

/** 白色手绘涂鸦的线（带一点投影，压在照片上也看得清） */
const DOODLE = { stroke: '#ffffff', sw: 0.32, shadow: 0.35, shadowColor: 'rgba(0,0,0,0.35)' }

// ---------------------------------------------------------------------------
// 01 平价 vs 贵妇：左淡紫右淡黄横向渐变底（中间脸后面亮一点）；中间抠图女生（头发往后梳、黄色背心），
// 两只手从下面伸上来各拿一支腮红刷抵着脸颊；左边平价唇釉（磨砂白盖透明瓶）+ 白杆刷头，右边金盖玻璃瓶 + 金色刷头，
// 都是抠图单品；上方左右各一组黑色超粗字
// ---------------------------------------------------------------------------

/** 左边的唇釉瓶：磨砂白螺纹盖、白色瓶肩、透明瓶身里一管橘粉色 */
function cheapBottleSvg(): string {
  return (
    `<defs>${grad('l1', ['#dc7660', '#f4a690', '#ec927a', '#d4705a'])}</defs>` +
    `<rect x="5.8" y="14.5" width="7.4" height="5.2" rx="0.5" fill="#f4f4f4" stroke="#d6d6d6" stroke-width="0.12"/>` +
    `<path d="${vlines(6.5, 12.6, 0.75, 14.8, 19.4)}" stroke="#d8d8d8" stroke-width="0.14"/>` +
    `<rect x="4.8" y="19.4" width="9.4" height="2.4" rx="0.3" fill="#fbfbfb" stroke="#dedede" stroke-width="0.12"/>` +
    `<rect x="4.8" y="21.6" width="9.4" height="19.4" rx="0.6" fill="url(#l1)"/>` +
    `<rect x="4.8" y="39.4" width="9.4" height="1.6" rx="0.5" fill="#f2d4ca"/>` +
    `<path d="M6 23V38.4" stroke="#ffffff" stroke-opacity="0.5" stroke-width="0.5" stroke-linecap="round"/>` +
    `<path d="M10.4 29.4V34.6" stroke="#ffffff" stroke-opacity="0.85" stroke-width="0.6" stroke-linecap="round"/>`
  )
}

/** 左边的刷头：橘红色鹿脚刷头、白色细杆、白色圆柱盖 */
function cheapWandSvg(): string {
  return (
    `<defs>${grad('w1', ['#dedede', '#ffffff', '#f0f0f0', '#d0d0d0'])}</defs>` +
    `<rect x="22.4" y="19" width="1.5" height="10" fill="#f8f8f8" stroke="#dcdcdc" stroke-width="0.1"/>` +
    `<path d="M21.6 19.8C21.3 16.4 21.9 13 23.2 12.8C24.6 12.6 25.1 16 24.8 19.8Z" fill="#d4604a"/>` +
    `<path d="M22.3 16.4C22.3 15 22.7 13.8 23.2 13.6" stroke="#f0a090" stroke-width="0.3" fill="none" stroke-linecap="round"/>` +
    `<rect x="21.5" y="19.4" width="3.4" height="0.9" rx="0.3" fill="#f2f2f2" stroke="#d8d8d8" stroke-width="0.08"/>` +
    `<rect x="18.6" y="28.6" width="8.6" height="12.6" rx="0.6" fill="url(#w1)"/>` +
    `<path d="M18.6 30.2H27.2" stroke="#d8d8d8" stroke-width="0.15"/>`
  )
}

/** 右边的唇釉瓶：金色螺纹盖 + 金色瓶肩、透明玻璃厚瓶身（里面一管珊瑚色）、金色底座 */
function luxBottleSvg(): string {
  return (
    `<defs>${grad('g3', GOLD)}${grad('c3', ['#efe6e0', '#ffffff', '#e8ded8'])}${grad('k3', ['#d0604a', '#ee8e76', '#d6664c'])}</defs>` +
    `<rect x="74.4" y="15.3" width="7.8" height="6" rx="0.4" fill="url(#g3)"/>` +
    `<path d="${vlines(75, 81.8, 0.7, 15.5, 21.1)}" stroke="#7a4a1a" stroke-opacity="0.35" stroke-width="0.12"/>` +
    `<rect x="73.6" y="21.1" width="9.4" height="1.8" rx="0.3" fill="url(#g3)"/>` +
    `<rect x="73.2" y="22.6" width="10.2" height="18.4" rx="0.8" fill="url(#c3)" stroke="#ddd2ca" stroke-width="0.15"/>` +
    `<rect x="74.7" y="23.4" width="7.2" height="15.4" rx="0.4" fill="url(#k3)"/>` +
    `<path d="M73.9 24V39M82.7 24V39" stroke="#ffffff" stroke-opacity="0.8" stroke-width="0.35"/>` +
    `<rect x="73.2" y="40.2" width="10.2" height="2.9" rx="0.5" fill="url(#g3)"/>`
  )
}

/** 右边的刷头：珊瑚色刷头、金色细杆、上宽中窄的金色瓶盖，底下一截裸粉色 */
function luxWandSvg(): string {
  return (
    `<defs>${grad('g4', GOLD)}${grad('p4', ['#e09a82', '#f6c4b0', '#d6866e'])}</defs>` +
    `<rect x="89.5" y="19" width="1.4" height="14" fill="url(#g4)"/>` +
    `<path d="M88.6 19.8C88.3 16.4 88.9 13 90.2 12.8C91.6 12.6 92.1 16 91.8 19.8Z" fill="#e0705a"/>` +
    `<path d="M89.3 16.4C89.3 15 89.7 13.8 90.2 13.6" stroke="#f6b0a0" stroke-width="0.3" fill="none" stroke-linecap="round"/>` +
    `<path d="M86.2 32.2H94.4C94.4 33.8 93.2 35 92.4 36.4C91.8 37.6 91.8 38.6 92.4 39.6H88.2C88.8 38.6 88.8 37.6 88.2 36.4C87.4 35 86.2 33.8 86.2 32.2Z" fill="url(#g4)"/>` +
    `<path d="M88.2 39.4H92.4C94 40 95.2 41.4 95.4 43.8H85.2C85.4 41.4 86.6 40 88.2 39.4Z" fill="url(#p4)"/>` +
    `<path d="M87.8 39.5H92.8" stroke="#c8963e" stroke-width="0.5"/>` +
    `<path d="M87.6 33.2C88.4 34.6 89.2 35.6 89.4 37" stroke="#fff4d0" stroke-opacity="0.8" stroke-width="0.35" fill="none"/>`
  )
}

/** 主播：头发往后梳、金色小耳圈、黄色背心；两只手从下面伸上来，各拿一支黑杆腮红刷抵着两颊（刷完的两道珊瑚色） */
function blushGirlSvg(): string {
  const handle = 'stroke="#2a2026" stroke-width="1.5" stroke-linecap="round"'
  const ferrule = 'stroke="#c4c2c6" stroke-width="1.7"'
  return (
    `<defs>${vgrad('s1', 8, 40, '#f6d2c4', '#e8a892')}${vgrad('s2', 34, 62, '#e6aa92', '#d08a72')}` +
    `<radialGradient id="bt" cx="0.3" cy="0.35" r="0.8"><stop offset="0" stop-color="#ffffff"/><stop offset="0.55" stop-color="#f6e4da"/><stop offset="1" stop-color="#ec9a84"/></radialGradient></defs>` +
    // 肩膀、胸口（往下多画一截）→ 黄色背心 → 脖子
    `<path d="M24 58C25.6 51 32 47.4 40 46.4L44.4 45.4H55.6L60 46.4C68 47.4 74.4 51 76 58L80 140H20Z" fill="url(#s2)"/>` +
    `<path d="M32.4 50.2C34.6 49 36.8 49.4 37.6 52C39.4 56.6 44.6 58.6 50 58.6C55.4 58.6 60.6 56.6 62.4 52C63.2 49.4 65.4 49 67.6 50.2C70.6 56 72 62 72.6 140H27.4C28 62 29.4 56 32.4 50.2Z" fill="#f2cc36"/>` +
    `<path d="M45.2 33H54.8L55.6 46.2C53.4 48.2 46.6 48.2 44.4 46.2Z" fill="url(#s2)"/>` +
    `<path d="M44.6 37.6C47 40.4 53 40.4 55.4 37.6L55.6 41.2C53 42.8 47 42.8 44.4 41.2Z" fill="#b8705a" opacity="0.3"/>` +
    // 耳朵 + 金耳圈 → 往后梳的头发 → 脸
    `<ellipse cx="38.8" cy="23.6" rx="1.4" ry="2.8" fill="#e8b09c"/><ellipse cx="61.2" cy="23.6" rx="1.4" ry="2.8" fill="#e8b09c"/>` +
    `<circle cx="38.6" cy="27.8" r="0.8" fill="none" stroke="#d4a854" stroke-width="0.3"/><circle cx="61.4" cy="27.8" r="0.8" fill="none" stroke="#d4a854" stroke-width="0.3"/>` +
    `<path d="M38.6 22C37.6 9.6 42.8 0.7 50 0.7C57.2 0.7 62.4 9.6 61.4 22C60.2 17 58.4 13.6 56 12C53.6 10.8 51.8 10.4 50 10.4C48.2 10.4 46.4 10.8 44 12C41.6 13.6 39.8 17 38.6 22Z" fill="#2a1a1a"/>` +
    `<path d="M44 3.6C46 6 47.4 8 48 10.2M56 3.6C54 6 52.6 8 52 10.2M50 1.2V10" stroke="#4a3230" stroke-width="0.22" fill="none"/>` +
    `<path d="M50 8.2C57.2 8.2 61 13.6 60.8 21C60.6 27.4 58.2 33 54.8 36.8C53.2 38.6 51.6 39.8 50 39.8C48.4 39.8 46.8 38.6 45.2 36.8C41.8 33 39.4 27.4 39.2 21C39 13.6 42.8 8.2 50 8.2Z" fill="url(#s1)"/>` +
    `<path d="M39.2 18C39.6 13 42.6 9.6 47 8.8C44 10.6 41.4 13.6 39.2 18ZM60.8 18C60.4 13 57.4 9.6 53 8.8C56 10.6 58.6 13.6 60.8 18Z" fill="#2a1a1a"/>` +
    `<path d="M40.2 24C40.8 30 43 35 46 37.6M59.8 24C59.2 30 57 35 54 37.6" stroke="#d08a78" stroke-width="0.9" fill="none" opacity="0.3"/>` +
    // 刷在两颊的腮红
    `<ellipse cx="42.6" cy="27.6" rx="3.6" ry="1.9" transform="rotate(-24 42.6 27.6)" fill="#e47c64" opacity="0.85"/>` +
    `<ellipse cx="57.6" cy="27" rx="3.4" ry="1.8" transform="rotate(22 57.6 27)" fill="#e47c64" opacity="0.85"/>` +
    // 眉、眼、鼻、嘴
    `<path d="M41.4 17.6Q44.4 15.4 47.8 16.9M52.2 16.9Q55.6 15.4 58.6 17.6" stroke="#5a3226" stroke-width="0.95" fill="none" stroke-linecap="round"/>` +
    `<path d="M42.6 21.2Q44.6 19.6 46.8 21.2Q44.6 22.4 42.6 21.2ZM53.2 21.2Q55.4 19.6 57.4 21.2Q55.4 22.4 53.2 21.2Z" fill="#ffffff"/>` +
    `<circle cx="44.7" cy="21" r="0.85" fill="#7e98b8"/><circle cx="55.3" cy="21" r="0.85" fill="#7e98b8"/>` +
    `<circle cx="44.7" cy="21" r="0.38" fill="#1e1a1e"/><circle cx="55.3" cy="21" r="0.38" fill="#1e1a1e"/>` +
    `<path d="M42.4 21.2Q44.6 19.3 47 21M53 21Q55.4 19.3 57.6 21.2" stroke="#2a1a1a" stroke-width="0.35" fill="none"/>` +
    `<path d="M48.8 22.4C48.6 25 48 27 47.6 28.4C48.6 29.4 51.4 29.4 52.4 28.4" stroke="#c88472" stroke-width="0.35" fill="none" stroke-linecap="round"/>` +
    `<path d="M46.2 32.6Q48.2 31.3 50 32Q51.8 31.3 53.8 32.6Q52 35.4 50 35.4Q48 35.4 46.2 32.6Z" fill="#c45e48"/>` +
    `<path d="M46.4 32.7Q50 33.7 53.6 32.7" stroke="#8a3a2a" stroke-width="0.25" fill="none"/>` +
    `<path d="M48.6 34.4Q50 34.8 51.4 34.4" stroke="#f0a090" stroke-width="0.3" fill="none" opacity="0.7"/>` +
    // 两支腮红刷：黑杆 → 银色金属箍 → 白色刷毛（刷尖沾着珊瑚色）
    `<path d="M15.6 50.4L35 27.8" ${handle}/><path d="M34.6 28.3L36.6 25.9" ${ferrule}/>` +
    `<ellipse cx="38.2" cy="23.8" rx="2.6" ry="1.7" transform="rotate(-50 38.2 23.8)" fill="url(#bt)"/>` +
    `<path d="M78 41.8L63.8 28.6" ${handle}/><path d="M64.2 29L62.2 27.1" ${ferrule}/>` +
    `<ellipse cx="60.6" cy="25.4" rx="2.6" ry="1.7" transform="rotate(42 60.6 25.4)" fill="url(#bt)"/>` +
    // 两只手：手指握着刷杆，小臂往下伸出画面
    `<path d="M11.4 58C11.6 53.4 13.4 49.4 16.4 47.2C17.8 46.2 19.4 45.6 20.8 45.4L24.2 43.6C25.4 43 26.6 44 26.2 45.2L25.4 47C27 46.8 28.2 47.8 27.8 49.2C29.2 49.6 29.8 51 29 52.2C30 53 30 54.6 28.8 55.4C28 56.6 26.6 57.6 25.4 58.6L26 140H10Z" fill="url(#s2)"/>` +
    `<path d="M21.4 47.2L26 45.6M22.4 49.6L27.6 48.6M23.2 52L28.8 51.6M23.6 54.6L28.6 55" stroke="#b8705a" stroke-width="0.25" opacity="0.6"/>` +
    `<path d="M66.6 140C66.6 110 66.4 70 66.8 50C67 47 68.4 44.6 70.6 43.2L73.6 41.2C74.8 40.4 76 41.4 75.6 42.6L74.8 44.6C76.6 44 78.6 44.6 79.6 46.2C80.6 47.6 80.6 49.6 80.4 51.4C81.6 52.8 82 55 81.6 57L82.6 140Z" fill="url(#s2)"/>` +
    `<path d="M70.6 46.2L75.8 45.4M70.2 49.2L79.6 48.6M70.4 52.4L80.4 52" stroke="#b8705a" stroke-width="0.25" opacity="0.6"/>`
  )
}

const cheapVsLux: CoverPresetDef = {
  id: 'cv-zb01',
  name: '平价 vs 贵妇',
  style: '紫黄渐变 · 抠图人像 + 四件单品 · 黑色超粗字',
  tags: ['beauty', 'vs', 'wide'],
  wide: true,
  build: (b) => {
    const ink = { weight: 900, color: '#0e0e0e', shadow: 0.6, shadowColor: 'rgba(0,0,0,0.25)' }
    return makeSpec(b, {
      bg: '#e2d0e0',
      layers: [
        full(b, { name: '渐变底', fill: '#cdaef4', fill2: '#f4eecb', angle: 90 }),
        ellipse(b, { name: '脸后的亮光', x: 10, y: -14, w: 80, h: 80, fill: 'rgba(250,236,242,0.8)', fill2: 'rgba(250,236,242,0)', radial: true }),
        text(b, '平价', { name: '左标题', x: 16.4, y: 7.4, size: 7.6, fitW: 15, ...ink }),
        text(b, '贵妇', { name: '右标题', x: 84.2, y: 7.4, size: 7.6, fitW: 15, ...ink }),
        // 四件单品是直接按参考卡坐标画的（没有斜放），不走 goods 的局部坐标
        uCell(b, '产品 1（换图后点「抠图」）', { x: 4.4, y: 14.2, w: 10.2, h: 27.6 }, cheapBottleSvg()),
        uCell(b, '产品 2（换图后点「抠图」）', { x: 18.2, y: 12.4, w: 9.4, h: 29.2 }, cheapWandSvg()),
        uCell(b, '产品 3（换图后点「抠图」）', { x: 72.8, y: 15, w: 11, h: 28.4 }, luxBottleSvg()),
        uCell(b, '产品 4（换图后点「抠图」）', { x: 85, y: 12.4, w: 10.6, h: 31.8 }, luxWandSvg()),
        uCell(b, '人像（换图后点「抠图」）', { x: 10, y: 0.3, w: 76, y2: WIDE }, blushGirlSvg())
      ]
    })
  }
}



// ---------------------------------------------------------------------------
// 02 一周 vlog：五格照片拼贴（白色细缝）—— 左上：傍晚木栈道上搂着的两个女生；左下：一桌早午餐（汉堡薯条、蓝莓松饼）；
// 中间竖条：对镜自拍的女生（蓝白条纹毛衣、阔腿牛仔裤）；右上：一大盘生蚝 + 一杯鸡尾酒；右下：码头上站成一排的五个女生。
// 中间白色斜体粗字带投影横跨三格
// ---------------------------------------------------------------------------

/** 左上：傍晚的天、远处一道树林、水面、深色木栏杆和栈道，两个女生（白上衣 + 黑白条纹裙 / 白裙） */
function deckSvg(): string {
  let rails = ''
  for (let x = -0.4; x < 34; x += 1.25) rails += `M${n2(x)} 10.3V15.6`
  return (
    `<defs>${vgrad('k1', -20, 8, '#f8f4f6', '#e6d8da')}</defs>` +
    `<rect x="-1" y="-80" width="36" height="90" fill="url(#k1)"/>` +
    `<path d="M-1 9L-1 6.6Q2 5.6 4 6.4Q6 5 9 6.2Q12 5.4 14 6.6L20 6.8Q24 5.2 27 6.4Q30 5.6 35 6.6V9Z" fill="#3a5038"/>` +
    `<rect x="-1" y="8.6" width="36" height="5" fill="#8fa8a6"/>` +
    `<rect x="-1" y="16.4" width="36" height="20" fill="#3a3e32"/>` +
    `<path d="${hlines(18.6, 27, 2.6, -1, 35)}" stroke="#2a2e24" stroke-width="0.22"/>` +
    `<rect x="-1" y="9.4" width="36" height="0.9" fill="#20241a"/><rect x="-1" y="15.4" width="36" height="1" fill="#20241a"/>` +
    `<path d="${rails}" stroke="#20241a" stroke-width="0.36"/>` +
    `<path d="M3.4 7.6V16.4M13 7.6V16.4M30.6 7.6V16.4" stroke="#1a1e14" stroke-width="0.9"/>` +
    walkU('g1', 15.2, 6.4, 31, { top: '#f4f2ee', bottom: '#1e1e20', hair: '#6a4a36', long: true, skin: '#d8a88a', shoes: '#f0f0f0', stripe: { color: '#f2f2f2', on: 'bottom', gap: 3.6 } }, 1.2) +
    walkU('g2', 20.8, 5.4, 30.6, { top: '#f6f4f0', bottom: '#f2f0ec', hair: '#3a2a22', long: true, skin: '#d4a286', shoes: '#f0f0f0' }, 1.1)
  )
}

/** 左下：深色木桌上的早午餐（俯拍）：汉堡 + 薯条 + 番茄酱、蓝莓松饼配芒果、一杯橙汁、底下一盘沙拉（往下多画一截桌面） */
function brunchSvg(): string {
  const fries: Array<[number, number, number, number]> = [
    [1.6, 36.4, 7.6, 34.6], [2.2, 38.2, 9.4, 37.4], [2.8, 40.4, 9.2, 39.2], [3.8, 42, 10.6, 41.8], [1.8, 39.4, 6.2, 42.8], [3.4, 43, 8.8, 44.2], [6, 44.2, 11.8, 42.6], [1.4, 41.4, 5.6, 37]
  ]
  const berries: Pt[] = [[22.4, 35.8], [23.8, 34.6], [25.6, 34.2], [27.6, 35], [28.8, 36.6], [21.6, 37.8], [27.2, 41.6], [24, 42.4], [29.4, 39.4], [26.4, 33.4]]
  return (
    `<rect x="-1" y="27" width="36" height="120" fill="#3a3229"/>` +
    `<path d="${hlines(30, 110, 3.4, -1, 35)}" stroke="#2c261e" stroke-width="0.3"/>` +
    `<ellipse cx="22" cy="29.4" rx="4" ry="1.6" fill="#f2d070"/>` +
    // 汉堡薯条
    `<ellipse cx="8.6" cy="38.6" rx="9.4" ry="8.4" fill="#f2f2ee"/><ellipse cx="8.6" cy="38.6" rx="8" ry="7" fill="#e6e6e0"/>` +
    fries.map(([x1, y1, x2, y2]) => `<path d="M${x1} ${y1}L${x2} ${y2}" stroke="#e8b048" stroke-width="0.85" stroke-linecap="round"/>`).join('') +
    `<ellipse cx="7.8" cy="33.4" rx="4.6" ry="3.8" fill="#7aa83a"/><ellipse cx="7.8" cy="33" rx="4.2" ry="3.4" fill="#b8763a"/>` +
    `<ellipse cx="7" cy="32.2" rx="2.2" ry="1.2" fill="#d09450" opacity="0.7"/>` +
    [[6, 32], [8.4, 31.4], [9.6, 33.2], [7.2, 34.2], [5.4, 33.6]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="0.3" ry="0.18" fill="#f6ecd0"/>`).join('') +
    `<circle cx="13" cy="37.4" r="1.7" fill="#f4f4f0"/><circle cx="13" cy="37.4" r="1.25" fill="#b81c16"/>` +
    // 蓝莓松饼
    `<circle cx="25.6" cy="38.6" r="7.6" fill="#f4f2ee"/><circle cx="25.6" cy="38.6" r="6.6" fill="#e8e6e2"/>` +
    `<path d="M21 41.4C23 43.6 28 44 30.6 41" stroke="#4a1e10" stroke-width="0.5" fill="none"/>` +
    `<ellipse cx="25.6" cy="38.2" rx="5" ry="4.4" fill="#7a4018"/><ellipse cx="25.4" cy="37.6" rx="4.4" ry="3.8" fill="#a65e28"/>` +
    `<path d="M22.6 38.6C23.6 36.6 26.6 36 28.4 37.6C27.8 39.6 25.4 40.4 22.6 38.6Z" fill="#f4c428"/>` +
    berries.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="0.55" fill="#2a2a4a"/>`).join('') +
    // 底下一盘沙拉（青色盘沿），再往下一盘
    `<ellipse cx="13" cy="56" rx="11" ry="6.4" fill="#5ab4b8"/><ellipse cx="13" cy="56" rx="9" ry="5" fill="#f2f2ec"/>` +
    `<ellipse cx="12" cy="55.4" rx="5" ry="2.6" fill="#8ab04a"/><ellipse cx="14.6" cy="54.6" rx="2" ry="1.2" fill="#e8a040"/>` +
    `<ellipse cx="27" cy="64" rx="8" ry="6" fill="#f2f2ee"/><ellipse cx="27" cy="64" rx="5" ry="3.6" fill="#c8843a"/>`
  )
}

/** 中间：米白墙的房间（左边一扇门 + 一幅小画、右边一扇窗、木桌椅），对镜自拍的女生：卷发、粉色手机举在脸边、棕色斜挎包 */
function mirrorSvg(): string {
  return (
    `<defs>${vgrad('wl3', -10, 34, '#e8e0d4', '#d4c8b6')}</defs>` +
    `<rect x="33" y="-80" width="34" height="220" fill="url(#wl3)"/>` +
    `<ellipse cx="49" cy="1.2" rx="1.4" ry="0.5" fill="#ffffff"/>` +
    `<rect x="34" y="-10" width="5.8" height="44" fill="#ece6dc" stroke="#c4baac" stroke-width="0.3"/>` +
    `<rect x="35.6" y="8.8" width="2.4" height="5" fill="#c9b9a0" stroke="#7a6a52" stroke-width="0.25"/>` +
    `<rect x="56" y="7.8" width="9" height="15.6" fill="#f2f4ee" stroke="#d8d2c8" stroke-width="0.3"/>` +
    `<ellipse cx="62" cy="17" rx="3" ry="3.6" fill="#b8c8a8" opacity="0.6"/>` +
    `<path d="M60.5 7.8V23.4M56 15.6H65" stroke="#d8d4cc" stroke-width="0.3"/>` +
    `<rect x="33" y="33.4" width="34" height="110" fill="#a8845e"/>` +
    `<path d="M38 33.4L35 140M44 33.4L42.6 140M50 33.4V140M56 33.4L57.4 140M62 33.4L65 140" stroke="#94724e" stroke-width="0.25"/>` +
    `<rect x="55" y="26.6" width="11" height="1.2" fill="#c8a682"/><path d="M56 27.8V40M65 27.8V40" stroke="#b08e6a" stroke-width="0.6"/>` +
    `<path d="M39 44.6L61.6 44.6L64.6 52L36.4 52Z" fill="#e8e2d6" opacity="0.8"/>` +
    walkU('g3', 49.6, 4.8, 54.4, { top: '#3858a8', bottom: '#6ea4dc', hair: '#2a1c16', long: true, skin: '#d8a88e', shoes: '#8a5a3a', stripe: { color: '#f2f2f6', on: 'top', gap: 2.6 } }, 1.3) +
    `<path d="M44.6 15.6L42.6 29" stroke="#6a4a32" stroke-width="0.35"/><path d="M40.8 28.4H44.6L45.2 36.8H40.2Z" fill="#7a5a40"/>` +
    `<path d="M54.4 17L56.6 12.4L56 9.6" stroke="#3858a8" stroke-width="1.5" stroke-linecap="round" fill="none"/>` +
    `<circle cx="55.8" cy="9" r="0.75" fill="#d8a88e"/><rect x="54.6" y="3.8" width="2.6" height="4.6" rx="0.4" fill="#e85a9a"/>`
  )
}

/** 右上：一大盘冰上的生蚝（中间一小摞饼干、一碟红色酱汁、几块柠檬），一杯鸡尾酒，右下一只青色盘子 */
function oysterSvg(): string {
  const shells: Pt[] = [[71.4, 4.6], [76.4, 3.8], [82, 5], [85.8, 9.2], [83, 13.4], [87.6, 15.4], [84.8, 20.4], [79, 22.6], [73.2, 21.6], [70.6, 16.6], [78.6, 16.8]]
  return (
    `<rect x="65" y="-80" width="36" height="110" fill="#9a7650"/>` +
    `<path d="${hlines(-20, 28, 2.8, 65, 101)}" stroke="#8a6644" stroke-width="0.3"/>` +
    `<path d="M66 -10H74L73.4 3.6H66Z" fill="#c8dce2"/>` +
    `<ellipse cx="78.4" cy="13.6" rx="12.4" ry="11.6" fill="#cfd4d0"/><ellipse cx="78.4" cy="13.6" rx="11" ry="10.2" fill="#eef0ec"/>` +
    shells
      .map(
        ([x, y], i) =>
          `<g transform="rotate(${(i * 47) % 180} ${x} ${y})"><ellipse cx="${x}" cy="${y}" rx="2.5" ry="1.7" fill="#8a8a7e"/><ellipse cx="${x}" cy="${y}" rx="1.9" ry="1.2" fill="#e2dcc4"/><ellipse cx="${x + 0.2}" cy="${y}" rx="0.9" ry="0.6" fill="#c4bea0"/></g>`
      )
      .join('') +
    `<ellipse cx="77" cy="9" rx="3" ry="2" fill="#e8dcb8"/><ellipse cx="77" cy="8.4" rx="3" ry="2" fill="#f4ead0"/>` +
    `<circle cx="72.6" cy="11.6" r="2.4" fill="#f4f4f0"/><circle cx="72.6" cy="11.6" r="1.8" fill="#b81818"/>` +
    `<path d="M74.6 13.6L76.6 12L77 14.4ZM80.4 10.4L82.6 11.2L80.8 12.6Z" fill="#f4d028"/>` +
    `<path d="M85.6 0.4H94.4L93.6 13.6H86.4Z" fill="#c8a848" opacity="0.85"/>` +
    `<path d="M85.6 0.4H94.4L93.6 13.6H86.4Z" fill="none" stroke="#ffffff" stroke-opacity="0.7" stroke-width="0.3"/>` +
    `<circle cx="88" cy="3.6" r="1.2" fill="#e85a1a"/><circle cx="91" cy="5.2" r="1" fill="#6a9a3a"/><circle cx="89.4" cy="8.4" r="0.9" fill="#4a7a2a"/>` +
    `<path d="M92 -10V3" stroke="#f0d870" stroke-width="0.35"/>` +
    `<ellipse cx="94" cy="23.4" rx="8.4" ry="6.6" fill="#2a8aa0"/><ellipse cx="94" cy="23.4" rx="6.4" ry="4.8" fill="#3a9ab2"/>` +
    `<ellipse cx="92.6" cy="22.8" rx="3.6" ry="2.4" fill="#e8c060"/><ellipse cx="95.4" cy="24.4" rx="2.4" ry="1.6" fill="#6a9a3a"/>`
  )
}

/** 右下：傍晚的码头（远处的帆船、水面、深色栈道），五个女生站成一排（粉裙、红色比基尼 + 白短裙、条纹裙、蓝裙、绿色纱裙） */
function dockSvg(): string {
  return (
    `<defs>${vgrad('k5', 28, 40, '#ece8ea', '#d6d4d8')}</defs>` +
    `<rect x="65" y="27" width="36" height="14" fill="url(#k5)"/>` +
    `<rect x="65" y="38.4" width="36" height="1.4" fill="#6a7a68"/>` +
    `<path d="M71 38.4L74 36.6H78L80 38.4ZM85 38.4L87 36H91L93.4 38.4Z" fill="#f4f4f2"/><path d="M75.6 36.6V29M89 36V30" stroke="#e8e8ea" stroke-width="0.25"/>` +
    `<rect x="65" y="39.6" width="36" height="12" fill="#8a9aa2"/>` +
    `<path d="${hlines(41.4, 49.6, 1.8, 65, 101)}" stroke="#a2b0b6" stroke-width="0.2"/>` +
    `<rect x="65" y="50.4" width="36" height="100" fill="#2a2c22"/>` +
    `<path d="M67.6 33V52M98 33V52" stroke="#3a3a32" stroke-width="1"/>` +
    walkU('h1', 70.4, 36, 61, { top: '#d8509a', bottom: '#d8509a', hair: '#3a2a20', skin: '#d8a88a', long: true, shoes: '#d8509a' }, 1.3) +
    walkU('h2', 75.6, 34.8, 61, { top: '#e2402a', bottom: '#f0eeea', hair: '#3a2418', long: true, skin: '#c89070' }, 1.05) +
    walkU('h3', 80.8, 35.6, 61, { top: '#d8c4b8', bottom: '#2a2a2a', hair: '#7a5a40', long: true, skin: '#e0b49a', stripe: { color: '#f0f0f0', on: 'bottom', gap: 3.2 } }, 1.1) +
    walkU('h4', 86.2, 35.4, 61, { top: '#1e50a8', bottom: '#1e50a8', hair: '#c8a878', long: true, skin: '#e8c0a8' }, 1.2) +
    walkU('h5', 91.8, 34.8, 61, { top: '#d8b4a0', bottom: '#2e8070', hair: '#5a4030', long: true, skin: '#dca88a' }, 1.2)
  )
}

const weeklyVlog: CoverPresetDef = {
  id: 'cv-zb02',
  name: '一周 vlog',
  style: '五格拼贴 · 白色斜体粗字',
  tags: ['vlog', 'wide'],
  wide: true,
  build: (b) =>
    makeSpec(b, {
      bg: '#ffffff',
      layers: [
        uCell(b, '照片 1（左上）', { x: 0, y: 0, w: 33.6, h: 28.6 }, deckSvg()),
        uCell(b, '照片 2（左下）', { x: 0, y: 29, w: 33.6, y2: WIDE }, brunchSvg()),
        uCell(b, '照片 3（中间）', { x: 34, y: 0, w: 31.8, h: WIDE }, mirrorSvg()),
        uCell(b, '照片 4（右上）', { x: 66.2, y: 0, w: 33.8, h: 28 }, oysterSvg()),
        uCell(b, '照片 5（右下）', { x: 66.2, y: 28.4, w: 33.8, y2: WIDE }, dockSvg()),
        text(b, '一周 vlog', { name: '主标题', x: 50, y: 26.6, size: 10, fitW: 50, ...WHITE_ITALIC, shadow: 1, sx: 0.35, sy: 0.55 })
      ]
    })
}

// ---------------------------------------------------------------------------
// 03 在洛杉矶的 24 小时：粉白条纹遮阳棚的水果摊照片当底图（左边一棵挂满橙子的树、右边深色木条墙、粉色水果箱，
// 中间穿米白套装的女生举着喷雾）；左边两支斜放的大软管（紫红盖白管 + 米色管）、底下横躺一支橙盖软管、
// 上面一支细长的蜜桃色软管，软管前面一个举手机自拍的小人；上中一杯抹茶（手从上面捏着），右下喝抹茶的自拍大头，
// 都是白边抠图；白色手绘爱心、星星、小勾；中下白色斜体粗字
// ---------------------------------------------------------------------------

/** 底图：天、遮阳棚、橙子树、木条墙、粉色水果箱和摊位、穿米白套装的女生 */
function fruitStandSvg(): string {
  const r = rand(31)
  let leaves = ''
  for (let i = 0; i < 70; i += 1) {
    const x = -1 + r() * 37
    const y = 1 + r() * 46
    const rx = 1.2 + r() * 2.4
    const ry = rx * (0.5 + r() * 0.4)
    const c = ['#3e6a28', '#4e7a30', '#2e5420', '#5e8a38'][Math.floor(r() * 4)] ?? '#3e6a28'
    leaves += `<ellipse cx="${n2(x)}" cy="${n2(y)}" rx="${n2(rx)}" ry="${n2(ry)}" transform="rotate(${Math.round(r() * 180)} ${n2(x)} ${n2(y)})" fill="${c}"/>`
  }
  let oranges = ''
  for (let i = 0; i < 26; i += 1) oranges += `<circle cx="${n2(r() * 35)}" cy="${n2(4 + r() * 42)}" r="${n2(0.6 + r() * 0.5)}" fill="${i % 3 ? '#f08a24' : '#f6a83a'}"/>`
  let garland = ''
  for (let i = 0; i < 18; i += 1) {
    const x = 48 + i * 2.7 + r()
    garland += `<ellipse cx="${n2(x)}" cy="${n2(17.4 + r() * 2.4)}" rx="${n2(1.4 + r())}" ry="${n2(0.8 + r() * 0.6)}" fill="${i % 2 ? '#4a6a2a' : '#5a7a34'}"/>`
    if (i % 3 === 0) garland += `<circle cx="${n2(x + 0.8)}" cy="${n2(19.4 + r() * 1.6)}" r="0.55" fill="#f08a24"/>`
  }
  let stripes = ''
  for (let x = 33; x < 97; x += 2.6) stripes += `<rect x="${n2(x)}" y="7" width="1.3" height="6.6" fill="#f0a8b8"/>`
  let scallops = ''
  for (let x = 33, i = 0; x < 97; x += 2.6, i += 1) scallops += `<path d="M${n2(x)} 13.5A1.3 1.3 0 0 0 ${n2(x + 2.6)} 13.5Z" fill="${i % 2 ? '#f6eef0' : '#f0a8b8'}"/>`
  const fruit = ['#e84a3a', '#f08a2a', '#f4a838', '#e85a4a']
  let crates = ''
  fruit.forEach((c, i) => {
    const x = 49.6 + i * 7.4
    crates +=
      `<rect x="${n2(x)}" y="29.4" width="7" height="7" fill="#f4b8c0"/><path d="M${n2(x)} 31.6H${n2(x + 7)}M${n2(x)} 34H${n2(x + 7)}" stroke="#e08ea0" stroke-width="0.25"/>` +
      `<path d="M${n2(x + 0.4)} 29.6C${n2(x + 1.4)} 27.8 ${n2(x + 5.6)} 27.8 ${n2(x + 6.6)} 29.6Z" fill="${c}"/>` +
      `<rect x="${n2(x - 0.6)}" y="37.4" width="7.4" height="7.4" fill="#e8c8a0"/><path d="M${n2(x - 0.6)} 40H${n2(x + 6.8)}M${n2(x - 0.6)} 42.4H${n2(x + 6.8)}" stroke="#d0ac80" stroke-width="0.25"/>` +
      `<path d="M${n2(x - 0.2)} 37.6C${n2(x + 0.8)} 36 ${n2(x + 5.4)} 36 ${n2(x + 6.4)} 37.6Z" fill="${fruit[(i + 2) % 4] ?? c}"/>`
  })
  return (
    `<defs>${vgrad('sk3', -10, 14, '#94d4f6', '#d6f0fc')}${vgrad('gd3', 44, 70, '#ecbcb8', '#d89c98')}</defs>` +
    `<rect x="-1" y="-80" width="102" height="220" fill="#4a3a34"/>` +
    `<rect x="28" y="-80" width="44" height="96" fill="url(#sk3)"/>` +
    `<rect x="47" y="12" width="54" height="34" fill="#5c4242"/><path d="${hlines(13.4, 45, 1.4, 47, 101)}" stroke="#4a3434" stroke-width="0.3"/>` +
    `<rect x="-1" y="-80" width="36" height="128" fill="#2e4a1e"/>${leaves}${oranges}` +
    `<path d="M-1 -80H34L33.4 2.6Q16 3.8 -1 3.2Z" fill="#4a4e5a"/>` +
    `<path d="M62 -80H101V8.6C94 7.6 86 6.4 78 4.6C72 3.2 66 1.6 62 0.4Z" fill="#1e1d22"/>` +
    `<rect x="33" y="7" width="64" height="6.6" fill="#f6eef0"/>${stripes}${scallops}` +
    `<rect x="33.6" y="13" width="0.8" height="34" fill="#d08850"/><rect x="90.6" y="13" width="0.8" height="34" fill="#d08850"/>` +
    garland +
    `<path d="M60.6 25.2C61.4 22 63.6 22 63.8 24.6C64 26.6 62 26.4 62.2 24.6M65 23.4C66.6 22.6 67.6 24 66.8 25.4C66 26.6 64.8 25.6 65.4 24.6M68.6 24.8C69.6 23 71.8 23.4 71.2 25.2C70.8 26.4 69 26.2 68.8 25.2H71.6" stroke="#f2b4b8" stroke-width="0.7" fill="none" stroke-linecap="round"/>` +
    `<rect x="-1" y="46.6" width="102" height="100" fill="url(#gd3)"/>` +
    crates +
    `<rect x="46.4" y="44.8" width="35.6" height="100" fill="#f2b8c0"/>` +
    `<path d="M64 60L52 46M64 60L58 45.4M64 60L64 45.2M64 60L70 45.4M64 60L76 46" stroke="#e48c9c" stroke-width="0.5"/>` +
    walkU('wm', 42.8, 18.8, 62, { top: '#f0ead0', bottom: '#ece6c8', hair: '#3a2a22', long: true, skin: '#dcae94', shoes: '#e8e2c8' }, 1.05) +
    `<path d="M40.4 24.8L36.6 22.2" stroke="#dcae94" stroke-width="0.9" stroke-linecap="round"/><rect x="35" y="20.2" width="1.1" height="2.2" rx="0.3" fill="#f2f2f2"/>` +
    `<ellipse cx="38.8" cy="21.4" rx="2.8" ry="0.9" fill="#ffffff" opacity="0.55"/>` +
    `<rect x="44.8" y="36.6" width="3.2" height="3.4" rx="0.6" fill="#ece0c4" stroke="#c8b898" stroke-width="0.2"/>`
  )
}

/** 紫红盖的白色软管（局部 11.6 × 47）：六角盖、上半截紫红渐白、尾巴压扁的封口在下面 */
function magentaTube(): string {
  return (
    `<defs><linearGradient id="t1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a82a5a"/><stop offset="0.12" stop-color="#c84a7a"/><stop offset="0.32" stop-color="#f2e8ec"/><stop offset="1" stop-color="#eceeee"/></linearGradient></defs>` +
    `<path d="M1.6 0.6H10L11.2 3V9.6H0.4V3Z" fill="#7e2a44"/><path d="M0.4 8.6H11.2V10.6H0.4Z" fill="#6a2238"/>` +
    `<path d="M0.6 10.4H11L11.6 44.6H0Z" fill="url(#t1)"/>` +
    `<rect x="-0.2" y="44.2" width="12" height="2.8" rx="0.3" fill="#e8eaea" stroke="#d0d4d4" stroke-width="0.1"/>` +
    `<path d="M4.4 26V38M5.8 25V39M7.2 27V37" stroke="#7a7a80" stroke-width="0.22"/>` +
    `<path d="M2 12V43" stroke="#ffffff" stroke-opacity="0.5" stroke-width="0.6"/>`
  )
}

/** 米色软管（局部 12.4 × 43）：封口在上，下半截渐成珊瑚粉，竖排几行字 */
function creamTube(): string {
  return (
    `<defs><linearGradient id="t2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#efe6d2"/><stop offset="0.55" stop-color="#efe6d2"/><stop offset="0.82" stop-color="#f4a0a4"/><stop offset="1" stop-color="#f08088"/></linearGradient></defs>` +
    `<rect x="0.2" y="0" width="12" height="3.2" rx="0.3" fill="#e6dac2"/><path d="${vlines(1, 11.6, 0.8, 0.3, 2.9)}" stroke="#d2c4a8" stroke-width="0.14"/>` +
    `<path d="M0.4 3H12L11.2 43H1.2Z" fill="url(#t2)"/>` +
    `<path d="M5 8V24M6.4 7V25M7.8 9V22" stroke="#6a6050" stroke-width="0.22"/>` +
    `<path d="M2 5V40" stroke="#ffffff" stroke-opacity="0.45" stroke-width="0.6"/>`
  )
}

/** 横躺的橙盖软管（局部 23.6 × 11.4）：盖子在左、封口在右，管身上一行橙色字 */
function orangeTube(): string {
  return (
    `<defs>${grad('t3', ['#ffffff', '#f0f0ee', '#d8d8d6'], true)}</defs>` +
    `<rect x="0" y="2" width="5.6" height="7.6" rx="1.4" fill="#e8560e"/><path d="M0.8 3.4H4.8" stroke="#ff8a4a" stroke-width="0.4"/>` +
    `<path d="M5.4 2.2L21.4 0.6V11L5.4 9.4Z" fill="url(#t3)"/>` +
    `<rect x="21.2" y="0.2" width="2.2" height="11.2" fill="#e6e6e4"/>` +
    `<path d="M8 4.8H16M8 6.6H13.4" stroke="#e8560e" stroke-width="0.5"/>`
  )
}

/** 细长的蜜桃色软管（局部 6.4 × 21.6）：封口在上、圆头在下，中间一块浅色标签 */
function peachTube(): string {
  return (
    `<defs>${grad('t4', ['#d88a6a', '#f4b496', '#e8a080'])}</defs>` +
    `<rect x="0.4" y="0" width="5.6" height="2" fill="#ecd0c0"/>` +
    `<path d="M0.6 1.8H5.8L6 19C6 20.6 4.8 21.6 3.2 21.6C1.6 21.6 0.4 20.6 0.4 19Z" fill="url(#t4)"/>` +
    `<rect x="1.2" y="6" width="4" height="6" rx="0.6" fill="#e8ead0" opacity="0.85"/><circle cx="3.2" cy="8.4" r="1" fill="#a8b870"/>`
  )
}

/** 一杯冰抹茶（俯拍）：透明杯沿、抹茶、几块冰，一只手从上面捏着杯沿 */
function matchaSvg(): string {
  const cubes: Pt[] = [[61.4, 9.4], [64.8, 9.6], [62.2, 12.8], [65.4, 12.8]]
  return (
    `<defs><radialGradient id="mt" cx="0.45" cy="0.45" r="0.6"><stop offset="0" stop-color="#b4dc6a"/><stop offset="1" stop-color="#74a438"/></radialGradient></defs>` +
    `<circle cx="63.2" cy="11.2" r="6.6" fill="#e8f0dc" stroke="#cfd8c4" stroke-width="0.2"/><circle cx="63.2" cy="11.2" r="5.8" fill="url(#mt)"/>` +
    cubes.map(([x, y], i) => `<rect x="${n2(x - 1.1)}" y="${n2(y - 1.1)}" width="2.2" height="2.2" rx="0.4" transform="rotate(${i * 23 + 10} ${x} ${y})" fill="#dcf2bc" fill-opacity="0.5" stroke="#ffffff" stroke-opacity="0.6" stroke-width="0.2"/>`).join('') +
    `<path d="M57.4 3.6C57.6 2 59 1.4 61 1.4C62.8 1.4 64.4 1.6 64.6 2.6C64.8 3.4 64 3.8 63 4.2L62 5C61.6 5.8 60.6 6.2 59.6 6C58.4 5.8 57.4 4.8 57.4 3.6Z" fill="#d8a888"/>` +
    `<path d="M59.4 3.2C60.6 2.8 62 2.8 63.2 3" stroke="#b88a6c" stroke-width="0.2" fill="none"/>`
  )
}

/** 右下的自拍大头：一头卷发、眨一只眼、叼着吸管喝抹茶（手捏着杯子，指甲是浅粉色），肩上一根白色蕾丝吊带 */
function sipSvg(): string {
  const r = rand(7)
  let curls = ''
  for (let i = 0; i < 30; i += 1) {
    const x = 71 + r() * 24
    const y = 14 + r() * 28
    curls += `M${n2(x)} ${n2(y)}a0.9 0.9 0 1 1 ${n2(0.6 + r() * 0.6)} ${n2(0.9)}`
  }
  return (
    `<defs>${vgrad('fs', 20, 44, '#ecc0aa', '#d89a84')}${vgrad('cupg', 44, 60, '#a8c87a', '#6a9a4a')}</defs>` +
    `<path d="M70 54C72 49 77 46.4 81 46L88 46C92 46.6 95 49.6 96.4 54L97.4 140H69Z" fill="#dca690"/>` +
    curlRing(83.2, 28.8, 11, 13.6, 130, 410, 26, 1.5, 2.3, '#3a2622', 3) +
    `<path d="M71.4 30C69.6 22 72 14.6 79 13.4C84 12.6 89.4 13.6 92.4 17C95.6 20.6 96.4 26 95.6 31C95 35 93.4 38 93.6 41.6C93.8 44 92.6 45.6 90.6 45.4C90.8 43 89.6 41 88.6 39.6L76 38C74.8 36.6 72.4 34 71.4 30Z" fill="#3a2622"/>` +
    `<path d="${curls}" stroke="#5a3c34" stroke-width="0.3" fill="none"/>` +
    `<path d="M82 13.6C81.4 12 82.4 11 83.4 11.8M86 13.4C86.2 11.8 87.6 11.4 88 12.6M89.6 14.6C90.4 13.4 91.6 13.6 91.6 14.8" stroke="#3a2622" stroke-width="0.5" fill="none" stroke-linecap="round"/>` +
    `<path d="M79.6 38H86L86.8 47H79Z" fill="#d89a84"/>` +
    `<path d="M81 20.4C86.6 20.2 89.4 24.6 89.2 30.4C89 36.4 86 41.6 81.6 42C77.2 42.2 74.2 37.6 73.8 31.8C73.4 25.6 75.8 20.6 81 20.4Z" fill="url(#fs)"/>` +
    `<path d="M74 27C73.6 22 76.6 19.4 80.6 19.2C85 19 88.6 21.4 89.4 26C87.4 23.6 85.2 23 82.4 23.4C80.6 22.2 77.6 23 76.6 24.8C75.6 25 74.6 25.8 74 27Z" fill="#3a2622"/>` +
    `<path d="M75.6 27.2Q77.4 26 79.4 26.8M83 26.6Q85.2 25.8 87.4 27" stroke="#3a2622" stroke-width="0.55" fill="none" stroke-linecap="round"/>` +
    `<path d="M75.8 29.4Q77.4 30.4 79.2 29.4" stroke="#2a1a18" stroke-width="0.4" fill="none" stroke-linecap="round"/>` +
    `<ellipse cx="85" cy="29.4" rx="1.5" ry="0.75" fill="#ffffff"/><circle cx="85" cy="29.4" r="0.6" fill="#4a3020"/>` +
    `<path d="M83.4 29.2Q85 28.2 86.8 29.2" stroke="#2a1a18" stroke-width="0.35" fill="none"/>` +
    `<path d="M81.6 30.6L81 34.2Q81.8 34.8 82.8 34.4" stroke="#c48270" stroke-width="0.3" fill="none"/>` +
    `<ellipse cx="81.6" cy="37.6" rx="1.6" ry="1.1" fill="#c8746a"/>` +
    `<path d="M81.6 37.4L82.6 47" stroke="#4a9a5a" stroke-width="0.7" stroke-linecap="round"/>` +
    `<path d="M74.4 45.4H90L88.8 62H75.6Z" fill="url(#cupg)" opacity="0.92"/>` +
    `<ellipse cx="82.2" cy="45.4" rx="7.8" ry="1.2" fill="#c8dca8" stroke="#ffffff" stroke-opacity="0.6" stroke-width="0.2"/>` +
    `<path d="M71 56C70.6 52 71.4 48.6 73.6 47L76.4 46.6C77.2 46.6 77.6 47.4 77.2 48L75.4 49.2L77.6 49.4C78.4 49.6 78.4 50.6 77.6 50.8L75.4 51.2L77.4 51.6C78.2 51.8 78.2 52.8 77.4 53L75.4 53.2L77 53.8C77.6 54.2 77.4 55 76.6 55.2L74.6 55.4L74.8 140H70Z" fill="#dcaa92"/>` +
    [[76.8, 47.2], [77.6, 50], [77.6, 52.2], [76.8, 54.4]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="0.6" ry="0.4" fill="#f4d4dc"/>`).join('') +
    `<path d="M93.4 47.6L95.4 58" stroke="#f4f0ec" stroke-width="1.2"/>`
  )
}

/** 举手机自拍的小人：白上衣、牛仔裤、长发，粉色手机挡着半张脸 */
function selfieKidSvg(): string {
  return (
    walkU('sg', 18, 27.6, 62, { top: '#f4efe4', bottom: '#7a96b4', hair: '#3a2820', long: true, skin: '#d8a88a', shoes: '#e8e8e8' }, 1.2) +
    `<path d="M15.6 34.6L14.6 31.2" stroke="#d8a88a" stroke-width="0.8" stroke-linecap="round"/>` +
    `<rect x="13.6" y="28.2" width="2.1" height="3.5" rx="0.3" fill="#e8a0b8"/>`
  )
}

const laDay: CoverPresetDef = {
  id: 'cv-zb03',
  name: '在洛杉矶的 24 小时',
  style: '照片底 · 白边抠图拼贴 · 手绘涂鸦',
  tags: ['vlog', 'travel', 'beauty', 'wide'],
  wide: true,
  build: (b) => {
    const doodles =
      heartD(13.4, 3.8, 3.4) +
      starD(17.6, 4.6, 1.3, 8) +
      'M21.4 10.6L23.2 9.4L22.6 11.6ZM23.6 13.2L25.8 12.4L24.4 14.6ZM20.8 14.4L22.4 15.2' +
      heartD(77.4, 14.8, 3) +
      starD(97.2, 13.6, 1.3, -6) +
      checkD(69.6, 5.6, 1.8) +
      'M85.4 13.8C84.6 12.6 85.6 11.6 86.4 12.4M88.2 12.8C88.4 11.6 89.6 11.4 89.8 12.4'
    return makeSpec(b, {
      bg: '#4a3a34',
      photo: boardArt(b, fruitStandSvg()),
      layers: [
        goods(b, 1, cbox(16.6, 28, 12.4, 43, -6), creamTube()),
        goods(b, 2, cbox(8.8, 25.4, 11.6, 47, -19), magentaTube()),
        goods(b, 3, cbox(32, 7.6, 6.4, 21.6, 30), peachTube()),
        uCell(b, '人像 2（换图后点「抠图」）', { x: 10.6, y: 25.4, w: 15.2, y2: WIDE }, selfieKidSvg(), WHITE_EDGE),
        goods(b, 4, { x: 0.4, y: 45.4, w: 23.6, h: 11.4, rot: -5 }, orangeTube()),
        uCell(b, '美食（换图后点「抠图」）', { x: 56.2, y: 1.2, w: 14.2, h: 17.4 }, matchaSvg(), WHITE_EDGE),
        uCell(b, '人像（换图后点「抠图」）', { x: 67.4, y: 12.2, w: 29.8, y2: WIDE }, sipSvg(), { edge: '#ffffff', ew: 0.8 }),
        fullPath(b, doodles, { name: '手绘涂鸦', ...DOODLE }),
        text(b, '在洛杉矶的 24 小时', { name: '主标题', x: 49.6, y: 41.6, size: 8.4, fitW: 77, ...WHITE_ITALIC })
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 04 离不开的好物：客厅照片当底图（灰绿色高柜、木门、右边白色厨房和窗、左下灰色沙发 + 橙色针织靠枕）；
// 坐在沙发上的女生（灰色卫衣、卷发扎马尾、双手合在胸前），抠图带一圈白色细描边；四周十件白边抠图小物，各自斜放：
// 玳瑁抓夹、精华滴管瓶、双色遮瑕、发圈卡、保温杯、腮红盘、球鞋、美甲片、喷雾、香水；中间一行白色斜体粗字
// ---------------------------------------------------------------------------

/** 底图：客厅 + 开放厨房 */
function livingRoomSvg(): string {
  return (
    `<defs>${vgrad('wl4', -20, 30, '#eeece6', '#dcd9d0')}</defs>` +
    `<rect x="-1" y="-80" width="102" height="220" fill="url(#wl4)"/>` +
    `<path d="M-1 16L9 4" stroke="#5a4630" stroke-width="0.8"/><path d="M1 14.6V26M4 11V26M7 7.4V26" stroke="#6a5640" stroke-width="0.3"/>` +
    `<rect x="19.6" y="2.6" width="13" height="42" fill="#f4f2ec"/><rect x="20.6" y="4" width="11" height="40" fill="#6e4a30"/>` +
    `<rect x="22" y="6" width="8.2" height="14" fill="none" stroke="#5a3a24" stroke-width="0.3"/><rect x="22" y="23" width="8.2" height="16" fill="none" stroke="#5a3a24" stroke-width="0.3"/>` +
    `<rect x="33" y="-80" width="29.6" height="110" fill="#8a9a86"/><rect x="32.4" y="-1" width="30.8" height="2" fill="#9aaa96"/>` +
    `<rect x="35" y="3" width="11.6" height="25" fill="none" stroke="#76866f" stroke-width="0.4"/><rect x="49" y="3" width="11.6" height="25" fill="none" stroke="#76866f" stroke-width="0.4"/>` +
    `<rect x="62.6" y="-80" width="38.4" height="92" fill="#f2f0ec"/>` +
    `<rect x="64.4" y="-6" width="10" height="16" fill="none" stroke="#dcd8d0" stroke-width="0.3"/><rect x="86" y="-6" width="13" height="16" fill="none" stroke="#dcd8d0" stroke-width="0.3"/>` +
    `<path d="M76 -80V1" stroke="#3a3a3a" stroke-width="0.15"/><path d="M73.4 3.8Q76 0.4 78.6 3.8Z" fill="#e8d8b0"/>` +
    `<ellipse cx="76" cy="4.6" rx="4" ry="1.4" fill="#fff4d8" opacity="0.7"/><ellipse cx="95" cy="2.4" rx="2" ry="0.8" fill="#ffffff"/>` +
    `<rect x="63.8" y="12.6" width="8.6" height="12" fill="#fafbfb"/><path d="M68.1 12.6V24.6M63.8 18.6H72.4" stroke="#e2e2e0" stroke-width="0.35"/>` +
    `<rect x="80" y="19.8" width="2.4" height="4.8" rx="0.6" fill="#e8eef0" opacity="0.85"/>` +
    `<path d="M80.6 20L79.4 17.6M81.2 19.8L81.6 16.6M81.8 20L83.2 17.8" stroke="#5a8a3a" stroke-width="0.25"/>` +
    `<ellipse cx="79.4" cy="17.2" rx="0.8" ry="1.1" fill="#f0a0b0"/><ellipse cx="81.6" cy="16.2" rx="0.8" ry="1.1" fill="#f4b4c0"/><ellipse cx="83.2" cy="17.4" rx="0.8" ry="1.1" fill="#ec98a8"/>` +
    `<rect x="56" y="24.6" width="45" height="2.2" fill="#f6f4f0"/><rect x="56" y="26.8" width="45" height="120" fill="#cfccc4"/>` +
    `<path d="${vlines(60, 100, 8, 28, 50)}" stroke="#bab6ae" stroke-width="0.3"/>` +
    `<rect x="72" y="50" width="29" height="100" fill="#5a3a1c"/>` +
    `<path d="M-1 24.4C6 23.6 16 23.6 23 24.6C25 25 26 27 26 30V140H-1Z" fill="#b6b0a6"/>` +
    `<path d="M11 24V40M-1 40H34" stroke="#a29c92" stroke-width="0.35"/>` +
    `<rect x="-1" y="40" width="34" height="100" fill="#c2bcb2"/>` +
    `<path d="M20.4 28.6C24 27 30 27.2 33.4 28.4L33.6 44.6C30 45.6 24 45.6 20.8 44.4Z" fill="#c45a2c"/>` +
    `<path d="M22.6 29V44.6M25 28.6V45M27.4 28.4V45M29.8 28.4V45M32 28.6V44.8" stroke="#a8481e" stroke-width="0.35" stroke-dasharray="0.6 0.4"/>` +
    `<path d="M48 40C56 38.6 66 38.6 73.4 40L74 140H48Z" fill="#c6c4c2"/>`
  )
}

/** 坐着的女生：卷发扎马尾（卷卷的发尾垂在右肩）、细发箍、灰色卫衣、双手合在胸前，膝盖并着 */
function sofaGirlSvg(): string {
  const r = rand(12)
  let curls = ''
  for (let i = 0; i < 14; i += 1) curls += `M${n2(54.4 + r() * 4.4)} ${n2(17 + r() * 13)}a0.8 0.8 0 1 1 ${n2(0.8)} ${n2(0.7)}`
  return (
    `<defs>${vgrad('sw4', 20, 60, '#aab2be', '#8a92a0')}${vgrad('fc4', 8, 23, '#ecc4b4', '#dcab98')}</defs>` +
    `<path d="M42.4 17C41 10 44 6.2 48.8 6C53.6 5.8 56.6 9.4 56.2 15C57.6 17 58.6 20 58.4 23.6C58.2 27 59.6 29.4 58.8 31C57.4 32.6 55.2 31.4 54.8 29C54.4 26.6 53.4 25 52.6 23.6L44.6 22.8C43.2 21.4 42.6 19.4 42.4 17Z" fill="#4a3022"/>` +
    `<path d="${curls}" stroke="#6a4a36" stroke-width="0.3" fill="none"/>` +
    `<path d="M28 56.4C28 48 30.4 32 34 27.4C36.4 24.4 41 22.8 45.2 22.2L52.8 22.2C57.4 22.8 62 24.4 64.6 27.8C67.6 31.8 70 44 71.6 50C72.4 53 72.6 55 72.4 56.6L72.6 140H27.6Z" fill="url(#sw4)"/>` +
    // 两只袖子从肩膀垂下来、手肘弯回胸前（颜色深一点，分得出胳膊和身子），膝盖并着
    `<path d="M35.4 26.6C33 31 32.4 37 34.4 40.4C36.6 43.4 41 42 44.2 37.4L47 33.4L45.6 30.6L41.4 34.6C39.6 36.2 38.4 35.4 38.4 33C38.6 30.6 38.8 28.6 38.4 27ZM63 26.6C65.4 31 66 37 64 40.4C61.8 43.4 57.4 42 54.2 37.4L51.4 33.4L52.8 30.6L57 34.6C58.8 36.2 60 35.4 60 33C59.8 30.6 59.6 28.6 60 27Z" fill="#9aa2b0" stroke="#7e8694" stroke-width="0.25"/>` +
    `<path d="M28 46.4C34 44 44 44.6 50 46.4C56 44.6 66 44 72 46.4" stroke="#7e8694" stroke-width="0.35" fill="none"/>` +
    `<path d="M46.4 19.8H51.6L52 23.4C50.6 24.4 47.4 24.4 46 23.4Z" fill="#d8a898"/>` +
    `<path d="M44.6 22.4C46.6 24.6 51.4 24.6 53.4 22.4" stroke="#7e8694" stroke-width="0.6" fill="none"/>` +
    `<path d="M49 8.4C52.6 8.4 54.4 11.2 54.2 15C54 18.6 52 21.6 49.2 21.8C46.4 21.8 44.2 18.8 44 15.2C43.8 11.2 45.6 8.4 49 8.4Z" fill="url(#fc4)"/>` +
    `<path d="M43.6 15C43.2 9.6 45.8 6.4 49 6.4C52.4 6.4 54.8 9.6 54.4 15C53.6 12 52.6 10.4 50.8 9.6L49 9.2C47.4 9.6 45.8 10.6 44.8 12.6C44.2 13.4 43.8 14.2 43.6 15Z" fill="#4a3022"/>` +
    `<path d="M43.8 13.6C43.2 16 43.4 18.6 44.2 20.6M54.2 13.6C54.8 16 54.8 18.4 54.2 20.4" stroke="#4a3022" stroke-width="0.6" fill="none"/>` +
    `<path d="M44.6 9.8Q49 7.4 53.6 9.8" stroke="#f4f4f4" stroke-width="0.35" fill="none"/>` +
    `<circle cx="44.1" cy="17.4" r="0.4" fill="#e0c070"/><circle cx="54" cy="17.4" r="0.4" fill="#e0c070"/>` +
    `<path d="M45.6 13.2Q46.8 12.6 47.8 13.1M50.4 13.1Q51.6 12.6 52.8 13.2" stroke="#4a3022" stroke-width="0.35" fill="none"/>` +
    `<ellipse cx="46.8" cy="14.6" rx="0.75" ry="0.42" fill="#ffffff"/><ellipse cx="51.6" cy="14.6" rx="0.75" ry="0.42" fill="#ffffff"/>` +
    `<circle cx="47.2" cy="14.6" r="0.3" fill="#3a2418"/><circle cx="52" cy="14.6" r="0.3" fill="#3a2418"/>` +
    `<path d="M49.4 15L49.1 17.4Q49.6 17.8 50.2 17.5" stroke="#c08a7a" stroke-width="0.25" fill="none"/>` +
    `<path d="M47.8 19.2Q49.2 19.9 50.6 19.2" stroke="#b86a62" stroke-width="0.4" fill="none" stroke-linecap="round"/>` +
    `<path d="M45.6 31.4C45.6 29.4 47.2 28 49.2 28C51.2 28 52.8 29.4 52.8 31.4C52.8 33.2 51.2 34.4 49.2 34.4C47.2 34.4 45.6 33.2 45.6 31.4Z" fill="#dcaa98"/>` +
    `<path d="M47.2 29V32.8M48.4 28.6V33.4M49.6 28.6V33.4M50.8 28.8V33.2" stroke="#c08e7c" stroke-width="0.2"/>`
  )
}

/** 十件小物（局部坐标，宽高照框）：抓夹、滴管瓶、双色遮瑕、发圈卡、保温杯、腮红盘、球鞋、美甲片、喷雾、香水 */
const HAUL: Array<{ box: BoxOpt; svg: string }> = [
  {
    box: cbox(12, 8.8, 16, 7.6, -14),
    svg:
      `<defs><linearGradient id="cl" x1="0" y1="0" x2="1" y2="0.3"><stop offset="0" stop-color="#b8401e"/><stop offset="0.5" stop-color="#e2905a"/><stop offset="1" stop-color="#c0502a"/></linearGradient></defs>` +
      `<path d="M2.4 0.6H13.6C14.9 0.6 15.6 1.4 15.6 2.6V5.2C15.6 6.4 14.9 7.2 13.6 7.2H2.4C1.1 7.2 0.4 6.4 0.4 5.2V2.6C0.4 1.4 1.1 0.6 2.4 0.6ZM3.6 2.8V5H12.4V2.8Z" fill="url(#cl)" fill-rule="evenodd"/>` +
      [[2, 3.4], [6, 1.6], [10, 6.1], [14.2, 3.8], [8.6, 1.5], [4.4, 6]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="0.9" ry="0.5" fill="#6a1e0c" opacity="0.5"/>`).join('') +
      `<path d="M2.6 1.4H13" stroke="#ffffff" stroke-opacity="0.35" stroke-width="0.3"/>`
  },
  {
    box: cbox(29, 7.6, 7, 11.2, -12),
    svg:
      `<rect x="2.6" y="0" width="1.8" height="3.4" rx="0.9" fill="#1e1e20"/><rect x="1.8" y="2.8" width="3.4" height="2" rx="0.2" fill="#2a2a2c"/>` +
      `<rect x="0.6" y="4.6" width="5.8" height="6.4" rx="0.6" fill="#f0f0f2" stroke="#d0d0d4" stroke-width="0.1"/>` +
      `<rect x="1.2" y="6" width="4.6" height="3.6" fill="#ffffff"/><path d="M1.8 6.8H5.2M1.8 7.6H4.6M2 8.6H5" stroke="#1e1e20" stroke-width="0.25"/>`
  },
  {
    box: cbox(69.6, 6.6, 20.4, 5.4, 11),
    svg:
      `<rect x="0" y="0.2" width="8.6" height="5" rx="0.4" fill="#cdb4d6"/><rect x="8.4" y="0.2" width="12" height="5" rx="0.4" fill="#e6c6a6"/>` +
      `<rect x="8.4" y="0.2" width="0.6" height="5" fill="#f4f0ec"/><path d="M11 2.7H18.6" stroke="#ffffff" stroke-width="0.4" opacity="0.8"/>` +
      `<rect x="0" y="0.2" width="20.4" height="0.9" rx="0.4" fill="#ffffff" opacity="0.3"/>`
  },
  {
    box: cbox(17.6, 22.4, 7.6, 13.4, 18),
    svg:
      `<rect x="0" y="0" width="7.6" height="13.4" rx="0.6" fill="#f6f8fa"/><rect x="0" y="3.4" width="7.6" height="7.6" fill="#1c2026"/>` +
      `<circle cx="3.8" cy="7.2" r="2.3" fill="#9adcec"/><circle cx="3.8" cy="7.2" r="1.4" fill="none" stroke="#c8f0f8" stroke-width="0.25"/>` +
      `<rect x="0" y="11" width="7.6" height="2.4" fill="#cfe6f2"/><path d="M1.2 1.4H6.4M1.8 2.3H5.8" stroke="#8a9aa8" stroke-width="0.22"/>`
  },
  {
    box: cbox(77.6, 21.6, 9.6, 17.6, 22),
    svg:
      `<defs>${grad('tb', ['#8e8884', '#c8c2be', '#8a8480'])}</defs>` +
      `<path d="M4.6 0.2H5.4L5.6 3H4.4Z" fill="#9a9490"/><rect x="1" y="2.6" width="6.4" height="2" rx="0.5" fill="#a8a29e"/>` +
      `<path d="M7.2 5.4C9.6 5.4 9.6 10.6 7.2 11" stroke="#9a948f" stroke-width="0.9" fill="none"/>` +
      `<path d="M1 4.4H7.4L6.6 17.4H1.8Z" fill="url(#tb)"/>`
  },
  {
    box: cbox(91.6, 18.2, 11, 15),
    svg:
      `<defs>${grad('bl', ['#b06860', '#9a524c', '#b46c64'])}</defs>` +
      `<rect x="0" y="0" width="11" height="6.6" rx="0.3" fill="#f0dcd4"/><rect x="0.6" y="0.6" width="9.8" height="5.4" fill="#ead2c8"/>` +
      `<path d="M3 3.2H8" stroke="#c4a49a" stroke-width="0.25"/>` +
      `<rect x="0" y="6.6" width="11" height="8.4" rx="0.3" fill="#ecd6cc"/><rect x="1.4" y="7.8" width="8.2" height="6" fill="url(#bl)"/>`
  },
  {
    box: cbox(13.6, 48.6, 19.6, 8.4, -12),
    svg:
      `<path d="M0.8 6.4C0.6 4.6 1 3 2 2.2C3.6 1.6 5.6 2 7 1.6L9 0.6C11 1.8 13.4 3 16 3.8C18 4.4 19.2 5.2 19.2 6.4Z" fill="#f6f6f4"/>` +
      `<path d="M15 3.6C17 4.2 19 5 19.2 6.2H15.4Z" fill="#d8d8d4"/><path d="M0.8 2.6C1.6 2.2 2.4 2.2 2.8 2.4L2.6 6.2H0.8Z" fill="#202020"/>` +
      `<path d="M7.6 2.2L10.4 6.2M9.2 1.8L12.2 6.2M10.8 2.2L13.8 6.2" stroke="#151515" stroke-width="0.7"/>` +
      `<path d="M0.4 6.2H19.4V7.4C19.4 8 18.8 8.4 18 8.4H1.4C0.8 8.4 0.4 8 0.4 7.4Z" fill="#8a6a48"/>`
  },
  {
    box: cbox(35.8, 48.6, 9.6, 11.4, -8),
    svg:
      `<rect x="0" y="0" width="9.6" height="11.4" rx="0.3" fill="#f8f4f4" stroke="#e0d4d4" stroke-width="0.1"/>` +
      [0, 1, 2, 3]
        .flatMap((i) => [0, 1, 2].map((j) => `<rect x="${n2(1.1 + i * 2)}" y="${n2(1.1 + j * 2.4)}" width="1.4" height="2" rx="0.6" fill="#ecc0c0"/>`))
        .join('') +
      `<rect x="0" y="8.4" width="9.6" height="3" fill="#f6c8d4"/><path d="M1.4 9.4H5.6M1.4 10.4H7" stroke="#3a2a30" stroke-width="0.3"/>`
  },
  {
    box: cbox(62.2, 48.2, 7.6, 16.4, 16),
    svg:
      `<defs>${grad('sp9', ['#dcdcdc', '#ffffff', '#f2f2f2', '#d4d4d4'])}</defs>` +
      `<path d="M2.6 0.4H5.4V2.4H6.8V3.2H2.6Z" fill="#f2f2f2" stroke="#d4d4d4" stroke-width="0.1"/><rect x="2.6" y="3" width="2.8" height="1.8" fill="#e8e8e8"/>` +
      `<path d="M1.4 4.8H6.6C7.2 4.8 7.4 5.4 7.4 6V15.4C7.4 16 7 16.4 6.4 16.4H1.6C1 16.4 0.6 16 0.6 15.4V6C0.6 5.4 0.8 4.8 1.4 4.8Z" fill="url(#sp9)"/>`
  },
  {
    box: cbox(83.6, 47.6, 10.4, 13.2, -16),
    svg:
      `<defs>${grad('pf10', ['#e4b4b2', '#f8dcda', '#e8bcba'])}</defs>` +
      `<rect x="3.6" y="0" width="3.2" height="3.2" rx="0.4" fill="#f0cccc"/><rect x="4.2" y="3" width="2" height="1" fill="#e0b8b8"/>` +
      `<rect x="0.6" y="3.8" width="9.2" height="9.4" rx="1.2" fill="url(#pf10)"/><path d="M1.8 5V12" stroke="#ffffff" stroke-opacity="0.55" stroke-width="0.6"/>`
  }
]

const mustHaves: CoverPresetDef = {
  id: 'cv-zb04',
  name: '离不开的好物',
  style: '客厅照片 · 白描边人像 + 十件抠图好物',
  tags: ['beauty', 'daily', 'wide'],
  wide: true,
  build: (b) =>
    makeSpec(b, {
      bg: '#dcd9d0',
      photo: boardArt(b, livingRoomSvg()),
      layers: [
        uCell(b, '人像（换图后点「抠图」）', { x: 25.6, y: 5.4, w: 48.4, y2: WIDE }, sofaGirlSvg(), { edge: '#ffffff', ew: 0.35 }),
        HAUL.map((it, i) => goods(b, i + 1, it.box, it.svg)),
        text(b, '离不开的好物', { name: '主标题', x: 50.5, y: 35.2, size: 10.4, fitW: 64, ...WHITE_ITALIC })
      ]
    })
}

// ---------------------------------------------------------------------------
// 05 发光身体护理流程：暖米色室内当底图（下半截浅木色竖条纹柜，左边红色小架子和一摞盒子，右边一盆绿植）；
// 中间裹着白浴巾、卷发盘起来的女生（白边抠图），一只手举着身体乳、一只手拿着身体油；四周七件白边抠图产品：
// 磨砂膏罐、身体乳按压瓶、软管、身体油、深色香水按压瓶、粉色喷雾、白色慕斯罐；旁边几行白色斜体小标注，顶部白色斜体超粗大字
// ---------------------------------------------------------------------------

/** 底图：米色墙、竖条纹木柜、红色小架子 + 一摞盒子、白盆绿植 */
function bodyRoomSvg(): string {
  const r = rand(5)
  let leaves = ''
  for (let i = 0; i < 30; i += 1) {
    const a = -Math.PI * (0.05 + r() * 0.9)
    const len = 4 + r() * 7
    const x = 68.6 + Math.cos(a) * len
    const y = 25 + Math.sin(a) * len * 0.9
    leaves += `<ellipse cx="${n2(x)}" cy="${n2(y)}" rx="${n2(1.8 + r() * 1.4)}" ry="${n2(0.7 + r() * 0.4)}" transform="rotate(${Math.round((a * 180) / Math.PI + (r() - 0.5) * 30)} ${n2(x)} ${n2(y)})" fill="${i % 3 ? '#2e4a1e' : '#466a2a'}"/>`
  }
  return (
    `<defs>${vgrad('wl5', -10, 34, '#dccab2', '#c8ae92')}${vgrad('cb5', 34, 60, '#dcae8c', '#c89070')}</defs>` +
    `<rect x="-1" y="-80" width="102" height="220" fill="url(#wl5)"/>` +
    `<ellipse cx="86" cy="6" rx="22" ry="14" fill="#ecdecc" opacity="0.6"/>` +
    `<rect x="2.6" y="27.4" width="16" height="2.8" fill="#eedcd8"/><rect x="3.2" y="30.2" width="15" height="3.4" fill="#e6c8c0"/>` +
    `<path d="M16.6 30.4V20.4C16.6 19 18 18.4 20.4 18.4C22.8 18.4 24.4 19 24.4 20.4V30.4Z" fill="#d8463a"/>` +
    leaves +
    `<path d="M62 24.2H75.4L74.4 34H63Z" fill="#ece6dc"/>` +
    `<rect x="-1" y="33.4" width="102" height="1.6" fill="#ead2b6"/><rect x="-1" y="35" width="102" height="110" fill="url(#cb5)"/>` +
    `<path d="${vlines(0, 100, 1.5, 35, 140)}" stroke="#b88466" stroke-width="0.35"/>` +
    `<path d="${vlines(0.5, 100, 1.5, 35, 140)}" stroke="#ecc4a4" stroke-width="0.2"/>`
  )
}

/** 主播：卷发盘起来（两边垂几缕卷发）、笑出牙、光着的肩膀、白浴巾裹到胸口；左手举到左边、右手垂在右下 */
function towelGirlSvg(): string {
  const r = rand(9)
  let curls = ''
  for (let i = 0; i < 18; i += 1) curls += `M${n2(39.4 + r() * 20)} ${n2(12.6 + r() * 8)}a1 1 0 1 1 ${n2(0.8 + r() * 0.6)} ${n2(1)}`
  return (
    `<defs>${vgrad('sk5', 14, 56, '#eab292', '#d4906e')}</defs>` +
    curlRing(49.4, 21.6, 9.2, 8.6, 165, 375, 16, 1.3, 2, '#6a3a24', 8) +
    `<path d="M38.6 30C36 22 38.6 13.4 46 11.8C52.4 10.4 58.8 13.4 60.4 20C61.6 25 60.4 30 58.6 33.4L40.6 33.6C39.8 32.6 39.2 31.4 38.6 30Z" fill="#6a3a24"/>` +
    `<path d="${curls}" stroke="#8a5236" stroke-width="0.35" fill="none"/>` +
    `<path d="M28 56C28.4 47 31.4 40.4 37.6 38.4C40.6 37.4 43.6 36.8 45.4 35.6L53.4 35.6C55.6 36.8 58.6 37.4 62 38.4C68.4 40.4 71.4 46 72 52L73 140H27Z" fill="url(#sk5)"/>` +
    `<path d="M40 40.6Q44 41.6 47.4 40.2M51.6 40.2Q55 41.6 59 40.6" stroke="#c07c5c" stroke-width="0.3" fill="none"/>` +
    `<path d="M45.2 30H53.6L54 37C51.6 38.6 47.4 38.6 45 37Z" fill="#d89070"/>` +
    // 左胳膊举到左边（手握着身体乳）、右手垂在右下
    `<path d="M29.6 50.6C27 48 24 45.4 21 43.6L18.4 41.6L21.4 37.6L24.6 40.2C28 42 31.4 43.4 34.4 44.6Z" fill="url(#sk5)"/>` +
    `<path d="M18.6 41.8C16.6 41.6 15.4 40.6 15.6 39.6C15.8 38.8 16.8 38.6 17.6 39L19.4 39.8ZM19.4 39.4C17.6 38.8 16.8 37.8 17.2 37C17.6 36.4 18.4 36.4 19.2 36.8L21.2 37.8Z" fill="#dc9a78"/>` +
    `<path d="M68 56.4C66.4 54.6 65.4 52.4 65.6 50.4C65.8 48.8 67 48 68.4 48.4L70.8 49.4C71.8 50.6 72.4 52.6 72.4 55L72.6 140H67.6Z" fill="url(#sk5)"/>` +
    `<path d="M29 50.6C36 48.4 44 49.6 50 50.6C57 49.4 64 48.4 71.4 50.4L72.6 140H28.4Z" fill="#eeeaea"/>` +
    `<path d="M34 52.6Q42 51.4 50 53M52 53Q60 51.6 68 52.6" stroke="#d8d2d4" stroke-width="0.4" fill="none"/>` +
    `<path d="M49.2 15.8C54 15.6 56.8 19.6 56.6 25C56.4 30.4 53.4 35.4 49.4 35.8C45.4 35.8 42.4 31 42.2 25.4C42 19.8 44.4 16 49.2 15.8Z" fill="#e8b294"/>` +
    `<path d="M42.2 23.4C41.8 17.6 45 14 49.4 14C53.8 14 57 17.6 56.6 23.2C55.4 19.6 52.8 17.4 49.6 17.2C46.4 17.2 43.6 19.4 42.2 23.4Z" fill="#6a3a24"/>` +
    `<path d="M41.6 23.4C40.4 26 41.8 28 40.8 30.4C40 32.4 41 34 40.4 35.6M57.4 23.4C58.6 26 57.2 28.4 58.4 30.8C59.2 32.6 58.4 34.4 59.2 36" stroke="#6a3a24" stroke-width="0.6" fill="none" stroke-linecap="round"/>` +
    `<ellipse cx="44.4" cy="28.8" rx="2" ry="1.1" fill="#f09a80" opacity="0.35"/><ellipse cx="54.2" cy="28.8" rx="2" ry="1.1" fill="#f09a80" opacity="0.35"/>` +
    `<path d="M43.8 22.4Q45.8 21.2 47.8 22M51 22Q53 21.2 55 22.4" stroke="#5a3020" stroke-width="0.5" fill="none" stroke-linecap="round"/>` +
    `<path d="M44.2 24.8Q45.8 23.8 47.4 24.8M51.4 24.8Q53 23.8 54.6 24.8" stroke="#2a1a14" stroke-width="0.45" fill="none" stroke-linecap="round"/>` +
    `<path d="M49.6 25.6L49 29Q49.6 29.6 50.6 29.2" stroke="#c47e60" stroke-width="0.3" fill="none"/>` +
    `<path d="M45.6 31C47.4 33.6 51.4 33.6 53.4 31C51.4 31.6 47.6 31.6 45.6 31Z" fill="#ffffff" stroke="#c46a5a" stroke-width="0.35"/>`
  )
}

/** 七件身体护理产品（局部坐标，宽高照框） */
const BODY_CARE: Array<{ box: BoxOpt; svg: string }> = [
  {
    // 磨砂膏罐：桃橙色螺纹盖、粉白罐身
    box: { x: 3.8, y: 15.2, w: 13.6, h: 13.8, rot: -4 },
    svg:
      `<defs>${grad('lid5', ['#c8682a', '#f2a464', '#e08848', '#c0602a'])}${grad('jar5', ['#e4c8c0', '#f8eae4', '#e6ccc4'])}</defs>` +
      `<path d="M0.8 5.4H12.8V12C12.8 13 12 13.6 11 13.6H2.6C1.6 13.6 0.8 13 0.8 12Z" fill="url(#jar5)"/>` +
      `<rect x="0.2" y="0.8" width="13.2" height="5" rx="0.8" fill="url(#lid5)"/><ellipse cx="6.8" cy="0.9" rx="6.4" ry="0.7" fill="#f4b070"/>` +
      `<path d="${vlines(1, 12.6, 0.6, 1.4, 5.6)}" stroke="#a04a1a" stroke-opacity="0.22" stroke-width="0.12"/>` +
      `<path d="M3 8H10.6" stroke="#b07060" stroke-width="0.9"/><path d="M3.6 9.8H10M4.4 11.2H9.2" stroke="#c08a7a" stroke-width="0.3"/>`
  },
  {
    // 身体乳按压瓶：粉色按压头、白瓶身、粉色圆标和几行粉字
    box: cbox(23.2, 35, 14, 27, 18),
    svg:
      `<defs>${grad('lt5', ['#e6e0dc', '#ffffff', '#f2ece8', '#dad4d0'])}</defs>` +
      `<path d="M5.4 0.6H8.6V2.2H11.4V3.4H8.6V5.6H5.4Z" fill="#e8508a"/>` +
      `<rect x="4.6" y="5.2" width="4.8" height="2.4" rx="0.3" fill="#f4f0ee" stroke="#ded8d4" stroke-width="0.1"/>` +
      `<path d="M3 7.4H11C12.4 7.4 13.4 8.6 13.4 10V25C13.4 26.2 12.6 27 11.4 27H2.6C1.4 27 0.6 26.2 0.6 25V10C0.6 8.6 1.6 7.4 3 7.4Z" fill="url(#lt5)"/>` +
      `<circle cx="7" cy="11.6" r="2.4" fill="#e85a94"/>` +
      `<path d="M3 15.6H11M3.4 17H10.6" stroke="#e85a94" stroke-width="0.6"/><path d="M3.6 18.6H10.4M4 19.8H10" stroke="#f090b4" stroke-width="0.3"/>` +
      `<path d="${heartD(4, 23.4, 1.4)}Z" fill="#f090b4"/>`
  },
  {
    // 软管：封口在上、白管身、一大块淡紫标签、白盖在下
    box: cbox(7.4, 43.2, 8.4, 18.4, -18),
    svg:
      `<rect x="0" y="0" width="8.4" height="1.6" fill="#e8e6ea"/><path d="${vlines(0.6, 8, 0.7, 0.2, 1.4)}" stroke="#cfccd4" stroke-width="0.12"/>` +
      `<path d="M0.2 1.4H8.2L7 15.4H1.4Z" fill="#f4f2f6"/><path d="M0.6 5H7.8L7.3 12H1.1Z" fill="#b8a8cc"/>` +
      `<rect x="1.4" y="2.4" width="1.6" height="1.2" fill="#c02a2a"/><path d="M2 7.6H6.2M2.2 9H5.8" stroke="#ffffff" stroke-width="0.35"/>` +
      `<rect x="1.2" y="15.2" width="6" height="3.2" rx="0.4" fill="#e8e8ec"/>`
  },
  {
    // 身体油：玫红螺纹盖、亮粉瓶身、竖排几行深粉字
    box: cbox(66.8, 45, 7.6, 23, -55),
    svg:
      `<defs>${grad('oil5', ['#f04c90', '#ff8cc0', '#f2589a'])}</defs>` +
      `<rect x="1.2" y="0" width="6" height="5.6" rx="0.8" fill="#e83c84"/><path d="${vlines(1.8, 6.6, 0.6, 0.4, 5.2)}" stroke="#b82060" stroke-opacity="0.4" stroke-width="0.14"/>` +
      `<rect x="0.4" y="5.2" width="7.6" height="17.8" rx="1" fill="url(#oil5)"/>` +
      `<path d="M3.4 9V17M4.8 8V19" stroke="#c82a6a" stroke-width="0.5"/><path d="M1.6 7V21" stroke="#ffffff" stroke-opacity="0.4" stroke-width="0.5"/>`
  },
  {
    // 深棕玻璃按压瓶（香氛身体乳）：黑色按压头、小白标签
    box: cbox(75.4, 41.8, 9.4, 15.6, -30),
    svg:
      `<defs>${grad('br5', ['#2a1210', '#5e2c26', '#3a1a16'])}</defs>` +
      `<path d="M3.2 0.4H6V1.6H8.4V2.6H6V4.2H3.2Z" fill="#1a1414"/><rect x="2.4" y="3.8" width="4.6" height="1.6" fill="#2a2020"/>` +
      `<rect x="0.6" y="5.2" width="8.2" height="10.4" rx="0.9" fill="url(#br5)"/>` +
      `<rect x="2.2" y="8.2" width="5" height="3.6" fill="#e8e0d8" opacity="0.85"/><path d="M3 9.4H6.4M3.2 10.6H6" stroke="#4a3a30" stroke-width="0.2"/>`
  },
  {
    // 粉色喷雾：白盖、淡粉瓶身、一竖绿色大字
    box: cbox(80.2, 26.6, 7.4, 21.6, -6),
    svg:
      `<defs>${grad('ps5', ['#eebac2', '#fadadf', '#eab2ba'])}</defs>` +
      `<rect x="1.2" y="0" width="5" height="3.4" rx="0.6" fill="#ecebeb"/>` +
      `<rect x="0.6" y="3.2" width="6.2" height="18.4" rx="0.8" fill="url(#ps5)"/>` +
      `<path d="M3.2 9V16.4" stroke="#2e8a46" stroke-width="1.1"/><path d="M4.9 10V15" stroke="#2e8a46" stroke-width="0.3"/>`
  },
  {
    // 白色慕斯罐：透明盖、米白罐身、粉色圆标、一道淡紫色带
    box: cbox(91.6, 37.6, 8.6, 25, 14),
    svg:
      `<defs>${grad('wf5', ['#e8e4d6', '#fbf9f0', '#e2ded0'])}</defs>` +
      `<path d="M1.4 0.4H7.2L7.6 4.8H1Z" fill="#e8ecec" stroke="#cfd4d4" stroke-width="0.12"/>` +
      `<rect x="0.6" y="4.6" width="7.4" height="20.4" rx="0.6" fill="url(#wf5)"/>` +
      `<circle cx="4.3" cy="9.6" r="2" fill="#e85a94"/><path d="M2 13.6H6.6M2.4 14.8H6.2M2.4 16H6" stroke="#6a5a7a" stroke-width="0.3"/>` +
      `<rect x="0.6" y="17.6" width="7.4" height="1.2" fill="#b8a8cc"/>`
  }
]

const glowBody: CoverPresetDef = {
  id: 'cv-zb05',
  name: '发光身体护理流程',
  style: '暖米室内 · 白边抠图 + 斜体小标注',
  tags: ['beauty', 'wide'],
  wide: true,
  build: (b) => {
    const tag = { size: 1.9, font: 'sans', weight: 500, italic: true, color: '#ffffff', shadow: 0.5, shadowColor: 'rgba(60,30,10,0.55)' }
    return makeSpec(b, {
      bg: '#c8ae92',
      photo: boardArt(b, bodyRoomSvg()),
      layers: [
        uCell(b, '人像（换图后点「抠图」）', { x: 12.6, y: 11, w: 62.4, y2: WIDE }, towelGirlSvg(), WHITE_EDGE),
        BODY_CARE.map((it, i) => goods(b, i + 1, it.box, it.svg)),
        fullPath(b, 'M29.4 21.2C30.2 22.4 29.8 23.6 28.6 24.4M28.2 23.4L28.6 24.4L29.6 24.2', { name: '小箭头', ...DOODLE, sw: 0.22 }),
        text(b, '爆款身体乳', { name: '标注 1', x: 27.6, y: 19.6, ...tag }),
        text(b, '敏感肌可用！', { name: '标注 2', x: 91.4, y: 21.2, ...tag }),
        text(b, '开架平价', { name: '标注 3', x: 70.2, y: 31.2, ...tag }),
        text(b, '↓ ↓ ↓', { name: '标注 3 箭头', x: 69.6, y: 33.4, ...tag, size: 1.6 }),
        text(b, '最爱身体油', { name: '标注 4', x: 57.2, y: 51.8, ...tag }),
        text(b, '发光身体护理流程', { name: '主标题', x: 50, y: 6.9, size: 10.6, fitW: 92, ...WHITE_ITALIC, shadowColor: 'rgba(70,40,20,0.6)' })
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 06 整理前 vs 整理后：左半张乱糟糟的化妆品抽屉照片（深色底上堆着粉底瓶、金色管、银色亮片粉饼、紫色圆球），
// 右半张整整齐齐的亚克力货架照片（白色隔板上一排排粉嫩的瓶子、爱心粉饼、珊瑚色气垫、贝壳粉饼）；
// 中间抠图女生（深棕长发、粉色上衣红色 V 领滚边），左手摊开往左边一指；左右上方粉色圆润粗字 + 白色粗描边 + 深色投影
// ---------------------------------------------------------------------------

/** 左半张：深色抽屉里堆成一片的化妆品（更高的版面上下接着堆） */
function clutterSvg(): string {
  const r = rand(21)
  const tones = ['#c8a070', '#b88a58', '#e2c8a8', '#ecdccb', '#d8b898', '#f0e4d8', '#a87848']
  let more = ''
  for (const y0 of [-56, -30, 58, 84]) {
    for (let x = 0; x < 50; x += 6.4 + r() * 2) {
      const h = 18 + r() * 6
      more += `<rect x="${n2(x)}" y="${n2(y0 + r() * 3)}" width="${n2(5 + r() * 2)}" height="${n2(h)}" rx="0.8" fill="${tones[Math.floor(r() * tones.length)] ?? '#c8a070'}"/>`
      if (r() < 0.4) more += `<circle cx="${n2(x + 4)}" cy="${n2(y0 + h * 0.8)}" r="${n2(4 + r() * 2)}" fill="url(#sv)"/>`
    }
  }
  const bottles: Array<[number, number, number, string]> = [
    [1, 6.4, 0, '#c8a070'], [8, 8.6, -1, 'url(#bt6)'], [17.6, 4.4, 1, '#d8b88a'], [22.6, 6.4, 0.6, '#e2c8a8'], [29.6, 7, -0.4, '#ecdccb'], [37.6, 6, 0.4, '#f0e4d8'], [44.4, 6, 0, '#d8b898']
  ]
  return (
    `<defs>` +
    `<radialGradient id="sv" cx="0.4" cy="0.35" r="0.7"><stop offset="0" stop-color="#f6f4f0"/><stop offset="0.6" stop-color="#c8c2bc"/><stop offset="1" stop-color="#8a847e"/></radialGradient>` +
    `<radialGradient id="pu" cx="0.4" cy="0.35" r="0.7"><stop offset="0" stop-color="#dcd0e8"/><stop offset="1" stop-color="#8a78a0"/></radialGradient>` +
    `${grad('bt6', ['#a8783e', '#d8b07a', '#b8884a'])}${grad('gd6', ['#a8803a', '#ecc87a', '#b8903e'])}` +
    `<pattern id="gl" width="0.9" height="0.9" patternUnits="userSpaceOnUse"><circle cx="0.45" cy="0.45" r="0.2" fill="#ffffff" opacity="0.65"/></pattern>` +
    `</defs>` +
    `<rect x="-1" y="-80" width="52" height="220" fill="#2a2018"/>${more}` +
    bottles.map(([x, w, top, c]) => `<rect x="${x}" y="${top}" width="${w}" height="${n2(14 - top)}" rx="0.8" fill="${c}"/><path d="M${n2(x + 1)} ${n2(top + 4)}H${n2(x + w - 1)}" stroke="#4a3a2a" stroke-width="0.35" opacity="0.6"/>`).join('') +
    `<circle cx="5" cy="13" r="4.4" fill="#f0eae4"/>` +
    `<circle cx="34" cy="13.6" r="6.8" fill="#f2ece4" stroke="#2a2a2a" stroke-width="0.4"/><circle cx="34" cy="13.6" r="5.8" fill="#ece2d4"/>` +
    `<ellipse cx="30.4" cy="21.4" rx="6.4" ry="6" fill="#c89048"/>` +
    `<rect x="3.6" y="14" width="4" height="22" fill="url(#gd6)"/><rect x="7.8" y="16" width="4" height="18" fill="url(#gd6)"/>` +
    `<rect x="13.4" y="15" width="3" height="18" fill="#e8d0b0"/><rect x="0" y="22" width="3.4" height="14" fill="#d8b890"/>` +
    `<ellipse cx="24" cy="27.6" rx="5.6" ry="4.6" fill="url(#sv)"/>` +
    `<ellipse cx="29.6" cy="31.4" rx="4.8" ry="3.6" fill="#e8d8a0"/>` +
    `<ellipse cx="40" cy="30" rx="6" ry="5" fill="#d8ccc0"/><ellipse cx="44" cy="44" rx="7" ry="6" fill="url(#sv)"/>` +
    `<g transform="rotate(-24 16.6 34.8)"><ellipse cx="16.6" cy="34.8" rx="7.6" ry="8.8" fill="url(#sv)" stroke="#e8e4de" stroke-width="0.4"/><ellipse cx="16.6" cy="34.8" rx="6.6" ry="7.8" fill="url(#gl)"/></g>` +
    `<circle cx="6" cy="50" r="7.6" fill="url(#sv)"/><circle cx="6" cy="50" r="5.4" fill="none" stroke="#5a5450" stroke-width="0.4" stroke-dasharray="1 0.6"/>` +
    `<path d="M3.6 48L6 52L8.4 48M6 46V52" stroke="#4a4440" stroke-width="0.4" fill="none"/>` +
    `<circle cx="24.4" cy="50.4" r="7.4" fill="url(#pu)"/>` +
    `<ellipse cx="35" cy="52" rx="5" ry="4" fill="#c8b0a0"/>`
  )
}

/** 右半张：白色亚克力隔板货架（隔板在 13.2 / 26.8 / 41.2，更高的版面上下再加几层） */
function shelfSvg(): string {
  const r = rand(17)
  const pastel = ['#f0c8d4', '#f6dce2', '#e8c8c8', '#d8e8e0', '#f4e0d4', '#e4d4ec', '#fae8ec']
  let shelves = ''
  for (const y of [-27.4, -13.8, 13.2, 26.8, 41.2, 69.4, 83]) shelves += `<rect x="49" y="${y}" width="52" height="0.9" fill="#ffffff"/><rect x="49" y="${n2(y + 0.9)}" width="52" height="0.6" fill="#e2d4d4"/>`
  let more = ''
  for (const base of [-27.4, -13.8, 0, 69.4, 83, 96.6]) {
    for (let x = 50.6; x < 99; x += 4.6 + r() * 3) {
      const h = 7 + r() * 5
      more += `<rect x="${n2(x)}" y="${n2(base - h)}" width="${n2(3.4 + r() * 2.4)}" height="${n2(h)}" rx="0.6" fill="${pastel[Math.floor(r() * pastel.length)] ?? '#f0c8d4'}"/>`
    }
  }
  const heart = 'M79.4 41C73.6 37.6 70.4 34.6 70.4 31.8C70.4 29.6 72 28.2 74.2 28.2C76.4 28.2 78.2 29.4 79.4 31.4C80.6 29.4 82.4 28.2 84.6 28.2C86.8 28.2 88.4 29.6 88.4 31.8C88.4 34.6 85.2 37.6 79.4 41Z'
  return (
    `<defs><radialGradient id="ht" cx="0.4" cy="0.35" r="0.7"><stop offset="0" stop-color="#ffe0e8"/><stop offset="1" stop-color="#f4a8bc"/></radialGradient></defs>` +
    `<rect x="49" y="-80" width="52" height="220" fill="#f4ecec"/>${more}` +
    // 第一层：四格眼影盘、两个小瓶、深色圆盒气垫
    `<rect x="51.6" y="1.6" width="12.6" height="11.4" rx="0.4" fill="#e8d4cc"/>` +
    `<rect x="52.6" y="2.6" width="5" height="4.4" fill="#e8c0b8"/><rect x="58.2" y="2.6" width="5" height="4.4" fill="#f0d8cc"/><rect x="52.6" y="7.6" width="5" height="4.4" fill="#d8b0a8"/><rect x="58.2" y="7.6" width="5" height="4.4" fill="#f4e0d8"/>` +
    `<rect x="65" y="2.8" width="4" height="10.4" rx="0.6" fill="#f0d8d8"/><rect x="69.8" y="1" width="3.6" height="12.2" rx="0.6" fill="#e8c4cc"/>` +
    `<circle cx="89" cy="4.6" r="5.6" fill="#3a3030"/><circle cx="89" cy="4.6" r="4.4" fill="#e8d8c0"/>` +
    `<rect x="95.2" y="2" width="5" height="11.2" rx="0.6" fill="#f4e8e4"/>` +
    // 第二层：薄荷盖粉瓶、薄荷色瓶、雕花粉色香水、白色软管
    `<rect x="62.4" y="8.4" width="5.4" height="4.2" rx="0.6" fill="#cfe8c4"/><rect x="62.4" y="12.4" width="5.4" height="14.2" rx="0.4" fill="#e8c8c8"/>` +
    `<rect x="69.6" y="13.6" width="7.2" height="6" fill="#a8d6cc"/><rect x="69.6" y="19.4" width="7.2" height="7.2" fill="#ecd4d4"/>` +
    `<rect x="78.4" y="12" width="7.4" height="14.6" rx="1" fill="#f2c8d2"/><circle cx="82.1" cy="17.6" r="1.6" fill="none" stroke="#d8b070" stroke-width="0.35"/>` +
    `<rect x="86.6" y="9.6" width="6.6" height="17" rx="0.6" fill="#faf6f4" stroke="#e4dcd8" stroke-width="0.15"/>` +
    `<rect x="94" y="11" width="6.4" height="15.6" fill="#f0c4cc"/>` +
    `<circle cx="55" cy="22.4" r="3.6" fill="#e6d6e6"/><path d="M52 21L55 18.8L58 21L56.8 25.4H53.2Z" fill="none" stroke="#ffffff" stroke-width="0.25"/>` +
    // 第三层：小粉瓶、爱心粉饼、珊瑚色气垫
    `<rect x="52.6" y="29" width="3.4" height="12" rx="0.5" fill="#f0c8d4"/><rect x="57" y="31" width="3.4" height="10" rx="0.5" fill="#f4d8de"/><rect x="61.4" y="33" width="6" height="8" rx="0.6" fill="#f6e0e4"/>` +
    `<path d="${heart}" fill="url(#ht)"/><path d="M73.6 31.4C74.4 30.2 75.6 29.8 76.6 30" stroke="#ffffff" stroke-width="0.5" fill="none" stroke-linecap="round"/>` +
    `<circle cx="95.4" cy="35" r="6" fill="#f4a4a0"/><circle cx="95.4" cy="35" r="4.4" fill="none" stroke="#e88884" stroke-width="0.3"/>` +
    // 第四层：贝壳粉饼、雕花圆盒、粉盒
    `<path d="M70.4 55.6C69.6 50 72.4 45.2 76.4 45.2C80.4 45.2 83.2 50 82.4 55.6Z" fill="#c8b8e4"/>` +
    `<path d="M76.4 45.6V55.4M73.4 46.8L72 55.4M79.4 46.8L80.8 55.4" stroke="#e8e0f4" stroke-width="0.35"/>` +
    `<circle cx="90" cy="50" r="6.4" fill="#ecd4e8" stroke="#d8b070" stroke-width="0.6"/>` +
    [[88, 48.4], [91.8, 48.8], [90, 51.8], [87.8, 51.6], [92.2, 51.6]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="0.5" fill="#f8f0f8"/>`).join('') +
    `<rect x="96.6" y="44" width="4" height="12" fill="#f0c8d0"/><rect x="52" y="44" width="10" height="11" rx="0.6" fill="#f6e4e8"/>` +
    shelves
  )
}

/** 主播：深棕长发（空气刘海、两边垂到胸口）、粉色长袖上衣（红色 V 领滚边 + 碎花蕾丝）、左手摊开掌心朝上 */
function organizerSvg(): string {
  return (
    `<defs>${vgrad('hr6', 2, 52, '#4a2614', '#2a1408')}${vgrad('tp6', 32, 60, '#f684a6', '#ec6c94')}${vgrad('fc6', 6, 31, '#f2c6b6', '#e2a898')}</defs>` +
    `<path d="M37.4 20C36 10 41.4 2 49.6 1.6C57.8 1.2 63.4 8.4 62.4 18.6C62 26 63.6 34 66 42C67.4 46.6 66.4 50 63.4 51.6C61 50 60 47 59.4 44L40 44C39.6 47.6 38 50 35.4 51C33 49 33.4 45 34.6 41C36.6 34 37.8 27 37.4 20Z" fill="url(#hr6)"/>` +
    `<path d="M26 58C26 47 30 41.4 36.6 38.8C40 37.4 43 36.4 45 34.6L54.6 34.6C56.6 36.4 59.6 37.4 63 38.8C69.6 41.4 73.6 47 73.8 58L74 140H26Z" fill="url(#tp6)"/>` +
    `<path d="M45 26.6H54.4L54.8 35.6C52.4 37.2 47.2 37.2 44.6 35.6Z" fill="#e2a898"/>` +
    `<path d="M44 34.6L50 45.6L56 34.6Z" fill="#e6aa9a"/>` +
    `<path d="M44 34.6L50 45.6L56 34.6" fill="none" stroke="#f6dce4" stroke-width="1.2"/>` +
    [[44.8, 36], [46, 38.4], [47.4, 40.8], [48.8, 43.2], [55.2, 36], [54, 38.4], [52.6, 40.8], [51.2, 43.2]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="0.28" fill="#d8304a"/>`).join('') +
    `<path d="M43 34.2L50 46.8L57 34.2" fill="none" stroke="#b01c36" stroke-width="0.55" stroke-linejoin="round"/>` +
    `<path d="M37.6 22C36.6 30 35.6 38 34 44C33.2 47 33.6 49.6 35.4 51C37.6 49 39 45.4 39.6 41C40.4 34 40.6 27 40.4 21Z" fill="url(#hr6)"/>` +
    `<path d="M61.8 21C62 28 62.8 36 64.6 42C65.6 45.6 65.2 49 63.2 50.6C61 48.6 59.8 45 59.4 41C58.8 34 59 27 59.2 21Z" fill="url(#hr6)"/>` +
    `<path d="M49.4 6.6C55 6.6 57.8 11.4 57.6 17.6C57.4 23.8 54.4 29.6 49.6 30.2C44.8 30 41.6 24 41.4 17.8C41.2 11.4 44 6.6 49.4 6.6Z" fill="url(#fc6)"/>` +
    `<path d="M41.4 17C40.8 9 44.6 4.4 49.6 4.4C54.6 4.4 58.4 9 57.8 16.6C57 12.6 55 9.8 52.2 9C51.2 8.7 50.2 8.6 49.6 8.8C49 8.6 48 8.7 47 9C44 9.8 42.2 12.8 41.4 17Z" fill="url(#hr6)"/>` +
    `<ellipse cx="45" cy="21.6" rx="2.2" ry="1.3" fill="#f08a9a" opacity="0.35"/><ellipse cx="54.2" cy="21.6" rx="2.2" ry="1.3" fill="#f08a9a" opacity="0.35"/>` +
    `<path d="M43.6 12.6Q45.6 11.4 47.8 12.4M51.2 12.4Q53.4 11.4 55.4 12.6" stroke="#3a2014" stroke-width="0.55" fill="none" stroke-linecap="round"/>` +
    `<ellipse cx="45.8" cy="15.8" rx="1.5" ry="0.85" fill="#ffffff"/><ellipse cx="53" cy="15.8" rx="1.5" ry="0.85" fill="#ffffff"/>` +
    `<circle cx="45.8" cy="15.8" r="0.7" fill="#4a3020"/><circle cx="53" cy="15.8" r="0.7" fill="#4a3020"/>` +
    `<path d="M44.2 15.6Q45.8 14.4 47.4 15.6M51.4 15.6Q53 14.4 54.6 15.6" stroke="#2a1a14" stroke-width="0.35" fill="none"/>` +
    `<path d="M49.6 16.6L49.2 20.6Q49.8 21.2 50.6 20.8" stroke="#c88878" stroke-width="0.3" fill="none"/>` +
    `<path d="M46.2 24.4Q49.6 23.6 52.8 24.2Q51.6 26.4 49.4 26.4Q47.2 26.4 46.2 24.4Z" fill="#ffffff" stroke="#c46a6a" stroke-width="0.4"/>` +
    // 左手：小臂（粉色袖子）从下面伸上来，手掌朝上摊开、手指朝左
    `<path d="M28.6 40.8L34.2 37.4C36.6 40.6 38 44.6 38.2 50.4L38.6 140H27C27.2 110 27.4 64 28.6 40.8Z" fill="#ea6e98" stroke="#d45684" stroke-width="0.3"/>` +
    `<path d="M34.8 36.8C31.4 38.4 26 38.8 21.6 37.8C18.6 37.2 16.2 36 15.4 34.6C15 33.8 15.6 33.2 16.6 33.4L21 34C18.6 33 16.2 32 15.4 31.2C14.8 30.6 15.4 29.8 16.4 30L22.4 31.4C24.4 30.6 25.6 29.2 26.2 27.6C26.6 26.6 27.8 26.4 28.2 27.6C28.6 29 28.6 30.8 29.6 31.8C31 33.2 33.4 34 35.2 34.2Z" fill="#e2a292"/>` +
    `<path d="M17 31L22 32.2M16.6 33.6L21.4 34.4" stroke="#c0806e" stroke-width="0.25"/>` +
    `<path d="M33.6 34L35.4 37.4" stroke="#e86290" stroke-width="1.2"/>`
  )
}

const beforeAfter: CoverPresetDef = {
  id: 'cv-zb06',
  name: '整理前 vs 整理后',
  style: '左右两张货架照片 · 抠图人像 · 粉色描边圆字',
  tags: ['beauty', 'vs', 'wide'],
  wide: true,
  build: (b) => {
    const pink = { size: 6.6, fitW: 20, font: 'douyin', weight: 700, color: '#f8bcd6', stroke: '#ffffff', sw: 0.6, shadow: 1.4, shadowColor: 'rgba(20,5,12,0.95)', sy: 0.15 }
    return makeSpec(b, {
      bg: '#2a2018',
      layers: [
        uCell(b, '照片 1（整理前）', { x: 0, y: 0, w: 50, h: WIDE }, clutterSvg()),
        uCell(b, '照片 2（整理后）', { x: 50, y: 0, w: 50, h: WIDE }, shelfSvg()),
        uCell(b, '人像（换图后点「抠图」）', { x: 12.6, y: 1, w: 61.8, y2: WIDE }, organizerSvg()),
        text(b, '整理前', { name: '左标题', x: 17.6, y: 11.2, ...pink }),
        text(b, '整理后', { name: '右标题', x: 80.4, y: 11.2, ...pink })
      ]
    })
  }
}

export const SHEET28: CoverPresetDef[] = [cheapVsLux, weeklyVlog, laDay, mustHaves, glowBody, beforeAfter]
