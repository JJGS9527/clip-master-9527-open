/**
 * 封面预设 · 第五批 · 美妆笔记 3:4 竖版七款（照 3:4 排，ref = NOTE：3:4 原样，9:16 中间拉开），参考「排版参考1/封面」小红书笔记截图
 * 030852 / 030912 / 030928 / 030943 / 031003 / 031026 / 031041：
 * 01 全球拜师（030852）：卧室照片底，右边白边抠图女生（棕色长卷发、黑底白点吊带），左边一张白边圆角照片格（化妆镜前的另一个女生）；
 *    顶部粉色 + 奶油色超粗圆润大字，左边红色图钉 + 两条撕边胶带标签，底部两行奶油 / 黄色粗字（深棕描边 + 白外描边）夹一面小国旗，右上闪光；
 * 02 化妆开智前 vs 开智后（030912）：上下两个照片格（上素颜、下妆后），中间白色宋体粗字横跨，右下白底黑色小宋体字；
 * 03 猫系亚裔妆（030928）：上下两个照片格（同一个人），中间右边三行白色衬线字（GRWM / 猫系亚裔妆带半透明灰底板 / 8mins妆教），
 *    两格左边各一行白色手写英文 make up share（被左边裁掉一截）；
 * 04 人生大牌彩妆（030943）：室内照片底（女生捧着收纳盒），下面一整盒抠图化妆品（黑色收纳盒），顶部黄色超粗字黑色硬投影，
 *    右中白色粗字两行（黑投影），盒子右上粉色小花 + 黄色小字「无广！」；
 * 05 洋娃娃 doll 感妆（031003）：人像照片底（黑色卷发、齐刘海、娃娃妆），右下抠图素颜对比小人像，外面一圈白色虚线拱门，
 *    左中白底黑描边胶囊「今日plog」，下面两行黑字白粗描边；
 * 06 年度爱用彩妆（031026）：室内人像照片底（齐刘海、墨镜架在头顶、黑白格子挂脖上衣），头顶一圈九个白边抠图化妆品各歪一点，
 *    底部白色超粗字带黑影，右边黄色小字 Makeup Sharing；
 * 07 夏日伪素颜（031041）：暗调人像大特写照片底，顶部宋体大字「夏日」青蓝 +「伪素颜」白色（两个文字图层接着排），下方白色手写字。
 *
 * 截图自带的点赞数、视频时长角标不做；博主名（@徐江美妆）换成「@美妆博主」，收纳盒里的牌子、logo 一律不写。
 * 抠图格（名字带「换图后点「抠图」」）换完图点「抠图」：「人像」按人像抠（01 的右边女生、05 的素颜小人像），
 * 「产品」按主体抠（04 的整盒化妆品、06 的九件单品，06 的带白色贴纸边）。其余是普通照片格 / 满版底图。
 *
 * 占位插画照 sheet27 的路子：按参考卡单位画的 SVG 片段（坐标就是 3:4 参考上量出来的 x / y），女生是同一个画法（womanU，
 * 在 sheet27 的基础上加了刘海、卷发、耳环、挂脖上衣）。9:16 比参考高：格子 / 底图多出来的高度按 f 分到上下
 * （0 = 参考那截贴上边、1 = 贴下边、0.5 = 居中），墙、头发、身子都往外多画了一截；压在底图上、要跟着照片里的人走的字和单品
 * 用 onBg / near 换算位置（锚点 c），版面上下的大字照参考贴顶 / 贴底。
 */
import { svgUrl } from './art'
import { boardPx, ellipse, icon, makeSpec, NOTE, path, photo, rand, rect, slotPx, text, textEnd, yAt, type Board, type BoxOpt, type CoverPresetDef, type TextOpt } from './kit'
import type { CellOpt } from './batch5'
import type { CoverImageLayer } from '../coverDraw'

const n2 = (v: number): string => String(Math.round(v * 100) / 100)
const r3 = (v: number): number => Math.round(v * 1000) / 1000

type Pt = [number, number]

// ---------------------------------------------------------------------------
// 占位插画：按参考卡单位画的 SVG 片段（照 sheet27，换成 3:4 的参考卡）
// ---------------------------------------------------------------------------

/** 自己拼的 SVG 片段（像素坐标，画面 W × H） */
type Frag = (W: number, H: number) => string

function art(frags: Frag[], W: number, H: number): string {
  return svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${frags.map((f) => f(W, H)).join('')}</svg>`)
}

/** 框的高（参考卡单位） */
function boxH(box: BoxOpt): number {
  return box.h ?? (box.y2 !== undefined ? box.y2 - box.y : box.w)
}

/** 整张版面当一个框（满版底图） */
const BOARD: BoxOpt = { x: 0, y: 0, w: 100, y2: NOTE, a2: 'b' }

/**
 * 按参考卡单位画的片段放进格子：
 * - 版面比参考矮（4:3 / 16:9）：和版面元素一样按 s 缩小、绕中线居中（贴着左右边的格子铺满了，插画照样对得上）；
 * - 版面比参考高（9:16）：按格子宽等比放大，格子被锚点拉高多出来的那截按 f 分（0 = 参考那截贴上边、1 = 贴下边）
 */
function units(b: Board, box: BoxOpt, svg: string, f = 0.5): Frag {
  return (W, H) => {
    const h = boxH(box)
    if (b.s < 1) {
      const s = b.s
      const left = !box.keep && Math.abs(box.x) <= 0.01 ? 0 : 50 + (box.x - 50) * s
      const k = H / (h * s)
      return `<g transform="translate(${n2((50 - 50 * s - left) * k)} ${n2(-box.y * s * k)}) scale(${r3(s * k)})">${svg}</g>`
    }
    const k = W / box.w
    const rest = H - h * k
    return `<g transform="translate(0 ${n2(rest * f)}) scale(${r3(k)}) translate(${n2(-box.x)} ${n2(-box.y)})">${svg}</g>`
  }
}

/** 一格（照片格或抠图格，看名字）：占位插画是按参考卡单位画的 SVG 片段 */
function uCell(b: Board, name: string, box: BoxOpt, svg: string, o: CellOpt = {}, f = 0.5): CoverImageLayer {
  return photo(b, art([units(b, box, svg, f)], ...slotPx(b, box)), { name, ...box, ...o })
}

/** 满版底图：几段按参考卡单位画的片段，各自按 f 对齐（人居中、捧着东西的手贴底） */
function boardArt(b: Board, parts: Array<[string, number]>): string {
  return art(
    parts.map(([svg, f]) => units(b, BOARD, svg, f)),
    ...boardPx(b)
  )
}

// —— 9:16 里跟着照片走的位置 ——

/** 版面上的 y（单位）→ 锚点 c 用的参考卡 y */
function cOf(b: Board, Y: number): number {
  return b.s < 1 ? Y / b.s : (Y * b.ref) / b.H
}

/** 参考卡上的 y（格子 box 里的插画按 f 对齐）落在版面上哪（单位） */
function artY(b: Board, box: BoxOpt, y: number, f = 0.5): number {
  if (b.s < 1) return y * b.s
  const h = boxH(box)
  const a = box.a ?? 't'
  const top = box.y2 !== undefined ? yAt(b, box.y, a) : yAt(b, box.y + h / 2, a) - h / 2
  const bottom = box.y2 !== undefined ? yAt(b, box.y2, box.a2 ?? a) : top + h
  return top + (bottom - top - h) * f + (y - box.y)
}

/** 跟着满版底图里的人走（底图按 f 对齐）：返回锚点 c 用的 y */
const onBg = (b: Board, y: number, f = 0.5): number => cOf(b, artY(b, BOARD, y, f))

/** 和参考卡上 pivot 那条线（锚点 c）保持参考里的间距：一组字在 9:16 里不被拉散 */
const near = (b: Board, pivot: number, y: number): number => cOf(b, yAt(b, pivot, 'c') + (y - pivot) * Math.min(1, b.s))

/** 框跟着走：框中心落在 Y(参考里的中心)（Y 返回锚点 c 用的 y） */
function ride<T extends BoxOpt>(o: T, Y: (y: number) => number): T {
  const h = o.h ?? o.w
  return { ...o, y: Y(o.y + h / 2) - h / 2, a: 'c' }
}

/** 几个颜色均匀排开的渐变色标 */
const stops = (colors: string[]): string =>
    colors.map((c, i) => `<stop offset="${n2(i / Math.max(1, colors.length - 1))}" stop-color="${c}"/>`).join('')

/** 竖直方向的线性渐变（参考卡单位，从 y1 到 y2） */
const vgrad = (id: string, y1: number, y2: number, colors: string[]): string =>
    `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="${n2(y1)}" x2="0" y2="${n2(y2)}">${stops(colors)}</linearGradient>`

/** 横向渐变（参考卡单位，从 x1 到 x2）：金属 / 塑料反光 */
const hgrad = (id: string, x1: number, x2: number, colors: string[]): string =>
    `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${n2(x1)}" y1="0" x2="${n2(x2)}" y2="0">${stops(colors)}</linearGradient>`

/** 墙（上下渐变），往四周多铺一大截（9:16 上下、4:3 左右都露得出来） */
const wallU = (id: string, colors: string[], y1 = 0, y2 = NOTE): string =>
    `<defs>${vgrad(id, y1, y2, colors)}</defs><rect x="-90" y="-90" width="280" height="320" fill="url(#${id})"/>`

const pathEl = (d: string, fill: string, op = 1): string => `<path d="${d}" fill="${fill}"${op < 1 ? ` opacity="${n2(op)}"` : ''}/>`
const strokeEl = (d: string, c: string, w: number, op = 1): string =>
    `<path d="${d}" fill="none" stroke="${c}" stroke-width="${n2(w)}" stroke-linecap="round" stroke-linejoin="round"${op < 1 ? ` stroke-opacity="${n2(op)}"` : ''}/>`
const rectEl = (x: number, y: number, w: number, h: number, fill: string, rx = 0, extra = ''): string =>
    `<rect x="${n2(x)}" y="${n2(y)}" width="${n2(w)}" height="${n2(h)}"${rx ? ` rx="${n2(rx)}"` : ''} fill="${fill}"${extra}/>`
const circleEl = (cx: number, cy: number, r: number, fill: string, extra = ''): string => `<circle cx="${n2(cx)}" cy="${n2(cy)}" r="${n2(r)}" fill="${fill}"${extra}/>`

/** 高斯模糊滤镜（照片里的虚化背景） */
const blurDef = (id: string, sd: number): string => `<filter id="${id}" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="${sd}"/></filter>`

/** 一丛叶子（盆栽、窗外的绿植）：从 (x, y) 往上长 n 片梭形叶子 */
function leavesU(x: number, y: number, n: number, len: number, seed: number, color: string, spread = 120): string {
    const r = rand(seed)
    let d = ''
    for (let i = 0; i < n; i += 1) {
        const a = ((-90 + (r() - 0.5) * spread) * Math.PI) / 180
        const L = len * (0.5 + r() * 0.6)
        const sx = x + (r() - 0.5) * len * 0.5
        const sy = y - r() * len * 0.4
        const ex = sx + Math.cos(a) * L
        const ey = sy + Math.sin(a) * L
        const mx = (sx + ex) / 2
        const my = (sy + ey) / 2
        const w = L * 0.22
        d += `M${n2(sx)} ${n2(sy)}Q${n2(mx - Math.sin(a) * w)} ${n2(my + Math.cos(a) * w)} ${n2(ex)} ${n2(ey)}Q${n2(mx + Math.sin(a) * w)} ${n2(my - Math.cos(a) * w)} ${n2(sx)} ${n2(sy)}Z`
    }
    return pathEl(d, color)
}

// ---------------------------------------------------------------------------
// 女生（照抄 sheet27 的 womanU，加了刘海、卷发、大耳环、挂脖上衣、娃娃眼）
// 局部坐标：头顶 0、下巴 100，脸的中线 x 0；按 top / chin 放到参考卡上
// ---------------------------------------------------------------------------

type Wear = 'tee' | 'tank' | 'knit' | 'halter' | 'bare'

type Woman = {
  /** 渐变 / 裁剪的 id 前缀（同一张图里别重名） */
  id: string
  /** 脸的中线、头顶、下巴（参考卡单位） */
  cx: number
  top: number
  chin: number
  /** 横向拉宽（脸宽一点的参考） */
  wx?: number
  /** 歪头（度，顺时针：头顶往右） */
  rot?: number
  /** 五官往哪边偏（局部单位，负 = 脸朝画面左边转） */
  turn?: number
  /** 眼珠往哪边看（-1..1） */
  look?: number
  /** 肤色：亮、暗 */
  skin?: [string, string]
  hair?: string
  /** 头发的亮部（左上） */
  hairHi?: string
  iris?: string
  /** 妆感 0（素颜）..1（全妆：眼影、上挑眼线、腮红、高光） */
  glam?: number
  /** 腮红浓淡（不给按妆感） */
  blush?: number
  /** 眼睛放大（娃娃妆） */
  eyeK?: number
  /** 下睫毛（娃娃妆） */
  lash?: boolean
  lip?: string
  mouth?: 'closed' | 'open' | 'smile'
  /** 发髻（局部坐标的圆心） */
  bun?: Pt
  /** 长发披在身后：发梢那一截的半宽（局部单位） */
  long?: number
  /** 长发外沿一个个卷 */
  wavy?: boolean
  /** 两缕头发搭在肩膀前面：数字 = 发梢收尖的地方（局部 y），true = 一直垂到画外 */
  strands?: boolean | number
  /** 搭在肩前的两把卷发（要和 long 一起给）：发梢在哪（局部 y） */
  front?: number
  /** 刘海：full = 齐刘海，curtain = 八字刘海 */
  bangs?: 'full' | 'curtain'
  earring?: boolean
  /** 大圆耳环的半径（局部单位） */
  hoops?: number
  wear?: Wear
  /** 衣服颜色（可以是 url(#图案)，图案按局部坐标画） */
  cloth?: string
  /** T 恤肩上一道撞色条 */
  stripe?: string
  /** 肩膀半宽、肩线高（局部单位） */
  sw?: number
  sy?: number
  /** 露肩上衣的领口比肩线低多少（局部单位） */
  neckline?: number
  /** 素颜：两颊泛红 + 几点斑 */
  freckles?: boolean
}

const FRECKLES: Pt[] = [
  [-24, 62], [-20, 66.5], [-27.5, 68], [-16.5, 61], [-12, 58], [-22, 72.5], [-9, 66], [22, 63], [26.5, 67], [18, 69.5], [14, 57.5], [24, 72.5], [7, 64.5]
]

/** 披在身后的长发：wavy = 外沿一个个往外鼓的卷 */
function longHairD(lw: number, sy: number, wavy: boolean): string {
  if (!wavy) return `M-40 40C-50 86 ${-lw} ${sy - 12} ${-lw} 420L${lw} 420C${lw} ${sy - 12} 50 86 40 40Z`
  const n = 13
  const edge = (side: 1 | -1): Pt[] =>
    Array.from({ length: n + 1 }, (_, i) => {
      const t = i / n
      const w = 40 + (lw - 40) * Math.sin((Math.min(1, t / 0.32) * Math.PI) / 2)
      return [side * w, 40 + 380 * t] as Pt
    })
  const bumps = (pts: Pt[], side: 1 | -1): string => {
    let d = ''
    for (let i = 1; i < pts.length; i += 1) {
      const [x0, y0] = pts[i - 1] as Pt
      const [x1, y1] = pts[i] as Pt
      d += `Q${n2((x0 + x1) / 2 + side * 13)} ${n2((y0 + y1) / 2)} ${n2(x1)} ${n2(y1)}`
    }
    return d
  }
  const L = edge(-1)
  const R = edge(1).reverse()
  return `M${n2(L[0]?.[0] ?? -40)} 40${bumps(L, -1)}L${n2(R[0]?.[0] ?? lw)} 420${bumps(R, 1)}Z`
}

/** 搭在肩前的一把卷发（一侧，k = -1 左 / 1 右）：从鬓角往下，外沿往外鼓、里沿往脸这边鼓，到 e 收住 */
function frontCurlD(k: 1 | -1, lw: number, sy: number, e: number): string {
  const n = 9
  const outer: Pt[] = []
  const inner: Pt[] = []
  for (let i = 0; i <= n; i += 1) {
    const y = 52 + ((e - 52) * i) / n
    const wo = 37 + (lw * 0.82 - 37) * Math.sin((Math.min(1, (y - 52) / Math.max(1, sy - 22)) * Math.PI) / 2)
    const wi = 29 + (lw * 0.4 - 29) * Math.min(1, Math.max(0, (y - 96) / Math.max(1, sy - 56)))
    outer.push([k * wo, y])
    inner.push([k * wi, y])
  }
  const bumps = (pts: Pt[], s: number): string => {
    let d = ''
    for (let i = 1; i < pts.length; i += 1) {
      const [x0, y0] = pts[i - 1] as Pt
      const [x1, y1] = pts[i] as Pt
      d += `Q${n2((x0 + x1) / 2 + s)} ${n2((y0 + y1) / 2)} ${n2(x1)} ${n2(y1)}`
    }
    return d
  }
  const o0 = outer[0] as Pt
  const on = outer[n] as Pt
  const iN = inner[n] as Pt
  const tip = `Q${n2((on[0] + iN[0]) / 2)} ${n2(e + 16)} ${n2(iN[0])} ${n2(iN[1])}`
  return `M${n2(o0[0])} ${n2(o0[1])}${bumps(outer, k * 9)}${tip}${bumps([...inner].reverse(), -k * 6)}Z`
}

function womanU(o: Woman): string {
  const id = o.id
  const u = (o.chin - o.top) / 100
  const t = o.turn ?? 0
  const kL = 1 + t / 80
  const kR = 1 - t / 80
  const fx = (d: number): number => t + d * (d < 0 ? kL : kR)
  const [sk1, sk2] = o.skin ?? ['#f4d6c6', '#d6a08a']
  const hair = o.hair ?? '#1c1513'
  const glam = o.glam ?? 0.5
  const lip = o.lip ?? '#cf8279'
  const sw = o.sw ?? 100
  const sy = o.sy ?? 124
  const cloth = o.cloth ?? '#1c1c1e'
  const wear = o.wear ?? 'tee'
  const ek = o.eyeK ?? 1
  const hairFill = `url(#${id}h)`
  const defs =
    `<radialGradient id="${id}s" gradientUnits="userSpaceOnUse" cx="${n2(t * 0.6 - 4)}" cy="50" r="52"><stop offset="0" stop-color="${sk1}"/><stop offset="0.58" stop-color="${sk1}"/><stop offset="1" stop-color="${sk2}"/></radialGradient>` +
    `<linearGradient id="${id}b" gradientUnits="userSpaceOnUse" x1="0" y1="${sy}" x2="0" y2="${sy + 150}"><stop offset="0" stop-color="${sk1}"/><stop offset="1" stop-color="${sk2}"/></linearGradient>` +
    `<linearGradient id="${id}n" gradientUnits="userSpaceOnUse" x1="0" y1="80" x2="0" y2="${sy}"><stop offset="0" stop-color="${sk2}"/><stop offset="1" stop-color="${sk1}"/></linearGradient>` +
    `<linearGradient id="${id}h" gradientUnits="userSpaceOnUse" x1="-30" y1="-4" x2="24" y2="70"><stop offset="0" stop-color="${o.hairHi ?? '#5c4c44'}"/><stop offset="0.36" stop-color="${hair}"/><stop offset="1" stop-color="${hair}"/></linearGradient>`

  // —— 身子（不跟着歪头）：身后的长发 → 肩膀 → 脖子 → 衣服 → 搭在肩前的头发 ——
  let back = ''
  if (o.long) back += pathEl(longHairD(o.long, sy, o.wavy ?? false), hairFill)
  const bodyD = `M${-sw} 420L${-sw} ${sy + 44}C${-sw} ${sy + 14} ${n2(-sw * 0.6)} ${sy + 3} -20 ${sy}L20 ${sy}C${n2(sw * 0.6)} ${sy + 3} ${sw} ${sy + 14} ${sw} ${sy + 44}L${sw} 420Z`
  const neckD = `M-16 76C-16 ${sy - 26} -17 ${sy - 10} -21 ${sy + 2}Q0 ${sy + 10} 21 ${sy + 2}C17 ${sy - 10} 16 ${sy - 26} 16 76Z`
  const bones = strokeEl(`M-48 ${sy + 16}Q-28 ${sy + 8} -9 ${sy + 14}M48 ${sy + 16}Q28 ${sy + 8} 9 ${sy + 14}`, sk2, 1.6, 0.75)
  let clothes = ''
  if (wear === 'tee') {
    clothes = pathEl(
      `M${-sw - 1} 420L${-sw - 1} ${sy + 42}C${-sw} ${sy + 14} ${n2(-sw * 0.6)} ${sy + 5} -26 ${sy + 2}Q0 ${sy + 18} 26 ${sy + 2}C${n2(sw * 0.6)} ${sy + 5} ${sw} ${sy + 14} ${sw + 1} ${sy + 42}L${sw + 1} 420Z`,
      cloth
    )
    if (o.stripe) {
      clothes += strokeEl(`M${n2(-sw * 0.98)} ${sy + 46}C${n2(-sw * 0.9)} ${sy + 18} ${n2(-sw * 0.55)} ${sy + 8} -30 ${sy + 6}M${n2(sw * 0.98)} ${sy + 46}C${n2(sw * 0.9)} ${sy + 18} ${n2(sw * 0.55)} ${sy + 8} 30 ${sy + 6}`, o.stripe, 7)
      clothes += strokeEl(`M-26 ${sy + 3}Q0 ${sy + 19} 26 ${sy + 3}`, o.stripe, 3.4)
    }
  } else if (wear === 'knit') {
    const kn = o.neckline ?? 22
    let ribs = ''
    for (let x = -sw; x <= sw; x += 6.5) ribs += `M${n2(x)} ${sy + kn + 14}V420`
    const edge = `M${-sw - 4} ${sy + kn + 10}Q0 ${sy + kn - 10} ${sw + 4} ${sy + kn + 10}`
    clothes = pathEl(`${edge}L${sw + 4} 420L${-sw - 4} 420Z`, cloth) + strokeEl(ribs, '#000000', 2.4, 0.05) + strokeEl(edge, '#ffffff', 3.4, 0.25)
  } else if (wear === 'tank') {
    clothes =
      pathEl(`M-37 ${sy + 3}L-29 ${sy + 2}L-27 420L-36 420ZM37 ${sy + 3}L29 ${sy + 2}L27 420L36 420Z`, cloth) +
      pathEl(`M${-sw - 1} 420L${-sw - 1} ${sy + 56}Q0 ${sy + 40} ${sw + 1} ${sy + 56}L${sw + 1} 420Z`, cloth) +
      strokeEl(`M${-sw - 1} ${sy + 56}Q0 ${sy + 40} ${sw + 1} ${sy + 56}`, '#ffffff', 1.4, 0.35)
  } else if (wear === 'halter') {
    // 挂脖：两片从脖子后面兜下来，中间一道深 V，肩膀露在外面
    clothes = pathEl(
      `M-17 ${sy - 14}C-28 ${sy + 18} ${n2(-sw * 0.56)} ${sy + 46} ${n2(-sw * 0.66)} ${sy + 92}L${-sw - 1} 420L${sw + 1} 420L${n2(sw * 0.66)} ${sy + 92}` +
      `C${n2(sw * 0.56)} ${sy + 46} 28 ${sy + 18} 17 ${sy - 14}L11 ${sy - 14}C9 ${sy + 26} 5 ${sy + 58} 0 ${sy + 88}C-5 ${sy + 58} -9 ${sy + 26} -11 ${sy - 14}Z`,
      cloth
    )
  }
  const strandD = (k: 1 | -1, e: number | true): string => {
    const X = (v: number): string => n2(k * v)
    if (e === true) return `M${X(36)} 54C${X(45)} 96 ${X(47)} ${sy + 18} ${X(56)} 420L${X(33)} 420C${X(29)} ${sy + 34} ${X(29)} 104 ${X(27)} 70Z`
    return `M${X(36)} 54C${X(45)} 96 ${X(48)} ${sy + 18} ${X(50)} ${n2(e - 26)}Q${X(50)} ${n2(e - 6)} ${X(42)} ${n2(e)}Q${X(38)} ${n2(e - 24)} ${X(31)} ${sy + 30}C${X(29)} 104 ${X(29)} 90 ${X(27)} 70Z`
  }
  const strands = o.strands ? pathEl(strandD(-1, o.strands) + strandD(1, o.strands), hairFill) : ''
  const front = o.front && o.long ? pathEl(frontCurlD(-1, o.long, sy, o.front) + frontCurlD(1, o.long, sy, o.front), hairFill) : ''

  // —— 头（跟着歪头）：发髻 → 后脑 → 耳朵 → 脸 → 腮红 → 发际线 → 眉 → 刘海 → 眼鼻嘴 → 耳环 ——
  let head = ''
  if (o.bun) head += `<circle cx="${o.bun[0]}" cy="${o.bun[1]}" r="15" fill="${hairFill}"/>`
  head += `<ellipse cx="0" cy="44" rx="38.5" ry="46" fill="${hairFill}"/>`
  const ears: number[] = []
  if (t > -5) ears.push(-35.5 + t * 0.15)
  if (t < 5) ears.push(35.5 + t * 0.15)
  for (const ex of ears) {
    head += `<ellipse cx="${n2(ex)}" cy="57" rx="4.8" ry="9.6" fill="${sk2}"/><ellipse cx="${n2(ex + (ex < 0 ? -0.6 : 0.6))}" cy="57" rx="2.1" ry="5.6" fill="#000000" opacity="0.08"/>`
  }
  const faceD = `M0 15C22 15 35 27 35 47C35 68 ${n2(23 + t * 0.4)} 92 ${n2(t * 0.6)} 100C${n2(-23 + t * 0.4)} 92 -35 68 -35 47C-35 27 -22 15 0 15Z`
  head += pathEl(faceD, `url(#${id}s)`)
  if (glam > 0.4) {
    // 修容：脸的外沿往里压暗一圈（裁在脸里），颧骨上一道高光
    head += `<clipPath id="${id}f"><path d="${faceD}"/></clipPath><g clip-path="url(#${id}f)">${strokeEl(faceD, sk2, 9, 0.45 * glam)}</g>`
    head += `<ellipse cx="${n2(fx(-21))}" cy="61" rx="7" ry="2.6" fill="#ffffff" opacity="${n2(0.2 * glam)}"/><ellipse cx="${n2(fx(21))}" cy="61" rx="7" ry="2.6" fill="#ffffff" opacity="${n2(0.2 * glam)}"/>`
  }
  const blush = n2(o.blush ?? 0.08 + glam * 0.12)
  head += `<ellipse cx="${n2(fx(-21))}" cy="66" rx="9" ry="5.6" fill="#ec8a88" opacity="${blush}"/><ellipse cx="${n2(fx(21))}" cy="66" rx="9" ry="5.6" fill="#ec8a88" opacity="${blush}"/>`
  if (o.freckles) {
    head += `<ellipse cx="${n2(fx(-20))}" cy="66" rx="10" ry="7" fill="#e48a84" opacity="0.14"/><ellipse cx="${n2(fx(20))}" cy="66" rx="10" ry="7" fill="#e48a84" opacity="0.14"/>`
    head += FRECKLES.map(([x, y]) => `<circle cx="${n2(fx(x))}" cy="${y}" r="0.5" fill="#b8665a" opacity="0.28"/>`).join('')
  }
  head += pathEl(
    'M-38.5 47C-42 12 -22 -2 0 -2C22 -2 42 12 38.5 47C37 38 33 30 26 25C18 19.5 8 18.5 0 19C-8 18.5 -18 19.5 -26 25C-33 30 -37 38 -38.5 47Z',
    hairFill
  )
  head += strokeEl('M-26 22C-22 10 -12 4 -2 2M26 22C22 10 12 4 2 2M-33 34C-31 22 -24 13 -14 8M33 34C31 22 24 13 14 8', o.hairHi ?? '#6e5c54', 0.8, 0.4)
  // 眉
  head += strokeEl(
    `M${n2(fx(-28))} 43.6Q${n2(fx(-19))} 36.6 ${n2(fx(-6.5))} 40.6M${n2(fx(28))} 43.6Q${n2(fx(19))} 36.6 ${n2(fx(6.5))} 40.6`,
    glam > 0.4 ? '#4a3228' : '#6e4e3e',
    1.9 + glam * 0.5
  )
  if (o.bangs === 'full') {
    head += pathEl(
      'M-37.5 47C-39.5 17 -21 4 0 4C21 4 39.5 17 37.5 47L34.5 40L32 46L29 37.5L26 43.5L23.5 35.5L20 42.5L17 35L14 41.5L11 34.5L8 41L5 35L2 41.5L-1 35L-4 41L-7 34.5L-10 41.5L-13 35L-16 42L-19 35.5L-22 43L-25 36L-28 44L-31 38L-34 46Z',
      hairFill
    )
    head += strokeEl('M-20 10C-22 22 -24 32 -26 40M-6 8C-7 20 -8 30 -8.5 39M8 8C9 20 10 30 10 39M21 11C23 22 25 32 27.5 40', o.hairHi ?? '#6e5c54', 0.7, 0.45)
  } else if (o.bangs === 'curtain') {
    head += pathEl(
      'M0 19C-12 21 -22 30 -28 44C-31 51 -33 57 -34 63L-38.5 47C-37 38 -33 30 -26 25C-18 19.5 -8 18.5 0 19ZM0 19C12 21 22 30 28 44C31 51 33 57 34 63L38.5 47C37 38 33 30 26 25C18 19.5 8 18.5 0 19Z',
      hairFill
    )
  }
  // 眼：眼影 → 双眼皮 → 眼白 → 眼珠（裁在眼白里）→ 上眼线（全妆往外挑）→ 下眼睑（娃娃妆加下睫毛）
  const eye = (side: -1 | 1, k: number): string => {
    const cx = fx(side * 15)
    const cy = 51
    const w = 7.8 * k * ek
    const ox = cx + side * w
    const ix = cx - side * w
    const up = 5.6 * ek
    const dn = 4.4 * ek
    const shape = `M${n2(ix)} ${cy}Q${n2(cx)} ${n2(cy - up)} ${n2(ox)} ${cy - 0.8}Q${n2(cx)} ${n2(cy + dn)} ${n2(ix)} ${cy}Z`
    const cid = `${id}e${side < 0 ? 'l' : 'r'}`
    const px = cx + (o.look ?? 0) * w * 0.35
    const ir = 3.9 * ek
    let s = ''
    if (glam > 0.2) s += `<ellipse cx="${n2(cx + side * 0.8)}" cy="${n2(cy - 4 * ek)}" rx="${n2(w * 1.12)}" ry="${n2(3.9 * ek)}" fill="#b0705c" opacity="${n2(glam * 0.42)}"/>`
    s += strokeEl(`M${n2(ix + side * 1)} ${n2(cy - 3.6 * ek)}Q${n2(cx)} ${n2(cy - 9.2 * ek)} ${n2(ox - side * 0.6)} ${n2(cy - 4.2 * ek)}`, '#8a5a4a', 0.8, 0.45)
    s += `<clipPath id="${cid}"><path d="${shape}"/></clipPath><path d="${shape}" fill="#f6f0ec"/>`
    s +=
      `<g clip-path="url(#${cid})"><circle cx="${n2(px)}" cy="${n2(cy - 0.6)}" r="${n2(ir)}" fill="${o.iris ?? '#6e8aa0'}"/>` +
      `<circle cx="${n2(px)}" cy="${n2(cy - 0.6)}" r="${n2(ir * 0.95)}" fill="none" stroke="#24282e" stroke-width="0.6" stroke-opacity="0.55"/>` +
      `<circle cx="${n2(px)}" cy="${n2(cy - 0.6)}" r="${n2(ir * 0.44)}" fill="#121010"/><circle cx="${n2(px + 1.2 * ek)}" cy="${n2(cy - 2 * ek)}" r="${n2(0.75 * ek)}" fill="#ffffff"/></g>`
    s += strokeEl(`M${n2(ix)} ${cy + 0.2}Q${n2(cx)} ${n2(cy - up - 0.5)} ${n2(ox + side * 0.4)} ${cy - 0.9}`, '#1c1212', 1.1 + glam * 0.9)
    if (glam > 0.6) s += pathEl(`M${n2(ox - side * 2.2)} ${cy - 2.6}L${n2(ox + side * 4.4)} ${cy - 3.8}L${n2(ox + side * 0.2)} ${cy - 0.3}Z`, '#1c1212')
    s += strokeEl(`M${n2(ix + side * 1.2)} ${cy + 0.8}Q${n2(cx)} ${n2(cy + dn + 0.4)} ${n2(ox)} ${cy - 0.2}`, '#8a5a4a', 0.6, 0.45)
    if (o.lash) {
      let d = ''
      for (let i = 0; i < 5; i += 1) {
        const lx = ix + (ox - ix) * (0.2 + i * 0.17)
        const ly = cy + dn * 0.9 * Math.sin(((0.2 + i * 0.17) * Math.PI)) + 0.6
        d += `M${n2(lx)} ${n2(ly)}l${n2(side * 0.3)} 1.8`
      }
      s += strokeEl(d, '#2a1a1a', 0.45, 0.8)
    }
    return s
  }
  head += eye(-1, kL) + eye(1, kR)
  // 鼻：一侧的鼻梁阴影、鼻头、鼻孔（有妆在鼻梁上点一道高光）
  head += strokeEl(`M${n2(fx(4.5))} 50Q${n2(fx(6.5))} 61 ${n2(fx(7.5))} 68.5`, sk2, 1.6, 0.55)
  head += strokeEl(`M${n2(fx(-6.8))} 71.5Q${n2(fx(-4))} 76 ${n2(t)} 75Q${n2(fx(4))} 76 ${n2(fx(6.8))} 71.5`, '#a86a58', 1.1, 0.55)
  head += `<ellipse cx="${n2(fx(-3.4))}" cy="73.6" rx="1.6" ry="0.9" fill="#8a4e40" opacity="0.45"/><ellipse cx="${n2(fx(3.4))}" cy="73.6" rx="1.6" ry="0.9" fill="#8a4e40" opacity="0.45"/>`
  if (glam > 0.3) head += strokeEl(`M${n2(t + 0.6)} 48V68`, '#ffffff', 2.2, 0.2 * glam)
  // 嘴
  const mx = t * 0.85
  const X = (v: number): string => n2(mx + v)
  const mouth = o.mouth ?? 'closed'
  if (mouth === 'smile') {
    head +=
      pathEl(`M${X(-12.5)} 81Q${X(0)} 84 ${X(12.5)} 81Q${X(8.5)} 88.4 ${X(0)} 88.8Q${X(-8.5)} 88.4 ${X(-12.5)} 81Z`, '#fbf8f3') +
      strokeEl(`M${X(-7.5)} 83V86.4M${X(-2.5)} 83.6V88M${X(2.5)} 83.6V88M${X(7.5)} 83V86.4`, '#d8cfc4', 0.35) +
      pathEl(`M${X(-13.5)} 80.8Q${X(-7)} 77.4 ${X(0)} 78.8Q${X(7)} 77.4 ${X(13.5)} 80.8Q${X(0)} 83.6 ${X(-13.5)} 80.8Z`, lip) +
      pathEl(`M${X(-12.5)} 81Q${X(-8.5)} 88.4 ${X(0)} 88.8Q${X(8.5)} 88.4 ${X(12.5)} 81Q${X(10)} 92.6 ${X(0)} 93Q${X(-10)} 92.6 ${X(-12.5)} 81Z`, lip) +
      strokeEl(`M${X(-18)} 73Q${X(-21)} 81 ${X(-16)} 87M${X(18)} 73Q${X(21)} 81 ${X(16)} 87`, sk2, 1.2, 0.6)
  } else if (mouth === 'open') {
    head +=
      pathEl(`M${X(-11)} 83.3Q${X(0)} 82.2 ${X(11)} 83.3Q${X(6)} 88.6 ${X(0)} 88.6Q${X(-6)} 88.6 ${X(-11)} 83.3Z`, '#4a1c20') +
      pathEl(`M${X(-7)} 83.4Q${X(0)} 82.6 ${X(7)} 83.4L${X(6)} 85Q${X(0)} 85.5 ${X(-6)} 85Z`, '#f4efe8') +
      pathEl(`M${X(-12)} 83Q${X(-6)} 77.6 ${X(0)} 79.6Q${X(6)} 77.6 ${X(12)} 83Q${X(6)} 82.4 ${X(0)} 82.8Q${X(-6)} 82.4 ${X(-12)} 83Z`, lip) +
      pathEl(`M${X(-11)} 83.3Q${X(-6)} 88.6 ${X(0)} 88.6Q${X(6)} 88.6 ${X(11)} 83.3Q${X(8.5)} 94 ${X(0)} 94Q${X(-8.5)} 94 ${X(-11)} 83.3Z`, lip)
  } else {
    head +=
      pathEl(`M${X(-12)} 83Q${X(-6)} 78 ${X(0)} 80Q${X(6)} 78 ${X(12)} 83Q${X(6)} 84 ${X(0)} 84Q${X(-6)} 84 ${X(-12)} 83Z`, lip) +
      pathEl(`M${X(-12)} 83Q${X(-6)} 84 ${X(0)} 84Q${X(6)} 84 ${X(12)} 83Q${X(7)} 91.5 ${X(0)} 91.5Q${X(-7)} 91.5 ${X(-12)} 83Z`, lip) +
      strokeEl(`M${X(-12)} 83Q${X(0)} 85.4 ${X(12)} 83`, '#8a3e38', 0.7, 0.6)
  }
  head += `<ellipse cx="${X(-2)}" cy="${mouth === 'closed' ? 87.8 : 91.4}" rx="4" ry="1.1" fill="#ffffff" opacity="${n2(0.18 + glam * 0.25)}"/>`
  if (o.earring) for (const ex of ears) head += `<circle cx="${n2(ex + (ex < 0 ? -0.8 : 0.8))}" cy="68.6" r="2.3" fill="none" stroke="#e0dcd4" stroke-width="1.2"/>`
  if (o.hoops) {
    const hr = o.hoops
    for (const ex of ears) head += `<ellipse cx="${n2(ex + (ex < 0 ? -1 : 1))}" cy="${n2(66 + hr)}" rx="${n2(hr * 0.78)}" ry="${n2(hr)}" fill="none" stroke="#e8e6e2" stroke-width="1.5"/>`
  }

  const base = `translate(${n2(o.cx)} ${n2(o.top)}) scale(${r3(u * (o.wx ?? 1))} ${r3(u)})`
  const bare = wear === 'bare' || wear === 'knit' || wear === 'tank' || wear === 'halter' ? bones : ''
  return (
    `<defs>${defs}</defs><g transform="${base}">${back}${pathEl(bodyD, `url(#${id}b)`)}${pathEl(neckD, `url(#${id}n)`)}${bare}${clothes}${strands}${front}` +
    `<g transform="rotate(${o.rot ?? 0} 0 60)">${head}</g></g>`
  )
}

/** 手（照抄 sheet27 的 handU，局部坐标：手掌中心 0,0，手指朝上；s = 1 时手掌高约 9 个参考卡单位） */
function handU(h: { x: number; y: number; s: number; rot: number; skin: string; edge?: string; fingers?: number[]; spread?: number; thumb?: [number, number]; arm?: number; armRot?: number; sleeve?: string; nail?: string; flip?: boolean }): string {
  const f = h.fingers ?? [0.8, 0.88, 0.82, 0.64]
  const sp = h.spread ?? 6
  const fl = h.flip ? -1 : 1
  const [ta, tl] = h.thumb ?? [-58, 0.5]
  const tips: Pt[] = []
  const parts = (c: string, d: number): string => {
    let s = ''
    if (h.arm) s += `<path d="M0 2V${n2(2 + h.arm)}" stroke="${c}" stroke-width="${n2(6.6 + d)}" stroke-linecap="round" transform="rotate(${h.armRot ?? 0} 0 2)"/>`
    s += `<rect x="${n2(-4.3 - d / 2)}" y="${n2(-4.6 - d / 2)}" width="${n2(8.6 + d)}" height="${n2(9.2 + d)}" rx="${n2(3.4 + d / 2)}" fill="${c}"/>`
    f.forEach((len, i) => {
      if (len <= 0) return
      const bx = fl * (-3.1 + i * 2.07)
      const a = ((-90 + fl * (i - 1.5) * sp) * Math.PI) / 180
      const L = len * 9
      if (!d) tips.push([bx + Math.cos(a) * (L - 0.4), -3.4 + Math.sin(a) * (L - 0.4)])
      s += `<path d="M${n2(bx)} -3.4L${n2(bx + Math.cos(a) * L)} ${n2(-3.4 + Math.sin(a) * L)}" stroke="${c}" stroke-width="${n2(2.05 + d)}" stroke-linecap="round"/>`
    })
    if (tl > 0) {
      const a = ((-90 + fl * ta) * Math.PI) / 180
      const bx = fl * -3.4
      s += `<path d="M${n2(bx)} 1.6L${n2(bx + Math.cos(a) * tl * 9)} ${n2(1.6 + Math.sin(a) * tl * 9)}" stroke="${c}" stroke-width="${n2(2.4 + d)}" stroke-linecap="round"/>`
    }
    return s
  }
  const outline = parts(h.edge ?? '#bf8a72', 0.5)
  const body = parts(h.skin, 0)
  const nails = h.nail ? tips.map(([x, y]) => `<circle cx="${n2(x)}" cy="${n2(y)}" r="0.72" fill="${h.nail}"/>`).join('') : ''
  const sleeve = h.sleeve && h.arm ? `<path d="M0 ${n2(2 + h.arm)}V${n2(2 + h.arm + 60)}" stroke="${h.sleeve}" stroke-width="9" transform="rotate(${h.armRot ?? 0} 0 2)"/>` : ''
  return `<g transform="translate(${n2(h.x)} ${n2(h.y)}) rotate(${n2(h.rot)}) scale(${r3(h.s)})">${outline}${body}${nails}${sleeve}</g>`
}

// ---------------------------------------------------------------------------
// 小装饰
// ---------------------------------------------------------------------------

/** 撕边胶带（path 用的局部路径，视框 w × h）：上下两条直边，左右两头锯齿 */
function tapeD(w: number, h: number, seed: number): string {
  const r = rand(seed)
  const n = 6
  let d = `M0.6 0H${n2(w - 0.6)}`
  for (let i = 1; i <= n; i += 1) d += `L${n2(w - 0.6 + (i % 2 ? 1 : -0.2) * (0.4 + r() * 0.4))} ${n2((h * i) / n)}`
  d += `H0.6`
  for (let i = n - 1; i >= 0; i -= 1) d += `L${n2(0.6 - (i % 2 ? 1 : -0.2) * (0.4 + r() * 0.4))} ${n2((h * i) / n)}`
  return `${d}Z`
}

/** 沿一串点（折线）画虚线：每段 dash 长、隔 gap（path 的线稿） */
function dashesD(pts: Pt[], dash: number, gap: number): string {
  const segs: Array<[Pt, Pt, number]> = []
  let total = 0
  for (let i = 1; i < pts.length; i += 1) {
    const a = pts[i - 1] as Pt
    const c = pts[i] as Pt
    const len = Math.hypot(c[0] - a[0], c[1] - a[1])
    segs.push([a, c, total])
    total += len
  }
  const at = (s: number): Pt => {
    for (const [a, c, s0] of segs) {
      const len = Math.hypot(c[0] - a[0], c[1] - a[1])
      if (s <= s0 + len || c === pts[pts.length - 1]) {
        const k = len ? Math.min(1, Math.max(0, (s - s0) / len)) : 0
        return [a[0] + (c[0] - a[0]) * k, a[1] + (c[1] - a[1]) * k]
      }
    }
    return pts[pts.length - 1] ?? [0, 0]
  }
  let d = ''
  for (let s = 0; s < total; s += dash + gap) {
    const p0 = at(s)
    const p1 = at(Math.min(total, s + dash / 2))
    const p2 = at(Math.min(total, s + dash))
    d += `M${n2(p0[0])} ${n2(p0[1])}L${n2(p1[0])} ${n2(p1[1])}L${n2(p2[0])} ${n2(p2[1])}`
  }
  return d
}

/** 装饰小图（几种颜色拼的小图案：国旗、发夹）：按参考卡单位画，不算换图格 */
function decoU(b: Board, name: string, box: BoxOpt, svg: string): CoverImageLayer {
  return photo(b, art([units(b, box, svg, 0.5)], ...slotPx(b, box)), { name, ...box, deco: true, locked: true })
}

// ---------------------------------------------------------------------------
// 01 全球拜师：卧室照片底（两边百叶窗、中间一根墙柱、底下白色床品）；左边中间一张白边圆角照片格（化妆镜前的黑发女生，
// 右边一排镜前灯泡），右边白边抠图女生（棕色长卷发、黑底白点吊带，头发压住照片格的右边）；
// 顶部「全球」粉色 +「拜师」奶油色超粗圆润大字（白描边 / 深棕描边 + 投影）；左边红色图钉 + 两条撕边胶带标签（白 / 粉），
// 照片格左上一个淡紫色长尾夹；底部两行粗字（奶油 / 黄色，深棕描边 + 白外描边），第一行中间一面小国旗，第二行下面一截粉色胶带；右上一颗闪光
// ---------------------------------------------------------------------------

function bedroomSvg(): string {
  return (
    `<defs>${vgrad('bw', 0, NOTE, ['#ece6e8', '#dcd3d5'])}` +
    `<pattern id="bl" width="12" height="3.4" patternUnits="userSpaceOnUse"><rect width="12" height="3.4" fill="#f4f4f6"/><rect y="2.3" width="12" height="1.1" fill="#c8c6cc"/></pattern>` +
    `<radialGradient id="bgl" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#ffffff" stop-opacity="0.85"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></radialGradient>${blurDef('bb', 0.45)}</defs>` +
    `<rect x="-90" y="-90" width="280" height="320" fill="url(#bw)"/>` +
    `<g filter="url(#bb)">` +
    rectEl(-90, -90, 124, 188, 'url(#bl)') +
    rectEl(33, -90, 7, 192, '#cfc4c2') +
    rectEl(39.2, -90, 1.2, 192, '#b2a6a4') +
    rectEl(82, 27, 110, 71, 'url(#bl)') +
    rectEl(80.6, 25.4, 110, 2, '#c6bebe') +
    rectEl(80.6, 25.4, 1.6, 73, '#c6bebe') +
    rectEl(-90, 96, 280, 140, '#f3f0f1') +
    strokeEl('M-20 108C14 103 46 112 80 106C104 102 124 108 160 104', '#d6d0d2', 1.6, 0.8) +
    strokeEl('M-20 120C20 116 50 124 90 118C110 115 130 119 160 117', '#dcd6d8', 1.2, 0.7) +
    `</g><ellipse cx="8" cy="8" rx="44" ry="34" fill="url(#bgl)"/>`
  )
}

/** 照片格：化妆镜前的黑发女生（白 T 恤），右边一排镜前灯泡，左上窗光 */
function mirrorSvg(): string {
  const bulbs = [57, 65.5, 74, 82.5, 91, 99.5].map((y) => circleEl(38.6, y, 1.75, '#fffaf0', ' stroke="#e6d8bc" stroke-width="0.3"')).join('')
  return (
    wallU('mw', ['#f4f1ee', '#ddd6d0'], 50, 103) +
    `<defs><radialGradient id="mg" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></radialGradient></defs>` +
    `<ellipse cx="8" cy="56" rx="14" ry="10" fill="url(#mg)"/>` +
    rectEl(34.6, 30, 8, 90, '#b08462') +
    rectEl(34.6, 30, 0.9, 90, '#8e6446') +
    bulbs +
    womanU({
      id: 'pm',
      cx: 21.5,
      top: 55.5,
      chin: 85,
      turn: 3,
      glam: 0.75,
      skin: ['#f8e0d6', '#dcaa96'],
      hair: '#141114',
      hairHi: '#3c3438',
      iris: '#3a2a26',
      lip: '#d67c80',
      long: 50,
      strands: true,
      wear: 'tee',
      cloth: '#f8f8f6',
      sw: 98,
      sy: 126
    })
  )
}

/** 抠图女生：棕色长卷发、黑底白点吊带，歪着头 */
function wavyGirlSvg(): string {
  return (
    `<defs><pattern id="dots" width="10" height="10" patternUnits="userSpaceOnUse"><rect width="10" height="10" fill="#18181b"/>` +
    `<circle cx="2.5" cy="2.5" r="1.1" fill="#f2f2f2"/><circle cx="7.5" cy="7.5" r="1.1" fill="#f2f2f2"/></pattern></defs>` +
    womanU({
      id: 'pr',
      cx: 67,
      wx: 1.08,
      top: 23,
      chin: 60.5,
      rot: -6,
      turn: -7,
      look: -0.2,
      glam: 0.85,
      skin: ['#f9dfd0', '#daa48c'],
      hair: '#4a2a1e',
      hairHi: '#9c6a4a',
      iris: '#5a4034',
      lip: '#dc8a86',
      long: 72,
      wavy: true,
      front: 300,
      earring: true,
      wear: 'tank',
      cloth: 'url(#dots)',
      sw: 104,
      sy: 130
    })
  )
}

/** 小国旗：白底、中间红蓝太极圈、四角四道黑杠（参考卡单位，框 x 26.4..34、y 107.4..113.4） */
function flagSvg(): string {
  const cx = 30.2
  const cy = 110.4
  const r = 1.55
  return (
    rectEl(26.6, 107.6, 7.2, 5.6, '#ffffff', 0.7, ' stroke="#d8d0cc" stroke-width="0.2"') +
    pathEl(`M${n2(cx - r)} ${cy}A${r} ${r} 0 0 1 ${n2(cx + r)} ${cy}Z`, '#d8343c') +
    pathEl(`M${n2(cx - r)} ${cy}A${r} ${r} 0 0 0 ${n2(cx + r)} ${cy}Z`, '#1e4ea0') +
    strokeEl('M27.6 108.6L28.6 109.4M27.4 109.2L28.2 109.8M31.8 111.4L32.8 112.2M32 110.8L33 111.6M31.8 109.4L32.8 108.6M27.6 112.2L28.6 111.4', '#1a1a1a', 0.35)
  )
}

const globalMaster: CoverPresetDef = {
  id: 'cv-zd01',
  name: '全球拜师',
  style: '卧室照片 · 白边抠图人像 · 撕边胶带标签',
  tags: ['beauty', 'note'],
  ref: NOTE,
  build: (b) => {
    const frame: BoxOpt = { x: 5, y: 50.5, w: 40, h: 52.5, a: 'c' }
    const girl: BoxOpt = { x: 44, y: 17, w: 56, y2: NOTE, a: 'c', a2: 'b' }
    const round = { font: 'douyin', weight: 700 }
    const sticky: Partial<TextOpt> = { ...round, stroke: '#5a3424', sw: 0.62, stroke2: '#ffffff', sw2: 0.95, shadow: 0.9, shadowColor: 'rgba(60,30,20,0.35)', rot: -5 }
    const brown = '#7a4a38'
    return makeSpec(b, {
      bg: '#e6dfe0',
      photo: boardArt(b, [[bedroomSvg(), 0.5]]),
      layers: [
        uCell(b, '照片（化妆镜前）', frame, mirrorSvg(), { r: 1.8, stroke: '#ffffff', sw: 0.9, shadow: 1.2 }),
        uCell(b, '人像（换图后点「抠图」）', girl, wavyGirlSvg(), { edge: '#ffffff', ew: 1.1, shadow: 0.8 }, 0),
        text(b, '全球', { name: '主标题（全球）', x: 27.6, y: 15.4, size: 16, fitW: 40, ...round, color: '#ea889f', stroke: '#ffffff', sw: 1.3, shadow: 1.2, shadowColor: 'rgba(110,60,60,0.45)', rot: -2 }),
        text(b, '拜师', { name: '主标题（拜师）', x: 72, y: 13.4, size: 16, fitW: 40, ...round, color: '#fdeedc', stroke: '#8e5c46', sw: 0.6, stroke2: '#ffffff', sw2: 0.6, shadow: 1.2, shadowColor: 'rgba(110,60,40,0.5)', rot: 2 }),
        ellipse(b, { name: '图钉', x: 4.4, y: 28.8, w: 3.6, a: 'c', fill: '#e8484a', fill2: '#b81e24', radial: true, shadow: 0.6, shadowColor: 'rgba(0,0,0,0.3)' }),
        ellipse(b, { name: '图钉高光', x: 5.2, y: 29.5, w: 1, a: 'c', fill: '#ffffff', opacity: 0.7 }),
        path(b, 'M0 0L2.2 4', { name: '图钉针', x: 6.8, y: 31.6, w: 2.2, h: 4, vb: [2.2, 4], a: 'c', stroke: '#8c8c92', sw: 0.4, locked: true }),
        path(b, tapeD(21.5, 7, 3), { name: '胶带（白）', x: 10, y: 28.2, w: 21.5, h: 7, vb: [21.5, 7], a: 'c', rot: -2, fill: '#fbf8f4', shadow: 0.6, shadowColor: 'rgba(0,0,0,0.18)', locked: true }),
        text(b, '韩国站', { name: '标签 1', x: 20.8, y: 31.7, a: 'c', size: 4.6, fitW: 14.6, ...round, color: brown, stroke: '#fff4e6', sw: 0.45, rot: -2 }),
        path(b, tapeD(32, 7.6, 5), { name: '胶带（粉）', x: 6, y: 37.6, w: 32, h: 7.6, vb: [32, 7.6], a: 'c', rot: -3, fill: '#e9a7ba', shadow: 0.6, shadowColor: 'rgba(0,0,0,0.18)', locked: true }),
        text(b, '@美妆博主', { name: '标签 2', x: 22, y: 41.4, a: 'c', size: 4.6, fitW: 25, ...round, color: '#fff4e6', stroke: brown, sw: 0.55, rot: -3 }),
        ellipse(b, { name: '长尾夹（圈）', x: 2.4, y: 46.4, w: 3.4, a: 'c', stroke: '#c9b7da', sw: 0.6 }),
        rect(b, { name: '长尾夹', x: 3.6, y: 49.2, w: 5.4, h: 3.4, a: 'c', rot: 32, r: 0.5, fill: '#d6c6e4', stroke: '#b4a0c8', sw: 0.25 }),
        icon(b, 'sparkle', { name: '闪光', cx: 94, cy: 46.6, a: 'c', size: 6, color: '#ffe36a', shadow: 1.2, shadowColor: 'rgba(255,230,140,0.9)', sy: 0 }),
        icon(b, 'sparkle', { name: '闪光（小）', cx: 90.4, cy: 51.6, a: 'c', size: 3, color: '#ffe36a' }),
        icon(b, 'sparkle', { name: '闪光（小 2）', cx: 97, cy: 41.2, a: 'c', size: 2.2, color: '#ffffff' }),
        text(b, '正统　韩系', { name: '底部第一行', x: 30, y: 111.2, a: 'b', size: 9, fitW: 46, color: '#fff8ec', ...sticky }),
        decoU(b, '小国旗', { x: 26.4, y: 107.4, w: 7.6, h: 6, a: 'b', rot: -5 }, flagSvg()),
        rect(b, { name: '粉色胶带', x: 66, y: 125.8, w: 16, h: 2.2, a: 'b', rot: -5, r: 0.5, fill: '#f4a6c2', stroke: '#ffffff', sw: 0.3 }),
        text(b, '蛋壳肌底妆！', { name: '底部第二行', x: 48, y: 122.2, a: 'b', size: 9, fitW: 62, color: '#fde6a0', ...sticky })
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 02 化妆开智前 vs 开智后：上下两个照片格（上：素颜，直长发、耳朵露出来；下：全妆，长卷发，脸更大），
// 中间白色宋体粗字横跨（压在两格交界上面一点，带投影），右下白色小底板上黑色宋体小字
// ---------------------------------------------------------------------------

const SPLIT = 66.5

function bareFaceSvg(): string {
  return (
    wallU('w1', ['#d6d7da', '#b2b4b8'], 0, SPLIT) +
    womanU({
      id: 'pa',
      cx: 50,
      top: -3,
      chin: 50,
      wx: 1.2,
      glam: 0,
      skin: ['#f4ddd2', '#d9aa98'],
      hair: '#2c1e1a',
      hairHi: '#5e4236',
      iris: '#3a2a24',
      lip: '#d88c88',
      long: 64,
      strands: true,
      bangs: 'curtain',
      wear: 'tee',
      cloth: '#e6e2de',
      sw: 108,
      sy: 132
    })
  )
}

function glamFaceSvg(): string {
  return (
    wallU('w2', ['#cdd1d5', '#a7abb1'], SPLIT, NOTE) +
    womanU({
      id: 'pb',
      cx: 50,
      top: 50.5,
      chin: 124,
      wx: 1.08,
      glam: 1,
      skin: ['#f9e4da', '#dcae9c'],
      hair: '#3a2420',
      hairHi: '#7c5242',
      iris: '#4a3428',
      lip: '#dc7c84',
      long: 68,
      wavy: true,
      front: 290,
      bangs: 'curtain',
      wear: 'tee',
      cloth: '#efe9e4',
      sw: 110,
      sy: 132
    })
  )
}

const beforeAfter: CoverPresetDef = {
  id: 'cv-zd02',
  name: '化妆开智前vs开智后',
  style: '上下对比照 · 白色宋体横跨 · 白底小字',
  tags: ['beauty', 'vs', 'note'],
  ref: NOTE,
  build: (b) =>
    makeSpec(b, {
      bg: '#a9acb0',
      layers: [
        uCell(b, '照片 1（素颜）', { x: 0, y: 0, w: 100, y2: SPLIT, a2: 'c' }, bareFaceSvg()),
        uCell(b, '照片 2（妆后）', { x: 0, y: SPLIT, w: 100, y2: NOTE, a: 'c', a2: 'b' }, glamFaceSvg()),
        text(b, '化妆开智前vs开智后', {
          name: '主标题',
          x: 48.6,
          y: near(b, SPLIT, 64.2),
          a: 'c',
          size: 7.4,
          fitW: 77,
          font: 'serif',
          weight: 900,
          color: '#ffffff',
          shadow: 1.4,
          shadowColor: 'rgba(0,0,0,0.6)'
        }),
        text(b, '妆容细节+手法跟练', {
          name: '小字',
          x: 76,
          y: near(b, SPLIT, 74),
          a: 'c',
          size: 3.4,
          fitW: 34.5,
          font: 'serif',
          weight: 900,
          color: '#1a1a1a',
          bg: 'rgba(255,255,255,0.93)',
          pad: 1.2,
          r: 0
        })
      ]
    })
}

// ---------------------------------------------------------------------------
// 03 猫系亚裔妆：上下两个照片格（同一个人：棕色长卷发、八字刘海、上挑眼线、大圆耳环、黑色撞白条球衣）；
// 中间右边三行白色衬线字：GRWM / 猫系亚裔妆（半透明灰底板）/ 8mins妆教；两格左边各一行白色手写英文（被左边裁掉一截）
// ---------------------------------------------------------------------------

function catGirlSvg(id: string, top: number, y1: number, y2: number): string {
  return (
    wallU(`${id}w`, ['#a4a4aa', '#85858d'], y1, y2) +
    womanU({
      id,
      cx: 53,
      top,
      chin: top + 45,
      wx: 1.1,
      glam: 1,
      skin: ['#f4ded4', '#cfa294'],
      hair: '#4c2e24',
      hairHi: '#8e5e46',
      iris: '#8a9ab0',
      lip: '#c97a7c',
      long: 60,
      wavy: true,
      front: 230,
      bangs: 'curtain',
      hoops: 12,
      wear: 'tee',
      cloth: '#18181a',
      stripe: '#f2f2f2',
      sw: 108,
      sy: 132
    })
  )
}

const catMakeup: CoverPresetDef = {
  id: 'cv-zd03',
  name: '猫系亚裔妆',
  style: '上下双图 · 衬线字 · 半透明灰底板',
  tags: ['beauty', 'note'],
  ref: NOTE,
  build: (b) => {
    const top: BoxOpt = { x: 0, y: 0, w: 100, y2: SPLIT, a2: 'c' }
    const bottom: BoxOpt = { x: 0, y: SPLIT, w: 100, y2: NOTE, a: 'c', a2: 'b' }
    const script: TextOpt = { x: -1.6, y: 0, pin: 'left', size: 3.4, fitW: 29, font: 'dafoe', weight: 400, color: '#ffffff', opacity: 0.88 }
    const serif = { font: 'serif', color: '#ffffff', shadow: 0.8, shadowColor: 'rgba(0,0,0,0.35)' }
    return makeSpec(b, {
      bg: '#8e8e94',
      layers: [
        uCell(b, '照片 1', top, catGirlSvg('pc', -1, 0, SPLIT)),
        uCell(b, '照片 2', bottom, catGirlSvg('pd', 65, SPLIT, NOTE)),
        text(b, 'make  up  share', { ...script, name: '手写英文 1', y: cOf(b, artY(b, top, 28.6)), a: 'c' }),
        text(b, 'make  up  share', { ...script, name: '手写英文 2', y: cOf(b, artY(b, bottom, 95)), a: 'c' }),
        text(b, 'GRWM', { name: '西文', x: 78.6, y: near(b, SPLIT, 55.2), a: 'c', size: 6, fitW: 27, weight: 900, ...serif }),
        text(b, '猫系亚裔妆', {
          name: '主标题',
          x: 65,
          y: near(b, SPLIT, 64.6),
          a: 'c',
          size: 8,
          fitW: 54,
          weight: 500,
          ...serif,
          shadow: undefined,
          bg: 'rgba(118,118,126,0.5)',
          pad: 1.1,
          r: 0
        }),
        text(b, '8mins妆教', { name: '副标题', x: 76.4, y: near(b, SPLIT, 77.2), a: 'c', size: 5, fitW: 34, weight: 600, ...serif })
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 04 人生大牌彩妆：室内照片底（米色暗花墙纸、深色木框、左边白色护墙板），女生（盘发、两缕碎发、米色薄纱上衣、张嘴笑）
// 双手捧着下面一整盒抠图化妆品（黑色收纳盒：上排几块眼影盘、中排三个圆气垫 + 白色方盒、下排一排口红、粉底液、两块眼影盘）；
// 顶部黄色超粗字黑色硬投影；右中白色粗字两行（黑投影）；盒子右上粉色小花 + 黄色小字「无广！」
// ---------------------------------------------------------------------------

function luxRoomSvg(): string {
  return (
    `<defs>${vgrad('rw', 0, NOTE, ['#e6d8c0', '#cfbb9e'])}` +
    `<pattern id="rp" width="16" height="18" patternUnits="userSpaceOnUse">${strokeEl('M4 18C2 12 8 9 6 4C5 1 8 0 9 2M12 16C14 12 10 9 13 6', '#94795a', 0.5, 0.55)}${circleEl(9, 2.4, 0.9, '#a88e66', ' opacity="0.35"')}</pattern>` +
    `${blurDef('rb', 0.35)}</defs>` +
    `<rect x="-90" y="-90" width="280" height="320" fill="url(#rw)"/><rect x="-90" y="-90" width="280" height="320" fill="url(#rp)"/>` +
    `<g filter="url(#rb)">` +
    rectEl(-90, -90, 108, 100, '#b49468') +
    rectEl(-90, 10, 112, 52, '#f2ede6') +
    strokeEl('M-2 16H17V56H-2', '#d6ccc0', 0.7) +
    rectEl(-90, 62, 112, 100, '#3c2c22') +
    rectEl(54.6, -90, 3.4, 190, '#2e221c') +
    rectEl(86, -90, 3.2, 240, '#2e221c') +
    rectEl(96.6, -90, 100, 240, '#3a2c24') +
    `</g>`
  )
}

function luxGirlSvg(): string {
  return (
    womanU({
      id: 'pe',
      cx: 37,
      top: 27.3,
      chin: 64,
      wx: 1.12,
      turn: -2,
      glam: 0.8,
      skin: ['#fae3d9', '#dcaa98'],
      hair: '#2a1a16',
      hairHi: '#5e3e30',
      iris: '#3a2620',
      lip: '#e2606c',
      mouth: 'open',
      bun: [-36, 32],
      earring: true,
      wear: 'knit',
      cloth: '#ecdcc8',
      sw: 102,
      sy: 126,
      neckline: 4
    }) + strokeEl('M24.6 43C21.6 52 25.4 60 22 68C20.6 72 22 76 20.6 79M49.4 43C52.4 52 48.8 60 52 67C53.4 71 51.8 74 53.2 77', '#2a1a16', 0.9, 0.9)
  )
}

/** 捧着盒子的左手（贴底：和底下的收纳盒对齐） */
const luxHandSvg = (): string =>
    handU({ x: 8.6, y: 121, s: 1.7, rot: 62, skin: '#f6dacb', edge: '#d0a08a', fingers: [0.75, 0.82, 0.76, 0.6], spread: 4, thumb: [-50, 0.55], arm: 26, nail: '#f4c8c8' })

/** 一整盒化妆品（参考卡单位，框 x 12..100、y 81..133.3）：黑色收纳盒 + 三排单品，牌子一律不写 */
function traySvg(): string {
    const it = (x: number, y: number, w: number, h: number, fill: string, rx = 0.6): string => rectEl(x, y, w, h, fill, rx)
    const tubes = [
        [17.4, 101.2, '#7a1c22'],
        [21.6, 102, '#c99c98'],
        [25.8, 103.2, '#efcfcc'],
        [30, 104.2, '#151517']
    ] as Array<[number, number, string]>
    const lilac = ['#f2e8f6', '#dcd0ec', '#f6dce6', '#e8e0f4', '#d4c6e6', '#f0e4ec']
    return (
        `<defs>${hgrad('tg', 50, 65, ['#a87c34', '#f2d68a', '#b88a3c'])}` +
        `<radialGradient id="tp" cx="0.4" cy="0.35" r="0.7"><stop offset="0" stop-color="#fcdade"/><stop offset="1" stop-color="#e49aa8"/></radialGradient>` +
        `${vgrad('tf', 112, 134, ['#efd6bc', '#d8b490'])}</defs>` +
        pathEl('M25 81.6L101 83V136H11.4Z', '#111113') +
        pathEl('M26.4 84L100 85.4V136H14.2Z', '#2a2a2e') +
        strokeEl('M26.4 84L100 85.4', '#4c4c52', 0.5) +
        // 上排：米色眼影盘、黑色长盘、暗红小盒、黑色长盘、黑金小盒
        it(27, 87, 17, 13, '#ecd8cc', 0.8) +
        it(28.6, 88.6, 13.8, 9.8, '#e2c2b2', 0.4) +
        strokeEl('M35.5 88.6V98.4M28.6 93.5H42.4', '#f6eae0', 0.45) +
        it(44.6, 88, 17.4, 9.6, '#19191d') +
        strokeEl('M48.6 92.8H58', '#8a8a90', 0.5, 0.6) +
        it(62.6, 86.4, 12.6, 12.6, '#5e2428') +
        `<ellipse cx="68.9" cy="92.7" rx="3.4" ry="4.4" fill="none" stroke="#d8b46a" stroke-width="0.5"/>` +
        it(76, 85.6, 14, 10, '#1c1c22') +
        strokeEl('M79 89.6H87', '#cfcfd4', 0.6, 0.5) +
        it(90.4, 87, 8.8, 10, '#2c2228') +
        strokeEl('M93 90L96.6 94M96.6 90L93 94', '#d8b46a', 0.5) +
        // 中排：粉色气垫、金色气垫、粉色气垫、白色方盒
        circleEl(43.6, 102.6, 6.6, 'url(#tp)', ' stroke="#f8e2e6" stroke-width="0.5"') +
        circleEl(57.4, 102, 7.8, 'url(#tg)') +
        strokeEl('M53 97.6C55 100 59.8 104 61.8 106.4M61.8 97.6C59.8 100 55 104 53 106.4', '#f8f0dc', 0.9, 0.85) +
        circleEl(73.8, 105.6, 7.6, 'url(#tp)') +
        strokeEl('M71 103C73 101 76.6 102 76.4 104.4C76.2 106.6 72.6 106.6 72.6 109', '#d4909c', 0.5) +
        it(81.4, 98.4, 17.6, 15, '#f5f3ef', 1.2) +
        `<ellipse cx="90.2" cy="105.9" rx="3" ry="2.6" fill="none" stroke="#2a2a2e" stroke-width="0.5"/>` +
        // 下排：一排口红、黑色小盒、粉底液、淡紫眼影盘、棕色眼影盘
        tubes.map(([x, y, c]) => it(x, y, 3.8, 30, c, 0.5) + it(x, y, 3.8, 3.6, '#2a1c1c', 0.5) + strokeEl(`M${n2(x + 0.9)} ${n2(y + 5)}V${n2(y + 27)}`, '#ffffff', 0.5, 0.25)).join('') +
        it(42.6, 106, 9.4, 11.6, '#1b1b1f') +
        it(43.6, 107, 7.4, 9.6, '#3a3a40', 0.3) +
        it(40.6, 117, 10.8, 19, 'url(#tf)', 0.8) +
        it(40.6, 117, 10.8, 3, '#141416', 0.6) +
        it(54, 112.4, 20.4, 22, '#efe8f4', 0.8) +
        lilac.map((c, i) => it(55.6 + (i % 3) * 6.2, 114.2 + Math.floor(i / 3) * 9.6, 5.4, 8.6, c, 0.4)).join('') +
        it(75, 113.4, 24, 22, '#5c3428', 0.8) +
        it(77, 115.4, 20, 9, '#7a4636', 0.4)
    )
}

const luxMakeup: CoverPresetDef = {
  id: 'cv-zd04',
  name: '人生大牌彩妆',
  style: '室内照片 · 一整盒抠图化妆品 · 黄字硬投影',
  tags: ['beauty', 'note'],
  ref: NOTE,
  build: (b) =>
    makeSpec(b, {
      bg: '#d6c4aa',
      photo: boardArt(b, [
        [luxRoomSvg(), 0.5],
        [luxGirlSvg(), 0.5],
        [luxHandSvg(), 1]
      ]),
      layers: [
        uCell(b, '产品（换图后点「抠图」）', { x: 12, y: 81, w: 88, h: NOTE - 81, a: 'b' }, traySvg(), { shadow: 1 }),
        text(b, '人生大牌彩妆', { name: '主标题', x: 50.4, y: 12.6, size: 15, fitW: 92, weight: 900, color: '#fff38c', shadow: 0, sx: 0.9, sy: 1.1, shadowColor: '#141414' }),
        text(b, '长期主义\n无平替', {
          name: '副标题',
          x: 78,
          y: onBg(b, 46.2),
          a: 'c',
          size: 7.6,
          fitW: 32,
          lh: 1.32,
          weight: 900,
          color: '#ffffff',
          shadow: 0.9,
          sx: 0.4,
          sy: 0.6,
          shadowColor: 'rgba(0,0,0,0.85)'
        }),
        icon(b, 'sakura', { name: '小花', cx: 64.6, cy: 85.6, a: 'b', size: 6, color: '#f27aa8' }),
        text(b, '无广！', { name: '小字', x: 74.6, y: 84.2, a: 'b', size: 4.4, fitW: 15, font: 'douyin', weight: 700, color: '#fff27a', stroke: '#3a2c1a', sw: 0.35, rot: -8 })
      ]
    })
}

// ---------------------------------------------------------------------------
// 05 洋娃娃 doll 感妆：人像照片底（黑色长卷发、齐刘海、两个银色蝴蝶结发夹、大眼娃娃妆，左上墙上一幅小画、右边绿植和书架）；
// 右下抠图素颜小人像（黑长发、发箍），外面一圈白色虚线拱门；左中白底黑描边胶囊「今日plog」（歪一点），
// 下面两行黑字白粗描边（外面再包一圈深色细边）
// ---------------------------------------------------------------------------

/** 银色蝴蝶结发夹（参考卡单位，中心 (x, y)） */
function bowU(x: number, y: number, s: number, rot: number): string {
  return (
    `<g transform="translate(${n2(x)} ${n2(y)}) rotate(${rot}) scale(${s})">` +
    pathEl('M0 0L-3.2 -2.2Q-4 0 -3.2 2.2ZM0 0L3.2 -2.2Q4 0 3.2 2.2ZM0 0L-1.4 4.2L-0.4 4.4ZM0 0L1.4 4.2L0.4 4.4Z', '#eef0f4') +
    strokeEl('M0 0L-3.2 -2.2Q-4 0 -3.2 2.2ZM0 0L3.2 -2.2Q4 0 3.2 2.2Z', '#9a9aa4', 0.22) +
    circleEl(0, 0, 0.7, '#d8dae0') +
    `</g>`
  )
}

function dollRoomSvg(): string {
  const books = ['#e8c4c8', '#c8d8e8', '#f4e2b8', '#d8b0c0', '#b8c8b0']
    .map((c, i) => rectEl(86 + i * 2.6, 44 - (i % 2) * 1.6, 2.2, 10 + (i % 2) * 1.6, c, 0.2))
    .join('')
  return (
    wallU('dw', ['#ece6e0', '#d9cfc6']) +
    `<defs>${blurDef('db', 0.5)}</defs><g filter="url(#db)">` +
    rectEl(4.6, -4, 16.4, 24, '#7a5a40', 0.4) +
    rectEl(6, -2.6, 13.6, 21.2, '#f4e6d4') +
    circleEl(12.8, 7.4, 2.8, '#e2705e') +
    strokeEl('M7.6 12.4H18M7.6 14.6H18M7.6 16.8H18', '#7a9ac0', 0.5) +
    rectEl(84, 26, 30, 60, '#efe8e0') +
    rectEl(84, 54.6, 30, 1.2, '#cdbfae') +
    books +
    rectEl(86, 62, 6, 9, '#e8e0d6', 0.6) +
    leavesU(96, 34, 16, 14, 3, '#5a7a48') +
    leavesU(92, 6, 14, 12, 5, '#6a8a52', 160) +
    `</g>`
  )
}

function dollGirlSvg(): string {
  return (
    womanU({
      id: 'pf',
      cx: 50,
      top: 13,
      chin: 65.5,
      glam: 1,
      eyeK: 1.22,
      lash: true,
      blush: 0.42,
      skin: ['#fbe7e1', '#e2b4a8'],
      hair: '#141214',
      hairHi: '#423a3e',
      iris: '#6a7a90',
      lip: '#e8808c',
      long: 96,
      wavy: true,
      front: 240,
      bangs: 'full',
      wear: 'tee',
      cloth: '#f6f2ee',
      sw: 100,
      sy: 150
    }) +
    bowU(22.8, 33, 1.15, -30) +
    bowU(76.2, 36, 1.15, 28)
  )
}

/** 素颜小人像：黑长发、黑色发箍、一个小发夹 */
function bareGirlSvg(): string {
  return (
    womanU({
      id: 'pg',
      cx: 75.5,
      top: 73.5,
      chin: 110.5,
      glam: 0,
      freckles: true,
      skin: ['#f0cdb8', '#cf9c82'],
      hair: '#1a1616',
      hairHi: '#3a3232',
      iris: '#3a2a24',
      lip: '#cf8c84',
      long: 50,
      strands: true,
      wear: 'tee',
      cloth: '#ece8e4',
      sw: 104,
      sy: 130
    }) +
    strokeEl('M62.4 84.4A13.5 16.4 0 0 1 88.6 84.4', '#26222a', 1.3) +
    rectEl(61.8, 76.4, 4.6, 1.8, '#c8c8d0', 0.5, ' transform="rotate(-40 64 77.3)"')
  )
}

/** 虚线拱门（框 x 44..100、y 64..133.3 的局部坐标）：左边一道往上，绕过头顶，右边垂下来 */
function archPts(): Pt[] {
  const cx = 73.6 - 44
  const cy = 88.6 - 64
  const pts: Pt[] = [[46.6 - 44, NOTE - 64 + 1], [51.8 - 44, cy]]
  for (let i = 0; i <= 24; i += 1) {
    const a = Math.PI + (i / 24) * (Math.PI + 0.3)
    pts.push([cx + Math.cos(a) * 21.8, cy + Math.sin(a) * 21.6])
  }
  return pts
}

const dollMakeup: CoverPresetDef = {
  id: 'cv-zd05',
  name: '洋娃娃 doll感妆',
  style: '人像照片 · 抠图素颜对比 · 白色虚线框',
  tags: ['beauty', 'vs', 'note'],
  ref: NOTE,
  build: (b) => {
    const pop = { font: 'douyin', weight: 700, italic: true, color: '#3a3a3e', stroke: '#ffffff', sw: 1.15, stroke2: '#26262a', sw2: 0.45, rot: -3 }
    return makeSpec(b, {
      bg: '#e2dad2',
      photo: boardArt(b, [
        [dollRoomSvg(), 0.5],
        [dollGirlSvg(), 0.5]
      ]),
      layers: [
        uCell(b, '人像（换图后点「抠图」）', { x: 55, y: 67, w: 45, h: NOTE - 67, a: 'b' }, bareGirlSvg()),
        path(b, dashesD(archPts(), 2.6, 1.8), {
          name: '虚线框',
          x: 44,
          y: 64,
          w: 56,
          h: NOTE - 64,
          vb: [56, Math.round((NOTE - 64) * 100) / 100],
          a: 'b',
          stroke: '#ffffff',
          sw: 0.95,
          shadow: 0.5,
          shadowColor: 'rgba(0,0,0,0.25)',
          locked: true
        }),
        text(b, '今日plog', { name: '胶囊', x: 18.6, y: 79.2, a: 'b', size: 4.8, fitW: 24, weight: 700, color: '#141414', bg: '#ffffff', pad: 1.1, r: 4, bgStroke: '#141414', bgSw: 0.4, rot: -5 }),
        text(b, '洋娃娃', { name: '主标题（上）', x: 30.6, y: 94.2, a: 'b', size: 8.6, fitW: 33, ...pop }),
        text(b, 'doll感妆', { name: '主标题（下）', x: 30, y: 104.6, a: 'b', size: 8.6, fitW: 48, ...pop })
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 06 年度爱用彩妆：室内人像照片底（米色墙、白色门框、左边木架子上的绿植和小熊、右边一盆绿植），
// 女生（黑长发齐刘海、墨镜架在头顶、右边一撮翘起来的头发、黑白格子挂脖上衣，歪头笑）；
// 头顶一圈九个白边抠图化妆品（四色眼影盘、黑色四色盘、黑色粉饼、黑色方粉饼、睫毛膏、粉色口红、古铜修容盘、遮瑕、粉底液），各歪一点；
// 底部白色超粗字带黑影，右边两行黄色小字 Makeup Sharing，字后面一行半透明手写英文
// ---------------------------------------------------------------------------

function favRoomSvg(): string {
  return (
    wallU('fw', ['#d2c5b2', '#b7a892']) +
    `<defs>${blurDef('fb', 0.55)}</defs><g filter="url(#fb)">` +
    rectEl(63.4, 4, 20.4, 90, '#ebe5dc') +
    rectEl(66, 7, 15.2, 87, '#d8cfc2') +
    rectEl(-90, 72, 116, 1.8, '#a8845e') +
    rectEl(-90, 92, 116, 1.8, '#a8845e') +
    rectEl(-90, 112, 116, 1.8, '#a8845e') +
    rectEl(24.6, 60, 1.8, 120, '#9a7650') +
    rectEl(3, 64, 7, 8, '#c8b8a4', 1) +
    rectEl(14, 66, 6, 6, '#e8e0d4', 1) +
    circleEl(7.4, 86, 4, '#a07850') +
    circleEl(4.6, 82.6, 1.6, '#a07850') +
    circleEl(10.2, 82.6, 1.6, '#a07850') +
    circleEl(7.4, 89.4, 3.2, '#b08a62') +
    rectEl(15, 102, 8, 10, '#e4dccf', 0.8) +
    leavesU(8, 66, 14, 11, 7, '#5c7848') +
    circleEl(22, 63, 1.6, '#f0b8c4') +
    circleEl(25, 61.6, 1.4, '#f6ccd6') +
    circleEl(23.6, 64.6, 1.2, '#e8a0b0') +
    leavesU(93, 112, 22, 22, 9, '#4e6a40') +
    leavesU(88, 76, 16, 16, 11, '#58764a') +
    rectEl(87, 114, 12, 14, '#8a6a4c', 1) +
    `</g>`
  )
}

function favGirlSvg(): string {
  return (
    `<defs><pattern id="gh" width="18" height="18" patternUnits="userSpaceOnUse"><rect width="18" height="18" fill="#f4f4f2"/>` +
    `<rect width="9" height="18" fill="#151515" opacity="0.58"/><rect width="18" height="9" fill="#151515" opacity="0.58"/></pattern></defs>` +
    womanU({
      id: 'ph',
      cx: 45,
      top: 27.5,
      chin: 64.5,
      wx: 1.05,
      rot: -6,
      glam: 0.6,
      skin: ['#f9ddd2', '#d8a690'],
      hair: '#121012',
      hairHi: '#363234',
      iris: '#3a2620',
      lip: '#e2908e',
      long: 56,
      strands: true,
      bangs: 'full',
      earring: true,
      wear: 'halter',
      cloth: 'url(#gh)',
      sw: 112,
      sy: 140
    }) +
        `<g transform="translate(0 4.4) rotate(-7 43 22)">` +
    `<ellipse cx="35.4" cy="22.6" rx="6.2" ry="3.4" fill="#2c2c30" fill-opacity="0.85" stroke="#c8c8cc" stroke-width="0.5"/>` +
    `<ellipse cx="50.6" cy="22.6" rx="6.2" ry="3.4" fill="#2c2c30" fill-opacity="0.85" stroke="#c8c8cc" stroke-width="0.5"/>` +
    strokeEl('M41.6 22Q43 20.8 44.4 22M29.2 21.6L25.6 23.4M56.8 21.6L60.4 23.4', '#c8c8cc', 0.5) +
    `<ellipse cx="33.6" cy="21.4" rx="2.4" ry="0.8" fill="#ffffff" opacity="0.25"/></g>`
  )
}

/** 06 的单品：x / y / w / h 是格子的范围（参考卡单位），都画成正放的，歪的角度交给格子的 rot */
type Prod = (x: number, y: number, w: number, h: number) => string

const pans = (x: number, y: number, w: number, h: number, cols: number, colors: string[], box: [number, number, number, number]): string =>
    colors
        .map((c, i) => {
            const [bx, by, bw, bh] = box
            const rows = Math.ceil(colors.length / cols)
            const pw = (bw - (cols - 1) * 0.04) / cols
            const ph = (bh - (rows - 1) * 0.05) / rows
            return rectEl(x + w * (bx + (i % cols) * (pw + 0.04)), y + h * (by + Math.floor(i / cols) * (ph + 0.05)), w * pw, h * ph, c, w * 0.02)
        })
        .join('')

const PRODUCTS: Array<{ name: string; box: BoxOpt; draw: Prod }> = [
    {
        name: '四色眼影盘',
        box: { x: 8.5, y: 11.5, w: 13, h: 11, rot: 4 },
        draw: (x, y, w, h) =>
            `<defs>${hgrad('g', x, x + w, ['#a8803c', '#f2dc9e', '#b8904a'])}</defs>` +
            rectEl(x + w * 0.03, y + h * 0.05, w * 0.94, h * 0.9, 'url(#g)', w * 0.06) +
            rectEl(x + w * 0.1, y + h * 0.14, w * 0.8, h * 0.72, '#2a2420', w * 0.03) +
            pans(x, y, w, h, 3, ['#f4d6b8', '#e8a87a', '#d48a5a', '#a65a3a', '#6e3a2a', '#c8805a'], [0.13, 0.18, 0.74, 0.64])
    },
    {
        name: '黑色四色盘',
        box: { x: 29.6, y: 2.6, w: 9, h: 12.6, rot: -2 },
        draw: (x, y, w, h) =>
            rectEl(x + w * 0.04, y + h * 0.02, w * 0.92, h * 0.96, '#141416', w * 0.08) +
            rectEl(x + w * 0.16, y + h * 0.07, w * 0.68, h * 0.12, '#dcd8d4', w * 0.02) +
            pans(x, y, w, h, 2, ['#eab6be', '#c47a88', '#f2d2ce', '#8e4a5a'], [0.14, 0.26, 0.72, 0.66])
    },
    {
        name: '黑色粉饼',
        box: { x: 58.6, y: 2.6, w: 10.4, h: 12.8, rot: 14 },
        draw: (x, y, w, h) =>
            rectEl(x + w * 0.06, y + h * 0.03, w * 0.88, h * 0.94, '#18181c', w * 0.08) +
            pathEl(`M${n2(x + w * 0.1)} ${n2(y + h * 0.24)}L${n2(x + w * 0.9)} ${n2(y + h * 0.08)}V${n2(y + h * 0.3)}L${n2(x + w * 0.1)} ${n2(y + h * 0.5)}Z`, '#ffffff', 0.1) +
            strokeEl(`M${n2(x + w * 0.06)} ${n2(y + h * 0.62)}H${n2(x + w * 0.94)}`, '#3c3c42', 0.35) +
            rectEl(x + w * 0.32, y + h * 0.8, w * 0.36, h * 0.04, '#8a8a90')
    },
    {
        name: '黑色方粉饼',
        box: { x: 75.4, y: 10.8, w: 14, h: 14, rot: 14 },
        draw: (x, y, w, h) =>
            `<defs><linearGradient id="s" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fafafa"/><stop offset="1" stop-color="#d6d6dc"/></linearGradient></defs>` +
            rectEl(x + w * 0.04, y + h * 0.04, w * 0.92, h * 0.92, '#141418', w * 0.06) +
            rectEl(x + w * 0.17, y + h * 0.17, w * 0.66, h * 0.62, 'url(#s)', w * 0.02) +
            rectEl(x + w * 0.38, y + h * 0.85, w * 0.24, h * 0.03, '#9a9aa2')
    },
    {
        name: '睫毛膏',
        box: { x: 91.6, y: 18.8, w: 3.8, h: 13.6, rot: 6 },
        draw: (x, y, w, h) =>
            `<defs>${hgrad('m', x + w * 0.18, x + w * 0.82, ['#a8a8b0', '#f4f4f8', '#b8b8c0'])}</defs>` +
            rectEl(x + w * 0.18, y + h * 0.02, w * 0.64, h * 0.96, 'url(#m)', w * 0.3) +
            rectEl(x + w * 0.18, y + h * 0.02, w * 0.64, h * 0.16, '#2a2a2e', w * 0.3) +
            rectEl(x + w * 0.18, y + h * 0.44, w * 0.64, h * 0.03, '#8a8a92')
    },
    {
        name: '粉色口红',
        box: { x: 5.8, y: 30.2, w: 5.8, h: 13, rot: 20 },
        draw: (x, y, w, h) =>
            `<defs>${hgrad('p', x + w * 0.14, x + w * 0.86, ['#d88c98', '#f6c4cc', '#d07c8a'])}</defs>` +
            rectEl(x + w * 0.14, y + h * 0.4, w * 0.72, h * 0.58, 'url(#p)', w * 0.1) +
            rectEl(x + w * 0.14, y + h * 0.02, w * 0.72, h * 0.4, '#f8d4da', w * 0.1) +
            strokeEl(`M${n2(x + w * 0.14)} ${n2(y + h * 0.41)}H${n2(x + w * 0.86)}`, '#ffffff', 0.35, 0.9)
    },
    {
        name: '古铜修容盘',
        box: { x: 83, y: 34, w: 9, h: 11.6, rot: 32 },
        draw: (x, y, w, h) =>
            `<defs><radialGradient id="c" cx="0.42" cy="0.38" r="0.7"><stop offset="0" stop-color="#d4945e"/><stop offset="1" stop-color="#8a4e2c"/></radialGradient></defs>` +
            rectEl(x + w * 0.04, y + h * 0.04, w * 0.92, h * 0.92, '#d2cdc6', w * 0.22) +
            rectEl(x + w * 0.14, y + h * 0.13, w * 0.72, h * 0.74, 'url(#c)', w * 0.16)
    },
    {
        name: '遮瑕',
        box: { x: 4.8, y: 48.8, w: 6, h: 11.6, rot: -22 },
        draw: (x, y, w, h) =>
            rectEl(x + w * 0.12, y + h * 0.4, w * 0.76, h * 0.58, '#f7f5f3', w * 0.1) +
            rectEl(x + w * 0.12, y + h * 0.02, w * 0.76, h * 0.4, '#f2b4be', w * 0.1) +
            strokeEl(`M${n2(x + w * 0.3)} ${n2(y + h * 0.6)}V${n2(y + h * 0.9)}`, '#d8a8b0', 0.3)
    },
    {
        name: '粉底液',
        box: { x: 88, y: 48.8, w: 6.8, h: 13.6, rot: 22 },
        draw: (x, y, w, h) =>
            rectEl(x + w * 0.36, y + h * 0.02, w * 0.3, h * 0.1, '#e4e4e8', w * 0.05) +
            rectEl(x + w * 0.6, y + h * 0.04, w * 0.26, h * 0.04, '#e4e4e8') +
            rectEl(x + w * 0.42, y + h * 0.12, w * 0.18, h * 0.1, '#d4d4da') +
            rectEl(x + w * 0.12, y + h * 0.22, w * 0.76, h * 0.76, '#f8f6f4', w * 0.14) +
            rectEl(x + w * 0.12, y + h * 0.5, w * 0.76, h * 0.2, '#f2c6cc')
    }
]

const yearFav: CoverPresetDef = {
  id: 'cv-zd06',
  name: '年度爱用彩妆',
  style: '室内人像 · 头顶一圈白边抠图化妆品',
  tags: ['beauty', 'note'],
  ref: NOTE,
  build: (b) => {
    const follow = (y: number): number => onBg(b, y)
    return makeSpec(b, {
      bg: '#c6b8a4',
      photo: boardArt(b, [
        [favRoomSvg(), 0.5],
        [favGirlSvg(), 0.5]
      ]),
      layers: [
        PRODUCTS.map((p, i) => {
          const box = ride(p.box, follow)
          return uCell(b, `产品 ${i + 1}（换图后点「抠图」）`, box, p.draw(box.x, box.y, box.w, box.h ?? box.w), { edge: '#ffffff', ew: 0.7, shadow: 0.6 })
        }),
        text(b, 'Makeup\nSharing', { name: '西文小字', x: 70, y: follow(67.6), a: 'c', pin: 'left', size: 2.8, fitW: 14, lh: 1.25, weight: 700, color: '#fff27a', shadow: 0.6, shadowColor: 'rgba(0,0,0,0.45)' }),
        text(b, 'Annual  Favorite  Makeup', { name: '手写英文', x: 68, y: 111.2, a: 'c', size: 3.4, fitW: 40, font: 'dafoe', weight: 400, color: '#ffffff', opacity: 0.55 }),
        text(b, '年度爱用彩妆', { name: '主标题', x: 41.6, y: 100.6, a: 'c', size: 10, fitW: 67, weight: 900, color: '#ffffff', shadow: 0.8, sx: 0.5, sy: 0.7, shadowColor: 'rgba(0,0,0,0.9)' })
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 07 夏日伪素颜：暗调人像大特写照片底（灰墙、黑色直长发、几缕碎发飘过脸，四周压暗）；
// 顶部宋体大字「夏日」青蓝色 +「伪素颜」白色（两个文字图层，后一段接在前一段后面）；下巴下面一行白色手写字
// ---------------------------------------------------------------------------

function summerFaceSvg(): string {
  return (
    wallU('sw', ['#a8a6aa', '#7c7a80', '#4a484e']) +
    womanU({
      id: 'pi',
      cx: 42,
      top: -1,
      chin: 93,
      wx: 0.9,
      turn: 5,
      glam: 0.35,
      skin: ['#f2d9d1', '#c8988c'],
      hair: '#141012',
      hairHi: '#2e2729',
      iris: '#3a2620',
      lip: '#dc8c96',
      long: 62,
      strands: true,
      wear: 'tee',
      cloth: '#d6d6da',
      sw: 64,
      sy: 140
    }) +
    strokeEl('M30 74C44 80 62 81 84 74M40 86C56 87 72 84 88 78', '#1a1416', 0.22, 0.4) +
    `<defs><radialGradient id="vg" cx="0.45" cy="0.42" r="0.7"><stop offset="0.45" stop-color="#000000" stop-opacity="0"/><stop offset="1" stop-color="#000000" stop-opacity="0.6"/></radialGradient></defs>` +
    `<rect x="-90" y="-90" width="280" height="320" fill="url(#vg)"/>` +
    `<defs><linearGradient id="vd" gradientUnits="userSpaceOnUse" x1="0" y1="84" x2="0" y2="140"><stop offset="0" stop-color="#000000" stop-opacity="0"/><stop offset="1" stop-color="#000000" stop-opacity="0.55"/></linearGradient></defs>` +
    `<rect x="-90" y="84" width="280" height="160" fill="url(#vd)"/>`
  )
}

const summerBare: CoverPresetDef = {
  id: 'cv-zd07',
  name: '夏日伪素颜',
  style: '暗调人像特写 · 双色宋体 · 手写字',
  tags: ['beauty', 'dark', 'note'],
  ref: NOTE,
  build: (b) => {
    const ls = 3.2
    const head: TextOpt = { name: '主标题（夏日）', x: 7.6, y: 11.6, pin: 'left', size: 12, fitW: 32.6, ls, font: 'serif', weight: 900, color: '#3cc6de', shadow: 1.2, shadowColor: 'rgba(0,0,0,0.45)' }
    // 宋体的汉字一样宽：后一段的 fitW 照前一段的字号算，两段字一样大
    const fit2 = (((head.fitW ?? 0) - 2 * ls) / 2) * 3 + 3 * ls
    return makeSpec(b, {
      bg: '#2a2628',
      photo: boardArt(b, [[summerFaceSvg(), 0.5]]),
      layers: [
        text(b, '夏日', head),
        text(b, '伪素颜', { ...head, name: '主标题（伪素颜）', x: textEnd('夏日', head) + 3.4, fitW: fit2, color: '#ffffff' }),
        text(b, '越热!越美丽', { name: '手写字', x: 51, y: onBg(b, 103.4), a: 'c', size: 9, fitW: 88, ls: 2, font: 'longcang', weight: 400, color: '#ffffff', shadow: 1, shadowColor: 'rgba(0,0,0,0.5)' })
      ]
    })
  }
}

export const SHEET30: CoverPresetDef[] = [globalMaster, beforeAfter, catMakeup, luxMakeup, dollMakeup, yearFav, summerBare]
