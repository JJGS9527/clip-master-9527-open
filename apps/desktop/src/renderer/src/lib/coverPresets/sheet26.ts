/**
 * 封面预设 · 第五批 · 发型 / 穿搭 / 妆容 YouTube 横版六款（横版 16:9，参考「排版参考1/封面」截图
 * 025357 / 025413 / 025435 / 025444 / 025513 / 031119）：
 * 01 你的发型太无聊了（025357）：黄橙做旧纸纹底，三个抠图大头（蓝发 / 红发双马尾 / 绿色寸头），顶部白色粗字 + 红色超粗字，都描黑边；
 * 02 时髦穿搭（025413）：三张竖条街拍照片拼一排，中间白色超粗大字横跨 + 白色手写小字；
 * 03 从零搭衣橱（025435）：白底，左边戴耳机的侧脸大特写（抠图），右边一堆抠图单品（T 恤、乐福鞋、胸针、牛仔裤、手表、夹克、耳机线）带落影，
 *    顶部黑色斜体宋体大字 + 红色粗字小标题；
 * 04 如何用 10 件单品搭出一周（025444）：左 2/3 白窗帘室内照片（黑西装女生靠着小圆桌）压黑色粗字，右 1/3 浅灰底 3 × 3 穿搭卡片；
 * 05 假行家（025513）：街头咖啡馆照片底，中间托下巴的抠图主播 + 左下、右上两个小全身像（都是白边），
 *    照片里右边那个人被红色大叉划掉，红色手绘箭头、红圈，底部略倾斜的白色超粗字描黑边；
 * 06 亚洲女孩日常妆教（031119）：左边上下两张 + 右边一张人脸大特写，左上几行黑色小字标注，中间一行白色手写小字。
 *
 * 截图自带的视频时长角标不做；英文标题都换成中文（02 / 06 的手写英文换成中文手写，06 留 GRWM 当点缀），05 照片里的 BAR 灯牌只画成一圈霓虹框。
 * 抠图格（名字带「抠图」的格子）换完图点「抠图」：名字带「人像」的按人像抠（01 的三个大头、03 的侧脸、05 的主播和两个小全身像），
 * 「产品」按主体抠（03 的七件单品，白底的商品图抠完自带落影）。其余是普通照片格：02 的三张街拍、04 的室内照片和九张穿搭卡片、06 的三张脸，
 * 05 的街景是满版底图。
 *
 * 占位插画都是按参考卡单位画的 SVG 片段（坐标直接写参考上量出来的 x / y），格子在更高的版面里拉长时，
 * 按格子贴着参考卡的哪条边决定多出来的高度在上还是在下，墙、地面、身子都往外多画了一截。人物照前几组的路子画剪影：
 * 头发、皮肤、衣服分色，不画五官（06 是妆容特写，只加了细眉、闭眼的睫毛线、腮红和嘴唇当妆面提示）。
 */
import { grain, scene, svgUrl, type Scene, type Thing } from './art'
import { cell, item, product, type CellOpt } from './batch5'
import { boardPx, full, fullImage, fullPath, makeSpec, photo, rect, slotPx, text, type Board, type BoxOpt, type CoverPresetDef } from './kit'
import type { CoverImageLayer } from '../coverDraw'

const WIDE = 56.25
const n2 = (v: number): string => String(Math.round(v * 100) / 100)
const r3 = (v: number): number => Math.round(v * 1000) / 1000

type Pt = [number, number]

// ---------------------------------------------------------------------------
// 占位插画：几层 scene() 和自己拼的 SVG 片段叠成一张
// ---------------------------------------------------------------------------

/** 自己拼的 SVG 片段（像素坐标，画面 W × H） */
type Frag = (W: number, H: number) => string
type Part = Scene | Frag

const SVG_PREFIX = 'data:image/svg+xml;charset=utf-8,'

/** 几层叠成一张占位图（data URL）：每层 scene 的 id 加上层号前缀（各层的渐变 id 会重名） */
function art(parts: Part[], W: number, H: number): string {
  const defs: string[] = []
  const body: string[] = []
  parts.forEach((p, k) => {
    if (typeof p === 'function') {
      body.push(p(W, H))
      return
    }
    const svg = decodeURIComponent(scene(p, W, H).slice(SVG_PREFIX.length)).replace(/(id="|url\(#|href="#)/g, `$1p${k}`)
    const m = /<defs>([\s\S]*)<\/defs>([\s\S]*)<\/svg>$/.exec(svg)
    defs.push(m?.[1] ?? '')
    body.push(m?.[2] ?? '')
  })
  return svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>${defs.join('')}</defs>${body.join('')}</svg>`)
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

/** 多边形路径（参考卡单位） */
const poly = (pts: Pt[]): string => `M${pts.map(([x, y]) => `${n2(x)} ${n2(y)}`).join('L')}Z`

/** 竖直方向的线性渐变（参考卡单位，从 y1 到 y2） */
const vgrad = (id: string, y1: number, y2: number, c1: string, c2: string): string =>
  `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="${y1}" x2="0" y2="${y2}"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient>`

/** 一束尖刺（炸开的发梢）：从 (cx, cy) 往各个方向（度，0 = 往右、-90 = 往上）伸出细长三角，w = 根部半宽 */
function fanD(cx: number, cy: number, tips: Array<[number, number]>, w: number): string {
  return tips
    .map(([deg, len]) => {
      const a = (deg * Math.PI) / 180
      const ux = Math.cos(a)
      const uy = Math.sin(a)
      const bend = len * 0.12
      return (
        `M${n2(cx - uy * w)} ${n2(cy + ux * w)}` +
        `Q${n2(cx + ux * len * 0.55 - uy * bend)} ${n2(cy + uy * len * 0.55 + ux * bend)} ${n2(cx + ux * len)} ${n2(cy + uy * len)}` +
        `L${n2(cx + uy * w)} ${n2(cy - ux * w)}Z`
      )
    })
    .join('')
}

// ---------------------------------------------------------------------------
// 全身站姿剪影（照 sheet24：局部坐标 100 × 100，头顶在 y 3.6、脚底在 100、中线 x 50）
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

/** 一身穿搭的颜色：上衣、裤子、肤色、头发（或帽子）、长发、鞋 */
type Outfit = { top: string; bottom: string; skin?: string; hair?: string; long?: boolean; shoes?: string }

/** 站姿剪影的 SVG（transform 把局部坐标放到位；id = 渐变的 id，同一张图里别重名） */
function walkerSvg(id: string, o: Outfit, transform: string): string {
  const hair = o.hair ?? '#1e1814'
  return (
    `<defs><linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="100">` +
    `<stop offset="0" stop-color="${o.top}"/><stop offset="0.53" stop-color="${o.top}"/><stop offset="0.535" stop-color="${o.bottom}"/><stop offset="1" stop-color="${o.bottom}"/>` +
    `</linearGradient></defs><g transform="${transform}">` +
    `<path d="${WALK.body}" fill="url(#${id})"/>` +
    `<path d="${WALK.neck}" fill="${o.skin ?? '#c89a7c'}"/><path d="${WALK.head}" fill="${o.skin ?? '#c89a7c'}"/>` +
    `<path d="${WALK.cap}" fill="${hair}"/>${o.long ? `<path d="${WALK.long}" fill="${hair}"/>` : ''}` +
    `<path d="${WALK.shoes}" fill="${o.shoes ?? '#151515'}"/></g>`
  )
}

/** 站姿剪影按参考卡单位放：中线 cx、头顶 top、脚底 foot，sx = 横向胖瘦；glasses = 墨镜颜色 */
function walkU(id: string, cx: number, top: number, foot: number, o: Outfit, sx = 1, glasses?: string): string {
  const sc = (foot - top) / 96.4
  const tf = `translate(${n2(cx - 50 * sc * sx)} ${n2(foot - 100 * sc)}) scale(${r3(sc * sx)} ${r3(sc)})`
  const shades = glasses
    ? `<g transform="${tf}"><path d="M45.2 8.8H49.4V11.2C49.4 12 48.6 12.4 47.4 12.4C46 12.4 45.2 11.8 45.2 11ZM50.6 8.8H54.8V11C54.8 11.8 54 12.4 52.6 12.4C51.4 12.4 50.6 12 50.6 11.2ZM49.4 9.4H50.6" fill="${glasses}" stroke="${glasses}" stroke-width="0.4"/></g>`
    : ''
  return walkerSvg(id, o, tf) + shades
}

/** 手绘箭头的两撇（线稿，fullPath 用）：tip = 箭尖，from = 箭杆上靠近箭尖的一点（定方向），len = 撇长，deg = 张角 */
function headD(tip: Pt, from: Pt, len: number, deg = 34): string {
  const a = Math.atan2(tip[1] - from[1], tip[0] - from[0])
  const s = (deg * Math.PI) / 180
  const p = (d: number): string => `${n2(tip[0] - Math.cos(a + d) * len)} ${n2(tip[1] - Math.sin(a + d) * len)}`
  return `M${p(s)}L${n2(tip[0])} ${n2(tip[1])}L${p(-s)}`
}

// ---------------------------------------------------------------------------
// 01 你的发型太无聊了：黄橙做旧纸纹底；三个抠图大头一字排开（左蓝色炸毛长发 + 黑色项圈、中间红发双马尾只露到眼睛下面、
// 右边绿色寸头）；顶部白色粗字、下面一行红色超粗字，都描粗黑边。字压在左、中两个人前面，右边的人头压住「了」字的右边
// ---------------------------------------------------------------------------

/** 左边的人：蓝黑炸毛长发、白脸、黑项圈、黑上衣，耳朵上挂一个十字耳坠 */
function blueHeadSvg(): string {
  const hair: Pt[] = [
    [-2, 54], [0, 42], [1, 31], [0, 22], [2, 15], [1, 9], [4.5, 11], [5, 5], [8.5, 8.5], [10.5, 3.5], [13, 7.5], [16, 2.8], [18, 7],
    [21.5, 3.2], [23, 7.5], [27, 4.2], [27.5, 9.5], [31.5, 8.6], [30, 13.5], [33.5, 15.5], [31, 19], [33, 25], [31, 30], [33.5, 37],
    [31.5, 41], [34.5, 47.5], [29, 45.5], [26.5, 48.5], [24, 44], [14, 44], [10.5, 48.5], [6.5, 46], [3.5, 53]
  ]
  const fringe: Pt[] = [
    [10.5, 15], [28, 16], [27.8, 24], [26.4, 30], [25, 25.5], [23.6, 31], [21.8, 25], [19.6, 29.5], [17.6, 24.5], [15.6, 30], [14.2, 24], [12.4, 31.5], [11.2, 25]
  ]
  return (
    `<defs>${vgrad('hb', 3, 48, '#4d54c8', '#1a1c50')}</defs>` +
    `<path d="M-3 51C3 47.6 10 46.6 15.4 47L23.2 47C28.6 46.6 34 48.2 37.5 51L38 130H-3Z" fill="#17151b"/>` +
    `<path d="${poly(hair)}" fill="url(#hb)"/>` +
    `<path d="M6 12C8 20 7 30 4 40M27 8C29 16 30 26 31.5 38M2.5 18C3.6 26 3 34 1.6 44" fill="none" stroke="#6a72e6" stroke-width="0.5" stroke-opacity="0.55"/>` +
    `<path d="M15.6 39.5H23L23.4 48.5H15.2Z" fill="#e6c8bc"/>` +
    `<path d="M15 44H23.8V46.6H15Z" fill="#0e0e10"/>` +
    `<path d="M19 19.5C23.8 19.5 26.6 24.5 26.4 30.5C26.2 36.5 23.4 42.3 19.4 42.6C15.4 42.3 12.3 37 12.2 31C12.1 24.8 14.6 19.5 19 19.5Z" fill="#ecd3c8"/>` +
    `<path d="${poly(fringe)}" fill="url(#hb)"/>` +
    `<path d="M12.6 26C11 32 10.6 38 11.6 45L9 45.5C8.5 38 9.3 31 10.6 25ZM26.4 27C27.8 33 27.8 39 26.6 44.5L29 44C30 38 29.6 32 28 26Z" fill="url(#hb)"/>` +
    `<path d="M10.3 33.4V40.6M9.1 35.6H11.5" stroke="#e6e6ee" stroke-width="0.45"/>` +
    `<path d="M13.4 48C15.6 52 22.4 52.4 25.2 48" fill="none" stroke="#b8b8c2" stroke-width="0.3"/>`
  )
}

/** 中间的人：红发，头顶两束炸开的小马尾，刘海盖到眉毛，只露到眼睛下面；头发上几颗金色小珠子 */
function redHeadSvg(): string {
  const bangs: Pt[] = [
    [41.5, 33], [60, 33], [59, 40], [57.6, 45.5], [56.4, 40.5], [54.6, 46.5], [53, 41], [51, 47], [49.2, 41], [47.4, 46], [45.8, 40.5], [44.2, 45.5], [43, 39.5]
  ]
  const beads: Pt[] = [[45, 31], [48.5, 28.6], [55, 28.6], [58, 31.5], [45.8, 37.2], [57, 37.6], [41.2, 44], [61, 45]]
  return (
    `<defs>${vgrad('hr', 18, 58, '#c8342e', '#7a1214')}</defs>` +
    `<path d="M36 66C40 63 46 62 51 62C56 62 62 63 66 66L68 130H34Z" fill="#efecea"/>` +
    `<path d="M47.5 56H54.5V66H47.5Z" fill="#e2c4b8"/>` +
    `<path d="${fanD(40.5, 27.5, [[-178, 9.5], [-166, 11.5], [-152, 12.5], [-138, 12], [-124, 11], [-110, 10], [-96, 9], [-82, 7], [-68, 5.5], [170, 6]], 2.8)}" fill="url(#hr)"/>` +
    `<path d="${fanD(40.5, 27.5, [[-170, 7], [-143, 8], [-115, 7], [-87, 6]], 1.4)}" fill="#d2403a" opacity="0.55"/>` +
    `<path d="${fanD(61.5, 27, [[-116, 6], [-102, 7.5], [-88, 9], [-72, 10.5], [-56, 11.5], [-40, 12], [-26, 11.5], [-12, 10], [2, 7.5], [12, 5.5]], 2.8)}" fill="url(#hr)"/>` +
    `<path d="${fanD(61.5, 27, [[-92, 6], [-64, 8], [-36, 8], [-12, 6.5]], 1.4)}" fill="#d2403a" opacity="0.55"/>` +
    `<path d="M39 32C36.5 40 36 48 36.5 70L42 70C42 50 42.5 42 44 36ZM62 32C64.5 40 65 48 64.5 70L59 70C59 50 58.5 42 57 36Z" fill="url(#hr)"/>` +
    `<path d="M38.5 40C38 31 43.5 25.5 50.5 25.5C57.5 25.5 63 31 62.5 40Z" fill="url(#hr)"/>` +
    `<path d="M51 34C56.5 34 59 40 59 47C59 55 55.5 62 51 62C46.5 62 43 55 43 47C43 40 45.5 34 51 34Z" fill="#edd4c8"/>` +
    `<path d="${poly(bangs)}" fill="url(#hr)"/>` +
    `<path d="M44 38C42.6 44 42.4 50 43 57L41 57.5C40.4 50 40.8 43 42.4 37ZM58 38C59.4 44 59.6 50 59 57L61 57.5C61.6 50 61.2 43 59.6 37Z" fill="url(#hr)"/>` +
    `<circle cx="40.5" cy="27.5" r="2.6" fill="#a82024"/><circle cx="61.5" cy="27" r="2.6" fill="#a82024"/>` +
    `<path d="M50.6 25.8C50.4 28 50.6 30.6 51 33M46 27C44.6 29 43.6 31 43 33.6M55.4 27C56.8 29 57.8 31 58.4 33.6" fill="none" stroke="#5a0c0e" stroke-width="0.35"/>` +
    beads.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="0.45" fill="#f4d43c"/>`).join('')
  )
}

/** 右边的人：深色皮肤、亮绿色寸头、光着的肩膀，两边耳朵上一个银耳环 */
function greenHeadSvg(): string {
  return (
    `<defs>${vgrad('sk', 8, 56, '#764a36', '#3c2216')}${vgrad('hg', 8, 19, '#c4ee4a', '#86c824')}</defs>` +
    `<path d="M64 58C65 48 72 43.5 81 41.5L96 41.5C101 42.5 104 44 106 46L106 130H64Z" fill="url(#sk)"/>` +
    `<ellipse cx="73.5" cy="47.5" rx="5.5" ry="2.6" fill="#9a6a52" opacity="0.16"/><ellipse cx="88.5" cy="52" rx="7" ry="3.4" fill="#9a6a52" opacity="0.12"/>` +
    `<path d="M82.5 30H94L95 43C91 45 86 45 82 43Z" fill="#53301f"/>` +
    `<ellipse cx="79.4" cy="24.5" rx="1.7" ry="3" fill="#5e3826"/><ellipse cx="97.6" cy="24.5" rx="1.7" ry="3" fill="#5e3826"/>` +
    `<path d="M88.3 9C94.5 9 97.6 14 97.4 21C97.2 30 94 37.6 88.3 38.2C82.6 37.6 79.4 30 79.2 21C79 14 82.1 9 88.3 9Z" fill="url(#sk)"/>` +
    `<path d="M79.4 19.5C79 12 83 8.2 88.3 8.2C93.6 8.2 97.6 12 97.2 19.5C95.6 16 92.6 14.6 88.3 14.6C84 14.6 81 16 79.4 19.5Z" fill="url(#hg)"/>` +
    `<circle cx="78.9" cy="27.6" r="0.9" fill="none" stroke="#d0d0d6" stroke-width="0.35"/><circle cx="98.1" cy="27.6" r="0.9" fill="none" stroke="#d0d0d6" stroke-width="0.35"/>`
  )
}

const boringHair: CoverPresetDef = {
  id: 'cv-z01',
  name: '你的发型太无聊了',
  style: '做旧纸纹 · 三个抠图大头 · 描边大字',
  tags: ['beauty', 'fire', 'wide'],
  wide: true,
  build: (b) => {
    const gh = Math.round((540 * b.H) / 100)
    const left: BoxOpt = { x: 0, y: 2, w: 38, y2: WIDE }
    const mid: BoxOpt = { x: 28, y: 16, w: 44, y2: WIDE }
    const right: BoxOpt = { x: 62, y: 7, w: 38, y2: WIDE }
    return makeSpec(b, {
      bg: '#efa526',
      layers: [
        full(b, { name: '纸底', fill: '#fbc244', fill2: '#e08a16', radial: true }),
        fullImage(grain(540, gh, { alpha: 0.55, freq: 0.012, seed: 4 }), { name: '做旧纸纹', blend: 'multiply', opacity: 0.7 }),
        fullImage(grain(540, gh, { alpha: 0.3, freq: 0.9, seed: 9 }), { name: '颗粒', blend: 'multiply' }),
        uCell(b, '人像（换图后点「抠图」）', left, blueHeadSvg()),
        uCell(b, '人像 2（换图后点「抠图」）', mid, redHeadSvg()),
        text(b, '你的发型', { name: '主标题（上）', x: 50.5, y: 5.4, size: 8.6, fitW: 42, ls: 1, weight: 900, color: '#ffffff', stroke: '#111111', sw: 0.75 }),
        text(b, '太无聊了', {
          name: '主标题（下）',
          x: 51.5,
          y: 16,
          size: 12,
          fitW: 55,
          ls: 0.8,
          font: 'douyin',
          weight: 700,
          color: '#ec1c24',
          stroke: '#111111',
          sw: 0.85
        }),
        uCell(b, '人像 3（换图后点「抠图」）', right, greenHeadSvg())
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 02 时髦穿搭：三张竖条街拍照片一排（左：白墙白长凳上坐着的米色西装女生；中：砖墙 + 地砖，灰色阔腿裤；右：白墙，条纹衬衫 + 牛仔裤），
// 中间白色超粗大字横跨三张，下面一行白色手写小字
// ---------------------------------------------------------------------------

/** 左边那张：白墙、白色长凳、灰色石板地，长凳上坐着的金发女生（米色西装、白裤子、黑色凉鞋），旁边一只黑包 */
function benchSvg(): string {
  const blazer = '#cfad8e'
  const pants = '#f3f1ec'
  const skin = '#e4bc9e'
  const hair = '#d9b97c'
  return (
    `<defs>${vgrad('g1', 41, 70, '#cfc8bc', '#b2aa9c')}</defs>` +
    `<rect x="-1" y="-80" width="36" height="220" fill="#e8e4de"/>` +
    `<rect x="21" y="-80" width="13" height="106" fill="#d9d4cc" opacity="0.75"/>` +
    `<rect x="-1" y="25.5" width="36" height="2.4" fill="#f7f5f1"/><rect x="-1" y="27.9" width="36" height="13" fill="#dfdbd4"/>` +
    `<rect x="-1" y="40.9" width="36" height="100" fill="url(#g1)"/>` +
    // 黑包
    `<path d="M24.6 19.6C24.6 17 28.2 17 28.2 19.6" fill="none" stroke="#151515" stroke-width="0.4"/><path d="M23.4 19.6H29.4L30 25.6H22.8Z" fill="#161616"/>` +
    // 女生：后面的头发 → 小腿 → 鞋 → 大腿 → 西装 → 胳膊 → 脖子、脸 → 刘海、墨镜
    `<path d="M14.4 9C14 4.5 15.6 3.4 17.6 3.4C19.8 3.4 21.3 4.6 21 9L21.4 13.2H13.9Z" fill="${hair}"/>` +
    `<path d="M12.8 30.4H16L15.6 44H13.6ZM19.6 30.4H23.4L22.4 43.5H20.4Z" fill="${pants}" stroke="#dcd8d0" stroke-width="0.1"/>` +
    `<path d="M13.8 44H15.4V46.6H13.8ZM20.6 43.5H22.2V46H20.6Z" fill="${skin}"/>` +
    `<path d="M13 46.4H16.6L16.8 48.4L13.4 48.8ZM19.8 46H23.2L23.6 48L20 48.4Z" fill="#111111"/>` +
    `<path d="M13 24.5H23.5C25 26 25.4 28.6 24.8 31H12.4C11.8 28.6 12 26 13 24.5Z" fill="${pants}"/>` +
    `<path d="M15.8 12H19.4L19 20H16.2Z" fill="#f6f4f0"/>` +
    `<path d="M12.2 12.6C13.6 11.8 15.2 11.6 16 11.6L16.4 20L15.8 27L11.4 27.4C11.2 22 11.4 16 12.2 12.6ZM23 12.6C21.6 11.8 20 11.6 19.2 11.6L18.8 20L19.6 27L24.2 27.4C24.4 22 24 16 23 12.6Z" fill="${blazer}"/>` +
    `<path d="M12.2 13C10.8 16 10.4 21 11 26L13.2 26C13 21 13.4 17 14.2 14ZM23 13C24.6 16 25 21 24.2 25.6L22 25.4C22.4 21 22 17 21.2 14Z" fill="#c4a284"/>` +
    `<circle cx="12.2" cy="26.6" r="0.9" fill="${skin}"/><circle cx="22.9" cy="25.9" r="0.9" fill="${skin}"/>` +
    `<path d="M16.6 9.8H18.6V12.2H16.6Z" fill="${skin}"/>` +
    `<ellipse cx="17.6" cy="7.6" rx="2.4" ry="3.1" fill="${skin}"/>` +
    `<path d="M15 6.2C15.2 4 16.4 3.4 17.6 3.4C19 3.4 20.2 4.2 20.3 6.2C19 5 16.4 5 15 6.2Z" fill="${hair}"/>` +
    `<path d="M15.4 6.6H17.3V7.6C17.3 8.1 16.9 8.3 16.3 8.3C15.7 8.3 15.4 8 15.4 7.6ZM17.9 6.6H19.8V7.6C19.8 8 19.5 8.3 18.9 8.3C18.3 8.3 17.9 8.1 17.9 7.6Z" fill="#121212"/>`
  )
}

/** 中间那张：赭色砖墙（左边一道深色门框），浅色地砖（左下一道红色路沿），女生的影子斜着拖在地上 */
function brickSvg(): string {
  const sc = (54.4 - 4) / 96.4
  const belt = 54.4 - (100 - 53) * sc
  return (
    `<defs><pattern id="bk" width="2.6" height="2.4" patternUnits="userSpaceOnUse"><path d="M0 0.05H2.6M0 1.25H2.6M0.05 0V1.2M1.35 1.2V2.4" stroke="#ab7a5e" stroke-width="0.14" fill="none"/></pattern>` +
    `<pattern id="tl" width="1.3" height="1.3" patternUnits="userSpaceOnUse"><rect x="0.1" y="0.1" width="1.1" height="1.1" rx="0.2" fill="none" stroke="#cbc4b8" stroke-width="0.1"/></pattern></defs>` +
    `<rect x="33" y="-80" width="37" height="110" fill="#c9997a"/><rect x="33" y="-80" width="37" height="110" fill="url(#bk)" opacity="0.7"/>` +
    `<rect x="62" y="-80" width="8" height="110" fill="#a27a64" opacity="0.6"/>` +
    `<rect x="33" y="-80" width="4.4" height="112" fill="#5c4e3e"/><rect x="38.6" y="7.6" width="1.4" height="2.6" fill="#3a332c"/>` +
    `<rect x="33" y="29.6" width="37" height="112" fill="#d9d3c9"/><rect x="33" y="29.6" width="37" height="112" fill="url(#tl)"/>` +
    `<path d="M33 40H35.6L40.4 140H33Z" fill="#b8705a"/>` +
    `<path d="M50 54.2L40.2 35.6L37.6 36.2L47.4 54.6Z" fill="#6e6254" opacity="0.45"/>` +
    walkU('w2', 50.6, 4, 54.4, { top: '#f3f1ec', bottom: '#7c7c82', hair: '#e2c48c', skin: '#e0b496', shoes: '#f4f4f4' }, 1.15, '#1a1412') +
    `<rect x="${n2(50.6 - 10.8 * sc * 1.15)}" y="${n2(belt - 0.5)}" width="${n2(21.6 * sc * 1.15)}" height="1" fill="#7a5032"/>`
  )
}

/** 右边那张：白墙（左边一道墙影、顶上一块木板）、白色矮台，条纹衬衫 + 牛仔裤的长发女生，红色墨镜 */
function stripeSvg(): string {
  const top = 6.6
  const foot = 54.2
  const sc = (foot - top) / 96.4
  const cx = 84.5
  let stripes = ''
  for (let x = 41.5; x < 59; x += 2.4) stripes += `M${n2(cx + (x - 50) * sc)} ${n2(foot - (100 - 21) * sc)}V${n2(foot - (100 - 52) * sc)}`
  return (
    `<rect x="69" y="-80" width="32" height="220" fill="#efeeeb"/>` +
    `<rect x="69" y="-80" width="8.6" height="112" fill="#d5d2cc"/><rect x="77.6" y="1" width="6.6" height="14" fill="#c2a283"/>` +
    `<rect x="93" y="-80" width="8" height="124" fill="#dad7d1"/>` +
    `<rect x="74" y="31" width="27" height="13" fill="#e6e4e0"/><rect x="74" y="31" width="27" height="0.8" fill="#f7f6f3"/>` +
    `<rect x="69" y="44" width="32" height="100" fill="#c3beb5"/>` +
    walkU('w3', cx, top, foot, { top: '#ece8da', bottom: '#86a4c6', hair: '#d9bc84', long: true, skin: '#dcb090', shoes: '#5a3a28' }, 1, '#8a2a1a') +
    `<path d="${stripes}" stroke="#7a7a52" stroke-width="0.3" opacity="0.8"/>`
  )
}

const lookChic: CoverPresetDef = {
  id: 'cv-z02',
  name: '时髦穿搭',
  style: '三联街拍 · 白色超粗字 + 手写',
  tags: ['beauty', 'wide'],
  wide: true,
  build: (b) => {
    const p1: BoxOpt = { x: 0, y: 0, w: 33.2, h: WIDE }
    const p2: BoxOpt = { x: 33.2, y: 0, w: 35.8, h: WIDE }
    const p3: BoxOpt = { x: 69, y: 0, w: 31, h: WIDE }
    return makeSpec(b, {
      bg: '#d8d2c8',
      layers: [
        uCell(b, '照片 1（左）', p1, benchSvg()),
        uCell(b, '照片 2（中）', p2, brickSvg()),
        uCell(b, '照片 3（右）', p3, stripeSvg()),
        text(b, '时髦穿搭', {
          name: '主标题',
          x: 50,
          y: 22.2,
          size: 12.5,
          fitW: 63,
          ls: 2.4,
          weight: 900,
          color: '#ffffff',
          shadow: 1.6,
          shadowColor: 'rgba(0,0,0,0.28)'
        }),
        text(b, '不管预算多少', { name: '手写小字', x: 50, y: 32.4, size: 5.5, fitW: 36, font: 'longcang', weight: 400, color: '#ffffff', shadow: 1, shadowColor: 'rgba(0,0,0,0.3)' })
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 03 从零搭衣橱：白底；左边戴头戴耳机的侧脸大特写（脏辫、手指抵着下巴、大银戒指），抠图；右边七件抠图单品：
// 黑 T 恤、一双黑色漆皮乐福鞋、土星胸针、浅蓝牛仔裤（上排 + 右边），白色耳机线、黑白奶牛纹皮夹克、方形银表（下排），都带落影；
// 顶部黑色窄高斜体宋体大字，下面一行红色粗字小标题（带引号）
// ---------------------------------------------------------------------------

/** 侧脸（朝右）：脏辫垂在脑后、黑 T 恤、手指抵着下巴的拳头 + 大银戒指、头戴耳机（黑色耳罩 + 灰色圆标） */
function profileSvg(): string {
  const skin = 'url(#pf)'
  return (
    `<defs>${vgrad('pf', 12, 50, '#744836', '#4a2c1c')}</defs>` +
    `<path d="M3 20C0 28 -1 40 0 56L0 130H9L9 56C8 44 8 32 10 22Z" fill="#1a120e"/>` +
    `<path d="M2.4 26C1.6 34 1.4 44 2 54M5.6 24C4.8 34 4.8 44 5.4 54M8.4 24C7.6 34 7.4 44 8 54" fill="none" stroke="#3a2a20" stroke-width="0.35"/>` +
    `<path d="M-4 52C2 47.5 10 46 18 46C24 46 30 47.5 33 50L34 130H-4Z" fill="#151515"/>` +
    `<path d="M12 36C15 40 22 42 26 41L26.5 49C22 51 15 50.5 11.5 48.5Z" fill="#5c3826"/>` +
    `<path d="M12.2 47.2C16 51 22 51.6 27 49.6" fill="none" stroke="#dcdce0" stroke-width="0.35"/>` +
    `<path d="M8 26C7.5 18 13 12.8 20 12.6C25.5 12.4 28.5 15.5 29 19.5C29.4 22.5 29.8 25 31.2 28.6C31.8 30.2 31.4 31.2 30 31.6L29.6 33.4C30.4 34.2 30.2 35.4 29.6 36C30 37.4 29.4 38.6 28.6 39.6C28 41.4 26.4 42.4 24 42.2C20 42 15.5 40.5 12.5 37.5C9.5 34.5 8.2 30.5 8 26Z" fill="${skin}"/>` +
    `<path d="M8 26C7.5 18 13 12.8 20 12.6C24.5 12.4 27 14.4 27.6 17.2C24 16.6 21 17.4 18.5 19.5C15.5 22 14 26 13.5 31L8.6 31C8.2 29.4 8 27.8 8 26Z" fill="#17110d"/>` +
    `<path d="M10 20C13 17 17 15 22 14.4M9 24C12 21 15 19 19 18M8.6 28C10.6 25 12.6 23 15 21.6" fill="none" stroke="#3a2a20" stroke-width="0.3"/>` +
    // 耳机：头梁 → 耳罩 → 耳垫 → 圆标
    `<path d="M10.4 21.4C9.6 14 15 9.6 21 10.4C24.4 10.8 26.6 12.8 27.2 15.2" fill="none" stroke="#121214" stroke-width="2.2" stroke-linecap="round"/>` +
    `<rect x="3.6" y="19.4" width="11" height="17" rx="5" fill="#18181a"/><rect x="12" y="20.6" width="3.4" height="14.8" rx="1.7" fill="#2c2c30"/>` +
    `<circle cx="9" cy="28" r="3.3" fill="#8e9095"/><circle cx="9" cy="28" r="1.5" fill="none" stroke="#ececee" stroke-width="0.5"/><path d="M10.5 25.6V28" stroke="#ececee" stroke-width="0.5"/>` +
    // 拳头 + 竖起来抵着下巴的手指，底下接着小臂
    `<path d="M24.2 54L37.6 54L36 130H25Z" fill="#4e2e1e"/>` +
    `<path d="M23.5 56C22.5 51 23.6 47 26.5 45L28.4 44.6L28.6 38.6C28.7 37.4 30.6 37.4 30.7 38.6L31 44.4C34 44.6 37 46.5 38 50C38.6 52.5 38.4 54.5 37.8 56Z" fill="#6a4230"/>` +
    `<path d="M27 50.4C29 49.8 32 49.8 35 50.6M26 53.2C28.4 52.6 31.6 52.6 34.6 53.4" fill="none" stroke="#4a2a1a" stroke-width="0.25"/>` +
    `<rect x="27.4" y="46.2" width="4" height="2.7" rx="0.5" fill="#ececf0" stroke="#a8a8ae" stroke-width="0.15"/>`
  )
}

/** 一双黑色漆皮乐福鞋（俯视，鞋头朝上）：鞋面一道横带，鞋口露出深色鞋垫，几道白色反光 */
function loafersSvg(): string {
  const shoe = (dx: number, dy: number, rot: number): string =>
    `<g transform="translate(${dx} ${dy}) rotate(${rot} 58.2 25.5)">` +
    `<path d="M58.2 16.6C60.6 16.6 61.4 19 61.3 22L61 31C60.9 33.2 59.8 34.4 58.2 34.4C56.6 34.4 55.6 33.2 55.5 31L55.2 22C55.1 19 55.8 16.6 58.2 16.6Z" fill="#0d0d0f"/>` +
    `<ellipse cx="58.2" cy="29.2" rx="1.9" ry="3.6" fill="#2a2224"/>` +
    `<path d="M55.4 24.2C57 23.2 59.4 23.2 61.1 24.2" fill="none" stroke="#2e2e34" stroke-width="0.9"/>` +
    `<path d="M56.5 18.8C56.2 21.6 56.3 25.6 56.7 30.4M59.6 18C60.2 18.6 60.4 19.6 60.3 20.6" fill="none" stroke="#ffffff" stroke-width="0.35" stroke-opacity="0.7" stroke-linecap="round"/>` +
    `</g>`
  return shoe(0, 0.4, -3) + shoe(6.6, -0.6, 4)
}

/** 土星胸针：银色圆球 + 一圈斜着的星环（前半圈压在球上）+ 顶上的小十字 */
function broochSvg(): string {
  return (
    `<defs><radialGradient id="ag" cx="0.36" cy="0.34" r="0.7"><stop offset="0" stop-color="#ffffff"/><stop offset="0.5" stop-color="#cfd1d6"/><stop offset="1" stop-color="#7e8188"/></radialGradient></defs>` +
    `<ellipse cx="74" cy="22.8" rx="4.7" ry="1.3" transform="rotate(-8 74 22.8)" fill="none" stroke="#b8bac0" stroke-width="0.7"/>` +
    `<circle cx="74" cy="22.4" r="2.6" fill="url(#ag)"/>` +
    `<path d="M69.4 23.6C71 24.5 77 24 78.6 22.2" fill="none" stroke="#d8dade" stroke-width="0.7" stroke-linecap="round"/>` +
    `<circle cx="74" cy="19.6" r="0.5" fill="#c8cacf"/><path d="M74 17.1V19.4M73.1 18H74.9" stroke="#c8cacf" stroke-width="0.45"/>` +
    `<circle cx="71.2" cy="24" r="0.22" fill="#ffffff"/><circle cx="76.6" cy="23.4" r="0.22" fill="#ffffff"/><circle cx="73.2" cy="21.4" r="0.3" fill="#ffffff"/>`
  )
}

/** 微喇的水洗牛仔裤（平铺）：腰头、金色扣子、前袋弧线、明线，大腿和膝盖洗白一块 */
function jeansSvg(): string {
  const legs =
    'M82 19.6H97C97.6 23 97.8 27 97.6 30L97 40L98.6 54.4H90.4L90.8 40L89.9 30.4H89.1L88.2 40L88.6 54.4H80.6L82.2 40L81.4 30C81.2 27 81.4 23 82 19.6Z'
  return (
    `<defs><linearGradient id="dn" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#34496a"/><stop offset="0.5" stop-color="#55709a"/><stop offset="1" stop-color="#32466a"/></linearGradient>` +
    `<radialGradient id="fd" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#a8bcd6" stop-opacity="0.85"/><stop offset="1" stop-color="#a8bcd6" stop-opacity="0"/></radialGradient>` +
    `<clipPath id="lg"><path d="${legs}"/></clipPath></defs>` +
    `<path d="${legs}" fill="url(#dn)"/>` +
    `<g clip-path="url(#lg)"><ellipse cx="85.2" cy="31" rx="2.8" ry="8" fill="url(#fd)"/><ellipse cx="93.8" cy="31" rx="2.8" ry="8" fill="url(#fd)"/>` +
    `<ellipse cx="85.4" cy="44" rx="2.2" ry="4" fill="url(#fd)" opacity="0.6"/><ellipse cx="93.8" cy="44" rx="2.2" ry="4" fill="url(#fd)" opacity="0.6"/></g>` +
    `<rect x="81.9" y="18.2" width="15.2" height="1.8" fill="#3c5478"/>` +
    `<path d="M83.6 18.2V20.2M87 18.2V20.2M92 18.2V20.2M95.4 18.2V20.2" stroke="#2c4060" stroke-width="0.35"/>` +
    `<circle cx="89.5" cy="19.1" r="0.45" fill="#c9a86a"/>` +
    `<path d="M82.4 21C84 23.6 86.4 24.2 87.6 23.4M96.6 21C95 23.6 92.6 24.2 91.4 23.4M89.5 20.1V29.4M84.6 54H88.2M90.8 54H94.6" fill="none" stroke="#c9a86a" stroke-width="0.16" stroke-dasharray="0.5 0.35"/>` +
    `<path d="M87.6 28.6L89 30.2M91.4 28.6L90 30.2" stroke="#2c4060" stroke-width="0.2"/>`
  )
}

/** 方形银表（竖着放）：上下两截钢带（一节节的横缝）、银色表壳、白色表盘 + 一圈刻度、两根黑指针 */
function watchSvg(): string {
  let links = ''
  for (let y = 28.4; y < 34; y += 1.2) links += `M71.6 ${n2(y)}H76.4`
  for (let y = 47; y < 54.4; y += 1.2) links += `M71.6 ${n2(y)}H76.4`
  let ticks = ''
  for (let i = 0; i < 12; i += 1) {
    const a = (i / 12) * Math.PI * 2
    const x = 74 + Math.sin(a) * 2.3
    const y = 40 - Math.cos(a) * 4
    ticks += `M${n2(x)} ${n2(y - 0.35)}V${n2(y + 0.35)}`
  }
  return (
    `<defs><linearGradient id="st" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#8e9298"/><stop offset="0.35" stop-color="#eef0f2"/><stop offset="0.7" stop-color="#b6bac0"/><stop offset="1" stop-color="#7e8288"/></linearGradient></defs>` +
    `<rect x="71.4" y="27.6" width="5.2" height="7" fill="url(#st)"/><rect x="71.4" y="46" width="5.2" height="8.6" fill="url(#st)"/>` +
    `<path d="${links}M74 27.6V34.4M74 46V54.6" stroke="#7a7e84" stroke-width="0.12"/>` +
    `<rect x="70" y="33.6" width="8" height="12.8" rx="0.8" fill="url(#st)"/><rect x="78" y="39.3" width="0.8" height="1.4" rx="0.2" fill="#b6bac0"/>` +
    `<rect x="71.1" y="34.8" width="5.8" height="10.4" rx="0.3" fill="#f7f7f3" stroke="#c4c4c4" stroke-width="0.15"/>` +
    `<path d="${ticks}" stroke="#1e1e22" stroke-width="0.3"/>` +
    `<path d="M74 40V37.2M74 40L75.6 41" stroke="#1e1e22" stroke-width="0.28" stroke-linecap="round"/>`
  )
}

/** 黑白奶牛纹皮夹克：深色皮袖子、白底黑斑的前片、棕色翻领、拉链、皮腰带 */
function jacketSvg(): string {
  const spots: Array<[number, number, number, number]> = [
    [54.4, 40.6, 1.4, 1], [56.6, 45.2, 1.1, 1.6], [54, 50, 1.6, 1.1], [61.6, 41, 1.5, 1.2], [62.8, 46.4, 1.2, 1.7], [60.6, 51, 1.5, 1], [57, 52.6, 0.8, 0.6], [63.2, 51.8, 0.8, 1]
  ]
  return (
    `<defs>${vgrad('lt', 36, 56, '#2e3a50', '#141a26')}</defs>` +
    `<path d="M53 37.2C51.4 38 50.6 40 50.4 43L50 54.6L53.4 55L54.4 41ZM64 37.2C65.6 38 66.4 40 66.6 43L67 54.6L63.6 55L62.6 41Z" fill="url(#lt)"/>` +
    `<path d="M53 36.6H64L65 55.4H52Z" fill="#f2f0ec"/>` +
    spots.map(([x, y, rx, ry]) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="#151515"/>`).join('') +
    `<path d="M58.5 39.2V55.4" stroke="#8a8a8e" stroke-width="0.25"/>` +
    `<path d="M55 35.2L58.5 39.4L62 35.2L63.8 36.8L58.5 42.6L53.2 36.8Z" fill="#6e4a2e"/>` +
    `<rect x="52" y="53.8" width="13" height="1.8" fill="#1a2232"/>` +
    `<path d="M50 53.4H53.4M63.6 53.4H67" stroke="#3c4a62" stroke-width="0.5"/>`
  )
}

/** 白色有线耳机：插头在左上，线绕一圈垂下来，分叉后两只耳塞（白线外面描一圈浅灰，白底上看得出来） */
function earphonesSvg(): string {
  const wire =
    'M35.4 38.6C34.8 45 35 51 37.8 54C40.6 56.4 43.6 54.6 43.2 51C43 49.6 42.6 48.6 42.2 47.6' +
    'M42.2 47.6C41.4 46 40.8 44.8 40.6 43.6M42.2 47.6C43.4 46 44.4 44.6 44.8 43.4' +
    'M42.2 47.6C44 50 46.6 52.4 48.6 51.6C49.6 51 49.2 49 47.8 47.6'
  return (
    `<path d="${wire}" fill="none" stroke="#c6c6c8" stroke-width="0.6" stroke-linecap="round"/>` +
    `<path d="${wire}" fill="none" stroke="#ffffff" stroke-width="0.36" stroke-linecap="round"/>` +
    `<rect x="34.8" y="35.6" width="1.2" height="3.2" rx="0.4" fill="#ffffff" stroke="#c6c6c8" stroke-width="0.15" transform="rotate(-14 35.4 37.2)"/>` +
    `<rect x="35.1" y="34" width="0.5" height="1.8" fill="#d6d8dc" transform="rotate(-14 35.4 37.2)"/>` +
    `<ellipse cx="40.4" cy="42.4" rx="1.6" ry="1.4" fill="#ffffff" stroke="#c6c6c8" stroke-width="0.15"/>` +
    `<ellipse cx="45.1" cy="42.2" rx="1.6" ry="1.4" fill="#ffffff" stroke="#c6c6c8" stroke-width="0.15"/>` +
    `<circle cx="39.8" cy="42.1" r="0.5" fill="#e0e0e2"/><circle cx="45.6" cy="41.9" r="0.5" fill="#e0e0e2"/>`
  )
}

const fromScratch: CoverPresetDef = {
  id: 'cv-z03',
  name: '从零搭衣橱',
  style: '白底 · 抠图单品 + 侧脸特写 · 斜体宋体',
  tags: ['beauty', 'wide'],
  wide: true,
  build: (b) => {
    const drop: CellOpt = { shadow: 1.6 }
    const p = (n: number): string => `产品 ${n}（换图后点「抠图」）`
    const loafers: BoxOpt = { x: 54.4, y: 15.4, w: 14.6, h: 20 }
    const brooch: BoxOpt = { x: 69, y: 16, w: 10, h: 10.5 }
    const watch: BoxOpt = { x: 69.4, y: 27.2, w: 9.8, h: 27.8 }
    const jacket: BoxOpt = { x: 49.6, y: 34.6, w: 17.8, h: 21.4 }
    const buds: BoxOpt = { x: 33.4, y: 33.4, w: 16.6, h: 22.4 }
    return makeSpec(b, {
      bg: '#ffffff',
      layers: [
        text(b, '从零搭衣橱', { name: '主标题', x: 52.5, y: 5.6, size: 10.5, fitW: 62, ls: 2, font: 'serif', weight: 900, italic: true, color: '#111111' }),
        text(b, '“无限种搭配”', { name: '小标题', x: 51.5, y: 12.9, size: 4.6, fitW: 42, ls: 1.4, weight: 700, color: '#d71a1e' }),
        product(b, { x: 33, y: 14.6, w: 21, h: 22 }, item('tee', '#1c1c1e', '#0c0c0e', '#2c2c30'), { ...drop, n: 1 }),
        uCell(b, p(2), loafers, loafersSvg(), drop),
        uCell(b, p(3), brooch, broochSvg(), drop),
        uCell(b, p(4), { x: 80, y: 17.6, w: 19.6, h: 37.4 }, jeansSvg(), drop),
        uCell(b, p(5), watch, watchSvg(), drop),
        uCell(b, p(6), jacket, jacketSvg(), drop),
        uCell(b, p(7), buds, earphonesSvg(), drop),
        uCell(b, '人像（换图后点「抠图」）', { x: 0, y: 11, w: 40, y2: WIDE }, profileSvg())
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 04 如何用 10 件单品搭出一周：左 2/3 是一张室内照片（白窗帘、黑色宽西装的女生靠着小圆桌，桌上一台笔记本），
// 上面压两行黑色粗字（小一行 + 超大一行），左下两行黑色小字；右 1/3 浅灰底，3 × 3 九张白底穿搭卡片（平铺的上衣、裤子、包、鞋）
// ---------------------------------------------------------------------------

/** 左边的照片：白窗帘（一道道褶子）、右上一团窗光；黑西装女生（红棕短发、红色发圈、米白蕾丝上衣、金项链）靠着深灰小圆桌 */
function lookbookRoomSvg(): string {
  const blazer = 'url(#bz)'
  return (
    `<defs>` +
    `<linearGradient id="cf" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="3.4" y2="0" spreadMethod="repeat"><stop offset="0" stop-color="#f6f6f6"/><stop offset="0.55" stop-color="#e1e1e4"/><stop offset="1" stop-color="#f6f6f6"/></linearGradient>` +
    `<linearGradient id="cf2" gradientUnits="userSpaceOnUse" x1="0.8" y1="0" x2="6.2" y2="0" spreadMethod="repeat"><stop offset="0" stop-color="#ffffff" stop-opacity="0"/><stop offset="0.5" stop-color="#d4d4d8" stop-opacity="0.5"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></linearGradient>` +
    `<radialGradient id="wl" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#ffffff" stop-opacity="0.9"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></radialGradient>` +
    `${vgrad('bz', 26, 56, '#2a2a30', '#141418')}` +
    `</defs>` +
    `<rect x="-1" y="-80" width="68" height="220" fill="url(#cf)"/><rect x="-1" y="-80" width="68" height="220" fill="url(#cf2)"/>` +
    `<ellipse cx="50" cy="6" rx="22" ry="16" fill="url(#wl)"/><ellipse cx="8" cy="30" rx="14" ry="24" fill="url(#wl)" opacity="0.5"/>` +
    // 小圆桌 + 笔记本
    `<path d="M59.4 47H61.6L62.6 140H58.4Z" fill="#2a2a2e"/>` +
    `<ellipse cx="60.6" cy="46.6" rx="8.6" ry="1.5" fill="#3a3a3f"/>` +
    `<path d="M54.4 45.6L66 45L67 46.2L55.4 46.9Z" fill="#b6bac0"/>` +
    // 女生
    `<path d="M41 25.5C40 18 41.5 12.6 46.4 12.4C51.4 12.2 53 17 52.4 25.6Z" fill="#8a3a20"/>` +
    `<path d="M29 56C29.5 44 30 34 33 30.5C36 28.4 41 27.6 44 27.6H49C53 27.6 58 28.4 60.4 30.6C62.6 33 63 38 63 44L62.6 50C60 50.4 57 50 54.5 49.4L53.6 56L53.6 140H29Z" fill="${blazer}"/>` +
    `<path d="M42.4 28.6L46.4 40L50.6 28.6L52.6 30L51.8 140H41L40.4 30.4Z" fill="#ece5d6"/>` +
    `<path d="M41.4 44H51.6M41.2 48H51.8M41 52H52" stroke="#d6cdb8" stroke-width="0.25"/>` +
    `<path d="M40.2 29.6L42.6 28.6L46.4 40L44.8 46ZM52.8 29.6L50.4 28.6L46.6 40L48.2 46Z" fill="#1c1c22"/>` +
    `<path d="M44.2 23.5H48.8L49.2 29.4L46.5 33L43.8 29.4Z" fill="#e2bba3"/>` +
    `<path d="M44.6 29.4C45.4 32.6 47.6 32.6 48.4 29.4M44.4 29.6C45 34.6 48 34.6 48.6 29.6" fill="none" stroke="#d4b060" stroke-width="0.2"/>` +
    `<path d="M46.4 15C49 15 50.4 17.4 50.2 20.4C50 23.4 48.4 25.4 46.4 25.4C44.4 25.4 42.8 23.4 42.6 20.4C42.4 17.4 43.8 15 46.4 15Z" fill="#e6c0a8"/>` +
    `<path d="M42.2 21C41.8 16 43.4 13.2 46.4 13.2C49.6 13.2 51.4 15.6 51 21C50.2 18 48.8 16.6 46.4 16.4C44.2 16.6 42.8 18 42.2 21Z" fill="#9a4426"/>` +
    `<path d="M51.2 21.4C52.6 20.4 54.4 21.2 54.2 22.6C55.4 23.6 54.6 25.4 53 25C52 26 50.4 25 50.8 23.6C50 22.8 50.4 21.6 51.2 21.4Z" fill="#d6282c"/>` +
    `<path d="M54 44.4C57 45.6 60.6 46 63.6 46L64 48.6C60 49.4 56 49 52.6 48.4Z" fill="#202026"/>` +
    `<ellipse cx="51.2" cy="47.6" rx="2.2" ry="1.4" fill="#e2bba3"/>`
  )
}

/** 一张穿搭卡片的平铺单品：上衣、下装、包、鞋（画面比例） */
function outfitThings(c: { top: string; bottom: string; bag: string; shoe: string; flip?: boolean }): Thing[] {
  const L = c.flip ? 0.66 : 0.36
  const R = c.flip ? 0.28 : 0.72
  return [
    { kind: 'jeans', x: L + 0.05 * (c.flip ? -1 : 1), y: 0.95, h: 0.52, color: c.bottom, color2: c.bottom, accent: 'rgba(0,0,0,0.25)' },
    { kind: 'tee', x: L, y: 0.5, h: 0.42, color: c.top, color2: c.top, accent: 'rgba(255,255,255,0.35)' },
    { kind: 'handbag', x: R, y: 0.66, h: 0.24, color: c.bag, color2: c.bag, accent: '#d4b060' },
    { kind: 'sneaker', x: R, y: 0.95, h: 0.16, color: c.shoe, color2: c.shoe, accent: '#2a2a2a' }
  ]
}

const LOOKS: Array<{ top: string; bottom: string; bag: string; shoe: string; flip?: boolean }> = [
  { top: '#6e4028', bottom: '#7b9cc4', bag: '#f0e2b0', shoe: '#151515' },
  { top: '#1e1e22', bottom: '#ecebe6', bag: '#a8ae98', shoe: '#1a1a1a', flip: true },
  { top: '#f2efe8', bottom: '#6f8fb8', bag: '#1e1e1e', shoe: '#e8e8e4' },
  { top: '#262c4a', bottom: '#1f2440', bag: '#c8c0a8', shoe: '#151515' },
  { top: '#e6dcbc', bottom: '#efede6', bag: '#2a2222', shoe: '#1a1a1a', flip: true },
  { top: '#222224', bottom: '#cdb8a2', bag: '#5a1a20', shoe: '#151515' },
  { top: '#2a2a2c', bottom: '#7c98b8', bag: '#6a1e24', shoe: '#e8e8e4' },
  { top: '#7a2a30', bottom: '#e8dcc4', bag: '#4a3a2a', shoe: '#151515', flip: true },
  { top: '#1e1e20', bottom: '#9cb08a', bag: '#6a1a1e', shoe: '#2a2a2a' }
]

const lookbook: CoverPresetDef = {
  id: 'cv-z04',
  name: '如何用 10 件单品搭出一周',
  style: '室内照片 · 黑色粗字 · 3 × 3 穿搭卡片',
  tags: ['beauty', 'know', 'wide'],
  wide: true,
  build: (b) => {
    const ink = '#1e1416'
    const cols = [67.5, 78.1, 88.6]
    const rows = [7.2, 21.8, 36.4]
    return makeSpec(b, {
      bg: '#efefef',
      layers: [
        uCell(b, '照片（室内）', { x: 0, y: 0, w: 65.5, h: WIDE }, lookbookRoomSvg()),
        text(b, '如何用 10 件单品', { name: '主标题（上）', x: 2.3, y: 7.6, pin: 'left', size: 6.6, fitW: 52, weight: 700, color: ink }),
        text(b, '搭出一周', { name: '主标题（下）', x: 1.6, y: 15.5, pin: 'left', size: 11.4, fitW: 48, ls: 0.4, weight: 900, color: ink }),
        text(b, '造型师\n公式', { name: '小字', x: 2.4, y: 48.8, pin: 'left', size: 3.4, lh: 1.15, weight: 700, color: ink }),
        rect(b, { name: '右栏底色', x: 65.5, y: 0, w: 34.5, h: WIDE, fill: '#efefef' }),
        LOOKS.map((c, i) =>
          cell(
            b,
            `穿搭 ${i + 1}`,
            { x: cols[i % 3] ?? 67.5, y: rows[Math.floor(i / 3)] ?? 7.2, w: 9.8, h: 13.9 },
            { sky: ['#ffffff'], things: outfitThings(c) },
            { shadow: 0.5 }
          )
        )
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 05 假行家：街头咖啡馆照片当底图（左边三个人坐在店门口、右边一个人靠着自行车，背后是爬满绿植的店面和霓虹灯牌）；
// 中间托着下巴的抠图主播（条纹衬衫，白边），左下、右上各一个白边的小全身像；右边那个人被红色大叉划掉，
// 左上一支红色手绘弯箭头、左下一个红圈圈住小人的脚；底部白色超粗字描黑边，略往右上斜
// ---------------------------------------------------------------------------

/** 坐着的人（正面）：中线 cx、头顶 top、到脚底高 h（参考卡单位） */
type Sitter = { skin: string; hair: string; coat: string; legs: string; shoes: string; cap?: string; long?: boolean }

function sitterU(cx: number, top: number, h: number, c: Sitter): string {
  const X = (v: number): string => n2(cx + v * h)
  const Y = (v: number): string => n2(top + v * h)
  const pg = (pts: Pt[]): string => `M${pts.map(([x, y]) => `${X(x)} ${Y(y)}`).join('L')}Z`
  let s = ''
  if (c.long) s += `<path d="${pg([[-0.075, 0.05], [0.075, 0.05], [0.095, 0.32], [-0.095, 0.32]])}" fill="${c.hair}"/>`
  s += `<path d="${pg([[-0.13, 0.58], [-0.04, 0.58], [-0.05, 0.95], [-0.12, 0.95]])}${pg([[0.04, 0.58], [0.13, 0.58], [0.12, 0.95], [0.05, 0.95]])}" fill="${c.legs}"/>`
  s += `<path d="${pg([[-0.14, 0.94], [-0.03, 0.94], [-0.03, 1], [-0.16, 1]])}${pg([[0.03, 0.94], [0.14, 0.94], [0.16, 1], [0.03, 1]])}" fill="${c.shoes}"/>`
  s += `<path d="${pg([[-0.16, 0.46], [0.16, 0.46], [0.17, 0.62], [-0.17, 0.62]])}" fill="${c.legs}"/>`
  s +=
    `<path d="M${X(-0.05)} ${Y(0.15)}C${X(-0.12)} ${Y(0.16)} ${X(-0.17)} ${Y(0.19)} ${X(-0.175)} ${Y(0.26)}L${X(-0.18)} ${Y(0.54)}` +
    `L${X(0.18)} ${Y(0.54)}L${X(0.175)} ${Y(0.26)}C${X(0.17)} ${Y(0.19)} ${X(0.12)} ${Y(0.16)} ${X(0.05)} ${Y(0.15)}Z" fill="${c.coat}"/>`
  s += `<ellipse cx="${X(-0.06)}" cy="${Y(0.48)}" rx="${n2(0.04 * h)}" ry="${n2(0.03 * h)}" fill="${c.skin}"/>`
  s += `<path d="${pg([[-0.025, 0.11], [0.025, 0.11], [0.028, 0.16], [-0.028, 0.16]])}" fill="${c.skin}"/>`
  s += `<ellipse cx="${X(0)}" cy="${Y(0.075)}" rx="${n2(0.052 * h)}" ry="${n2(0.068 * h)}" fill="${c.skin}"/>`
  s +=
    `<path d="M${X(-0.054)} ${Y(0.07)}C${X(-0.056)} ${Y(0.02)} ${X(-0.03)} ${Y(0.005)} ${X(0)} ${Y(0.005)}C${X(0.03)} ${Y(0.005)} ${X(0.056)} ${Y(0.02)} ${X(0.054)} ${Y(0.07)}` +
    `C${X(0.03)} ${Y(0.045)} ${X(-0.03)} ${Y(0.045)} ${X(-0.054)} ${Y(0.07)}Z" fill="${c.cap ?? c.hair}"/>`
  if (c.cap) s += `<path d="${pg([[-0.06, 0.04], [0.1, 0.034], [0.1, 0.052], [-0.06, 0.058]])}" fill="${c.cap}"/>`
  return s
}

/** 街景底图：左边白墙 + 咖啡馆深色门脸（吊灯、三个坐在门口的人、小圆桌），右边绿植、深色店面、霓虹灯牌，石板路；右边靠着自行车站着的人 */
function streetSvg(): string {
  return (
    `<defs><pattern id="cb" width="1.5" height="1.1" patternUnits="userSpaceOnUse"><rect width="1.5" height="1.1" fill="#7c7872"/><ellipse cx="0.75" cy="0.55" rx="0.64" ry="0.43" fill="#94908a"/></pattern>` +
    `<linearGradient id="sh" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000000" stop-opacity="0"/><stop offset="1" stop-color="#000000" stop-opacity="0.35"/></linearGradient>` +
    `<radialGradient id="lv" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#5a7a40"/><stop offset="1" stop-color="#2e4220"/></radialGradient></defs>` +
    `<rect x="-1" y="-80" width="102" height="220" fill="#5e5a54"/>` +
    // 地面
    `<rect x="-1" y="30" width="102" height="110" fill="url(#cb)"/><rect x="-1" y="30" width="102" height="40" fill="url(#sh)"/>` +
    // 左：白墙、咖啡馆门脸、遮阳棚、吊灯
    `<rect x="-1" y="-80" width="10" height="112" fill="#dcd8d0"/>` +
    `<rect x="9" y="-80" width="34" height="102" fill="#2a2420"/><rect x="9" y="-80" width="34" height="83" fill="#3a3430"/>` +
    `<rect x="12" y="4" width="13" height="16" fill="#4a423a" opacity="0.6"/><rect x="27" y="4" width="13" height="16" fill="#4a423a" opacity="0.6"/>` +
    `<path d="M38.4 -80V3M36.6 5.6C36.6 3.6 40.2 3.6 40.2 5.6Z" stroke="#1a1614" stroke-width="0.3" fill="#1a1614"/>` +
    // 右：绿植、店面、灯牌
    `<rect x="43" y="-80" width="58" height="110" fill="#3a3c3a"/>` +
    `<ellipse cx="52" cy="2" rx="14" ry="7" fill="url(#lv)"/><ellipse cx="70" cy="0" rx="14" ry="6" fill="url(#lv)"/><ellipse cx="86" cy="1" rx="12" ry="5" fill="url(#lv)"/>` +
    `<rect x="54" y="8" width="20" height="24" fill="#1e2224"/><rect x="56" y="10" width="7" height="12" fill="#3a4448" opacity="0.6"/>` +
    `<rect x="77" y="4" width="23" height="28" fill="#2c2e2e"/><rect x="97" y="-80" width="4" height="112" fill="#4a3a2e"/>` +
    `<rect x="86.4" y="8" width="6" height="3" rx="0.8" fill="none" stroke="#ff5a6a" stroke-width="0.35"/>` +
    `<path d="M87.6 8.8V10.2H88.4C88.9 10.2 88.9 9.5 88.4 9.5C88.9 9.5 88.9 8.8 88.4 8.8ZM89.1 10.2L89.6 8.8L90.1 10.2M89.3 9.7H89.9M90.6 10.2V8.8H91.2C91.7 8.8 91.7 9.5 91.2 9.5H90.6M91.1 9.5L91.6 10.2" fill="none" stroke="#ff7a86" stroke-width="0.2"/>` +
    // 门口坐着的三个人 + 小圆桌
    `<ellipse cx="34.6" cy="25" rx="5" ry="1.1" fill="#252525"/><rect x="34.2" y="25.6" width="0.8" height="9" fill="#252525"/>` +
    `<rect x="33" y="23" width="1.2" height="1.8" fill="#e8d8b8"/><rect x="35.4" y="23.2" width="1.4" height="1.6" fill="#f2f2f2"/>` +
    sitterU(31.6, 7.6, 34, { skin: '#d8b096', hair: '#5a3e2c', coat: '#857c70', legs: '#1c1c1e', shoes: '#e8e6e2', long: true }) +
    sitterU(22, 9, 33, { skin: '#d4a888', hair: '#2a2420', coat: '#5c3c2a', legs: '#202022', shoes: '#262626', cap: '#2e3446' }) +
    sitterU(11, 4.5, 38, { skin: '#dcb498', hair: '#d8c8a0', coat: '#1c1c1e', legs: '#5c5c66', shoes: '#9a7a5a', cap: '#3e5a3a' }) +
    // 自行车（在后面）+ 靠着车站着的人
    `<path d="M83 46L88.4 36H95.6L97 46M88.4 36L89.4 46H83M88.6 29L88.2 36M95.6 36L98.4 30.6" fill="none" stroke="#565658" stroke-width="0.45"/>` +
    `<circle cx="83" cy="46" r="6" fill="none" stroke="#4a4a4c" stroke-width="0.5"/><circle cx="97" cy="46" r="6" fill="none" stroke="#4a4a4c" stroke-width="0.5"/>` +
    `<ellipse cx="88.6" cy="28.6" rx="2.6" ry="0.8" fill="#d8262a"/>` +
    walkU('w5', 85, 9.8, 51.8, { top: '#9fa2a8', bottom: '#2a2a2e', hair: '#1c2440', skin: '#d8a888', shoes: '#151515' }, 1.05, '#121212')
  )
}

/** 主播：深棕短发、带点胡茬，一只手托着下巴（小臂竖着往下），浅色竖条纹衬衫 */
function hostSvg(): string {
  const shirt = 'url(#sp)'
  return (
    `<defs><pattern id="sp" width="1.5" height="2" patternUnits="userSpaceOnUse"><rect width="1.5" height="2" fill="#e8e4dc"/><rect x="0.55" width="0.22" height="2" fill="#8e8a84"/></pattern>` +
    `${vgrad('fc', 6, 32, '#d6a280', '#b27c5c')}</defs>` +
    `<path d="M22 56C23 44 30 37 40 34.5L46 33H55L61 34.5C71 37 77 44 78 56L79 140H21Z" fill="${shirt}"/>` +
    `<path d="M45 27H56L56.5 35L50.5 39L44.5 35Z" fill="#bc8664"/>` +
    `<path d="M44 33L50.5 39L46 42.4L40.8 35.2ZM57 33L50.5 39L55 42.4L60.2 35.2Z" fill="#f2eee6" stroke="#c8c4bc" stroke-width="0.15"/>` +
    `<ellipse cx="40.8" cy="18.5" rx="1.5" ry="2.6" fill="#c08a68"/><ellipse cx="60.2" cy="18.5" rx="1.5" ry="2.6" fill="#c08a68"/>` +
    `<path d="M50.5 6.5C56.6 6.5 60 11 60 18C60 25 56 31.4 50.5 31.6C45 31.4 41 25 41 18C41 11 44.4 6.5 50.5 6.5Z" fill="url(#fc)"/>` +
    `<path d="M43 24C44.5 29 47.5 31.6 50.5 31.6C53.5 31.6 56.5 29 58 24C56 26.6 53.5 27.6 50.5 27.6C47.5 27.6 45 26.6 43 24Z" fill="#5a3e30" opacity="0.5"/>` +
    `<path d="M41 16C40 8 44 2.4 50.6 2.4C57.2 2.4 61 8 60 16C59 12 57.4 9.8 54.5 9.2C51.5 10.2 47.5 10.2 45 9C42.8 10.4 41.6 12.6 41 16Z" fill="#2a1c14"/>` +
    // 托下巴的手：小臂（条纹袖子）→ 拳头 → 横在下巴底下的食指
    `<path d="M47.5 37C46 43 45 49 44.5 56L44 140H56L55.6 56C55.6 49 55 43 54.8 37.4Z" fill="${shirt}" stroke="#d2cdc4" stroke-width="0.2"/>` +
    `<path d="M44.5 30C46 27.8 50.5 27.4 53.6 28.6C56 29.6 56.6 32.6 55.2 35C53.8 37.4 50.6 38.6 47.6 38C45 37.4 43.6 33 44.5 30Z" fill="#c48c6a"/>` +
    `<path d="M45.4 31.4C46.6 30.2 48.6 29.6 50.8 29.6M46 34.4C48 33.4 51 33.2 53.6 33.8" fill="none" stroke="#9a6648" stroke-width="0.3"/>`
  )
}

const fakers: CoverPresetDef = {
  id: 'cv-z05',
  name: '假行家',
  style: '街拍底图 · 白边抠图 · 红色手绘叉圈',
  tags: ['beauty', 'wide'],
  wide: true,
  build: (b) => {
    const red = '#e3242b'
    const ink = { stroke: red, sw: 0.5, shadow: 0.4, shadowColor: 'rgba(0,0,0,0.3)' }
    const tip: Pt = [13.6, 7.4]
    const jumper: BoxOpt = { x: 61, y: 0, w: 18, h: 32 }
    const small: BoxOpt = { x: 1, y: 24, w: 14, y2: WIDE }
    return makeSpec(b, {
      bg: '#5e5a54',
      photo: boardArt(b, streetSvg()),
      layers: [
        fullPath(b, 'M80.4 15.8Q87.4 20.4 94.8 26.4M79.6 26.6Q86.2 20.6 93.4 15.2', { name: '红色大叉', ...ink, sw: 0.6 }),
        fullPath(b, `M29.2 2.6C24 1.4 18.4 2.2 15.6 4.4C14.6 5.2 14 6.2 ${tip[0]} ${tip[1]}${headD(tip, [14.1, 6], 2, 38)}`, { name: '红色手绘箭头', ...ink }),
        uCell(
          b,
          '人像 3（换图后点「抠图」）',
          jumper,
          walkU('w6', 70, -1.6, 30.6, { top: '#a9c9d6', bottom: '#28304c', hair: '#151a2a', skin: '#c89c80', shoes: '#4a4a4c' }, 1.25),
          { edge: '#ffffff', ew: 0.6 }
        ),
        uCell(
          b,
          '人像 2（换图后点「抠图」）',
          small,
          walkU('w7', 7.6, 25.6, 55, { top: '#8a8c90', bottom: '#7d9ac0', hair: '#2a2420', skin: '#c89070', shoes: '#c8946a' }),
          { edge: '#ffffff', ew: 0.6 }
        ),
        fullPath(b, 'M3 50C3.5 47 9 46.5 10.8 49.4C12.4 52 10.4 56 6.6 56.4C3 56.6 1.8 53.6 2.4 51.2C2.8 49.6 4.4 48.4 6 48.2', { name: '红圈', ...ink, sw: 0.45 }),
        uCell(b, '人像（换图后点「抠图」）', { x: 22, y: 0, w: 56, y2: WIDE }, hostSvg(), { edge: '#ffffff', ew: 1 }),
        text(b, '假行家', { name: '主标题', x: 49.6, y: 45.6, size: 12, fitW: 37, ls: 0.6, weight: 900, color: '#ffffff', stroke: '#111111', sw: 1, rot: -3 })
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 06 亚洲女孩日常妆教：左边上下两张、右边一张人脸大特写（浅灰墙前，黑色长发散着几缕碎发，两颊一点腮红）；
// 左上一张的两边几行黑色小字标注，两张左图的接缝上一行白色手写小字
// ---------------------------------------------------------------------------

/** 一张脸（参考卡单位）：中线 cx、头顶 top、下巴 chin；黑发往后扎、两边垂几缕碎发，脖子和肩膀往下多画一截 */
function faceU(id: string, cx: number, top: number, chin: number): string {
  const hh = chin - top
  const fw = hh * 0.6
  const x = (v: number): string => n2(cx + v * fw)
  const y = (v: number): string => n2(top + v * hh)
  const hair = '#17121a'
  return (
    `<defs><radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${x(0)}" cy="${y(0.5)}" r="${n2(fw * 0.62)}"><stop offset="0" stop-color="#f7e6de"/><stop offset="1" stop-color="#e6c4b6"/></radialGradient></defs>` +
    `<path d="M${x(-0.6)} ${y(0.5)}C${x(-0.66)} ${y(0.02)} ${x(-0.3)} ${y(-0.05)} ${x(0)} ${y(-0.05)}C${x(0.3)} ${y(-0.05)} ${x(0.66)} ${y(0.02)} ${x(0.6)} ${y(0.5)}` +
    `C${x(0.6)} ${y(0.7)} ${x(0.52)} ${y(0.9)} ${x(0.36)} ${y(1)}L${x(-0.36)} ${y(1)}C${x(-0.52)} ${y(0.9)} ${x(-0.6)} ${y(0.7)} ${x(-0.6)} ${y(0.5)}Z" fill="${hair}"/>` +
    `<path d="M${x(-1.5)} ${y(3)}L${x(-1.4)} ${y(1.62)}C${x(-1.2)} ${y(1.28)} ${x(-0.5)} ${y(1.2)} ${x(-0.22)} ${y(1.16)}L${x(0.22)} ${y(1.16)}C${x(0.5)} ${y(1.2)} ${x(1.2)} ${y(1.28)} ${x(1.4)} ${y(1.62)}L${x(1.5)} ${y(3)}Z" fill="#e8c8ba"/>` +
    `<path d="M${x(-0.22)} ${y(0.8)}H${x(0.22)}V${y(1.25)}H${x(-0.22)}Z" fill="#e2bcae"/>` +
    `<path d="M${x(0)} ${y(0.1)}C${x(0.42)} ${y(0.1)} ${x(0.52)} ${y(0.38)} ${x(0.5)} ${y(0.55)}C${x(0.48)} ${y(0.78)} ${x(0.25)} ${y(1)} ${x(0)} ${y(1)}` +
    `C${x(-0.25)} ${y(1)} ${x(-0.48)} ${y(0.78)} ${x(-0.5)} ${y(0.55)}C${x(-0.52)} ${y(0.38)} ${x(-0.42)} ${y(0.1)} ${x(0)} ${y(0.1)}Z" fill="url(#${id})"/>` +
    `<ellipse cx="${x(-0.27)}" cy="${y(0.66)}" rx="${n2(fw * 0.13)}" ry="${n2(fw * 0.075)}" fill="#f09aa4" opacity="0.3"/>` +
    `<ellipse cx="${x(0.27)}" cy="${y(0.66)}" rx="${n2(fw * 0.13)}" ry="${n2(fw * 0.075)}" fill="#f09aa4" opacity="0.3"/>` +
    // 妆面的提示：细眉、闭着眼的一道睫毛线（眼尾上挑）、豆沙色嘴唇
    `<path d="M${x(-0.42)} ${y(0.4)}Q${x(-0.26)} ${y(0.34)} ${x(-0.08)} ${y(0.385)}M${x(0.42)} ${y(0.4)}Q${x(0.26)} ${y(0.34)} ${x(0.08)} ${y(0.385)}" fill="none" stroke="#3a2a2a" stroke-width="${n2(fw * 0.022)}" stroke-linecap="round"/>` +
    `<path d="M${x(-0.43)} ${y(0.452)}L${x(-0.37)} ${y(0.48)}Q${x(-0.23)} ${y(0.535)} ${x(-0.09)} ${y(0.485)}M${x(0.43)} ${y(0.452)}L${x(0.37)} ${y(0.48)}Q${x(0.23)} ${y(0.535)} ${x(0.09)} ${y(0.485)}" fill="none" stroke="#1e1418" stroke-width="${n2(fw * 0.02)}" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<path d="M${x(-0.15)} ${y(0.8)}Q${x(-0.05)} ${y(0.765)} ${x(0)} ${y(0.78)}Q${x(0.05)} ${y(0.765)} ${x(0.15)} ${y(0.8)}Q${x(0)} ${y(0.87)} ${x(-0.15)} ${y(0.8)}Z" fill="#d48a8c" opacity="0.85"/>` +
    `<path d="M${x(-0.56)} ${y(0.45)}C${x(-0.6)} ${y(0.08)} ${x(-0.25)} ${y(0)} ${x(0)} ${y(0.02)}C${x(0.25)} ${y(0)} ${x(0.6)} ${y(0.08)} ${x(0.56)} ${y(0.45)}` +
    `C${x(0.5)} ${y(0.3)} ${x(0.4)} ${y(0.2)} ${x(0.02)} ${y(0.17)}C${x(-0.4)} ${y(0.2)} ${x(-0.5)} ${y(0.3)} ${x(-0.56)} ${y(0.45)}Z" fill="${hair}"/>` +
    `<path d="M${x(-0.42)} ${y(0.2)}C${x(-0.62)} ${y(0.5)} ${x(-0.48)} ${y(0.82)} ${x(-0.6)} ${y(1.12)}M${x(0.42)} ${y(0.2)}C${x(0.64)} ${y(0.5)} ${x(0.5)} ${y(0.86)} ${x(0.62)} ${y(1.16)}` +
    `M${x(-0.3)} ${y(0.18)}C${x(-0.44)} ${y(0.36)} ${x(-0.42)} ${y(0.5)} ${x(-0.5)} ${y(0.7)}" fill="none" stroke="${hair}" stroke-width="${n2(fw * 0.025)}" stroke-linecap="round"/>`
  )
}

/** 墙（浅灰，上亮下暗一点），往上下多铺一截 */
const wallU = (id: string, x: number, w: number, c1: string, c2: string): string =>
  `<defs>${vgrad(id, 0, WIDE, c1, c2)}</defs><rect x="${n2(x - 1)}" y="-80" width="${n2(w + 2)}" height="220" fill="url(#${id})"/>`

/** 左上那张：双手捧着脸，黑色袖口 */
function faceTopSvg(): string {
  const skin = '#ecc8ba'
  return (
    wallU('wa', 0, 40, '#e8e6e6', '#d6d4d4') +
    faceU('fa', 20, -5, 21) +
    // 两只手掌贴着脸颊，手指朝上
    `<g fill="${skin}" stroke="${skin}" stroke-width="1.3" stroke-linecap="round">` +
    `<ellipse cx="12.6" cy="15.6" rx="2.8" ry="4.6" transform="rotate(12 12.6 15.6)" stroke="none"/><path d="M11 12.4L10.4 6.6M12.5 11.8L12.5 5.6M14 12.2L14.6 6.8" fill="none"/>` +
    `<ellipse cx="27.4" cy="15.6" rx="2.8" ry="4.6" transform="rotate(-12 27.4 15.6)" stroke="none"/><path d="M29 12.4L29.6 6.6M27.5 11.8L27.5 5.6M26 12.2L25.4 6.8" fill="none"/></g>` +
    `<path d="M7.6 30L9.4 19.2L15 19.8L14.6 30ZM32.4 30L30.6 19.2L25 19.8L25.4 30Z" fill="#151515"/>`
  )
}

/** 左下那张：一只手从左边伸进来扶着头发 */
function faceBottomSvg(): string {
  return (
    wallU('wb', 0, 40, '#dcdada', '#cfcdcd') +
    faceU('fb', 20.5, 24.5, 51.5) +
    `<path d="M-2 46C2 45 5 43.6 7 41.6C8.6 40 9 37.6 8.6 35.4C8.4 34.4 7.4 34.2 6.8 35L5.6 37C5.4 35 5 33.4 4 32.6C3.2 32 2.4 32.6 2.6 33.6L3 36C2 35 0.6 34.8 -2 35.4Z" fill="#ecc8ba"/>`
  )
}

/** 右边的大特写 */
function faceBigSvg(): string {
  return wallU('wc', 40.3, 59.7, '#dcdad9', '#cfcdcc') + faceU('fc', 67.5, -12, 57)
}

const dailyMakeup: CoverPresetDef = {
  id: 'cv-z06',
  name: '亚洲女孩日常妆教',
  style: '三格人脸特写 · 小字标注 · 手写',
  tags: ['beauty', 'wide'],
  wide: true,
  build: (b) => {
    const label = { size: 1.7, weight: 400, color: '#1a1a1a' }
    return makeSpec(b, {
      bg: '#f2f0f0',
      layers: [
        uCell(b, '照片 1（左上）', { x: 0, y: 0, w: 40, h: 27.6 }, faceTopSvg()),
        uCell(b, '照片 2（左下）', { x: 0, y: 27.9, w: 40, y2: WIDE }, faceBottomSvg()),
        uCell(b, '照片 3（右）', { x: 40.3, y: 0, w: 59.7, h: WIDE }, faceBigSvg()),
        text(b, '*日常', { name: '标注 1', x: 5, y: 10.8, pin: 'left', ...label }),
        text(b, '*猫系', { name: '标注 2', x: 2, y: 20, pin: 'left', ...label }),
        text(b, '- *。~', { name: '标注 3', x: 38, y: 15.2, ...label }),
        text(b, '*清透妆', { name: '标注 4', x: 39.6, y: 17.4, pin: 'right', ...label }),
        text(b, '亚洲女孩日常妆教 · GRWM', {
          name: '手写小字',
          x: 21,
          y: 26.8,
          size: 2.6,
          fitW: 33,
          font: 'longcang',
          weight: 400,
          color: '#ffffff',
          shadow: 0.6,
          shadowColor: 'rgba(0,0,0,0.35)'
        })
      ]
    })
  }
}

export const SHEET26: CoverPresetDef[] = [boringHair, lookChic, fromScratch, lookbook, fakers, dailyMakeup]
