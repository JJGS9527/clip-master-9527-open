/**
 * 封面预设 · 第五批 · 美妆博主 YouTube 横版七款（横版 16:9，参考「排版参考1/封面」截图
 * 031137 / 031154 / 031212 / 031229 / 031241 / 031254 / 031308）：一个人 + 一堆抠出来的化妆品。
 * 01 15 分钟（031137）：浅灰底左右两张人脸（左素颜、右妆后），右上白色秒表图标里黑色粗字（白描边），中下白色黑描边粗弯箭头从左指到右；
 * 02 买这个，别买那个（031154）：虚化的店铺照片底（黑白条纹招牌），中间托下巴的抠图女生，左右两组白边抠图产品（面霜罐 + 睫毛膏），
 *    左组上方绿色手绘对勾圈、右组红色叉圈，黑色手绘小箭头和短线；左下黑色超粗斜体两行（白描边）+ 第二行下划线；
 * 03 最终入选的是它们（031212）：暖米色室内照片底，女生捧着打开的化妆包，左边三个抠图大特写（闪粉唇釉、闪粉眉笔、口红），
 *    右上白色斜体粗字黑描边 + 白色黑描边手绘箭头指向包里；
 * 04 一整天都不掉（031229）：浅灰白底的面部大特写照片（手拿唇线笔），四周五个抠图产品（腮红棒、气垫盘、口红棒、唇釉笔、粉扑），
 *    左下白底黑描边胶囊里黑色斜体粗字，黑色小箭头指着嘴唇；
 * 05 30 天之后的变化（031241）：浅灰白底，左边三行黑色超粗斜体大字（最后一行珊瑚粉）+ 珊瑚色笔刷下划线，右边抠图女生举着抠图白色面罩，
 *    左下两张白边圆形对比小图 + 黑色小弯箭头 + 第 1 天 / 第 30 天小字，右上手写黑字 + 小箭头；
 * 06 完全不是我想的那样（031254）：白底，中间抠图女生大特写（长发、手里举着喷雾），左边抠图口红、粉底棒，右上睫毛膏刷头，
 *    中下白色斜体粗字黑描边两行 + 白色黑描边箭头；
 * 07 五星眼影盘（031308）：白底，中间抠图女生举着一叠眼影盘（抠图产品），左右两个白底黑描边大圆（圆形照片格，眼影盘特写）
 *    用黑线连到手里那叠，底部五颗黄色星星（黑描边）。
 *
 * 截图自带的视频时长角标不做；英文标题都换成中文，品牌名（面霜罐、睫毛膏、唇釉笔、粉底棒、面罩上的字）一律不写。
 * 抠图格（名字带「抠图」的格子）换完图点「抠图」：「人像」按人像抠（02 / 05 / 06 / 07 的女生），「产品」按主体抠（各款的化妆品，
 * 02 的四件带白色贴纸边）。其余是普通照片格：01 的左右两张脸、05 的两张圆形对比图、07 的两个圆形特写；
 * 03 / 04 的女生连着手里的化妆包 / 唇线笔是满版底图。
 *
 * 占位插画照 sheet26 的路子：按参考卡单位画的 SVG 片段（坐标就是参考上量出来的 x / y），格子在更高的版面里拉长时，
 * 按格子贴着参考卡的哪条边决定多出来的高度在上还是在下，墙、身子、长条单品都往外多画了一截。
 * 女生都是同一个画法（womanU）：往后梳的黑发（发髻 / 马尾 / 披发）、睁着的眼睛，妆感 glam 0..1 决定眼影、眼线、腮红，
 * 不画写实五官；化妆品照参考的样子画（口红、睫毛膏这类长条的顺着一根轴画，好转角度）。
 */
import { svgUrl } from './art'
import { boardPx, brush, full, fullPath, line, makeSpec, photo, rand, rect, slotPx, text, type Board, type BoxOpt, type CoverPresetDef } from './kit'
import type { CellOpt } from './batch5'
import type { CoverImageLayer, CoverShapeLayer } from '../coverDraw'

const WIDE = 56.25
const n2 = (v: number): string => String(Math.round(v * 100) / 100)
const r3 = (v: number): number => Math.round(v * 1000) / 1000

type Pt = [number, number]

// ---------------------------------------------------------------------------
// 占位插画：按参考卡单位画的 SVG 片段（照 sheet26）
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

/** 满版底图：按参考卡单位画（横版参考在更高的版面里竖直居中，上下多画的墙接着露出来） */
function boardArt(b: Board, svg: string): string {
  return art([units({ x: 0, y: 0, w: 100, h: WIDE }, svg)], ...boardPx(b))
}

/** 几个颜色均匀排开的渐变色标 */
const stops = (colors: string[]): string =>
  colors.map((c, i) => `<stop offset="${n2(i / Math.max(1, colors.length - 1))}" stop-color="${c}"/>`).join('')

/** 竖直方向的线性渐变（参考卡单位，从 y1 到 y2） */
const vgrad = (id: string, y1: number, y2: number, c1: string, c2: string): string =>
  `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="${y1}" x2="0" y2="${y2}"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient>`

/** 横向的金属 / 塑料反光（局部 x 从 -w/2 到 w/2） */
const hgrad = (id: string, w: number, colors: string[]): string =>
  `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${n2(-w / 2)}" y1="0" x2="${n2(w / 2)}" y2="0">${stops(colors)}</linearGradient>`

/** 墙（上亮下暗一点），往上下多铺一截 */
const wallU = (id: string, x: number, w: number, c1: string, c2: string): string =>
  `<defs>${vgrad(id, 0, WIDE, c1, c2)}</defs><rect x="${n2(x - 1)}" y="-80" width="${n2(w + 2)}" height="220" fill="url(#${id})"/>`

const pathEl = (d: string, fill: string, op = 1): string => `<path d="${d}" fill="${fill}"${op < 1 ? ` opacity="${n2(op)}"` : ''}/>`
const strokeEl = (d: string, c: string, w: number, op = 1): string =>
  `<path d="${d}" fill="none" stroke="${c}" stroke-width="${n2(w)}" stroke-linecap="round" stroke-linejoin="round"${op < 1 ? ` stroke-opacity="${n2(op)}"` : ''}/>`

/** 顺着一根轴画的长条单品：tip = 头（膏体、刷头）所在的点，deg = 头朝哪边（度，0 = 朝上、顺时针），身子顺着局部 +y 往后 */
const axis = (tip: Pt, deg: number, inner: string): string => `<g transform="translate(${n2(tip[0])} ${n2(tip[1])}) rotate(${n2(deg)})">${inner}</g>`

/** 闪粉（两层错开的小点图案）：base 底色、hi 亮片、lo 暗片 */
const glitterDefs = (id: string, [base, hi, lo]: [string, string, string]): string =>
  `<pattern id="${id}" width="0.62" height="0.62" patternUnits="userSpaceOnUse"><rect width="0.62" height="0.62" fill="${base}"/>` +
  `<circle cx="0.14" cy="0.18" r="0.11" fill="${hi}"/><circle cx="0.44" cy="0.46" r="0.1" fill="${lo}"/><circle cx="0.5" cy="0.1" r="0.05" fill="#ffffff"/></pattern>` +
  `<pattern id="${id}x" width="1.13" height="0.97" patternUnits="userSpaceOnUse" patternTransform="rotate(37)">` +
  `<circle cx="0.3" cy="0.36" r="0.15" fill="${hi}" opacity="0.85"/><circle cx="0.86" cy="0.78" r="0.13" fill="${lo}" opacity="0.8"/><circle cx="0.7" cy="0.2" r="0.07" fill="#ffffff"/></pattern>`

/** 手绘箭头的两撇（线稿）：tip = 箭尖，from = 箭杆上靠近箭尖的一点（定方向），len = 撇长，deg = 张角 */
function headD(tip: Pt, from: Pt, len: number, deg = 34): string {
  const a = Math.atan2(tip[1] - from[1], tip[0] - from[0])
  const s = (deg * Math.PI) / 180
  const p = (d: number): string => `${n2(tip[0] - Math.cos(a + d) * len)} ${n2(tip[1] - Math.sin(a + d) * len)}`
  return `M${p(s)}L${n2(tip[0])} ${n2(tip[1])}L${p(-s)}`
}

/** 五角星（实心）：中心 (cx, cy)、外半径 r */
function starD(cx: number, cy: number, r: number): string {
  const pts: string[] = []
  for (let i = 0; i < 10; i += 1) {
    const a = (i * Math.PI) / 5 - Math.PI / 2
    const rr = i % 2 ? r * 0.47 : r
    pts.push(`${n2(cx + Math.cos(a) * rr)} ${n2(cy + Math.sin(a) * rr)}`)
  }
  return `M${pts.join('L')}Z`
}

/** 圆（路径，顺时针一圈） */
const circleD = (cx: number, cy: number, r: number): string =>
  `M${n2(cx - r)} ${n2(cy)}A${n2(r)} ${n2(r)} 0 1 1 ${n2(cx + r)} ${n2(cy)}A${n2(r)} ${n2(r)} 0 1 1 ${n2(cx - r)} ${n2(cy)}Z`

/** 白色粗线 + 一圈黑边（贴纸感的手绘箭头、秒表）：先画粗的黑线，再压一道细一点的白线 */
function outlined(b: Board, name: string, d: string, w: number, edge = 1.3): CoverShapeLayer[] {
  return [fullPath(b, d, { name: `${name}（黑边）`, stroke: '#111111', sw: w + edge }), fullPath(b, d, { name, stroke: '#ffffff', sw: w })]
}

/** 黑色手绘线（小箭头、短线） */
const ink = (b: Board, name: string, d: string, sw = 0.42): CoverShapeLayer => fullPath(b, d, { name, stroke: '#151515', sw })

// ---------------------------------------------------------------------------
// 女生（局部坐标：头顶 0、下巴 100，脸的中线 x 0；按 top / chin 放到参考卡上）
// ---------------------------------------------------------------------------

type Wear = 'tee' | 'collar' | 'knit' | 'tank' | 'bare'

type Woman = {
  /** 渐变 / 裁剪的 id 前缀（同一张图里别重名） */
  id: string
  /** 脸的中线、头顶、下巴（参考卡单位） */
  cx: number
  top: number
  chin: number
  /** 歪头（度，顺时针：头顶往右） */
  rot?: number
  /** 五官往哪边偏（局部单位，负 = 脸朝画面左边转） */
  turn?: number
  /** 眼珠往哪边看（-1..1） */
  look?: number
  /** 肤色：亮、暗 */
  skin?: [string, string]
  hair?: string
  iris?: string
  /** 妆感 0（素颜）..1（全妆：眼影、上挑眼线、腮红、高光） */
  glam?: number
  lip?: string
  mouth?: 'closed' | 'open' | 'smile'
  /** 发髻（局部坐标的圆心），不给就没有 */
  bun?: Pt
  /** 长发披在身后：发梢那一截的半宽（局部单位） */
  long?: number
  /** 两缕头发搭在肩膀前面 */
  strands?: boolean
  /** 马尾垂在哪边 */
  pony?: -1 | 1
  earring?: boolean
  wear?: Wear
  cloth?: string
  /** 肩膀半宽、肩线高（局部单位） */
  sw?: number
  sy?: number
  /** 露肩毛衣的领口比肩线低多少（局部单位） */
  neckline?: number
  /** 素颜：两颊泛红 + 几点斑 */
  freckles?: boolean
}

const FRECKLES: Pt[] = [
  [-24, 62], [-20, 66.5], [-27.5, 68], [-16.5, 61], [-12, 58], [-22, 72.5], [-9, 66], [22, 63], [26.5, 67], [18, 69.5], [14, 57.5], [24, 72.5], [7, 64.5]
]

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
  const hairFill = `url(#${id}h)`
  const defs =
    `<radialGradient id="${id}s" gradientUnits="userSpaceOnUse" cx="${n2(t * 0.6 - 4)}" cy="50" r="52"><stop offset="0" stop-color="${sk1}"/><stop offset="0.58" stop-color="${sk1}"/><stop offset="1" stop-color="${sk2}"/></radialGradient>` +
    `<linearGradient id="${id}b" gradientUnits="userSpaceOnUse" x1="0" y1="${sy}" x2="0" y2="${sy + 150}"><stop offset="0" stop-color="${sk1}"/><stop offset="1" stop-color="${sk2}"/></linearGradient>` +
    `<linearGradient id="${id}n" gradientUnits="userSpaceOnUse" x1="0" y1="80" x2="0" y2="${sy}"><stop offset="0" stop-color="${sk2}"/><stop offset="1" stop-color="${sk1}"/></linearGradient>` +
    `<linearGradient id="${id}h" gradientUnits="userSpaceOnUse" x1="-30" y1="-4" x2="24" y2="70"><stop offset="0" stop-color="#5c4c44"/><stop offset="0.36" stop-color="${hair}"/><stop offset="1" stop-color="${hair}"/></linearGradient>`

  // —— 身子（不跟着歪头）：身后的长发 / 马尾 → 肩膀 → 脖子 → 衣服 → 搭在肩前的头发 ——
  let back = ''
  if (o.long) {
    const lw = o.long
    back += pathEl(`M-40 40C-50 86 ${-lw} ${sy - 12} ${-lw} 420L${lw} 420C${lw} ${sy - 12} 50 86 40 40Z`, hairFill)
  }
  if (o.pony) {
    const p = o.pony
    const X = (v: number): string => n2(p * v)
    back += pathEl(`M${X(20)} 34C${X(40)} 48 ${X(47)} 100 ${X(41)} 172C${X(37)} 198 ${X(25)} 198 ${X(24)} 172C${X(26)} 122 ${X(28)} 78 ${X(10)} 44Z`, hairFill)
  }
  const bodyD = `M${-sw} 420L${-sw} ${sy + 44}C${-sw} ${sy + 14} ${n2(-sw * 0.6)} ${sy + 3} -20 ${sy}L20 ${sy}C${n2(sw * 0.6)} ${sy + 3} ${sw} ${sy + 14} ${sw} ${sy + 44}L${sw} 420Z`
  const neckD = `M-16 76C-16 ${sy - 26} -17 ${sy - 10} -21 ${sy + 2}Q0 ${sy + 10} 21 ${sy + 2}C17 ${sy - 10} 16 ${sy - 26} 16 76Z`
  const bones = strokeEl(`M-48 ${sy + 16}Q-28 ${sy + 8} -9 ${sy + 14}M48 ${sy + 16}Q28 ${sy + 8} 9 ${sy + 14}`, sk2, 1.6, 0.75)
  let clothes = ''
  if (wear === 'tee') {
    clothes = pathEl(
      `M${-sw - 1} 420L${-sw - 1} ${sy + 42}C${-sw} ${sy + 14} ${n2(-sw * 0.6)} ${sy + 5} -26 ${sy + 2}Q0 ${sy + 18} 26 ${sy + 2}C${n2(sw * 0.6)} ${sy + 5} ${sw} ${sy + 14} ${sw + 1} ${sy + 42}L${sw + 1} 420Z`,
      cloth
    )
  } else if (wear === 'collar') {
    clothes =
      pathEl(
        `M${-sw - 1} 420L${-sw - 1} ${sy + 42}C${-sw} ${sy + 14} ${n2(-sw * 0.6)} ${sy + 5} -24 ${sy}L0 ${sy + 46}L24 ${sy}C${n2(sw * 0.6)} ${sy + 5} ${sw} ${sy + 14} ${sw + 1} ${sy + 42}L${sw + 1} 420Z`,
        cloth
      ) +
      pathEl(`M-22 ${sy - 7}L-2 ${sy + 40}L-42 ${sy + 25}L-34 ${sy + 1}ZM22 ${sy - 7}L2 ${sy + 40}L42 ${sy + 25}L34 ${sy + 1}Z`, cloth) +
      strokeEl(`M-22 ${sy - 7}L-2 ${sy + 40}L-42 ${sy + 25}M22 ${sy - 7}L2 ${sy + 40}L42 ${sy + 25}M0 ${sy + 46}V420`, '#000000', 1.3, 0.14)
  } else if (wear === 'knit') {
    const kn = o.neckline ?? 22
    let ribs = ''
    for (let x = -sw; x <= sw; x += 6.5) ribs += `M${n2(x)} ${sy + kn + 14}V420`
    const edge = `M${-sw - 4} ${sy + kn + 10}Q0 ${sy + kn - 10} ${sw + 4} ${sy + kn + 10}`
    clothes = pathEl(`${edge}L${sw + 4} 420L${-sw - 4} 420Z`, cloth) + strokeEl(ribs, '#000000', 2.4, 0.07) + strokeEl(edge, '#000000', 3.4, 0.07)
  } else if (wear === 'tank') {
    clothes =
      pathEl(`M-37 ${sy + 3}L-29 ${sy + 2}L-27 420L-36 420ZM37 ${sy + 3}L29 ${sy + 2}L27 420L36 420Z`, cloth) +
      pathEl(`M${-sw - 1} 420L${-sw - 1} ${sy + 96}Q0 ${sy + 74} ${sw + 1} ${sy + 96}L${sw + 1} 420Z`, cloth)
  }
  const strands = o.strands
    ? pathEl(`M-36 54C-45 96 -47 ${sy + 18} -56 420L-33 420C-29 ${sy + 34} -29 104 -27 70ZM36 54C45 96 47 ${sy + 18} 56 420L33 420C29 ${sy + 34} 29 104 27 70Z`, hairFill)
    : ''

  // —— 头（跟着歪头）：发髻 → 后脑 → 耳朵 → 脸 → 腮红 → 梳上去的发际线 → 眉眼鼻嘴 → 耳环 ——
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
  const blush = n2(0.08 + glam * 0.12)
  head += `<ellipse cx="${n2(fx(-21))}" cy="68" rx="9" ry="5.6" fill="#e98880" opacity="${blush}"/><ellipse cx="${n2(fx(21))}" cy="68" rx="9" ry="5.6" fill="#e98880" opacity="${blush}"/>`
  if (o.freckles) {
    head += `<ellipse cx="${n2(fx(-20))}" cy="66" rx="10" ry="7" fill="#e48a84" opacity="0.14"/><ellipse cx="${n2(fx(20))}" cy="66" rx="10" ry="7" fill="#e48a84" opacity="0.14"/>`
    head += FRECKLES.map(([x, y]) => `<circle cx="${n2(fx(x))}" cy="${y}" r="0.5" fill="#b8665a" opacity="0.28"/>`).join('')
  }
  head += pathEl(
    'M-38.5 47C-42 12 -22 -2 0 -2C22 -2 42 12 38.5 47C37 38 33 30 26 25C18 19.5 8 18.5 0 19C-8 18.5 -18 19.5 -26 25C-33 30 -37 38 -38.5 47Z',
    hairFill
  )
  head += strokeEl('M-26 22C-22 10 -12 4 -2 2M26 22C22 10 12 4 2 2M-33 34C-31 22 -24 13 -14 8M33 34C31 22 24 13 14 8', '#6e5c54', 0.8, 0.4)
  head += strokeEl('M0 -1.5V18.5', sk2, 0.7, 0.5)
  // 眉
  head += strokeEl(
    `M${n2(fx(-28))} 43.6Q${n2(fx(-19))} 36.6 ${n2(fx(-6.5))} 40.6M${n2(fx(28))} 43.6Q${n2(fx(19))} 36.6 ${n2(fx(6.5))} 40.6`,
    glam > 0.4 ? '#4a3228' : '#6e4e3e',
    1.9 + glam * 0.5
  )
  // 眼：眼影 → 双眼皮 → 眼白 → 眼珠（裁在眼白里）→ 上眼线（全妆往外挑）→ 下眼睑
  const eye = (side: -1 | 1, k: number): string => {
    const cx = fx(side * 15)
    const cy = 51
    const w = 7.8 * k
    const ox = cx + side * w
    const ix = cx - side * w
    const shape = `M${n2(ix)} ${cy}Q${n2(cx)} ${cy - 5.6} ${n2(ox)} ${cy - 0.8}Q${n2(cx)} ${cy + 4.4} ${n2(ix)} ${cy}Z`
    const cid = `${id}e${side < 0 ? 'l' : 'r'}`
    const px = cx + (o.look ?? 0) * w * 0.35
    let s = ''
    if (glam > 0.2) s += `<ellipse cx="${n2(cx + side * 0.8)}" cy="${cy - 4}" rx="${n2(w * 1.12)}" ry="3.9" fill="#b0705c" opacity="${n2(glam * 0.42)}"/>`
    s += strokeEl(`M${n2(ix + side * 1)} ${cy - 3.6}Q${n2(cx)} ${cy - 9.2} ${n2(ox - side * 0.6)} ${cy - 4.2}`, '#8a5a4a', 0.8, 0.45)
    s += `<clipPath id="${cid}"><path d="${shape}"/></clipPath><path d="${shape}" fill="#f6f0ec"/>`
    s +=
      `<g clip-path="url(#${cid})"><circle cx="${n2(px)}" cy="${cy - 0.6}" r="3.9" fill="${o.iris ?? '#6e8aa0'}"/>` +
      `<circle cx="${n2(px)}" cy="${cy - 0.6}" r="3.7" fill="none" stroke="#24282e" stroke-width="0.6" stroke-opacity="0.55"/>` +
      `<circle cx="${n2(px)}" cy="${cy - 0.6}" r="1.7" fill="#121010"/><circle cx="${n2(px + 1.2)}" cy="${cy - 2}" r="0.75" fill="#ffffff"/></g>`
    s += strokeEl(`M${n2(ix)} ${cy + 0.2}Q${n2(cx)} ${cy - 6.1} ${n2(ox + side * 0.4)} ${cy - 0.9}`, '#1c1212', 1.1 + glam * 0.9)
    if (glam > 0.6) s += pathEl(`M${n2(ox - side * 2.2)} ${cy - 2.6}L${n2(ox + side * 4.4)} ${cy - 3.8}L${n2(ox + side * 0.2)} ${cy - 0.3}Z`, '#1c1212')
    s += strokeEl(`M${n2(ix + side * 1.2)} ${cy + 0.8}Q${n2(cx)} ${cy + 4.8} ${n2(ox)} ${cy - 0.2}`, '#8a5a4a', 0.6, 0.45)
    return s
  }
  head += eye(-1, kL) + eye(1, kR)
  // 鼻：一侧的鼻梁阴影、鼻头、鼻孔（全妆在鼻梁上点一道高光）
  head += strokeEl(`M${n2(fx(4.5))} 50Q${n2(fx(6.5))} 61 ${n2(fx(7.5))} 68.5`, sk2, 1.6, 0.55)
  head += strokeEl(`M${n2(fx(-6.8))} 71.5Q${n2(fx(-4))} 76 ${n2(t)} 75Q${n2(fx(4))} 76 ${n2(fx(6.8))} 71.5`, '#a86a58', 1.1, 0.55)
  head += `<ellipse cx="${n2(fx(-3.4))}" cy="73.6" rx="1.6" ry="0.9" fill="#8a4e40" opacity="0.45"/><ellipse cx="${n2(fx(3.4))}" cy="73.6" rx="1.6" ry="0.9" fill="#8a4e40" opacity="0.45"/>`
  if (glam > 0.3) head += strokeEl(`M${n2(t + 0.6)} 48V68`, '#ffffff', 2.2, 0.2 * glam)
  // 嘴
  const mx = t * 0.85
  const X = (v: number): string => n2(mx + v)
  const lipLine = '#8a3e38'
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
      strokeEl(`M${X(-12)} 83Q${X(0)} 85.4 ${X(12)} 83`, lipLine, 0.7, 0.6)
  }
  head += `<ellipse cx="${X(-2)}" cy="${mouth === 'closed' ? 87.8 : 91.4}" rx="4" ry="1.1" fill="#ffffff" opacity="${n2(0.18 + glam * 0.25)}"/>`
  if (o.earring) for (const ex of ears) head += `<circle cx="${n2(ex + (ex < 0 ? -0.8 : 0.8))}" cy="68.6" r="2.3" fill="none" stroke="#d6aa4c" stroke-width="1.2"/>`

  const base = `translate(${n2(o.cx)} ${n2(o.top)}) scale(${r3(u)})`
  const bare = wear === 'bare' || wear === 'knit' || wear === 'tank' ? bones : ''
  return (
    `<defs>${defs}</defs><g transform="${base}">${back}${pathEl(bodyD, `url(#${id}b)`)}${pathEl(neckD, `url(#${id}n)`)}${bare}${clothes}${strands}` +
    `<g transform="rotate(${o.rot ?? 0} 0 60)">${head}</g></g>`
  )
}

// ---------------------------------------------------------------------------
// 手（局部坐标：手掌中心 0,0，手指朝上；s = 1 时手掌高约 9 个参考卡单位）
// ---------------------------------------------------------------------------

type Hand = {
  x: number
  y: number
  s: number
  /** 手指朝哪边（度，0 = 朝上、顺时针） */
  rot: number
  skin: string
  edge?: string
  /** 食指 → 小指各多长（手掌高的倍数，很短 = 蜷起来） */
  fingers?: number[]
  /** 手指张开的角度（度） */
  spread?: number
  /** 拇指：相对手指朝向的角度（度，负 = 往拇指那边）、长度 */
  thumb?: [number, number]
  /** 前臂从手腕往后伸多长，袖子接在前臂后面；armRot = 手腕往哪边折（度，前臂相对手掌转多少） */
  arm?: number
  armRot?: number
  sleeve?: string
  nail?: string
  /** 镜像（拇指在右边） */
  flip?: boolean
}

function handU(h: Hand): string {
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
      const ex = bx + Math.cos(a) * L
      const ey = -3.4 + Math.sin(a) * L
      if (!d) tips.push([bx + Math.cos(a) * (L - 0.4), -3.4 + Math.sin(a) * (L - 0.4)])
      s += `<path d="M${n2(bx)} -3.4L${n2(ex)} ${n2(ey)}" stroke="${c}" stroke-width="${n2(2.05 + d)}" stroke-linecap="round"/>`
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
  const sleeve =
    h.sleeve && h.arm ? `<path d="M0 ${n2(2 + h.arm)}V${n2(2 + h.arm + 60)}" stroke="${h.sleeve}" stroke-width="9" transform="rotate(${h.armRot ?? 0} 0 2)"/>` : ''
  return `<g transform="translate(${n2(h.x)} ${n2(h.y)}) rotate(${n2(h.rot)}) scale(${r3(h.s)})">${outline}${body}${nails}${sleeve}</g>`
}

// ---------------------------------------------------------------------------
// 化妆品（参考卡单位）
// ---------------------------------------------------------------------------

/**
 * 口红（顺着轴画）：膏体（圆头 / 斜切）→ 金属环 → 管身。w = 管身粗，bl = 膏体长，tl = 管身长；
 * glit 给了就在膏体上撒一层细闪（腮红棒）
 */
function lipstickU(
  id: string,
  tip: Pt,
  deg: number,
  o: { w: number; bl: number; tl: number; bullet: string[]; tube: string[]; ring?: string[]; slant?: boolean; glit?: [string, string, string] }
): string {
  const { w, bl, tl } = o
  const bw = w * 0.82
  const h = bw / 2
  const top = o.slant
    ? `M${n2(-h)} ${n2(bl)}V${n2(bw * 0.72)}Q${n2(-h)} ${n2(bw * 0.48)} ${n2(-bw * 0.3)} ${n2(bw * 0.4)}L${n2(bw * 0.3)} ${n2(bw * 0.03)}Q${n2(h)} ${n2(-bw * 0.04)} ${n2(h)} ${n2(bw * 0.16)}V${n2(bl)}Z`
    : `M${n2(-h)} ${n2(bl)}V${n2(bw * 0.42)}C${n2(-h)} ${n2(bw * 0.08)} ${n2(-bw * 0.25)} 0 0 0C${n2(bw * 0.25)} 0 ${n2(h)} ${n2(bw * 0.08)} ${n2(h)} ${n2(bw * 0.42)}V${n2(bl)}Z`
  const ring = o.ring ?? o.tube
  return axis(
    tip,
    deg,
    `<defs>${hgrad(`${id}b`, bw, o.bullet)}${hgrad(`${id}t`, w, o.tube)}${hgrad(`${id}r`, w, ring)}${o.glit ? glitterDefs(`${id}g`, o.glit) : ''}</defs>` +
    `<path d="${top}" fill="url(#${id}b)"/>` +
    (o.glit ? `<path d="${top}" fill="url(#${id}g)" opacity="0.28"/><path d="${top}" fill="url(#${id}gx)" opacity="0.45"/>` : '') +
    `<path d="M${n2(-bw * 0.22)} ${n2(bw * (o.slant ? 0.7 : 0.5))}V${n2(bl - 0.6)}" stroke="#ffffff" stroke-opacity="0.32" stroke-width="${n2(bw * 0.12)}" stroke-linecap="round"/>` +
    `<rect x="${n2(-w / 2)}" y="${n2(bl)}" width="${n2(w)}" height="${n2(w * 0.28)}" fill="url(#${id}r)"/>` +
    `<rect x="${n2(-w / 2)}" y="${n2(bl + w * 0.28)}" width="${n2(w)}" height="${n2(tl)}" fill="url(#${id}t)"/>` +
    `<path d="M${n2(-w * 0.3)} ${n2(bl + w * 0.4)}V${n2(bl + tl)}" stroke="#ffffff" stroke-opacity="0.16" stroke-width="${n2(w * 0.1)}"/>`
  )
}

/** 睫毛膏（顺着轴画）：头上一截黑色刷头（两边一根根刷毛）→ 细杆 → 管身（band = 管身上的一道细环） */
function mascaraU(id: string, tip: Pt, deg: number, o: { w: number; len: number; brush: number; body: string[]; band?: string; bristle?: string }): string {
  const bw = o.w * 0.5
  const bl = o.brush
  const c = o.bristle ?? '#141214'
  let hairs = ''
  for (let y = 0.3; y < bl - 0.2; y += 0.42) {
    const e = bw / 2 + 0.5 + ((y * 7.3) % 1) * 0.5
    hairs += `M${n2(-e)} ${n2(y)}H${n2(e)}`
  }
  const top = bl + 1.4
  return axis(
    tip,
    deg,
    `<defs>${hgrad(`${id}t`, o.w, o.body)}</defs>` +
    `<rect x="-0.35" y="${n2(bl - 0.5)}" width="0.7" height="2.4" fill="#2a2a2c"/>` +
    `<path d="${hairs}" stroke="${c}" stroke-width="0.26" stroke-linecap="round"/>` +
    `<rect x="${n2(-bw / 2)}" y="0" width="${n2(bw)}" height="${n2(bl)}" rx="${n2(bw / 2)}" fill="${c}"/>` +
    `<rect x="${n2(-o.w / 2)}" y="${n2(top)}" width="${n2(o.w)}" height="${n2(o.len)}" rx="${n2(o.w * 0.22)}" fill="url(#${id}t)"/>` +
    (o.band ? `<rect x="${n2(-o.w / 2)}" y="${n2(top + o.len * 0.3)}" width="${n2(o.w)}" height="${n2(o.w * 0.1)}" fill="${o.band}"/>` : '') +
    `<path d="M${n2(-o.w * 0.22)} ${n2(top + 1.2)}V${n2(top + o.len - 1.2)}" stroke="#ffffff" stroke-opacity="0.45" stroke-width="${n2(o.w * 0.12)}" stroke-linecap="round"/>`
  )
}

/**
 * 闪粉刷头的长条单品（顺着轴画）：头上一截闪粉（唇釉的尖头海绵 / 眉笔的长刷头 spool），后面是盖子 / 笔杆。
 * w = 刷头最粗处，head = 刷头长，cap = 盖子长、capW = 盖子粗
 */
function wandU(id: string, tip: Pt, deg: number, o: { w: number; head: number; cap: number; capW: number; capC: string[]; glit: [string, string, string]; spool?: boolean }): string {
  const { w, head: L } = o
  const hw = w / 2
  const shape = o.spool
    ? `M0 0C${n2(hw * 0.8)} 0 ${n2(hw)} ${n2(L * 0.25)} ${n2(hw)} ${n2(L * 0.5)}C${n2(hw)} ${n2(L * 0.8)} ${n2(hw * 0.7)} ${n2(L)} ${n2(hw * 0.4)} ${n2(L)}H${n2(-hw * 0.4)}C${n2(-hw * 0.7)} ${n2(L)} ${n2(-hw)} ${n2(L * 0.8)} ${n2(-hw)} ${n2(L * 0.5)}C${n2(-hw)} ${n2(L * 0.25)} ${n2(-hw * 0.8)} 0 0 0Z`
    : `M0 0C${n2(hw * 0.5)} 0 ${n2(hw)} ${n2(L * 0.35)} ${n2(hw)} ${n2(L * 0.68)}C${n2(hw)} ${n2(L * 0.9)} ${n2(hw * 0.6)} ${n2(L)} 0 ${n2(L)}C${n2(-hw * 0.6)} ${n2(L)} ${n2(-hw)} ${n2(L * 0.9)} ${n2(-hw)} ${n2(L * 0.68)}C${n2(-hw)} ${n2(L * 0.35)} ${n2(-hw * 0.5)} 0 0 0Z`
  return axis(
    tip,
    deg,
    `<defs>${glitterDefs(`${id}g`, o.glit)}${hgrad(`${id}c`, o.capW, o.capC)}` +
    `<linearGradient id="${id}s" gradientUnits="userSpaceOnUse" x1="${n2(-hw)}" y1="0" x2="${n2(hw)}" y2="0"><stop offset="0" stop-color="#000000" stop-opacity="0.4"/><stop offset="0.4" stop-color="#000000" stop-opacity="0"/><stop offset="0.75" stop-color="#ffffff" stop-opacity="0.12"/><stop offset="1" stop-color="#000000" stop-opacity="0.35"/></linearGradient></defs>` +
    `<rect x="${n2(-o.capW / 2)}" y="${n2(L - 0.6)}" width="${n2(o.capW)}" height="${n2(o.cap)}" rx="${n2(o.capW * 0.18)}" fill="url(#${id}c)"/>` +
    `<path d="${shape}" fill="url(#${id}g)"/><path d="${shape}" fill="url(#${id}gx)"/><path d="${shape}" fill="url(#${id}s)"/>`
  )
}

/** 面霜罐：圆鼓鼓的罐身 + 半圆的盖子，正面一个紫色圆徽章（x / y = 左上角） */
function jarU(id: string, x: number, y: number, w: number, h: number, body: string[], lid: string[]): string {
  const X = (v: number): string => n2(x + v * w)
  const Y = (v: number): string => n2(y + v * h)
  return (
    `<defs><linearGradient id="${id}b" gradientUnits="userSpaceOnUse" x1="${X(0)}" y1="0" x2="${X(1)}" y2="0">${stops(body)}</linearGradient>` +
    `<linearGradient id="${id}l" gradientUnits="userSpaceOnUse" x1="${X(0)}" y1="0" x2="${X(1)}" y2="0">${stops(lid)}</linearGradient></defs>` +
    `<path d="M${X(0.03)} ${Y(0.47)}H${X(0.97)}C${X(0.99)} ${Y(0.84)} ${X(0.84)} ${Y(1)} ${X(0.5)} ${Y(1)}C${X(0.16)} ${Y(1)} ${X(0.01)} ${Y(0.84)} ${X(0.03)} ${Y(0.47)}Z" fill="url(#${id}b)"/>` +
    `<path d="M${X(0.02)} ${Y(0.47)}C${X(0.02)} ${Y(0.06)} ${X(0.98)} ${Y(0.06)} ${X(0.98)} ${Y(0.47)}Z" fill="url(#${id}l)"/>` +
    `<path d="M${X(0.02)} ${Y(0.445)}H${X(0.98)}V${Y(0.5)}H${X(0.02)}Z" fill="#ffffff" opacity="0.4"/>` +
    strokeEl(`M${X(0.16)} ${Y(0.3)}C${X(0.24)} ${Y(0.17)} ${X(0.4)} ${Y(0.13)} ${X(0.52)} ${Y(0.13)}`, '#ffffff', w * 0.035, 0.6) +
    `<circle cx="${X(0.5)}" cy="${Y(0.69)}" r="${n2(w * 0.1)}" fill="#3e2a5e" stroke="#d6b45a" stroke-width="${n2(w * 0.016)}"/>` +
    `<circle cx="${X(0.5)}" cy="${Y(0.69)}" r="${n2(w * 0.045)}" fill="none" stroke="#d6b45a" stroke-width="${n2(w * 0.012)}"/>` +
    strokeEl(`M${X(0.37)} ${Y(0.86)}H${X(0.63)}M${X(0.41)} ${Y(0.91)}H${X(0.59)}`, '#ffffff', w * 0.012, 0.65) +
    strokeEl(`M${X(0.1)} ${Y(0.56)}C${X(0.1)} ${Y(0.74)} ${X(0.16)} ${Y(0.86)} ${X(0.26)} ${Y(0.92)}`, '#ffffff', w * 0.04, 0.4)
  )
}

// ---------------------------------------------------------------------------
// 01 15 分钟：浅灰底左右两张人脸（左素颜、右妆后，都往后梳着发髻）；右上一个白色秒表（白圈黑边、顶上的按钮、几道刻度），
// 黑色粗字「15 分钟」压在秒表右半边（白描边）；中下一支白色黑描边的粗弯箭头从左脸指到右脸
// ---------------------------------------------------------------------------

function bareFaceSvg(): string {
  return (
    wallU('wa', 0, 47, '#d1d0ce', '#c3c2c0') +
    womanU({
      id: 'pa',
      cx: 22.5,
      top: 3,
      chin: 47,
      rot: 4,
      turn: -9,
      glam: 0,
      skin: ['#f3d6ca', '#dca898'],
      iris: '#7896aa',
      lip: '#d69c94',
      bun: [34, 22],
      earring: true,
      cloth: '#2a2a2c',
      sw: 100,
      sy: 112,
      freckles: true
    })
  )
}

function glamFaceSvg(): string {
  return (
    wallU('wb', 47, 53, '#d0cfcd', '#c5c4c2') +
    womanU({
      id: 'pb',
      cx: 64,
      top: 2,
      chin: 48,
      rot: 5,
      turn: -8,
      glam: 1,
      skin: ['#f5d0b8', '#cc8f6e'],
      iris: '#7896aa',
      lip: '#c8705e',
      bun: [36, 26],
      earring: true,
      cloth: '#2a2a2c',
      sw: 100,
      sy: 112
    })
  )
}

const fifteenMin: CoverPresetDef = {
  id: 'cv-za01',
  name: '15 分钟',
  style: '素颜 vs 妆后 · 秒表图标 · 白色描边箭头',
  tags: ['beauty', 'vs', 'wide'],
  wide: true,
  build: (b) => {
    const c: Pt = [78.6, 13]
    const ticks = `M${c[0]} 5.4V7.4M71 ${c[1]}H73M${c[0]} 18.6V20.6`
    const box = { fill: '#ffffff', stroke: '#111111', sw: 0.5, r: 0.5 }
    return makeSpec(b, {
      bg: '#c9c8c6',
      layers: [
        uCell(b, '照片 1（素颜）', { x: 0, y: 0, w: 47, h: WIDE }, bareFaceSvg()),
        uCell(b, '照片 2（妆后）', { x: 47, y: 0, w: 53, h: WIDE }, glamFaceSvg()),
        rect(b, { name: '秒表按钮（左）', x: 69.4, y: 4.6, w: 3.8, h: 2.3, rot: -42, ...box }),
        rect(b, { name: '秒表按钮（右）', x: 84.2, y: 4.6, w: 3.8, h: 2.3, rot: 42, ...box }),
        rect(b, { name: '秒表柄', x: 77.4, y: 1.4, w: 2.4, h: 3.6, ...box }),
        rect(b, { name: '秒表顶', x: 75.6, y: -0.4, w: 6, h: 2.6, ...box }),
        fullPath(b, circleD(c[0], c[1], 8.2), { name: '秒表圈（黑边）', stroke: '#111111', sw: 3.4 }),
        fullPath(b, ticks, { name: '刻度（黑边）', stroke: '#111111', sw: 1.6 }),
        fullPath(b, circleD(c[0], c[1], 8.2), { name: '秒表圈', stroke: '#ffffff', sw: 2.2 }),
        fullPath(b, ticks, { name: '刻度', stroke: '#ffffff', sw: 0.75 }),
        text(b, '15', { name: '数字', x: 79.6, y: 13.4, size: 10, fitW: 11.4, weight: 900, color: '#111111', stroke: '#ffffff', sw: 0.9 }),
        text(b, '分钟', { name: '单位', x: 85.4, y: 14.6, pin: 'left', size: 6, fitW: 12.6, weight: 900, color: '#111111', stroke: '#ffffff', sw: 0.8 }),
        outlined(b, '白色箭头', 'M31.6 48C38 48.6 46 47 54 41.8M44.2 39.6L54.2 41.8L46.4 51.2', 2.3, 1.4)
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 02 买这个，别买那个：虚化的店铺照片当底（左上一块斜黑白条纹招牌、右边一整面竖条纹墙），中间托着下巴的抠图女生（粉衬衫）；
// 左组：薄荷绿面霜罐 + 淡紫睫毛膏（白边），上面绿色手绘对勾圈；右组：淡紫面霜罐 + 米白睫毛膏（白边），上面红色叉圈；
// 两组旁边各一支黑色手绘小弯箭头和几道短线；左下黑色超粗斜体两行字（白描边），第二行开头下面一道黑色下划线（白边）
// ---------------------------------------------------------------------------

function storeSvg(): string {
  return (
    `<defs><filter id="sb" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="0.7"/></filter>` +
    `<pattern id="sd" width="3.2" height="3.2" patternUnits="userSpaceOnUse" patternTransform="rotate(24)"><rect width="3.2" height="3.2" fill="#f4f4f4"/><rect width="1.6" height="3.2" fill="#1e1e20"/></pattern>` +
    `<pattern id="sv" width="3" height="3" patternUnits="userSpaceOnUse"><rect width="3" height="3" fill="#f2f2f2"/><rect width="1.5" height="3" fill="#202022"/></pattern>` +
    `${vgrad('sw', -10, 70, '#ededed', '#d9d9d9')}</defs>` +
    `<rect x="-1" y="-80" width="102" height="220" fill="url(#sw)"/>` +
    `<g filter="url(#sb)">` +
    `<path d="M-2 -80H36L31 10Q14 12.6 -2 11.6Z" fill="url(#sd)"/>` +
    `<rect x="80" y="17" width="22" height="123" fill="url(#sv)"/><rect x="76" y="13.6" width="26" height="3.4" fill="#2a2a2c"/>` +
    `<rect x="-2" y="40" width="14" height="100" fill="url(#sv)"/><rect x="-2" y="43.4" width="14" height="5.2" fill="#1a1a1c"/>` +
    `<rect x="62" y="28" width="15" height="26" fill="#8e8e94" opacity="0.32"/><rect x="18" y="16" width="10" height="22" fill="#a0a0a6" opacity="0.25"/>` +
    `<ellipse cx="52" cy="-2" rx="30" ry="10" fill="#ffffff" opacity="0.6"/>` +
    `</g>`
  )
}

function chinRestSvg(): string {
  const skin = '#f2d0bc'
  return (
    womanU({
      id: 'pc',
      cx: 52.5,
      top: -1,
      chin: 36.5,
      rot: 3,
      turn: 3,
      look: 0.8,
      glam: 0.7,
      skin: [skin, '#d29a7e'],
      iris: '#7a94a4',
      lip: '#d0867c',
      bun: [6, -9],
      earring: true,
      wear: 'collar',
      cloth: '#f7bfd6',
      sw: 78,
      sy: 122
    }) +
    handU({
      x: 52.4,
      y: 42.4,
      s: 0.64,
      rot: -78,
      flip: true,
      skin,
      edge: '#c99078',
      fingers: [0.8, 0.5, 0.44, 0.36],
      spread: 3,
      thumb: [-20, 0.3],
      arm: 10,
      armRot: 88,
      sleeve: '#f7bfd6',
      nail: '#f4bccc'
    })
  )
}

const buyThis: CoverPresetDef = {
  id: 'cv-za02',
  name: '买这个，别买那个',
  style: '店铺底图 · 白边抠图产品 · 手绘对勾叉',
  tags: ['beauty', 'vs', 'wide'],
  wide: true,
  build: (b) => {
    const white: CellOpt = { edge: '#ffffff', ew: 0.9, shadow: 0.6 }
    const jar1: BoxOpt = { x: 1, y: 11.5, w: 22.5, h: 22.5 }
    const masc1: BoxOpt = { x: 20.5, y: 3, w: 14, h: 33 }
    const jar2: BoxOpt = { x: 65.5, y: 18.6, w: 22, h: 22.4 }
    const masc2: BoxOpt = { x: 84, y: 9.6, w: 15, h: 35 }
    const heavy = { italic: true, weight: 900, color: '#111111', stroke: '#ffffff', sw: 0.9 }
    return makeSpec(b, {
      bg: '#e2e2e2',
      photo: boardArt(b, storeSvg()),
      layers: [
        uCell(b, '人像（换图后点「抠图」）', { x: 26, y: 0, w: 56, y2: WIDE }, chinRestSvg()),
        uCell(b, '产品 1（换图后点「抠图」）', jar1, jarU('j1', 2, 12.6, 19.8, 20.2, ['#dcf6ea', '#a8e2cc', '#76c4a8'], ['#cdf1e2', '#96d9bf', '#68bc9e']), white),
        uCell(
          b,
          '产品 2（换图后点「抠图」）',
          masc1,
          mascaraU('m1', [31, 4.6], 12, { w: 6.6, len: 21.6, brush: 8, body: ['#b8a2e4', '#dccdf6', '#a68ed8'] }),
          white
        ),
        uCell(b, '产品 3（换图后点「抠图」）', jar2, jarU('j2', 66.5, 19.6, 20, 20.4, ['#ebe2fa', '#c2b0ea', '#9a84d2'], ['#ddd0f6', '#b2a0e4', '#8e78c8']), white),
        uCell(
          b,
          '产品 4（换图后点「抠图」）',
          masc2,
          mascaraU('m2', [94.4, 11.2], 13, { w: 6.4, len: 23, brush: 8.4, body: ['#ddd0b8', '#f6eedd', '#d2c4aa'], band: '#2a2624' }),
          white
        ),
        fullPath(b, 'M23.8 3.6C21.6 1.4 17 1.2 14.6 3.6C12.4 5.8 12.6 9.6 15 11.4C17.6 13.2 22 12.8 24 10.2C25.4 8.2 25 5.4 23 3.4', {
          name: '对勾圈（白边）',
          stroke: '#ffffff',
          sw: 1.4
        }),
        fullPath(b, 'M15.8 7.2L18.6 10L23.6 3.8', { name: '对勾（白边）', stroke: '#ffffff', sw: 2.3 }),
        fullPath(b, 'M23.8 3.6C21.6 1.4 17 1.2 14.6 3.6C12.4 5.8 12.6 9.6 15 11.4C17.6 13.2 22 12.8 24 10.2C25.4 8.2 25 5.4 23 3.4', {
          name: '对勾圈',
          stroke: '#2bab4a',
          sw: 0.75
        }),
        fullPath(b, 'M15.8 7.2L18.6 10L23.6 3.8', { name: '对勾', stroke: '#2bab4a', sw: 1.5 }),
        fullPath(b, 'M81.6 5C79.6 2.6 75 2.4 72.6 4.6C70.4 6.8 70.6 11 73.2 12.8C76 14.6 80.4 14 82.2 11.4C83.6 9.2 83 6.2 81 4.4', {
          name: '叉圈（白边）',
          stroke: '#ffffff',
          sw: 1.4
        }),
        fullPath(b, 'M81.6 5C79.6 2.6 75 2.4 72.6 4.6C70.4 6.8 70.6 11 73.2 12.8C76 14.6 80.4 14 82.2 11.4C83.6 9.2 83 6.2 81 4.4', {
          name: '叉圈',
          stroke: '#e3242b',
          sw: 0.75
        }),
        fullPath(b, 'M74.6 5.6L80.2 11.6M80.6 5.4L74.8 11.8', { name: '叉', stroke: '#e3242b', sw: 1.35 }),
        ink(b, '小箭头（左）', `M11.6 8.4C8.2 9.2 6.2 11.8 6 16.6${headD([5.9, 17], [6, 15.2], 1.7, 38)}`),
        ink(b, '小箭头（右）', `M71.6 11.2C69 12 67.6 14.6 68 19.2${headD([68.1, 19.6], [67.9, 17.8], 1.7, 38)}`),
        ink(b, '短线（左）', 'M33.4 13.4L35.6 12.2M33.8 16.4L36.4 16.6M33.2 19.4L35.2 20.8'),
        ink(b, '短线（右）', 'M64.6 21L62.4 19.8M63.8 23.6L61.4 23.8M64.4 26.2L62.4 27.4'),
        text(b, '买这个，', { name: '主标题（上）', x: 1.2, y: 42.4, pin: 'left', size: 9.6, fitW: 42, ...heavy }),
        text(b, '别买那个', { name: '主标题（下）', x: 5.6, y: 50.2, pin: 'left', size: 9.6, fitW: 38, ...heavy }),
        rect(b, { name: '下划线', x: 5.4, y: 54.5, w: 10.4, h: 1.2, rot: -1.5, r: 0.3, fill: '#111111', stroke: '#ffffff', sw: 0.5 })
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 03 最终入选的是它们：暖米色室内照片底，女生（马尾垂在左肩后、露肩米白毛衣、笑）双手捧着一个打开的棕色化妆包：
// 立起来的盖子里一排排笔（中间一道白色松紧带），下面的包身里一排小瓶小管；左边三个抠图大特写：黄绿盖子的闪粉唇釉、
// 古铜闪粉眉笔、黑管豆沙色口红；右上白色斜体粗字黑描边，一支白色黑描边手绘箭头从字下面弯下来指向包里
// ---------------------------------------------------------------------------

const PENCILS: Array<[number, number, number, string]> = [
  [12.4, 59.2, 85.6, '#5a3226'], [13.8, 58.6, 86.2, '#1e1a1c'], [15.2, 59.4, 85.4, '#7a2a36'],
  [19.8, 60, 85.8, '#4a2c22'], [21.2, 58.8, 86.4, '#c8784c'], [22.6, 59.6, 85.2, '#222024'],
  [26.8, 59, 85.6, '#d6d84a'], [28.2, 60, 84.6, '#efe2c8'],
  [31.6, 59.4, 85.8, '#9ab0d0'], [33, 58.8, 85.4, '#e8a4b4'], [34.4, 59.8, 84.8, '#b8d8b0']
]

/** 包里那一排小瓶小管：x、宽、顶、颜色 */
const MINIS: Array<[number, number, number, string]> = [
  [57, 2.2, 38.8, '#e8b4b0'], [59.6, 1.8, 40.2, '#f4f2ee'], [61.8, 3.4, 39.4, '#f6f4f0'], [65.6, 2.4, 37, '#d8b498'], [68.4, 1.6, 39.4, '#e4a4a8'],
  [70.4, 2.2, 38.2, '#e0b8a6'], [73, 2, 39.8, '#c88a78'], [75.4, 2.6, 37.8, '#e6c2b0'], [78.4, 1.8, 39, '#d49c94'], [80.6, 2.4, 37.4, '#c48a6a'],
  [83.4, 2, 39.2, '#ecc8c0'], [85.8, 2.6, 38.4, '#d8a08c'], [88.6, 1.4, 40, '#f0e8de']
]

function bagSvg(): string {
  const pencils = PENCILS.map(
    ([y, x0, x1, c]) =>
      `<rect x="${x0}" y="${n2(y - 0.5)}" width="${n2(x1 - x0)}" height="1" rx="0.4" fill="${c}"/>` +
      `<path d="M${x1} ${n2(y - 0.5)}L${n2(x1 + 1.4)} ${y}L${x1} ${n2(y + 0.5)}Z" fill="#e8c8a0"/><rect x="${x0}" y="${n2(y - 0.5)}" width="1.6" height="1" fill="#000000" opacity="0.25"/>`
  ).join('')
  const minis = MINIS.map(
    ([x, w, top, c]) => `<rect x="${x}" y="${top}" width="${w}" height="${n2(45 - top)}" rx="0.4" fill="${c}"/><rect x="${x}" y="${top}" width="${w}" height="1.2" rx="0.3" fill="#000000" opacity="0.14"/>`
  ).join('')
  return (
    `<defs>${vgrad('bgf', 44, 70, '#634030', '#3e281c')}${vgrad('bgl', 8, 38, '#5a3a2c', '#46301f')}</defs>` +
    // 盖子：深棕外框 → 米白内衬 → 一排排笔 → 中间的松紧带
    `<rect x="55" y="8" width="35.6" height="29.6" rx="3.2" fill="url(#bgl)"/>` +
    `<rect x="56.4" y="9.4" width="32.8" height="27" rx="2.2" fill="#efe7da"/>` +
    `<rect x="56.9" y="9.9" width="31.8" height="26" rx="1.8" fill="none" stroke="#d8cbb6" stroke-width="0.2"/>` +
    pencils +
    `<rect x="73.2" y="9.4" width="3.6" height="27" fill="#f8f4ec" stroke="#dcd0bc" stroke-width="0.15"/>` +
    // 包身：内衬 → 小瓶小管 → 两边的侧壁 → 前片 → 皮扣
    `<rect x="55.6" y="36.6" width="35" height="9" fill="#ece2d2"/>` +
    minis +
    `<rect x="54.6" y="36.4" width="1.8" height="9" fill="#5e3e2e"/><rect x="89.6" y="36.4" width="1.8" height="9" fill="#5e3e2e"/>` +
    `<path d="M54.6 44.6H91.4V90H54.6Z" fill="url(#bgf)"/>` +
    `<path d="M54.6 44.6H91.4" stroke="#7a5a44" stroke-width="0.3" stroke-dasharray="0.6 0.4"/>` +
    `<rect x="70.4" y="50.4" width="5.4" height="4.4" rx="0.6" fill="#36241a"/><rect x="70.9" y="50.9" width="4.4" height="3.4" rx="0.4" fill="none" stroke="#5a4030" stroke-width="0.15" stroke-dasharray="0.4 0.3"/>`
  )
}

function makeupBagRoomSvg(): string {
  const skin = '#f0cdb6'
  const hand = { skin, edge: '#c99278', nail: '#f6dcd6', sleeve: '#ede5d9' }
  return (
    `<defs>${vgrad('rw', -20, 70, '#f2e9dd', '#dccab4')}<radialGradient id="rl" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#ffffff" stop-opacity="0.8"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></radialGradient>` +
    `<filter id="rbl" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="1.4"/></filter></defs>` +
    `<rect x="-1" y="-80" width="102" height="220" fill="url(#rw)"/>` +
    `<ellipse cx="14" cy="6" rx="26" ry="20" fill="url(#rl)"/>` +
    `<g filter="url(#rbl)" opacity="0.55"><rect x="44" y="16" width="9" height="20" rx="1" fill="#c9b49c"/><rect x="88" y="34" width="14" height="40" rx="3" fill="#e6dacb"/><ellipse cx="96" cy="8" rx="6" ry="9" fill="#cdb89e"/></g>` +
    womanU({
      id: 'pd',
      cx: 37.5,
      top: 0,
      chin: 28.5,
      turn: -2,
      glam: 0.6,
      skin: [skin, '#cf9474'],
      iris: '#6e5a4a',
      lip: '#c97a70',
      mouth: 'smile',
      pony: -1,
      earring: true,
      wear: 'knit',
      cloth: '#ede5d9',
      sw: 96,
      sy: 114,
      neckline: 20
    }) +
    `<path d="M30.6 32Q37.5 41 45 32" fill="none" stroke="#d9bc7c" stroke-width="0.16"/>` +
    bagSvg() +
    handU({ ...hand, x: 96.6, y: 28.4, s: 1, rot: -96, fingers: [0.62, 0.68, 0.64, 0.52], spread: 5, thumb: [-70, 0.45], arm: 10 }) +
    handU({ ...hand, x: 61.4, y: 56, s: 0.95, rot: 8, fingers: [0.52, 0.58, 0.54, 0.42], thumb: [-60, 0.45], arm: 10 })
  )
}

const madeTheCut: CoverPresetDef = {
  id: 'cv-za03',
  name: '最终入选的是它们！',
  style: '室内照片 · 抠图产品大特写 · 白色描边字',
  tags: ['beauty', 'warm', 'wide'],
  wide: true,
  build: (b) =>
    makeSpec(b, {
      bg: '#e8dccd',
      photo: boardArt(b, makeupBagRoomSvg()),
      layers: [
        uCell(
          b,
          '产品 1（换图后点「抠图」）',
          { x: 0, y: 0, w: 24.5, h: 17 },
          wandU('g1', [22.6, 13.6], 121, {
            w: 9.6,
            head: 19,
            cap: 16,
            capW: 9.8,
            capC: ['#a8b012', '#eef25a', '#c8d02a', '#8e9610'],
            glit: ['#c4a878', '#f8ecd0', '#7a5c3a']
          })
        ),
        uCell(
          b,
          '产品 2（换图后点「抠图」）',
          { x: 0, y: 18, w: 25.5, h: 12.5 },
          wandU('g2', [24.8, 21.4], 77, {
            w: 6.6,
            head: 19,
            cap: 14,
            capW: 3.4,
            capC: ['#1e1612', '#5a463a', '#1e1612'],
            glit: ['#9a5a36', '#eebc90', '#5a3018'],
            spool: true
          })
        ),
        uCell(
          b,
          '产品 3（换图后点「抠图」）',
          { x: 0, y: 29.5, w: 20, y2: WIDE },
          lipstickU('l3', [12.8, 30.6], 22, {
            w: 10.4,
            bl: 9.5,
            tl: 34,
            bullet: ['#6a3242', '#a85e70', '#7a3a4a'],
            tube: ['#0c0c0e', '#3c3c42', '#101012'],
            ring: ['#18181a', '#56565c', '#18181a']
          })
        ),
        text(b, '最终入选的是它们！', { name: '主标题', x: 73.6, y: 4.6, size: 5.6, fitW: 51, italic: true, weight: 900, color: '#ffffff', stroke: '#111111', sw: 0.7 }),
        outlined(b, '白色箭头', 'M56.4 7.8C56 13 58 18.6 63.2 22.2M58.6 22.8L63.8 22.4L63.8 17.6', 1.2, 1.1)
      ]
    })
}

// ---------------------------------------------------------------------------
// 04 一整天都不掉：浅灰白底的面部大特写照片（往后梳的黑发垂在左肩后，一只手拿着唇线笔描嘴角）；
// 四周五个抠图产品：左上黑管玫瑰金腮红棒、左下透明方盒里的玫红气垫、右上黑管淡粉口红棒（后面一个粉色盖子）、
// 右中粉色唇釉笔（棕色海绵头）、底部一团粉色散粉 + 白粉扑；左下白底黑描边胶囊里黑色斜体粗字，黑色小箭头指着嘴唇
// ---------------------------------------------------------------------------

function lipLinerFaceSvg(): string {
  const skin = '#f2d0bc'
  return (
    `<defs>${vgrad('fw', -20, 70, '#eff1f6', '#e0e2ea')}${hgrad('pp', 2.6, ['#9c5644', '#d8988a', '#a86252'])}</defs>` +
    `<rect x="-1" y="-80" width="102" height="220" fill="url(#fw)"/>` +
    womanU({
      id: 'pe',
      cx: 51,
      top: -11,
      chin: 40,
      rot: -3,
      turn: 4,
      glam: 0.7,
      skin: [skin, '#cf957a'],
      iris: '#8aa0b0',
      lip: '#de8c76',
      pony: -1,
      wear: 'bare',
      sw: 110,
      sy: 136
    }) +
    axis([60.8, 33.2], -57, `<path d="M0 0L-1.2 2.8H1.2Z" fill="#7a3e30"/><path d="M-1.2 2.8L-1.3 4.4H1.3L1.2 2.8Z" fill="#ecccb0"/><rect x="-1.3" y="4.4" width="2.6" height="36" fill="url(#pp)"/>`) +
    handU({ x: 84.4, y: 48.4, s: 0.9, rot: -60, skin, edge: '#c99078', fingers: [0.55, 0.5, 0.42, 0.34], spread: 5, thumb: [-50, 0.6], arm: 16, nail: '#f6d0c8' })
  )
}

function clearCompactSvg(): string {
  return (
    `<defs><radialGradient id="cpk" cx="0.42" cy="0.4" r="0.62"><stop offset="0" stop-color="#f660aa"/><stop offset="1" stop-color="#c0186c"/></radialGradient></defs>` +
    `<rect x="1.4" y="19.4" width="19.4" height="12.6" rx="1.2" fill="#f3f4f8" stroke="#c6c8d2" stroke-width="0.3"/>` +
    `<rect x="2.6" y="20.6" width="17" height="10.2" rx="0.6" fill="#e6e8ee" opacity="0.8"/>` +
    `<rect x="0.6" y="30.6" width="21" height="23.4" rx="1.6" fill="#f8f9fb" stroke="#b8bac6" stroke-width="0.35"/>` +
    `<rect x="2.2" y="32.2" width="17.8" height="20.2" rx="0.8" fill="#eceef3" stroke="#d4d6de" stroke-width="0.2"/>` +
    `<circle cx="11.1" cy="42.3" r="8.4" fill="url(#cpk)"/>` +
    strokeEl('M6 40C8 36 13 35.6 15.6 38.6C17.6 41 16 45 12.6 45.4C10 45.6 8.6 43.6 9.6 41.8M7.4 46.6C10 49 14.6 48.6 16.6 45.8', '#f8b4d4', 0.75, 0.9) +
    strokeEl('M5.2 44C4.6 41 5.6 37.6 8.4 35.6M14 36.2C16.6 37 18 40 17.4 43', '#ecc4a8', 0.9, 0.85) +
    `<circle cx="11.1" cy="42.3" r="8.4" fill="none" stroke="#a8105a" stroke-width="0.3" stroke-opacity="0.5"/>` +
    strokeEl('M2.4 33.2V51.4M3 21V30', '#ffffff', 0.6, 0.95)
  )
}

function powderSvg(): string {
  return (
    `<defs><pattern id="pwd" width="0.8" height="0.8" patternUnits="userSpaceOnUse"><rect width="0.8" height="0.8" fill="#e2b8ca"/><circle cx="0.2" cy="0.3" r="0.15" fill="#f4dae6"/><circle cx="0.6" cy="0.62" r="0.12" fill="#c494aa"/></pattern>` +
    `<pattern id="puf" width="0.7" height="0.7" patternUnits="userSpaceOnUse"><rect width="0.7" height="0.7" fill="#f6f2f4"/><circle cx="0.35" cy="0.35" r="0.14" fill="#e4dee2"/></pattern></defs>` +
    `<path d="M52.8 62C52.8 54 56.6 50.2 61.6 50.2C66.6 50.2 70.4 54 70.4 62Z" fill="url(#puf)"/>` +
    `<path d="M55.2 52.6C57 47 59.4 42 61.6 40.6C63.6 39.8 65 42 66.2 45C67.2 47.6 67.8 50.2 68.2 52.6C64 53.8 59 53.8 55.2 52.6Z" fill="url(#pwd)"/>` +
    strokeEl('M61.2 41.6C60 44.6 59 48 58.8 51.6', '#ffffff', 0.5, 0.35)
  )
}

const allDay: CoverPresetDef = {
  id: 'cv-za04',
  name: '一整天都不掉！',
  style: '面部特写底图 · 五个抠图产品 · 胶囊字',
  tags: ['beauty', 'wide'],
  wide: true,
  build: (b) =>
    makeSpec(b, {
      bg: '#e8e9f0',
      photo: boardArt(b, lipLinerFaceSvg()),
      layers: [
        uCell(
          b,
          '产品 1（换图后点「抠图」）',
          { x: 0, y: 0, w: 24, h: 27.5 },
          lipstickU('b1', [19.4, 25], 150, {
            w: 14.4,
            bl: 15,
            tl: 30,
            bullet: ['#8a4234', '#c87a68', '#eab0a0', '#9a5242'],
            tube: ['#08080a', '#3c3c42', '#0c0c0e'],
            glit: ['#b06a5a', '#f6d2c4', '#7a3a2e']
          })
        ),
        uCell(b, '产品 2（换图后点「抠图」）', { x: 0, y: 18.5, w: 22.5, h: 36.5 }, clearCompactSvg(), { shadow: 0.5 }),
        uCell(
          b,
          '产品 3（换图后点「抠图」）',
          { x: 69, y: 0, w: 31, h: 20 },
          `<rect x="80" y="-2.6" width="13.4" height="5.8" rx="1.4" fill="#e6a2b4" transform="rotate(-12 86.7 0.3)"/>` +
          lipstickU('t3', [71.6, 14.2], -122, {
            w: 10.2,
            bl: 7.8,
            tl: 34,
            bullet: ['#e2aeb0', '#fde4e2', '#f4cccc', '#d8a2a6'],
            tube: ['#08080a', '#3c3c42', '#0a0a0c']
          })
        ),
        uCell(
          b,
          '产品 4（换图后点「抠图」）',
          { x: 70, y: 19.5, w: 30, h: 19 },
          `<defs>${hgrad('lpt', 6.6, ['#e47e9e', '#fcc8d8', '#e8869e'])}<radialGradient id="lpb" cx="0.38" cy="0.36" r="0.6"><stop offset="0" stop-color="#b8684c"/><stop offset="1" stop-color="#6a3020"/></radialGradient></defs>` +
          axis(
            [72.6, 23.2],
            -69,
            `<circle cx="0" cy="1.9" r="1.9" fill="url(#lpb)"/><rect x="-0.6" y="3.4" width="1.2" height="3" fill="#5a2a1e"/>` +
            `<path d="M-2.2 6.2H2.2L3.3 9.2H-3.3Z" fill="#f4bccc"/><rect x="-3.3" y="9.2" width="6.6" height="34" rx="0.8" fill="url(#lpt)"/>` +
            `<rect x="-3.3" y="17" width="6.6" height="12" fill="#d24c7a" opacity="0.55"/>`
          )
        ),
        uCell(b, '产品 5（换图后点「抠图」）', { x: 52, y: 39, w: 19.5, y2: WIDE }, powderSvg()),
        text(b, '一整天都不掉！', {
          name: '胶囊字',
          x: 37.4,
          y: 50.2,
          size: 3.4,
          fitW: 23.4,
          italic: true,
          weight: 900,
          color: '#111111',
          bg: '#ffffff',
          pad: 1.1,
          r: 3.4,
          bgStroke: '#111111',
          bgSw: 0.35
        }),
        ink(b, '小箭头', `M76.6 25.6C74.6 26.4 72.6 28.2 71.1 30.4${headD([70.8, 30.9], [71.5, 29.7], 1.6, 40)}`, 0.42)
      ]
    })
}

// ---------------------------------------------------------------------------
// 05 30 天之后的变化：浅灰白底；左边三行黑色超粗斜体大字（「30」特别大，最后一行珊瑚粉），第一行下面一道珊瑚色笔刷；
// 右边的抠图女生（黑色吊带，一根手指抵着脸颊）举着一张抠图白色面罩（眼洞、鼻子、嘴的开口，两边两道弧线）；
// 左下两张白边圆形对比小图（毛孔泛红 → 光滑），中间黑色小弯箭头，下面「第 1 天 / 第 30 天」白底小字；右上手写黑字 + 小箭头
// ---------------------------------------------------------------------------

function maskHolderSvg(): string {
  const skin = '#f3d4c4'
  const hand = { skin, edge: '#c99484', nail: '#f8e4e0' }
  return (
    womanU({
      id: 'pf',
      cx: 47.5,
      top: -1,
      chin: 35.4,
      rot: 3,
      turn: -4,
      glam: 0.45,
      skin: [skin, '#d6a08a'],
      iris: '#7c96a8',
      lip: '#d48a84',
      mouth: 'open',
      bun: [10, -8],
      wear: 'tank',
      cloth: '#141414',
      sw: 96,
      sy: 128
    }) +
    handU({ ...hand, x: 58.2, y: 45.4, s: 0.72, rot: -6, fingers: [1.55, 0.22, 0.2, 0.18], spread: 3, thumb: [-30, 0.35], arm: 16 }) +
    handU({ ...hand, x: 92.6, y: 47, s: 0.8, rot: -20, fingers: [0.55, 0.6, 0.55, 0.45], thumb: [-60, 0.4], arm: 18 })
  )
}

function maskSvg(): string {
  const gray = '#bcb5b8'
  return (
    `<defs><radialGradient id="mk" gradientUnits="userSpaceOnUse" cx="0" cy="-2" r="25"><stop offset="0" stop-color="#ffffff"/><stop offset="0.72" stop-color="#fdf7f7"/><stop offset="1" stop-color="#f4d6da"/></radialGradient></defs>` +
    `<g transform="translate(77 33) rotate(8)">` +
    `<path d="M-15 -14C-15 -19.5 -10 -20.5 0 -20.5C10 -20.5 15 -19.5 15 -14L15.6 4C15.4 13 9 20.4 0 20.4C-9 20.4 -15.4 13 -15.6 4Z" fill="url(#mk)" stroke="#f0ccd2" stroke-width="0.4"/>` +
    pathEl('M-11.2 -5.2C-9.6 -7.6 -4.6 -7.8 -2.6 -5.6C-3.6 -3.2 -9.4 -2.8 -11.2 -5.2ZM11.2 -5.2C9.6 -7.6 4.6 -7.8 2.6 -5.6C3.6 -3.2 9.4 -2.8 11.2 -5.2Z', gray) +
    strokeEl('M-2.6 0.2L-2.4 6.4Q-2.2 7.4 -1.2 7.2H1.2Q2.2 7.4 2.4 6.4L2.6 0.2', gray, 0.9) +
    pathEl('M-5.2 11.2Q0 13.6 5.2 11.2Q0 12.8 -5.2 11.2Z', gray) +
    strokeEl('M-5.2 11.2Q0 13.6 5.2 11.2', gray, 0.7) +
    strokeEl('M-12.4 -13C-14.6 -4 -14.4 6 -11 14M12.4 -13C14.6 -4 14.4 6 11 14', '#3a3436', 0.55) +
    `<circle cx="-3.6" cy="16.4" r="0.6" fill="none" stroke="#8a8486" stroke-width="0.15"/>` +
    strokeEl('M-2.6 16.4H3.6', '#8a8486', 0.3) +
    `</g>`
  )
}

/** 第 1 天：泛红、毛孔明显的皮肤特写（左下角一道鼻翼） */
function skinBeforeSvg(): string {
  const r = rand(27)
  let dots = ''
  for (let i = 0; i < 70; i += 1) {
    const x = 1 + r() * 18
    const y = 34 + r() * 18
    dots += `<circle cx="${n2(x)}" cy="${n2(y)}" r="${n2(0.12 + r() * 0.24)}" fill="${r() < 0.6 ? '#c0584e' : '#9a5a4c'}" opacity="${n2(0.35 + r() * 0.4)}"/>`
  }
  return (
    `<defs><radialGradient id="s1" cx="0.6" cy="0.4" r="0.8"><stop offset="0" stop-color="#eec0ac"/><stop offset="1" stop-color="#d89c86"/></radialGradient></defs>` +
    `<rect x="-1" y="30" width="23" height="26" fill="url(#s1)"/>` +
    `<ellipse cx="9" cy="41" rx="7" ry="5" fill="#e48a80" opacity="0.25"/>` +
    dots +
    strokeEl('M0.4 41.6C2.8 41.4 4.8 42.6 5.4 44.6C5.8 46.2 4.6 47.4 2.4 47.6', '#a8604e', 0.6, 0.6) +
    pathEl('M-1 41.4C2.6 41.4 4.8 43 5.2 44.8C5.4 46.6 3.6 47.8 -1 47.8Z', '#c8826e', 0.5)
  )
}

/** 第 30 天：光滑的皮肤特写 */
function skinAfterSvg(): string {
  return (
    `<defs><radialGradient id="s2" cx="0.45" cy="0.4" r="0.75"><stop offset="0" stop-color="#fae6da"/><stop offset="1" stop-color="#ecc6b2"/></radialGradient></defs>` +
    `<rect x="18" y="30" width="23" height="26" fill="url(#s2)"/>` +
    `<ellipse cx="26" cy="39" rx="5" ry="3" fill="#ffffff" opacity="0.35"/>`
  )
}

const thirtyDays: CoverPresetDef = {
  id: 'cv-za05',
  name: '30 天之后的变化…',
  style: '超粗斜体大字 · 抠图人像 + 面罩 · 圆形对比图',
  tags: ['beauty', 'vs', 'wide'],
  wide: true,
  build: (b) => {
    const heavy = { italic: true, weight: 900, color: '#161616' }
    const coral = '#ea8a90'
    const round: CellOpt = { circle: true, stroke: '#ffffff', sw: 0.7, shadow: 0.8 }
    const tag = { italic: true, weight: 900, color: '#111111', bg: '#ffffff', pad: 0.5, r: 0.2 }
    return makeSpec(b, {
      bg: '#eeedef',
      layers: [
        full(b, { name: '底色', fill: '#f4f3f5', fill2: '#e4e3e6', radial: true }),
        uCell(b, '人像（换图后点「抠图」）', { x: 27, y: 0, w: 73, y2: WIDE }, maskHolderSvg()),
        uCell(b, '产品（换图后点「抠图」）', { x: 59.5, y: 11, w: 35, h: 44 }, maskSvg(), { shadow: 0.8 }),
        brush(b, { name: '笔刷下划线', x: 2.2, y: 16, w: 28.5, h: 2.8, fill: coral, rot: -1.5, seed: 3 }),
        text(b, '30', { name: '大字（30）', x: 1.6, y: 9.4, pin: 'left', size: 18, fitW: 23.4, ...heavy }),
        text(b, '天', { name: '大字（天）', x: 25.8, y: 12.6, pin: 'left', size: 6.4, ...heavy }),
        text(b, '之后', { name: '大字（之后）', x: 1.6, y: 22.6, pin: 'left', size: 11.5, fitW: 24.5, ...heavy }),
        text(b, '的变化…', { name: '大字（的变化）', x: 1.6, y: 31, pin: 'left', size: 7.2, fitW: 29, ...heavy, color: coral }),
        uCell(b, '照片 1（第 1 天）', { x: 0.4, y: 34.2, w: 19.2, h: 19.2 }, skinBeforeSvg(), round),
        uCell(b, '照片 2（第 30 天）', { x: 19.2, y: 33.6, w: 19.2, h: 19.2 }, skinAfterSvg(), round),
        ink(b, '弯箭头', 'M13.6 48.6C15.2 46.4 17.4 45.2 19.8 45.4', 0.75),
        fullPath(b, 'M21.8 45.6L18.8 43.5L19.2 47.5Z', { name: '弯箭头（箭尖）', fill: '#151515' }),
        text(b, '第 1 天', { name: '小字（第 1 天）', x: 6.6, y: 53.9, size: 2.3, fitW: 7, ...tag }),
        text(b, '第 30 天', { name: '小字（第 30 天）', x: 27.4, y: 53.9, size: 2.3, fitW: 8.6, ...tag }),
        text(b, '红光\n面罩', { name: '手写标注', x: 88.6, y: 7.2, size: 2.8, lh: 1.05, font: 'marker', weight: 400, color: '#1a1a1a', rot: -14 }),
        ink(b, '手写小箭头', `M95.4 6.8C96.6 8.8 96.4 11.2 94.8 13.2${headD([94.6, 13.4], [95.2, 12.5], 1.3, 40)}`, 0.32)
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 06 完全不是我想的那样：白底；中间抠图女生大特写（黑色长发披下来、张着嘴），右手从右边举着一罐粉色喷雾（喷雾是抠图产品，
// 手压在罐子上）；左上一支斜着的金管豆沙色口红、左边一支棕色粉底棒、右上一支睫毛膏刷头（都是抠图产品）；
// 中下白色斜体粗字黑描边两行，一支白色黑描边箭头从字的右边指向喷雾
// ---------------------------------------------------------------------------

function surprisedSvg(): string {
  const skin = '#f2d2bf'
  return (
    womanU({
      id: 'pg',
      cx: 44.5,
      top: -4.4,
      chin: 40.6,
      rot: 2,
      turn: -4,
      glam: 0.8,
      skin: [skin, '#cc9474'],
      iris: '#8c8a66',
      lip: '#c88a84',
      mouth: 'open',
      long: 50,
      strands: true,
      wear: 'bare',
      sw: 92,
      sy: 128
    }) +
    handU({
      x: 82.6,
      y: 22.6,
      s: 1,
      rot: -72,
      flip: true,
      skin,
      edge: '#c99078',
      fingers: [0.62, 0.6, 0.54, 0.42],
      spread: 4,
      thumb: [-30, 0.3],
      arm: 32,
      armRot: 52,
      nail: '#f4d8d0'
    })
  )
}

function sprayU(): string {
  return axis(
    [74.2, 13.2],
    -13,
    `<defs>${hgrad('spb', 7.6, ['#b0607a', '#f2bccb', '#f8d8e0', '#c87a8e', '#a45670'])}${hgrad('spg', 5.8, ['#8a6022', '#f2d084', '#b8862e', '#7a5418'])}</defs>` +
    `<rect x="-1.5" y="0" width="3" height="2.2" rx="0.5" fill="#f4f0ec"/><rect x="-1.1" y="2" width="2.2" height="1.4" fill="#c89a48"/>` +
    `<path d="M-2.9 6.6C-2.9 4 -1.8 3.3 0 3.3C1.8 3.3 2.9 4 2.9 6.6Z" fill="url(#spg)"/>` +
    `<path d="M-3.8 6.4H3.8V35.6Q0 36.6 -3.8 35.6Z" fill="url(#spb)"/><rect x="-3.8" y="6.2" width="7.6" height="1" fill="#e8b0be"/>`
  )
}

function foundationSvg(): string {
  return (
    `<defs><linearGradient id="fs" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#4a2210"/><stop offset="0.3" stop-color="#8a4a22"/><stop offset="0.55" stop-color="#a65c2c"/><stop offset="1" stop-color="#3e1c0c"/></linearGradient>` +
    `<linearGradient id="fp" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#a0643c"/><stop offset="0.45" stop-color="#d49a6a"/><stop offset="1" stop-color="#8a5030"/></linearGradient></defs>` +
    `<path d="M6.6 31V27.4C6.6 25.6 10 24.8 15 24.8C20 24.8 23.4 25.6 23.4 27.4V31Z" fill="url(#fp)"/>` +
    `<rect x="4.6" y="30.4" width="20.8" height="42" rx="2.4" fill="url(#fs)"/>` +
    `<rect x="4.6" y="30.4" width="20.8" height="2" rx="1" fill="#c07a4a" opacity="0.6"/>` +
    strokeEl('M8 34V70', '#ffffff', 1.6, 0.18)
  )
}

function spoolieSvg(): string {
  let spikes = ''
  for (let i = 0; i < 26; i += 1) {
    const x = 64.6 + i * 0.88
    const up = 1.3 + (2.3 * i) / 25 + (i % 2) * 0.5
    const dn = 1.2 + (2.1 * i) / 25 + ((i + 1) % 2) * 0.5
    spikes += `M${n2(x - 0.42)} 4.7L${n2(x)} ${n2(4.7 - up)}L${n2(x + 0.42)} 4.7ZM${n2(x - 0.42)} 6.5L${n2(x + 0.1)} ${n2(6.5 + dn)}L${n2(x + 0.42)} 6.5Z`
  }
  return (
    `<defs>${vgrad('wd', 4.4, 6.8, '#4a403a', '#141210')}</defs><g transform="rotate(-4 80 5.6)">` +
    `<rect x="87" y="4.5" width="16" height="2.2" fill="url(#wd)"/><rect x="86.6" y="4.2" width="1.6" height="2.8" fill="#c8a060"/>` +
    `<rect x="64" y="4.6" width="23.2" height="2" rx="0.8" fill="#4a3226"/><path d="${spikes}" fill="#6e4c3a"/></g>`
  )
}

const notExpected: CoverPresetDef = {
  id: 'cv-za06',
  name: '完全不是我想的那样…',
  style: '白底 · 抠图人像 + 飞出来的化妆品 · 描边斜体字',
  tags: ['beauty', 'wide'],
  wide: true,
  build: (b) => {
    const heavy = { italic: true, weight: 900, color: '#ffffff', stroke: '#111111', sw: 0.8 }
    return makeSpec(b, {
      bg: '#f3f3f5',
      layers: [
        full(b, { name: '底色', fill: '#f8f8fa', fill2: '#e8e8ec', radial: true }),
        uCell(b, '产品 1（换图后点「抠图」）', { x: 70, y: 11.5, w: 16, h: 38 }, sprayU()),
        uCell(b, '人像（换图后点「抠图」）', { x: 18, y: 0, w: 82, y2: WIDE }, surprisedSvg()),
        uCell(
          b,
          '产品 2（换图后点「抠图」）',
          { x: 0, y: 0, w: 29, h: 20.5 },
          lipstickU('l6', [27.6, 15.4], 124, {
            w: 15,
            bl: 16.5,
            tl: 28,
            bullet: ['#94485a', '#d48c9c', '#a65468'],
            tube: ['#c89a5a', '#f6dca8', '#d8b070', '#a87a3a'],
            ring: ['#b08442', '#f0d494', '#9a7030'],
            slant: true
          })
        ),
        uCell(b, '产品 3（换图后点「抠图」）', { x: 3, y: 24, w: 23.5, y2: WIDE }, foundationSvg()),
        uCell(b, '产品 4（换图后点「抠图」）', { x: 62, y: 0, w: 38, h: 12.5 }, spoolieSvg()),
        text(b, '完全不是', { name: '主标题（上）', x: 48.6, y: 44.6, size: 6, fitW: 24, ...heavy }),
        text(b, '我想的那样…', { name: '主标题（下）', x: 49.4, y: 50.8, size: 5.6, fitW: 33, ...heavy }),
        outlined(b, '白色箭头', 'M64.6 46L74.2 38.6M69.2 37.6L75 38L74.4 43.6', 1.3, 1.1)
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 07 五星眼影盘：白底；中间抠图女生（歪头、张嘴，黑色长发、黑 T 恤），左手食指指着右手托着的一叠眼影盘（抠图产品：
// 金色小圆盒、深灰、两层白色）；左右两个白底黑描边大圆（圆形照片格：左边圆格子的六色眼影盘、右边九宫格眼影盘），
// 各用一道黑线（白边）连到手里那叠；底部五颗黄色星星（黑描边）
// ---------------------------------------------------------------------------

function paletteHolderSvg(): string {
  const skin = '#f2d0bc'
  const hand = { skin, edge: '#c99078', nail: '#f2dad2' }
  return (
    womanU({
      id: 'ph',
      cx: 49,
      top: -2,
      chin: 33.5,
      rot: 9,
      turn: -6,
      glam: 0.7,
      skin: [skin, '#cf9878'],
      iris: '#7a6a5a',
      lip: '#cf8a7c',
      mouth: 'open',
      long: 40,
      earring: true,
      cloth: '#161616',
      sw: 110,
      sy: 124
    }) +
    handU({ ...hand, x: 34.6, y: 49.4, s: 0.78, rot: 48, fingers: [1.05, 0.22, 0.2, 0.18], spread: 3, thumb: [-35, 0.45], arm: 16 }) +
    handU({ ...hand, x: 66.6, y: 43, s: 0.8, rot: -25, fingers: [0.5, 0.52, 0.48, 0.4], spread: 6, thumb: [-75, 0.55], arm: 22 })
  )
}

function paletteStackSvg(): string {
  const slab = (x: number, y: number, w: number, h: number, top: string, side: string): string =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="0.7" fill="${side}"/><rect x="${x}" y="${y}" width="${w}" height="${n2(h * 0.55)}" rx="0.6" fill="${top}"/>`
  return (
    `<defs><linearGradient id="gd" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#a8761e"/><stop offset="0.45" stop-color="#f4d67e"/><stop offset="1" stop-color="#9a6a18"/></linearGradient></defs>` +
    `<g transform="rotate(-6 55 42)">` +
    slab(42.6, 44.2, 24.4, 4, '#f7f7f9', '#d4d4da') +
    slab(43.4, 40.6, 22.6, 3.8, '#eeeef2', '#c6c6ce') +
    slab(45.6, 37.4, 17.4, 3.4, '#5c5c64', '#2a2a30') +
    strokeEl('M46.4 39.6H62.2', '#9a9aa4', 0.25, 0.8) +
    `<rect x="51.4" y="33.6" width="9" height="4.2" rx="0.8" fill="url(#gd)"/>` +
    strokeEl('M52 35.6H59.8M52 36.6H59.8', '#8a5a14', 0.18, 0.6) +
    `</g>`
  )
}

function roundPaletteSvg(): string {
  const pans: Array<[number, number, string]> = [
    [9.8, 16.6, '#f2ebe7'], [17, 16.6, '#c99a8e'], [24.2, 16.6, '#b98a80'],
    [9.8, 23.8, '#9a7c80'], [17, 23.8, '#6c4232'], [24.2, 23.8, '#3e3a48']
  ]
  return (
    `<rect x="-1" y="-1" width="37" height="37" fill="#ffffff"/>` +
    `<rect x="5.2" y="3.6" width="23.6" height="7.4" rx="0.8" fill="#f6f2ee" stroke="#d8d2cc" stroke-width="0.25"/>` +
    `<path d="M14 7A3 3 0 0 1 20 7Z" fill="#b48a7c"/><path d="M21.2 7A3 3 0 0 1 27.2 7Z" fill="#9a6e66"/>` +
    `<rect x="4.4" y="10" width="25.4" height="20" rx="1.4" fill="#f8f6f3" stroke="#d4cec8" stroke-width="0.3"/>` +
    pans.map(([x, y, c]) => `<circle cx="${x}" cy="${y}" r="2.9" fill="${c}"/><circle cx="${x}" cy="${y}" r="2.9" fill="none" stroke="#000000" stroke-opacity="0.12" stroke-width="0.25"/>`).join('')
  )
}

function squarePaletteSvg(): string {
  const shades = ['#f6f4f0', '#dcc6a6', '#d6a4a6', '#8e6c74', '#7c4c44', '#7e7880', '#4c1e28', '#9c7078', '#18171b']
  return (
    `<rect x="65" y="0" width="35" height="36" fill="#ffffff"/>` +
    `<rect x="71" y="5.6" width="22.4" height="2.8" rx="0.4" fill="#e2e2e8" stroke="#c4c4cc" stroke-width="0.2"/>` +
    `<rect x="70.8" y="8" width="22.8" height="22.4" rx="0.8" fill="#f4f4f7" stroke="#c4c4cc" stroke-width="0.3"/>` +
    shades.map((c, i) => `<rect x="${n2(72.9 + (i % 3) * 6.4)}" y="${n2(10.1 + Math.floor(i / 3) * 6.4)}" width="5.8" height="5.8" rx="0.3" fill="${c}"/>`).join('')
  )
}

const fiveStar: CoverPresetDef = {
  id: 'cv-za07',
  name: '五星眼影盘',
  style: '白底 · 圆形特写引线 · 五颗星',
  tags: ['beauty', 'wide'],
  wide: true,
  build: (b) => {
    const ring: CellOpt = { circle: true, stroke: '#111111', sw: 0.35 }
    const stars = [30.6, 38.6, 46.6, 54.6, 62.6].map((x) => starD(x, 51.4, 4.2)).join('')
    const link = (x1: number, y1: number, x2: number, y2: number, k: number): CoverShapeLayer[] => [
      line(b, { name: `引线 ${k}（白边）`, x1, y1, x2, y2, color: '#ffffff', sw: 1 }),
      line(b, { name: `引线 ${k}`, x1, y1, x2, y2, color: '#111111', sw: 0.45 })
    ]
    return makeSpec(b, {
      bg: '#f1f1f3',
      layers: [
        full(b, { name: '底色', fill: '#f6f6f8', fill2: '#e6e6ea', radial: true }),
        uCell(b, '人像（换图后点「抠图」）', { x: 12, y: 0, w: 76, y2: WIDE }, paletteHolderSvg()),
        uCell(b, '产品（换图后点「抠图」）', { x: 40, y: 31.5, w: 29, h: 19 }, paletteStackSvg(), { shadow: 0.5 }),
        link(29.4, 27.4, 46.6, 39.4, 1),
        link(70, 28.6, 62.6, 34.6, 2),
        uCell(b, '照片 1（左圆）', { x: 1, y: 1, w: 33, h: 33 }, roundPaletteSvg(), ring),
        uCell(b, '照片 2（右圆）', { x: 66, y: 1.5, w: 32.5, h: 32.5 }, squarePaletteSvg(), ring),
        fullPath(b, stars, { name: '五颗星', fill: '#fcc433', stroke: '#151515', sw: 0.45 })
      ]
    })
  }
}

export const SHEET27: CoverPresetDef[] = [fifteenMin, buyThis, madeTheCut, allDay, thirtyDays, notExpected, fiveStar]
