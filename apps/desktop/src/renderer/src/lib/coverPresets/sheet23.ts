/**
 * 封面预设 · 第五批 · 美妆穿搭 YouTube 横版七款（横版 16:9，参考「排版参考1/封面」截图
 * 022741 / 022948 / 023517 / 024528 / 024555 / 024541 / 024625）：
 * 韩国人最爱的好物（药妆店货架 + 撕纸条大字 + 抠图人像粉边 + 三块毛笔刷小字）、不后悔清单（俯拍平铺一圈瓶罐 + 躺着的长发女生 + 白色宋体）、
 * 美妆补给站（浅粉底 + 椭圆羽化人像 + 玫红粗斜体）、20 套秋冬穿搭（白墙护墙板衣帽间 + 超大衬线数字）、
 * 怎样用旧衣服穿出高级感（白底左右两个抠图半身 + 手绘叉 / 对勾 + 黑色超粗宋体）、10 种风格（十个抠图全身人像一字排开）、
 * 聊聊叠穿（灰蓝底街拍拼贴 + 抠图主播白边 + 白色手绘泡泡框）。
 *
 * 截图自带的时长角标、频道 logo、水印不做；OLIVE YOUNG 换成「韩国必买」角标。
 * 抠图格（名字带「抠图」的格子）换完图点「抠图」：01 的人（粉色描边）、05 的左右两个人、06 的十个人、07 的主播（白边）都按人像抠；
 * 02 / 04 的人和瓶罐、衣架画在满版底图里，03 的人像、07 的街拍是普通照片格，整张换成自己的照片。
 */
import { scene, svgUrl, type Figure, type Scene, type ThingKind } from './art'
import { cell, person } from './batch5'
import {
  boardPx,
  fullPath,
  leafD,
  line,
  makeSpec,
  photo,
  rand,
  slotPx,
  text,
  type Board,
  type BoxOpt,
  type CoverPresetDef
  } from './kit'

const WIDE = 56.25
const n2 = (v: number): string => String(Math.round(v * 100) / 100)

type Pt = [number, number]

// ---------------------------------------------------------------------------
// 占位插画：按参考卡单位画，几层 scene() 和自己拼的 SVG 片段叠成一张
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

/** 满版底图：横版参考放进更高的版面时，整张参考在竖直正中（b.mid），上下多出来的地方接着画墙、地面 */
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

/** 插画参考卡的上下边：更高的版面里，插画顶边 / 底边对着参考卡的哪个 y（墙、货架往上下接着画） */
const spanOf = (g: G): [number, number] => [-g.Y(0) / g.u, (g.H - g.Y(0)) / g.u]

/** 一层：scene 走 art.ts（tf = 整层的 SVG 变换，平铺的瓶罐转个角度），函数是直接拼的 SVG 片段 */
type Part = ((g: G) => string) | { scene: Scene; tf?: string }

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
    body.push(p.tf ? `<g transform="${p.tf}">${inner}</g>` : inner)
  })
  return svgUrl(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${g.W}" height="${g.H}" viewBox="0 0 ${g.W} ${g.H}"><defs>${defs.join('')}</defs>${body.join('')}</svg>`
  )
}

/** 平铺的一件单品：[种类, 中心 x, 中心 y, 边长（单位，单品画在正方形里）, color, color2, accent] */
type Lay = [ThingKind, number, number, number, string, string, string?]

/**
 * 俯拍平铺的一圈瓶罐：每件单独一层 scene，绕自己的中心转到「瓶口朝外」（以 (ox, oy) 为圆心放射），再随机歪一点；
 * flip 的几件倒过来（瓶口朝里）
 */
function layOut(g: G, items: Lay[], ox: number, oy: number, seed: number): Part[] {
  const r = rand(seed)
  return items.map(([kind, cx, cy, size, c, c2, a]) => {
    const out = (Math.atan2(cy - oy, cx - ox) * 180) / Math.PI + 90
    const rot = out + (r() - 0.5) * 34 + (r() < 0.22 ? 180 : 0)
    return {
      scene: { sky: [], things: [{ kind, x: g.fx(cx), y: g.fy(cy + size / 2), h: g.fh(size), color: c, color2: c2, accent: a }] },
      tf: `rotate(${n2(rot)} ${n2(g.X(cx))} ${n2(g.Y(cy))})`
    }
  })
}

/** 人物（参考卡单位）：脚底 / 底边中心 (x, foot)、整个人物框高 h（art.ts 的人物画在 100 × 100 里） */
function fig(g: G, f: Omit<Figure, 'x' | 'y' | 'h'>, x: number, foot: number, h: number): Figure {
  return { ...f, x: g.fx(x), y: g.fy(foot), h: g.fh(h) }
}

/** 折线 / 多边形（参考卡单位 → 插画像素） */
const polyPx = (g: G, pts: Pt[], close = true): string => `M${pts.map(([x, y]) => `${n2(g.X(x))} ${n2(g.Y(y))}`).join('L')}${close ? 'Z' : ''}`

/** 一个矩形的路径片段（像素） */
const rectPx = (g: G, x: number, y: number, w: number, h: number): string =>
  `M${n2(g.X(x))} ${n2(g.Y(y))}h${n2(w * g.u)}v${n2(h * g.u)}h${n2(-w * g.u)}Z`

/**
 * 一身穿搭（全身像占位）：照剪影的路子不画五官，头是一团发色，上衣 / 下装 / 鞋按穿搭的颜色分块，一眼看得出「这里放一个人、穿什么」。
 * art.ts 的全身剪影是一整块长袍似的轮廓，看不出上下装，穿搭封面用这个
 */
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

// ---------------------------------------------------------------------------
// 装饰路径（fullPath 用，版面单位）
// ---------------------------------------------------------------------------

/** 撕纸的毛边：顺着多边形的每条边每隔 step 往外 / 往里抖一下（jag），偶尔咬进去一大口 */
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

/** 多边形往里收 d（各点朝重心挪）：撕纸的白色纤维边 = 外面一圈白、里面收一点的彩色 */
function inset(pts: Pt[], d: number): Pt[] {
  const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length
  const cy = pts.reduce((s, p) => s + p[1], 0) / pts.length
  return pts.map(([x, y]) => {
    const l = Math.hypot(x - cx, y - cy) || 1
    return [x + ((cx - x) / l) * d, y + ((cy - y) / l) * d]
  })
}

/** 手绘的一笔（实心多边形）：顺着 pts 走，中间粗 w、两头收尖 */
function inkD(pts: Pt[], w: number, seg = 12): string {
  const dense: Pt[] = []
  for (let i = 0; i < pts.length - 1; i += 1) {
    const [ax, ay] = pts[i] as Pt
    const [zx, zy] = pts[i + 1] as Pt
    for (let k = 0; k < seg; k += 1) dense.push([ax + ((zx - ax) * k) / seg, ay + ((zy - ay) * k) / seg])
  }
  dense.push(pts[pts.length - 1] as Pt)
  const L: Pt[] = []
  const R: Pt[] = []
  dense.forEach((p, i) => {
    const q = dense[Math.min(dense.length - 1, i + 1)] as Pt
    const o = dense[Math.max(0, i - 1)] as Pt
    const dx = q[0] - o[0]
    const dy = q[1] - o[1]
    const len = Math.hypot(dx, dy) || 1
    const t = i / (dense.length - 1)
    const half = (w / 2) * (0.3 + 0.7 * Math.pow(Math.sin(Math.PI * t), 0.5))
    L.push([p[0] - (dy / len) * half, p[1] + (dx / len) * half])
    R.push([p[0] + (dy / len) * half, p[1] - (dx / len) * half])
  })
  return `M${[...L, ...R.reverse()].map(([x, y]) => `${n2(x)} ${n2(y)}`).join('L')}Z`
}

/** 四角星芒（实心）：中心 (cx, cy)、半径 r，四条弧边往里收 */
function sparkD(cx: number, cy: number, r: number): string {
  const q = (x: number, y: number): string => `Q${n2(cx)} ${n2(cy)} ${n2(x)} ${n2(y)}`
  return `M${n2(cx)} ${n2(cy - r)}${q(cx + r * 0.72, cy)}${q(cx, cy + r)}${q(cx - r * 0.72, cy)}${q(cx, cy - r)}Z`
}

// ---------------------------------------------------------------------------
// 01 韩国人最爱的好物：药妆店货架照片底，顶部白色撕纸条上粉红字距宽的粗字；四角几片薄荷绿撕纸；
// 中间抠图人像（双手食指朝上，粉色描边），三块斜放的白色毛笔刷上粉红手写小字；左下白底黑描边胶囊角标
// ---------------------------------------------------------------------------

/** 药妆店货架：一层层白色隔板，板上一排排粉嫩的盒子瓶子，隔板边上一溜白价签（更高的版面上下接着排） */
function shelvesSvg(g: G): string {
  const r = rand(41)
  const [top, bottom] = spanOf(g)
  const colors = ['#f6cdd3', '#cfeadf', '#ffffff', '#f8e6c8', '#e9edf0', '#b9e0d4', '#f4d7de', '#f3f0e8', '#d9e8f3', '#f6c9a8', '#a8dccb', '#fbe9ee']
  const marks = ['#e2768a', '#5bb89a', '#f2a24a', '#7a9cc8', '#ffffff']
  const goods: Record<string, string> = {}
  const label: Record<string, string> = {}
  let caps = ''
  let planks = ''
  let lips = ''
  let tags = ''
  const add = (bag: Record<string, string>, c: string, d: string): void => {
    bag[c] = (bag[c] ?? '') + d
  }
  for (let y = 15 - 11 * Math.ceil((15 - top) / 11); y < bottom + 11; y += 11) {
    for (let x = -1; x < 101;) {
      const w = 2.4 + r() * 3.4
      const h = 4.2 + r() * 4.6
      const c = colors[Math.floor(r() * colors.length)] ?? '#ffffff'
      const bottle = r() < 0.28
      if (bottle) {
        // 瓶子：窄一点的瓶身 + 深色瓶盖
        add(goods, c, rectPx(g, x + w * 0.18, y - h * 0.8, w * 0.64, h * 0.8))
        caps += rectPx(g, x + w * 0.32, y - h, w * 0.36, h * 0.2)
      } else add(goods, c, rectPx(g, x + 0.1, y - h, w - 0.2, h))
      if (r() < 0.75) add(label, marks[Math.floor(r() * marks.length)] ?? '#ffffff', rectPx(g, x + w * 0.24, y - h * 0.6, w * 0.52, h * 0.16))
      x += w
    }
    planks += rectPx(g, -1, y, 102, 1.5)
    lips += rectPx(g, -1, y + 1.2, 102, 0.35)
    for (let x = 1 + r() * 3; x < 100; x += 4 + r() * 4) tags += rectPx(g, x, y + 0.3, 2.6, 0.8)
  }
  const fill = (bag: Record<string, string>, extra = ''): string =>
    Object.entries(bag)
      .map(([c, d]) => `<path d="${d}" fill="${c}"${extra}/>`)
      .join('')
  return (
    `<defs><linearGradient id="xsw" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e2e6e8"/><stop offset="1" stop-color="#c9d0d4"/></linearGradient></defs>` +
    `<rect width="${g.W}" height="${g.H}" fill="url(#xsw)"/>` +
    // 两根竖着的货架立柱
    `<path d="${rectPx(g, 23.6, top, 1, bottom - top)}${rectPx(g, 75.4, top, 1, bottom - top)}" fill="#cdd2d6"/>` +
    fill(goods, ' stroke="#d6d9dc" stroke-width="1"') +
    fill(label, ' opacity="0.8"') +
    `<path d="${caps}" fill="#8f9aa3"/>` +
    `<path d="${planks}" fill="#eef0f2"/><path d="${lips}" fill="#b9c0c6"/><path d="${tags}" fill="#ffffff" stroke="#c8cdd2" stroke-width="1"/>`
  )
}

/** 01 的人：举起双手、食指朝上（袖子、拳头、手指自己画，身子借 art.ts 的半身像） */
function pointUpArt(g: G): Part[] {
  const sleeve = '#e4d4ef'
  const skin = '#f2ccb6'
  const stroke = (pts: Pt[], w: number, c: string): string =>
    `<path d="${polyPx(g, pts, false)}" fill="none" stroke="${c}" stroke-width="${n2(w * g.u)}" stroke-linecap="round" stroke-linejoin="round"/>`
  const fist = (x: number, y: number, tip: Pt): string =>
    `<ellipse cx="${n2(g.X(x))}" cy="${n2(g.Y(y))}" rx="${n2(2.3 * g.u)}" ry="${n2(2.7 * g.u)}" fill="${skin}"/>` +
    stroke([[x + (tip[0] - x) * 0.25, y - 1.6], tip], 1.25, skin)
  return [
    // 袖子：大臂往外撑开、小臂折回来举到头顶两边
    () => stroke([[37, 45], [26, 30.5]], 7, sleeve) + stroke([[26, 30.5], [34.6, 17.5]], 5.6, sleeve),
    () => stroke([[63, 45], [74.5, 34.5]], 7, sleeve) + stroke([[74.5, 34.5], [62.4, 25]], 5.6, sleeve),
    { scene: { sky: [], figures: [fig(g, { kind: 'bust', tone: ['#3b2a24', '#e2d2ee'] }, 50, 56.6, 39)] } },
    () => fist(36.4, 14.8, [38.6, 6.8]) + fist(60.6, 22.3, [57.2, 15.4])
  ]
}

const koreaLoved: CoverPresetDef = {
  id: 'cv-w01',
  name: '韩国人最爱的好物！',
  style: '撕纸条 · 抠图粉边',
  tags: ['beauty', 'wide', 'vlog'],
  wide: true,
  build: (b) => {
    const pink = '#de5f78'
    const mint = '#bfe1d0'
    const strip: Pt[] = [
      [7.4, 1.8],
      [92.6, 0.9],
      [92.9, 11.7],
      [7.7, 12.7]
    ]
    const scraps: Pt[][] = [
      [[-1, -1], [13.5, -1], [11, 3.5], [6.5, 8.5], [1.5, 10.5], [-1, 10]],
      [[79, -1], [101, -1], [101, 9], [95, 8], [88.5, 5.5], [82, 2.6]],
      [[-1, 46], [6, 47.2], [12.5, 50.5], [15.5, 57.5], [-1, 57.5]],
      [[101, 45], [101, 57.5], [77.5, 57.5], [81.5, 52.5], [90, 48.2]]
    ]
    const plate = (t: string, x: number, y: number, rot: number, seed: number, name: string): ReturnType<typeof text> =>
      text(b, t, { name, x, y, size: 4.8, font: 'marker', weight: 400, ls: 0.7, color: pink, stroke: pink, sw: 0.16, bg: '#ffffff', plate: 'brush', pad: 1.9, seed, rot })
    const who: BoxOpt = { x: 17, y: 4, w: 66, y2: WIDE }
    return makeSpec(b, {
      bg: '#e6e9ec',
      photo: compose(boardG(b), [shelvesSvg]),
      layers: [
        fullPath(b, scraps.map((p, i) => tornD(11 + i, p, 0.55)).join(''), { name: '薄荷绿撕纸（纸边）', fill: '#f3f8f5' }),
        fullPath(b, scraps.map((p, i) => tornD(21 + i, inset(p, 0.7), 0.4)).join(''), { name: '薄荷绿撕纸', fill: mint }),
        fullPath(b, tornD(5, strip.map(([x, y]) => [x + 0.45, y + 0.75] as Pt), 0.35), { name: '撕纸条（粉边）', fill: pink }),
        fullPath(b, tornD(6, strip, 0.35), { name: '撕纸条', fill: '#fbfbfb' }),
        text(b, '韩国人最爱的好物！', { name: '主标题', x: 50.2, y: 6.9, size: 7, fitW: 77, ls: 1.4, weight: 900, color: pink }),
        plate('护肤', 19.5, 23.6, -14, 3, '标签（左）'),
        plate('美发', 49.4, 18.2, -4, 5, '标签（中）'),
        plate('彩妆', 80.8, 24.6, 13, 8, '标签（右）'),
        photo(b, compose(cellG(b, who), pointUpArt(cellG(b, who))), { name: '人像（换图后点「抠图」）', ...who, edge: '#ea6f88', ew: 0.45 }),
        text(b, '韩国必买', {
          name: '角标',
          x: 4.6,
          y: 48.4,
          pin: 'left',
          size: 4,
          fitW: 21,
          ls: 0.9,
          weight: 900,
          color: '#151515',
          bg: '#ffffff',
          pad: 1.3,
          r: 4,
          bgStroke: '#151515',
          bgSw: 0.55
        })
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 02 不后悔清单：俯拍米色针织毯，一圈化妆品瓶罐按颜色分区（左上黄橙、左下粉红、上边青绿蓝、右边紫粉、右下灰黑），
// 中间躺着的长发女生（一只手枕在头后）；底部白色宋体大字，字距拉开
// ---------------------------------------------------------------------------

/** 针织毯：米色底 + 一道道竖着的罗纹（亮线 + 暗线），中间略亮 */
function knitSvg(g: G): string {
  let hi = ''
  let lo = ''
  for (let x = 0; x <= 100; x += 1.15) {
    hi += `M${n2(g.X(x))} 0V${g.H}`
    lo += `M${n2(g.X(x + 0.55))} 0V${g.H}`
  }
  return (
    `<defs><radialGradient id="xkn" cx="0.5" cy="0.45" r="0.7"><stop offset="0" stop-color="#e6cfb4"/><stop offset="1" stop-color="#d2b391"/></radialGradient></defs>` +
    `<rect width="${g.W}" height="${g.H}" fill="url(#xkn)"/>` +
    `<path d="${hi}" stroke="#f0dfca" stroke-width="${n2(0.35 * g.u)}" opacity="0.55"/>` +
    `<path d="${lo}" stroke="#c4a382" stroke-width="${n2(0.18 * g.u)}" opacity="0.45"/>`
  )
}

const FLAT: Lay[] = [
  // 左上：黄 / 橙
  ['perfume', 5, 5, 10, '#ffe9a0', '#c99a3a', '#f5b81c'],
  ['tube', 13.5, 4.5, 11, '#f6f1e0', '#e2d8bc', '#e9c46a'],
  ['palette', 20.5, 4, 6, '#2e4a2e', '#1f3320', '#d84a3a'],
  ['perfume', 10, 15, 10, '#ffd27a', '#c8902a', '#f0a020'],
  ['tube', 18.5, 13.5, 12, '#fbe24a', '#f2c81c', '#ffffff'],
  ['pump', 25.5, 15, 13, '#f6f2dc', '#e6dfc0', '#f8e9a8'],
  ['mascara', 31.5, 18.5, 14, '#2e8a5a', '#1f6a44'],
  ['creamJar', 2, 15.5, 6, '#f2a640', '#d8862a', '#f6b860'],
  ['tube', 8.5, 23.5, 12, '#ffa62a', '#f08a1a', '#ffd06a'],
  ['tube', 17, 25.5, 12, '#ffe23a', '#f6c81a', '#ffffff'],
  ['dropper', 23.5, 27, 9, '#ffd84a', '#f2b81c', '#f2a81c'],
  ['pump', 30, 27.5, 10, '#f4f6f0', '#d8e8d8', '#4aa86a'],
  ['tube', 6.5, 30.5, 12, '#fbe8ec', '#f2c8d0', '#ffffff'],
  ['creamJar', 22, 34.5, 6, '#ffd23a', '#f4b81a', '#ffe060'],
  // 左下：粉 / 红
  ['tube', 9, 38, 13, '#f8c8d0', '#eea8b6', '#ffffff'],
  ['dropper', 17.5, 39, 8, '#f6b4bc', '#e894a0', '#f0a0aa'],
  ['pump', 12, 45.5, 12, '#ff9a6a', '#f07a4a', '#ffd0b0'],
  ['lipstick', 2.5, 44, 8, '#d81e3a', '#a8102a', '#e01e3c'],
  ['tube', 4, 52, 11, '#d01a34', '#a8102a', '#f2f2f2'],
  ['creamJar', 15, 53, 7, '#f4a0a8', '#e07a86', '#f8c0c6'],
  // 上边：棕 / 绿 / 青 / 蓝
  ['dropper', 27, 4.5, 10, '#8a6a52', '#6a5040', '#3a2a22'],
  ['tube', 33, 4.5, 11, '#5aba6a', '#3a9a4e', '#e8f8e8'],
  ['tube', 39.5, 4, 10, '#9adcc8', '#6ac4ae', '#ffffff'],
  ['creamJar', 47.5, 1.5, 7, '#2e9a3a', '#1e7a2a', '#36a844'],
  ['pump', 55, 3, 10, '#4aa8e8', '#2a88d0', '#8ad0f8'],
  ['tube', 60, 4, 11, '#28a8d8', '#1488c0', '#a8e4f8'],
  ['mascara', 64.5, 5.5, 12, '#1aa0d8', '#0a7ab8'],
  ['tube', 68, 9, 10, '#f4f6fa', '#d0d8e8', '#1a2a6a'],
  ['pump', 74.5, 3.5, 9, '#1e2a5a', '#14204a', '#ffffff'],
  ['perfume', 81, 8.5, 11, '#bff0e8', '#9ad8d0', '#d8fbf4'],
  ['creamJar', 90, 10, 9, '#f070b0', '#d04a90', '#4ab0e8'],
  ['creamJar', 97, 7, 8, '#cfe6ee', '#a8ccd8', '#e0f0f4'],
  // 右边：淡紫 / 紫 / 粉
  ['creamJar', 78.5, 19.5, 9, '#d8c4f0', '#b8a0e0', '#e4d4f8'],
  ['tube', 91, 18.5, 13, '#e2d4f6', '#c8b4ec', '#ffffff'],
  ['tube', 75.5, 28, 12, '#b48ae8', '#9a6ad8', '#e0d0f8'],
  ['dropper', 83.5, 27, 8, '#f4b0d8', '#e090c0', '#e870b0'],
  ['tube', 93, 27, 13, '#a868e0', '#8848c8', '#ffffff'],
  ['tube', 79, 36, 12, '#f4eef6', '#e0d0e8', '#f0a0c8'],
  ['pump', 92, 37.5, 12, '#e0a8f0', '#c888e0', '#f8d0f8'],
  // 右下：珊瑚 / 灰 / 黑
  ['creamJar', 78.5, 44, 9, '#f0a0a0', '#d88080', '#f4b4b0'],
  ['tube', 92, 44, 12, '#c0c0c8', '#a0a0aa', '#ffffff'],
  ['pump', 92.5, 51, 10, '#8a8a92', '#6a6a72', '#d0d0d8'],
  ['mascara', 82, 52, 10, '#3a3238', '#2a2228'],
  ['tube', 98, 54, 9, '#2a2a30', '#1a1a20', '#d0d0d0']
]

/** 躺着的女生：枕在头后的一只袖子、铺开的长发、半身像（脸朝上） */
function lyingArt(g: G): Part[] {
  return [
    () =>
      `<path d="${polyPx(g, [[65, 35], [73, 23], [69.5, 13], [61, 12]], false)}" fill="none" stroke="#efcfd8" stroke-width="${n2(6.5 * g.u)}" stroke-linecap="round" stroke-linejoin="round"/>`,
    () => {
      // 铺在毯子上的长发：头两边各一大绺，往下散开
      const P = (x: number, y: number): string => `${n2(g.X(x))} ${n2(g.Y(y))}`
      return (
        `<path d="M${P(50, 7)}C${P(40, 7)} ${P(35, 15)} ${P(36, 24)}C${P(36.5, 32)} ${P(31, 38)} ${P(30, 46)}C${P(34, 47)} ${P(38, 44)} ${P(41, 40)}` +
        `L${P(59, 40)}C${P(62, 43)} ${P(66, 45)} ${P(70, 43)}C${P(67, 36)} ${P(63.5, 31)} ${P(64, 23)}C${P(64.5, 14)} ${P(60, 7)} ${P(50, 7)}Z" fill="#2c1d19"/>`
      )
    },
    { scene: { sky: [], figures: [fig(g, { kind: 'bust', tone: ['#3a2622', '#f2d2da'] }, 50, 48.3, 45)] } }
  ]
}

const noRegrets: CoverPresetDef = {
  id: 'cv-w02',
  name: '不后悔清单。',
  style: '俯拍平铺 · 宋体大字',
  tags: ['beauty', 'wide', 'warm'],
  wide: true,
  build: (b) => {
    const g = boardG(b)
    return makeSpec(b, {
      bg: '#dcc2a5',
      photo: compose(g, [
        knitSvg,
        () =>
          `<defs><filter id="xsh" x="-10%" y="-10%" width="120%" height="120%"><feDropShadow dx="0" dy="${n2(0.25 * g.u)}" stdDeviation="${n2(0.3 * g.u)}" flood-color="#6a4a2a" flood-opacity="0.35"/></filter></defs><g filter="url(#xsh)">`,
        ...layOut(g, FLAT, 50, 24, 7),
        () => '</g>',
        ...lyingArt(g)
      ]),
      layers: [
        text(b, '不后悔清单。', {
          name: '主标题',
          x: 48.5,
          y: 48,
          size: 8,
          fitW: 54,
          ls: 1.1,
          font: 'serif',
          weight: 600,
          color: '#ffffff',
          shadow: 0.9,
          shadowColor: 'rgba(70,40,30,0.35)'
        })
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 03 美妆补给站：浅粉白底，左边一张竖照片（椭圆羽化成白），右边玫红粗斜体大字两行 + 两行带下划线的深色小字
// ---------------------------------------------------------------------------

/** 椭圆羽化遮罩（装饰图）：中间透明，边上一圈泛白，最外面和底色接上（格子的直边看不出来） */
function featherSvg(W: number, H: number, bg: string): string {
  return svgUrl(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>` +
    `<radialGradient id="m" cx="0.5" cy="0.5" r="0.5" gradientTransform="translate(0.5 0.5) scale(1 1.55) translate(-0.5 -0.5)">` +
    `<stop offset="0.6" stop-color="#ffffff" stop-opacity="0"/><stop offset="0.84" stop-color="#ffffff" stop-opacity="0.82"/><stop offset="1" stop-color="${bg}"/></radialGradient>` +
    `</defs><rect width="${W}" height="${H}" fill="url(#m)"/></svg>`
  )
}

const beautyStation: CoverPresetDef = {
  id: 'cv-w03',
  name: '美妆补给站',
  style: '羽化人像 · 玫红斜体',
  tags: ['beauty', 'wide', 'warm'],
  wide: true,
  build: (b) => {
    const bg = '#efe6e9'
    const rose = '#fb2a76'
    const pic: BoxOpt = { x: 9, y: 0, w: 32, y2: WIDE }
    const sub = { size: 3.3, weight: 400, color: '#2a2628' }
    return makeSpec(b, {
      bg,
      layers: [
        cell(b, '人像照片', pic, {
          sky: ['#a9aaa5', '#cfd0ca', '#e9e9e4'],
          glow: [{ x: 0.75, y: 0.3, r: 0.5, color: 'rgba(255,255,255,0.6)' }],
          figures: [{ kind: 'bustMale', x: 0.44, y: 1.12, h: 0.9, tone: ['#3a2c26', '#e6e2d6'], rim: 'rgba(255,255,255,0.5)' }]
        }),
        photo(b, featherSvg(...slotPx(b, pic), bg), { name: '羽化遮罩', ...pic, deco: true, locked: true }),
        text(b, '美妆', { name: '主标题（上）', x: 71, y: 14.6, size: 12.5, font: 'douyin', weight: 700, italic: true, color: rose }),
        text(b, '补给站', { name: '主标题（下）', x: 70.5, y: 26.6, size: 12.5, font: 'douyin', weight: 700, italic: true, color: rose }),
        text(b, '精选好物 · 平价替代', { name: '小字（上）', x: 70, y: 36, fitW: 36, ...sub }),
        line(b, { name: '下划线（上）', x1: 52, y1: 38.3, x2: 88, y2: 38.3, color: '#2a2628', sw: 0.22 }),
        text(b, '（附清单）', { name: '小字（下）', x: 69.6, y: 40.6, fitW: 15, ...sub }),
        line(b, { name: '下划线（下）', x1: 63.2, y1: 42.9, x2: 76.2, y2: 42.9, color: '#2a2628', sw: 0.22 })
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 04 20 套秋冬穿搭：白墙护墙板衣帽间（左边橄榄树 + 白格子柜放包和靴子，右边金色衣架挂一排衣服，中间站着的女生全身）；
// 左上超大深灰衬线数字，右上深灰宋体粗字。数字在人左边、不挡人
// ---------------------------------------------------------------------------

/** 衣帽间：墙、护墙板框线、踢脚线、木地板、橄榄树、白格子柜、金色衣架和一排衣服 */
function roomSvg(g: G): string {
  const [top, bottom] = spanOf(g)
  const u = g.u
  const P = (x: number, y: number): string => `${n2(g.X(x))} ${n2(g.Y(y))}`
  let s =
    `<defs><linearGradient id="xwl" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#e7e4e1"/><stop offset="0.5" stop-color="#f1efed"/><stop offset="1" stop-color="#e5e2df"/></linearGradient>` +
    `<linearGradient id="xfl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#cfae8e"/><stop offset="1" stop-color="#b48e6c"/></linearGradient></defs>` +
    `<rect width="${g.W}" height="${g.H}" fill="url(#xwl)"/>`
  // 护墙板：上下两排方框（暗边 + 错开一点的亮边）、腰线、踢脚线
  let dark = ''
  let light = ''
  for (const [x0, x1] of [[2, 19.5], [22, 44], [46.5, 64.5], [67, 97.5]] as Pt[]) {
    dark += rectPx(g, x0, top + 1.5, x1 - x0, 27 - top - 1.5) + rectPx(g, x0, 30, x1 - x0, 15)
    light += rectPx(g, x0 + 0.3, top + 1.8, x1 - x0, 27 - top - 1.5) + rectPx(g, x0 + 0.3, 30.3, x1 - x0, 15)
  }
  s +=
    `<path d="${light}" fill="none" stroke="#fbfaf8" stroke-width="${n2(0.3 * u)}"/><path d="${dark}" fill="none" stroke="#d6d2cd" stroke-width="${n2(0.3 * u)}"/>` +
    `<path d="${rectPx(g, -1, 28.2, 102, 0.6)}" fill="#dcd8d3"/>` +
    `<path d="${rectPx(g, -1, 46.2, 102, 3.3)}" fill="#ebe8e4"/><path d="${rectPx(g, -1, 46.2, 102, 0.35)}" fill="#d2cdc8"/>` +
    `<path d="${rectPx(g, -1, 49.5, 102, bottom - 49.5 + 1)}" fill="url(#xfl)"/>`
  let planks = ''
  for (let y = 51; y < bottom; y += 2.2 + (y - 49) * 0.25) planks += `M0 ${n2(g.Y(y))}H${g.W}`
  s += `<path d="${planks}" stroke="#a88462" stroke-width="${n2(0.15 * u)}" opacity="0.6"/>`
  // 橄榄树：细树干 + 几根枝 + 一团团细长的叶子，白色花盆
  const r = rand(17)
  const leafCols = ['#5d6c45', '#7b8a5a', '#4b5838']
  const leaves = leafCols.map(() => '')
  // 树冠是几团叶簇（不是均匀的一个圆），叶子朝下垂
  const clumps: Array<[number, number, number, number]> = [
    [5, 14, 4.5, 5],
    [12.5, 12, 4.5, 5.5],
    [8.5, 22, 6.5, 5],
    [14.5, 24, 4.5, 4.5],
    [3.5, 27, 4, 4],
    [9.5, 31, 4.5, 3]
  ]
  for (let i = 0; i < 320; i += 1) {
    const [ccx, ccy, rx, ry] = clumps[Math.floor(r() * clumps.length)] ?? [9, 20, 5, 5]
    const a = r() * Math.PI * 2
    const d = Math.sqrt(r())
    const x = ccx + Math.cos(a) * d * rx
    const y = ccy + Math.sin(a) * d * ry
    const k = Math.floor(r() * leafCols.length)
    leaves[k] += leafD(g.X(x), g.Y(y), 1.7 * u, 0.34 * u, 40 + r() * 100 + (r() < 0.5 ? 0 : 180))
  }
  s +=
    `<path d="M${P(8.4, 45)}C${P(7.6, 36)} ${P(9.6, 28)} ${P(8.6, 14)}M${P(8.4, 30)}L${P(4, 22)}M${P(8.8, 26)}L${P(14, 18)}M${P(8.6, 20)}L${P(11.5, 11)}" fill="none" stroke="#6b5a48" stroke-width="${n2(0.45 * u)}" stroke-linecap="round"/>` +
    leaves.map((d, k) => `<path d="${d}" fill="${leafCols[k] ?? '#5d6c45'}"/>`).join('') +
    `<path d="${polyPx(g, [[3.6, 44.2], [12.6, 44.2], [11.6, 52.2], [4.6, 52.2]])}" fill="#f6f5f3"/><path d="${rectPx(g, 3.6, 44.2, 9, 0.8)}" fill="#e2e0dc"/>`
  // 白格子柜：外框 + 四格（格子里压暗一点），顶上一摞书和小摆件，右下一双棕色长靴
  s +=
    `<path d="${rectPx(g, 13.6, 33, 21.5, 20.4)}" fill="#f7f7f5"/>` +
    `<path d="${rectPx(g, 14.7, 34.1, 9.4, 8.7)}${rectPx(g, 25.2, 34.1, 8.8, 8.7)}${rectPx(g, 14.7, 43.9, 9.4, 8.5)}${rectPx(g, 25.2, 43.9, 8.8, 8.5)}" fill="#e6e4e0"/>` +
    `<path d="${rectPx(g, 22.5, 31.6, 6.6, 0.7)}${rectPx(g, 23, 30.9, 5.8, 0.7)}" fill="#d9d4cc"/><path d="${rectPx(g, 22.9, 32.3, 6.1, 0.7)}" fill="#8a8f96"/>` +
    `<path d="${rectPx(g, 30.6, 30.6, 1.5, 2.4)}" fill="#c7a77d"/><path d="${rectPx(g, 15.6, 32.2, 2.8, 0.8)}" fill="#3a3a3e"/>` +
    `<path d="${polyPx(g, [[27.4, 45], [29.2, 45], [29.2, 51.4], [30.4, 52.2], [27.4, 52.2]])}${polyPx(g, [[30.3, 45.2], [32.1, 45.2], [32.1, 51.4], [33.3, 52.2], [30.3, 52.2]])}" fill="#8b5a37"/>`
  // 金色衣架：顶杆、两根立柱、底座
  s += `<path d="M${P(67.6, 49.6)}V${n2(g.Y(14.6))}H${n2(g.X(95.6))}V${n2(g.Y(49.6))}M${P(66.4, 49.6)}H${n2(g.X(96.8))}" fill="none" stroke="#c9a46a" stroke-width="${n2(0.45 * u)}"/>`
  // 一排挂着的衣服：衣架钩 + 带肩线的衣身，长短、宽窄、颜色不一
  const cr = rand(29)
  const cols = ['#1c1a1c', '#efe9df', '#a8774e', '#2a2a2e', '#8d8d8f', '#f4f1ea', '#39302b', '#c6b8a5', '#1a1a1a', '#5a4d44', '#ffffff', '#2e3440', '#b0a596']
  let hooks = ''
  let clothes = ''
  // 后面先挂一排深色的（把空当填满），前面一排长短、颜色不一
  clothes += `<path d="${polyPx(g, [[68.8, 16.4], [94.6, 16.4], [94.6, 40], [68.8, 41]])}" fill="#2a2628"/>`
  for (let x = 68.6; x < 94.2;) {
    const w = 1.6 + cr() * 1.8
    const len = cr() < 0.55 ? 25 + cr() * 7 : 15 + cr() * 9
    const c = cols[Math.floor(cr() * cols.length)] ?? '#1c1a1c'
    hooks += `M${P(x + w / 2, 14.6)}L${P(x + w / 2, 16)}`
    clothes += `<path d="${polyPx(g, [[x, 16.8], [x + w / 2, 15.9], [x + w, 16.8], [x + w + 0.25, 15.6 + len], [x - 0.25, 15.6 + len]])}" fill="${c}" stroke="#00000026" stroke-width="1"/>`
    x += w * (0.5 + cr() * 0.25)
  }
  s += `<path d="${hooks}" stroke="#9a9a9e" stroke-width="${n2(0.18 * u)}"/>${clothes}`
  return s
}

const fallOutfits: CoverPresetDef = {
  id: 'cv-w04',
  name: '20 套秋冬穿搭',
  style: '衣帽间 · 超大衬线数字',
  tags: ['beauty', 'wide', 'zen'],
  wide: true,
  build: (b) => {
    const g = boardG(b)
    return makeSpec(b, {
      bg: '#ece9e6',
      photo: compose(g, [
        roomSvg,
        {
          scene: {
            sky: [],
            things: [
              { kind: 'handbag', x: g.fx(19.4), y: g.fy(42.6), h: g.fh(6), color: '#222224', color2: '#111113', accent: '#c8a860' },
              { kind: 'handbag', x: g.fx(29.6), y: g.fy(42.6), h: g.fh(5.4), color: '#f2f0ec', color2: '#d4d0ca', accent: '#c8a860' },
              { kind: 'handbag', x: g.fx(19.4), y: g.fy(52.2), h: g.fh(5), color: '#f6f4f0', color2: '#dcd8d2', accent: '#b8b0a4' },
              { kind: 'sneaker', x: g.fx(84), y: g.fy(49.4), h: g.fh(3.2), color: '#f4f4f4', color2: '#d8d8d8', accent: '#e8e8e8' }
            ]
          }
        },
        // 站在中间的女生：驼色宽松毛衣 + 黑色百褶短裙 + 黑丝 + 黑色长靴，肩上挎一只黑色托特包
        () =>
          bodySvg(g, 51.6, 6.4, 49.8, {
            hair: '#4a3022',
            top: '#a98163',
            bottom: '#1b1a1d',
            legs: '#2b2729',
            shoes: '#141416',
            kind: 'skirt',
            long: true,
            bulk: 1.25,
            boots: true,
            skin: '#e2b89c'
          }),
        { scene: { sky: [], things: [{ kind: 'handbag', x: g.fx(46.2), y: g.fy(30.2), h: g.fh(11), color: '#222224', color2: '#0f0f11', accent: '#3a3a3c' }] } }
      ]),
      layers: [
        text(b, '20', { name: '数字', x: 32.4, y: 13.3, size: 22, fitW: 25.8, font: 'serif', weight: 900, color: '#4a4543' }),
        text(b, '套秋冬穿搭', { name: '主标题', x: 77.8, y: 9.2, size: 6.7, fitW: 33.5, font: 'serif', weight: 900, color: '#57524f' })
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 05 怎样用旧衣服穿出高级感：白底，左右两个抠图半身（左灰白 T 恤 + 红色手绘叉，右酒红卫衣 + 卡其百褶裙 + 绿色手绘对勾）；
// 中间黑色超粗宋体大字三行 + 括号小字一行，第三行字头上一颗四角星
// ---------------------------------------------------------------------------

/** 05 左边的人：灰白宽松短袖 T 恤（胸前一块印花）+ 深灰阔腿裤，头在画外 */
function teeArt(g: G): Part[] {
  return [
    () =>
      bodySvg(g, 16, -14.7, 101, { hair: '#2a2024', top: '#ececf0', bottom: '#58565c', shoes: '#222226', kind: 'wide', sleeve: 'short', bulk: 1.15, skin: '#e8c2a8' }) +
      `<path d="${rectPx(g, 11.5, 6, 9.5, 12.5)}" fill="#7a8084" opacity="0.6"/><path d="${rectPx(g, 12, 4.4, 8.5, 1.1)}" fill="#2a2a2e"/>`
  ]
}

/** 05 右边的人：酒红宽松卫衣（白衬衫领）+ 卡其百褶短裙，手在身前交握，黑长发搭在肩上，头在画外 */
function sweatArt(g: G): Part[] {
  return [
    () =>
      bodySvg(g, 82.5, -7.4, 77, { hair: '#1b1517', top: '#8c1626', bottom: '#bf9566', shoes: '#2a2a2a', kind: 'skirt', long: true, pose: 'front', bulk: 1.3, skin: '#f0cdb6' }) +
      `<path d="${polyPx(g, [[79.4, 4.4], [82.5, 6.6], [85.6, 4.4], [84.6, 3.4], [82.5, 4.8], [80.4, 3.4]])}" fill="#f4f2ee"/>`
  ]
}

const oldClothes: CoverPresetDef = {
  id: 'cv-w05',
  name: '怎样用旧衣服穿出高级感',
  style: '左右抠图 · 手绘叉勾',
  tags: ['beauty', 'wide', 'vs'],
  wide: true,
  build: (b) => {
    const left: BoxOpt = { x: 0, y: 0, w: 34, y2: WIDE }
    const right: BoxOpt = { x: 66, y: 0, w: 34, y2: WIDE }
    const big = { font: 'serif', weight: 900, color: '#111111' }
    return makeSpec(b, {
      bg: '#fbfbfc',
      layers: [
        photo(b, compose(cellG(b, left), teeArt(cellG(b, left))), { name: '人像 1（换图后点「抠图」）', ...left }),
        photo(b, compose(cellG(b, right), sweatArt(cellG(b, right))), { name: '人像 2（换图后点「抠图」）', ...right }),
        fullPath(b, inkD([[5.6, 23.2], [8.6, 26.6], [11.8, 30.4]], 1.1) + inkD([[11.6, 22.8], [8.2, 26.8], [5, 30.8]], 1.1), { name: '红色手绘叉', fill: '#d6353a' }),
        fullPath(b, inkD([[89.8, 32.2], [91.6, 35.2], [94.6, 31.6], [97.6, 28.4]], 1.05), { name: '绿色手绘对勾', fill: '#2fd14f' }),
        text(b, '怎样', { name: '主标题（1）', x: 52.6, y: 16.3, size: 7.9, ls: 2.6, ...big }),
        fullPath(b, sparkD(62.6, 12.2, 1.9), { name: '四角星', fill: '#111111' }),
        text(b, '用旧衣服', { name: '主标题（2）', x: 52.6, y: 25.4, size: 7.9, fitW: 33, ...big }),
        text(b, '穿出高级感', { name: '主标题（3）', x: 52.6, y: 34.6, size: 7.9, fitW: 40.5, ...big }),
        text(b, '（用你衣柜里已有的）', { name: '括号小字', x: 52.4, y: 41.8, size: 3.4, fitW: 40, ...big })
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 06 10 种风格：白底，十个抠图全身人像一字排开（中间的高、两头的低，互相挡一点），底部黑色窄高斜体衬线大字
// ---------------------------------------------------------------------------

/** 十个人：中心 x、头顶 y、一身穿搭（照参考从左到右：粉色滑雪服、黄色赛车夹克、飞行夹克、皮夹克 + 破洞阔腿裤、黑西装、蓝衬衫、灰毛衣、绿夹克 + 短裤、驼色大衣、棒球服） */
const STYLES: Array<[number, number, Outfit]> = [
  [6.5, 25, { hair: '#e7aec2', top: '#f1c6d2', bottom: '#e8b4c6', shoes: '#d8d0d4', kind: 'wide', bulk: 1.12, skin: '#e8c4aa' }],
  [16.2, 16.5, { hair: '#1a1414', top: '#f2c21a', bottom: '#d9c09a', shoes: '#e8e8e8', kind: 'wide', bulk: 1.08, skin: '#8a5a3e' }],
  [25.8, 7.5, { hair: '#e6d29a', top: '#3c4660', bottom: '#1e1e22', shoes: '#111111', kind: 'pants', bulk: 1.05, skin: '#6a4430' }],
  [35.5, 1.5, { hair: '#3a2a22', top: '#6e1a20', bottom: '#7a93ad', shoes: '#111111', kind: 'wide', bulk: 1.08, skin: '#5a3a2a' }],
  [45.2, 0.3, { hair: '#1a1414', top: '#1e2030', bottom: '#16161c', shoes: '#0a0a0a', bulk: 0.95, skin: '#4a3024' }],
  [54.8, 0.8, { hair: '#1a1414', top: '#8ea4d8', bottom: '#9aa4b4', shoes: '#eeeeee', kind: 'wide', bulk: 1.02, skin: '#7a5038' }],
  [64.5, 1.2, { hair: '#2a2420', top: '#77777a', bottom: '#1c1c1e', shoes: '#7a5a3a', kind: 'wide', bulk: 1.05, skin: '#e6c2a6' }],
  [74.2, 7, { hair: '#1a1414', top: '#1c9a6a', bottom: '#2a2a2e', shoes: '#111111', kind: 'shorts', bulk: 1.02, skin: '#6a4430' }],
  [83.8, 14.5, { hair: '#3a2a22', top: '#c49a6c', bottom: '#2a2420', shoes: '#111111', coat: true, skin: '#e0b89a' }],
  [93.5, 25, { hair: '#2a2420', top: '#e3a83a', bottom: '#5d7ea6', shoes: '#dddddd', kind: 'wide', bulk: 1.12, skin: '#7a5038' }]
]

const tenStyles: CoverPresetDef = {
  id: 'cv-w06',
  name: '10 种风格',
  style: '十人抠图 · 窄高斜体',
  tags: ['beauty', 'wide', 'zen'],
  wide: true,
  build: (b) =>
    makeSpec(b, {
      bg: '#ffffff',
      layers: [
        ...STYLES.map(([cx, head, outfit], i) => {
          // 每人一个抠图格：框比人宽一点（阔腿裤、甩开的袖子），人高 37
          const box: BoxOpt = { x: cx - 7.5, y: head - 0.6, w: 15, h: 38.4 }
          const g = cellG(b, box)
          return photo(b, compose(g, [() => bodySvg(g, cx, head, 37, outfit)]), { name: `人像 ${i + 1}（换图后点「抠图」）`, ...box })
        }),
        text(b, '10 种风格', { name: '主标题', x: 50, y: 47.6, size: 10, fitW: 40, font: 'serif', weight: 600, italic: true, color: '#111111' })
      ]
    })
}

// ---------------------------------------------------------------------------
// 07 聊聊叠穿！：灰蓝底上一张张街拍照片拼贴（白边、轻微歪斜），左下抠图主播（白边）；
// 一个白色手绘泡泡框（波浪长条 + 朝主播的小尾巴），里面白色手写大字顺着波浪走；几道白色短线
// ---------------------------------------------------------------------------

/** 一张街拍（普通照片格）：街景底色 + 一身穿搭；人头顶 top、高 h（参考卡单位），格子小的只露出上半身 */
type Shot = { box: BoxOpt; sky: [string, string]; top: number; h: number; o: Outfit }

function streetCell(b: Board, name: string, s: Shot): ReturnType<typeof photo> {
  const g = cellG(b, s.box)
  const cx = s.box.x + s.box.w / 2
  return photo(b, compose(g, [{ scene: { sky: s.sky, glow: [{ x: 0.3, y: 0.2, r: 0.6, color: 'rgba(255,255,255,0.25)' }] } }, () => bodySvg(g, cx, s.top, s.h, s.o)]), {
    name,
    ...s.box,
    edge: '#ffffff',
    ew: 0.7
  })
}

const BUBBLE =
  'M3.5 21C3 15 9 10 17 7C25 4 36 1.2 46 1.6C53 2 56 6 60 9.5C64 12 70 11 76 8.5C82 6 89 3.8 93.5 6.5C97.5 9 97.5 17 95.5 21.5' +
  'C93.5 25.5 88 26.5 82 26.6C74 26.8 64 28 57.5 24.5C53 22 50 19 44 19C38 19 33 21.5 28.5 24.2L31 30.6L23.5 26.2' +
  'C17 28.4 9 29.2 5.5 26.8C4 25.6 3.6 23.5 3.5 21Z'

const layering: CoverPresetDef = {
  id: 'cv-w07',
  name: '聊聊叠穿！',
  style: '街拍拼贴 · 手绘泡泡',
  tags: ['beauty', 'wide', 'vlog'],
  wide: true,
  build: (b) => {
    const shots: Shot[] = [
      // 上排三张只露上半身：粉色碎花、芥末黄吊带裙、棕色印花
      { box: { x: 29, y: -2, w: 21, h: 21, rot: -3 }, sky: ['#d88aa8', '#b45a86'], top: 0.5, h: 50, o: { hair: '#3a2420', top: '#eab0c8', bottom: '#c8789e', shoes: '#333', bulk: 1.3, long: true } },
      { box: { x: 50, y: -2, w: 17, h: 22, rot: 2 }, sky: ['#5a6a4a', '#7a8a5a'], top: -2, h: 52, o: { hair: '#2a1e1a', top: '#d6aa5c', bottom: '#8a6a3a', shoes: '#333', bulk: 1.2 } },
      { box: { x: 74, y: -2, w: 27, h: 15, rot: -3 }, sky: ['#a8784a', '#7a5032'], top: -6, h: 56, o: { hair: '#7a4a2a', top: '#cc8e5c', bottom: '#6a4a32', shoes: '#333', bulk: 1.5 } },
      // 竖长的几张放全身
      { box: { x: 13, y: -2, w: 15.5, h: 40, rot: 2.5 }, sky: ['#e8e4dc', '#c8c0b4'], top: 1, h: 40, o: { hair: '#1a1414', top: '#f2efe8', bottom: '#b8642a', shoes: '#3a2418', kind: 'skirt', legs: '#7a3a1a', boots: true } },
      { box: { x: -1, y: 3, w: 16, h: 54, rot: -2 }, sky: ['#b8bccb', '#8f94ab'], top: 6, h: 56, o: { hair: '#e8d6a8', top: '#c8a86a', bottom: '#6b6a3a', shoes: '#4a3a2a', kind: 'wide', bulk: 1.2 } },
      { box: { x: 51, y: 19, w: 16, h: 38.5, rot: -1.5 }, sky: ['#b0b4c4', '#8a8ea4'], top: 22, h: 46, o: { hair: '#2a1e1a', top: '#d4b07a', bottom: '#8aa0c0', shoes: '#ddd', coat: true, bulk: 1.15 } },
      { box: { x: 64, y: 2, w: 20, h: 55, rot: 1.5 }, sky: ['#9aa2b8', '#7a82a0'], top: 4.5, h: 54, o: { hair: '#141010', top: '#cfe2b0', bottom: '#c8a070', shoes: '#e8e8e8', kind: 'wide', long: true, bulk: 1.25 } },
      { box: { x: 81.5, y: 18, w: 19.5, h: 39, rot: 2 }, sky: ['#9a9eb4', '#7a7e98'], top: 21, h: 46, o: { hair: '#3a2a26', top: '#7a1a24', bottom: '#2a2e4a', shoes: '#111', kind: 'skirt', legs: '#1e1e24', long: true, bulk: 1.2 } }
    ]
    const host: BoxOpt = { x: 10, y: 12, w: 54, y2: WIDE }
    const g = cellG(b, host)
    const hand = { font: 'marker', weight: 400, color: '#ffffff', stroke: '#ffffff', sw: 0.24, shadow: 0.6, shadowColor: 'rgba(40,40,70,0.3)' }
    return makeSpec(b, {
      bg: '#868faa',
      layers: [
        ...shots.map((s, i) => streetCell(b, `街拍 ${i + 1}`, s)),
        fullPath(b, BUBBLE, { name: '泡泡框', stroke: '#ffffff', sw: 0.55 }),
        person(b, host, fig(g, { kind: 'bust', tone: ['#c8763f', '#f1e6da'] }, 37.5, 58.8, 50.7), { edge: '#ffffff', ew: 1.1 }),
        fullPath(b, 'M1.5 46L6.5 44.8M2 50L6.2 51M57 32.5L60.5 29.5M58.5 36.5L63 35.5M58 40.5L61.5 42.5', { name: '白色短线', stroke: '#ffffff', sw: 0.55 }),
        text(b, '聊聊', { name: '主标题（左）', x: 22.5, y: 15.2, size: 12, ls: 1.6, rot: -22, ...hand }),
        text(b, '叠穿！', { name: '主标题（右）', x: 74.5, y: 17.4, size: 12.5, ls: 0.6, arc: -36, rot: -7, ...hand })
      ]
    })
  }
}

export const SHEET23: CoverPresetDef[] = [koreaLoved, noRegrets, beautyStation, fallOutfits, oldClothes, tenStyles, layering]
