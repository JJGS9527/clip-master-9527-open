/**
 * 风格18「3D 科技金融卡」· FEAT-005 这一批（芯片 / 内存 / 电脑前半）共用的小零件：
 * 标题牌、带字的方块、浮在空中的字牌、透视地台、中文大数、上下 / 左右分区。只给 fxEb7TfChip / Mem / Pc 用。
 */
import { E, mixColor, rgba } from './motionLib/kit'
import { chain, headText, mApply, mRx, mT, rollNum, slab, txt, txtW, type FaceStyle, type Mat, type Tx, type TxtO, type V3 } from './fxEb7TfKit'

/** 从上往下看 deg 度（顶面朝镜头翻过来） */
export const mDown = (deg: number): Mat => mRx(-deg)

/** 深色 / 浅色卡面各用一个颜色 */
export const tone = (x: Tx, dark: string, light: string): string => (x.pal.dark ? dark : light)

/** 屏幕上至少能看清的字号（局部单位 ≈ 落点时的屏幕像素）：短边的 2.3% */
export const fsMin = (x: Tx): number => 0.023 * Math.min(x.W, x.H)

/** 「3360 亿」「8 万」：按中文大数写（≥ 1 万亿写万亿） */
export function cnBig(v: number, dec = 3): string {
  const a = Math.abs(v)
  const fmt = (n: number): string => {
    const s = n >= 100 ? n.toFixed(0) : n.toPrecision(dec)
    return String(Number(s))
  }
  if (a >= 1e12) return `${fmt(v / 1e12)} 万亿`
  if (a >= 1e8) return `${fmt(v / 1e8)} 亿`
  if (a >= 1e4) return `${fmt(v / 1e4)} 万`
  return a >= 100 ? String(Math.round(v)) : String(Number(v.toPrecision(dec)))
}

export type Area = { cx: number; cy: number; w: number; h: number }

/**
 * 把卡片外框分成「标题牌」和「主体」两块：横向（宽高比 ≥ wideAt）左右分，竖向上下分。
 * k = 标题牌占的比例；返回局部坐标（原点在外框中心）。
 */
export function split2(x: Tx, k: number, wideAt = 1.2, gapK = 0.035): { horiz: boolean; head: Area; body: Area } {
  const { fw, fh } = x
  const horiz = fw / fh >= wideAt
  if (horiz) {
    const g = fw * gapK
    const hw = fw * k
    const bw = fw - hw - g
    return { horiz, head: { cx: -fw / 2 + hw / 2, cy: 0, w: hw, h: Math.min(fh, hw * 1.15) }, body: { cx: fw / 2 - bw / 2, cy: 0, w: bw, h: fh } }
  }
  const g = fh * gapK
  const hh = fh * k
  const bh = fh - hh - g
  return { horiz, head: { cx: 0, cy: -fh / 2 + hh / 2, w: fw, h: hh }, body: { cx: 0, cy: fh / 2 - bh / 2, w: fw, h: bh } }
}

export type HeadO = {
  sub?: string
  logo?: boolean
  unit?: string
  /** 大数字（rollNum 滚动） */
  big?: string
  bigUnit?: string
  /** 大数字滚到的进度 0..1 */
  kBig?: number
  /** 最下面一行说明 */
  note?: string
  /** 标题字号（局部单位；不写按牌子大小） */
  size?: number
  layer?: number
  paint?: (g: CanvasRenderingContext2D, w: number, h: number, y: number) => void
}

/** 标题牌（厚板）：标题 + 副标题（+ logo / 单位），下面可选大数字 + 单位、一行说明 */
export function headCard(x: Tx, m: Mat, w: number, h: number, title: string, o: HeadO = {}): void {
  const { pal } = x
  slab(x, m, w, h, (g, tw, th) => {
    const size = o.size ?? Math.max(fsMin(x) * 1.25, Math.min(th * 0.2, tw * 0.13))
    // 窄牌子：logo 不和标题挤一行，放到最下面
    const narrow = !!o.logo && tw < th * 1.7
    const y = headText(x, g, tw, th, title, { sub: o.sub, logo: o.logo && !narrow, unit: o.unit, size })
    const pad = Math.min(tw, th) * 0.07
    let yb = th - pad
    if (narrow) {
      const lh = Math.min(size * 1.1, (th - y) * 0.3)
      const lw = x.logo(g, pad, yb - lh / 2, lh, { align: 'left', maxW: tw - pad * 2 })
      if (lw > 0) yb -= lh * 1.35
    }
    if (o.note) {
      const ns = Math.max(fsMin(x), size * 0.5)
      txt(g, o.note, pad, yb - ns * 0.55, { size: ns, weight: 500, color: pal.sub, maxW: tw - pad * 2 })
      yb -= ns * 1.4
    }
    if (o.big) {
      const room = yb - y
      const bs = Math.max(fsMin(x) * 1.4, Math.min(room * 0.78, tw * 0.2, size * 2.4))
      if (room > bs * 0.7) {
        const by = y + room / 2 + bs * 0.05
        const bw = txt(g, rollNum(o.big, o.kBig ?? 1), pad, by, { size: bs, weight: 900, fam: 'num', color: pal.accInk, maxW: tw * 0.66 })
        if (o.bigUnit) txt(g, o.bigUnit, pad + bw + bs * 0.12, by + bs * 0.16, { size: Math.max(fsMin(x), bs * 0.34), weight: 700, color: pal.sub, maxW: tw - pad * 2 - bw - bs * 0.12 })
      }
    }
    o.paint?.(g, tw, th, y)
  }, { layer: o.layer })
}

export type BlkO = {
  text?: string
  /** 第二行小字 */
  small?: string
  /** 字放在哪个面上：front（默认）/ top */
  on?: 'front' | 'top'
  fs?: number
  fam?: TxtO['fam']
  ink?: string
  /** 正面颜色（不写 = col） */
  face?: string
  topCol?: string
  glow?: string
  glowA?: number
  alpha?: number
  layer?: number
  blur?: number
  edge?: string
  noFit?: boolean
  sub?: number
}

/** 带字的方块（正面或顶面贴字），颜色 col，侧面按受光压暗 */
export function blk(x: Tx, m: Mat, cx: number, cy: number, cz: number, w: number, h: number, d: number, col: string, o: BlkO = {}): void {
  const face = o.face ?? col
  const on = o.on ?? 'front'
  const tex = o.text
    ? (g: CanvasRenderingContext2D, tw: number, th: number): void => {
      const gr = g.createLinearGradient(0, 0, 0, th)
      gr.addColorStop(0, mixColor(face, '#FFFFFF', 0.1))
      gr.addColorStop(1, mixColor(face, '#000000', 0.12))
      g.fillStyle = gr
      g.fillRect(0, 0, tw, th)
      const fs = o.fs ?? Math.max(fsMin(x), Math.min(th * (o.small ? 0.36 : 0.46), tw * 0.22))
      const ty = o.small ? th / 2 - fs * 0.38 : th / 2
      txt(g, o.text ?? '', tw / 2, ty, { size: fs, weight: 800, fam: o.fam ?? 'sans', color: o.ink ?? '#FFFFFF', align: 'center', maxW: tw * 0.9, bg: face })
      if (o.small) txt(g, o.small, tw / 2, ty + fs * 0.98, { size: Math.max(fsMin(x), fs * 0.62), weight: 600, color: o.ink ?? '#FFFFFF', align: 'center', maxW: tw * 0.9, bg: face })
    }
    : undefined
  const faceSt = { fill: face, tex, texBg: face, glow: o.glow, glowA: o.glowA, glowBlur: 18 * x.U, edge: o.edge, edgeW: o.edge ? 1.2 : undefined }
  x.sc.box(m, cx, cy, cz, w, h, d, {
    fill: mixColor(col, '#000000', 0.18),
    alpha: o.alpha,
    layer: o.layer ?? 2,
    blur: o.blur,
    noFit: o.noFit,
    front: on === 'front' ? faceSt : { fill: face, edge: o.edge, edgeW: o.edge ? 1 : undefined },
    top: on === 'top' ? faceSt : { fill: o.topCol ?? mixColor(col, '#FFFFFF', 0.16), edge: o.edge, edgeW: o.edge ? 1 : undefined }
  }, { sub: o.sub })
}

export type TagO = {
  color?: string
  bg?: string
  border?: string
  align?: 'left' | 'center' | 'right'
  weight?: number
  fam?: TxtO['fam']
  layer?: number
  alpha?: number
  blur?: number
  noFit?: boolean
  maxW?: number
  /** 竖着放（贴在 yz 平面上）以外的朝向：给自己的矩阵 */
  glow?: string
}

/** 浮在空中的字牌（有底色，主画面上也看得清）：中心 (cx, cy, z)，返回宽度 */
export function tag(x: Tx, m: Mat, s: string, cx: number, cy: number, z: number, size: number, o: TagO = {}): number {
  if (!s) return 0
  const fam = o.fam ?? 'sans'
  const weight = o.weight ?? 700
  const g = x.c
  g.save()
  const tw0 = txtW(g, s, { size, weight, fam })
  g.restore()
  const lines = s.split('\n').length
  const w = Math.min(o.maxW ?? Infinity, tw0 * 1.06 + size * 0.9)
  const h = size * (0.55 + 1.2 * lines)
  const align = o.align ?? 'center'
  const x0 = align === 'left' ? cx : align === 'right' ? cx - w : cx - w / 2
  const bg = o.bg ?? tone(x, '#0B1528', '#FFFFFF')
  x.sc.quad(m, x0, cy - h / 2, z, w, h, {
    layer: o.layer ?? 4,
    flat: true,
    texBg: bg,
    alpha: o.alpha,
    blur: o.blur,
    noFit: o.noFit,
    glow: o.glow,
    glowA: o.glow ? 0.9 : undefined,
    glowBlur: 16 * x.U,
    tex: (tg, W, H) => {
      const r = Math.min(H * 0.28, W * 0.2)
      tg.fillStyle = bg
      tg.beginPath()
      tg.roundRect(0, 0, W, H, r)
      tg.fill()
      if (o.border) {
        tg.strokeStyle = o.border
        tg.lineWidth = Math.max(1, H * 0.05)
        tg.beginPath()
        tg.roundRect(H * 0.03, H * 0.03, W - H * 0.06, H - H * 0.06, r)
        tg.stroke()
      }
      txt(tg, s, W / 2, H / 2, { size, weight, fam, color: o.color ?? x.pal.ink, align: 'center', maxW: W - size * 0.5, bg })
    }
  })
  return w
}

/** 透视地台（顶面网格），中心 (cx, y, cz)，宽 w、进深 d */
export function floor(x: Tx, m: Mat, cx: number, y: number, cz: number, w: number, d: number, o: { lines?: number; layer?: number; alpha?: number } = {}): void {
  const { pal } = x
  const nl = o.lines ?? 10
  x.sc.box(m, cx, y + Math.min(w, d) * 0.02, cz, w, Math.min(w, d) * 0.04, d, {
    fill: tone(x, '#142036', '#C9D0DB'),
    alpha: o.alpha,
    layer: o.layer ?? 1,
    top: {
      fill: tone(x, '#18273F', '#E7EBF1'),
      tex: (g, tw, th) => {
        g.fillStyle = tone(x, '#15233A', '#E9EDF3')
        g.fillRect(0, 0, tw, th)
        g.strokeStyle = rgba(pal.acc, pal.dark ? 0.26 : 0.38)
        g.lineWidth = Math.max(1, tw * 0.002)
        g.beginPath()
        for (let i = 1; i < nl; i += 1) {
          g.moveTo((tw * i) / nl, 0)
          g.lineTo((tw * i) / nl, th)
        }
        const nr = Math.max(2, Math.round((nl * th) / Math.max(1, tw)))
        for (let j = 1; j < nr; j += 1) {
          g.moveTo(0, (th * j) / nr)
          g.lineTo(tw, (th * j) / nr)
        }
        g.stroke()
      }
    }
  })
}

/** 平放在 xz 平面上的面（顶面朝上），贴图 TL = 远左；中心 (cx, y, cz)，宽 w、进深 d */
export function flatQuad(x: Tx, m: Mat, cx: number, y: number, cz: number, w: number, d: number, st: FaceStyle): void {
  const pts: V3[] = [[cx - w / 2, y, cz + d / 2], [cx + w / 2, y, cz + d / 2], [cx + w / 2, y, cz - d / 2], [cx - w / 2, y, cz - d / 2]]
  x.sc.face(m, pts, [0, -1, 0], { tw: w, th: d, cull: false, ...st })
}

/** 挤出的平面图标（闪电、箭头、乘号）：局部 xy 平面上的轮廓 pts（相对 (cx, cy)），正面在 z、往里挤 d */
export function prism(x: Tx, m: Mat, pts: Array<[number, number]>, cx: number, cy: number, z: number, d: number, col: string, o: { layer?: number; alpha?: number; glow?: number; noFit?: boolean } = {}): void {
  if (pts.length < 3) return
  const F: V3[] = pts.map(([a, b]) => [cx + a, cy + b, z])
  const Bk: V3[] = pts.map(([a, b]) => [cx + a, cy + b, z + d])
  const alpha = o.alpha ?? 1
  if (alpha <= 0.003) return
  x.sc.custom(m, [cx, cy, z], (c, P) => {
    const f = F.map((p) => P(mApply(m, p)))
    const b = Bk.map((p) => P(mApply(m, p)))
    if (f.some((p) => !p) || b.some((p) => !p)) return
    const poly = (q: Array<{ x: number; y: number }>): void => {
      c.beginPath()
      c.moveTo(q[0].x, q[0].y)
      for (let i = 1; i < q.length; i += 1) c.lineTo(q[i].x, q[i].y)
      c.closePath()
    }
    c.globalAlpha *= alpha
    const side = mixColor(col, '#000000', 0.42)
    c.fillStyle = side
    c.strokeStyle = side
    c.lineJoin = 'round'
    poly(b as Array<{ x: number; y: number }>)
    c.fill()
    for (let i = 0; i < f.length; i += 1) {
      const j = (i + 1) % f.length
      poly([f[i], f[j], b[j], b[i]] as Array<{ x: number; y: number }>)
      c.fill()
      c.stroke()
    }
    if ((o.glow ?? 0) > 0) {
      c.shadowColor = col
      c.shadowBlur = (o.glow ?? 0) * x.sc.kk() * x.sc.ds
    }
    c.fillStyle = col
    poly(f as Array<{ x: number; y: number }>)
    c.fill()
  }, { layer: o.layer ?? 4, pts: F, noFit: o.noFit ?? false })
}

/** 闪电轮廓（高 h，中心在原点） */
export function boltPts(h: number): Array<[number, number]> {
  const s = h / 10
  return [[1.2, -5], [-3, 0.8], [-0.2, 0.8], [-1.4, 5], [3.2, -1.2], [0.4, -1.2], [1.9, -5]].map(([a, b]) => [a * s, b * s] as [number, number])
}

/** 往局部矩阵上再平移 */
export const at = (m: Mat, a: Area | { cx: number; cy: number }, z = 0): Mat => chain(m, mT(a.cx, a.cy, z))

export type BarItem = { name: string; v: number }
export type BarsO = {
  title: string
  unit: string
  items: BarItem[]
  /** 高度按对数（数值差几个数量级时） */
  log: boolean
  /** 柱宽（占每格的比例） */
  barK: number
  growSec: number
  /** 背板上画刻度线 */
  grid: boolean
  /** solid 实心柱 / energy 玻璃管里充能 */
  style: 'solid' | 'energy'
  /** 一根接一根长（false = 一起长） */
  seq: boolean
  fmt: (v: number) => string
  /** 柱顶再画点东西（闪电…）：柱子所在矩阵、第几根、中心 x、柱顶 y、z、柱宽、长到多少、是不是最高那根 */
  onTop?: (mF: Mat, i: number, sx: number, top: number, z: number, bw: number, kG: number, isMax: boolean) => void
}

/** 背板 + 透视地台 + 一排立体柱（数值标在柱顶、名字在地台前沿） */
export function barsCard(x: Tx, o: BarsO): void {
  const { fw, fh, sc, pal, root } = x
  const its = o.items.filter((it) => it.name || it.v > 0).slice(0, 8)
  if (!its.length) return
  const n = its.length
  const bdTop = -fh / 2
  const floorY = fh * 0.27
  const bdH = floorY - bdTop
  const hs = Math.max(fsMin(x) * 1.25, Math.min(bdH * 0.11, fw * 0.065))
  const pad = Math.min(fw, bdH) * 0.07
  const headB = bdTop + pad + hs * 1.5
  const fsV = Math.max(fsMin(x), Math.min((fw / n) * 0.1, fh * 0.052))
  const maxH = Math.max(fh * 0.12, floorY - headB - fsV * 2.4)
  const vmax = Math.max(1e-9, ...its.map((it) => it.v))
  const lmax = Math.log10(Math.max(10, vmax))
  const hOf = (v: number): number => (o.log ? (v <= 0 ? 0 : Math.max(0.035, Math.log10(Math.max(1, v)) / lmax)) : Math.max(0.006, v / vmax))
  const kGrid = x.k(0.2, 0.6)
  slab(x, chain(root, mT(0, bdTop + bdH / 2, 0)), fw, bdH, (g, w, h) => {
    headText(x, g, w, h, o.title, { unit: o.unit ? `单位：${o.unit}` : undefined, size: hs })
    if (!o.grid || kGrid <= 0.01) return
    // 刻度线（对数 = 每个数量级，最多 6 条；线性 = 四等分）
    const lv: Array<[number, string]> = []
    if (o.log) {
      const step = Math.max(1, Math.ceil(lmax / 5))
      for (let e = step; e <= lmax + 1e-6; e += step) lv.push([e / lmax, cnBig(Math.pow(10, e))])
    } else for (let j = 1; j <= 4; j += 1) lv.push([j / 4, cnBig((vmax * j) / 4)])
    g.save()
    g.globalAlpha *= kGrid
    for (const [f, s] of lv) {
      const yy = floorY - maxH * f - bdTop
      if (yy < pad + hs * 1.6) continue
      g.strokeStyle = pal.line
      g.lineWidth = Math.max(1, h * 0.004)
      g.setLineDash([h * 0.015, h * 0.012])
      g.beginPath()
      g.moveTo(pad, yy)
      g.lineTo(w - pad, yy)
      g.stroke()
      txt(g, s, w - pad, yy - fsMin(x) * 0.6, { size: fsMin(x), weight: 600, fam: 'num', color: pal.mute, align: 'right' })
    }
    g.restore()
  })
  const floorD = fh * 0.34
  const mF = chain(root, mT(0, floorY, 0))
  floor(x, mF, 0, 0, -floorD / 2, fw, floorD)
  const slot = (fw * 0.9) / n
  const bw = slot * o.barK
  const bd = Math.min(bw * 0.8, floorD * 0.55)
  const z = -floorD * 0.48
  let imax = 0
  its.forEach((it, i) => {
    if (it.v > its[imax].v) imax = i
  })
  const fsN = Math.max(fsMin(x), Math.min(slot * 0.1, fh * 0.05))
  for (let i = 0; i < n; i += 1) {
    const it = its[i]
    const kG = o.seq ? x.k(0.3 + (i * o.growSec) / n, (o.growSec / n) * 1.5, E.out3) : x.k(0.3, o.growSec, E.out3)
    const hf = maxH * hOf(it.v)
    const h = Math.max(1, hf * kG)
    const sx = -fw * 0.45 + slot * (i + 0.5)
    const isMax = i === imax
    const kLit = isMax ? x.k(0.3 + o.growSec + 0.1, 0.4) : 0
    const col = isMax ? pal.acc : mixColor(pal.acc2, pal.dark ? '#0B1220' : '#FFFFFF', 0.2)
    if (o.style === 'energy') {
      sc.box(mF, sx, -hf / 2, z, bw, hf, bd, { fill: rgba(col, 0.12), alpha: 0.9, edge: rgba(col, 0.7), edgeW: 1.2, layer: 2, top: { fill: rgba(col, 0.2), edge: rgba(col, 0.8), edgeW: 1.2 } }, { sub: 1 })
      sc.box(mF, sx, -h / 2, z, bw * 0.78, h, bd * 0.78, {
        fill: mixColor(col, '#000000', 0.15),
        front: { fill: col, glow: kG > 0.05 ? col : undefined, glowA: 0.6 * kG, glowBlur: 14 * x.U },
        top: { fill: mixColor(col, '#FFFFFF', 0.35), glow: kLit > 0.01 ? col : undefined, glowA: kLit, glowBlur: 24 * x.U },
        layer: 2
      })
    } else {
      sc.box(mF, sx, -h / 2, z, bw, h, bd, {
        fill: mixColor(col, '#000000', 0.2),
        front: { fill: col },
        top: { fill: mixColor(col, '#FFFFFF', 0.18), glow: kLit > 0.01 ? col : undefined, glowA: kLit, glowBlur: 22 * x.U },
        layer: 2
      })
    }
    const vNow = o.log ? (it.v > 1 ? Math.pow(it.v, kG) : it.v * kG) : it.v * kG
    const ty = -(o.style === 'energy' ? hf : h) - fsV * 1.05
    if (kG > 0.02) tag(x, mF, o.fmt(vNow), sx, ty, z - bd / 2 - 1, fsV, { fam: 'num', weight: 800, color: isMax ? pal.accInk : pal.ink, border: rgba(col, 0.8), layer: 5, glow: kLit > 0.5 ? col : undefined })
    tag(x, mF, it.name, sx, -fsN * 0.95, -floorD + 2, fsN, { layer: 6, maxW: slot * 0.96 })
    o.onTop?.(mF, i, sx, -(o.style === 'energy' ? hf : h), z, bw, kG, isMax)
  }
}

/** 列表参数里取「|」分的项第一个字段，或者「,」分的一行（两种写法都认） */
export function names(x: Tx, key: string, def: string): string[] {
  const L = x.list(key, def)
  if (L.length === 1) return L[0].filter(Boolean)
  return L.map((f) => f[0] ?? '').filter(Boolean)
}
