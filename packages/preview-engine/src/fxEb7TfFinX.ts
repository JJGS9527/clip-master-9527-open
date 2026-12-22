/**
 * 风格18「3D 科技金融卡」· 金融第二批（FEAT-008：fxEb7TfFlow2.ts / fxEb7TfShare.ts / fxEb7TfMacro.ts）共用的小零件：
 * 标题板、信息栏 / 场景区划分、实心贴图面、饼块（平放在 xz 平面的扇形挤出体）、球、按名字找 logo、数字格式。
 * 只给这三个文件用；kit 里没有的东西先放这里，FEAT-009 要合并进 kit 再挪。
 */
import { clamp, mixColor } from './motionLib/kit'
import { TF_LOGOS } from './fxEb7TfLogo'
import { c01, chain, headText, mApply, mRx, mRy, mT, slab, txt, type BoxStyle, type FaceStyle, type Mat, type Paint, type Tx, type V3 } from './fxEb7TfKit'

/** 局部矩形（卡片局部单位，原点在卡片中心） */
export type LBox = { x0: number; y0: number; x1: number; y1: number }
export const bw = (b: LBox): number => b.x1 - b.x0
export const bh = (b: LBox): number => b.y1 - b.y0
export const bcx = (b: LBox): number => (b.x0 + b.x1) / 2
export const bcy = (b: LBox): number => (b.y0 + b.y1) / 2

/** 标题字号（和 headText 默认一致的口径） */
export const headSize = (x: Tx, k = 1): number => Math.min(x.fh * 0.12, x.fw * 0.07) * k

/** 标题区底边（局部 y）：和 headText 的排法一致 */
export function headBottom(x: Tx, size: number, sub: boolean): number {
  const pad = Math.min(x.fw, x.fh) * 0.07
  return -x.fh / 2 + pad + size * 1.42 + (sub ? size * 0.8 : 0)
}

/**
 * 卡片本体（厚板）+ 左上标题；paint 在标题之后画（贴图坐标 = 局部 + (fw/2, fh/2)）。
 * 返回标题区下面内容区的局部 y。
 */
export function board(x: Tx, title: string, o: { sub?: string; unit?: string; logo?: boolean; size?: number; paint?: Paint; layer?: number } = {}): number {
  const size = o.size ?? headSize(x)
  slab(x, x.root, x.fw, x.fh, (g, w, h) => {
    headText(x, g, w, h, title, { sub: o.sub || undefined, unit: o.unit || undefined, logo: o.logo, size })
    o.paint?.(g, w, h)
  }, { layer: o.layer })
  return headBottom(x, size, !!o.sub)
}

/** 局部 → 贴图坐标 */
export const tx = (x: Tx, lx: number): number => lx + x.fw / 2
export const ty = (x: Tx, ly: number): number => ly + x.fh / 2

/** 内容区分成「信息栏」+「3D 场景区」：横的卡左右分（信息在左），竖的卡上下分（信息在上） */
export function splitArea(x: Tx, top: number, infoK = 0.38): { info: LBox; scene: LBox; wide: boolean } {
  const pad = Math.min(x.fw, x.fh) * 0.07
  const x0 = -x.fw / 2 + pad
  const x1 = x.fw / 2 - pad
  const y0 = top + pad * 0.3
  const y1 = x.fh / 2 - pad
  const wide = x.fw / Math.max(1, x.fh) >= 1.25
  if (wide) {
    const xm = x0 + (x1 - x0) * infoK
    return { info: { x0, y0, x1: xm, y1 }, scene: { x0: xm + pad * 0.4, y0, x1, y1 }, wide }
  }
  const ym = y0 + (y1 - y0) * Math.min(0.42, infoK * 0.85)
  return { info: { x0, y0, x1, y1: ym }, scene: { x0, y0: ym + pad * 0.3, x1, y1 }, wide }
}

/** 纯色贴图面（字的对比度按这个色算），inner 在底色上画内容 */
export function solid(col: string, inner?: Paint, extra: FaceStyle = {}): FaceStyle {
  return {
    texBg: col,
    tex: (g, w, h) => {
      g.fillStyle = col
      g.fillRect(0, 0, w, h)
      inner?.(g, w, h)
    },
    ...extra
  }
}

/** 实心彩色块：侧面压暗、顶面提亮，正面纯色贴图（可在上面写字） */
export function block(x: Tx, m: Mat, cx: number, cy: number, cz: number, w: number, h: number, d: number, col: string, o: { front?: Paint; layer?: number; glow?: number; topCol?: string; noFit?: boolean; alpha?: number; blur?: number } = {}): void {
  const st: BoxStyle = {
    fill: mixColor(col, '#000000', 0.22),
    top: { fill: o.topCol ?? mixColor(col, '#FFFFFF', 0.18) },
    front: o.front ? solid(col, o.front, { glow: o.glow ? col : undefined, glowA: o.glow, glowBlur: 18 * x.U }) : { fill: col, flat: true, glow: o.glow ? col : undefined, glowA: o.glow, glowBlur: 18 * x.U },
    layer: o.layer ?? 1,
    noFit: o.noFit,
    alpha: o.alpha,
    blur: o.blur
  }
  x.sc.box(m, cx, cy, cz, w, h, d, st)
}

/** 卡面底色上的「小台面」颜色（深色 / 浅色卡面各一套） */
export const plateCol = (x: Tx, k = 0): string => (x.pal.dark ? mixColor('#16243C', '#2A3E62', k) : mixColor('#E6EAF0', '#C9D0DB', k))

/** 饼 / 环形块的第 i 块颜色：主色、辅色，再往白 / 灰里混 */
export function sliceCol(x: Tx, i: number): string {
  const { acc, acc2 } = x.pal
  const list = [acc, acc2, mixColor(acc, '#FFFFFF', 0.45), mixColor(acc2, '#0B1220', 0.35), mixColor(acc, '#7A8699', 0.55), mixColor(acc2, '#FFFFFF', 0.5), '#8A94A6', '#5E6B80']
  return list[i % list.length]
}

/**
 * 平放的饼块（扇形挤出体）：中心 (0, 0, 0) 在矩阵 m 的原点，扇形在 xz 平面，厚度往 −y（上）长 h。
 * a0..a1 弧度（从 +x 往 +z 转）。每个面各自按深度排（大于半圆的块也不会穿帮）。
 */
export function wedge(x: Tx, m: Mat, r: number, h: number, a0: number, a1: number, col: string, o: { layer?: number; glow?: number; r0?: number } = {}): void {
  const sc = x.sc
  const span = Math.max(0.001, a1 - a0)
  const n = Math.max(2, Math.ceil(span / (Math.PI / 20)))
  const r0 = o.r0 ?? 0
  const arc = (rr: number, y: number): V3[] => {
    const out: V3[] = []
    for (let i = 0; i <= n; i += 1) {
      const a = a0 + (span * i) / n
      out.push([rr * Math.cos(a), y, rr * Math.sin(a)])
    }
    return out
  }
  const topO = arc(r, -h)
  const botO = arc(r, 0)
  const topI = r0 > 0 ? arc(r0, -h) : [[0, -h, 0] as V3]
  const botI = r0 > 0 ? arc(r0, 0) : [[0, 0, 0] as V3]
  const layer = o.layer ?? 1
  const side = mixColor(col, '#000000', 0.28)
  // 顶面
  const topPts: V3[] = r0 > 0 ? [...topO, ...topI.slice().reverse()] : [topI[0], ...topO]
  sc.face(m, topPts, [0, -1, 0], { fill: mixColor(col, '#FFFFFF', 0.08), layer, glow: o.glow ? col : undefined, glowA: o.glow, glowBlur: 18 * x.U })
  sc.face(m, r0 > 0 ? [...botO, ...botI.slice().reverse()] : [botI[0], ...botO], [0, 1, 0], { fill: side, layer })
  // 外弧
  for (let i = 0; i < n; i += 1) {
    const a = a0 + (span * (i + 0.5)) / n
    sc.face(m, [topO[i], topO[i + 1], botO[i + 1], botO[i]], [Math.cos(a), 0, Math.sin(a)], { fill: side, layer })
    if (r0 > 0) sc.face(m, [topI[i + 1], topI[i], botI[i], botI[i + 1]], [-Math.cos(a), 0, -Math.sin(a)], { fill: side, layer })
  }
  // 两个切面（全圆就不画）
  if (span < Math.PI * 1.999) {
    const wall = (a: number, sgn: number, ti: V3, bi: V3, to: V3, bo: V3): void => {
      sc.face(m, [ti, to, bo, bi], [-Math.sin(a) * sgn, 0, Math.cos(a) * sgn], { fill: mixColor(col, '#000000', 0.12), layer })
    }
    wall(a0, -1, topI[0], botI[0], topO[0], botO[0])
    wall(a1, 1, topI[topI.length - 1], botI[botI.length - 1], topO[n], botO[n])
  }
}

/** 球（投影成带高光的圆）：中心 c、半径 r（局部单位） */
export function sphere(x: Tx, m: Mat, c: V3, r: number, col: string, o: { layer?: number; alpha?: number; glow?: number; noFit?: boolean } = {}): void {
  x.sc.custom(
    m,
    c,
    (g, P) => {
      const p = P(c)
      const q = P([c[0] + r, c[1], c[2]])
      if (!p || !q) return
      const rr = Math.max(1, Math.hypot(q.x - p.x, q.y - p.y))
      g.save()
      if (o.alpha !== undefined) g.globalAlpha *= clamp(o.alpha, 0, 1)
      if (o.glow) {
        g.shadowColor = col
        g.shadowBlur = rr * o.glow
      }
      const gr = g.createRadialGradient(p.x - rr * 0.35, p.y - rr * 0.4, rr * 0.08, p.x, p.y, rr)
      gr.addColorStop(0, mixColor(col, '#FFFFFF', 0.65))
      gr.addColorStop(0.45, col)
      gr.addColorStop(1, mixColor(col, '#000000', 0.55))
      g.fillStyle = gr
      g.beginPath()
      g.arc(p.x, p.y, rr, 0, Math.PI * 2)
      g.fill()
      g.restore()
    },
    { layer: o.layer ?? 2, pts: [[c[0] - r, c[1] - r, c[2]], [c[0] + r, c[1] + r, c[2]]], noFit: o.noFit ?? false }
  )
}

/** 立着的字牌（不透明底块 + 字）：中心 (cx, cy, z)，返回宽 */
export function tagBox(x: Tx, m: Mat, s: string, cx: number, cy: number, z: number, size: number, col: string, o: { ink?: string; weight?: number; fam?: 'sans' | 'num'; layer?: number; alpha?: number; minW?: number; d?: number; glow?: number } = {}): number {
  if (!s) return 0
  const g = x.c
  g.save()
  g.font = `${o.weight ?? 800} ${size * x.sc.textScale}px sans-serif`
  const w = Math.max(o.minW ?? 0, g.measureText(s).width + size * 1.1)
  g.restore()
  const h = size * 1.7
  x.sc.box(m, cx, cy, z, w, h, o.d ?? h * 0.18, {
    fill: mixColor(col, '#000000', 0.3),
    front: solid(col, (tg, tw, th) => txt(tg, s, tw / 2, th / 2, { size, weight: o.weight ?? 800, fam: o.fam ?? 'sans', color: o.ink ?? '#FFFFFF', align: 'center', maxW: tw * 0.94, bg: col, keep: true }), { glow: o.glow ? col : undefined, glowA: o.glow, glowBlur: 16 * x.U }),
    layer: o.layer ?? 4,
    alpha: o.alpha
  })
  return w
}

/** 按中文名 / 英文名 / id 找内置 logo（找不到 = ''） */
export function logoFor(name: string): string {
  const s = String(name ?? '').trim()
  if (!s) return ''
  const low = s.toLowerCase()
  if (TF_LOGOS[low]) return low
  for (const [id, l] of Object.entries(TF_LOGOS)) if (l.cn === s || l.en.toLowerCase() === low) return id
  if (/alphabet/i.test(s)) return 'google'
  return ''
}

/** 小数位数（"0.25" → 2） */
export const decOf = (v: number): number => {
  const m = String(v).match(/\.(\d+)/)
  return m ? Math.min(4, m[1].length) : 0
}

/** 倍数写法：3.3 万倍、1.2 亿倍、4.9 倍 */
export function fmtTimes(f: number): string {
  if (!Number.isFinite(f)) return '—'
  if (f >= 1e8) return `${(f / 1e8).toFixed(f >= 1e9 ? 0 : 1)} 亿倍`
  if (f >= 1e4) return `${Math.round(f / 1e4).toLocaleString('en-US')} 万倍`
  if (f >= 100) return `${Math.round(f)} 倍`
  return `${f.toFixed(1)} 倍`
}

export type PieItem = { name: string; v: number }

/**
 * 平放的立体饼：中心 (cx, cy, cz)（卡片局部），半径 r，俯视角 tilt°，起始角 rot°。
 * drop(i) 0..1 = 第 i 块从上面落下到位的进度，hK(i) = 厚度倍数，focus = 突出哪块（-1 不突出）、kF 突出进度、explode 外移（× r）。
 * 每块上方立一个百分比字牌（落到位以后）。
 */
export function pieScene(
  x: Tx,
  cx: number,
  cy: number,
  cz: number,
  r: number,
  items: PieItem[],
  o: { tilt: number; rot: number; spin?: number; focus: number; kF: number; explode: number; lift: number; drop: (i: number) => number; hK: (i: number) => number; unit: string; labels: boolean }
): void {
  const total = items.reduce((s, it) => s + Math.max(0, it.v), 0) || 1
  // 饼的后半边别插到卡片板后面去：整块往前挪到后沿刚好在板前
  const czE = Math.min(cz, -(r * Math.cos((o.tilt * Math.PI) / 180) + r * 0.1))
  const base = chain(x.root, mT(cx, cy, czE), mRx(-o.tilt), mRy(o.spin ?? 0))
  const toRoot = chain(mT(cx, cy, czE), mRx(-o.tilt), mRy(o.spin ?? 0))
  let a = (o.rot * Math.PI) / 180
  const h0 = r * 0.2
  items.forEach((it, i) => {
    const span = (Math.max(0, it.v) / total) * Math.PI * 2
    const a0 = a
    const a1 = a + span
    a = a1
    if (span <= 0.0005) return
    const d = c01(o.drop(i))
    if (d <= 0.001) return
    const mid = (a0 + a1) / 2
    const isF = i === o.focus
    const out = isF ? o.explode * r * o.kF : 0
    const h = h0 * Math.max(0.05, o.hK(i)) * (isF ? 1 + o.lift * o.kF : 1)
    const yOff = -(1 - d) * r * 1.3
    const m = chain(base, mT(Math.cos(mid) * out, yOff, Math.sin(mid) * out))
    wedge(x, m, r, h, a0, a1, sliceCol(x, i), { layer: 1, glow: isF ? 0.6 * o.kF : 0 })
    if (o.labels && d > 0.97) {
      const rr = out + r * (span > Math.PI * 1.2 ? 0.45 : 0.62)
      const p = mApply(toRoot, [Math.cos(mid) * rr, yOff - h - r * 0.1, Math.sin(mid) * rr])
      const size = Math.max(r * 0.12, x.fh * 0.05)
      const pct = (Math.max(0, it.v) / total) * 100
      const num = Math.abs(pct - Math.round(pct)) < 0.05 ? String(Math.round(pct)) : pct.toFixed(1)
      tagBox(x, x.root, `${num}${o.unit}`, p[0], p[1] - size, p[2] - r * 0.05, size, mixColor(sliceCol(x, i), '#000000', 0.35), { fam: 'num', layer: 5, alpha: c01((d - 0.97) / 0.03) })
    }
  })
}

/** 浅色 / 深色卡面上的中性块颜色 */
export const neutral = (x: Tx): string => (x.pal.dark ? '#2A3A56' : '#B8C1CE')
