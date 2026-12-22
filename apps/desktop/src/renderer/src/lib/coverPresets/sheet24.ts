/**
 * 封面预设 · 第五批 · 穿搭博主横版七款（横版 16:9，参考「排版参考1/封面」的 YouTube 缩略图截图）：
 * 01 改造前后（024711）：浅灰影棚，左右两个全身抠图 + 中间半身主播，胸前白字「第 1 步」，顶上黑色粗字 + 一条黑色弧线箭头；
 * 02 15 分钟（024750）：灰色纹理影棚，中间坐着的抠图人像，左边超大白色数字、右边白色粗字（字压在人前面）；
 * 03 原地踏步（024844）：木柜室内照片（盘腿坐的女生、大收纳袋都在照片里），左上白色圆润两行大字 + 红色手绘弯箭头指着袋子；
 * 04 穿出高级感（024817）：暗调室内，中间半身主播 + 两边四个 T 台模特全身抠图（淡紫 / 白色描边），底部横跨的白色细宋体大字 + 粗斜体小字；
 * 05 穿搭小技巧（024914）：照片拼贴（左大格、顶上两张对比照、右侧两张 + 右上小图）+ 中间抠图女生 + 白边抠图产品盒 + 白描边的黑色手绘箭头；
 * 06 试试这样穿（025018）：纯白底，两组从画面顶上伸下来的裤腿 + 鞋（各一个抠图格），左边黑色手写字；
 * 07 我们的一周（025050）：家里的照片拼贴 + 底部两个抠图人像 + 奶油色超粗大字 + 斜放的白色手写标注 + 右上抠图圣诞老人。
 *
 * 截图自带的视频时长、03 底下的进度条不做；英文标题换成中文，05 产品盒上的品牌字不写（只留一道浅色标签条）。
 * 抠图格：名字带「人像」的换图后点「抠图」按人像抠；「产品 / 美食 / 物件 / 主体」按主体抠
 * （06 的裤腿 + 鞋叫「主体」：白底的穿搭单品图按主体抠更干净）。其余是普通照片格，拼贴的每一格单独换图；02 / 03 / 04 的整张背景是底图。
 *
 * 全身人像的占位是这里自己画的站姿剪影（头、上衣、裤子、鞋分色：一眼看得出「这里放一个人的整身穿搭」），
 * art.ts 的 stand 剪影太宽、看不出腿；半身像用 art 的 bust / bustMale，按「头顶 → 下巴」的高度定大小。
 */
import { grain, scene, svgUrl, type Figure, type Scene } from './art'
import { cell, note, type CellOpt } from './batch5'
import { boardPx, full, fullImage, fullPath, makeSpec, photo, rand, slotPx, text, type Board, type BoxOpt, type CoverPresetDef } from './kit'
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

/**
 * 一层占位插画：Scene 走 art.ts 的 scene()；函数是直接拼的 SVG 片段；
 * { wide, sx, cx } = 这一层 scene 绕竖线 x = cx（画面比例）横向缩放 sx 倍（半身像的肩膀要宽一点）
 */
type Part = Scene | Frag | { wide: Scene; sx: number; cx: number }

const SVG_PREFIX = 'data:image/svg+xml;charset=utf-8,'

/** 几层叠成一张占位图（data URL）：每层 scene 的 id 加上层号前缀（各层的渐变、滤镜 id 会重名） */
function art(parts: Part[], W: number, H: number): string {
  const defs: string[] = []
  const body: string[] = []
  parts.forEach((p, k) => {
    if (typeof p === 'function') {
      body.push(p(W, H))
      return
    }
    const s = 'wide' in p ? p.wide : p
    const svg = decodeURIComponent(scene(s, W, H).slice(SVG_PREFIX.length)).replace(/(id="|url\(#|href="#)/g, `$1p${k}`)
    const m = /<defs>([\s\S]*)<\/defs>([\s\S]*)<\/svg>$/.exec(svg)
    defs.push(m?.[1] ?? '')
    const inner = m?.[2] ?? ''
    body.push('wide' in p ? `<g transform="translate(${n2(p.cx * W)} 0) scale(${p.sx} 1) translate(${n2(-p.cx * W)} 0)">${inner}</g>` : inner)
  })
  return svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>${defs.join('')}</defs>${body.join('')}</svg>`)
}

/** 一格（照片格或抠图格，看名字）：占位插画按格子实际的像素尺寸出图 */
function artCell(b: Board, name: string, box: BoxOpt, parts: Part[], o: CellOpt = {}): CoverImageLayer {
  return photo(b, art(parts, ...slotPx(b, box)), { name, ...box, ...o })
}

/** 半身像抠图格（art 的 bust / bustMale）：sx = 横向放宽几倍（剪影的肩膀比真人窄） */
function bustCell(b: Board, name: string, box: BoxOpt, fig: Figure, sx = 1): CoverImageLayer {
  return artCell(b, name, box, [sx === 1 ? { sky: [], figures: [fig] } : { wide: { sky: [], figures: [fig] }, sx, cx: fig.x }])
}

/** 框的高（参考卡单位） */
function boxH(box: BoxOpt): number {
  return box.h ?? (box.y2 !== undefined ? box.y2 - box.y : box.w)
}

/**
 * 按版面单位画的片段：svg 里的坐标是框内的局部单位（左上 0,0、宽 box.w），按格子宽等比放大。
 * bottom = 贴着格子底边画（格子在更高的版面里往上拉长时，多出来的高度在上面：从画面顶上伸下来的裤腿）；
 * mid = 竖直居中（满版底图：上下多出来的地方接着画墙和地板）
 */
function inUnits(box: BoxOpt, svg: string, anchor: 'top' | 'bottom' | 'mid' = 'top'): Frag {
  return (W, H) => {
    const k = W / box.w
    const rest = H - boxH(box) * k
    const ty = anchor === 'bottom' ? rest : anchor === 'mid' ? rest / 2 : 0
    return `<g transform="translate(0 ${n2(ty)}) scale(${r3(k)})">${svg}</g>`
  }
}

/**
 * art 的半身像放进格子：cx = 脸的中心、top = 头顶、chin = 下巴（参考卡单位）。
 * bust 头发顶在局部 10、下巴在 55；bustMale 头发顶在 12、下巴在 55
 */
function bustAt(box: BoxOpt, cx: number, top: number, chin: number, male = false): { x: number; y: number; h: number } {
  const ch = boxH(box)
  const h = (chin - top) / (male ? 0.43 : 0.45)
  return { x: r3((cx - box.x) / box.w), y: r3((top + (male ? 0.88 : 0.9) * h - box.y) / ch), h: r3(h / ch) }
}

// ---------------------------------------------------------------------------
// 全身站姿剪影（局部坐标 100 × 100：头顶在 y 3.6、脚底在 100、中线 x 50）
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

/** 一身穿搭的颜色：上衣、裤子 / 裙子、肤色、头发（或帽子）、长发、鞋 */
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

/** 站姿剪影放进格子（画面比例：x = 中线、y = 脚底、h = 人高），sx = 横向胖瘦 */
function walker(id: string, f: { x: number; y: number; h: number }, o: Outfit, sx = 1): Frag {
  return (W, H) => {
    const sc = (f.h * H) / 100
    return walkerSvg(id, o, `translate(${n2(f.x * W - 50 * sc * sx)} ${n2(f.y * H - 100 * sc)}) scale(${r3(sc * sx)} ${r3(sc)})`)
  }
}

/** 站姿剪影在格子里的位置：cx / 头顶 / 脚底是参考上量的（参考卡单位） */
function walkerAt(box: BoxOpt, cx: number, top: number, foot: number): { x: number; y: number; h: number } {
  const ch = boxH(box)
  return { x: r3((cx - box.x) / box.w), y: r3((foot - box.y) / ch), h: r3((foot - top) / 0.964 / ch) }
}

/** 全身人像抠图格：一个站姿剪影 */
function walkerCell(b: Board, name: string, box: BoxOpt, id: string, f: { x: number; y: number; h: number }, o: Outfit, sx = 1, opt: CellOpt = {}): CoverImageLayer {
  return artCell(b, name, box, [walker(id, f, o, sx)], opt)
}

// ---------------------------------------------------------------------------
// 箭头
// ---------------------------------------------------------------------------

/** 箭头的两撇（线稿，fullPath 用）：tip = 箭尖，from = 箭杆上靠近箭尖的一点（定方向），len = 撇长，deg = 张角 */
function headD(tip: Pt, from: Pt, len: number, deg = 34): string {
  const a = Math.atan2(tip[1] - from[1], tip[0] - from[0])
  const s = (deg * Math.PI) / 180
  const p = (d: number): string => `${n2(tip[0] - Math.cos(a + d) * len)} ${n2(tip[1] - Math.sin(a + d) * len)}`
  return `M${p(s)}L${n2(tip[0])} ${n2(tip[1])}L${p(-s)}`
}

/** 实心三角箭头（fullPath 用）：base = 底边中点，方向从 from 指向 base，len = 长，half = 底边半宽 */
function triD(base: Pt, from: Pt, len: number, half: number): string {
  const a = Math.atan2(base[1] - from[1], base[0] - from[0])
  const ux = Math.cos(a)
  const uy = Math.sin(a)
  return (
    `M${n2(base[0] + ux * len)} ${n2(base[1] + uy * len)}` +
    `L${n2(base[0] - uy * half)} ${n2(base[1] + ux * half)}L${n2(base[0] + uy * half)} ${n2(base[1] - ux * half)}Z`
  )
}

// ---------------------------------------------------------------------------
// 占位图形
// ---------------------------------------------------------------------------

/** 一只鞋的配色：鞋面、包头 / 后跟的拼色、鞋底、鞋带、鞋口（露出的袜子） */
type ShoeColors = { upper: string; overlay: string; sole: string; lace: string; collar: string; chunky?: boolean; accent?: string; line?: string }

/**
 * 斜前方看的一只运动鞋（鞋头朝右下，局部 100 × 60），按框画到 [x0, x1] × [y0, y1]（单位）。
 * chunky = 厚底跑鞋（鞋底高一截，侧面一道亮色的线）
 */
function shoeSvg(x0: number, x1: number, y0: number, y1: number, c: ShoeColors): string {
  const sole = c.chunky ? 'M1 38C1 52 6 58 16 58H88C96 58 100 52 99 40Z' : 'M1 44C1 52 6 58 16 58H88C96 58 100 52 99 44Z'
  return (
    `<g transform="translate(${n2(x0)} ${n2(y0)}) scale(${r3((x1 - x0) / 100)} ${r3((y1 - y0) / 60)})">` +
    `<path d="${sole}" fill="${c.sole}"/>` +
    `<path d="M3 45C2 32 5 18 11 10C15 5 25 3 33 6C40 9 46 14 54 17C66 21 80 24 90 28C96 31 99.5 38 99 45Z" fill="${c.upper}" stroke="${c.line ?? 'none'}" stroke-width="1.2"/>` +
    `<path d="M72 22C82 24 91 28 96 33C98.5 37 99 42 98 45H74C68 40 67 28 72 22Z" fill="${c.overlay}"/>` +
    `<path d="M3 45C2 34 5 22 11 13L20 15C16 25 15.5 37 17.5 45Z" fill="${c.overlay}"/>` +
    `<path d="M12 11C16 6 26 5 32 8C30 12 22 14 14 13Z" fill="${c.collar}"/>` +
    `<path d="M37 11L43 8M42 14.6L49 11.6M47.4 17.6L55 15M53 20L60.6 17.8" stroke="${c.lace}" stroke-width="2.4" stroke-linecap="round"/>` +
    (c.chunky ? `<path d="M8 41C30 37 60 38 96 42" stroke="${c.accent ?? '#c8ccd2'}" stroke-width="2.2" fill="none"/>` : '') +
    `</g>`
  )
}

/**
 * 03 的整张照片（版面单位，宽 100、高 56.25，上下可以接着画）：一排竖向木板柜门（木纹 + 门缝）、右边一格凹进去的开放格（搁板上几本书）、
 * 柜脚踢脚线，浅色木地板；左下一个拉开口的大收纳袋（浅灰绗缝面料、口子里一堆衣服），右边盘腿坐着的长发女生（玫红上衣、粉色裤子）
 */
function roomSvg(): string {
  const r = rand(31)
  let grainD = ''
  for (let i = 0; i < 46; i += 1) {
    const x = r() * 100
    grainD += `M${n2(x)} -60C${n2(x + (r() - 0.5))} 0 ${n2(x + (r() - 0.5))} 18 ${n2(x)} 30`
  }
  let books = ''
  let bx = 59.5
  for (const [w, h, c] of [
    [0.8, 5.6, '#e9e3d8'],
    [0.6, 5, '#6d7684'],
    [1, 6.2, '#d9cfbf'],
    [0.7, 4.8, '#3f3a36'],
    [0.9, 5.6, '#efe9de']
  ] as Array<[number, number, string]>) {
    books += `<rect x="${n2(bx)}" y="${n2(12.4 - h)}" width="${w}" height="${h}" fill="${c}"/>`
    bx += w + 0.15
  }
  const seams = [22.8, 57, 68.5, 77.2, 97.2].map((x) => `M${x} -60V30`).join('')
  const bag = 'M8.5 55.6C6.4 50 6.8 41 9 36.6C11 33 14 31.5 18 31C26 29.6 38 28 46 29.6C50 30.4 52 33 52.6 37C53.4 43 53.2 50 52 55.6Z'
  const mouth = 'M9.8 36.2C16 32.2 32 29.6 47.2 31.2C49.2 31.6 50.2 33.4 50 35.2C44 38.6 26 40.2 10.8 39.8Z'
  const clothes: Array<[number, number, number, number, string]> = [
    [18.6, 33.6, 5.2, 2.6, '#ece4d6'],
    [29.6, 32.2, 6.6, 2.6, '#a66e48'],
    [40.4, 33, 5.6, 2.4, '#c8946a'],
    [47, 33.2, 2.6, 1.8, '#ddd4c6'],
    [15.6, 37.6, 6, 2, '#1e1d22'],
    [28.6, 37.2, 6.4, 2, '#7a4a30'],
    [41.6, 36.4, 5, 1.8, '#2a2826']
  ]
  return (
    `<defs><linearGradient id="xwd" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d2aa7f"/><stop offset="1" stop-color="#b98c61"/></linearGradient>` +
    `<linearGradient id="xfl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#dcc7ab"/><stop offset="1" stop-color="#c9ae8e"/></linearGradient>` +
    `<linearGradient id="xbag" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#eeebe6"/><stop offset="1" stop-color="#b9b3aa"/></linearGradient>` +
    `<linearGradient id="xpk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e2adab"/><stop offset="1" stop-color="#c98e8e"/></linearGradient>` +
    `<pattern id="xqt" width="0.4" height="0.4" patternUnits="userSpaceOnUse"><circle cx="0.2" cy="0.2" r="0.075" fill="#8a857c" fill-opacity="0.5"/></pattern>` +
    `<clipPath id="xmo"><path d="M9 36.4C15 30 32 27.6 48 29.6C50.6 30.4 51 33.4 50.4 35.4C44 39 26 40.6 10.6 40.2Z"/></clipPath></defs>` +
    // 柜子、开放格、踢脚线、地板
    `<rect x="0" y="-60" width="100" height="90" fill="url(#xwd)"/>` +
    `<path d="${grainD}" fill="none" stroke="#e6c49c" stroke-opacity="0.35" stroke-width="0.18"/>` +
    `<rect x="57" y="-60" width="11.5" height="90" fill="#86623f"/><rect x="57" y="-60" width="11.5" height="63.4" fill="#6a4c30"/>` +
    books +
    `<rect x="57" y="12.4" width="11.5" height="1.1" fill="#d8b68e"/>` +
    `<path d="${seams}" stroke="#946c48" stroke-width="0.4"/>` +
    `<rect x="0" y="30" width="100" height="3.9" fill="#b5895c"/>` +
    `<rect x="0" y="33.9" width="100" height="90" fill="url(#xfl)"/><rect x="0" y="33.5" width="100" height="0.45" fill="#8d673f"/>` +
    `<path d="M0 38H100M0 44.4H100M0 51.8H100" stroke="#c5aa88" stroke-width="0.18"/>` +
    // 收纳袋
    `<ellipse cx="30" cy="55.4" rx="24" ry="1.4" fill="#8a7458" opacity="0.4"/>` +
    `<path d="${bag}" fill="url(#xbag)"/><path d="${bag}" fill="url(#xqt)"/>` +
    `<path d="${mouth}" fill="#2a2420"/>` +
    `<g clip-path="url(#xmo)">${clothes.map(([x, y, rx, ry, c]) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${c}"/>`).join('')}</g>` +
    `<path d="M10.8 39.8C26 40.2 44 38.6 50 35.2" fill="none" stroke="#9c978e" stroke-width="0.3"/>` +
    `<path d="M7.6 36.8C6.6 38 6.4 40 7 41.4" fill="none" stroke="#a8a299" stroke-width="0.6" stroke-linecap="round"/>` +
    `<rect x="49.3" y="33.6" width="0.8" height="2.6" rx="0.3" fill="#8e8a82"/>` +
    // 盘腿坐的女生：后面的长发 → 腿 → 上衣 → 脖子、脸 → 头发
    `<path d="M68 5C68 0 79 0 79 5L81.5 22C82 28 81.5 32 80.5 35H66.5C65.5 32 65 28 65.5 22Z" fill="#2c1f1a"/>` +
    `<path d="M66 36C58 36.5 52 40 50.4 46C49.6 50 51 53.5 55 54.5L70 56.6H77L92 54.5C96 53.5 97.8 50 97.2 46C96 40 89 36.5 81 36Z" fill="url(#xpk)"/>` +
    `<path d="M58 50.5C64 49 70 49.6 73.5 51.6C77 49.6 83 49 89 50.5" fill="none" stroke="#b97e80" stroke-width="0.3"/>` +
    `<path d="M66 16.6C68 15.4 71 15 73.5 15C76 15 79 15.4 81 16.6C83 17.6 84 20 84.2 23L84.6 33C84.6 36 83.6 38 82 38.6L76 39.6H71L65 38.6C63.4 38 62.4 36 62.4 33L62.8 23C63 20 64 17.6 66 16.6Z" fill="#a8305a"/>` +
    `<path d="M66.4 24C66.6 30 67.2 35 68.6 38.4M80.6 24C80.4 30 79.8 35 78.4 38.4" fill="none" stroke="#86224a" stroke-width="0.3"/>` +
    `<ellipse cx="73.5" cy="38.4" rx="2.8" ry="1.6" fill="#d6a688"/>` +
    `<rect x="72" y="10.5" width="3" height="5" fill="#d0a080"/>` +
    `<ellipse cx="73.5" cy="7.2" rx="3.9" ry="5.1" fill="#dcac8c"/>` +
    `<path d="M69.4 7C69.4 1.6 77.6 1.6 77.6 7C76.4 4.4 71 4.2 69.4 7Z" fill="#2c1f1a"/>` +
    `<path d="M69.8 5.4C68.2 12 67.2 22 67.6 34.6L70.2 34.4C69.8 24 70.2 14 71.2 8Z" fill="#33241d"/>`
  )
}

/** 05 的产品盒（局部单位，框 20.5 × 15）：酒红色盒子（正面 + 侧面 + 一道浅色标签条），左边一片肤色硅胶贴、前面一片扁的 */
const CAKE_BOX =
  `<defs><linearGradient id="xbx" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8e1a2e"/><stop offset="1" stop-color="#5c0c1c"/></linearGradient>` +
  `<radialGradient id="xdm" cx="0.38" cy="0.35" r="0.7"><stop offset="0" stop-color="#fbe2ce"/><stop offset="1" stop-color="#d9a07e"/></radialGradient></defs>` +
  `<path d="M6.4 0.8H19.2L20.2 1.5V14.2L19.2 13.6H6.4Z" fill="#4a0812"/>` +
  `<rect x="6.4" y="0.8" width="12.8" height="12.8" fill="url(#xbx)"/>` +
  `<rect x="8.6" y="5.1" width="8.4" height="1.3" rx="0.3" fill="#f3e6df"/>` +
  `<rect x="11" y="7.2" width="3.6" height="0.45" fill="#e6cfc6"/>` +
  `<ellipse cx="4.4" cy="9.8" rx="3.4" ry="3.9" fill="url(#xdm)"/>` +
  `<ellipse cx="11" cy="13.5" rx="5.2" ry="1.15" fill="#e7b591"/>` +
  `<ellipse cx="10.4" cy="13.2" rx="3.2" ry="0.42" fill="#f6d8c2"/>`

/** 06 左边一组（局部单位，框 36 × 49.5）：齐膝的黑色宽短裤（毛边裤脚）、小腿、堆堆袜、一双白色德训鞋（包头、后跟拼灰色麂皮，焦糖色生胶底） */
function shortsSvg(): string {
  const r = rand(7)
  let hair = ''
  for (const [x0, x1] of [
    [6.8, 11],
    [21, 25.5]
  ] as Array<[number, number]>) {
    for (let i = 0; i < 26; i += 1) {
      const x = x0 + (x1 - x0) * r()
      const y = 22.5 + 8.5 * r()
      hair += `M${n2(x)} ${n2(y)}l${n2((r() - 0.5) * 0.3)} ${n2(0.5 + r() * 0.5)}`
    }
  }
  const hem = Array.from({ length: 23 }, (_, i) => `L${n2(35 - i * 1.53)} ${n2(22 + (i % 2 ? 0.5 : 0) + (i % 5 === 2 ? 0.3 : 0))}`).join('')
  const trainer: ShoeColors = { upper: '#f4f4f2', overlay: '#cdc8c1', sole: '#c48f54', lace: '#dccfb2', collar: '#e4e4e4', line: '#b4afa8' }
  return (
    `<defs><linearGradient id="xsk" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#a87656"/><stop offset="0.5" stop-color="#cf9f7f"/><stop offset="1" stop-color="#a87656"/></linearGradient></defs>` +
    // 小腿（上粗下细）+ 腿毛
    `<path d="M6.3 21L11.6 21L11.2 30L10.9 33.5L7.8 33.5L7.4 30Z" fill="url(#xsk)"/>` +
    `<path d="M20.4 21L26 21L25.6 30L25.3 33.5L21.6 33.5L21.1 30Z" fill="url(#xsk)"/>` +
    `<path d="${hair}" stroke="#6a4630" stroke-opacity="0.55" stroke-width="0.12" fill="none"/>` +
    // 堆堆袜
    `<path d="M7.5 31.2H11.4L11.7 40H7.3Z" fill="#f6f6f6"/><path d="M21.1 31.2H25.4L25.7 40H20.9Z" fill="#f6f6f6"/>` +
    `<path d="M7.6 33H11.4M7.5 35H11.5M21.2 33H25.4M21.1 35H25.5M7.4 37H11.6M21 37H25.6" stroke="#d4d4d6" stroke-width="0.25"/>` +
    // 短裤：从画面顶上一直到膝盖，裤脚毛边
    `<path d="M1.5 -80H35.2L35 22${hem}L1.6 22Z" fill="#141414"/>` +
    `<path d="M19.2 4C19.4 10 19.8 16 19.6 22.4M8 10C7.6 14 7.2 18 7 22.4M29 8C29.6 13 30 18 30.2 22.4" fill="none" stroke="#2e2e30" stroke-width="0.3"/>` +
    // 一双德训鞋：后面那只（右脚）先画，前面那只压在上面
    shoeSvg(19.4, 33.4, 37.4, 47.6, trainer) +
    shoeSvg(6.4, 21.4, 37.4, 48.8, trainer)
  )
}

/** 06 右边一组（局部单位，框 38 × 48.5）：一双红色厚底跑鞋，拖地的黑色阔腿裤压在鞋面上（裤脚堆起来） */
function pantsSvg(): string {
  const runner: ShoeColors = { upper: '#ee2a30', overlay: '#c8141e', sole: '#d41e26', lace: '#b0101a', collar: '#2a2a2e', chunky: true, accent: '#c4c8ce' }
  return (
    shoeSvg(15.8, 36.4, 34.6, 46.6, runner) +
    `<path d="M15.8 46.4H36.4" stroke="#2a2a30" stroke-width="0.7"/>` +
    shoeSvg(4.2, 26, 34, 47.4, runner) +
    `<path d="M4.6 47.2H25.6" stroke="#2a2a30" stroke-width="0.7"/>` +
    `<path d="M0.8 -80H33.5L33.6 32.4C33.8 34.4 33 36.2 31 36.4C28 36.8 25 37 22 36.6C20 36.4 19 35.6 17.6 35.6C15.6 35.6 14 36.8 11 37.4C8 37.8 4.6 37.2 2.6 36C1.2 35.2 0.8 33.8 0.9 32.4Z" fill="#141416"/>` +
    `<path d="M17.4 18C17.6 24 17.6 30 17.6 36.2M6 6C6.4 14 7 22 6.6 30M27 4C27.6 14 28.4 24 28 32M3 33.5C6 35.6 10 36 13.4 35M21 35.4C24.6 36.2 28.6 36 32 34" fill="none" stroke="#2c2c30" stroke-width="0.32"/>`
  )
}

/** 07 的一盘烤菜（局部单位，框 19.5 × 14.6）：浅灰方烤盘里一整块金黄的烤蛋饼，点点红椒、绿叶 */
function dishSvg(): string {
  const r = rand(5)
  const cols = ['#e3862c', '#d4462a', '#f9d474', '#6d8f3c', '#e3862c']
  let dots = ''
  for (let i = 0; i < 70; i += 1) {
    const x = 2.4 + 14.7 * r()
    const y = 2.2 + 10.2 * r()
    const rr = 0.15 + 0.4 * r()
    dots += `<ellipse cx="${n2(x)}" cy="${n2(y)}" rx="${n2(rr)}" ry="${n2(rr * 0.75)}" fill="${cols[Math.floor(r() * cols.length)] ?? '#e3862c'}"/>`
  }
  return (
    `<defs><radialGradient id="xegg" cx="0.45" cy="0.4" r="0.7"><stop offset="0" stop-color="#ffd65a"/><stop offset="1" stop-color="#e49a2a"/></radialGradient></defs>` +
    `<rect x="0.3" y="0.3" width="18.9" height="14" rx="2.4" fill="#e9e6e1" stroke="#cbc5bd" stroke-width="0.3"/>` +
    `<rect x="1.9" y="1.7" width="15.7" height="11.2" rx="1.4" fill="url(#xegg)"/>` +
    dots
  )
}

/** 07 的圣诞老人（局部单位，框 11.4 × 23.5）：红帽白边 + 白绒球、圆脸红脸蛋、大白胡子、红衣服中间一道白毛边 + 黑腰带金扣 */
const SANTA =
  `<g transform="scale(0.114)">` +
  `<path d="M10 128C12 106 28 96 50 96C72 96 88 106 90 128L96 206H4Z" fill="#d62a2a"/>` +
  `<path d="M44 100H56V206H44Z" fill="#f6f2ec"/>` +
  `<rect x="6" y="166" width="88" height="12" fill="#2a1e1a"/><rect x="42" y="164" width="16" height="16" rx="2" fill="#f2c040"/>` +
  `<ellipse cx="50" cy="62" rx="22" ry="18" fill="#f7cdb0"/>` +
  `<circle cx="34" cy="68" r="6" fill="#f2a0a0" opacity="0.7"/><circle cx="66" cy="68" r="6" fill="#f2a0a0" opacity="0.7"/>` +
  `<circle cx="42" cy="58" r="2.6" fill="#2a1a14"/><circle cx="58" cy="58" r="2.6" fill="#2a1a14"/>` +
  `<path d="M22 66C20 100 34 124 50 126C66 124 80 100 78 66C72 80 62 84 50 84C38 84 28 80 22 66Z" fill="#ffffff" stroke="#e2dcd4" stroke-width="1.5"/>` +
  `<path d="M34 74C40 66 47 68 50 73C53 68 60 66 66 74C60 80 54 79 50 77C46 79 40 80 34 74Z" fill="#ffffff" stroke="#e2dcd4" stroke-width="1"/>` +
  `<ellipse cx="50" cy="70" rx="4.5" ry="3.8" fill="#eaa088"/>` +
  `<path d="M22 46C22 22 40 6 62 8C78 10 90 22 92 40L80 46Z" fill="#d62a2a"/>` +
  `<rect x="16" y="38" width="70" height="14" rx="7" fill="#ffffff"/>` +
  `<circle cx="91" cy="40" r="8" fill="#ffffff"/></g>`

// ---------------------------------------------------------------------------
// 01 改造前后：浅灰影棚底；左右两个全身抠图（左蓝背心、右棕外套蓝帽），中间半身主播（黑 T 恤）胸前白色粗字「第 1 步」；
// 顶上左右两个黑色粗字，中间一条黑色粗弧线箭头从左拱到右
// ---------------------------------------------------------------------------
const beforeAfter: CoverPresetDef = {
  id: 'cv-x01',
  name: '改造前后',
  style: '影棚灰 · 三人抠图 · 弧线箭头',
  tags: ['beauty', 'vs', 'wide'],
  wide: true,
  build: (b) => {
    const ink = '#111111'
    const big = { size: 5.6, fitW: 17, weight: 900, color: ink }
    const ctrl: Pt = [50, -2.2]
    const end: Pt = [68.2, 9.6]
    const left: BoxOpt = { x: 3, y: 6, w: 24, y2: WIDE }
    const right: BoxOpt = { x: 73, y: 6, w: 24, y2: WIDE }
    const host: BoxOpt = { x: 24, y: 8, w: 52, y2: WIDE }
    return makeSpec(b, {
      bg: '#e2e2e4',
      layers: [
        full(b, { name: '影棚底', fill: '#f4f4f5', fill2: '#cfcfd3', radial: true }),
        text(b, '改造前', { name: '标题（左）', x: 16.2, y: 5.4, ...big }),
        text(b, '改造后', { name: '标题（右）', x: 84.3, y: 5.4, ...big }),
        fullPath(b, `M29 11.8Q${ctrl[0]} ${ctrl[1]} ${end[0]} ${end[1]}`, { name: '弧线箭头', stroke: ink, sw: 1.1 }),
        fullPath(b, triD(end, ctrl, 3.2, 2), { name: '箭头尖', fill: ink }),
        walkerCell(b, '人像 2（换图后点「抠图」）', left, 'xw1', walkerAt(left, 14.5, 9.4, 55.2), {
          top: '#2747b8',
          bottom: '#17171b',
          hair: '#1a1410',
          shoes: '#e4e4e4'
        }),
        walkerCell(b, '人像 3（换图后点「抠图」）', right, 'xw2', walkerAt(right, 83.7, 9.1, 54.6), {
          top: '#8a5a32',
          bottom: '#151517',
          hair: '#2440b4',
          shoes: '#0c0c0c'
        }),
        bustCell(b, '人像（换图后点「抠图」）', host, { kind: 'bustMale', ...bustAt(host, 49.5, 10.9, 23.6, true), tone: ['#2a2420', '#0c0c0e'] }, 1.35),
        text(b, '第 1 步', { name: '胸前字', x: 50, y: 38.9, size: 4.6, fitW: 15, weight: 900, color: '#ffffff' })
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 02 15 分钟：暖灰色的斑驳影棚布（底图：明暗几团 + 颗粒），中间坐着的抠图人像（红发、灰风衣）；
// 左边白色超大粗数字、右边白色粗字，都压在人前面（参考里数字的圆肚子盖着风衣边）
// ---------------------------------------------------------------------------
const fifteen: CoverPresetDef = {
  id: 'cv-x02',
  name: '15 分钟',
  style: '灰色影棚 · 超大数字 · 抠图人像',
  tags: ['beauty', 'wide'],
  wide: true,
  build: (b) => {
    const host: BoxOpt = { x: 22, y: 1, w: 56, y2: WIDE }
    const white = '#f7f7f5'
    const gh = Math.round((540 * b.H) / 100)
    return makeSpec(b, {
      bg: '#7a756f',
      photo: scene(
        {
          sky: ['#8c877f', '#7c776f', '#6a665f'],
          glow: [
            { x: 0.18, y: 0.22, r: 0.36, color: 'rgba(178,172,162,0.6)' },
            { x: 0.82, y: 0.78, r: 0.4, color: 'rgba(70,66,60,0.45)' },
            { x: 0.6, y: 0.35, r: 0.3, color: 'rgba(150,144,136,0.35)' },
            { x: 0.1, y: 0.9, r: 0.3, color: 'rgba(80,76,70,0.35)' }
          ],
          vignette: 0.35
        },
        ...boardPx(b)
      ),
      layers: [
        fullImage(grain(540, gh, { alpha: 0.5, freq: 0.014, seed: 5 }), { name: '斑驳纹理', blend: 'multiply', opacity: 0.6 }),
        fullImage(grain(540, gh, { alpha: 0.25, freq: 0.85, seed: 8 }), { name: '颗粒', blend: 'multiply' }),
        bustCell(b, '人像（换图后点「抠图」）', host, { kind: 'bust', ...bustAt(host, 49.5, 3.1, 18.5), tone: ['#7c1f1a', '#686259'] }, 1.12),
        text(b, '15', { name: '大数字', x: 1.3, y: 25.4, pin: 'left', size: 30, fitW: 33, weight: 700, color: white }),
        text(b, '分钟', { name: '单位', x: 66, y: 27.4, pin: 'left', size: 10, fitW: 21, weight: 700, color: white })
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 03 原地踏步：木柜室内照片当底图（右边盘腿坐的女生、左下一个拉开口的大收纳袋都在照片里）；
// 左上白色圆润粗字两行（带一圈柔和的暗影），第二行字尾一支红色手绘弯箭头往下指着袋子
// ---------------------------------------------------------------------------
const stuck: CoverPresetDef = {
  id: 'cv-x03',
  name: '这件事让你原地踏步',
  style: '室内照片 · 红色手绘箭头',
  tags: ['beauty', 'daily', 'wide'],
  wide: true,
  build: (b) => {
    const big = { pin: 'left' as const, font: 'douyin', weight: 700, color: '#ffffff', shadow: 1.8, shadowColor: 'rgba(50,25,5,0.55)', sy: 0.2 }
    const red = '#e3262a'
    const tip: Pt = [53.4, 30.2]
    return makeSpec(b, {
      bg: '#c49a70',
      photo: art([inUnits({ x: 0, y: 0, w: 100, h: WIDE }, roomSvg(), 'mid')], ...boardPx(b)),
      layers: [
        text(b, '这件事', { name: '主标题（上）', x: 8.3, y: 11.4, size: 10, fitW: 30, ...big }),
        text(b, '让你原地踏步', { name: '主标题（下）', x: 8.5, y: 22, size: 7.7, fitW: 46, ...big }),
        fullPath(b, `M56.2 19.6C59.2 21.8 58.8 26.8 ${tip[0]} ${tip[1]}${headD(tip, [55.2, 29], 1.7, 40)}`, {
          name: '红色弯箭头',
          stroke: red,
          sw: 0.55,
          shadow: 0.5,
          shadowColor: 'rgba(60,20,10,0.35)'
        })
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 04 穿出高级感：暗调室内（右上一扇亮窗、底下两团白色沙发）；中间半身主播（酒红露肩裙）抠图，两边四个 T 台模特全身抠图
// （白 / 淡紫两种描边）；底部白色细宋体大字横跨整张、压在人前面，下面一行白色粗斜体小字
// ---------------------------------------------------------------------------
const elevate: CoverPresetDef = {
  id: 'cv-x04',
  name: '穿出高级感',
  style: '暗调 · T 台模特描边 · 细宋大字',
  tags: ['beauty', 'dark', 'wide'],
  wide: true,
  build: (b) => {
    const model = (n: number, box: BoxOpt, cx: number, top: number, foot: number, sx: number, o: Outfit, edge: string, ew: number): CoverImageLayer =>
      walkerCell(b, `人像 ${n}（换图后点「抠图」）`, box, `xm${n}`, walkerAt(box, cx, top, foot), o, sx, { edge, ew })
    const host: BoxOpt = { x: 26, y: 0, w: 48, y2: WIDE }
    return makeSpec(b, {
      bg: '#231c1b',
      photo: scene(
        {
          sky: ['#3a3330', '#2e2826', '#1c1818'],
          glow: [
            { x: 0.66, y: 0.1, r: 0.16, sy: 0.45, color: 'rgba(214,218,228,0.4)' },
            { x: 0.12, y: 0.32, r: 0.1, sy: 2, color: 'rgba(200,190,180,0.22)' },
            { x: 0.24, y: 0.95, r: 0.15, sy: 0.7, color: 'rgba(236,234,230,0.75)' },
            { x: 0.73, y: 0.93, r: 0.11, sy: 0.8, color: 'rgba(230,228,224,0.6)' }
          ],
          vignette: 0.4
        },
        ...boardPx(b)
      ),
      layers: [
        model(2, { x: -1, y: 0, w: 17, y2: WIDE }, 7, 0.3, 54.6, 0.8, { top: '#5a1c22', bottom: '#6a6a22', skin: '#e0b89c', hair: '#4a2a1c', shoes: '#3a2a1c' }, '#ffffff', 0.5),
        model(3, { x: 14.5, y: 0, w: 13, y2: WIDE }, 21, 0.5, 54.6, 0.6, { top: '#e8503e', bottom: '#6c5cc6', skin: '#3a2418', hair: '#120c0a', shoes: '#f2f2f2' }, '#cdbcf4', 0.9),
        model(4, { x: 63.5, y: 0, w: 23, y2: WIDE }, 75, 1, 55, 0.95, { top: '#4a2c70', bottom: '#6cb0a0', skin: '#e2b896', hair: '#1a120e', shoes: '#c8c8cc' }, '#d9cdf6', 0.8),
        model(5, { x: 84, y: 0, w: 16, y2: WIDE }, 92.5, 0.5, 55.5, 0.8, { top: '#f4a0aa', bottom: '#5a1a20', skin: '#3a2418', hair: '#120c0a', shoes: '#2a1214' }, '#ffffff', 0.5),
        bustCell(b, '人像（换图后点「抠图」）', host, { kind: 'bustMale', ...bustAt(host, 49.5, 0.6, 18.5, true), tone: ['#151010', '#3c1622'] }, 1.05),
        text(b, '穿出高级感', {
          name: '主标题',
          x: 50,
          y: 36.8,
          size: 15,
          fitW: 88,
          ls: 2.6,
          font: 'serif',
          weight: 300,
          color: '#ffffff',
          shadow: 1.2,
          shadowColor: 'rgba(0,0,0,0.45)'
        }),
        text(b, '现在就开始！', { name: '副标题', x: 47.5, y: 49.2, size: 3.8, fitW: 24, weight: 900, italic: true, color: '#ffffff', shadow: 0.8, shadowColor: 'rgba(0,0,0,0.5)' })
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 05 穿搭小技巧：照片拼贴（左边一大格、顶上两张对比照、右侧两张竖条 + 右上一张小图），中间抠图女生压在拼贴上，
// 左边一个白边抠图产品盒；白色圆润粗字 + 白色斜体小字；几支白描边的黑色手绘弯箭头（顶上两张对比照中间那支最粗）
// ---------------------------------------------------------------------------
const styleTips: CoverPresetDef = {
  id: 'cv-x05',
  name: '穿搭小技巧',
  style: '照片拼贴 · 抠图人像 + 产品 · 手绘箭头',
  tags: ['beauty', 'vlog', 'wide'],
  wide: true,
  build: (b) => {
    const host: BoxOpt = { x: 28, y: 9, w: 44, y2: WIDE }
    const prod: BoxOpt = { x: 16, y: 21.5, w: 20.5, h: 15, rot: -2 }
    const wood: Scene = { sky: ['#c4925f', '#8c6542'], glow: [{ x: 0.5, y: 0.3, r: 0.5, color: 'rgba(255,230,190,0.3)' }] }
    const black: Outfit = { top: '#202024', bottom: '#141416', hair: '#2a1e18', long: true }
    // 左大格：腰上系着蓝毛衣的一大块（从画面顶上垂下来）
    const sweater: Frag = (W, H) =>
      `<path d="M${n2(0.2 * W)} 0H${n2(0.92 * W)}C${n2(0.96 * W)} ${n2(0.2 * H)} ${n2(0.9 * W)} ${n2(0.36 * H)} ${n2(0.82 * W)} ${n2(0.44 * H)}C${n2(0.72 * W)} ${n2(0.4 * H)} ${n2(0.64 * W)} ${n2(0.3 * H)} ${n2(0.58 * W)} ${n2(0.18 * H)}L${n2(0.26 * W)} ${n2(0.1 * H)}Z" fill="#3454d4"/>`
    // 手绘箭头：d = 箭杆（版面单位），tip / from = 箭尖和它前面一点（定撇的方向）
    const arrows: Array<{ d: string; tip: Pt; from: Pt; sw: number }> = [
      { d: 'M3 35.6C1.6 38.6 2.6 41.8 6 42.4C8.4 42.8 10.6 42.2 12.6 41.4', tip: [12.6, 41.4], from: [10.6, 42.2], sw: 0.5 },
      { d: 'M46.4 7.2C49 7 52 7 55.2 7.1', tip: [55.2, 7.1], from: [53, 7.1], sw: 0.9 },
      { d: 'M81 14.6C83.4 16.4 83 19.6 80.6 21.2C79.8 21.8 78.8 22.2 77.8 22.4', tip: [77.8, 22.4], from: [79.4, 21.9], sw: 0.5 },
      { d: 'M78.6 36.4C77.4 34.6 79 32.6 80.8 33.6C82.6 34.6 81.4 37 80 35.6C79 34.2 80.6 30.6 85.6 29.6', tip: [85.6, 29.6], from: [83.4, 30.2], sw: 0.5 }
    ]
    const arrowD = (a: (typeof arrows)[number]): string => a.d + headD(a.tip, a.from, a.sw > 0.6 ? 2 : 1.5)
    return makeSpec(b, {
      bg: '#cdcdcf',
      layers: [
        full(b, { name: '底色', fill: '#d6d6d8', fill2: '#bdbdc0', radial: true }),
        artCell(b, '照片 1（左大格）', { x: 0, y: 0, w: 35.8, h: WIDE }, [
          { sky: ['#d8d8d6', '#c4c2bc'], ground: { y: 0.72, top: '#cac7c1', bottom: '#b0aca4' } },
          walker('x5a', { x: 0.52, y: 1.02, h: 2.05 }, { top: '#3454d4', bottom: '#d2cab4', shoes: '#141414' }, 1.6),
          sweater
        ]),
        artCell(b, '照片 2（对比 · 前）', { x: 35.8, y: 0, w: 15.2, h: 18.9 }, [wood, walker('x5b', { x: 0.5, y: 1.42, h: 1.45 }, black)]),
        artCell(b, '照片 3（对比 · 后）', { x: 51, y: 0, w: 15.3, h: 18.9 }, [wood, walker('x5c', { x: 0.5, y: 1.42, h: 1.45 }, black, 0.92)]),
        artCell(b, '照片 4（右）', { x: 66.3, y: 0, w: 17.3, h: WIDE }, [
          { sky: ['#ecebe8', '#d6d3ce'], ground: { y: 0.86, top: '#c8c2b8', bottom: '#b0aaa0' } },
          walker('x5d', { x: 0.5, y: 0.97, h: 0.9 }, { top: '#f2f0ea', bottom: '#17171c', hair: '#1a1410', long: true }),
          { sky: [], things: [{ kind: 'handbag', x: 0.3, y: 0.84, h: 0.2, color: '#f0eadc', color2: '#d4cab6', accent: '#c4b496' }] }
        ]),
        artCell(b, '照片 5（右）', { x: 83.6, y: 0, w: 16.4, h: WIDE }, [
          { sky: ['#f2f2f0', '#dedcd8'], ground: { y: 0.9, top: '#d4cfc6', bottom: '#beb8ae' } },
          walker('x5e', { x: 0.5, y: 0.99, h: 0.8 }, { top: '#f2e08a', bottom: '#ece6d4', hair: '#3a2a20', shoes: '#2a2a2a' }),
          { sky: [], things: [{ kind: 'handbag', x: 0.48, y: 0.56, h: 0.13, color: '#a8c8ea', color2: '#7aa4d0', accent: '#e8eef4' }] }
        ]),
        cell(b, '照片 6（右上小图）', { x: 83.6, y: 0, w: 11.6, h: 16.7 }, {
          sky: ['#f6f4f0', '#e8e4de'],
          things: [{ kind: 'jeans', x: 0.5, y: 1.02, h: 0.9, color: '#dbb998', color2: '#c6a27c', accent: '#b08a64' }]
        }),
        bustCell(b, '人像（换图后点「抠图」）', host, { kind: 'bust', ...bustAt(host, 51, 10.9, 28.9), tone: ['#2a1e18', '#141416'] }, 1.05),
        artCell(b, '产品（换图后点「抠图」）', prod, [inUnits(prod, CAKE_BOX)], { edge: '#ffffff', ew: 0.8 }),
        ...arrows.flatMap((a, i) => [
          fullPath(b, arrowD(a), { name: `箭头白边 ${i + 1}`, stroke: '#ffffff', sw: a.sw > 0.6 ? 2.6 : 2.2 }),
          fullPath(b, arrowD(a), { name: `手绘箭头 ${i + 1}`, stroke: '#141414', sw: a.sw })
        ]),
        text(b, '穿搭小技巧', { name: '主标题', x: 52.6, y: 44.6, size: 6.8, fitW: 34, font: 'douyin', weight: 700, color: '#ffffff', shadow: 1, shadowColor: 'rgba(0,0,0,0.3)' }),
        text(b, '真希望早点知道！', { name: '副标题', x: 53, y: 50.4, size: 2.9, fitW: 23, weight: 700, italic: true, color: '#ffffff', shadow: 0.8, shadowColor: 'rgba(0,0,0,0.35)' })
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 06 试试这样穿：纯白底，中间两组从画面顶上伸下来的腿 + 鞋（左：黑短裤、白袜、白色德训鞋；右：拖地黑阔腿裤、红色跑鞋），
// 各一个抠图格；左边一行黑色手写字
// ---------------------------------------------------------------------------
const tryThis: CoverPresetDef = {
  id: 'cv-x06',
  name: '试试这样穿',
  style: '纯白底 · 裤腿 + 鞋抠图 · 手写字',
  tags: ['beauty', 'zen', 'wide'],
  wide: true,
  build: (b) => {
    const left: BoxOpt = { x: 29, y: 0, w: 36, h: 49.5 }
    const right: BoxOpt = { x: 62, y: 0, w: 38, h: 48.5 }
    return makeSpec(b, {
      bg: '#ffffff',
      layers: [
        text(b, '试试这样穿', { name: '手写字', x: 2.2, y: 30.2, pin: 'left', size: 6.2, fitW: 31, font: 'marker', weight: 400, color: '#111111', stroke: '#111111', sw: 0.1 }),
        artCell(b, '主体 1（换图后点「抠图」）', left, [inUnits(left, shortsSvg(), 'bottom')]),
        artCell(b, '主体 2（换图后点「抠图」）', right, [inUnits(right, pantsSvg(), 'bottom')])
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 07 我们的一周：家里的照片拼贴（左边对镜自拍（拱门）、上中厨房、右上圣诞装饰、下面一大格客厅），左上斜放一盘烤菜（抠图美食），
// 底部两个抠图人像，右上抠图圣诞老人；底部奶油色超粗圆润大字横跨，几行白色手写标注斜着放
// ---------------------------------------------------------------------------
const ourWeek: CoverPresetDef = {
  id: 'cv-x07',
  name: '我们的一周',
  style: '家居拼贴 · 双人抠图 · 手写标注',
  tags: ['vlog', 'daily', 'beauty', 'wide'],
  wide: true,
  build: (b) => {
    const dish: BoxOpt = { x: 22.5, y: 0.4, w: 19.5, h: 14.6, rot: -11 }
    const santa: BoxOpt = { x: 88.6, y: 3, w: 11.4, h: 23.5 }
    const p1: BoxOpt = { x: 24, y: 18, w: 38, y2: WIDE }
    const p2: BoxOpt = { x: 52, y: 17, w: 38, y2: WIDE }
    const cream = '#fff6dc'
    const arch: Frag = (W, H) =>
      `<path d="M${n2(-0.05 * W)} ${n2(0.5 * H)}C${n2(-0.05 * W)} ${n2(0.12 * H)} ${n2(0.25 * W)} ${n2(-0.02 * H)} ${n2(0.7 * W)} ${n2(-0.02 * H)}" fill="none" stroke="#c8955e" stroke-width="${n2(0.07 * W)}"/>`
    const counter: Frag = (W, H) =>
      `<rect x="0" y="${n2(0.66 * H)}" width="${W}" height="${n2(0.34 * H)}" fill="#ece8e2"/><rect x="0" y="${n2(0.66 * H)}" width="${W}" height="${n2(0.03 * H)}" fill="#f8f6f2"/>`
    const sofa: Frag = (W, H) =>
      `<rect x="${n2(0.05 * W)}" y="${n2(0.3 * H)}" width="${n2(0.95 * W)}" height="${n2(0.5 * H)}" rx="${n2(0.04 * W)}" fill="#d6c4ae"/>` +
      `<rect x="${n2(0.62 * W)}" y="${n2(0.24 * H)}" width="${n2(0.16 * W)}" height="${n2(0.26 * H)}" rx="${n2(0.03 * W)}" fill="#ece2d4"/>` +
      `<rect x="${n2(0.8 * W)}" y="${n2(0.26 * H)}" width="${n2(0.16 * W)}" height="${n2(0.24 * H)}" rx="${n2(0.03 * W)}" fill="#f2c8b8"/>`
    return makeSpec(b, {
      bg: '#cbb8a4',
      layers: [
        artCell(b, '照片 1（对镜自拍）', { x: 0, y: 0, w: 23, h: WIDE }, [
          {
            sky: ['#e4d2b8', '#9c8468'],
            glow: [{ x: 0.6, y: 0.3, r: 0.6, color: 'rgba(255,238,210,0.55)' }],
            ground: { y: 0.84, top: '#a88a6c', bottom: '#7a6450' }
          },
          arch,
          walker('x7a', { x: 0.56, y: 1.02, h: 0.96 }, { top: '#f6f6f8', bottom: '#4a4440', hair: '#2a1a12', long: true })
        ]),
        artCell(b, '照片 2（厨房）', { x: 23, y: 0, w: 44, h: 24 }, [
          {
            sky: ['#3c342e', '#6a5e54'],
            glow: [{ x: 0.75, y: 0.25, r: 0.3, color: 'rgba(255,240,220,0.3)' }],
            figures: [{ kind: 'bust', x: 0.62, y: 0.5, h: 1.25, tone: ['#3c4e62', '#28323e'] }]
          },
          counter,
          { sky: [], things: [{ kind: 'glass', x: 0.5, y: 0.86, h: 0.4, color: '#a8c878', color2: '#6c9a46' }] }
        ]),
        cell(b, '照片 3（圣诞装饰）', { x: 67, y: 0, w: 33, h: 24 }, {
          sky: ['#efe6dc', '#d6c6b6'],
          glow: [{ x: 0.3, y: 0.3, r: 0.4, color: 'rgba(255,250,240,0.6)' }],
          things: [
            { kind: 'gift', x: 0.78, y: 0.42, h: 0.3, color: '#ece4dc', color2: '#cbbcac', accent: '#c82a2a' },
            { kind: 'gift', x: 0.84, y: 0.78, h: 0.34, color: '#e6dcd2', color2: '#c4b4a2', accent: '#b82424' },
            { kind: 'mug', x: 0.3, y: 0.62, h: 0.26, color: '#d8262a', color2: '#a8161c', accent: '#2a7a3a', front: true }
          ],
          figures: [{ kind: 'profile', flip: true, x: 0.5, y: 1.08, h: 0.98, tone: ['#3a2418', '#8a2238'] }]
        }),
        artCell(b, '照片 4（客厅）', { x: 23, y: 24, w: 77, y2: WIDE }, [
          {
            sky: ['#dacdbf', '#b8a898'],
            glow: [{ x: 0.3, y: 0.25, r: 0.25, color: 'rgba(255,220,170,0.55)' }],
            ground: { y: 0.78, top: '#c4b09c', bottom: '#a8907e' }
          },
          sofa
        ]),
        artCell(b, '美食（换图后点「抠图」）', dish, [inUnits(dish, dishSvg())], { edge: '#ffffff', ew: 0.5, shadow: 1.2 }),
        artCell(b, '物件 · 圣诞老人（换图后点「抠图」）', santa, [inUnits(santa, SANTA)]),
        bustCell(b, '人像 2（换图后点「抠图」）', p2, { kind: 'bust', ...bustAt(p2, 70.5, 19.4, 33.3), tone: ['#2a1a14', '#e8dccf'] }, 1.12),
        bustCell(b, '人像（换图后点「抠图」）', p1, { kind: 'bust', ...bustAt(p1, 41.5, 20.5, 34.4), tone: ['#2a1a14', '#8a1e3e'] }, 1.12),
        note(b, '菜谱灵感', { x: 30.4, y: 18.6, size: 3.2, fitW: 14, rot: -12 }),
        note(b, '闲聊 vlog', { x: 57.2, y: 24.6, size: 3.2, fitW: 13.5, rot: -3 }),
        note(b, '孕期碎碎念', { x: 17.2, y: 36.4, size: 3.2, fitW: 17, rot: -4 }),
        text(b, '我们的一周', {
          name: '主标题',
          x: 48,
          y: 45,
          size: 14,
          fitW: 74,
          font: 'douyin',
          weight: 700,
          color: cream,
          stroke: cream,
          sw: 0.3,
          shadow: 1.2,
          shadowColor: 'rgba(60,30,10,0.3)'
        })
      ]
    })
  }
}

export const SHEET24: CoverPresetDef[] = [beforeAfter, fifteen, stuck, elevate, styleTips, tryThis, ourWeek]
