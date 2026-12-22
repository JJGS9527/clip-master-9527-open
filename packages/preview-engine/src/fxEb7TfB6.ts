/**
 * 风格18「3D 科技金融卡」第二批科技卡（FEAT-006：fxEb7TfPc2 / Ai / Org / Common）共用的小零件：
 * 带贴图正面的方块、挤出曲线带、发光小球、折行、中文大数。只在这几张卡里用，kit 不动。
 */
import { clamp, mixColor, rgba } from './motionLib/kit'
import { TF_LOGOS } from './fxEb7TfLogo'
import { fmtNum, mApply, type Mat, type Paint, type Tx, type V3 } from './fxEb7TfKit'

/** 深色卡面取 a，浅色取 b */
export const dk = (x: Tx, a: string, b: string): string => (x.pal.dark ? a : b)

/** 卡面上的不透明小底块（方块正面的底色） */
export const tileBg = (x: Tx): string => dk(x, '#0F1B30', '#FFFFFF')

export type TileO = {
  /** 侧面颜色 */
  col: string
  /** 正面底色（不写 = tileBg） */
  face?: string
  paint?: Paint
  top?: string
  layer?: number
  /** 正面外发光 0..1 */
  glow?: number
  glowCol?: string
  alpha?: number
  noFit?: boolean
  blur?: number
  sub?: number
  edge?: string
}

/** 正面贴图的方块：中心 (cx, cy, cz)，尺寸 w × h × d */
export function tile(x: Tx, m: Mat, cx: number, cy: number, cz: number, w: number, h: number, d: number, o: TileO): void {
  const face = o.face ?? tileBg(x)
  x.sc.box(m, cx, cy, cz, w, h, d, {
    fill: o.col,
    alpha: o.alpha,
    layer: o.layer ?? 1,
    noFit: o.noFit,
    blur: o.blur,
    top: o.top ? { fill: o.top } : undefined,
    front: {
      texBg: face,
      tex: (g, tw, th) => {
        g.fillStyle = face
        g.fillRect(0, 0, tw, th)
        o.paint?.(g, tw, th)
      },
      edge: o.edge,
      edgeW: o.edge ? Math.max(1, 1.2 * x.U) : undefined,
      glow: (o.glow ?? 0) > 0.01 ? (o.glowCol ?? x.pal.acc) : undefined,
      glowA: clamp(o.glow ?? 0, 0, 1),
      glowBlur: 18 * x.U
    }
  }, { sub: o.sub })
}

/** 沿折线（局部 xy）从 z0 挤到 z1 的立体带；k = 画出来的比例。返回走到头的那一点 */
export function ribbon(x: Tx, m: Mat, pts: Array<[number, number]>, z0: number, z1: number, col: string, o: { k?: number; layer?: number; glow?: number; lw?: number; front?: string } = {}): [number, number] {
  const k = clamp(o.k ?? 1, 0, 1)
  if (pts.length < 2) return pts[0] ?? [0, 0]
  const segs: number[] = []
  let L = 0
  for (let i = 1; i < pts.length; i += 1) {
    const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])
    segs.push(l)
    L += l
  }
  let left = L * k
  const out: Array<[number, number]> = [pts[0]]
  for (let i = 1; i < pts.length && left > 1e-6; i += 1) {
    const l = segs[i - 1]
    const a = pts[i - 1]
    const b = pts[i]
    const f = l > 0 ? Math.min(1, left / l) : 1
    out.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f])
    left -= l
  }
  if (out.length < 2) return pts[0]
  const layer = o.layer ?? 2
  for (let i = 1; i < out.length; i += 1) {
    const a = out[i - 1]
    const b = out[i]
    const ex = b[0] - a[0]
    const ey = b[1] - a[1]
    const l = Math.hypot(ex, ey) || 1
    x.sc.face(m, [[a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], z1], [a[0], a[1], z1]], [ey / l, -ex / l, 0], { fill: col, cull: false, layer })
  }
  x.sc.line(m, out.map(([a, b]) => [a, b, z0] as V3), o.front ?? mixColor(col, '#FFFFFF', 0.35), o.lw ?? Math.max(2, 3 * x.U), { layer, glow: o.glow ?? 0, bias: 1 })
  return out[out.length - 1]
}

/** 发光小球（径向渐变 + 高光），中心 p（局部），半径 r（局部单位） */
export function orb(x: Tx, m: Mat, p: V3, r: number, col: string, o: { layer?: number; glow?: number; alpha?: number; noFit?: boolean; blur?: number; sub?: number } = {}): void {
  if (r <= 0.2) return
  const w = mApply(m, p)
  x.sc.custom(m, p, (c, P) => {
    const q = P(w)
    const e = P([w[0] + r, w[1], w[2]])
    if (!q || !e) return
    const rr = Math.max(0.5, Math.hypot(e.x - q.x, e.y - q.y))
    c.globalAlpha *= clamp(o.alpha ?? 1, 0, 1)
    if ((o.glow ?? 0) > 0.01) {
      c.shadowColor = rgba(col, clamp(o.glow ?? 0, 0, 1))
      c.shadowBlur = rr * 1.2
    }
    const gr = c.createRadialGradient(q.x - rr * 0.35, q.y - rr * 0.4, rr * 0.05, q.x, q.y, rr)
    gr.addColorStop(0, mixColor(col, '#FFFFFF', 0.7))
    gr.addColorStop(0.45, col)
    gr.addColorStop(1, mixColor(col, '#000000', 0.55))
    c.fillStyle = gr
    c.beginPath()
    c.arc(q.x, q.y, rr, 0, Math.PI * 2)
    c.fill()
  }, { layer: o.layer ?? 2, sub: o.sub, noFit: o.noFit ?? false, blur: o.blur, pts: [[p[0] - r, p[1] - r, p[2]], [p[0] + r, p[1] + r, p[2]]] })
}

/** 估一段字的宽度（中文 1 个字号、拉丁字母和数字约 0.58 个字号；不依赖画布当前的字号倍数，在贴图外面也能用） */
export function estW(s: string, size: number, weight = 700): number {
    let w = 0
    for (const ch of Array.from(s)) w += /[\u2E80-\uFFEF]/.test(ch) ? 1 : /\s/.test(ch) ? 0.3 : 0.58
    return w * size * (weight >= 800 ? 1.04 : 1)
}

/** 按宽度折行（中文按字、英文按词），最多 maxLines 行，超出的最后一行加省略号 */
export function wrap(_g: CanvasRenderingContext2D, s: string, size: number, weight: number, maxW: number, maxLines = 3): string[] {
  const out: string[] = []
  for (const para of String(s ?? '').split('\n')) {
    const toks = para.match(/[A-Za-z0-9.+\-_/%·]+|\s+|./gu) ?? []
    let cur = ''
    for (const t of toks) {
      const next = cur + t
      if (cur && estW(next.trimEnd(), size, weight) > maxW) {
        out.push(cur.trim())
        cur = t.trimStart()
      } else cur = next
    }
    if (cur.trim()) out.push(cur.trim())
  }
  if (out.length > maxLines) {
    const keep = out.slice(0, maxLines)
    keep[maxLines - 1] = keep[maxLines - 1] + '…'
    return keep
  }
  return out
}

/** 中文大数：2300 / 1.17 亿 / 3360 亿 / 1 万亿 */
export function cnBig(v: number): string {
  const a = Math.abs(v)
  const t = (n: number): string => String(Math.round(n * 100) / 100)
  if (a >= 1e12) return `${t(v / 1e12)} 万亿`
  if (a >= 1e8) return `${t(v / 1e8)} 亿`
  if (a >= 1e5) return `${t(v / 1e4)} 万`
  return fmtNum(v)
}

/** 卡面左下角一小段辅色条（卡面上用到辅色的地方） */
export function acc2Bar(x: Tx, g: CanvasRenderingContext2D, w: number, h: number): void {
  const bh = Math.max(3, Math.min(w, h) * 0.045)
  g.fillStyle = x.pal.acc2
  g.fillRect(Math.min(w, h) * 0.07, h - bh * 1.6, Math.max(w * 0.22, bh * 6), bh)
}

/** 认得的 logo id（不认识的返回空） */
export const logoId = (s: string): string => {
  const id = String(s ?? '').trim().toLowerCase()
  return id && id !== 'none' && TF_LOGOS[id] ? id : ''
}
/** logo 的中文名（不认识就原样） */
export const logoCn = (s: string): string => {
  const id = logoId(s)
  return id ? TF_LOGOS[id].cn : String(s ?? '').trim()
}
/** 列表参数摊平成一串（「|」和「,」都当分隔） */
export const flat = (x: Tx, key: string, def = ''): string[] => x.list(key, def).flat().map((s) => s.trim()).filter(Boolean)
