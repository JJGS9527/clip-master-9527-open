/**
 * 封面预设 · 第五批 · 美妆小红书笔记七款（照 3:4 排，ref = NOTE；9:16 中间拉开），参考「排版参考1/封面」截图
 * 030626 / 030644 / 030706 / 030720 / 030734 / 030831 / 030842：
 * 01 美妆歹物 避雷！（030626）：房间虚化照片底，中间白边抠图女生（嘟嘴、举着化妆品），左上三个白边抠图化妆品（气垫、白色气垫、粉饼），
 *    右边一支抠图笔；右上黄橙渐变「风大」黑描边、额头边红色生气符号；中下淡黄手写粗字黑描边「美妆歹物」，右下红色超粗「避雷！」白描边 + 投影（略斜）；
 * 02 Makeup（030644）：满版浅灰底人像大特写（长发、蓝色开衫），左下白色毛笔草书大字 Makeup + 一行白色中文小字；
 * 03 韩妆速成（030706）：满版人像，右边竖排粉色手写大字（白色粗描边），左下竖排白色小字「15 分钟」，胸前一颗粉色小爱心；
 * 04 万能上镜妆（030720）：草地户外人像，底部白色超粗字黑描边 + 黑色立体投影，上面一行小一点的「40min无剪辑」；
 * 05 新手刚需化妆品（030734）：室内人像，前排五个抠图化妆品（粉底液、妆前乳、精华瓶、腮红、眼影盘），
 *    右边粉色发光描边的手写字「新手」「刚需」「化妆品」错落排，左上 / 右边两道粉色手绘曲线；
 * 06 妆教（030831）：人像大特写（刘海），左下白色宋体超大「妆」「教」上下错开，中间粉色小字「10min」「超详细版」；
 * 07 世俗美女主妆（030842）：咖啡店人像（双手捧杯），右下一张小一点的抠图大头（同一个人的第二张）；
 *    右中玫红粗字黑描边 + 白色外描边「世俗美」，下面黄色胶囊底「女主妆」，左下绿色对勾放大镜图标 + 白色手写粗字黑描边 + 粉橙小字。
 *
 * 截图自带的点赞数、时长角标不做；02 的韩文小字换成中文。
 * 抠图格（名字带「抠图」的格子）换完图点「抠图」：「人像」按人像抠（01 的女生、07 右下的大头），「产品」按主体抠（01 的四件、05 的五件）。
 * 其余款的人都在满版底图里（模板填空第一格「底图」换成自己的照片）。
 *
 * 占位插画照 sheet27 的路子：按参考卡单位画的 SVG 片段（坐标就是参考上量出来的 x / y）。
 * 满版底图在 9:16 里像真照片一样等比铺满（放大 4/3、左右各裁一截），锚点 c 的字和照片上下对得上；
 * 01 的抠图女生格上边贴顶、下边贴底，9:16 里头照参考的位置、身子往下多画一截。
 * 女生都是 sheet27 的画法（womanU），这里加了嘟嘴、空气刘海、披在脸边的长发（mane）、开衫 / 荷叶边针织衫，横向可以收窄（narrow）。
 */
import { svgUrl } from './art'
import { boardPx, makeSpec, NOTE, path, photo, rect, slotPx, text, type Board, type BoxOpt, type CoverPresetDef } from './kit'
import type { CellOpt } from './batch5'
import type { CoverImageLayer } from '../coverDraw'

const n2 = (v: number): string => String(Math.round(v * 100) / 100)
const r3 = (v: number): number => Math.round(v * 1000) / 1000

type Pt = [number, number]

// ---------------------------------------------------------------------------
// 占位插画：按参考卡单位画的 SVG 片段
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

/** 格子在 9:16 里拉长时，参考卡那一截放在格子的哪头（top = 贴顶，多出来的往下长） */
type Align = 'top' | 'bottom' | 'mid'

/** 按参考卡单位画的片段放进格子：按格子宽等比放大，竖直方向照 align 对齐 */
function units(box: BoxOpt, svg: string, align: Align): Frag {
  return (W, H) => {
    const k = W / box.w
    const rest = H - boxH(box) * k
    const ty = align === 'bottom' ? rest : align === 'mid' ? rest / 2 : 0
    return `<g transform="translate(0 ${n2(ty)}) scale(${r3(k)}) translate(${n2(-box.x)} ${n2(-box.y)})">${svg}</g>`
  }
}

/** 一格（照片格或抠图格，看名字）：占位插画是按参考卡单位画的 SVG 片段 */
function uCell(b: Board, name: string, box: BoxOpt, svg: string, o: CellOpt = {}, align: Align = 'top'): CoverImageLayer {
  return photo(b, art([units(box, svg, align)], ...slotPx(b, box)), { name, ...box, ...o })
}

/**
 * 满版底图：按参考卡单位画（宽 100、高 NOTE）。像真照片铺满一样：9:16 等比放大到铺满高度、左右按 fx 裁掉一截；
 * 版面比参考矮（4:3 / 16:9）时照版面元素一样按高缩小、左右居中，两边露出来的墙接着画
 */
function photoArt(b: Board, svg: string, fx = 0.5): string {
  const [W, H] = boardPx(b)
  const frag: Frag = () => {
    const k = b.s < 1 ? H / NOTE : Math.max(W / 100, H / NOTE)
    const tx = b.s < 1 ? (W - 100 * k) / 2 : (W - 100 * k) * fx
    const ty = (H - NOTE * k) / 2
    return `<g transform="translate(${n2(tx)} ${n2(ty)}) scale(${r3(k)})">${svg}</g>`
  }
  return art([frag], W, H)
}

/** 几个颜色均匀排开的渐变色标 */
const stops = (colors: string[]): string =>
  colors.map((c, i) => `<stop offset="${n2(i / Math.max(1, colors.length - 1))}" stop-color="${c}"/>`).join('')

/** 竖直方向的线性渐变（参考卡单位，从 y1 到 y2） */
const vgrad = (id: string, y1: number, y2: number, colors: string[]): string =>
  `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="${y1}" x2="0" y2="${y2}">${stops(colors)}</linearGradient>`

/** 横向的金属 / 塑料反光（局部 x 从 x1 到 x2） */
const hgrad = (id: string, x1: number, x2: number, colors: string[]): string =>
  `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${n2(x1)}" y1="0" x2="${n2(x2)}" y2="0">${stops(colors)}</linearGradient>`

/** 虚化（照片背景的景深） */
const blurDef = (id: string, sd: number): string => `<filter id="${id}" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="${sd}"/></filter>`

const pathEl = (d: string, fill: string, op = 1): string => `<path d="${d}" fill="${fill}"${op < 1 ? ` opacity="${n2(op)}"` : ''}/>`
const strokeEl = (d: string, c: string, w: number, op = 1): string =>
  `<path d="${d}" fill="none" stroke="${c}" stroke-width="${n2(w)}" stroke-linecap="round" stroke-linejoin="round"${op < 1 ? ` stroke-opacity="${n2(op)}"` : ''}/>`

/** 顺着一根轴画的长条单品：tip = 头所在的点，deg = 头朝哪边（度，0 = 朝上、顺时针），身子顺着局部 +y 往后 */
const axis = (tip: Pt, deg: number, inner: string): string => `<g transform="translate(${n2(tip[0])} ${n2(tip[1])}) rotate(${n2(deg)})">${inner}</g>`

/** 一串点连成的圆滑曲线（Catmull-Rom 换成三次贝塞尔）：closed = 首尾相连成一块 */
function smoothD(pts: Pt[], closed = true): string {
  const n = pts.length
  const at = (i: number): Pt => (closed ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))]) as Pt
  const first = at(0)
  let d = `M${n2(first[0])} ${n2(first[1])}`
  const segs = closed ? n : n - 1
  for (let i = 0; i < segs; i += 1) {
    const p0 = at(i - 1)
    const p1 = at(i)
    const p2 = at(i + 1)
    const p3 = at(i + 2)
    d +=
      `C${n2(p1[0] + (p2[0] - p0[0]) / 6)} ${n2(p1[1] + (p2[1] - p0[1]) / 6)} ` +
      `${n2(p2[0] - (p3[0] - p1[0]) / 6)} ${n2(p2[1] - (p3[1] - p1[1]) / 6)} ${n2(p2[0])} ${n2(p2[1])}`
  }
  return closed ? `${d}Z` : d
}

/** 圆（路径） */
const circleD = (cx: number, cy: number, r: number): string =>
  `M${n2(cx - r)} ${n2(cy)}A${n2(r)} ${n2(r)} 0 1 1 ${n2(cx + r)} ${n2(cy)}A${n2(r)} ${n2(r)} 0 1 1 ${n2(cx - r)} ${n2(cy)}Z`

// ---------------------------------------------------------------------------
// 女生（照 sheet27 的 womanU；局部坐标：头顶 0、下巴 100，脸的中线 x 0；按 top / chin 放到参考卡上）
// ---------------------------------------------------------------------------

type Wear = 'tee' | 'knit' | 'bare' | 'cardigan'

type Woman = {
  /** 渐变 / 裁剪的 id 前缀（同一张图里别重名） */
  id: string
  /** 脸的中线、头顶、下巴（参考卡单位） */
  cx: number
  top: number
  chin: number
  /** 横向收窄（整个人一起，默认 1）：参考里的脸比这套画法窄 */
  narrow?: number
  /** 歪头（度，顺时针：头顶往右） */
  rot?: number
  /** 五官往哪边偏（局部单位，负 = 脸朝画面左边转） */
  turn?: number
  /** 眼珠往哪边看（-1..1） */
  look?: number
  /** 肤色：亮、暗 */
  skin?: [string, string]
  hair?: string
  /** 头发的高光色 */
  hairHi?: string
  iris?: string
  /** 妆感 0（素颜）..1（全妆：眼影、上挑眼线、腮红、高光） */
  glam?: number
  lip?: string
  mouth?: 'closed' | 'open' | 'smile' | 'pout'
  /** 长发披在身后：发梢那一截的半宽（局部单位） */
  long?: number
  /** 披在脸两边、垂到胸前的长发：w = 往外鼓多少，len = 发梢的高，wave = 波浪，tuckL / tuckR = 那一边别到耳后（内沿往外让） */
  mane?: { w: number; wR?: number; len: number; wave?: number; tuckL?: number; tuckR?: number }
  /** 蓬松的头顶：头发往上、往两边多鼓出来多少（局部单位） */
  puff?: number
  /** 空气刘海 */
  bangs?: boolean
  /** 眼睛放大（默认 1） */
  eyeK?: number
  /** 耳环颜色 */
  earring?: string
  wear?: Wear
  cloth?: string
  /** 肩膀半宽、肩线高（局部单位） */
  sw?: number
  sy?: number
  /** 露肩针织衫的领口比肩线低多少（局部单位） */
  neckline?: number
  /** 领口一圈荷叶边（颜色） */
  ruffle?: string
}

/** 脸边长发的外沿往外鼓多少（0..1）：太阳穴往下慢慢鼓出来，到胸口就是 w */
const maneF = (y: number): number => Math.min(1, Math.max(0, (y - 44) / 70))

/**
 * 披在脸边的长发（局部坐标，side = -1 左 / 1 右）：从中分线顺着太阳穴、脸边垂到 len，外沿往外鼓 w；
 * wave = 波浪（内外沿错开着弯），tuck = 内沿往外让多少（别到耳后、露出耳朵），puff = 头顶的蓬松（外沿上头跟着鼓）
 */
function maneD(side: -1 | 1, w: number, len: number, wave: number, tuck: number, puff: number): string {
  const inner: Pt[] = [
    [0, 16.5],
    [12, 18.4],
    [23.5 + tuck * 0.4, 25],
    [31 + tuck * 0.8, 37],
    [34.5 + tuck, 52],
    [34 + tuck, 70],
    [31 + tuck * 0.7, 92],
    [28.5 + tuck * 0.3, 116]
  ]
  for (let y = 136, k = 0; y < len - 14; y += 20, k += 1) inner.push([28 + (y - 116) * 0.08 + (k % 2 ? wave * 0.7 : -wave * 0.5), y])
  // 短发（发梢在下巴上面）：内沿只走到发梢上面一截
  while (inner.length > 3 && (inner[inner.length - 1] as Pt)[1] > len - 10) inner.pop()
  const tip: Pt = [33 + tuck * 0.5 + w * 0.6, len]
  const outer: Pt[] = []
  for (let y = len - 12, k = 0; y > 54; y -= 18, k += 1) {
    const f = maneF(y)
    outer.push([41 + puff * (1 - f) + w * f * (y > len - 40 ? 0.9 : 1) + (y > 62 ? (k % 2 ? wave : -wave) : 0), y])
  }
  outer.push([41.5 + puff, 40], [39 + puff, 20 - puff * 0.3], [29 + puff * 0.7, 5 - puff * 0.7], [15 + puff * 0.3, -1.4 - puff * 0.95], [0, -2.6 - puff])
  const pts = [...inner, tip, ...outer].map(([x, y]): Pt => [x * side, y])
  return smoothD(pts)
}

/** 脸边长发上的几道发丝高光（开口的曲线，跟着波浪弯） */
function maneHiD(side: -1 | 1, w: number, len: number, wave: number, tuck: number): string {
  let d = ''
  for (const q of [0.3, 0.62, 0.86]) {
    const pts: Pt[] = []
    for (let y = 34, k = 0; y < len - 22; y += 18, k += 1) {
      const inner = 31 + tuck * 0.6
      const outer = 41 + w * maneF(y)
      pts.push([side * (inner + (outer - inner) * q + (y > 62 ? (k % 2 ? wave : -wave) * 0.8 : 0)), y])
    }
    if (pts.length > 1) d += smoothD(pts, false)
  }
  return d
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
  const hairFill = `url(#${id}h)`
  const defs =
    `<radialGradient id="${id}s" gradientUnits="userSpaceOnUse" cx="${n2(t * 0.6 - 4)}" cy="50" r="52"><stop offset="0" stop-color="${sk1}"/><stop offset="0.58" stop-color="${sk1}"/><stop offset="1" stop-color="${sk2}"/></radialGradient>` +
    `<linearGradient id="${id}b" gradientUnits="userSpaceOnUse" x1="0" y1="${sy}" x2="0" y2="${sy + 150}"><stop offset="0" stop-color="${sk1}"/><stop offset="1" stop-color="${sk2}"/></linearGradient>` +
    `<linearGradient id="${id}n" gradientUnits="userSpaceOnUse" x1="0" y1="80" x2="0" y2="${sy}"><stop offset="0" stop-color="${sk2}"/><stop offset="1" stop-color="${sk1}"/></linearGradient>` +
    `<linearGradient id="${id}h" gradientUnits="userSpaceOnUse" x1="-30" y1="-4" x2="24" y2="70"><stop offset="0" stop-color="${o.hairHi ?? '#5c4c44'}"/><stop offset="0.36" stop-color="${hair}"/><stop offset="1" stop-color="${hair}"/></linearGradient>`

  // —— 身子（不跟着歪头）：身后的长发 → 肩膀 → 脖子 → 衣服 ——
  let back = ''
  if (o.long) {
    const lw = o.long
    back += pathEl(`M-40 40C-50 86 ${-lw} ${sy - 12} ${-lw} 420L${lw} 420C${lw} ${sy - 12} 50 86 40 40Z`, hair)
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
  } else if (wear === 'cardigan') {
    // V 领开衫：罗纹领边 + 门襟 + 一排扣子
    let ribs = ''
    for (let x = -sw; x <= sw; x += 5) ribs += `M${n2(x)} ${sy + 30}V420`
    clothes =
      pathEl(
        `M${-sw - 1} 420L${-sw - 1} ${sy + 42}C${-sw} ${sy + 14} ${n2(-sw * 0.6)} ${sy + 5} -24 ${sy + 1}L0 ${sy + 72}L24 ${sy + 1}C${n2(sw * 0.6)} ${sy + 5} ${sw} ${sy + 14} ${sw + 1} ${sy + 42}L${sw + 1} 420Z`,
        cloth
      ) +
      strokeEl(ribs, '#000000', 1.6, 0.06) +
      strokeEl(`M-24 ${sy + 1}L0 ${sy + 72}L24 ${sy + 1}`, '#000000', 5, 0.14) +
      strokeEl(`M0 ${sy + 72}V420`, '#000000', 1.4, 0.2) +
      [86, 112, 138].map((dy) => `<circle cx="5" cy="${sy + dy}" r="3" fill="${cloth}" stroke="#000000" stroke-opacity="0.3" stroke-width="0.9"/>`).join('')
  } else if (wear === 'knit') {
    const kn = o.neckline ?? 22
    let ribs = ''
    for (let x = -sw; x <= sw; x += 6.5) ribs += `M${n2(x)} ${sy + kn + 14}V420`
    const x0 = -sw - 4
    const x1 = sw + 4
    const ey = sy + kn + 10
    const cy = sy + kn - 10
    const edge = `M${x0} ${ey}Q0 ${cy} ${x1} ${ey}`
    clothes = pathEl(`${edge}L${x1} 420L${x0} 420Z`, cloth) + strokeEl(ribs, '#000000', 2.4, 0.07) + strokeEl(edge, '#000000', 3.4, 0.07)
    if (o.ruffle) {
      // 荷叶边：沿着领口两排鼓起来的小半圆
      const at = (tt: number, dy: number): Pt => [(1 - tt) * (1 - tt) * x0 + tt * tt * x1, (1 - tt) * (1 - tt) * ey + 2 * (1 - tt) * tt * cy + tt * tt * ey + dy]
      const n = 11
      const rx = (x1 - x0) / n / 1.5
      let frill = ''
      for (const [row, dy] of [[1, 12], [0, 2]] as Array<[number, number]>) {
        for (let i = 0; i <= n; i += 1) {
          const [x, y] = at((i + row * 0.5) / n, dy)
          frill += `<ellipse cx="${n2(x)}" cy="${n2(y)}" rx="${n2(rx)}" ry="7.5" fill="${o.ruffle}" stroke="#b08a8a" stroke-opacity="0.35" stroke-width="0.9"/>`
        }
      }
      clothes += frill
    }
  }

  // —— 头（跟着歪头）：蓬松的头顶 → 后脑 → 耳朵 → 脸 → 腮红 → 发际线 → 眉眼鼻嘴 → 耳环 → 刘海 → 脸边的长发 ——
  const puff = o.puff ?? 0
  let head = puff ? `<ellipse cx="0" cy="${n2(44 - puff * 0.5)}" rx="${n2(38.5 + puff)}" ry="${n2(46 + puff * 0.5)}" fill="${hairFill}"/>` : ''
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
    head += `<clipPath id="${id}f"><path d="${faceD}"/></clipPath><g clip-path="url(#${id}f)">${strokeEl(faceD, sk2, 9, 0.45 * glam)}</g>`
    head += `<ellipse cx="${n2(fx(-21))}" cy="61" rx="7" ry="2.6" fill="#ffffff" opacity="${n2(0.2 * glam)}"/><ellipse cx="${n2(fx(21))}" cy="61" rx="7" ry="2.6" fill="#ffffff" opacity="${n2(0.2 * glam)}"/>`
  }
  const blush = n2(0.1 + glam * 0.16)
  head += `<ellipse cx="${n2(fx(-21))}" cy="67" rx="9.5" ry="6" fill="#ee8a8a" opacity="${blush}"/><ellipse cx="${n2(fx(21))}" cy="67" rx="9.5" ry="6" fill="#ee8a8a" opacity="${blush}"/>`
  head += pathEl(
    'M-38.5 47C-42 12 -22 -2 0 -2C22 -2 42 12 38.5 47C37 38 33 30 26 25C18 19.5 8 18.5 0 19C-8 18.5 -18 19.5 -26 25C-33 30 -37 38 -38.5 47Z',
    hairFill
  )
  if (!o.mane && !o.bangs) head += strokeEl('M-26 22C-22 10 -12 4 -2 2M26 22C22 10 12 4 2 2M-33 34C-31 22 -24 13 -14 8M33 34C31 22 24 13 14 8', '#6e5c54', 0.8, 0.4)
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
    if (glam > 0.2) s += `<ellipse cx="${n2(cx + side * 0.8)}" cy="${cy - 4}" rx="${n2(w * 1.12)}" ry="3.9" fill="#c07a6c" opacity="${n2(glam * 0.42)}"/>`
    s += strokeEl(`M${n2(ix + side * 1)} ${cy - 3.6}Q${n2(cx)} ${cy - 9.2} ${n2(ox - side * 0.6)} ${cy - 4.2}`, '#8a5a4a', 0.8, 0.45)
    s += `<clipPath id="${cid}"><path d="${shape}"/></clipPath><path d="${shape}" fill="#f6f0ec"/>`
    s +=
      `<g clip-path="url(#${cid})"><circle cx="${n2(px)}" cy="${cy - 0.6}" r="3.9" fill="${o.iris ?? '#6e8aa0'}"/>` +
      `<circle cx="${n2(px)}" cy="${cy - 0.6}" r="3.7" fill="none" stroke="#24282e" stroke-width="0.6" stroke-opacity="0.55"/>` +
      `<circle cx="${n2(px)}" cy="${cy - 0.6}" r="1.7" fill="#121010"/><circle cx="${n2(px + 1.2)}" cy="${cy - 2}" r="0.75" fill="#ffffff"/></g>`
    s += strokeEl(`M${n2(ix)} ${cy + 0.2}Q${n2(cx)} ${cy - 6.1} ${n2(ox + side * 0.4)} ${cy - 0.9}`, '#1c1212', 1.1 + glam * 0.9)
    if (glam > 0.6) s += pathEl(`M${n2(ox - side * 2.2)} ${cy - 2.6}L${n2(ox + side * 4.4)} ${cy - 3.8}L${n2(ox + side * 0.2)} ${cy - 0.3}Z`, '#1c1212')
    s += strokeEl(`M${n2(ix + side * 1.2)} ${cy + 0.8}Q${n2(cx)} ${cy + 4.8} ${n2(ox)} ${cy - 0.2}`, '#8a5a4a', 0.6, 0.45)
    const e = o.eyeK ?? 1
    return e === 1 ? s : `<g transform="translate(${n2(cx)} ${cy}) scale(${e}) translate(${n2(-cx)} ${-cy})">${s}</g>`
  }
  head += eye(-1, kL) + eye(1, kR)
  // 鼻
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
  } else if (mouth === 'pout') {
    // 嘟嘴：嘴唇收窄、往前鼓，下唇下面一道阴影
    head +=
      `<ellipse cx="${X(0)}" cy="92.4" rx="6.4" ry="1.8" fill="${sk2}" opacity="0.55"/>` +
      pathEl(`M${X(-8.4)} 83.4Q${X(-5)} 78.2 ${X(0)} 80Q${X(5)} 78.2 ${X(8.4)} 83.4Q${X(0)} 84.6 ${X(-8.4)} 83.4Z`, lip) +
      pathEl(`M${X(-8.4)} 83.4Q${X(0)} 84.6 ${X(8.4)} 83.4Q${X(7.6)} 90.8 ${X(0)} 91.2Q${X(-7.6)} 90.8 ${X(-8.4)} 83.4Z`, lip) +
      strokeEl(`M${X(-8)} 83.4Q${X(0)} 85.4 ${X(8)} 83.4`, lipLine, 0.8, 0.65)
  } else {
    head +=
      pathEl(`M${X(-12)} 83Q${X(-6)} 78 ${X(0)} 80Q${X(6)} 78 ${X(12)} 83Q${X(6)} 84 ${X(0)} 84Q${X(-6)} 84 ${X(-12)} 83Z`, lip) +
      pathEl(`M${X(-12)} 83Q${X(-6)} 84 ${X(0)} 84Q${X(6)} 84 ${X(12)} 83Q${X(7)} 91.5 ${X(0)} 91.5Q${X(-7)} 91.5 ${X(-12)} 83Z`, lip) +
      strokeEl(`M${X(-12)} 83Q${X(0)} 85.4 ${X(12)} 83`, lipLine, 0.7, 0.6)
  }
  head += `<ellipse cx="${X(-2)}" cy="${mouth === 'closed' || mouth === 'pout' ? 87.6 : 91.4}" rx="${mouth === 'pout' ? 2.8 : 4}" ry="1.1" fill="#ffffff" opacity="${n2(0.2 + glam * 0.25)}"/>`
  if (o.earring) {
    for (const ex of ears) head += `<circle cx="${n2(ex + (ex < 0 ? -0.8 : 0.8))}" cy="69" r="2.4" fill="none" stroke="${o.earring}" stroke-width="1.4"/>`
  }
  if (o.bangs) {
    // 空气刘海：发际线下面一圈底 + 一缕缕往下收尖的碎发（缕和缕之间透出额头）
    head += pathEl('M-38.5 47C-41 16 -24 3 0 3C24 3 41 16 38.5 47C36 38 31 31 22 28C12 26 -12 26 -22 28C-31 31 -36 38 -38.5 47Z', hairFill)
    let wisps = ''
    for (let i = 0; i < 19; i += 1) {
      const x = -33 + i * 3.7
      const tipY = 40 + ((i * 37) % 5)
      const dx = ((i * 53) % 5) * 0.5 - 1
      wisps += `M${n2(x - 4.8)} 24Q${n2(x - 3.4)} ${n2(tipY - 6)} ${n2(x + dx)} ${n2(tipY)}Q${n2(x + 3)} ${n2(tipY - 6)} ${n2(x + 4.8)} 24Z`
    }
    head += pathEl(wisps, hairFill)
    head += strokeEl('M-20 8Q-25 22 -26 36M-6 5Q-8 20 -9 34M10 5Q12 20 12 35M24 10Q28 22 29 36', o.hairHi ?? '#5c4c44', 0.9, 0.4)
  }
  if (o.mane) {
    const m = o.mane
    const wave = m.wave ?? 0
    const wR = m.wR ?? m.w
    head += pathEl(maneD(-1, m.w, m.len, wave, m.tuckL ?? 0, puff), hairFill) + pathEl(maneD(1, wR, m.len, wave, m.tuckR ?? 0, puff), hairFill)
    head += strokeEl(maneHiD(-1, m.w, m.len, wave, m.tuckL ?? 0) + maneHiD(1, wR, m.len, wave, m.tuckR ?? 0), o.hairHi ?? '#5c4c44', 1.3, 0.22)
  }

  const base = `translate(${n2(o.cx)} ${n2(o.top)}) scale(${r3(u * (o.narrow ?? 1))} ${r3(u)})`
  const bare = wear === 'bare' || wear === 'knit' ? bones : ''
  return (
    `<defs>${defs}</defs><g transform="${base}">${back}${pathEl(bodyD, `url(#${id}b)`)}${pathEl(neckD, `url(#${id}n)`)}${bare}${clothes}` +
    `<g transform="rotate(${o.rot ?? 0} 0 60)">${head}</g></g>`
  )
}

// ---------------------------------------------------------------------------
// 手（照 sheet27 的 handU；局部坐标：手掌中心 0,0，手指朝上；s = 1 时手掌高约 9 个参考卡单位）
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
  spread?: number
  /** 拇指：相对手指朝向的角度（度）、长度 */
  thumb?: [number, number]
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
    let s = `<rect x="${n2(-4.3 - d / 2)}" y="${n2(-4.6 - d / 2)}" width="${n2(8.6 + d)}" height="${n2(9.2 + d)}" rx="${n2(3.4 + d / 2)}" fill="${c}"/>`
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
  const nails = h.nail ? tips.map(([x, y]) => `<circle cx="${n2(x)}" cy="${n2(y)}" r="0.78" fill="${h.nail}"/>`).join('') : ''
  return `<g transform="translate(${n2(h.x)} ${n2(h.y)}) rotate(${n2(h.rot)}) scale(${r3(h.s)})">${outline}${body}${nails}</g>`
}

/** 胳膊 / 袖子：顺着几个点画一道圆头粗线（先画一圈深一点的边） */
function limbU(pts: Pt[], w: number, c: string, edge: string): string {
  const d = smoothD(pts, false)
  return strokeEl(d, edge, w + 0.5) + strokeEl(d, c, w)
}

// ---------------------------------------------------------------------------
// 01 美妆歹物 避雷！：房间虚化照片底（暖色吊顶灯带、左边深色柜门、右墙开关、左下浅木柜）；
// 中间白边抠图女生（黑色大波浪长发、嘟嘴、粉色荷叶边露肩针织衫），左手举着化妆品、右手拿着绿色小盒；
// 左上三个白边抠图化妆品（薄荷绿气垫、白色圆气垫、淡紫方粉饼），右边一支粉色笔（抠图）；
// 右上「风大」黄橙渐变黑描边、额头边红色生气符号；中下「美妆歹物」淡黄手写粗字黑描边；右下「避雷！」红色超粗白描边 + 投影（往左上斜）
// ---------------------------------------------------------------------------

function roomBlurSvg(): string {
  return (
    `<defs>${blurDef('rb1', 0.9)}${vgrad('rc1', -20, 9, ['#f6dcae', '#e8c08a'])}${vgrad('rw1', 9, 140, ['#cfccc9', '#bdb9b5'])}</defs>` +
    `<g filter="url(#rb1)">` +
    `<rect x="-80" y="-20" width="260" height="180" fill="url(#rw1)"/>` +
    `<rect x="-80" y="-20" width="260" height="29" fill="url(#rc1)"/>` +
    `<rect x="18" y="2.6" width="170" height="3.4" fill="#fff4dc" opacity="0.85"/>` +
    `<rect x="-80" y="7.6" width="260" height="1.8" fill="#6e5844"/>` +
    `<circle cx="46.5" cy="10.4" r="1.2" fill="#5a5048"/>` +
    `<rect x="-80" y="9.4" width="93" height="62" fill="#7a7672"/><rect x="5.6" y="9.4" width="0.6" height="62" fill="#9a9692"/>` +
    `<rect x="-80" y="70" width="93" height="6" fill="#6a6662"/>` +
    `<rect x="-80" y="83" width="90" height="34" rx="1" fill="#dcc4a2"/><rect x="-80" y="99" width="90" height="0.6" fill="#b89c78"/>` +
    `<rect x="2" y="88" width="3" height="1" fill="#8a7458"/><rect x="2" y="104" width="3" height="1" fill="#8a7458"/>` +
    `<rect x="-80" y="116" width="260" height="40" fill="#b8a48a"/>` +
    `<rect x="86.6" y="53.6" width="10" height="4.2" rx="0.4" fill="#ececea" stroke="#8a8884" stroke-width="0.25"/>` +
    `<rect x="89.6" y="53.6" width="0.25" height="4.2" fill="#8a8884"/><rect x="92.9" y="53.6" width="0.25" height="4.2" fill="#8a8884"/>` +
    `<rect x="12" y="60" width="10" height="9" rx="1" fill="#9a8a7a" opacity="0.6"/>` +
    `</g>`
  )
}

function poutGirlSvg(): string {
  const skin = '#f6dccf'
  const edge = '#d0a090'
  return (
    womanU({
      id: 'p1',
      cx: 58.6,
      top: 27,
      chin: 69,
      narrow: 0.98,
      rot: 2,
      turn: -3,
      look: -0.1,
      glam: 0.75,
      eyeK: 1.12,
      skin: [skin, '#daa694'],
      hair: '#151011',
      hairHi: '#4a464c',
      iris: '#4a3a32',
      lip: '#e48c8a',
      mouth: 'pout',
      puff: 22,
      long: 90,
      mane: { w: 48, len: 168, wave: 7 },
      wear: 'knit',
      cloth: '#f6e4e2',
      sw: 124,
      sy: 152,
      neckline: 16,
      ruffle: '#fbeeee'
    }) +
    // 举起来的左胳膊（画面左边）：肩 → 肘 → 手腕，手里攥着化妆品
    limbU([[24, 102], [7, 85], [4, 67], [16, 46]], 9, skin, edge) +
    handU({ x: 20, y: 38, s: 1.05, rot: 20, skin, edge, fingers: [0.62, 0.66, 0.6, 0.48], spread: 4, thumb: [-62, 0.55], nail: '#d81e3a' }) +
    // 右手（画面右边）拿着绿色小盒和一把银色小铲
    limbU([[96, 200], [92, 130], [80, 100]], 9, skin, edge) +
    `<g transform="rotate(-14 72 92)"><rect x="61" y="85" width="20" height="15" rx="0.8" fill="#8fbe6a"/><rect x="61" y="85" width="20" height="4" fill="#b8dc94"/><rect x="63" y="91" width="9" height="1" fill="#ffffff" opacity="0.7"/></g>` +
    axis([62.5, 85.6], -112, `<path d="M0 0C1.6 1 2 4 1.4 10H-1.4C-2 4 -1.6 1 0 0Z" fill="#9a9ea6"/><rect x="-0.6" y="10" width="1.2" height="9" fill="#7a7e86"/>`) +
    handU({ x: 77, y: 92, s: 1, rot: -55, skin, edge, fingers: [0.5, 0.55, 0.5, 0.42], spread: 4, thumb: [-60, 0.4], nail: '#d81e3a' })
  )
}

/** 薄荷绿气垫：圆角方盒，中间橙色圆圈里一张小笑脸 */
function mintCushionSvg(): string {
  return (
    `<defs><radialGradient id="mc1" cx="0.42" cy="0.38" r="0.7"><stop offset="0" stop-color="#e2f6e6"/><stop offset="1" stop-color="#a6d8bc"/></radialGradient></defs>` +
    `<g transform="translate(31.6 21.8) rotate(-15)">` +
    `<rect x="-10.6" y="-10.8" width="21.2" height="22" rx="6.4" fill="url(#mc1)"/>` +
    `<rect x="-9.2" y="-9.4" width="18.4" height="19.2" rx="5.2" fill="none" stroke="#ffffff" stroke-opacity="0.6" stroke-width="0.45"/>` +
    `<circle cx="0.4" cy="-0.6" r="5.4" fill="#fff4e6" stroke="#ec8a2c" stroke-width="1.5"/>` +
    `<circle cx="0.4" cy="-0.6" r="3.3" fill="#fffaf4" stroke="#f6b468" stroke-width="0.4"/>` +
    `<circle cx="-0.8" cy="-1.3" r="0.45" fill="#3a5ab0"/><circle cx="1.6" cy="-1.3" r="0.45" fill="#3a5ab0"/>` +
    strokeEl('M-1 0.4Q0.4 1.8 1.8 0.4', '#e8587a', 0.4) +
    `<path d="M-5.4 5C-7.8 2.8 -6.6 0.4 -5.2 -0.2C-4 1.6 -3.8 3.4 -5.4 5Z" fill="#5aa84a"/>` +
    strokeEl('M-8.2 -5.4Q-7.4 -9 -3.4 -9.4', '#ffffff', 0.9, 0.7) +
    `</g>`
  )
}

/** 白色圆气垫（斜着看的扁圆，下面一圈厚度） */
function whiteCushionSvg(): string {
  return (
    `<defs><radialGradient id="wc1" cx="0.4" cy="0.36" r="0.7"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#d8e4f0"/></radialGradient></defs>` +
    `<g transform="translate(33.4 41.4) rotate(-12)">` +
    `<ellipse cx="0" cy="1.3" rx="10.2" ry="8" fill="#c4d2e0"/>` +
    `<ellipse cx="0" cy="0" rx="10.2" ry="8" fill="url(#wc1)" stroke="#c8d4e0" stroke-width="0.35"/>` +
    `<ellipse cx="0" cy="0" rx="8.2" ry="6.3" fill="none" stroke="#e6eef6" stroke-width="0.5"/>` +
    strokeEl('M3.6 -1H7.4M4.4 0.4H7', '#a4b0bc', 0.3, 0.7) +
    `</g>`
  )
}

/** 淡紫方粉饼：磨砂方盒 + 圆形粉面上的紫色花纹 */
function lavenderCompactSvg(): string {
  return (
    `<defs><linearGradient id="lv1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ece4f4"/><stop offset="1" stop-color="#cbbce0"/></linearGradient></defs>` +
    `<g transform="translate(15.6 51.8) rotate(-11)">` +
    `<rect x="-12.4" y="-12" width="24.8" height="24" rx="3.2" fill="url(#lv1)" stroke="#b8a8d2" stroke-width="0.45"/>` +
    `<rect x="-11" y="-10.6" width="22" height="21.2" rx="2.4" fill="#ffffff" opacity="0.18"/>` +
    `<circle cx="0" cy="0" r="9.2" fill="#ecd4ec"/><circle cx="0" cy="0" r="9.2" fill="none" stroke="#c8b0d8" stroke-width="0.4"/>` +
    strokeEl('M-6 -3.4Q-4.2 -6.6 -1.6 -4.2Q-0.4 -2.4 -6 3.4H-0.6M2 -5.6L0.6 1.4H6.4M4.8 -4V5.2', '#9a7ad4', 1.3, 0.55) +
    strokeEl('M-9.6 -9.2Q-6 -11 -2 -10.8', '#ffffff', 0.8, 0.7) +
    `</g>`
  )
}

/** 粉色笔（顺着轴画，笔头朝上） */
function pinkPenSvg(): string {
  return axis(
    [85, 56.4],
    4,
    `<defs>${hgrad('pp1', -1.4, 1.4, ['#d87a8e', '#f8c4ce', '#f2aab8', '#d07084'])}</defs>` +
    `<path d="M-1.3 3.4Q-1.3 0 0 0Q1.3 0 1.3 3.4Z" fill="#f4dcc8"/>` +
    `<rect x="-1.4" y="3.2" width="2.8" height="28" rx="0.6" fill="url(#pp1)"/>` +
    `<rect x="-1.4" y="9.6" width="2.8" height="0.8" fill="#c06478"/>` +
    strokeEl('M-0.5 4.6V29.6', '#ffffff', 0.5, 0.45)
  )
}

/** 生气符号（💢）：四道往中间弯的粗弧（视框 10 × 10） */
const ANGER_D = 'M3.6 0.8Q3.6 3.6 0.8 3.6M6.4 0.8Q6.4 3.6 9.2 3.6M3.6 9.2Q3.6 6.4 0.8 6.4M6.4 9.2Q6.4 6.4 9.2 6.4'

const avoidThis: CoverPresetDef = {
  id: 'cv-zc01',
  name: '美妆歹物 避雷！',
  style: '抠图白边 · 化妆品贴纸 · 红色避雷字',
  tags: ['beauty', 'fire', 'note'],
  ref: NOTE,
  build: (b) => {
    const white: CellOpt = { edge: '#ffffff', ew: 1, shadow: 0.6 }
    const anger = { x: 66.6, y: 37.4, w: 10, h: 10, vb: [10, 10] as [number, number], rot: 12, locked: true }
    return makeSpec(b, {
      bg: '#c8c4c0',
      photo: photoArt(b, roomBlurSvg()),
      layers: [
        uCell(b, '人像（换图后点「抠图」）', { x: 0, y: 14, w: 100, y2: NOTE, a: 't', a2: 'b' }, poutGirlSvg(), { edge: '#ffffff', ew: 1.2, shadow: 0.8 }),
        uCell(b, '产品 1（换图后点「抠图」）', { x: 0.4, y: 36, w: 31, h: 31, keep: true }, lavenderCompactSvg(), white),
        uCell(b, '产品 2（换图后点「抠图」）', { x: 21.6, y: 31.8, w: 23.6, h: 19.6 }, whiteCushionSvg(), white),
        uCell(b, '产品 3（换图后点「抠图」）', { x: 17.6, y: 7.6, w: 28, h: 28.4 }, mintCushionSvg(), white),
        uCell(b, '产品 4（换图后点「抠图」）', { x: 80.6, y: 55, w: 9, h: 34 }, pinkPenSvg(), { edge: '#ffffff', ew: 0.7, shadow: 0.5 }),
        path(b, ANGER_D, { name: '生气符号（白边）', ...anger, stroke: '#ffffff', sw: 2.4 }),
        path(b, ANGER_D, { name: '生气符号', ...anger, stroke: '#e3192c', sw: 1.4 }),
        text(b, '风大', {
          name: '角标',
          x: 87,
          y: 10.6,
          size: 9,
          fitW: 22,
          font: 'douyin',
          weight: 700,
          color: '#ffd84a',
          color2: '#ff8a1c',
          stroke: '#2a1408',
          sw: 0.6,
          shadow: 0.8,
          shadowColor: 'rgba(0,0,0,0.35)',
          rot: -8
        }),
        text(b, '美妆歹物', {
          name: '主标题',
          x: 35.4,
          y: 90.6,
          a: 'b',
          size: 12,
          fitW: 50,
          font: 'kuaile',
          weight: 400,
          color: '#fbf1a2',
          stroke: '#121212',
          sw: 0.9,
          shadow: 0.9,
          shadowColor: 'rgba(0,0,0,0.35)'
        }),
        text(b, '避雷！', {
          name: '大字',
          x: 72.6,
          y: 110.8,
          a: 'b',
          size: 15,
          fitW: 45,
          weight: 900,
          color: '#e3122c',
          stroke: '#ffffff',
          sw: 1.1,
          shadow: 1.4,
          shadowColor: 'rgba(0,0,0,0.45)',
          sx: 0.3,
          sy: 0.8,
          rot: -7
        })
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 02 Makeup：满版浅灰底人像大特写（中分黑色长发披下来、微笑、蓝色 V 领开衫）；
// 左下白色毛笔草书大字 Makeup，下面一行白色中文小字（参考是韩文）
// ---------------------------------------------------------------------------

function makeupPortraitSvg(): string {
  return (
    `<defs><radialGradient id="g2" gradientUnits="userSpaceOnUse" cx="50" cy="40" r="90"><stop offset="0" stop-color="#eeeef0"/><stop offset="1" stop-color="#d2d2d6"/></radialGradient></defs>` +
    `<rect x="-80" y="-20" width="260" height="180" fill="url(#g2)"/>` +
    womanU({
      id: 'p2',
      cx: 50.2,
      top: 12,
      chin: 78,
      narrow: 1.02,
      rot: 1,
      turn: 2,
      look: -0.1,
      glam: 0.6,
      eyeK: 1.1,
      skin: ['#fae4da', '#dcb0a0'],
      hair: '#1c1412',
      hairHi: '#5a4a44',
      iris: '#3e2e28',
      lip: '#e2707a',
      mouth: 'closed',
      puff: 6,
      long: 70,
      mane: { w: 26, len: 200, wave: 3, tuckR: 4 },
      earring: '#cfcfd4',
      wear: 'cardigan',
      cloth: '#1a90c8',
      sw: 80,
      sy: 130
    })
  )
}

const makeupNote: CoverPresetDef = {
  id: 'cv-zc02',
  name: 'Makeup',
  style: '人像大特写 · 白色草书大字',
  tags: ['beauty', 'warm', 'note'],
  ref: NOTE,
  build: (b) =>
    makeSpec(b, {
      bg: '#dcdcdf',
      photo: photoArt(b, makeupPortraitSvg()),
      layers: [
        text(b, 'Makeup', {
          name: '西文大字',
          x: 2.4,
          y: 109,
          a: 'b',
          pin: 'left',
          size: 16,
          fitW: 48,
          font: 'dafoe',
          weight: 400,
          color: '#ffffff',
          shadow: 0.8,
          shadowColor: 'rgba(0,0,0,0.25)'
        }),
        text(b, '这份心动 能被翻译吗', {
          name: '小字',
          x: 7,
          y: 117.6,
          a: 'b',
          pin: 'left',
          size: 2.4,
          fitW: 31,
          ls: 0.5,
          weight: 500,
          color: '#ffffff',
          shadow: 0.5,
          shadowColor: 'rgba(0,0,0,0.35)'
        })
      ]
    })
}

// ---------------------------------------------------------------------------
// 03 韩妆速成：满版人像（浅色房间、左上角空调；黑色大波浪长发、左耳别在耳后戴着粉色耳坠、浅紫针织开衫）；
// 右边竖排粉色手写大字「韩妆速成」（白色粗描边），左下竖排白色小字「15 / 分 / 钟」，胸前一颗粉色小爱心（白色光晕）
// ---------------------------------------------------------------------------

function koreanPortraitSvg(): string {
  return (
    `<defs>${blurDef('rb3', 0.8)}${vgrad('rw3', -20, 140, ['#e8e4de', '#d6d0c8'])}</defs>` +
    `<g filter="url(#rb3)">` +
    `<rect x="-80" y="-20" width="260" height="180" fill="url(#rw3)"/>` +
    `<rect x="-80" y="-20" width="100" height="36" fill="#f2f2f0"/><rect x="-80" y="11" width="100" height="1.6" fill="#b4b2ae"/>` +
    `<rect x="-80" y="15.4" width="100" height="1.4" fill="#c8c6c2"/><rect x="-80" y="16.8" width="100" height="10" fill="#e0ddd8"/>` +
    `<rect x="88" y="-20" width="5" height="180" fill="#f0ece6"/><rect x="93" y="-20" width="1" height="180" fill="#c8c2b8"/>` +
    `</g>` +
    womanU({
      id: 'p3',
      cx: 42.4,
      top: -4.2,
      chin: 65.8,
      narrow: 1.02,
      rot: -4,
      turn: 4,
      look: 0.45,
      glam: 0.75,
      eyeK: 1.1,
      skin: ['#f9e2da', '#e0aa9e'],
      hair: '#171213',
      hairHi: '#4e4448',
      iris: '#3a2a24',
      lip: '#e05c68',
      mouth: 'closed',
      puff: 10,
      long: 80,
      mane: { w: 36, wR: 10, len: 205, wave: 6, tuckL: 9 },
      earring: '#f07a9a',
      wear: 'cardigan',
      cloth: '#cdc6d6',
      sw: 82,
      sy: 141
    }) +
    // 搭在左胸前的一绺卷发（「15 分钟」压在上面）
    pathEl(smoothD([[14, 76], [4, 86], [1, 102], [6, 118], [2, 134], [6, 152], [31, 152], [27, 134], [32, 117], [27, 101], [23, 87]]), '#171213') +
    strokeEl(smoothD([[13, 84], [10, 100], [16, 117], [12, 134], [15, 148]], false), '#4e4448', 1, 0.22)
  )
}

const koreanQuick: CoverPresetDef = {
  id: 'cv-zc03',
  name: '韩妆速成',
  style: '人像底图 · 竖排粉色描边字',
  tags: ['beauty', 'warm', 'note'],
  ref: NOTE,
  build: (b) =>
    makeSpec(b, {
      bg: '#e0dbd4',
      photo: photoArt(b, koreanPortraitSvg()),
      layers: [
        text(b, '韩\n妆\n速\n成', {
          name: '主标题（竖排）',
          x: 86,
          y: 73,
          a: 'c',
          size: 22,
          fitW: 21,
          lh: 1.18,
          font: 'marker',
          weight: 400,
          color: '#ec3c84',
          stroke: '#ffffff',
          sw: 1.25,
          shadow: 0.8,
          shadowColor: 'rgba(0,0,0,0.18)'
        }),
        text(b, '15\n分\n钟', {
          name: '小字（竖排）',
          x: 17.2,
          y: 104.6,
          a: 'b',
          size: 6.4,
          fitW: 7.6,
          lh: 1.2,
          weight: 400,
          color: '#ffffff',
          shadow: 0.8,
          shadowColor: 'rgba(0,0,0,0.45)'
        }),
        path(b, 'M50 88C24 68 8 52 8 34C8 20 18 10 31 10C40 10 46 15 50 22C54 15 60 10 69 10C82 10 92 20 92 34C92 52 76 68 50 88Z', {
          name: '小爱心',
          x: 44.4,
          y: 124,
          w: 5.6,
          h: 5.6,
          a: 'b',
          vb: [100, 100],
          fill: '#ff8ab4',
          fill2: '#ff5c96',
          shadow: 1.6,
          shadowColor: '#ffffff',
          sy: 0
        })
      ]
    })
}

// ---------------------------------------------------------------------------
// 04 万能上镜妆：草地户外人像（远处树荫、阳光打在草坪上；棕色长直发、嘟嘴、白色露肩上衣）；
// 底部白色超粗字黑描边 + 黑色立体投影「万能上镜妆」，上面一行小一点的白色粗字黑描边「40min无剪辑」
// ---------------------------------------------------------------------------

function lawnPortraitSvg(): string {
  return (
    `<defs>${blurDef('rb4', 1)}${vgrad('gl4', 10, 140, ['#a6d45a', '#62a83a', '#3e8a26'])}</defs>` +
    `<g filter="url(#rb4)">` +
    `<rect x="-80" y="-20" width="260" height="180" fill="url(#gl4)"/>` +
    `<rect x="-80" y="-20" width="260" height="30" fill="#dfe8c4"/>` +
    `<ellipse cx="-12" cy="4" rx="24" ry="13" fill="#2c4a22"/><ellipse cx="16" cy="0" rx="14" ry="11" fill="#4a7a32"/><ellipse cx="36" cy="6" rx="16" ry="10" fill="#3a6a2a"/>` +
    `<ellipse cx="60" cy="2" rx="18" ry="12" fill="#2e5226"/><ellipse cx="84" cy="7" rx="16" ry="9" fill="#5a8a3a"/><ellipse cx="104" cy="2" rx="18" ry="13" fill="#2c4a22"/>` +
    `<ellipse cx="140" cy="6" rx="26" ry="12" fill="#3e6e2c"/><rect x="-80" y="9" width="260" height="6" fill="#4a7a32"/>` +
    `<circle cx="28" cy="-2" r="2.4" fill="#f2f6e0"/><circle cx="72" cy="-3" r="2" fill="#f2f6e0"/><circle cx="94" cy="-1" r="1.6" fill="#f2f6e0"/>` +
    `<rect x="76" y="-4" width="1.2" height="20" fill="#1e2a18"/><rect x="18" y="-4" width="1.2" height="20" fill="#1e2a18"/>` +
    `<ellipse cx="10" cy="18" rx="30" ry="3" fill="#dcef9a" opacity="0.55"/><ellipse cx="88" cy="21" rx="34" ry="4" fill="#dcef9a" opacity="0.5"/>` +
    `<ellipse cx="-4" cy="58" rx="26" ry="6" fill="#c4e67a" opacity="0.35"/><ellipse cx="98" cy="74" rx="22" ry="7" fill="#c4e67a" opacity="0.3"/>` +
    `</g>` +
    womanU({
      id: 'p4',
      cx: 51.6,
      top: 13.9,
      chin: 71.9,
      narrow: 0.98,
      turn: -2,
      look: 0.85,
      glam: 0.65,
      eyeK: 1.08,
      skin: ['#f9ddce', '#dca48e'],
      hair: '#8a4c2c',
      hairHi: '#c48450',
      iris: '#4a3020',
      lip: '#de7a7c',
      mouth: 'pout',
      puff: 10,
      long: 76,
      mane: { w: 16, len: 210, wave: 1 },
      wear: 'knit',
      cloth: '#f6f4f2',
      sw: 92,
      sy: 117,
      neckline: 22
    })
  )
}

const cameraReady: CoverPresetDef = {
  id: 'cv-zc04',
  name: '万能上镜妆',
  style: '户外人像 · 白色描边立体大字',
  tags: ['beauty', 'note'],
  ref: NOTE,
  build: (b) => {
    const white = { weight: 900, color: '#ffffff', stroke: '#111111' }
    return makeSpec(b, {
      bg: '#5a9a34',
      photo: photoArt(b, lawnPortraitSvg()),
      layers: [
        text(b, '40min无剪辑', { name: '副标题', x: 6.4, y: 97.4, a: 'b', pin: 'left', size: 6, fitW: 52, ...white, sw: 0.7 }),
        text(b, '万能上镜妆', { name: '主标题', x: 6, y: 113.2, a: 'b', pin: 'left', size: 17, fitW: 88.6, ...white, sw: 1, shadow: 0, shadowColor: '#111111', sx: 0.5, sy: 1.3 })
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 05 新手刚需化妆品：暖色室内（左边白门、右边台灯 + 摆着玩偶的白色斗柜）人像，前面一张白色托盘；
// 前排五个抠图化妆品（粉底液、妆前乳、银色泵头精华瓶、圆形腮红、眼影盘），托盘上还有眉笔、白色眼影盘、气垫、小白盒（在底图里）；
// 右边粉色发光描边手写字「新手」「刚需」「化妆品」错落排；左上一道、右边一道粉色手绘曲线
// ---------------------------------------------------------------------------

function vanityRoomSvg(): string {
  const pencils: Array<[number, number, number, number, string]> = [
    [3, 108, 13, 126, '#1e1a1a'],
    [7, 107, 18, 124, '#e8d898'],
    [11, 106.5, 22, 122, '#e8d898'],
    [15, 107, 24, 119, '#2a2422']
  ]
  return (
    `<defs>${blurDef('rb5', 0.7)}${vgrad('rw5', -20, 110, ['#8e8078', '#b4a69c', '#a49890'])}` +
    `<radialGradient id="lp5" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#ffe6a6" stop-opacity="0.95"/><stop offset="1" stop-color="#ffd27a" stop-opacity="0"/></radialGradient>` +
    `${vgrad('tr5', 96, 140, ['#fbfaf8', '#e4e0dc'])}</defs>` +
    `<g filter="url(#rb5)">` +
    `<rect x="-80" y="-20" width="260" height="180" fill="url(#rw5)"/>` +
    `<rect x="-80" y="-20" width="260" height="22" fill="#6e625c"/>` +
    `<rect x="-80" y="4" width="101" height="70" fill="#d6d0ca"/><rect x="-2" y="8" width="20" height="60" fill="#e2ddd8"/><rect x="20" y="4" width="1.4" height="70" fill="#b0a8a0"/>` +
    `<rect x="68" y="53" width="120" height="50" fill="#e8e4e0"/><rect x="68" y="53" width="120" height="1.6" fill="#f6f4f2"/>` +
    `<rect x="68" y="70" width="120" height="0.5" fill="#bcb6b0"/><rect x="68" y="86" width="120" height="0.5" fill="#bcb6b0"/>` +
    `<ellipse cx="71" cy="44" rx="18" ry="16" fill="url(#lp5)"/>` +
    `<path d="M64 38H78L80 49H62Z" fill="#fff0c4"/><rect x="70.4" y="49" width="1.2" height="4" fill="#d8c8a8"/>` +
    `<circle cx="83" cy="46" r="2.4" fill="#e8e0d8"/><path d="M80.5 52Q83 47 85.5 52Z" fill="#f2ece6"/>` +
    `<circle cx="92" cy="48.4" r="2.6" fill="#7a6a5a"/><rect x="89" y="48.4" width="6" height="4.6" rx="1" fill="#8a7a6a"/>` +
    `<rect x="95" y="46" width="12" height="7" rx="1" fill="#f2e6e8"/>` +
    `<rect x="-80" y="96" width="260" height="60" fill="#241c1a"/>` +
    `</g>` +
    womanU({
      id: 'p5',
      cx: 41,
      top: 14,
      chin: 67,
      narrow: 0.92,
      turn: -1,
      glam: 0.7,
      eyeK: 1.08,
      puff: 11,
      skin: ['#f7ddd2', '#d8a494'],
      hair: '#2c1814',
      hairHi: '#6e4232',
      iris: '#3a2a22',
      lip: '#d86a76',
      mouth: 'open',
      long: 80,
      mane: { w: 18, len: 172 },
      wear: 'tee',
      cloth: '#f4f2f0',
      sw: 104,
      sy: 112
    }) +
    // 白色托盘 + 托盘上的小东西
    `<path d="M-30 140C-30 110 10 99 50 99C90 99 130 110 130 140Z" fill="url(#tr5)"/>` +
    `<path d="M-30 140C-30 110 10 99 50 99C90 99 130 110 130 140" fill="none" stroke="#ffffff" stroke-width="0.8"/>` +
    pencils.map(([x1, y1, x2, y2, c]) => strokeEl(`M${x1} ${y1}L${x2} ${y2}`, c, 1.6)).join('') +
    `<g transform="rotate(-8 22 104)"><rect x="12.6" y="97.6" width="18.6" height="13" rx="1" fill="#f0f0f2" stroke="#c8c8cc" stroke-width="0.3"/>` +
    `<rect x="14" y="101" width="15.8" height="8.4" fill="#dcdcea"/><rect x="14" y="98.6" width="15.8" height="1.6" fill="#3a3a44"/></g>` +
    `<ellipse cx="91.8" cy="109.6" rx="9.2" ry="10" fill="#f0d8d0"/><ellipse cx="91.8" cy="109.6" rx="7.4" ry="8" fill="#f6e6e0" stroke="#d8b090" stroke-width="0.4"/>` +
    strokeEl('M88.6 107L93 112.4M94.4 106.6L90 112.8', '#c89a5a', 0.5) +
    `<rect x="62" y="117" width="27" height="14" rx="1" fill="#f6f4f2" stroke="#d6d2ce" stroke-width="0.3"/>`
  )
}

/** 粉底液：黑色方盖 + 装着肤色粉底的方玻璃瓶 */
function foundationSvg(): string {
  return (
    `<defs>${hgrad('fd5', 36, 46.4, ['#e2c0a0', '#f2d8bc', '#d8b090'])}${hgrad('fc5', 36.4, 46, ['#0e0e10', '#3a3a3e', '#121214'])}</defs>` +
    `<rect x="36.6" y="84" width="9.2" height="11.6" rx="0.6" fill="url(#fc5)"/>` +
    `<rect x="35.8" y="95.2" width="10.8" height="15.4" rx="0.8" fill="url(#fd5)" stroke="#ffffff" stroke-opacity="0.7" stroke-width="0.35"/>` +
    `<rect x="37.4" y="98" width="7.6" height="5.6" fill="#1a1a1c" opacity="0.85"/>` +
    strokeEl('M37 96.6V109.4', '#ffffff', 0.6, 0.55)
  )
}

/** 妆前乳：粉杏色圆头盖 + 金色细环 + 磨砂玻璃瓶 */
function primerSvg(): string {
  return (
    `<defs>${hgrad('pc5', 47, 56.6, ['#e2bca8', '#f8e0d2', '#dab4a0'])}${hgrad('pb5', 46.6, 57, ['#b8c4bc', '#e6ece8', '#aebcb4'])}</defs>` +
    `<path d="M47.2 86V78.6Q47.2 75 51.8 75Q56.4 75 56.4 78.6V86Z" fill="url(#pc5)"/>` +
    `<rect x="47" y="85.8" width="9.6" height="1.4" fill="#c8a060"/>` +
    `<rect x="46.6" y="87.2" width="10.4" height="23.4" rx="1.2" fill="url(#pb5)" opacity="0.92"/>` +
    `<circle cx="51.8" cy="98" r="2.4" fill="none" stroke="#7a8a82" stroke-width="0.4"/>` +
    strokeEl('M48 89V108.6', '#ffffff', 0.7, 0.6)
  )
}

/** 银色泵头的精华瓶：透明长瓶，底下一截粉色液体 */
function serumSvg(): string {
  return (
    `<defs>${hgrad('sp5', 60, 68, ['#9a9294', '#f4eeee', '#c4bcbc', '#8a8284'])}${hgrad('sb5', 59, 69.6, ['#d4dce2', '#f4f8fa', '#cad4da'])}</defs>` +
    `<rect x="61.2" y="67.6" width="5.6" height="3" rx="0.6" fill="url(#sp5)"/>` +
    `<rect x="60" y="70.4" width="8" height="11" rx="0.6" fill="url(#sp5)"/><rect x="60" y="74" width="8" height="0.8" fill="#6e6668"/>` +
    `<rect x="59.2" y="81" width="10.4" height="26" rx="1.4" fill="url(#sb5)" opacity="0.9"/>` +
    `<rect x="59.6" y="98.6" width="9.6" height="8" rx="1.2" fill="#f6c8d2"/>` +
    strokeEl('M60.6 83V105', '#ffffff', 0.8, 0.7)
  )
}

/** 圆形腮红盘（斜着看的扁圆） */
function blushSvg(): string {
  return (
    `<defs><radialGradient id="bl5" cx="0.42" cy="0.38" r="0.65"><stop offset="0" stop-color="#f6b8a4"/><stop offset="1" stop-color="#dc8c78"/></radialGradient></defs>` +
    `<ellipse cx="73.6" cy="110.2" rx="9.2" ry="8.4" fill="#c87868"/>` +
    `<ellipse cx="73.6" cy="109" rx="9.2" ry="8.2" fill="#e8a490"/>` +
    `<ellipse cx="73.6" cy="109" rx="7.2" ry="6.4" fill="url(#bl5)"/>` +
    `<circle cx="73.6" cy="109" r="2" fill="none" stroke="#c87a68" stroke-width="0.45"/>` +
    strokeEl('M67.6 105Q70 102 74 101.8', '#ffffff', 0.6, 0.5)
  )
}

/** 眼影盘：后面一盒半开的粉色盘 + 前面一盒两排色块的大盘 */
function paletteSvg(): string {
  const back = ['#e8b0a4', '#d49488', '#c88478', '#e2a49a', '#b87068', '#f0c4b8']
  const front = ['#f2d4cc', '#e4b4a8', '#d89c90', '#c48478', '#ecc2b8', '#d4a094', '#b47c74', '#9a6a62']
  return (
    `<rect x="30" y="106.6" width="31" height="11.6" rx="0.8" fill="#e4c6c0" stroke="#c8a8a2" stroke-width="0.3"/>` +
    back.map((c, i) => `<rect x="${n2(31.4 + i * 4.9)}" y="108.2" width="4.4" height="8.4" rx="0.3" fill="${c}"/>`).join('') +
    `<rect x="24" y="115.4" width="37.4" height="16" rx="1" fill="#f0e2e0" stroke="#cdb8b4" stroke-width="0.35"/>` +
    front.map((c, i) => `<rect x="${n2(25.6 + (i % 4) * 8.6)}" y="${n2(117 + Math.floor(i / 4) * 6.6)}" width="8" height="6" rx="0.4" fill="${c}"/>`).join('') +
    strokeEl('M25 116.2H60.4', '#ffffff', 0.5, 0.8)
  )
}

const newbieMust: CoverPresetDef = {
  id: 'cv-zc05',
  name: '新手刚需化妆品',
  style: '人像 + 前排抠图化妆品 · 粉色发光字',
  tags: ['beauty', 'warm', 'note'],
  ref: NOTE,
  build: (b) => {
    const glow = { font: 'marker', weight: 400, color: '#fff6f8', stroke: '#f4a0b0', sw: 0.8, shadow: 1.6, shadowColor: '#ff7e9a', sy: 0 }
    const curve = { stroke: '#f8a8b4', sw: 0.75, shadow: 0.9, shadowColor: '#ff8aa0', sy: 0, locked: true }
    const item: CellOpt = { shadow: 0.6 }
    return makeSpec(b, {
      bg: '#a49890',
      photo: photoArt(b, vanityRoomSvg()),
      layers: [
        path(b, 'M27 1C22 2.6 17 7 13 14C9.6 20 8.4 25 6 30C4 34 2.6 38.6 2.4 44', {
          name: '手绘曲线（左上）',
          x: 6,
          y: 3,
          w: 28,
          y2: 48,
          a: 'c',
          vb: [28, 45],
          ...curve
        }),
        path(b, 'M1.6 1.4C3.6 5 5.4 9.6 7.6 15C10 21 13 28 17.4 34', {
          name: '手绘曲线（右）',
          x: 80,
          y: 66,
          w: 19,
          y2: 102,
          a: 'c',
          vb: [19, 36],
          ...curve
        }),
        uCell(b, '产品 1（换图后点「抠图」）', { x: 58.4, y: 66.8, w: 11.6, h: 41, a: 'b' }, serumSvg(), item),
        uCell(b, '产品 2（换图后点「抠图」）', { x: 46, y: 74.4, w: 11.4, h: 36.6, a: 'b' }, primerSvg(), item),
        uCell(b, '产品 3（换图后点「抠图」）', { x: 35.4, y: 83.6, w: 11.6, h: 27.4, a: 'b' }, foundationSvg(), item),
        uCell(b, '产品 4（换图后点「抠图」）', { x: 63.8, y: 100.4, w: 19.6, h: 19, a: 'b' }, blushSvg(), item),
        uCell(b, '产品 5（换图后点「抠图」）', { x: 23.4, y: 106, w: 38.6, h: 26, a: 'b' }, paletteSvg(), item),
        text(b, '新手', { name: '大字 1', x: 74.6, y: 30.6, a: 'c', size: 10, fitW: 23, ...glow }),
        text(b, '刚需', { name: '小字', x: 84.4, y: 52.6, a: 'c', size: 3.8, fitW: 10, weight: 500, color: '#ffffff', stroke: '#6a5a58', sw: 0.25 }),
        text(b, '化妆品', { name: '大字 2', x: 75.6, y: 63.4, a: 'c', size: 11, fitW: 35, ...glow })
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 06 妆教：人像大特写（空气刘海、短发别在耳后、银色耳圈；浅蓝灰墙）；
// 左下白色宋体超大「妆」「教」上下错开，中间夹着粉色小字「10min」「超详细版」
// ---------------------------------------------------------------------------

function closeUpSvg(): string {
  return (
    `<defs>${blurDef('rb6', 1)}${hgrad('bg6', 0, 100, ['#c2d4de', '#cad6dc', '#d6d0ca'])}</defs>` +
    `<g filter="url(#rb6)"><rect x="-80" y="-20" width="260" height="180" fill="url(#bg6)"/><rect x="88" y="60" width="40" height="80" fill="#e4e0dc" opacity="0.7"/></g>` +
    womanU({
      id: 'p6',
      cx: 54.7,
      top: -26.8,
      chin: 106.2,
      narrow: 0.82,
      turn: 0,
      glam: 0.55,
      eyeK: 1.28,
      skin: ['#f7e2da', '#d8aa9c'],
      hair: '#2c1c18',
      hairHi: '#6a4a3a',
      iris: '#2e2622',
      lip: '#d6747c',
      mouth: 'closed',
      bangs: true,
      mane: { w: 4, len: 76, wave: 1, tuckL: 9, tuckR: 9 },
      earring: '#e6e6ea',
      wear: 'bare',
      sw: 104,
      sy: 136
    })
  )
}

const makeupLesson: CoverPresetDef = {
  id: 'cv-zc06',
  name: '妆教 10min',
  style: '面部大特写 · 宋体错落大字',
  tags: ['beauty', 'zen', 'note'],
  ref: NOTE,
  build: (b) => {
    const big = { font: 'serif', weight: 900, color: '#ffffff', shadow: 0.8, shadowColor: 'rgba(0,0,0,0.22)' }
    const pink = { font: 'serif', weight: 600, color: '#f27eb2', shadow: 0.4, shadowColor: 'rgba(0,0,0,0.15)' }
    return makeSpec(b, {
      bg: '#c8d4da',
      photo: photoArt(b, closeUpSvg()),
      layers: [
        text(b, '妆', { name: '大字 1', x: 11.4, y: 94.2, a: 'b', size: 21, fitW: 18.6, ...big }),
        text(b, '10min', { name: '粉色小字 1', x: 20.6, y: 107.6, a: 'b', size: 5, fitW: 16.6, ...pink, weight: 300 }),
        text(b, '超详细版', { name: '粉色小字 2', x: 19.2, y: 113.6, a: 'b', size: 3.2, fitW: 15.6, ...pink }),
        text(b, '教', { name: '大字 2', x: 32, y: 122.6, a: 'b', size: 21, fitW: 19.4, ...big })
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 07 世俗美女主妆：咖啡店人像（窗外树影、深色窗框、右边暖色的店内；黑长直发、浅粉针织开衫，双手捧着一杯咖啡）；
// 右下一张小一点的抠图大头（同一个人的第二张）；右中玫红粗字黑描边 + 白色外描边「世俗美」，下面黄色胶囊底上白字黑描边「女主妆」；
// 左下绿色对勾放大镜图标 + 白色手写粗字黑描边「15min超详细」+ 粉橙小字「讲清所有细节」
// ---------------------------------------------------------------------------

function cafeSvg(): string {
  const skin = '#f9e4dc'
  const edge = '#dcaea4'
  const hand = { skin, edge, nail: '#f2e6ec' }
  const sleeve = '#dcc2c2'
  return (
    `<defs>${blurDef('rb7', 0.7)}${vgrad('w7', -20, 140, ['#c6ccca', '#8a8680', '#5a524c'])}` +
    `<pattern id="cp7" width="3" height="3" patternUnits="userSpaceOnUse"><rect width="3" height="3" fill="#1e2236"/><circle cx="1.5" cy="1.5" r="0.7" fill="#f4f0e8"/></pattern></defs>` +
    `<g filter="url(#rb7)">` +
    `<rect x="-80" y="-20" width="260" height="180" fill="url(#w7)"/>` +
    // 窗外：天光 + 树影
    `<rect x="-80" y="-20" width="260" height="34" fill="#d4dad8"/>` +
    `<ellipse cx="-14" cy="2" rx="26" ry="12" fill="#3a4a38"/><ellipse cx="18" cy="-4" rx="14" ry="10" fill="#56664e"/><ellipse cx="44" cy="0" rx="18" ry="11" fill="#2e3a2c"/>` +
    `<ellipse cx="70" cy="-2" rx="16" ry="12" fill="#4a5a42"/><ellipse cx="94" cy="4" rx="16" ry="12" fill="#222a20"/><ellipse cx="130" cy="0" rx="26" ry="12" fill="#3a4a38"/>` +
    `<rect x="-80" y="14" width="88" height="40" fill="#a8b4b8"/><rect x="2" y="15" width="6" height="22" fill="#8ab0d4"/>` +
    `<rect x="7" y="-20" width="2.2" height="120" fill="#1a1a1a"/><rect x="30" y="-20" width="2.2" height="110" fill="#1a1a1a"/><rect x="55" y="-20" width="2" height="90" fill="#1a1a1a"/>` +
    `<rect x="-80" y="12" width="140" height="1.6" fill="#1a1a1a"/>` +
    // 店里：暖色的楼梯栏杆、灯、台面
    `<rect x="57" y="14" width="130" height="44" fill="#7e7062"/><rect x="60" y="22" width="40" height="1.4" fill="#d8c09a"/><rect x="62" y="34" width="44" height="1.4" fill="#c8ac84"/>` +
    `<path d="M66 54L96 18" stroke="#3a3430" stroke-width="1.4"/><path d="M76 56L104 24" stroke="#3a3430" stroke-width="1"/>` +
    `<circle cx="68" cy="20" r="1.8" fill="#fff0c4"/><circle cx="82" cy="28" r="1.6" fill="#ffe6a8"/><circle cx="92" cy="18" r="1.4" fill="#fff4d4"/><circle cx="74" cy="40" r="1.2" fill="#ffe0a0"/>` +
    `<rect x="56" y="56" width="140" height="8" fill="#a8a8a4"/><rect x="56" y="64" width="140" height="44" fill="#5a524c"/>` +
    `<rect x="-80" y="122" width="260" height="40" fill="#3a3230"/>` +
    `</g>` +
    womanU({
      id: 'p7',
      cx: 35.8,
      top: 23.8,
      chin: 65.8,
      narrow: 1.1,
      rot: 3,
      turn: -2,
      look: 0.1,
      glam: 0.85,
      eyeK: 1.15,
      skin: [skin, edge],
      hair: '#141012',
      hairHi: '#4a4044',
      iris: '#3a2e2a',
      lip: '#e08a8c',
      mouth: 'closed',
      puff: 10,
      long: 90,
      mane: { w: 28, len: 290 },
      earring: '#ececf0',
      wear: 'knit',
      cloth: sleeve,
      sw: 104,
      sy: 118,
      neckline: 6
    }) +
    // 两只袖子从下面伸上来，双手捧着杯子
    limbU([[6, 140], [12, 118], [26, 100]], 11, sleeve, '#c4a8a8') +
    limbU([[78, 140], [68, 118], [56, 100]], 11, sleeve, '#c4a8a8') +
    `<path d="M30.6 84.4H51.4L49.4 100.6Q41 103.6 32.6 100.6Z" fill="url(#cp7)"/>` +
    `<ellipse cx="41" cy="84.4" rx="10.4" ry="2.6" fill="#f6f4f0"/><ellipse cx="41" cy="84.6" rx="8.8" ry="1.8" fill="#9a7a66"/>` +
    handU({ ...hand, x: 31.8, y: 94, s: 1, rot: 84, fingers: [0.62, 0.68, 0.62, 0.5], spread: 3, thumb: [-50, 0.5] }) +
    handU({ ...hand, x: 50.4, y: 94.4, s: 1, rot: -84, flip: true, fingers: [0.6, 0.66, 0.6, 0.48], spread: 3, thumb: [-50, 0.5] })
  )
}

function secondShotSvg(): string {
  return womanU({
    id: 'p8',
    cx: 81,
    top: 75.9,
    chin: 109.9,
    narrow: 1.1,
    rot: -4,
    turn: -3,
    look: 0.2,
    glam: 0.85,
    eyeK: 1.15,
    puff: 6,
    skin: ['#f9e4dc', '#dcaea4'],
    hair: '#141012',
    hairHi: '#3a3034',
    iris: '#3a2e2a',
    lip: '#e08a8c',
    mouth: 'closed',
    long: 100,
    mane: { w: 26, len: 230 },
    earring: '#ececf0',
    wear: 'knit',
    cloth: '#dcc4c4',
    sw: 112,
    sy: 122,
    neckline: 10
  })
}

/** 绿色对勾放大镜图标（视框 10 × 16）：圆圈 + 下面一截柄，圈里白色对勾 */
const CHECK_PIN_D = `${circleD(5, 5, 4.4)}M4 9.2H6L6.4 15.2Q5 15.9 3.6 15.2Z`

const worldlyBeauty: CoverPresetDef = {
  id: 'cv-zc07',
  name: '世俗美女主妆',
  style: '咖啡店人像 + 抠图大头 · 贴纸标签字',
  tags: ['beauty', 'note'],
  ref: NOTE,
  build: (b) => {
    const pin = { x: 3.4, y: 105.8, w: 10, h: 16, a: 'b' as const, vb: [10, 16] as [number, number], locked: true }
    return makeSpec(b, {
      bg: '#3e3a36',
      photo: photoArt(b, cafeSvg()),
      layers: [
        uCell(b, '人像 2（换图后点「抠图」）', { x: 61, y: 70, w: 39, y2: NOTE, a: 'b' }, secondShotSvg(), { shadow: 1 }),
        rect(b, { name: '黄色胶囊', x: 73.6, y: 53.4, w: 25.4, h: 7.6, a: 'c', r: 3.8, fill: '#fff07a' }),
        text(b, '世俗美', {
          name: '主标题',
          x: 76,
          y: 45,
          a: 'c',
          size: 11,
          fitW: 33.6,
          weight: 900,
          color: '#f43e92',
          stroke: '#151515',
          sw: 0.7,
          stroke2: '#ffffff',
          sw2: 1.3,
          shadow: 1,
          shadowColor: 'rgba(0,0,0,0.35)'
        }),
        text(b, '女主妆', { name: '副标题', x: 86.2, y: 53.4, a: 'c', size: 6, fitW: 23.4, weight: 700, color: '#ffffff', stroke: '#151515', sw: 0.5 }),
        path(b, CHECK_PIN_D, { name: '对勾图标', ...pin, fill: '#2fb44c', stroke: '#ffffff', sw: 0.5 }),
        path(b, 'M2.8 5.2L4.4 7L7.4 3', { name: '对勾', ...pin, stroke: '#ffffff', sw: 0.8 }),
        text(b, '15min超详细', { name: '手写标题', x: 13.4, y: 113.2, a: 'b', pin: 'left', size: 6, fitW: 47.6, font: 'kuaile', weight: 400, color: '#ffffff', stroke: '#151515', sw: 0.55 }),
        text(b, '讲清所有细节', { name: '粉色小字', x: 37.4, y: 120.4, a: 'b', size: 3.4, fitW: 30.4, font: 'marker', weight: 400, color: '#f2806a', stroke: '#ffffff', sw: 0.45 })
      ]
    })
  }
}

export const SHEET29: CoverPresetDef[] = [avoidThis, makeupNote, koreanQuick, cameraReady, newbieMust, makeupLesson, worldlyBeauty]
