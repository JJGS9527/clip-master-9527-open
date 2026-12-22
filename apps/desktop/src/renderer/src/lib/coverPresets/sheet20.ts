/**
 * 封面预设 · 第五批 · 柔和治愈手写风六款（横版 16:9，参考「排版参考1/封面」1IAtn 合集）：
 * 慢生活日记（晨雾山谷 + 抱花的背影）、美好的一天（窗光桌面 + 满天星 + 粉色马克杯）、甜蜜时光（粉底 + 抠图草莓蛋糕）、
 * 治愈系风景（林间小路 + 两边白色小花）、静心学习（冷白蓝书桌）、今日穿搭（淡紫纱帘 + 薰衣草 + 抠图半身人像）。
 *
 * 每款都是：一张浅色调照片（满版底图）+ 一行彩色手写中文大字 + 一条带小装饰（叶枝 / 爱心 / 纸飞机）的虚线弧 + 一行手写英文小字。
 * 合集卡片是 4:3，这里按 16:9 重排（上下收紧、字块略缩，左右照原位置）；卡片下的英文类目标签和小图标是合集展示用的，不做。
 * 抠图格：03 的蛋糕（「美食」，按主体抠，占位连着白色蛋糕架）、06 的人（按人像抠），换图后点「抠图」；
 * 其余各款的人、物件都画在底图里，整张换成自己的照片。
 */
import { scene, svgUrl, type Scene } from './art'
import { person, type CellOpt } from './batch5'
import {
  boardPx,
  ellipse,
  fullPath,
  icon,
  makeSpec,
  photo,
  rand,
  slotPx,
  text,
  type Board,
  type BoxOpt,
  type CoverPresetDef,
  type TextOpt
} from './kit'
import type { CoverImageLayer } from '../coverDraw'

const WIDE = 56.25
const n2 = (v: number): string => String(Math.round(v * 100) / 100)

/**
 * 中文手写大字、英文手写小字的字体。试过龙藏体（太草、字忽大忽小）和 Cormorant 斜体（衬线太正式），
 * 参考里是工整的手写体，霞鹜漫黑更像
 */
const HAND = 'marker'
const LATIN = 'marker'

type Pt = [number, number]

// ---------------------------------------------------------------------------
// 手写装饰：虚线弧
// ---------------------------------------------------------------------------

function bez(p0: Pt, c1: Pt, c2: Pt, p3: Pt, t: number): Pt {
  const u = 1 - t
  const k0 = u * u * u
  const k1 = 3 * u * u * t
  const k2 = 3 * u * t * t
  const k3 = t * t * t
  return [k0 * p0[0] + k1 * c1[0] + k2 * c2[0] + k3 * p3[0], k0 * p0[1] + k1 * c1[1] + k2 * c2[1] + k3 * p3[1]]
}

/**
 * 手绘虚线弧（fullPath 用，版面单位）：从 start 起接几段三次贝塞尔（每段 [控制点 1, 控制点 2, 终点]），
 * 按弧长切成一段段 dash 长、隔 gap 的短划（每段三个点，跟着弧弯）
 */
function dashD(start: Pt, segs: Array<[Pt, Pt, Pt]>, dash = 0.9, gap = 0.75): string {
  const pts: Pt[] = [start]
  let p0 = start
  for (const [c1, c2, p3] of segs) {
    for (let i = 1; i <= 48; i += 1) pts.push(bez(p0, c1, c2, p3, i / 48))
    p0 = p3
  }
  const acc: number[] = [0]
  for (let i = 1; i < pts.length; i += 1) {
    const [ax, ay] = pts[i - 1] as Pt
    const [bx, by] = pts[i] as Pt
    acc.push((acc[i - 1] ?? 0) + Math.hypot(bx - ax, by - ay))
  }
  const total = acc[acc.length - 1] ?? 0
  const at = (s: number): Pt => {
    let i = 1
    while (i < acc.length - 1 && (acc[i] ?? 0) < s) i += 1
    const s0 = acc[i - 1] ?? 0
    const s1 = acc[i] ?? s0
    const t = s1 > s0 ? (s - s0) / (s1 - s0) : 0
    const [ax, ay] = pts[i - 1] as Pt
    const [bx, by] = pts[i] as Pt
    return [ax + (bx - ax) * t, ay + (by - ay) * t]
  }
  let d = ''
  for (let s = 0; s < total; s += dash + gap) {
    const e = Math.min(total, s + dash)
    const a = at(s)
    const m = at((s + e) / 2)
    const z = at(e)
    d += `M${n2(a[0])} ${n2(a[1])}L${n2(m[0])} ${n2(m[1])}L${n2(z[0])} ${n2(z[1])}`
  }
  return d
}

/** 手写大字加粗：同色细描边（霞鹜漫黑只有一个字重，参考里的笔画更粗一点） */
const BOLD = (c: string): Partial<TextOpt> => ({ stroke: c, sw: 0.06 })

/** 手写字的柔光：浅色照片上压一圈白光，字边干净 */
const GLOW: Partial<TextOpt> = { shadow: 1.4, shadowColor: 'rgba(255,255,255,0.85)', sy: 0 }

// ---------------------------------------------------------------------------
// 占位插画：几层 scene() 和自己拼的 SVG 片段叠成一张
// ---------------------------------------------------------------------------

/**
 * 一层占位插画：Scene 走 art.ts 的 scene()；函数是直接拼的 SVG 片段（像素坐标，画面 W × H）；
 * { wide, sx, cx } = 这一层 scene 绕竖线 x = cx（画面比例）横向拉宽 sx 倍（art.ts 的物件是画在正方形里的，矮胖的蛋糕靠它）
 */
type Part = Scene | ((W: number, H: number) => string) | { wide: Scene; sx: number; cx: number }

const SVG_PREFIX = 'data:image/svg+xml;charset=utf-8,'

/**
 * 几层叠成一张占位图（data URL）：每层 scene 的 id 加上层号前缀（各层的渐变、滤镜 id 会重名），
 * 片段夹在两层 scene 中间（窗框画在墙上、桌上的东西前面）
 */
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

/** 抠图格（占位是透明底的插画，可以带自己拼的 SVG 片段，比如蛋糕底下的蛋糕架）。名字照 batch5 的规矩起 */
function cutoutArt(b: Board, name: string, box: BoxOpt, parts: Part[], o: CellOpt = {}): CoverImageLayer {
  return photo(b, art(parts, ...slotPx(b, box)), { name, ...box, ...o })
}

const blurDef = (id: string, sd: number): string =>
  `<defs><filter id="${id}" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="${n2(sd)}"/></filter></defs>`

/** 多边形路径：pts 是画面比例 */
const poly = (W: number, H: number, pts: Pt[]): string => `M${pts.map(([x, y]) => `${n2(x * W)} ${n2(y * H)}`).join('L')}Z`

/** 左上角一抹淡淡的彩虹光（糊开的几道彩色弧） */
function rainbowSvg(W: number, H: number): string {
  const cx = 0.46 * W
  const cy = 0.78 * H
  const r0 = 0.5 * W
  const bw = 0.013 * W
  const cols = ['#ffa8a8', '#ffd59a', '#fff2a8', '#bfe8b0', '#a9d2f2', '#c9b6ee']
  const arcs = cols
    .map((c, i) => {
      const r = r0 - i * bw
      return `<path d="M${n2(cx - r)} ${n2(cy)}A${n2(r)} ${n2(r)} 0 0 1 ${n2(cx)} ${n2(cy - r)}" stroke="${c}"/>`
    })
    .join('')
  return `${blurDef('xrb', W * 0.016)}<g filter="url(#xrb)" opacity="0.32" fill="none" stroke-width="${n2(bw * 1.15)}">${arcs}</g>`
}

/** 近处的两道山坡：右边一道往上斜（人站在坡前），左下一道低低的压住画面底边，中间露出湖面 */
function slopesSvg(W: number, H: number): string {
  return (
    `<defs><linearGradient id="xsl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8db37a"/><stop offset="1" stop-color="#4f7c40"/></linearGradient>` +
    `<linearGradient id="xsl2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#78a464"/><stop offset="1" stop-color="#46703a"/></linearGradient></defs>` +
    `<path d="M${n2(0.32 * W)} ${n2(1.02 * H)}C${n2(0.48 * W)} ${n2(0.86 * H)} ${n2(0.7 * W)} ${n2(0.66 * H)} ${n2(1.02 * W)} ${n2(0.6 * H)}V${n2(1.02 * H)}Z" fill="url(#xsl)"/>` +
    `<path d="M${n2(-0.02 * W)} ${n2(0.86 * H)}C${n2(0.14 * W)} ${n2(0.83 * H)} ${n2(0.34 * W)} ${n2(0.88 * H)} ${n2(0.52 * W)} ${n2(1.02 * H)}H${n2(-0.02 * W)}Z" fill="url(#xsl2)"/>`
  )
}

/** 右边一扇亮窗：窗玻璃透白、窗框、窗台，窗外一点糊开的绿 */
function windowSvg(W: number, H: number): string {
  const x0 = 0.6 * W
  const y1 = 0.54 * H
  const bar = 0.012 * W
  return (
    `${blurDef('xwg', W * 0.03)}<ellipse cx="${n2(0.97 * W)}" cy="${n2(0.2 * H)}" rx="${n2(0.1 * W)}" ry="${n2(0.2 * H)}" fill="#d3ddc4" opacity="0.4" filter="url(#xwg)"/>` +
    `${blurDef('xwb', W * 0.0035)}<g filter="url(#xwb)">` +
    `<rect x="${n2(x0)}" y="0" width="${n2(W - x0)}" height="${n2(y1)}" fill="#fffdf9" opacity="0.82"/>` +
    `<rect x="${n2(x0)}" y="0" width="${n2(bar * 1.4)}" height="${n2(y1)}" fill="#e9ddd0"/>` +
    `<rect x="${n2(0.82 * W)}" y="0" width="${n2(bar)}" height="${n2(y1)}" fill="#efe4d8"/>` +
    `<rect x="${n2(x0)}" y="${n2(0.3 * H)}" width="${n2(W - x0)}" height="${n2(bar * 0.8)}" fill="#efe4d8"/>` +
    `<rect x="${n2(x0 - 0.01 * W)}" y="${n2(y1)}" width="${n2(W - x0 + 0.01 * W)}" height="${n2(0.04 * H)}" fill="#f4ebe1"/>` +
    `<rect x="${n2(x0 - 0.01 * W)}" y="${n2(y1 + 0.04 * H)}" width="${n2(W - x0 + 0.01 * W)}" height="${n2(0.025 * H)}" fill="#dccbbb" opacity="0.7"/>` +
    `</g>`
  )
}

/** 一支笔（从 a 到 z，粗 w 像素）：笔身 + 一道高光 + 深色笔尖 */
function penSvg(a: Pt, z: Pt, w: number, body: string, tip: string): string {
  const tx = a[0] + (z[0] - a[0]) * 0.88
  const ty = a[1] + (z[1] - a[1]) * 0.88
  return (
    `<path d="M${n2(a[0])} ${n2(a[1])}L${n2(z[0])} ${n2(z[1])}" stroke="${body}" stroke-width="${n2(w)}" stroke-linecap="round"/>` +
    `<path d="M${n2(tx)} ${n2(ty)}L${n2(z[0])} ${n2(z[1])}" stroke="${tip}" stroke-width="${n2(w * 0.8)}" stroke-linecap="round"/>` +
    `<path d="M${n2(a[0])} ${n2(a[1] - w * 0.2)}L${n2(tx)} ${n2(ty - w * 0.2)}" stroke="#ffffff" stroke-opacity="0.6" stroke-width="${n2(w * 0.25)}" stroke-linecap="round"/>`
  )
}

const BERRY = 'M0 -0.8C0.72 -1 1.05 -0.5 0.86 0.12C0.7 0.62 0.28 1 0 1.06C-0.28 1 -0.7 0.62 -0.86 0.12C-1.05 -0.5 -0.72 -1 0 -0.8Z'
const BERRY_DEF =
  '<defs><radialGradient id="xbr" cx="0.38" cy="0.32" r="0.75"><stop offset="0" stop-color="#ff6a74"/><stop offset="0.55" stop-color="#e2283a"/><stop offset="1" stop-color="#a8121f"/></radialGradient></defs>'
const SEEDS: Pt[] = [
  [-0.45, -0.35],
  [0, -0.42],
  [0.45, -0.35],
  [-0.6, 0.05],
  [-0.2, 0.02],
  [0.2, 0.02],
  [0.6, 0.05],
  [-0.35, 0.42],
  [0.05, 0.45],
  [0.38, 0.4],
  [-0.1, 0.78],
  [0.15, 0.75]
]

/** 一颗草莓（先放 BERRY_DEF）：上宽下尖的红果 + 一粒粒浅色籽 + 顶上一圈绿萼。r = 半径（像素），rot 180 = 尖朝上 */
function berrySvg(cx: number, cy: number, r: number, rot: number): string {
  const seeds = SEEDS.map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="0.045" ry="0.07" fill="#ffe7a8"/>`).join('')
  const sepal = [-72, -36, 0, 36, 72].map((d) => `<path d="M0 -0.82Q0.12 -1.05 0 -1.32Q-0.12 -1.05 0 -0.82Z" transform="rotate(${d} 0 -0.82)" fill="#3f8a3a"/>`).join('')
  return `<g transform="translate(${n2(cx)} ${n2(cy)}) rotate(${rot}) scale(${n2(r)})"><path d="${BERRY}" fill="url(#xbr)"/>${seeds}${sepal}<path d="M0 -0.85V-1.25" stroke="#3a7a32" stroke-width="0.08"/></g>`
}

/** 切开的半颗草莓（贴在蛋糕边上的那种）：红边、粉红果肉、中间一道白芯 */
function halfBerrySvg(cx: number, cy: number, r: number): string {
  return (
    `<g transform="translate(${n2(cx)} ${n2(cy)}) scale(${n2(r)})">` +
    `<path d="M0 1.05C-0.62 0.7 -0.95 0.2 -0.9 -0.35C-0.86 -0.8 -0.4 -1 0 -0.85C0.4 -1 0.86 -0.8 0.9 -0.35C0.95 0.2 0.62 0.7 0 1.05Z" fill="#d8202f"/>` +
    `<path d="M0 0.82C-0.45 0.55 -0.7 0.15 -0.66 -0.3C-0.63 -0.62 -0.3 -0.76 0 -0.64C0.3 -0.76 0.63 -0.62 0.66 -0.3C0.7 0.15 0.45 0.55 0 0.82Z" fill="#f45a64"/>` +
    `<path d="M0 0.6C-0.18 0.3 -0.2 -0.1 0 -0.5C0.2 -0.1 0.18 0.3 0 0.6Z" fill="#ffe6e6"/></g>`
  )
}

/** 一丛薰衣草：细茎 + 茎顶一串紫色小花苞。x / top = 茎的横向范围、茎顶的高度范围（画面比例） */
function lavenderSvg(o: { x: [number, number]; top: [number, number]; n: number; seed: number; blur?: number; opacity?: number }): (W: number, H: number) => string {
  return (W, H) => {
    const r = rand(o.seed)
    const cols = ['#9b7dcc', '#b39ad9', '#8566b9', '#c4b0e4']
    let stems = ''
    let buds = ''
    for (let i = 0; i < o.n; i += 1) {
      const x = (o.x[0] + (o.x[1] - o.x[0]) * r()) * W
      const top = (o.top[0] + (o.top[1] - o.top[0]) * r()) * H
      const lean = (r() - 0.5) * 0.08 * W
      const tx = x + lean
      stems += `M${n2(x)} ${n2(H * 1.02)}Q${n2(x + lean * 0.3)} ${n2((H + top) / 2)} ${n2(tx)} ${n2(top)}`
      const len = H * (0.14 + r() * 0.08)
      const k = 13
      for (let j = 0; j < k; j += 1) {
        const t = j / k
        const bx = tx - lean * 0.15 * t + (j % 2 ? 1 : -1) * W * 0.004
        const by = top + len * t
        const s = W * (0.0045 + 0.0035 * (1 - Math.abs(t - 0.45)))
        buds += `<ellipse cx="${n2(bx)}" cy="${n2(by)}" rx="${n2(s)}" ry="${n2(s * 1.5)}" fill="${cols[Math.floor(r() * cols.length)] ?? '#9b7dcc'}"/>`
      }
    }
    const id = `xlv${o.seed}`
    return (
      `${o.blur ? blurDef(id, o.blur * W) : ''}<g${o.blur ? ` filter="url(#${id})"` : ''} opacity="${o.opacity ?? 1}">` +
      `<path d="${stems}" fill="none" stroke="#8d9d7c" stroke-width="${n2(W * 0.0028)}"/>${buds}</g>`
    )
  }
}

/** 一摞精装书（侧面看）：一本本略错开，蓝灰封面夹着白色书口 */
function booksSvg(W: number, H: number): string {
  const cols = ['#8ba5c2', '#7690ae', '#a1b7cf', '#8199b7', '#93abc6']
  const bw = 0.27 * W
  const bh = 0.066 * H
  let out = `${blurDef('xbk', W * 0.008)}<ellipse cx="${n2(0.15 * W)}" cy="${n2(0.9 * H)}" rx="${n2(0.16 * W)}" ry="${n2(0.02 * H)}" fill="#7a8aa0" opacity="0.35" filter="url(#xbk)"/>`
  for (let i = 0; i < 5; i += 1) {
    const y = 0.9 * H - (i + 1) * bh
    const x = 0.012 * W + ([0, 0.012, -0.006, 0.016, 0.004][i] ?? 0) * W
    const c = cols[i] ?? '#8ba5c2'
    out +=
      `<rect x="${n2(x)}" y="${n2(y)}" width="${n2(bw)}" height="${n2(bh * 0.96)}" rx="${n2(W * 0.003)}" fill="${c}"/>` +
      `<rect x="${n2(x + bw * 0.07)}" y="${n2(y + bh * 0.2)}" width="${n2(bw * 0.9)}" height="${n2(bh * 0.56)}" fill="#f5f2ea"/>` +
      `<path d="M${n2(x + bw * 0.07)} ${n2(y + bh * 0.38)}H${n2(x + bw * 0.97)}M${n2(x + bw * 0.07)} ${n2(y + bh * 0.56)}H${n2(x + bw * 0.97)}" stroke="#dcd6ca" stroke-width="${n2(W * 0.0012)}"/>`
  }
  return out
}

/** 白色小盆里一团绿植（一片片小叶子） */
function plantSvg(W: number, H: number): string {
  const r = rand(23)
  const cx = 0.6 * W
  const top = 0.6 * H
  const base = 0.735 * H
  const pw = 0.09 * W
  let leaves = ''
  let stems = ''
  for (let i = 0; i < 46; i += 1) {
    const a = Math.PI * (1.05 + r() * 0.9)
    const d = 0.3 + 0.7 * Math.sqrt(r())
    const lx = cx + Math.cos(a) * d * 0.075 * W
    const ly = top - 0.01 * H + Math.sin(a) * d * 0.14 * H
    stems += `M${n2(cx + (lx - cx) * 0.15)} ${n2(top + 0.01 * H)}Q${n2(cx + (lx - cx) * 0.6)} ${n2(top)} ${n2(lx)} ${n2(ly)}`
    const rot = (a * 180) / Math.PI + (r() - 0.5) * 50
    const col = ['#6f9a52', '#86b066', '#5a8442', '#9cc27a'][Math.floor(r() * 4)] ?? '#6f9a52'
    leaves += `<ellipse cx="${n2(lx)}" cy="${n2(ly)}" rx="${n2(W * 0.011)}" ry="${n2(W * 0.0055)}" transform="rotate(${n2(rot)} ${n2(lx)} ${n2(ly)})" fill="${col}"/>`
  }
  return (
    `<defs><linearGradient id="xpot" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#e2e6ec"/><stop offset="0.4" stop-color="#ffffff"/><stop offset="1" stop-color="#d4dae2"/></linearGradient></defs>` +
    `<path d="${stems}" fill="none" stroke="#6a8a4a" stroke-width="${n2(W * 0.0015)}"/>${leaves}` +
    `<path d="M${n2(cx - pw / 2)} ${n2(top)}H${n2(cx + pw / 2)}L${n2(cx + pw * 0.42)} ${n2(base)}H${n2(cx - pw * 0.42)}Z" fill="url(#xpot)"/>` +
    `<rect x="${n2(cx - pw / 2)}" y="${n2(top)}" width="${n2(pw)}" height="${n2(0.018 * H)}" fill="#f4f6f9"/>`
  )
}

/** 笔记本电脑（侧前方看过去）：银色机身、键盘，往后仰的屏幕 */
function laptopSvg(W: number, H: number): string {
  return (
    `<defs><linearGradient id="xlid" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f1f5f9"/><stop offset="1" stop-color="#b4c3d4"/></linearGradient></defs>` +
    `<path d="${poly(W, H, [[0.53, 0.835], [0.79, 0.77], [1.03, 0.8], [1.03, 0.85], [0.8, 0.9], [0.53, 0.85]])}" fill="#c9d3de"/>` +
    `<path d="${poly(W, H, [[0.53, 0.835], [0.79, 0.77], [1.03, 0.8], [0.8, 0.885]])}" fill="#e9eef3"/>` +
    `<path d="${poly(W, H, [[0.6, 0.83], [0.79, 0.79], [0.9, 0.81], [0.72, 0.856]])}" fill="#9fadbe" opacity="0.6"/>` +
    `<path d="${poly(W, H, [[0.79, 0.77], [0.84, 0.31], [1.03, 0.28], [1.03, 0.8]])}" fill="url(#xlid)" stroke="#cbd5e0" stroke-width="${n2(W * 0.003)}"/>`
  )
}

// ---------------------------------------------------------------------------
// 01 慢生活日记：晨雾山谷 + 左边一汪湖，左上一抹彩虹光，右边盘发白衣的背影抱一束粉花；
// 左上蓝灰手写大字，字尾一枝叶子，底下一条带小勾的虚线弧 + 手写英文
// ---------------------------------------------------------------------------
const slowLiving: CoverPresetDef = {
  id: 'cv-t01',
  name: '慢生活日记',
  style: '手写 · 晨雾山谷',
  tags: ['travel', 'warm', 'wide'],
  wide: true,
  build: (b) => {
    const ink = '#4f6e96'
    return makeSpec(b, {
      bg: '#dfe9ee',
      photo: art(
        [
          {
            sky: ['#a8c6e2', '#d2e2ec', '#eef0ea'],
            glow: [
              { x: 0.1, y: 0.1, r: 0.45, color: 'rgba(255,252,240,0.95)' },
              { x: 0.78, y: 0.16, r: 0.22, sy: 0.5, color: 'rgba(255,255,255,0.85)' },
              { x: 0.95, y: 0.08, r: 0.16, sy: 0.6, color: 'rgba(255,255,255,0.8)' }
            ],
            clouds: { color: '#ffffff', y: 0.16, n: 6, seed: 5, opacity: 0.55, spread: 0.12 }
          },
          rainbowSvg,
          {
            sky: [],
            mountains: [
              { y: 0.5, amp: 0.15, color: '#a6bccd', color2: '#cbd8df', seed: 3, n: 5, haze: 'rgba(238,244,246,0.5)' },
              { y: 0.6, amp: 0.16, color: '#89a99c', color2: '#adc4b6', seed: 8, n: 6, haze: 'rgba(234,242,240,0.4)' },
              { y: 0.7, amp: 0.15, color: '#6f9878', color2: '#98b898', seed: 12, n: 5, haze: 'rgba(234,242,236,0.35)' }
            ],
            water: { y: 0.735, top: '#d3e4ea', bottom: '#aac8d2', shine: 'rgba(255,255,255,0.55)', sunX: 0.2 }
          },
          slopesSvg,
          {
            sky: [],
            bokeh: { colors: ['#4f7c3e', '#6a9652', '#86ad68'], n: 60, seed: 4, x: [0.6, 1], y: [0.76, 1], r: [0.006, 0.014], blur: 3, opacity: 0.6 },
            branches: [
              { points: [[0.6, 1.02], [0.6, 0.86], [0.57, 0.72]], w: 0.003, color: '#7a9a5a' },
              { points: [[0.6, 1.02], [0.62, 0.86], [0.66, 0.7]], w: 0.003, color: '#7a9a5a' }
            ],
            figures: [{ kind: 'profile', flip: true, x: 0.81, y: 0.95, h: 0.78, tone: ['#1d1816', '#f3ede4'], rim: 'rgba(255,255,255,0.6)' }],
            blossoms: [
              {
                n: 90,
                seed: 6,
                x: [0.49, 0.7],
                y: [0.56, 0.86],
                r: [0.008, 0.017],
                colors: ['#f6c6d2', '#fbe2e8', '#efb2c2', '#ffffff'],
                core: '#e49aae',
                front: true
              },
              { n: 50, seed: 14, x: [0.48, 0.71], y: [0.54, 0.86], r: [0.004, 0.007], colors: ['#ffffff', '#fdf6f0'], core: '#f0e0d0', front: true }
            ]
          }
        ],
        ...boardPx(b)
      ),
      layers: [
        ellipse(b, { name: '字后柔光', x: -6, y: 4, w: 72, h: 32, fill: 'rgba(255,255,255,0.4)', fill2: 'rgba(255,255,255,0)', radial: true }),
        text(b, '慢生活日记', { name: '主标题', x: 6, y: 18.5, pin: 'left', size: 9, fitW: 45, font: HAND, weight: 400, color: ink, ...BOLD(ink), ...GLOW }),
        icon(b, 'leafSprig', { name: '叶枝', cx: 55.5, cy: 17, size: 8, color: '#7d9b7a', sw: 0.22, rot: 32 }),
        fullPath(
          b,
          dashD([5.6, 26.6], [
            [[4, 26.2], [4.2, 24.6], [6, 24.7]],
            [[20, 25.8], [40, 25.4], [53, 21.6]]
          ]),
          { name: '虚线弧', stroke: '#7189aa', sw: 0.2 }
        ),
        text(b, 'Slow Living Diary', { name: '英文小字', x: 30, y: 29.4, size: 3, fitW: 24, font: LATIN, weight: 400, color: '#56739a', ...GLOW })
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 02 美好的一天：米白窗光室内，右边一扇亮窗、几道斜窗光，左上玻璃瓶插满天星，桌上粉色马克杯、前面摊开的本子和两支笔；
// 中上玫瑰色手写大字，底下一笔细线绕成爱心收尾 + 手写英文
// ---------------------------------------------------------------------------
const morning: CoverPresetDef = {
  id: 'cv-t02',
  name: '美好的一天',
  style: '手写 · 窗光桌面',
  tags: ['daily', 'warm', 'wide'],
  wide: true,
  build: (b) => {
    const ink = '#b4636f'
    const mug = { x: 0.43, y: 0.84, h: 0.32 }
    return makeSpec(b, {
      bg: '#f2e8de',
      photo: art(
        [
          {
            sky: ['#f6eee6', '#f0e4d8', '#ead9ca'],
            glow: [{ x: 0.8, y: 0.25, r: 0.45, color: 'rgba(255,252,246,0.95)' }],
            ground: { y: 0.63, top: '#f4eae0', bottom: '#eadbcc' }
          },
          windowSvg,
          { sky: [], rays: { color: 'rgba(255,251,244,0.8)', n: 6, seed: 4, angle: 34 } },
          {
            sky: [],
            blossoms: [
              { n: 200, seed: 3, x: [0.0, 0.34], y: [0.02, 0.36], r: [0.003, 0.007], colors: ['#f4c4ce', '#f9dde3', '#ffffff', '#eeb4c2'], core: '#e7a3b2' },
              { n: 80, seed: 5, x: [0.02, 0.3], y: [0.05, 0.3], r: [0.0025, 0.005], colors: ['#ffffff', '#fdf3f4'], core: '#f2d6dc' }
            ],
            things: [
              { kind: 'vase', x: 0.15, y: 0.86, h: 0.8, color: '#eef4f2', color2: '#b8c8c2', accent: '#f8dde3' },
              { kind: 'mug', ...mug, color: '#f4cfca', color2: '#dfaaa6' },
              { kind: 'openBook', x: 0.47, y: 1.56, h: 0.95, color: '#fbf8f2', color2: '#ddd0c0' }
            ]
          },
          (W, H) => {
            // 杯里的咖啡 + 本子上的两支笔
            const sc = (mug.h * H) / 100
            return (
              `<ellipse cx="${n2(mug.x * W)}" cy="${n2(mug.y * H - 77.5 * sc)}" rx="${n2(25 * sc)}" ry="${n2(3.2 * sc)}" fill="#6b4a38"/>` +
              penSvg([0.3 * W, 0.89 * H], [0.5 * W, 0.98 * H], 0.011 * W, '#d9d7dc', '#6a6870') +
              penSvg([0.53 * W, 0.84 * H], [0.7 * W, 0.9 * H], 0.01 * W, '#ecd2cc', '#8a6a66')
            )
          }
        ],
        ...boardPx(b)
      ),
      layers: [
        ellipse(b, { name: '字后柔光', x: 22, y: 6, w: 72, h: 30, fill: 'rgba(255,253,248,0.45)', fill2: 'rgba(255,253,248,0)', radial: true }),
        text(b, '美好的一天', { name: '主标题', x: 56.5, y: 19, size: 9, fitW: 49, font: HAND, weight: 400, color: ink, ...BOLD(ink), ...GLOW }),
        fullPath(b, 'M26 27.6C44 27.4 70 26.4 87 22.2M87 22.2C90 22.6 94 21.8 97.5 20.8', { name: '爱心线', stroke: ink, sw: 0.18 }),
        icon(b, 'heartLine', { name: '爱心', cx: 87, cy: 18.8, size: 4.6, color: ink, sw: 0.2, rot: -8 }),
        text(b, 'Morning Routine', { name: '英文小字', x: 57, y: 30.6, size: 3, fitW: 26, font: LATIN, weight: 400, color: '#b26a77', ...GLOW })
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 03 甜蜜时光：粉色底（右上糊开的粉花、左下一丛粉花 + 两颗草莓），右边白色蛋糕架上的草莓奶油蛋糕（抠图美食）；
// 左上白色手写大字 + 一颗线稿爱心，底下一条左头打勾的虚线弧 + 手写英文
// ---------------------------------------------------------------------------
/** 03 的蛋糕：占抠图格高的比例、横向拉宽几倍（参考里的蛋糕矮胖） */
const CAKE_H = 0.82
const CAKE_SX = 1.35

const sweetTime: CoverPresetDef = {
  id: 'cv-t03',
  name: '甜蜜时光',
  style: '手写 · 抠图蛋糕',
  tags: ['warm', 'wide'],
  wide: true,
  build: (b) => {
    const cake: BoxOpt = { x: 45, y: 3.5, w: 55, y2: WIDE }
    const pinks = ['#f7c4d2', '#f2aec2', '#fbdbe4', '#ec9fb6']
    return makeSpec(b, {
      bg: '#efc3c9',
      photo: art(
        [
          {
            sky: ['#f4d0d5', '#edbcc3', '#e8b2ba'],
            glow: [
              { x: 0.22, y: 0.25, r: 0.5, color: 'rgba(255,236,240,0.75)' },
              { x: 0.7, y: 0.5, r: 0.35, color: 'rgba(255,240,242,0.5)' }
            ],
            ground: { y: 0.76, top: '#f1c6cc', bottom: '#e7b0b8' },
            blossoms: [
              { n: 46, seed: 3, x: [0.74, 1], y: [0, 0.42], r: [0.014, 0.03], colors: pinks, core: '#e98aa4', blur: 4, opacity: 0.75 },
              { n: 70, seed: 7, x: [0, 0.2], y: [0.6, 0.98], r: [0.01, 0.022], colors: pinks, core: '#e07896' },
              { n: 40, seed: 9, x: [0.06, 0.27], y: [0.8, 1.02], r: [0.01, 0.02], colors: pinks, core: '#e07896' },
              { n: 18, seed: 12, x: [0.9, 1], y: [0.84, 1], r: [0.01, 0.02], colors: pinks, core: '#e07896', blur: 2 }
            ]
          },
          (W, H) => BERRY_DEF + berrySvg(0.265 * W, 0.7 * H, 0.03 * W, 18) + berrySvg(0.34 * W, 0.92 * H, 0.036 * W, -12)
        ],
        ...boardPx(b)
      ),
      layers: [
        cutoutArt(b, '美食（换图后点「抠图」）', cake, [
          (W, H) => {
            // 蛋糕架：白瓷托盘（一圈厚度 + 盘面）+ 细腰的柱子 + 圆底座，压在蛋糕底下
            const X = 0.5 * W
            const Y = 0.76 * H
            return (
              `<defs><linearGradient id="xst" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#e6dfe2"/><stop offset="0.45" stop-color="#ffffff"/><stop offset="1" stop-color="#d9d0d4"/></linearGradient></defs>` +
              `<path d="M${n2(X - 0.045 * H)} ${n2(Y + 0.06 * H)}C${n2(X - 0.04 * H)} ${n2(Y + 0.12 * H)} ${n2(X - 0.03 * H)} ${n2(0.9 * H)} ${n2(X - 0.17 * H)} ${n2(0.97 * H)}H${n2(X + 0.17 * H)}C${n2(X + 0.03 * H)} ${n2(0.9 * H)} ${n2(X + 0.04 * H)} ${n2(Y + 0.12 * H)} ${n2(X + 0.045 * H)} ${n2(Y + 0.06 * H)}Z" fill="url(#xst)"/>` +
              `<ellipse cx="${n2(X)}" cy="${n2(0.97 * H)}" rx="${n2(0.17 * H)}" ry="${n2(0.025 * H)}" fill="#e8e0e3"/>` +
              `<ellipse cx="${n2(X)}" cy="${n2(Y + 0.04 * H)}" rx="${n2(0.5 * H)}" ry="${n2(0.075 * H)}" fill="#e2d8dc"/>` +
              `<ellipse cx="${n2(X)}" cy="${n2(Y + 0.015 * H)}" rx="${n2(0.5 * H)}" ry="${n2(0.075 * H)}" fill="url(#xst)"/>`
            )
          },
          { wide: { sky: [], things: [{ kind: 'cake', x: 0.5, y: 0.76, h: CAKE_H, color: '#fcf5e8', color2: '#efdcc4', accent: '#e0303f' }] }, sx: CAKE_SX, cx: 0.5 },
          (W, H) => {
            // 蛋糕顶上堆一堆尖朝上的草莓，蛋糕边上贴一圈半颗草莓（坐标按蛋糕的局部 100 × 100 算）
            const sc = (CAKE_H * H) / 100
            const at = (lx: number, ly: number): Pt => [0.5 * W + (lx - 50) * sc * CAKE_SX, 0.76 * H - (100 - ly) * sc]
            const top: Array<[number, number, number]> = [
              [44, 21, 186],
              [69, 30, 170],
              [56, 20, 172],
              [36, 27, 196],
              [47, 27, 178],
              [58, 26, 190],
              [66, 28, 168],
              [30, 33, 200],
              [41, 33, 184],
              [52, 33, 176],
              [63, 33, 192],
              [71, 34, 166],
              [36, 39, 182],
              [48, 40, 174],
              [60, 39, 188]
            ]
            let out = BERRY_DEF
            for (const [lx, ly, rot] of top) {
              const [x, y] = at(lx, ly)
              out += berrySvg(x, y, 6.8 * sc, rot)
            }
            for (let i = 0; i < 7; i += 1) {
              const lx = 15 + i * 11.7
              const [x, y] = at(lx, 83 + 7 * (1 - ((lx - 50) / 40) ** 2))
              out += halfBerrySvg(x, y, 7.4 * sc)
            }
            return out
          }
        ]),
        text(b, '甜蜜时光', {
          name: '主标题',
          x: 4.5,
          y: 17,
          pin: 'left',
          size: 9,
          fitW: 37,
          font: HAND,
          weight: 400,
          color: '#ffffff',
          ...BOLD('#ffffff'),
          shadow: 1,
          shadowColor: 'rgba(170,80,96,0.35)'
        }),
        fullPath(b, 'M41.6 20.4C42.6 20.4 43.6 20 44.4 19.4', { name: '爱心线', stroke: '#ffffff', sw: 0.18 }),
        icon(b, 'heartLine', { name: '爱心', cx: 46, cy: 17.4, size: 3.6, color: '#ffffff', sw: 0.2, rot: 10 }),
        fullPath(
          b,
          dashD([5.4, 31.2], [
            [[3.2, 30.4], [3.2, 27.2], [5.6, 26.2]],
            [[16, 25], [32, 25.2], [43.5, 22.2]]
          ]),
          { name: '虚线弧', stroke: '#ffffff', sw: 0.2 }
        ),
        text(b, 'Sweet Time', { name: '英文小字', x: 21.5, y: 29, size: 3, fitW: 19, font: LATIN, weight: 400, color: '#ffffff', shadow: 0.6, shadowColor: 'rgba(170,80,96,0.3)' })
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 04 治愈系风景：林间小路往远处的亮光里收窄，两边几棵细树干 + 顶上糊开的树冠，路两边一片白色小花、几点光斑；
// 左上墨绿手写大字（字后一团白雾），字尾一枝叶子，底下一条虚线 + 手写英文
// ---------------------------------------------------------------------------
const healing: CoverPresetDef = {
  id: 'cv-t04',
  name: '治愈系风景',
  style: '手写 · 林间小路',
  tags: ['travel', 'warm', 'wide'],
  wide: true,
  build: (b) => {
    const ink = '#4b6a39'
    const daisy = { colors: ['#ffffff', '#f7f9ef', '#eef3e2'], core: '#e6cf6a', petals: 9, petalW: 0.3, r: [0.004, 0.009] as [number, number] }
    const leafy = ['#a6cb7e', '#c6e0a0', '#8cb666', '#b4d48c']
    const bush = ['#6f9a50', '#5a8a40', '#86ad62']
    return makeSpec(b, {
      bg: '#cfe0b8',
      photo: art(
        [
          {
            sky: ['#eef4e0', '#dbe8c6', '#c4d9a6'],
            glow: [
              { x: 0.5, y: 0.14, r: 0.34, color: 'rgba(255,255,240,0.95)' },
              { x: 0.5, y: 0.5, r: 0.3, sy: 0.6, color: 'rgba(248,252,232,0.7)' }
            ],
            ground: { y: 0.6, top: '#c2dba4', bottom: '#86ae62' },
            road: { x: 0.45, w: 0.25, y: 0.58, x2: 0.5, w2: 0.022, color: '#d6c4a2', color2: '#ece2c8' },
            trees: [
              { n: 4, seed: 3, color: '#56603e', w: [0.01, 0.018], x: [0.03, 0.28], y: 0.72, blur: 2 },
              { n: 4, seed: 8, color: '#56603e', w: [0.011, 0.02], x: [0.72, 0.97], y: 0.74, blur: 2 }
            ],
            bokeh: [
              { colors: leafy, n: 30, seed: 2, x: [-0.05, 0.36], y: [-0.05, 0.38], r: [0.03, 0.08], blur: 22, opacity: 0.75 },
              { colors: leafy, n: 30, seed: 6, x: [0.64, 1.05], y: [-0.05, 0.4], r: [0.03, 0.08], blur: 22, opacity: 0.75 },
              { colors: bush, n: 30, seed: 4, x: [0, 0.36], y: [0.58, 1], r: [0.03, 0.06], blur: 18, opacity: 0.8 },
              { colors: bush, n: 30, seed: 9, x: [0.62, 1], y: [0.56, 1], r: [0.03, 0.06], blur: 18, opacity: 0.8 },
              { colors: ['#ffffff', '#fffbe0'], n: 24, seed: 11, x: [0.05, 0.95], y: [0.1, 0.75], r: [0.004, 0.011], blur: 2, opacity: 0.85 }
            ]
          },
          // 小路尽头的亮光：地平线糊开
          (W, H) => `${blurDef('xhz', W * 0.03)}<ellipse cx="${n2(0.5 * W)}" cy="${n2(0.58 * H)}" rx="${n2(0.22 * W)}" ry="${n2(0.08 * H)}" fill="#fbfdf0" opacity="0.9" filter="url(#xhz)"/>`,
          {
            // 路两边的草丛（一枝枝往上长的叶子）+ 白色小花
            sky: [],
            foliage: [
              { n: 30, seed: 3, color: '#5f8a45', x: [0, 0.38], y: [0.66, 1.08], size: 0.1, angle: -95, blur: 1.5, opacity: 0.85 },
              { n: 30, seed: 7, color: '#5f8a45', x: [0.6, 1], y: [0.64, 1.08], size: 0.1, angle: -85, blur: 1.5, opacity: 0.85 },
              { n: 20, seed: 5, color: '#8ab466', x: [0, 0.36], y: [0.62, 1.05], size: 0.08, angle: -90, blur: 1, opacity: 0.8 },
              { n: 20, seed: 9, color: '#8ab466', x: [0.62, 1], y: [0.6, 1.05], size: 0.08, angle: -90, blur: 1, opacity: 0.8 }
            ],
            blossoms: [
              { n: 170, seed: 11, x: [0, 0.38], y: [0.6, 1.02], ...daisy },
              { n: 170, seed: 13, x: [0.58, 1], y: [0.58, 1.02], ...daisy }
            ]
          }
        ],
        ...boardPx(b)
      ),
      layers: [
        ellipse(b, { name: '字后白雾', x: -6, y: 1, w: 74, h: 32, fill: 'rgba(255,255,246,0.6)', fill2: 'rgba(255,255,246,0)', radial: true }),
        text(b, '治愈系风景', { name: '主标题', x: 6, y: 15.2, pin: 'left', size: 9, fitW: 45, font: HAND, weight: 400, color: ink, ...BOLD(ink), ...GLOW }),
        icon(b, 'leafSprig', { name: '叶枝', cx: 55.5, cy: 14, size: 8, color: '#6c8c58', sw: 0.22, rot: 34 }),
        fullPath(b, dashD([6.5, 23], [[[22, 23.3], [40, 22.6], [53.5, 19.4]]]), { name: '虚线弧', stroke: '#6e8c5a', sw: 0.2 }),
        text(b, 'Healing Scenery', { name: '英文小字', x: 28.5, y: 26.6, size: 3, fitW: 23, font: LATIN, weight: 400, color: '#54713e', ...GLOW })
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 05 静心学习：冷白蓝书桌：墙上一个白相框（几行字），左边一摞蓝灰书，白杯子、白盆绿植，右边笔记本电脑，前面摊开的本子和一支笔；
// 左上蓝色手写大字，底下一条左头打勾、右头一架小纸飞机的虚线弧 + 手写英文
// ---------------------------------------------------------------------------
const study: CoverPresetDef = {
  id: 'cv-t05',
  name: '静心学习',
  style: '手写 · 冷白书桌',
  tags: ['know', 'warm', 'wide'],
  wide: true,
  build: (b) => {
    const ink = '#4a6a93'
    return makeSpec(b, {
      bg: '#e8edf3',
      photo: art(
        [
          {
            sky: ['#eef2f6', '#e3e9f0', '#dbe2eb'],
            glow: [{ x: 0.15, y: 0.08, r: 0.45, color: 'rgba(255,255,255,0.95)' }],
            ground: { y: 0.7, top: '#f3f6f9', bottom: '#e3e8ee' }
          },
          (W, H) => {
            // 墙上的白相框：一圈细框、白卡纸、几行灰字
            const x0 = 0.635 * W
            const y0 = 0.035 * H
            const w = 0.29 * W
            const h = 0.52 * H
            let lines = ''
            for (let i = 0; i < 11; i += 1) {
              const len = i % 4 === 3 ? 0.45 : 0.75 + ((i * 37) % 20) / 100
              lines += `M${n2(x0 + w * 0.17)} ${n2(y0 + h * (0.17 + i * 0.062))}h${n2(w * 0.66 * len)}`
            }
            return (
              `${blurDef('xfs', W * 0.006)}<rect x="${n2(x0 + W * 0.004)}" y="${n2(y0 + W * 0.006)}" width="${n2(w)}" height="${n2(h)}" fill="#9aa8ba" opacity="0.35" filter="url(#xfs)"/>` +
              `<rect x="${n2(x0)}" y="${n2(y0)}" width="${n2(w)}" height="${n2(h)}" fill="#f7f9fb" stroke="#d3dae3" stroke-width="${n2(W * 0.005)}"/>` +
              `<rect x="${n2(x0 + w * 0.08)}" y="${n2(y0 + h * 0.07)}" width="${n2(w * 0.84)}" height="${n2(h * 0.86)}" fill="#fdfdfe" stroke="#e3e7ec" stroke-width="${n2(W * 0.0015)}"/>` +
              `<path d="${lines}" stroke="#bfc8d4" stroke-width="${n2(W * 0.0035)}" stroke-linecap="round"/>`
            )
          },
          booksSvg,
          plantSvg,
          { sky: [], things: [{ kind: 'mug', x: 0.42, y: 0.82, h: 0.26, color: '#ffffff', color2: '#dfe4ea' }] },
          laptopSvg,
          { sky: [], things: [{ kind: 'openBook', x: 0.47, y: 1.47, h: 0.86, color: '#fbfaf6', color2: '#cfd5dc' }] },
          (W, H) => penSvg([0.55 * W, 0.83 * H], [0.67 * W, 0.9 * H], 0.008 * W, '#2c3440', '#9aa4b0')
        ],
        ...boardPx(b)
      ),
      layers: [
        ellipse(b, { name: '字后柔光', x: -6, y: 2, w: 70, h: 32, fill: 'rgba(255,255,255,0.45)', fill2: 'rgba(255,255,255,0)', radial: true }),
        text(b, '静心学习', { name: '主标题', x: 7, y: 16.5, pin: 'left', size: 9, fitW: 40, font: HAND, weight: 400, color: ink, ...BOLD(ink), ...GLOW }),
        fullPath(
          b,
          dashD([5.4, 27.4], [
            [[3.4, 26.8], [3.4, 24.4], [5.6, 24]],
            [[20, 24], [38, 24.2], [51.5, 21.6]]
          ]),
          { name: '虚线弧', stroke: '#6f8bb0', sw: 0.2 }
        ),
        icon(b, 'plane', { name: '纸飞机', cx: 54.2, cy: 20.4, size: 3.2, color: '#6f8bb0', sw: 0.18, rot: -12 }),
        text(b, 'Study & Focus', { name: '英文小字', x: 29, y: 28, size: 3, fitW: 24, font: LATIN, weight: 400, color: '#4f6d95', ...GLOW })
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 06 今日穿搭：淡紫纱帘（一道道糊开的白纱）+ 左下、右边两丛薰衣草，右边盘发的半身人像（抠图）；
// 左中紫色手写大字，底下一条左头打勾的虚线弧、右头一颗线稿爱心 + 手写英文
// ---------------------------------------------------------------------------
const dailyLook: CoverPresetDef = {
  id: 'cv-t06',
  name: '今日穿搭',
  style: '手写 · 抠图人像',
  tags: ['beauty', 'warm', 'wide'],
  wide: true,
  build: (b) => {
    const ink = '#8a67a9'
    return makeSpec(b, {
      bg: '#e2d6ec',
      photo: art(
        [
          {
            sky: ['#ede5f3', '#e0d4ec', '#d3c4e3'],
            glow: [
              { x: 0.3, y: 0.25, r: 0.5, color: 'rgba(255,255,255,0.6)' },
              { x: 0.85, y: 0.85, r: 0.3, sy: 0.5, color: 'rgba(240,232,250,0.8)' }
            ]
          },
          (W, H) => {
            // 纱帘：一道道竖着、略斜的白纱，糊开
            const r = rand(17)
            let bands = ''
            for (let i = 0; i < 11; i += 1) {
              const x = r() * W
              const w = W * (0.025 + r() * 0.07)
              bands += `<rect x="${n2(x)}" y="${n2(-0.1 * H)}" width="${n2(w)}" height="${n2(1.2 * H)}" opacity="${n2(0.18 + r() * 0.25)}" transform="rotate(${n2((r() - 0.5) * 8)} ${n2(x)} 0)"/>`
            }
            return `${blurDef('xcu', W * 0.012)}<g fill="#ffffff" filter="url(#xcu)">${bands}</g>`
          },
          lavenderSvg({ x: [0.8, 1], top: [0.2, 0.55], n: 16, seed: 5, blur: 0.0025, opacity: 0.9 }),
          lavenderSvg({ x: [-0.02, 0.24], top: [0.55, 0.78], n: 12, seed: 3, blur: 0.003, opacity: 0.75 }),
          lavenderSvg({ x: [0, 0.2], top: [0.62, 0.84], n: 12, seed: 8 })
        ],
        ...boardPx(b)
      ),
      layers: [
        person(b, { x: 36, y: 0, w: 64, y2: WIDE }, { kind: 'profile', flip: true, x: 0.5, y: 0.9, h: 0.89, tone: ['#2e2220', '#f3eadb'], rim: 'rgba(255,255,255,0.55)' }),
        text(b, '今日穿搭', { name: '主标题', x: 4.5, y: 20, pin: 'left', size: 9, fitW: 38, font: HAND, weight: 400, color: ink, ...BOLD(ink), ...GLOW }),
        fullPath(
          b,
          dashD([5.4, 33.4], [
            [[3.3, 32.8], [3.4, 30.2], [5.8, 29.9]],
            [[18, 29.6], [34, 29.6], [46, 27.6]]
          ]),
          { name: '虚线弧', stroke: '#9a80b8', sw: 0.2 }
        ),
        icon(b, 'heartLine', { name: '爱心', cx: 48, cy: 25.6, size: 3.6, color: '#9a80b8', sw: 0.2, rot: 12 }),
        text(b, 'Daily Look', { name: '英文小字', x: 21.5, y: 33, size: 3, fitW: 17, font: LATIN, weight: 400, color: '#7c5c9a', ...GLOW })
      ]
    })
  }
}

export const SHEET20: CoverPresetDef[] = [slowLiving, morning, sweetTime, healing, study, dailyLook]
