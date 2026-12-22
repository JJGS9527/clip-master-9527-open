/**
 * 封面预设 · 第五批 · 穿搭风格横版六款（横版 16:9，参考「排版参考1/封面」的 YouTube 缩略图截图
 * 025103 / 025124 / 025140 / 025231 / 025245 / 025310）：
 * 01 你是哪种风格？（025103）：粉色顶栏 + 白色超粗字（深粉投影），粉白渐变底上六张白色圆角粗边竖卡片一字排开，卡底黑色粗字标签；
 * 02 秒变时髦的秘诀（025124）：上下两排街拍照片网格（十格），中间抠图主播半身（白边、拿麦克风、挥手），白色空心描边弧形大字；
 * 03 个人风格（025140）：卧室照片底（中间坐着的主播在照片里），左右两张黑色毛边粗框竖照片，白色粗字弧形大标题 + 黑色粗字 + 白色手绘弯箭头；
 * 04 穿出理想风格（025231）：灵感板拼贴（八张照片 + 带色号小字的色卡 + 一块灯芯绒面料 + 金色星星），中间抠图人像（白边），
 *    上下两行白色超粗圆润大字（紫色描边 + 阴影）压在人前面；
 * 05 你需要这个（025245）：四张竖条照片并排（白色细缝），底部压暗，超粗斜体大字「你需要」黄 +「这个」白，每格一个白色手写标注 + 打圈的小箭头；
 * 06 八种穿搭风格（025310）：白底两行四个圆形照片格（黑色细圈），圆里平铺一套穿搭单品，圆下黑色手写小标签。
 *
 * 截图自带的视频时长、02 底下的进度条和播放时间不做；英文标题、标签、05 的手写标注都换成中文，04 色卡上的色号小字保留成点缀。
 * 抠图格：02 / 04 的主播叫「人像（换图后点「抠图」）」，换图后点「抠图」按人像抠，白边跟着轮廓走。
 * 其余都是普通照片格（卡片、网格、相框、竖条、圆圈里的每一张单独换图）；03 的整张卧室照片是底图。
 *
 * 占位插画照 sheet23 的路子：全身穿搭用自己画的分块剪影（头发、上衣、下装、鞋分色），半身像借 art.ts 的 bust / bustMale，
 * 单品借 art.ts 的 tee / jeans / sneaker / handbag …（06 的单品描一圈黑线，像参考里的线稿插画）。
 */
import { scene, svgUrl, type Figure, type Scene, type Thing } from './art'
import { note, type CellOpt } from './batch5'
import {
  band,
  boardPx,
  full,
  fullPath,
  makeSpec,
  photo,
  rand,
  rect,
  slotPx,
  text,
  textEnd,
  type Board,
  type BoxOpt,
  type CoverPresetDef,
  type TextOpt
} from './kit'
import type { CoverImageLayer } from '../coverDraw'

const WIDE = 56.25
const n2 = (v: number): string => String(Math.round(v * 100) / 100)

type Pt = [number, number]

// ---------------------------------------------------------------------------
// 占位插画：按参考卡单位画，几层 scene() 和自己拼的 SVG 片段叠成一张（照 sheet23）
// ---------------------------------------------------------------------------

/**
 * 插画里的坐标换算：参考卡单位 → 插画像素。u = 每单位多少像素，X / Y 换算位置；
 * fx / fy / fh 换成 art.ts 的画面比例（人物、物件的 x / y / h）
 */
type G = {
  W: number
  H: number
  u: number
  X: (x: number) => number
  Y: (y: number) => number
  fx: (x: number) => number
  fy: (y: number) => number
  fh: (h: number) => number
}

function gridOf(W: number, H: number, u: number, x0: number, y0: number): G {
  return {
    W,
    H,
    u,
    X: (x) => (x - x0) * u,
    Y: (y) => (y - y0) * u,
    fx: (x) => ((x - x0) * u) / W,
    fy: (y) => ((y - y0) * u) / H,
    fh: (h) => (h * u) / H
  }
}

/** 满版底图：横版参考放进更高的版面时，整张参考在竖直正中（b.mid），上下多出来的地方接着画墙、床 */
function boardG(b: Board): G {
  const [W, H] = boardPx(b)
  return gridOf(W, H, W / 100, 0, -(b.mid ?? 0))
}

/** 一个格子里的坐标（贴着参考卡上边的格子在更高的版面里往上铺满，原点跟着挪） */
function cellG(b: Board, box: BoxOpt): G {
  const [W, H] = slotPx(b, box)
  const top = b.mid !== undefined && !box.keep && Math.abs(box.y) <= 0.01 ? box.y - b.mid : box.y
  return gridOf(W, H, W / box.w, box.x, top)
}

/** 插画参考卡的上下边：更高的版面里，插画顶边 / 底边对着参考卡的哪个 y（墙、床往上下接着画） */
const spanOf = (g: G): [number, number] => [-g.Y(0) / g.u, (g.H - g.Y(0)) / g.u]

/**
 * 一层：scene 走 art.ts（tf = 整层的 SVG 变换：半身像横向放宽、单品转个角度；attrs = 包一层 <g> 的属性：单品描黑边），
 * 函数是直接拼的 SVG 片段
 */
type Part = ((g: G) => string) | { scene: Scene; tf?: string; attrs?: string }

const SVG_PREFIX = 'data:image/svg+xml;charset=utf-8,'

/** 几层叠成一张占位图（data URL）：每层 scene 的 id 加上层号前缀（各层的渐变 id 会重名） */
function compose(g: G, parts: Part[]): string {
  const defs: string[] = []
  const body: string[] = []
  parts.forEach((p, k) => {
    if (typeof p === 'function') {
      body.push(p(g))
      return
    }
    const svg = decodeURIComponent(scene(p.scene, g.W, g.H).slice(SVG_PREFIX.length)).replace(/(id="|url\(#|href="#)/g, `$1q${k}`)
    const m = /<defs>([\s\S]*)<\/defs>([\s\S]*)<\/svg>$/.exec(svg)
    defs.push(m?.[1] ?? '')
    const inner = m?.[2] ?? ''
    body.push(p.tf || p.attrs ? `<g${p.tf ? ` transform="${p.tf}"` : ''}${p.attrs ? ` ${p.attrs}` : ''}>${inner}</g>` : inner)
  })
  return svgUrl(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${g.W}" height="${g.H}" viewBox="0 0 ${g.W} ${g.H}"><defs>${defs.join('')}</defs>${body.join('')}</svg>`
  )
}

/** 一格照片（普通照片格或抠图格，看名字）：底下一层 sky 场景，上面叠 draw 画的几层 */
function shot(b: Board, name: string, box: BoxOpt, sky: Scene, draw: (g: G) => Part[] = () => [], o: CellOpt = {}): CoverImageLayer {
  const g = cellG(b, box)
  return photo(b, compose(g, [{ scene: sky }, ...draw(g)]), { name, ...box, ...o })
}

/** 人物（参考卡单位）：脚底 / 底边中心 (x, foot)、整个人物框高 h（art.ts 的人物画在 100 × 100 里） */
function fig(g: G, f: Omit<Figure, 'x' | 'y' | 'h'>, x: number, foot: number, h: number): Figure {
  return { ...f, x: g.fx(x), y: g.fy(foot), h: g.fh(h) }
}

/**
 * art.ts 半身像的几块轮廓（局部 100 × 100：头发顶在 y 10（短发 12）、下巴在 55、肩膀底边在 100，身子往下一直延到画外），
 * 这里分色画（头发、脸、衣服各一个颜色）：主播的脸、发色、衣服一眼分得开，不是一整块剪影
 */
const BUST_F = {
  hairBack: 'M28 46C26 22 37 10 50 10C63 10 74 22 72 46C71 60 74 72 78 88C66 92 34 92 22 88C26 72 29 60 28 46Z',
  body: 'M3 100C5 86 18 77 37 73C42 72 58 72 63 73C82 77 95 86 97 100ZM3 99.5H97C99 180 103 280 106 400H-6C-3 280 1 180 3 99.5Z',
  neck: 'M43.5 54L56.5 54L57.5 74C53 78 47 78 42.5 74Z',
  face: 'M50 21.5C58 21.5 63 28.5 63 38C63 48.5 57.5 55 50 55C42.5 55 37 48.5 37 38C37 28.5 42 21.5 50 21.5Z',
  hair: 'M36.5 40C35 25 42 18.5 51 18.5C60 18.5 66 25 65 39C61.5 31 57 28 50.5 27.5C44 29 39.5 33 36.5 40Z' + 'M36.5 34C34.5 48 33 62 29.5 80L36 80C37 64 37.5 50 38.5 38ZM63.5 34C65.5 48 67 62 70.5 80L64 80C63 64 62.5 50 61.5 38Z'
}
const BUST_M = {
  body: 'M2 100C4 85 17 76 36 72C42 71 58 71 64 72C83 76 96 85 98 100ZM2 99.5H98C100 180 104 280 107 400H-7C-4 280 0 180 2 99.5Z',
  neck: 'M42.5 52L57.5 52L58.5 74C53.5 78 46.5 78 41.5 74Z',
  face: 'M50 19C58.5 19 63.5 26 63.5 36C63.5 47.5 57.5 55 50 55C42.5 55 36.5 47.5 36.5 36C36.5 26 41.5 19 50 19Z M36.8 36.5C33.5 35.5 33 42 37 43.5Z M63.2 36.5C66.5 35.5 67 42 63 43.5Z',
  hair: 'M35.6 36.5C34 21 41 12 51 12C61 12 67.5 21 64.6 36.5C63.8 31 62 27.5 58.5 25.5C53 27.5 45 27.5 40.5 24.5C37.8 28 36.3 32 35.6 36.5Z'
}

/** 半身像的配色：头发、皮肤、衣服（cloth2 = 衣服往下渐变到的颜色） */
type Look = { hair: string; skin: string; cloth: string; cloth2?: string }

/**
 * 分色半身像：脸的中线 cx、头顶 top、下巴 chin（参考卡单位）；short = 短发（bustMale 的轮廓），否则长发（bust）。
 * sx = 只把身子（肩膀、衣服）横向放宽几倍（剪影的肩膀比真人窄），头不变形；id = 渐变 id（同一张图里别重名）
 */
function portrait(g: G, id: string, short: boolean, cx: number, top: number, chin: number, c: Look, sx = 1): string {
  const h = (chin - top) / (short ? 0.43 : 0.45)
  const foot = top + (short ? 0.88 : 0.9) * h
  const sc = (h * g.u) / 100
  const at = (k: number): string => `translate(${n2(g.X(cx) - 50 * sc * k)} ${n2(g.Y(foot) - 100 * sc)}) scale(${Math.round(sc * k * 1000) / 1000} ${Math.round(sc * 1000) / 1000})`
  const P = short ? BUST_M : BUST_F
  const neck = `<path d="${P.neck}" fill="${c.skin}"/><path d="${P.neck}" fill="#000000" opacity="0.12"/>`
  return (
    `<defs><linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="70" x2="0" y2="220"><stop offset="0" stop-color="${c.cloth}"/><stop offset="1" stop-color="${c.cloth2 ?? c.cloth}"/></linearGradient></defs>` +
    (short ? '' : `<g transform="${at(1)}"><path d="${BUST_F.hairBack}" fill="${c.hair}"/></g>`) +
    `<g transform="${at(sx)}"><path d="${P.body}" fill="url(#${id})"/></g>` +
    `<g transform="${at(1)}">${neck}<path d="${P.face}" fill="${c.skin}"/><path d="${P.hair}" fill="${c.hair}"/></g>`
  )
}

/** 一件单品（参考卡单位）：底边中心 (x, bottom)、边长 size（单品画在正方形里），c / c2 / a = color / color2 / accent */
function thingAt(g: G, kind: Thing['kind'], x: number, bottom: number, size: number, c: string, c2: string, a?: string): Thing {
  return { kind, x: g.fx(x), y: g.fy(bottom), h: g.fh(size), color: c, color2: c2, accent: a }
}

/** 折线 / 多边形（参考卡单位 → 插画像素） */
const polyPx = (g: G, pts: Pt[], close = true): string => `M${pts.map(([x, y]) => `${n2(g.X(x))} ${n2(g.Y(y))}`).join('L')}${close ? 'Z' : ''}`

/** 一个矩形（参考卡单位 → 插画像素的 <rect>），r = 圆角，more = 别的属性 */
const rectEl = (g: G, x: number, y: number, w: number, h: number, fill: string, r = 0, more = ''): string =>
  `<rect x="${n2(g.X(x))}" y="${n2(g.Y(y))}" width="${n2(w * g.u)}" height="${n2(h * g.u)}"${r ? ` rx="${n2(r * g.u)}"` : ''} fill="${fill}"${more ? ` ${more}` : ''}/>`

/** 椭圆（参考卡单位），rot = 转角（度） */
const ellEl = (g: G, x: number, y: number, rx: number, ry: number, fill: string, rot = 0): string =>
  `<ellipse cx="${n2(g.X(x))}" cy="${n2(g.Y(y))}" rx="${n2(rx * g.u)}" ry="${n2(ry * g.u)}" fill="${fill}"${rot ? ` transform="rotate(${rot} ${n2(g.X(x))} ${n2(g.Y(y))})"` : ''}/>`

/** 一笔粗线（参考卡单位）：手臂、手指、袖子、包带 */
const strokeEl = (g: G, pts: Pt[], w: number, c: string): string =>
  `<path d="${polyPx(g, pts, false)}" fill="none" stroke="${c}" stroke-width="${n2(w * g.u)}" stroke-linecap="round" stroke-linejoin="round"/>`

/** 举在脸前的手机（对镜自拍）：深色机身 + 捏着手机的一只手 */
const phoneEl = (g: G, x: number, y: number, w: number, h: number, skin: string): string =>
  rectEl(g, x, y, w, h, '#1b1b1f', w * 0.22, `stroke="#5a5a62" stroke-width="${n2(w * 0.07 * g.u)}"`) +
  ellEl(g, x + w * 0.62, y + h * 0.98, w * 0.42, w * 0.36, skin)

// ---------------------------------------------------------------------------
// 全身穿搭（照 sheet23 的 bodySvg）：头是一团发色，上衣 / 下装 / 鞋按穿搭的颜色分块，一眼看得出「这里放一个人、穿什么」
// ---------------------------------------------------------------------------

type Outfit = {
  hair: string
  skin?: string
  top: string
  bottom: string
  shoes: string
  /** 下装：直筒裤 / 阔腿裤 / 短裙（百褶）/ 短裤 */
  kind?: 'pants' | 'wide' | 'skirt' | 'shorts'
  /** 光腿的颜色（打底袜） */
  legs?: string
  long?: boolean
  sleeve?: 'long' | 'short'
  /** 手：垂在两边 / 在身前交握 */
  pose?: 'down' | 'front'
  /** 长外套（下摆到膝盖） */
  coat?: boolean
  /** 上衣宽松的程度（1 = 合身） */
  bulk?: number
  boots?: boolean
}

/** 一身穿搭：头顶中心 (cx, top)、头顶到脚底高 h（参考卡单位） */
function bodySvg(g: G, cx: number, top: number, h: number, o: Outfit): string {
  const P = (x: number, y: number): string => `${n2(g.X(cx + x * h))} ${n2(g.Y(top + y * h))}`
  const poly = (pts: Pt[]): string => `M${pts.map(([x, y]) => P(x, y)).join('L')}Z`
  const W = (v: number): string => n2(v * h * g.u)
  const skin = o.skin ?? '#d9a78a'
  const k = o.bulk ?? 1
  const kind = o.kind ?? 'pants'
  let s = ''
  if (o.long) {
    s += `<path d="M${P(-0.046, 0.03)}C${P(-0.078, 0.1)} ${P(-0.066, 0.2)} ${P(-0.086, 0.3)}L${P(0.086, 0.3)}C${P(0.066, 0.2)} ${P(0.078, 0.1)} ${P(0.046, 0.03)}Z" fill="${o.hair}"/>`
  }
  if (kind === 'pants' || kind === 'wide') {
    const out = kind === 'wide' ? 0.125 : 0.085
    const inn = kind === 'wide' ? 0.008 : 0.016
    s += `<path d="${poly([[-0.1, 0.46], [0.1, 0.46], [out, 0.965], [inn, 0.965], [0, 0.6], [-inn, 0.965], [-out, 0.965]])}" fill="${o.bottom}"/>`
  } else {
    const len = kind === 'skirt' ? 0.68 : 0.62
    const flare = kind === 'skirt' ? 0.15 : 0.12
    s += `<path d="${poly([[-0.062, len - 0.02], [-0.018, len - 0.02], [-0.028, 0.965], [-0.054, 0.965]])}${poly([[0.018, len - 0.02], [0.062, len - 0.02], [0.054, 0.965], [0.028, 0.965]])}" fill="${o.legs ?? skin}"/>`
    s += `<path d="${poly([[-0.1, 0.46], [0.1, 0.46], [flare, len], [-flare, len]])}" fill="${o.bottom}"/>`
    if (kind === 'skirt') {
      let pleats = ''
      for (let i = 1; i < 6; i += 1) pleats += `M${P(-0.1 + i * 0.0333, 0.47)}L${P(-flare + i * 0.05, len)}`
      s += `<path d="${pleats}" stroke="#000000" stroke-opacity="0.16" stroke-width="${W(0.006)}"/>`
    }
  }
  s += o.boots
    ? `<path d="${poly([[-0.064, 0.72], [-0.02, 0.72], [-0.022, 0.99], [-0.08, 0.99]])}${poly([[0.02, 0.72], [0.064, 0.72], [0.08, 0.99], [0.022, 0.99]])}" fill="${o.shoes}"/>`
    : `<path d="${poly([[-0.075, 0.955], [-0.01, 0.955], [-0.01, 0.99], [-0.088, 0.99]])}${poly([[0.01, 0.955], [0.075, 0.955], [0.088, 0.99], [0.01, 0.99]])}" fill="${o.shoes}"/>`
  // 上衣：领口 → 肩 → 下摆（长外套到膝盖）
  const hem = o.coat ? 0.72 : 0.5
  const hw = (o.coat ? 0.135 : 0.115) * k
  s += `<path d="${poly([[-0.04, 0.148], [-0.105 * k, 0.165], [-0.12 * k, 0.2], [-hw, hem], [hw, hem], [0.12 * k, 0.2], [0.105 * k, 0.165], [0.04, 0.148]])}" fill="${o.top}"/>`
  // 手臂：大臂 → 小臂（短袖的小臂是肤色）→ 手
  const short = o.sleeve === 'short'
  for (const side of [-1, 1]) {
    const sh: Pt = [side * 0.105 * k, 0.19]
    const el: Pt = [side * 0.135 * k, 0.33]
    const wr: Pt = o.pose === 'front' ? [side * 0.018, 0.44] : [side * 0.142 * k, 0.465]
    s +=
      `<path d="M${P(...sh)}L${P(...el)}" stroke="${o.top}" stroke-width="${W(0.062 * Math.min(k, 1.2))}" stroke-linecap="round"/>` +
      `<path d="M${P(...el)}L${P(...wr)}" stroke="${short ? skin : o.top}" stroke-width="${W(short ? 0.04 : 0.056)}" stroke-linecap="round"/>` +
      `<circle cx="${n2(g.X(cx + wr[0] * h))}" cy="${n2(g.Y(top + (wr[1] + 0.022) * h))}" r="${W(0.022)}" fill="${skin}"/>`
  }
  // 脖子、头（剪影：一团发色），长发两绺搭在肩上
  s +=
    `<path d="${poly([[-0.02, 0.11], [0.02, 0.11], [0.022, 0.155], [-0.022, 0.155]])}" fill="${skin}"/>` +
    `<ellipse cx="${n2(g.X(cx))}" cy="${n2(g.Y(top + 0.066 * h))}" rx="${W(0.047)}" ry="${W(0.064)}" fill="${o.hair}"/>`
  if (o.long) s += `<path d="${poly([[-0.05, 0.08], [-0.03, 0.1], [-0.04, 0.27], [-0.064, 0.255]])}${poly([[0.05, 0.08], [0.03, 0.1], [0.04, 0.27], [0.064, 0.255]])}" fill="${o.hair}"/>`
  return s
}

/** 一身穿搭当一层：sx = 绕中线横向收窄 / 放宽（窄卡片里的人收瘦一点） */
function wear(cx: number, top: number, h: number, o: Outfit, sx = 1): Part {
  return (g) => {
    const s = bodySvg(g, cx, top, h, o)
    if (sx === 1) return s
    const X = g.X(cx)
    return `<g transform="translate(${n2(X)} 0) scale(${sx} 1) translate(${n2(-X)} 0)">${s}</g>`
  }
}

// ---------------------------------------------------------------------------
// 装饰路径（fullPath 用，版面单位）
// ---------------------------------------------------------------------------

/** 撕纸 / 毛边：顺着多边形的每条边每隔 step 往外 / 往里抖一下（jag）（照 sheet23） */
function tornD(seed: number, pts: Pt[], jag = 0.4, step = 0.7): string {
  const r = rand(seed)
  const out: Pt[] = []
  pts.forEach((a, i) => {
    const z = pts[(i + 1) % pts.length] as Pt
    const len = Math.hypot(z[0] - a[0], z[1] - a[1]) || 1
    const n = Math.max(2, Math.round(len / step))
    const nx = (z[1] - a[1]) / len
    const ny = -(z[0] - a[0]) / len
    for (let k = 0; k < n; k += 1) {
      const t = k / n
      const off = k === 0 ? 0 : (r() - 0.5) * 2 * jag * (r() < 0.12 ? 2.2 : 1)
      out.push([a[0] + (z[0] - a[0]) * t + nx * off, a[1] + (z[1] - a[1]) * t + ny * off])
    }
  })
  return `M${out.map(([x, y]) => `${n2(x)} ${n2(y)}`).join('L')}Z`
}

/** 框往外放 d 的四个角（毛边框用） */
const grow = (o: BoxOpt, d: number): Pt[] => {
  const h = o.h ?? o.w
  return [
    [o.x - d, o.y - d],
    [o.x + o.w + d, o.y - d],
    [o.x + o.w + d, o.y + h + d],
    [o.x - d, o.y + h + d]
  ]
}

/** 箭头的两撇（线稿）：tip = 箭尖，from = 箭杆上靠近箭尖的一点（定方向），len = 撇长，deg = 张角（照 sheet24） */
function headD(tip: Pt, from: Pt, len: number, deg = 34): string {
  const a = Math.atan2(tip[1] - from[1], tip[0] - from[0])
  const s = (deg * Math.PI) / 180
  const p = (d: number): string => `${n2(tip[0] - Math.cos(a + d) * len)} ${n2(tip[1] - Math.sin(a + d) * len)}`
  return `M${p(s)}L${n2(tip[0])} ${n2(tip[1])}L${p(-s)}`
}

/**
 * 打一个小圈的手绘箭头（05 的标注）：从 a 出发，走到半路绕一个半径 r 的小圈，再到箭尖 z。
 * side = 圈打在行进方向的哪一边（1 / -1）
 */
function loopArrowD(a: Pt, z: Pt, r: number, side = 1): string {
  const dx = z[0] - a[0]
  const dy = z[1] - a[1]
  const len = Math.hypot(dx, dy) || 1
  const ux = dx / len
  const uy = dy / len
  const nx = -uy * side
  const ny = ux * side
  const m: Pt = [a[0] + dx * 0.45, a[1] + dy * 0.45]
  const opp: Pt = [m[0] + nx * 2 * r, m[1] + ny * 2 * r]
  const sweep = side > 0 ? 1 : 0
  const c1: Pt = [a[0] + dx * 0.2 - nx * r * 0.8, a[1] + dy * 0.2 - ny * r * 0.8]
  const c2: Pt = [m[0] + dx * 0.35 - nx * r * 0.6, m[1] + dy * 0.35 - ny * r * 0.6]
  const pt = (p: Pt): string => `${n2(p[0])} ${n2(p[1])}`
  return (
    `M${pt(a)}Q${pt(c1)} ${pt(m)}A${n2(r)} ${n2(r)} 0 1 ${sweep} ${pt(opp)}A${n2(r)} ${n2(r)} 0 1 ${sweep} ${pt(m)}Q${pt(c2)} ${pt(z)}` +
    headD(z, [z[0] - ux * 1.2 + nx * 0.2, z[1] - uy * 1.2 + ny * 0.2], 1.1, 38)
  )
}

/** 五角星（实心）：中心 (cx, cy)、外半径 r，rot = 转角（度） */
function starD(cx: number, cy: number, r: number, rot = 0): string {
  const pts: string[] = []
  for (let i = 0; i < 10; i += 1) {
    const a = ((i * 36 + rot - 90) * Math.PI) / 180
    const rr = i % 2 ? r * 0.44 : r
    pts.push(`${n2(cx + Math.cos(a) * rr)} ${n2(cy + Math.sin(a) * rr)}`)
  }
  return `M${pts.join('L')}Z`
}

// ---------------------------------------------------------------------------
// 01 你是哪种风格？：粉色顶栏（白色超粗字 + 深粉偏移投影），粉白渐变底；六张白色圆角粗边竖卡片一字排开（深灰实心投影），
// 每张卡里一格对镜自拍的全身穿搭照，卡底黑色粗字标签
// ---------------------------------------------------------------------------

/** 一张卡的照片：墙、地板、一身穿搭、要不要举手机（对镜自拍），extra = 穿搭上的小细节（豹纹点、国旗毛衣、披在肩上的毛衣…） */
type StyleCard = {
  label: string
  wall: [string, string]
  floor: [string, string]
  o: Outfit
  phone?: boolean
  extra?: (g: G, cx: number) => string
  things?: (g: G, cx: number) => Thing[]
}

/** 卡片里人的头顶和身高（参考卡单位）：头顶贴着照片上沿，脚底在照片下沿上面一点 */
const CARD_TOP = 15.7
const CARD_H = 30.8

const CARDS: StyleCard[] = [
  {
    label: '辣妹',
    wall: ['#bf8a58', '#9d6c42'],
    floor: ['#cfcfcb', '#aeaea9'],
    o: { hair: '#2a1a14', long: true, top: '#8c6a4a', sleeve: 'short', bottom: '#a9aa9f', kind: 'wide', shoes: '#d6d6cf', skin: '#ddb090' },
    phone: true,
    extra: (g, cx) => {
      // 豹纹吊带上的斑点
      const r = rand(3)
      let d = ''
      for (let i = 0; i < 16; i += 1) d += ellEl(g, cx + (r() - 0.5) * 6, CARD_TOP + CARD_H * (0.2 + r() * 0.27), 0.28, 0.2, '#2e2018')
      return d
    }
  },
  {
    label: '北欧',
    wall: ['#d4cfc7', '#aaa49b'],
    floor: ['#dad1c4', '#c0b6a8'],
    o: { hair: '#e0c595', long: true, top: '#f1eadb', bulk: 1.12, bottom: '#93a9be', shoes: '#efefef', skin: '#f0cdb4' },
    phone: true,
    extra: (g, cx) => {
      // 国旗毛衣：红白条 + 左上一块深蓝
      const x = cx - 2
      const y = CARD_TOP + CARD_H * 0.24
      let s = rectEl(g, x, y, 4.2, 2.8, '#f6f2ea')
      for (let i = 0; i < 4; i += 1) s += rectEl(g, x, y + i * 0.74, 4.2, 0.37, '#b0282e')
      return s + rectEl(g, x, y, 1.9, 1.5, '#24305a')
    },
    things: (g, cx) => [thingAt(g, 'handbag', cx - 3.6, CARD_TOP + CARD_H * 0.55, 5, '#22263a', '#14172a', '#5a5e70')]
  },
  {
    label: '千禧',
    wall: ['#e6e4e0', '#c8c5bf'],
    floor: ['#dad8d4', '#bebbb5'],
    o: { hair: '#3a2a20', long: true, top: '#151518', sleeve: 'short', bottom: '#c7c8d0', kind: 'skirt', shoes: '#141414', boots: true, skin: '#e8c0a4' },
    phone: true,
    extra: (g, cx) => {
      // 亮片短裙：一片片亮点
      const r = rand(9)
      let d = ''
      for (let i = 0; i < 18; i += 1) d += ellEl(g, cx + (r() - 0.5) * 7, CARD_TOP + CARD_H * (0.48 + r() * 0.18), 0.32, 0.32, r() < 0.5 ? '#f4f4f8' : '#8e909a')
      return d
    }
  },
  {
    label: '清冷',
    wall: ['#ecebe7', '#d3cfc9'],
    floor: ['#d7d1c7', '#bdb6aa'],
    o: { hair: '#2a1e18', long: true, top: '#f7f6f3', bulk: 1.1, bottom: '#a9c0d6', kind: 'wide', shoes: '#e2d8cc', skin: '#e8c0a0' },
    // 白色开衫里面一件粉色小吊带
    extra: (g, cx) => rectEl(g, cx - 1.6, CARD_TOP + CARD_H * 0.17, 3.2, CARD_H * 0.2, '#f6cbd6', 0.4)
  },
  {
    label: '老钱',
    wall: ['#efe8dc', '#d5c9b8'],
    floor: ['#d0c5b5', '#b4a898'],
    o: { hair: '#1e1612', top: '#f6f6f3', bottom: '#f6f6f3', kind: 'skirt', shoes: '#d8c4ae', skin: '#e8c4a8' },
    // 白色连衣短裙，深蓝毛衣披在肩上（两只袖子在胸前打个结）
    extra: (g, cx) =>
      strokeEl(g, [[cx - 2.8, CARD_TOP + 5.6], [cx, CARD_TOP + 5], [cx + 2.8, CARD_TOP + 5.6]], 1.8, '#1e2440') +
      strokeEl(g, [[cx - 2, CARD_TOP + 5.8], [cx - 0.3, CARD_TOP + 9.4]], 1.2, '#1e2440') +
      strokeEl(g, [[cx + 2, CARD_TOP + 5.8], [cx + 0.3, CARD_TOP + 9.4]], 1.2, '#1e2440'),
    things: (g, cx) => [thingAt(g, 'handbag', cx + 4, CARD_TOP + CARD_H * 0.58, 4.6, '#1c1c1e', '#0e0e10', '#c8a860')]
  },
  {
    label: '街头',
    wall: ['#dddbd7', '#bfbbb5'],
    floor: ['#c6c2ba', '#a9a59d'],
    o: { hair: '#6a4a32', long: true, top: '#efefea', sleeve: 'short', bulk: 1.22, bottom: '#4b6283', kind: 'wide', shoes: '#2a2a2a', skin: '#e8c4a8' },
    phone: true,
    // 宽松 T 恤胸前的大印花
    extra: (g, cx) => rectEl(g, cx - 2.2, CARD_TOP + CARD_H * 0.24, 4.4, 3.6, '#5a5a5e', 0.3, 'opacity="0.75"')
  }
]

const yourStyle: CoverPresetDef = {
  id: 'cv-y01',
  name: '你是哪种风格？',
  style: '粉色顶栏 · 六张风格卡片',
  tags: ['beauty', 'wide'],
  wide: true,
  build: (b) => {
    const cards = CARDS.map((c, i) => {
      const x = 1.65 + i * 16.33
      const pic: BoxOpt = { x: x + 1.1, y: 15.3, w: 11.7, h: 31.7 }
      const cx = pic.x + pic.w / 2
      const skin = c.o.skin ?? '#d9a78a'
      return [
        rect(b, { name: `卡片 ${i + 1}`, x, y: 14.3, w: 13.9, h: 38.2, r: 1.8, fill: '#ffffff', shadow: 0.2, shadowColor: 'rgba(58,58,58,0.95)', sx: 0.95, sy: 0.75 }),
        shot(
          b,
          `照片 ${i + 1}（${c.label}）`,
          pic,
          { sky: c.wall, ground: { y: 0.74, top: c.floor[0], bottom: c.floor[1] } },
          (g) => [
            wear(cx, CARD_TOP, CARD_H, c.o, 0.84),
            (gg) => c.extra?.(gg, cx) ?? '',
            ...(c.things ? [{ scene: { sky: [], things: c.things(g, cx) } }] : []),
            (gg) => (c.phone ? phoneEl(gg, cx - 0.2, CARD_TOP + 0.5, 1.8, 3.3, skin) : '')
          ],
          { r: 0.5 }
        ),
        text(b, c.label, { name: `标签 ${i + 1}`, x: x + 6.95, y: 49.7, size: 2.8, weight: 900, color: '#111111' })
      ]
    })
    return makeSpec(b, {
      bg: '#ffe6ea',
      layers: [
        full(b, { name: '粉白渐变底', fill: '#fff6f7', fill2: '#ffd6de', radial: true }),
        rect(b, { name: '粉色顶栏', x: 0, y: 0, w: 100, h: 11.5, fill: '#fea7ba' }),
        text(b, '你是哪种风格？', {
          name: '主标题',
          x: 49.6,
          y: 5.8,
          size: 7.6,
          fitW: 54,
          weight: 900,
          color: '#ffffff',
          shadow: 0.15,
          shadowColor: 'rgba(132,70,86,0.85)',
          sx: 0.45,
          sy: 0.4
        }),
        ...cards
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 02 秒变时髦的秘诀：上下两排街拍照片网格（上五格、下五格，格子之间没有缝），中间抠图主播半身（白边：短发、灰色开衫、
// 一只手举起来挥、一只手拿着领夹麦）；白色空心描边大字沿一道拱形排在主播头上
// ---------------------------------------------------------------------------
const styleSecrets: CoverPresetDef = {
  id: 'cv-y02',
  name: '秒变时髦的秘诀',
  style: '街拍网格 · 抠图主播白边 · 空心弧形字',
  tags: ['beauty', 'vlog', 'wide'],
  wide: true,
  build: (b) => {
    const row = 27
    const host: BoxOpt = { x: 12, y: 7, w: 72, y2: WIDE }
    const skin = '#f0c8b0'
    return makeSpec(b, {
      bg: '#8a7e74',
      layers: [
        // 上排
        shot(b, '照片 1（戴戒指的手）', { x: 0, y: 0, w: 20.5, h: row }, { sky: ['#ecc8b6', '#c98f7a'] }, () => [
          (g) =>
            strokeEl(g, [[-2, 30], [6.4, 15]], 8, '#6a3e2a') +
            strokeEl(g, [[6, 13.6], [9.4, 3.6]], 2.4, '#6a3e2a') +
            strokeEl(g, [[7.6, 14.6], [12.8, 5.4]], 2.4, '#6a3e2a') +
            strokeEl(g, [[8.6, 16.4], [15.2, 9.4]], 2.3, '#6a3e2a') +
            strokeEl(g, [[9, 18.6], [15.8, 14.2]], 2.1, '#6a3e2a') +
            strokeEl(g, [[2.4, 20.6], [9.6, 23.6]], 0.7, '#e3b13a') +
            ellEl(g, 8.4, 9.4, 1.3, 0.8, '#e3b13a', -60) +
            ellEl(g, 11.4, 10.6, 1.3, 0.8, '#1f7a4a', -50) +
            ellEl(g, 13.6, 13, 1.2, 0.75, '#e3b13a', -40)
        ]),
        shot(b, '照片 2（红帽子）', { x: 20.5, y: 0, w: 15.5, h: row }, { sky: ['#e6ded4', '#bfb2a4'] }, (g) => [
          () => portrait(g, 'yp2', false, 28.6, 2.6, 15.4, { hair: '#8a2626', skin: '#f0c8b0', cloth: '#b8322a', cloth2: '#2e6a62' }, 1.15),
          () => `<path d="${starPx(g, 31.2, 4.4, 2.2, 8)}" fill="#f2c23a"/>`
        ]),
        shot(b, '照片 3（格子裙）', { x: 36, y: 0, w: 28, h: row }, { sky: ['#f2efe9', '#d8d1c7'] }, () => [
          wear(50, -22, 48, { hair: '#2a1e18', top: '#e3b54a', bottom: '#e3b54a', kind: 'skirt', legs: '#ead0b4', shoes: '#c8432a', boots: true })
        ]),
        shot(b, '照片 4（街头）', { x: 64, y: 0, w: 17, h: row }, { sky: ['#a6a8a0', '#6e726a'] }, () => [
          wear(72.4, 1.6, 34, { hair: '#1a1412', top: '#ece6da', bulk: 1.12, bottom: '#4a4a52', kind: 'skirt', skin: '#6a4430', legs: '#3a3a40', shoes: '#1a1a1a' })
        ]),
        shot(b, '照片 5（卷发侧脸）', { x: 81, y: 0, w: 19, h: row }, { sky: ['#5f7e4c', '#3a5634'], glow: [{ x: 0.7, y: 0.2, r: 0.4, color: 'rgba(200,230,170,0.35)' }] }, (g) => [
          { scene: { sky: [], figures: [fig(g, { kind: 'profile', flip: true, tone: ['#5a3a2a', '#c8946e'] }, 90.5, 31, 31)] } }
        ]),
        // 下排
        shot(b, '照片 6（缎面长裙）', { x: 0, y: row, w: 21, y2: WIDE }, { sky: ['#efebe4', '#d2cbc0'] }, () => [
          wear(10.5, 29.4, 34, { hair: '#1a1210', top: '#9a5424', bottom: '#9a5424', kind: 'skirt', skin: '#5a3a28', shoes: '#3a2418', bulk: 1.1 })
        ]),
        shot(b, '照片 7（砖墙）', { x: 21, y: row, w: 23, y2: WIDE }, { sky: ['#a8664e', '#7e4a38'] }, () => [
          wear(28.6, 29.8, 34, { hair: '#1e1614', long: true, top: '#8e3e86', bulk: 1.2, bottom: '#d0c4b4', kind: 'skirt', shoes: '#2a2a2a', skin: '#c89070' })
        ]),
        shot(b, '照片 8（黑帽子）', { x: 44, y: row, w: 27, y2: WIDE }, { sky: ['#ddd7cd', '#b8b0a4'] }, () => [
          wear(64, 30, 31, { hair: '#141414', top: '#1e1e22', bottom: '#2a2420', shoes: '#141414', coat: true, skin: '#e8c4a8' })
        ]),
        shot(b, '照片 9（墨镜）', { x: 71, y: row, w: 15, y2: WIDE }, { sky: ['#d2cabe', '#a49a8e'] }, () => [
          wear(78.6, 29.6, 32, { hair: '#1a1210', long: true, top: '#2a2a2c', bottom: '#6a6a3a', kind: 'wide', shoes: '#1a1a1a', skin: '#c89070' })
        ]),
        shot(b, '照片 10（格子裙）', { x: 86, y: row, w: 14, y2: WIDE }, { sky: ['#ecebe8', '#cfcdc9'] }, () => [
          wear(93, 29.2, 30, { hair: '#e6e6e6', top: '#1e1e22', bulk: 1.15, bottom: '#a8404e', kind: 'skirt', legs: '#1e1e22', shoes: '#141414', skin: '#ecc8b0' })
        ]),
        // 主播：挥手的那只手 → 半身像 → 白 T 恤 → 拿麦克风的手
        shot(b, '人像（换图后点「抠图」）', host, { sky: [] }, (g) => [
          () =>
            strokeEl(g, [[27, 57], [21.4, 46.6]], 6.4, '#4a4a4c') +
            ellEl(g, 20.2, 42.2, 3, 3.9, skin, -12) +
            strokeEl(g, [[18.2, 40.4], [16.4, 34.8]], 1.4, skin) +
            strokeEl(g, [[19.7, 39.4], [19, 33.6]], 1.4, skin) +
            strokeEl(g, [[21.2, 39.4], [21.8, 33.9]], 1.4, skin) +
            strokeEl(g, [[22.6, 40.2], [24.2, 35.6]], 1.3, skin) +
            strokeEl(g, [[22.8, 43.6], [26, 41.6]], 1.4, skin),
          () => portrait(g, 'yph', true, 46.6, 9.4, 29.6, { hair: '#d0581e', skin: '#f0c8b0', cloth: '#4c4c4e', cloth2: '#3a3a3c' }, 1.2),
          () =>
            // 蓬松的短发（盖住耳朵、带刘海）
            `<path d="M${n2(g.X(39.2))} ${n2(g.Y(24.5))}C${n2(g.X(37.6))} ${n2(g.Y(14))} ${n2(g.X(41.2))} ${n2(g.Y(9))} ${n2(g.X(46.6))} ${n2(g.Y(9))}C${n2(g.X(52))} ${n2(g.Y(9))} ${n2(g.X(55.6))} ${n2(g.Y(14))} ${n2(g.X(54))} ${n2(g.Y(24.5))}C${n2(g.X(53.2))} ${n2(g.Y(20.6))} ${n2(g.X(52.6))} ${n2(g.Y(18))} ${n2(g.X(51))} ${n2(g.Y(16.4))}C${n2(g.X(48))} ${n2(g.Y(17.6))} ${n2(g.X(44.4))} ${n2(g.Y(17.4))} ${n2(g.X(42))} ${n2(g.Y(16))}C${n2(g.X(40.6))} ${n2(g.Y(18))} ${n2(g.X(39.8))} ${n2(g.Y(21))} ${n2(g.X(39.2))} ${n2(g.Y(24.5))}Z" fill="#d0581e"/>` +
            `<path d="${polyPx(g, [[41.4, 37.4], [52.4, 37.4], [56.6, 60], [37.6, 60]])}" fill="#f0f0f2"/>` +
            rectEl(g, 48.6, 41.6, 2.8, 16, '#151515', 0.6) +
            ellEl(g, 50, 40, 2.3, 2.6, '#1e1e1e') +
            ellEl(g, 50.9, 47.6, 2.4, 2.9, skin)
        ], { edge: '#ffffff', ew: 1 }),
        text(b, '秒变时髦的秘诀', {
          name: '主标题（弧形空心字）',
          x: 47,
          y: 5.2,
          size: 7,
          ls: 5.4,
          arc: 130,
          font: 'douyin',
          weight: 700,
          color: 'rgba(255,255,255,0)',
          stroke: '#ffffff',
          sw: 0.17,
          shadow: 0.5,
          shadowColor: 'rgba(0,0,0,0.55)'
        })
      ]
    })
  }
}

/** 五角星的像素路径（插画里用） */
function starPx(g: G, cx: number, cy: number, r: number, rot = 0): string {
  const pts: string[] = []
  for (let i = 0; i < 10; i += 1) {
    const a = ((i * 36 + rot - 90) * Math.PI) / 180
    const rr = i % 2 ? r * 0.44 : r
    pts.push(`${n2(g.X(cx + Math.cos(a) * rr))} ${n2(g.Y(cy + Math.sin(a) * rr))}`)
  }
  return `M${pts.join('L')}Z`
}

// ---------------------------------------------------------------------------
// 03 个人风格：卧室照片当底图（灰褐色护墙板、底下一床黑白波纹条纹被，中间坐着的主播穿白色毛衣，双手搭在床上）；
// 左右各一张黑色毛边粗框的竖照片（左：深绿门前的白裙女生 + 格纹小包；右：浅色墙前的格纹上衣 + 白色长裙 + 红色草编包）；
// 白色粗字沿拱形横跨上方（两头压在相框上），中间黑色粗字，右边一支白色手绘弯箭头指向黑字
// ---------------------------------------------------------------------------

/** 03 的卧室：护墙板墙面（一道道竖向的板缝）、黑白波纹条纹被（更高的版面上下接着画） */
function bedroomSvg(g: G): string {
  const [top, bottom] = spanOf(g)
  let seams = ''
  let lit = ''
  for (let x = 1.5; x < 100; x += 4.6) {
    seams += `M${n2(g.X(x))} 0V${g.H}`
    lit += `M${n2(g.X(x + 0.35))} 0V${g.H}`
  }
  let zig = ''
  for (let y = 47.8; y < bottom + 1; y += 1.55) {
    zig += `M${n2(g.X(-1))} ${n2(g.Y(y))}`
    for (let x = -1, k = 0; x < 101; x += 1.3, k += 1) zig += `L${n2(g.X(x + 1.3))} ${n2(g.Y(y + (k % 2 ? 0 : -0.55)))}`
  }
  return (
    `<defs><radialGradient id="ywl" cx="0.5" cy="0.3" r="0.75"><stop offset="0" stop-color="#9c8e7f"/><stop offset="1" stop-color="#6c6054"/></radialGradient>` +
    `<linearGradient id="ybd" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ddd8d1"/><stop offset="1" stop-color="#b9b3ab"/></linearGradient></defs>` +
    `<rect width="${g.W}" height="${g.H}" fill="url(#ywl)"/>` +
    `<path d="${seams}" stroke="#625649" stroke-width="${n2(0.22 * g.u)}" opacity="0.7"/><path d="${lit}" stroke="#a89a8a" stroke-width="${n2(0.18 * g.u)}" opacity="0.5"/>` +
    // 床头的一盏小台灯（左边相框外露出一点）+ 右边一扇亮窗的光

    rectEl(g, 62.6, top, 7.4, 46 - top, '#a39584', 0, 'opacity="0.6"') +
    rectEl(g, -1, 46.6, 102, bottom - 46.6 + 1, 'url(#ybd)') +
    `<path d="${zig}" fill="none" stroke="#2e2a28" stroke-width="${n2(0.42 * g.u)}" stroke-linejoin="round"/>`
  )
}

const personalStyle: CoverPresetDef = {
  id: 'cv-y03',
  name: '个人风格',
  style: '卧室照片 · 毛边相框 · 弧形大字',
  tags: ['beauty', 'warm', 'wide'],
  wide: true,
  build: (b) => {
    const g = boardG(b)
    const left: BoxOpt = { x: 3, y: 5, w: 26.6, h: 46.6 }
    const right: BoxOpt = { x: 70, y: 4.5, w: 27, h: 46.5 }
    const tip: Pt = [69.2, 39.8]
    const frame = (box: BoxOpt, seed: number, name: string): ReturnType<typeof fullPath> =>
      fullPath(b, tornD(seed, grow(box, 0.7), 0.24, 0.5), { name, fill: '#121212' })
    return makeSpec(b, {
      bg: '#7c6f62',
      photo: compose(g, [
        bedroomSvg,
        () => portrait(g, 'yp3', false, 52, 10.6, 27.4, { hair: '#1e1614', skin: '#e8c4aa', cloth: '#ebe7df', cloth2: '#d4cec4' }),
        // 白色毛衣上的一道道横向针织纹 + 搭在床上的两只手
        () =>
          `<path d="${[39, 41.5, 44, 46.5, 49].map((y) => `M${n2(g.X(39.5))} ${n2(g.Y(y))}H${n2(g.X(64.5))}`).join('')}" stroke="#cfc9bf" stroke-width="${n2(0.3 * g.u)}" opacity="0.8"/>` +
          ellEl(g, 50.6, 54.6, 2.4, 1.5, '#e6c2a8') +
          ellEl(g, 57.4, 54.6, 2.4, 1.5, '#e6c2a8')
      ]),
      layers: [
        frame(left, 3, '毛边相框（左）'),
        shot(b, '照片 1（左）', left, { sky: ['#1d362a', '#132219'] }, (gg) => [
          () =>
            rectEl(gg, 17.4, 5, 12.2, 29, '#a7b3ad') +
            rectEl(gg, 18.4, 6, 10.2, 27, '#c3ccc6') +
            strokeEl(gg, [[23.5, 6], [23.5, 33]], 0.5, '#1d362a'),
          wear(11.8, 7.4, 62, { hair: '#16100e', long: true, top: '#f1f1f4', bottom: '#ececf0', kind: 'skirt', sleeve: 'short', pose: 'front', skin: '#e9c6ab', shoes: '#e8e8e8' }),
          () =>
            strokeEl(gg, [[8.2, 15], [19.2, 36.4]], 0.4, '#111111') +
            `<defs><pattern id="ygh" width="${n2(1.1 * gg.u)}" height="${n2(1.1 * gg.u)}" patternUnits="userSpaceOnUse">` +
            `<rect width="${n2(1.1 * gg.u)}" height="${n2(1.1 * gg.u)}" fill="#f4f4f4"/><rect width="${n2(0.55 * gg.u)}" height="${n2(0.55 * gg.u)}" fill="#151515"/>` +
            `<rect x="${n2(0.55 * gg.u)}" y="${n2(0.55 * gg.u)}" width="${n2(0.55 * gg.u)}" height="${n2(0.55 * gg.u)}" fill="#151515"/></pattern></defs>` +
            rectEl(gg, 16.4, 35.6, 6, 6.4, 'url(#ygh)', 0.6)
        ]),
        frame(right, 7, '毛边相框（右）'),
        shot(b, '照片 2（右）', right, { sky: ['#e4e0da', '#c4bcb2'] }, (gg) => [
          () => rectEl(gg, 70, 4.5, 4.6, 47, '#aaa298', 0, 'opacity="0.6"') + rectEl(gg, 90, 4.5, 7, 47, '#f0ede8'),
          wear(82.6, 5.6, 57, { hair: '#1a1310', top: '#8e8a66', bulk: 1.15, bottom: '#f3f0e8', kind: 'wide', sleeve: 'short', skin: '#e6c0a2', shoes: '#3a2a20' }),
          { scene: { sky: [], things: [thingAt(gg, 'handbag', 86.4, 40.4, 8.4, '#a8262c', '#761a1e', '#c84a40')] } }
        ]),
        text(b, '个人风格', {
          name: '主标题（弧形）',
          x: 50,
          y: 9.4,
          size: 12,
          ls: 9,
          arc: 92,
          weight: 900,
          color: '#ffffff',
          shadow: 0.9,
          shadowColor: 'rgba(30,20,10,0.5)'
        }),
        text(b, '最好的建议', { name: '副标题', x: 50, y: 43.6, size: 5.6, fitW: 30.5, ls: 0.3, weight: 900, color: '#141414' }),
        fullPath(b, `M67.4 18.6C73 21.6 76.2 30.6 ${tip[0]} ${tip[1]}${headD(tip, [70.6, 38.4], 1.6, 40)}`, {
          name: '白色手绘箭头',
          stroke: '#ffffff',
          sw: 0.32
        })
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 04 穿出理想风格：米色纸底的灵感板（八张穿搭照片、右上一块灯芯绒面料、几块带色号小字的色卡、金色星星）；
// 中间抠图人像（白边：长长的红棕色头发、橄榄绿毛衣、右手摊开），上下两行白色超粗圆润大字（深紫描边 + 紫色阴影）压在人前面
// ---------------------------------------------------------------------------

/** 一块色卡：色块 + 左上角一行色号小字 */
function chip(b: Board, box: BoxOpt, color: string, ink = '#ffffff'): [ReturnType<typeof rect>, ReturnType<typeof text>] {
  return [
    rect(b, { name: `色卡 ${color}`, ...box, keep: true, fill: color }),
    text(b, color, { name: '色号', x: box.x + 0.8, y: box.y + 1.3, pin: 'left', size: 1.1, weight: 500, color: ink, locked: true })
  ]
}

const dreamStyle: CoverPresetDef = {
  id: 'cv-y04',
  name: '穿出理想风格',
  style: '灵感板拼贴 · 色卡 · 抠图人像白边',
  tags: ['beauty', 'vlog', 'warm', 'wide'],
  wide: true,
  build: (b) => {
    const host: BoxOpt = { x: 20, y: 7, w: 66, y2: WIDE }
    const big = {
      font: 'douyin',
      weight: 700,
      color: '#ffffff',
      stroke: '#3c1f5c',
      sw: 0.3,
      shadow: 1.6,
      shadowColor: 'rgba(76,36,120,0.9)'
    }
    const skin = '#f0c4ac'
    const stars: Array<[number, number, number, number]> = [
      [4.8, 2.8, 3.2, 8],
      [1.8, 8, 1.6, -10],
      [31.4, 23.6, 2.2, 14],
      [65.6, 23.4, 3, -6],
      [93.6, 12.4, 2.8, 12],
      [97.4, 17.2, 1.9, -14],
      [18.8, 55.2, 2.8, 4],
      [62.4, 55.4, 2.2, -12]
    ]
    const cord: BoxOpt = { x: 82, y: 10.4, w: 13, h: 12.6 }
    let ribs = ''
    for (let x = cord.x + 0.5; x < cord.x + cord.w; x += 0.7) ribs += `M${n2(x)} ${cord.y}V${cord.y + (cord.h ?? 0)}`
    return makeSpec(b, {
      bg: '#e4dccf',
      layers: [
        full(b, { name: '纸底', fill: '#ece5d9', fill2: '#d6ccbd', radial: true }),
        shot(b, '照片 1', { x: 3, y: 2.6, w: 14, h: 23 }, { sky: ['#ece8e2', '#cfc8be'], ground: { y: 0.82, top: '#a87a4e', bottom: '#8a5e3a' } }, () => [
          wear(10, 4.2, 21.4, { hair: '#3a2418', top: '#8a5a3a', bulk: 1.15, bottom: '#a8a094', kind: 'wide', shoes: '#1e1e1e', skin: '#e8c4a8' })
        ]),
        shot(b, '照片 2', { x: 17, y: 1.6, w: 14, h: 24 }, { sky: ['#dcaa3a', '#b8862a'], ground: { y: 0.86, top: '#4a6a3a', bottom: '#8a2a2a' } }, () => [
          wear(24, 2.8, 22.4, { hair: '#1a1210', long: true, top: '#24242a', bottom: '#6a5a3a', kind: 'skirt', legs: '#2a2420', shoes: '#141414', skin: '#e8c4a8' })
        ]),
        shot(b, '照片 3', { x: 40, y: 0, w: 23, h: 26 }, { sky: ['#cfc8c0', '#a89e94'] }, () => [
          wear(55.6, 0.6, 31, { hair: '#c4561c', long: true, top: '#c8282a', bulk: 1.15, bottom: '#c8282a', kind: 'skirt', shoes: '#1e1e1e', skin: '#ecc8b0' })
        ]),
        shot(b, '照片 4', { x: 63, y: 0, w: 19.4, h: 20 }, { sky: ['#9a9894', '#77756f'] }, (gg) => [
          {
            scene: {
              sky: [],
              things: [
                thingAt(gg, 'jeans', 66.6, 14, 12, '#3a5684', '#2a4068', '#c8a060'),
                thingAt(gg, 'tee', 75.4, 11, 8, '#c8282a', '#a81e22', '#f2f2f2'),
                thingAt(gg, 'sneaker', 76, 19.4, 7, '#141414', '#2a2a2a', '#e8e8e8')
              ]
            }
          }
        ]),
        shot(b, '照片 5', { x: 0, y: 26, w: 17, h: 16.6 }, { sky: ['#a09c94', '#7c7870'] }, () => [
          wear(8, 27.2, 22, { hair: '#4a2a1e', long: true, top: '#4a3a7a', bulk: 1.2, bottom: '#2a3a6a', kind: 'wide', shoes: '#1e1e1e', skin: '#ecc8b0' })
        ]),
        shot(b, '照片 6', { x: 17, y: 26, w: 14, h: 18.4 }, { sky: ['#cac6be', '#8e8a82'] }, () => [
          wear(24.2, 27.4, 21, { hair: '#c8a878', long: true, top: '#5a6a8a', bulk: 1.15, bottom: '#3a3a44', kind: 'pants', shoes: '#1e1e1e', skin: '#ecc8b0' })
        ]),
        shot(b, '照片 7', { x: 63.4, y: 21, w: 16.8, h: 18.6 }, { sky: ['#ece8e2', '#d0c9c0'] }, () => [
          wear(71.2, 22.8, 21, { hair: '#2a1a14', long: true, top: '#8a8c94', bulk: 1.1, bottom: '#7a7c88', kind: 'wide', shoes: '#2a2a2a', skin: '#ecc8b0' })
        ]),
        shot(b, '照片 8', { x: 81, y: 26.2, w: 19, h: 21 }, { sky: ['#d9d1bd', '#b5a990'] }, (gg) => {
          const r = rand(13)
          let beads = ''
          for (let i = 0; i < 34; i += 1) {
            const t = i / 34
            const x = 83 + t * 15 + Math.sin(t * 9) * 1.4
            const y = 34 + Math.sin(t * Math.PI) * 6 + (r() - 0.5) * 1.2
            beads += ellEl(gg, x, y, 0.5, 0.5, i % 5 ? '#c41e1e' : '#f2b81c')
          }
          return [
            () =>
              `<path d="M${n2(gg.X(82.4))} ${n2(gg.Y(28.8))}H${n2(gg.X(96))}M${n2(gg.X(84))} ${n2(gg.Y(44.6))}H${n2(gg.X(92))}" stroke="#4a4232" stroke-width="${n2(0.7 * gg.u)}"/>` +
              ellEl(gg, 90.6, 37.6, 5.4, 3.6, '#5c6a62') +
              beads
          ]
        }),
        rect(b, { name: '灯芯绒面料', ...cord, keep: true, fill: '#a87634', fill2: '#8a5e26', angle: 90 }),
        fullPath(b, ribs, { name: '面料条纹', stroke: '#c8964e', sw: 0.18, opacity: 0.7 }),
        ...chip(b, { x: 82, y: 0, w: 9.6, h: 5.6 }, '#583C36'),
        ...chip(b, { x: 82, y: 5.6, w: 9.6, h: 4.8 }, '#C52716'),
        ...chip(b, { x: 91.6, y: 1.6, w: 8.4, h: 6.8 }, '#938178'),
        ...chip(b, { x: 1, y: 42.6, w: 11.6, h: 5.2 }, '#3A477E'),
        ...chip(b, { x: 1, y: 47.8, w: 11.6, h: 5.4 }, '#949447'),
        fullPath(b, stars.map(([x, y, r, rot]) => starD(x, y, r, rot)).join(''), {
          name: '金色星星',
          fill: '#e2d09a',
          fill2: '#9c8650',
          angle: 135,
          shadow: 0.4,
          shadowColor: 'rgba(60,40,10,0.35)'
        }),
        shot(b, '人像（换图后点「抠图」）', host, { sky: [] }, (g) => [
          () => portrait(g, 'yp4', false, 47.6, 9.6, 30.2, { hair: '#c4561c', skin: '#f2c8b0', cloth: '#5c6834', cloth2: '#4a5428' }, 1.1),
          () =>
            strokeEl(g, [[67, 47], [73.4, 37.4]], 5.4, '#5c6834') +
            ellEl(g, 75.6, 33.8, 3.4, 2.4, skin, -28) +
            strokeEl(g, [[76.8, 32.4], [80.4, 29.6]], 1.2, skin) +
            strokeEl(g, [[77.6, 33.6], [81.4, 31.6]], 1.2, skin) +
            strokeEl(g, [[78, 35], [81.4, 34]], 1.1, skin) +
            // 毛衣领口一圈、胸前一条项链
            `<path d="M${n2(g.X(40.6))} ${n2(g.Y(39.4))}Q${n2(g.X(47.6))} ${n2(g.Y(45))} ${n2(g.X(54.6))} ${n2(g.Y(39.4))}" fill="none" stroke="#3e4a22" stroke-width="${n2(0.6 * g.u)}"/>` +
            ellEl(g, 47.8, 46.6, 0.8, 1.1, '#a8302a')
        ], { edge: '#ffffff', ew: 1.1 }),
        text(b, '穿出', { name: '主标题（上）', x: 50, y: 6, size: 12.5, ls: 3.5, ...big }),
        text(b, '理想风格', { name: '主标题（下）', x: 50, y: 46.6, size: 16.5, fitW: 70, ls: 1.4, ...big })
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 05 你需要这个：四张竖条照片并排（白色细缝）：对镜自拍的黑衣女生、手腕上的玫瑰金手表、红色上衣 + 阔腿牛仔裤的对镜自拍、
// 浅色牛仔裤 + 小白鞋；底部压暗，超粗斜体大字「你需要」黄 +「这个」白（黑色投影），每格一个白色手写标注 + 打圈的小箭头
// ---------------------------------------------------------------------------
const youNeedThis: CoverPresetDef = {
  id: 'cv-y05',
  name: '你需要这个',
  style: '四联竖条 · 黄白斜体大字 · 手写标注',
  tags: ['beauty', 'daily', 'wide'],
  wide: true,
  build: (b) => {
    const s1: BoxOpt = { x: 0, y: 0, w: 24.4, h: WIDE }
    const s2: BoxOpt = { x: 25, y: 0, w: 24.6, h: WIDE }
    const s3: BoxOpt = { x: 50.2, y: 0, w: 27.4, h: WIDE }
    const s4: BoxOpt = { x: 78.2, y: 0, w: 21.8, h: WIDE }
    const big = { y: 45.2, size: 15, weight: 900, italic: true, shadow: 1.1, shadowColor: 'rgba(0,0,0,0.85)', sy: 0.35 }
    const first: TextOpt = { x: 8.6, color: '#fce704', pin: 'left', fitW: 47, ...big }
    const gap = 3.2
    const tags: Array<{ t: string; x: number; y: number; a: Pt; z: Pt; side: number }> = [
      { t: '简单就好', x: 11.8, y: 35.4, a: [10.6, 32.6], z: [12.6, 26.8], side: 1 },
      { t: '配饰很重要', x: 31.2, y: 17.6, a: [36.4, 19.6], z: [38.6, 25.2], side: -1 },
      { t: '提升质感', x: 71, y: 35.4, a: [70.2, 32.6], z: [68.4, 27.2], side: -1 },
      { t: '小白鞋', x: 94.2, y: 27.4, a: [92.4, 30.6], z: [90, 36.8], side: 1 }
    ]
    return makeSpec(b, {
      bg: '#ffffff',
      layers: [
        shot(b, '照片 1', s1, { sky: ['#cdbead', '#9a8c7c'], glow: [{ x: 0.7, y: 0.15, r: 0.5, color: 'rgba(255,240,220,0.35)' }] }, (g) => [
          () =>
            rectEl(g, 6.4, 2.6, 3, 3.8, '#f2ede4') +
            rectEl(g, 10.4, 4.6, 2.6, 3.2, '#e8e0d4') +
            rectEl(g, 14.6, 2, 3.4, 4.2, '#f4efe8') +
            rectEl(g, 18.8, 4.8, 2.8, 3.4, '#ece4d8') +
            strokeEl(g, [[1, 1], [3, 12], [1.6, 22], [3.4, 30]], 0.5, '#6a7a4a'),
          wear(12.2, 4.6, 96, { hair: '#2e211b', long: true, top: '#151517', sleeve: 'short', bottom: '#2a2a2e', shoes: '#141414', skin: '#e8c4a8' }),
          () => ellEl(g, 12.2, 12.4, 3.6, 4.6, '#e8c4a8') + phoneEl(g, 10.2, 8.8, 5.4, 11.4, '#e8c4a8')
        ]),
        shot(b, '照片 2（手表）', s2, { sky: ['#f0eae1', '#d9d0c4'] }, (g) => [
          () =>
            strokeEl(g, [[24, 52], [44, 6]], 11, '#e2b49a') +
            ellEl(g, 45.4, 3.2, 6.4, 5.6, '#e6bca2', -20) +
            `<path d="${polyPx(g, [[40, -2], [52, -2], [52, 16], [46, 13]])}" fill="#f6f1e8"/>`,
          { scene: { sky: [], things: [thingAt(g, 'watch', 36.4, 38.6, 17, '#e8b89a', '#d8c4b4', '#f8f6f2')] }, tf: `rotate(24 ${n2(g.X(36.4))} ${n2(g.Y(30))})` }
        ]),
        shot(b, '照片 3', s3, { sky: ['#ebe5dc', '#d4ccc2'] }, (g) => [
          () =>
            rectEl(g, 51, 18.6, 26.6, 18.4, '#f4f1ec') +
            `<path d="M${n2(g.X(51))} ${n2(g.Y(27.6))}H${n2(g.X(77.6))}" stroke="#d2ccc4" stroke-width="${n2(0.25 * g.u)}"/>` +
            rectEl(g, 52.4, 8.6, 9, 28, 'none', 0, `stroke="#3a3430" stroke-width="${n2(0.6 * g.u)}"`) +
            `<path d="${polyPx(g, [[70.6, 5.6], [72.4, 2.4], [74.2, 5.6]])}" fill="none" stroke="#a88a5a" stroke-width="${n2(0.3 * g.u)}"/>`,
          wear(63.6, 3.6, 54, { hair: '#1e1614', long: true, top: '#b02430', bulk: 1.12, sleeve: 'short', bottom: '#a4b8cc', kind: 'wide', shoes: '#e0e0e0', skin: '#e2b898' }),
          { scene: { sky: [], things: [thingAt(g, 'handbag', 56.6, 43.6, 10, '#8a6a4a', '#6a4e34', '#c8a060')] } },
          () => ellEl(g, 63.6, 7.4, 1.9, 2.5, '#e2b898') + phoneEl(g, 62.4, 4.4, 2.6, 4.8, '#e2b898')
        ]),
        shot(b, '照片 4（小白鞋）', s4, { sky: ['#9a9894', '#5e5c58'], glow: [{ x: 0.1, y: 0.05, r: 0.35, color: 'rgba(20,20,20,0.7)' }] }, (g) => [
          () =>
            `<path d="${polyPx(g, [[83, -2], [101, -2], [101, 30], [97, 33], [93, 31.6], [90, 25]])}" fill="#b6c7d8"/>` +
            `<path d="M${n2(g.X(88))} ${n2(g.Y(4))}C${n2(g.X(92))} ${n2(g.Y(12))} ${n2(g.X(93))} ${n2(g.Y(20))} ${n2(g.X(92))} ${n2(g.Y(28))}" fill="none" stroke="#9aaec4" stroke-width="${n2(0.4 * g.u)}"/>`,
          { scene: { sky: [], things: [thingAt(g, 'sneaker', 86.6, 36.4, 17.5, '#fbfbfb', '#d6d6d6', '#efefef')] }, tf: `translate(${n2(2 * g.X(86.6))} 0) scale(-1 1)` },
          { scene: { sky: [], things: [thingAt(g, 'sneaker', 94.4, 45.6, 15, '#f8f8f8', '#d2d2d2', '#ececec')] }, tf: `translate(${n2(2 * g.X(94.4))} 0) scale(-1 1)` }
        ]),
        band(b, { name: '底部压暗', y: 31, y2: WIDE, fill: 'rgba(0,0,0,0)', fill2: 'rgba(0,0,0,0.82)', angle: 0 }),
        ...tags.flatMap((n, i) => [
          fullPath(b, loopArrowD(n.a, n.z, 0.9, n.side), { name: `小箭头 ${i + 1}`, stroke: '#ffffff', sw: 0.2, shadow: 0.4, shadowColor: 'rgba(0,0,0,0.5)' }),
          note(b, n.t, { name: `手写标注 ${i + 1}`, x: n.x, y: n.y, size: 2.5 })
        ]),
        text(b, '你需要', { name: '主标题（黄）', ...first }),
        text(b, '这个', { name: '主标题（白）', ...big, x: textEnd('你需要', first) + gap, pin: 'left', fitW: 31.3, color: '#ffffff' })
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 06 八种穿搭风格：白底，两行各四个圆形照片格（黑色细圈），圆里平铺一整套穿搭（上衣、裤子、鞋 + 一两件配饰，描黑边像线稿插画），
// 圆下面黑色手写小标签
// ---------------------------------------------------------------------------

/** 一套平铺的穿搭：上衣、裤子、鞋的颜色，右边一列配饰（像素片段 / 单品） */
type Flat = {
  label: string
  tee: [string, string, string]
  jeans: [string, string, string]
  shoe: [string, string, string]
  side: (g: G, cx: number, cy: number) => { things?: Thing[]; svg?: string }
}

/** 棒球帽（侧前方，帽檐朝右）：帽顶底边中点 (x, y)、宽 w */
function capEl(g: G, x: number, y: number, w: number, c: string, brim: string): string {
  const P = (dx: number, dy: number): string => `${n2(g.X(x + dx * w))} ${n2(g.Y(y + dy * w))}`
  const line = `stroke="#1a1a1a" stroke-width="${n2(0.12 * g.u)}"`
  return (
    `<path d="M${P(-0.5, 0)}C${P(-0.5, -0.66)} ${P(0.5, -0.66)} ${P(0.5, 0)}Z" fill="${c}" ${line}/>` +
    `<path d="M${P(0.18, -0.04)}C${P(0.55, -0.08)} ${P(0.86, 0)} ${P(0.92, 0.12)}C${P(0.62, 0.16)} ${P(0.36, 0.12)} ${P(0.08, 0.06)}Z" fill="${brim}" ${line}/>`
  )
}

const LINE = 'stroke="#1a1a1a" stroke-width="1.6" stroke-linejoin="round"'

const FLATS: Flat[] = [
  {
    label: '滑板风',
    tee: ['#2a2a2c', '#1e1e20', '#5a5a5e'],
    jeans: ['#4a4a48', '#343432', '#e89ab4'],
    shoe: ['#1e1e1e', '#2a2a2a', '#e8a0b8'],
    side: (g, cx, cy) => ({
      svg:
        rectEl(g, cx + 3.6, cy - 7, 3, 10.6, '#1a1a1a', 1.5, `stroke="#1a1a1a" stroke-width="${n2(0.12 * g.u)}"`) +
        `<path d="M${n2(g.X(cx + 5.1))} ${n2(g.Y(cy - 5.6))}C${n2(g.X(cx + 4))} ${n2(g.Y(cy - 3))} ${n2(g.X(cx + 6.2))} ${n2(g.Y(cy - 0.2))} ${n2(g.X(cx + 5.1))} ${n2(g.Y(cy + 2.4))}" fill="none" stroke="#e89ab4" stroke-width="${n2(0.5 * g.u)}"/>` +
        ellEl(g, cx + 4.6, cy + 5.4, 0.7, 0.6, '#c8c8cc') +
        ellEl(g, cx + 6.2, cy + 5, 0.7, 0.6, '#c8c8cc')
    })
  },
  {
    label: '嘻哈',
    tee: ['#22305e', '#1a2448', '#f2f2f2'],
    jeans: ['#2c3650', '#202840', '#8a94a8'],
    shoe: ['#f4f4f4', '#d8d8d8', '#c8323a'],
    side: (g, cx, cy) => ({
      svg: capEl(g, cx + 4.4, cy - 4.6, 4.4, '#22305e', '#f2f2f2'),
      things: [thingAt(g, 'watch', cx + 5.2, cy + 2.6, 4.2, '#c8c8cc', '#9a9aa0', '#2a2a30')]
    })
  },
  {
    label: '高街',
    tee: ['#d2d2d6', '#b8b8be', '#8a8a90'],
    jeans: ['#c6c6cc', '#a8a8b0', '#7a7a82'],
    shoe: ['#f2f2f2', '#d4d4d4', '#bdbdbd'],
    side: (g, cx, cy) => ({
      things: [
        thingAt(g, 'headphones', cx + 5.2, cy - 2.6, 4.4, '#d4d4d8', '#bcbcc2', '#8a8a90'),
        thingAt(g, 'handbag', cx + 5.4, cy + 6.4, 4.6, '#dcdce0', '#b8b8be', '#8a8a90')
      ]
    })
  },
  {
    label: '日系',
    tee: ['#f0e8d8', '#ddd0ba', '#a82a3a'],
    jeans: ['#6a84a4', '#506a8a', '#c84a5a'],
    shoe: ['#f4f4f4', '#d8d8d8', '#e0e0e0'],
    side: (g, cx, cy) => ({ things: [thingAt(g, 'teddy', cx + 5.6, cy + 8.8, 3.6, '#2a2a2a', '#141414', '#8a8a8a')] })
  },
  {
    label: '极简',
    tee: ['#acacb0', '#929298', '#6a6a70'],
    jeans: ['#2a3346', '#1e2636', '#6a7488'],
    shoe: ['#6a4228', '#4a2c18', '#2a1a10'],
    side: (g, cx, cy) => ({
      things: [
        thingAt(g, 'perfume', cx + 5.4, cy - 2.4, 4.4, '#efe6c8', '#d6c8a0', '#2a2a2a'),
        thingAt(g, 'camera', cx + 5.2, cy + 4.4, 3.8, '#d8d8d8', '#a8a8ac', '#2a2a2e')
      ]
    })
  },
  {
    label: '机能',
    tee: ['#222224', '#161618', '#4a4a4e'],
    jeans: ['#2a2a2c', '#1c1c1e', '#5a5a5e'],
    shoe: ['#1a1a1a', '#2a2a2a', '#3a3a3a'],
    side: (g, cx, cy) => ({ things: [thingAt(g, 'handbag', cx + 5.4, cy + 1.6, 4.8, '#2a2a2c', '#141416', '#6a6a6e')] })
  },
  {
    label: '复古',
    tee: ['#26304c', '#1c2440', '#f2f2f2'],
    jeans: ['#2e3a56', '#222c44', '#8a94a8'],
    shoe: ['#1e1e1e', '#2a2a2a', '#f2f2f2'],
    side: (g, cx, cy) => ({
      svg:
        rectEl(g, cx + 3.6, cy - 7.2, 3.8, 2.2, '#1a1a1c', 0.5) +
        rectEl(g, cx + 4.2, cy - 4.4, 2.4, 4, '#1e1e1e', 0.4, `stroke="#1a1a1a" stroke-width="${n2(0.12 * g.u)}"`) +
        rectEl(g, cx + 4.2, cy - 3.2, 2.4, 1.2, '#c8282a'),
      things: [thingAt(g, 'camera', cx + 5.2, cy + 5.6, 4.6, '#d4d4d4', '#a4a4a8', '#1e1e22')]
    })
  },
  {
    label: '运动',
    tee: ['#1c1c20', '#121214', '#e8e8e8'],
    jeans: ['#1e1e20', '#141416', '#e0e0e0'],
    shoe: ['#1a1a1a', '#2a2a2a', '#2a2a2a'],
    side: (g, cx, cy) => ({
      svg: capEl(g, cx + 4.4, cy - 4.6, 4.2, '#1c1c20', '#1c1c20') + rectEl(g, cx + 3.4, cy - 0.2, 4.4, 1, '#1e1e20', 0.4)
    })
  }
]

const eightStyles: CoverPresetDef = {
  id: 'cv-y06',
  name: '八种穿搭风格',
  style: '白底 · 八个圆形单品图 · 手写标签',
  tags: ['beauty', 'know', 'wide'],
  wide: true,
  build: (b) => {
    const D = 21.5
    const xs = [12.1, 36.3, 60.6, 84.4]
    return makeSpec(b, {
      bg: '#ffffff',
      layers: FLATS.flatMap((f, i) => {
        const cx = xs[i % 4] ?? 50
        const cy = i < 4 ? 12.8 : 40.5
        const box: BoxOpt = { x: cx - D / 2, y: cy - D / 2, w: D, h: D }
        const g = cellG(b, box)
        const side = f.side(g, cx, cy)
        const wardrobe: Thing[] = [
          thingAt(g, 'tee', cx - 2.8, cy + 1, 10.4, ...f.tee),
          thingAt(g, 'jeans', cx - 2.8, cy + 10.1, 10.6, ...f.jeans),
          thingAt(g, 'sneaker', cx + 1.6, cy + 9.8, 5.4, ...f.shoe)
        ]
        // 右边一列配饰整体放大一点（绕这一列的中心）
        const ox = g.X(cx + 5.2)
        const oy = g.Y(cy)
        const big = `translate(${n2(ox)} ${n2(oy)}) scale(1.22) translate(${n2(-ox)} ${n2(-oy)})`
        return [
          photo(
            b,
            compose(g, [
              { scene: { sky: ['#ffffff', '#ffffff'] } },
              { scene: { sky: [], things: wardrobe }, attrs: LINE },
              { scene: { sky: [], things: side.things ?? [] }, tf: big, attrs: LINE },
              () => `<g transform="${big}">${side.svg ?? ''}</g>`
            ]),
            { name: `单品图 ${i + 1}（${f.label}）`, ...box, circle: true, stroke: '#1a1a1a', sw: 0.2 }
          ),
          text(b, f.label, { name: `标签 ${i + 1}`, x: cx, y: i < 4 ? 25.9 : 54.2, size: 3, font: 'marker', weight: 400, color: '#1a1a1a' })
        ]
      })
    })
  }
}

export const SHEET25: CoverPresetDef[] = [yourStyle, styleSecrets, personalStyle, dreamStyle, youNeedThis, eightStyles]
