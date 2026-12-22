/**
 * 排版 · 短视频字幕（「中文短视频字幕模板拼贴合集」16 款，P16）：几乎每款都是整屏照片 / 口播当背景，上面压粗毛笔中文大字、
 * 黄 / 红 / 粉 / 蓝 / 黑色倾斜干笔色块标签、马克笔高亮、打勾清单、编号步骤、彩色图标胶囊、白色撕边纸卡、手绘涂鸦
 * （闪光线、太阳、卷曲箭头、爱心、灯泡）。
 * 每张卡左下角的「N/16」是图集自己的编号，不做进画面。
 *
 * 量法同 P13–P15：坐标写参考卡放大 2 倍后的像素（_tmp_pb/p16/cNN.png：卡宽 554 / 556，四排卡高 754 / 634 / 620 / 686），
 * 卡宽 = 100 单位（setup → r.s / r.d / r.o）。参考卡比 9:16 矮（宽高比 0.74–0.89），所以不按比例把东西拉开：
 * 靠上的一组按离顶边的单位放（r.t），靠下的一组按离底边的单位放（r.bt），在中间的一组只有锚点按比例落位（r.p），
 * 组内一律按单位排（r.o）；方屏 / 横屏 fitG 把单位整体收小（9:16 不变）。横向锚点都按比例，横屏里各组留在原来那一侧。
 * 格子：整屏照片 / 口播都是 host() 一格；09 前后对比是左右两格；14 是整屏背景 + 四张美食图（四格共用一个锚点的 iso 格，
 * 换画幅时四张图连同间距整组等比缩放、不变形，白卡 / 菜名 / 标题按格子的实际大小量）。
 */
import { numParam } from '../motionParams'
import { TAU, clamp, rgba, rrSub } from '../stickerPack/kit'
import {
  type Box,
  type G,
  type Ico,
  type Pt,
  type TitleOpt,
  FONT,
  WHITE,
  avatar,
  dArrow,
  dHeart,
  dRing,
  dSun,
  eb,
  eo,
  fillIt,
  fitSize,
  hash,
  ico,
  line,
  noShadow,
  pinMark,
  quadPts,
  quote,
  softShadow,
  solid,
  strokeIt,
  sub,
  swash,
  swash2,
  swashTail,
  textW,
  title,
  trimPath
} from './els'
import { SH, ap, cc, cell, dim, fitG, holeCard, host, listOf, mod, pb, pcol, pnum, scrim, scrimX, ts, withK, type O } from './kit'

// ═══════════════════════════════════════════════════════════════════
// 量法 / 字样
// ═══════════════════════════════════════════════════════════════════

type R = {
  /** 参考点 → 画面像素（按比例） */
  p: (x: number, y: number) => Pt
  /** x 按比例、y 按离顶边的单位（靠上的一组） */
  t: (x: number, y: number) => Pt
  /** x 按比例、y 按离底边的单位（靠下的一组） */
  bt: (x: number, y: number) => Pt
  /** 参考长度 → 单位 */
  s: (px: number) => number
  /** 参考长度 → 像素（按单位） */
  d: (px: number) => number
  /** 锚点 a 再挪 (dx, dy) 参考像素（按单位） */
  o: (a: Pt, dx: number, dy: number) => Pt
  /** 参考 y → 画面 y，按离底边的单位 */
  b: (y: number) => number
}

/** 参考卡（放大 2 倍后宽 W、高 H 像素）的量法；g 先按参考卡高收过单位（fitG） */
function setup(o: O, g0: G, W: number, H: number): { g: G; r: R } {
  const g = fitG(o, g0, (H * 100) / W)
  const k = 100 / W
  const x = (px: number): number => (px / W) * o.w
  const b = (py: number): number => o.h - (H - py) * k * g.u
  const r: R = {
    p: (px, py) => [x(px), (py / H) * o.h],
    t: (px, py) => [x(px), py * k * g.u],
    bt: (px, py) => [x(px), b(py)],
    s: (px) => px * k,
    d: (px) => px * k * g.u,
    o: (a, dx, dy) => [a[0] + dx * k * g.u, a[1] + dy * k * g.u],
    b
  }
  return { g, r }
}

/** 参考图里的柠檬黄（取色 #FBF436 / #FFF33E 一档） */
const YEL = '#FDF238'
const RED = '#FC2A35'
/** 黑字 / 黑描边 */
const INK2 = '#141414'
const EDGE = '#151515'

/** 粗毛笔大字（参考图是笔画很肥的手写毛笔字：毛笔体 + 同色描边加粗；白字带落影） */
const BR = (size: number, color: string, x: Partial<TitleOpt> = {}): TitleOpt => ts.brush(size, color, { bold: 0.09, shadow: color === WHITE ? SH : undefined, ...x })
/** 细手写（钢笔 / 细笔刷） */
const HW = (size: number, color: string, x: Partial<TitleOpt> = {}): TitleOpt => ts.kai(size, color, { weight: 500, bold: 0.022, shadow: color === WHITE ? SH : undefined, ...x })
/** 粗黑体标签字（黄 / 粉 / 黑色块上的「核心观点」「三个步骤」这类：参考图是很肥的黑体） */
const HB = (size: number, color: string, x: Partial<TitleOpt> = {}): TitleOpt => ({ size, family: FONT.hei, weight: 900, color, shadow: color === WHITE ? SH : undefined, ...x })
/** 黑体（清单 / 胶囊 / 卡片里的字） */
const HEI = (size: number, color: string, weight = 700, x: Partial<TitleOpt> = {}): TitleOpt => ({ size, family: FONT.hei, weight, color, shadow: color === WHITE ? SH : undefined, ...x })

/** p 沿 deg 方向走 d 像素 */
const along = (p: Pt, d: number, deg: number): Pt => {
  const a = (deg * Math.PI) / 180
  return [p[0] + d * Math.cos(a), p[1] + d * Math.sin(a)]
}

/** 一行斜字：align left 时 p = 这一行左端（行中线上），center 时 p = 行中心 */
function row(g: G, s: string, p: Pt, o: TitleOpt, k: number, align: 'left' | 'center' = 'left'): Box {
  return title(g, s, p[0], p[1], { ...o, align }, k)
}

/** 一行字实际写出来的宽（像素，已按 maxW 收过字号） */
function rowW(g: G, s: string, o: TitleOpt): number {
  return textW(g, s, o, fitSize(g, s, o))
}

/** 「画面压暗」：这一款所有压暗 / 托底渐层的浓度倍数（0 = 不压暗） */
const shade = (o: O): number => pnum(o, 'shade', '画面压暗', 1, 0, 2, 0.01)

/** 以 p 为原点、转 deg 度画一块 */
function rotAt(g: G, p: Pt, deg: number, fn: () => void): void {
  const c = g.c
  c.save()
  c.translate(p[0], p[1])
  c.rotate((deg * Math.PI) / 180)
  fn()
  c.restore()
}

// ═══════════════════════════════════════════════════════════════════
// 小件
// ═══════════════════════════════════════════════════════════════════

/**
 * 干笔刷色块（参考图里标签 / 高亮底那种：上下沿基本平、两头毛糙）：p 中心，w / h 像素，rot 度，k 从左往右刷开。
 * 由九缕笔毛叠成，每缕两头各缩进（或多伸出一点）一段随机长度，上下几缕缩得多 → 两头收成参差的毛边；
 * rough = 两头参差的程度（按高算），tex = 笔毛里几道浅色细纹（'' 不画）
 */
function dry(g: G, p: Pt, w: number, h: number, rot: number, col: string, k: number, seed = 3, x: { lift?: boolean; tex?: string; rough?: number } = {}): void {
  if (k <= 0 || w <= 0 || h <= 0) return
  const c = g.c
  const n = 9
  const rough = x.rough ?? 1
  const kk = eo(clamp(k, 0, 1))
  const sh = h / n
  c.save()
  c.translate(p[0], p[1])
  c.rotate((rot * Math.PI) / 180)
  if (kk < 0.999) {
    c.beginPath()
    c.rect(-w / 2 - h, -h * 1.5, (w + h * 2) * kk, h * 3)
    c.clip()
  }
  c.beginPath()
  for (let i = 0; i < n; i += 1) {
    const e = Math.pow(Math.abs((i + 0.5) / n - 0.5) * 2, 2)
    const hh = sh * 1.5
    const y = -h / 2 + sh * (i + 0.5)
    const l = -w / 2 + h * rough * (-0.06 + 0.3 * hash(i, seed) + 0.3 * e)
    const rr = w / 2 - h * rough * (-0.06 + 0.3 * hash(i + 11, seed) + 0.3 * e)
    rrSub(c, l, y - hh / 2, Math.max(hh, rr - l), hh, hh / 2)
  }
  if (x.lift) softShadow(g, 0.24, 1.4, 0.4)
  fillIt(c, col)
  noShadow(c)
  const tex = x.tex ?? 'rgba(255,255,255,0.12)'
  if (tex) {
    c.beginPath()
    for (let j = 0; j < 3; j += 1) {
      const y = -h / 2 + h * (0.28 + j * 0.22) + (hash(j + 60, seed) - 0.5) * sh
      c.moveTo(-w / 2 + w * 0.08 * hash(j + 70, seed) + h * 0.3, y)
      c.lineTo(w / 2 - w * (0.1 + 0.3 * hash(j + 80, seed)), y)
    }
    strokeIt(c, tex, Math.max(1, sh * 0.25))
  }
  c.restore()
}

/** 闪光线（一簇放射的短笔画，里端尖、外端圆钝）：p = 放射中心，rays = [角度°, 里端, 外端, 粗]（像素），edge 描边 */
function flash(g: G, p: Pt, rays: Array<[number, number, number, number]>, col: string, k: number, edge = '', ew = 0): void {
  if (k <= 0) return
  const c = g.c
  rays.forEach(([deg, r0, r1, w], i) => {
    const kk = eo(sub(k, i * 0.18, i * 0.18 + 0.6))
    if (kk <= 0) return
    const a = (deg * Math.PI) / 180
    const cs = Math.cos(a)
    const sn = Math.sin(a)
    const re = r0 + (r1 - r0) * kk
    const x0 = p[0] + cs * r0
    const y0 = p[1] + sn * r0
    const x1 = p[0] + cs * re
    const y1 = p[1] + sn * re
    c.beginPath()
    c.moveTo(x0 - sn * w * 0.14, y0 + cs * w * 0.14)
    c.lineTo(x1 - sn * w * 0.5, y1 + cs * w * 0.5)
    c.arc(x1, y1, w / 2, a + Math.PI / 2, a - Math.PI / 2, true)
    c.lineTo(x0 + sn * w * 0.14, y0 - cs * w * 0.14)
    c.closePath()
    if (edge) strokeIt(c, edge, ew * 2)
    fillIt(c, col)
  })
}

/** 折线笔画（按 k 画出来），可带描边 */
function pen(g: G, pts: Pt[], col: string, w: number, k: number, edge = '', ew = 0): void {
  if (k <= 0) return
  const c = g.c
  if (edge) {
    trimPath(c, pts, k)
    strokeIt(c, edge, w + ew * 2)
  }
  trimPath(c, pts, k)
  strokeIt(c, col, w)
}

/** 两头尖的弧形笔画（月牙 / 强调弧）：p0 → 控制点 pc → p1，中间最粗 w 像素，可带描边 */
function crescent(g: G, p0: Pt, pc: Pt, p1: Pt, w: number, col: string, k: number, edge = '', ew = 0): void {
  if (k <= 0) return
  const c = g.c
  const N = 24
  const pts = quadPts(p0[0], p0[1], pc[0], pc[1], p1[0], p1[1], N)
  const m = Math.max(2, Math.round(N * clamp(k, 0, 1)))
  const top: Pt[] = []
  const bot: Pt[] = []
  for (let i = 0; i <= m; i += 1) {
    const a = pts[Math.min(N, i + 1)]
    const b = pts[Math.max(0, i - 1)]
    const L = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1
    const nx = -(a[1] - b[1]) / L
    const ny = (a[0] - b[0]) / L
    const hw = (w / 2) * (0.12 + 0.88 * Math.sin((Math.PI * i) / N))
    top.push([pts[i][0] + nx * hw, pts[i][1] + ny * hw])
    bot.push([pts[i][0] - nx * hw, pts[i][1] - ny * hw])
  }
  c.beginPath()
  top.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)))
  for (let i = bot.length - 1; i >= 0; i -= 1) c.lineTo(bot[i][0], bot[i][1])
  c.closePath()
  if (edge) strokeIt(c, edge, ew * 2)
  fillIt(c, col)
}

/** 手绘卷曲箭头（10）：过 pts 几个关键点的一笔顺滑曲线（中间打个圈），按 k 画出来，画完在终点加箭头。lw 像素 */
function curlArrow(g: G, key: Pt[], col: string, k: number, lw: number): void {
  if (k <= 0 || key.length < 2) return
  const c = g.c
  const pts: Pt[] = []
  for (let i = 0; i < key.length - 1; i += 1) {
    const p0 = key[Math.max(0, i - 1)]
    const p1 = key[i]
    const p2 = key[i + 1]
    const p3 = key[Math.min(key.length - 1, i + 2)]
    for (let j = 0; j < 8; j += 1) {
      const t = j / 8
      const t2 = t * t
      const t3 = t2 * t
      const f = (a: number, b: number, cc: number, d: number): number => 0.5 * (2 * b + (-a + cc) * t + (2 * a - 5 * b + 4 * cc - d) * t2 + (-a + 3 * b - 3 * cc + d) * t3)
      pts.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])])
    }
  }
  pts.push(key[key.length - 1])
  trimPath(c, pts, k)
  strokeIt(c, col, lw)
  if (k < 0.97) return
  const [ax, ay] = pts[pts.length - 1]
  const [bx, by] = pts[pts.length - 4]
  const a = Math.atan2(ay - by, ax - bx)
  const hl = lw * 3.6
  c.beginPath()
  c.moveTo(ax - Math.cos(a - 0.55) * hl, ay - Math.sin(a - 0.55) * hl)
  c.lineTo(ax, ay)
  c.lineTo(ax - Math.cos(a + 0.55) * hl, ay - Math.sin(a + 0.55) * hl)
  strokeIt(c, col, lw)
}

/** 一笔「Z 折」手写下划线（08 / 11 结语下面）：起笔 → 长笔终点 → 折回 → 再甩出去，w 单位（后两段变细） */
function zline(g: G, pts: Pt[], w: number, col: string, k: number): void {
  const cut = [0, 0.55, 0.8, 1]
  const wk = [1, 0.6, 0.5]
  for (let i = 0; i + 1 < pts.length && i < 3; i += 1) {
    swash(g, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], col, sub(k, cut[i], cut[i + 1]), w * wk[i], 0.1)
  }
}

/** 实心圆 + 白勾（勾的长笔甩出圆外，02 绿勾） */
function ckCircle(g: G, p: Pt, R: number, col: string, edge: string, k: number): void {
  if (k <= 0) return
  const c = g.c
  const s = eb(k)
  c.save()
  c.translate(p[0], p[1])
  c.scale(s, s)
  c.beginPath()
  c.arc(0, 0, R, 0, TAU)
  fillIt(c, col)
  strokeIt(c, edge, R * 0.14)
  const tick = (): void => {
    c.beginPath()
    c.moveTo(-R * 0.55, -R * 0.02)
    c.lineTo(-R * 0.12, R * 0.45)
    c.lineTo(R * 0.98, -R * 1.02)
  }
  tick()
  strokeIt(c, edge, R * 0.42)
  tick()
  strokeIt(c, WHITE, R * 0.27)
  c.restore()
}

/** 粗手绘勾（08 黄勾，黑描边）：p 中心，s 像素（高） */
function bigTick(g: G, p: Pt, s: number, col: string, k: number): void {
  pen(g, [[p[0] - s * 0.42, p[1] - s * 0.02], [p[0] - s * 0.12, p[1] + s * 0.42], [p[0] + s * 0.46, p[1] - s * 0.52]], col, s * 0.2, k, EDGE, s * 0.045)
}

/** 压扁的粗斜体数字（04 编号块里那种高窄数字）：x,y 中心，size 单位，sx 横向压缩 */
function num2(g: G, s: string, x: number, y: number, size: number, col: string, sx = 0.62): void {
  const c = g.c
  c.save()
  c.translate(x, y)
  c.scale(sx, 1)
  line(g, s, 0, 0, { size, family: FONT.black, weight: 900, color: col, italic: true })
  c.restore()
}

/** 彩色圆角编号块（04）：p 中心，w / h / rad 像素，rot 度 */
function badge(g: G, p: Pt, w: number, h: number, rad: number, rot: number, col: string, num: string, size: number, k: number): void {
  if (k <= 0) return
  const c = g.c
  const s = eb(k)
  c.save()
  c.translate(p[0], p[1])
  c.rotate((rot * Math.PI) / 180)
  c.scale(s, s)
  c.beginPath()
  rrSub(c, -w / 2, -h / 2, w, h, rad)
  softShadow(g, 0.16, 1, 0.3)
  fillIt(c, col)
  noShadow(c)
  num2(g, num, 0, h * 0.03, size, WHITE)
  c.restore()
}

/** 灯泡线稿（03 标签左端）：白泡黑线 + 黑边的 ray 色光芒，p 中心，R 像素，rot 度 */
function bulb(g: G, p: Pt, R: number, rot: number, ray: string, k: number): void {
  if (k <= 0) return
  const c = g.c
  const s = eb(k)
  c.save()
  c.translate(p[0], p[1])
  c.rotate((rot * Math.PI) / 180)
  c.scale(s, s)
  c.beginPath()
  for (let i = 0; i < 5; i += 1) {
    const a = -Math.PI / 2 + (i - 2) * 0.6
    c.moveTo(Math.cos(a) * R * 0.98, -R * 0.2 + Math.sin(a) * R * 0.98)
    c.lineTo(Math.cos(a) * R * 1.4, -R * 0.2 + Math.sin(a) * R * 1.4)
  }
  strokeIt(c, INK2, R * 0.3)
  strokeIt(c, ray, R * 0.17)
  c.beginPath()
  c.arc(0, -R * 0.2, R * 0.62, Math.PI * 0.8, Math.PI * 2.2)
  c.lineTo(R * 0.28, R * 0.55)
  c.lineTo(-R * 0.28, R * 0.55)
  c.closePath()
  fillIt(c, WHITE)
  strokeIt(c, INK2, R * 0.16)
  c.beginPath()
  c.moveTo(-R * 0.26, R * 0.76)
  c.lineTo(R * 0.26, R * 0.76)
  c.moveTo(-R * 0.16, R * 0.96)
  c.lineTo(R * 0.16, R * 0.96)
  strokeIt(c, INK2, R * 0.15)
  c.beginPath()
  c.arc(0, -R * 0.2, R * 0.36, Math.PI * 1.1, Math.PI * 1.5)
  strokeIt(c, INK2, R * 0.09)
  c.restore()
}

/** 实心盾牌（白）+ 里面一个勾（胶囊底色），06 */
function shieldSolid(c: CanvasRenderingContext2D, x: number, y: number, R: number, col: string, mark: string): void {
  c.save()
  c.translate(x, y)
  c.beginPath()
  c.moveTo(0, -R)
  c.quadraticCurveTo(R * 0.45, -R * 0.72, R * 0.88, -R * 0.7)
  c.quadraticCurveTo(R * 0.92, R * 0.42, 0, R)
  c.quadraticCurveTo(-R * 0.92, R * 0.42, -R * 0.88, -R * 0.7)
  c.quadraticCurveTo(-R * 0.45, -R * 0.72, 0, -R)
  c.closePath()
  fillIt(c, col)
  c.beginPath()
  c.moveTo(-R * 0.38, 0)
  c.lineTo(-R * 0.08, R * 0.3)
  c.lineTo(R * 0.42, -R * 0.3)
  strokeIt(c, mark, R * 0.2)
  c.restore()
}

/** 实心齿轮（中间挖孔），06 */
function gearSolid(c: CanvasRenderingContext2D, x: number, y: number, R: number, col: string): void {
  const n = 8
  const tw = 0.17
  const sl = 0.1
  const ri = R * 0.74
  c.save()
  c.translate(x, y)
  c.beginPath()
  for (let i = 0; i < n; i += 1) {
    const a = (i / n) * TAU
    const b = ((i + 1) / n) * TAU
    const pts: Pt[] = [
      [Math.cos(a - tw) * R, Math.sin(a - tw) * R],
      [Math.cos(a + tw) * R, Math.sin(a + tw) * R],
      [Math.cos(a + tw + sl) * ri, Math.sin(a + tw + sl) * ri],
      [Math.cos(b - tw - sl) * ri, Math.sin(b - tw - sl) * ri]
    ]
    pts.forEach(([px, py], j) => (i === 0 && j === 0 ? c.moveTo(px, py) : c.lineTo(px, py)))
  }
  c.closePath()
  c.moveTo(R * 0.34, 0)
  c.arc(0, 0, R * 0.34, 0, TAU, true)
  c.fillStyle = col
  c.fill('evenodd')
  c.restore()
}

/** 斜放的胶囊（弹出 + 淡入），inner 在胶囊自己的坐标里画（原点 = 胶囊中心） */
function pillAt(g: G, p: Pt, w: number, h: number, rot: number, col: string, k: number, lift: boolean, inner: () => void): void {
  if (k <= 0) return
  const c = g.c
  const s = 0.7 + 0.3 * eb(k)
  c.save()
  c.translate(p[0], p[1])
  c.rotate((rot * Math.PI) / 180)
  c.scale(s, s)
  c.globalAlpha *= clamp(k * 2, 0, 1)
  c.beginPath()
  rrSub(c, -w / 2, -h / 2, w, h, h / 2)
  if (lift) softShadow(g, 0.22, 1.6, 0.5)
  fillIt(c, col)
  noShadow(c)
  inner()
  c.restore()
}

/** 圆角矩形 + 右侧中间一个小尖角（对话框标签），原点在中心；尖角朝左时外面 scale(-1, 1) */
function tagShape(c: CanvasRenderingContext2D, w: number, h: number, rad: number, tail: number): void {
  const x0 = -w / 2
  const x1 = w / 2
  const y0 = -h / 2
  const y1 = h / 2
  const r = Math.min(rad, h * 0.3, w / 2)
  c.beginPath()
  c.moveTo(x0 + r, y0)
  c.lineTo(x1 - r, y0)
  c.arcTo(x1, y0, x1, y0 + r, r)
  c.lineTo(x1, -h * 0.17)
  c.lineTo(x1 + tail, 0)
  c.lineTo(x1, h * 0.17)
  c.lineTo(x1, y1 - r)
  c.arcTo(x1, y1, x1 - r, y1, r)
  c.lineTo(x0 + r, y1)
  c.arcTo(x0, y1, x0, y1 - r, r)
  c.lineTo(x0, y0 + r)
  c.arcTo(x0, y0, x0 + r, y0, r)
  c.closePath()
}

/** 对话框标签（09 使用前 / 使用后）：p 中心，side = 尖角在右（1）/ 左（-1），宽跟着字长 */
function talk(g: G, p: Pt, w: number, h: number, rad: number, side: 1 | -1, bg: string, edge: string, ew: number, text: string, o: TitleOpt, k: number): void {
  if (k <= 0) return
  const c = g.c
  const W = Math.max(w, textW(g, text, o) + h * 0.9)
  const s = 0.6 + 0.4 * eb(k)
  c.save()
  c.translate(p[0], p[1])
  c.scale(s, s)
  c.globalAlpha *= clamp(k * 2, 0, 1)
  c.save()
  c.scale(side, 1)
  tagShape(c, W, h, rad, h * 0.28)
  softShadow(g, 0.25, 1.2, 0.3)
  fillIt(c, bg)
  noShadow(c)
  if (edge) strokeIt(c, edge, ew)
  c.restore()
  line(g, text, 0, h * 0.02, { ...o, align: 'center', maxW: W - h * 0.5 })
  c.restore()
}

/** 实心编号圆（13）：p 中心，R 像素，上半一层淡白高光 */
function numDisc(g: G, p: Pt, R: number, col: string, s: string, size: number, k: number): void {
  if (k <= 0) return
  const c = g.c
  const sc = eb(k)
  c.save()
  c.translate(p[0], p[1])
  c.scale(sc, sc)
  c.beginPath()
  c.arc(0, 0, R, 0, TAU)
  softShadow(g, 0.16, 1, 0.3)
  fillIt(c, col)
  noShadow(c)
  const gr = c.createLinearGradient(0, -R, 0, R)
  gr.addColorStop(0, 'rgba(255,255,255,0.28)')
  gr.addColorStop(0.55, 'rgba(255,255,255,0)')
  c.beginPath()
  c.arc(0, 0, R, 0, TAU)
  fillIt(c, gr)
  line(g, s, 0, R * 0.04, { size, family: FONT.en, weight: 800, color: WHITE })
  c.restore()
}

/** 太阳涂鸦 + 中间一圈小漩涡（07） */
function sunSpiral(g: G, p: Pt, s: number, col: string, k: number): void {
  dSun(g, p[0], p[1], s, col, k)
  withK(g, sub(k, 0.3, 1), () => {
    const c = g.c
    const R = s * g.u * 0.3
    c.beginPath()
    for (let i = 0; i <= 30; i += 1) {
      const t = i / 30
      const a = -Math.PI / 2 + t * TAU * 1.1
      const rr = R * (0.15 + 0.85 * t)
      const x = p[0] + Math.cos(a) * rr * 0.9
      const y = p[1] + Math.sin(a) * rr
      if (i) c.lineTo(x, y)
      else c.moveTo(x, y)
    }
    strokeIt(c, col, s * g.u * 0.07)
  })
}

// ═══════════════════════════════════════════════════════════════════

// 01 重点技巧（554 × 754）：整屏口播 + 左上黄圈「重点!」（带一截小尾巴、黄字黑边）+ 右侧三道黄闪光；
// 底部白色粗毛笔「这3个技巧」（3 黄、放大）、黄色干笔块上黑字「让你快速提升」、黑色笔刷块白字「一定要记住」
pb({
  id: 'p16-key-tips',
  name: '重点技巧·黄色笔刷块',
  a: YEL,
  texts: [
    ['tag', '圈里的字', '重点!'],
    ['t1', '第一行（*字* 黄色放大）', '这*3*个技巧'],
    ['t2', '黄色笔刷块', '让你快速提升'],
    ['t3', '黑色标签', '一定要记住']
  ],
  cells: [host()],
  over: (o, t, g0) => {
    const { g, r } = setup(o, g0, 554, 754)
    scrim(o, 1, 0.5, 0.55 * shade(o))
    const c0 = r.t(148, 95)
    mod(o, 'ring', '「重点」圈', () => {
      const kr = ap(o, 0, 0.6)
      rotAt(g, c0, -15, () => {
        dRing(g, 0, 0, r.d(95), r.d(48), EDGE, kr, r.s(11.5), 4)
        dRing(g, 0, 0, r.d(95), r.d(48), o.a, kr, r.s(8), 4)
      })
      pen(g, [r.o(c0, 10, 48), r.o(c0, 4, 61), r.o(c0, 19, 66), r.o(c0, 29, 75)], o.a, r.d(6), ap(o, 0.45, 0.3), EDGE, r.d(2))
      row(g, t('tag'), r.o(c0, 0, 2), BR(r.s(62), o.a, { rot: -12, stroke: EDGE, strokeW: r.s(6), bold: 0.05, shadow: undefined, maxW: r.d(165) }), ap(o, 0.2, 0.5), 'center')
    })
    mod(o, 'flash', '闪光线', () =>
      flash(g, r.p(445, 305), [[-73, r.d(37), r.d(94), r.d(10)], [-45, r.d(35), r.d(85), r.d(10)], [-15, r.d(36), r.d(67), r.d(9)]], o.a, ap(o, 0.6, 0.5), EDGE, r.d(2.5))
    )
    const B = r.bt(276, 578)
    mod(o, 't2', '黄色笔刷块', () => {
      const o2 = BR(r.s(70), pcol(o, 't2Ink', '字色', INK2), { rot: -8.2, bold: 0.075, maxW: r.d(520) })
      dry(g, B, Math.max(r.d(540), rowW(g, t('t2'), o2) + r.d(90)), r.d(98), -9, o.a, ap(o, 0.35, 0.45), 3)
      row(g, t('t2'), r.o(B, 6, 2), o2, ap(o, 0.5, 0.6), 'center')
    })
    mod(o, 't1', '第一行', () =>
      row(g, t('t1'), r.o(B, -181, -79), BR(r.s(73), pcol(o, 't1Ink', '字色', WHITE), { rot: -5.3, accent: o.a, hiK: 1.6, bold: 0.1, maxW: r.d(460) }), ap(o, 0.1, 0.6))
    )
    mod(o, 't3', '黑色标签', () => {
      const o3 = HEI(r.s(36.6), pcol(o, 't3Ink', '字色', WHITE), 800, { rot: -3, maxW: r.d(330) })
      dry(g, r.o(B, 4, 92), Math.max(r.d(295), rowW(g, t('t3'), o3) + r.d(100)), r.d(80), -3, rgba(pcol(o, 't3Bg', '底色', '#121212'), 0.92), ap(o, 0.8, 0.4), 6)
      row(g, t('t3'), r.o(B, 7, 89), o3, ap(o, 0.95, 0.5), 'center')
    })
  }
})

// 02 关键点·一定要看（556 × 754）：整屏风景 + 左上红色干笔标签白字「关键点」+ 白色特大毛笔「一定要看!」+ 红笔刷下划线；
// 底部三条深色半透明笔刷条，左端绿色实心圆勾 + 白字
pb({
  id: 'p16-must-see',
  name: '一定要看·绿勾三条',
  a: RED,
  b: '#5FCB4B',
  texts: [
    ['tag', '红色标签', '关键点'],
    ['t', '大字', '一定要看!'],
    ['list', '清单（/分隔）', '选对方向/掌握方法/少走弯路']
  ],
  cells: [host()],
  over: (o, t, g0) => {
    const { g, r } = setup(o, g0, 556, 754)
    const sh = shade(o)
    scrim(o, 0, 0.42, 0.3 * sh)
    scrim(o, 1, 0.55, 0.4 * sh)
    const T = r.t(162, 168)
    mod(o, 'tag', '红色标签', () => {
      const ot = BR(r.s(53), pcol(o, 'tagInk', '字色', WHITE), { rot: -9, maxW: r.d(280) })
      dry(g, T, Math.max(r.d(250), rowW(g, t('tag'), ot) + r.d(80)), r.d(86), -9, o.a, ap(o, 0, 0.4), 2, { lift: true })
      row(g, t('tag'), r.o(T, 0, 2), ot, ap(o, 0.15, 0.4), 'center')
    })
    mod(o, 't', '大字 + 下划线', () => {
      row(g, t('t'), r.o(T, -112, 147), BR(r.s(110), pcol(o, 'tInk', '字色', WHITE), { rot: -8, maxW: r.d(500) }), ap(o, 0.3, 0.7))
      swash(g, ...r.o(T, -87, 247), ...r.o(T, 368, 164), o.a, ap(o, 0.95, 0.45), r.s(26), 0.25)
    })
    mod(o, 'list', '绿勾清单', () => {
      const items = listOf(t('list')).slice(0, 4)
      const gap = pnum(o, 'listGap', '行距', 75, 50, 130, 1)
      const C = r.bt(115, 622 - (items.length - 1) * gap)
      const bar = pcol(o, 'listBg', '条底色', '#081E3E')
      items.forEach((s, i) => {
        const k = ap(o, 0.6 + i * 0.15, 0.5)
        const c = r.o(C, 0, i * gap)
        const ox = HEI(r.s(40), WHITE, 700, { rot: -3, maxW: r.d(290) })
        const L = Math.max(r.d(330 - i * 7), r.d(80 + 46) + rowW(g, s, ox))
        dry(g, along(r.o(c, -28, -5), L / 2, -2.5), L, r.d(56), -2.5, rgba(bar, 0.86), k, 4 + i * 3, { rough: 0.5, tex: '' })
        ckCircle(g, c, r.d(26), o.b, '#0B2140', sub(k, 0.1, 1))
        row(g, s, r.o(c, 52, -6), ox, sub(k, 0.2, 1))
      })
    })
  }
})

// 03 核心观点（554 × 754）：整屏书桌（压暗一点）+ 一张微斜白色圆角卡三行黑字，最后一行下面黄色马克笔；
// 卡的左上角压一块黄色干笔标签：灯泡线稿 + 黑字「核心观点」
pb({
  id: 'p16-core-view',
  name: '核心观点·白卡金句',
  a: YEL,
  texts: [
    ['tag', '标签', '核心观点'],
    ['q', '金句（/分隔三行，最后一行黄色高亮）', '真正的高效/不是更努力/而是更聪明地做事']
  ],
  cells: [host()],
  over: (o, t, g0) => {
    const { g, r } = setup(o, g0, 554, 754)
    dim(o, 0.15 * shade(o))
    const C = r.p(289, 418)
    mod(o, 'card', '白卡金句', () => {
      const bg = pcol(o, 'cardBg', '卡片颜色', WHITE)
      const ink = pcol(o, 'qInk', '字色', INK2)
      withK(g, ap(o, 0, 0.5), () =>
        rotAt(g, C, -3.3, () => {
          g.c.beginPath()
          rrSub(g.c, -r.d(223), -r.d(156.5), r.d(446), r.d(313), r.d(35))
          softShadow(g, 0.3, 2.6, 0.8)
          fillIt(g.c, bg)
          noShadow(g.c)
        })
      )
      const rows = listOf(t('q')).slice(0, 3)
      const n = rows.length
      rows.forEach((s, i) => {
        const last = i === n - 1
        const p = r.o(C, -179, last ? 67 : 67 - 78 - (n - 2 - i) * 67)
        const os = HEI(r.s(last ? 47 : 43), ink, last ? 800 : 700, { rot: last ? -3 : -1.5 + i * 0.5, maxW: r.d(395) })
        if (last) swash2(g, r.o(p, 0, 40), r.o(along(p, rowW(g, s, os), -3), 12, 1), o.a, ap(o, 0.8 + i * 0.2, 0.45), r.s(12), r.s(17), 0.2)
        row(g, s, p, os, ap(o, 0.35 + i * 0.2, 0.5))
      })
    })
    mod(o, 'tag', '标签（灯泡）', () => {
      const ot = HB(r.s(61), pcol(o, 'tagInk', '字色', INK2), { rot: -11, maxW: r.d(330) })
      const L = Math.max(r.d(370), r.d(155) + rowW(g, t('tag'), ot))
      dry(g, along(r.o(C, -239.5, -199.5), L / 2, -9.5), L, r.d(108), -9.5, o.a, ap(o, 0.15, 0.45), 5)
      bulb(g, r.o(C, -187, -224), r.d(40), -14, o.a, ap(o, 0.3, 0.5))
      row(g, t('tag'), r.o(C, -135, -219), ot, ap(o, 0.3, 0.5))
    })
  }
})

// 04 三个步骤（556 × 754）：整屏日落 + 黑色干笔块白字「三个步骤」；三条白色干笔条（略斜、左右错开），
// 左端彩色圆角编号块 01 粉 / 02 蓝 / 03 绿 + 黑字（第三条字是绿色），右边两道白色弯箭头把三步连起来
const STEP4 = ['#FC5492', '#2492FD', '#72D172']
pb({
  id: 'p16-three-steps',
  name: '三个步骤·彩色编号',
  a: '#2C7A34',
  texts: [
    ['tag', '黑色标签', '三个步骤'],
    ['list', '步骤（/分隔，最多三步）', '先分析问题/找到方法/立即行动']
  ],
  cells: [host()],
  over: (o, t, g0) => {
    const { g, r } = setup(o, g0, 556, 754)
    scrim(o, 0, 0.35, 0.3 * shade(o))
    const T = r.t(229, 163)
    mod(o, 'tag', '黑色标签', () => {
      const ot = HB(r.s(65), pcol(o, 'tagInk', '字色', WHITE), { rot: -10, maxW: r.d(330) })
      dry(g, T, Math.max(r.d(365), rowW(g, t('tag'), ot) + r.d(90)), r.d(106), -9, pcol(o, 'tagBg', '底色', '#121212'), ap(o, 0, 0.45), 7)
      row(g, t('tag'), r.o(T, -2, -2), ot, ap(o, 0.15, 0.5), 'center')
    })
    mod(o, 'list', '三个步骤', () => {
      const S = r.bt(156, 342)
      const BY = [0, 144, 283]
      const MIN = [383, 365, 360]
      // 编号块三个颜色（参考图 01 粉 / 02 蓝 / 03 绿）
      const cols = STEP4.map((c, i) => pcol(o, `step${i + 1}`, `编号 ${i + 1} 颜色`, c))
      // 箭头两端挂在上下两条的右端：[起点 dx, dy, 终点 dx, dy]（参考像素）
      const ARR: Array<[number, number, number, number]> = [
        [17, -3, 24, -32],
        [22, 3, 21, -15]
      ]
      const ends: Pt[] = []
      listOf(t('list'))
        .slice(0, 3)
        .forEach((s, i) => {
          const k = ap(o, 0.45 + i * 0.22, 0.5)
          const b = r.o(S, 0, BY[i])
          const ox = HEI(r.s(43), i === 2 ? o.a : INK2, 900, { rot: -6, maxW: r.d(260) })
          const L = Math.max(r.d(MIN[i]), r.d(134 + 45) + rowW(g, s, ox))
          const left = r.o(b, -65, 4)
          ends.push(along(left, L, -6.5))
          dry(g, along(left, L / 2, -6.5), L, r.d(85), -6.5, '#FBFBFB', k, 9 + i * 4, { rough: 0.55, lift: true, tex: 'rgba(0,0,0,0.04)' })
          badge(g, b, r.d(98), r.d(80), r.d(20), -6, cols[i], String(i + 1).padStart(2, '0'), r.s(62), sub(k, 0.15, 1))
          row(g, s, r.o(b, 69, -12), ox, sub(k, 0.25, 1))
        })
      ends.slice(1).forEach((e, i) => {
        const [ax, ay, bx, by] = ARR[i]
        dArrow(g, ...r.o(ends[i], ax, ay), ...r.o(e, bx, by), WHITE, ap(o, 1.1 + i * 0.25, 0.4), -0.55, r.s(3.5))
      })
    })
  }
})

// 05 好吃的关键（554 × 634）：整屏美食 + 三行粗毛笔「好吃的关键」（白）/「在于」（黄、特大）/「这个酱料!」（黑字压黄色干笔块）+ 白色小闪光
pb({
  id: 'p16-tasty-key',
  name: '好吃的关键·黄字笔刷',
  a: YEL,
  texts: [
    ['t1', '第一行', '好吃的关键'],
    ['t2', '黄色大字', '在于'],
    ['t3', '黄色笔刷块', '这个酱料!']
  ],
  cells: [host()],
  over: (o, t, g0) => {
    const { g, r } = setup(o, g0, 554, 634)
    scrim(o, 0, 0.75, 0.45 * shade(o))
    // 整组（三行）锚在组中线（参考 y 305），组内按单位排；A = 黄色笔刷块中心
    const A = r.o(r.p(272, 305), 0, 125)
    mod(o, 't1', '第一行', () => row(g, t('t1'), r.o(A, -210, -241), BR(r.s(87), pcol(o, 't1Ink', '字色', WHITE), { rot: -9.2, maxW: r.d(470) }), ap(o, 0.05, 0.6)))
    mod(o, 't2', '黄色大字', () => row(g, t('t2'), r.o(A, -217, -112), BR(r.s(162), o.a, { rot: -11, shadow: SH, maxW: r.d(480) }), ap(o, 0.3, 0.5)))
    const o3 = BR(r.s(72), INK2, { rot: -11, bold: 0.075, maxW: r.d(380) })
    const L = Math.max(r.d(420), rowW(g, t('t3'), o3) + r.d(80))
    mod(o, 't3', '黄色笔刷块', () => {
      dry(g, A, L, r.d(94), -11, o.a, ap(o, 0.55, 0.45), 8)
      row(g, t('t3'), r.o(A, -2, 1), { ...o3, color: pcol(o, 't3Ink', '字色', INK2) }, ap(o, 0.7, 0.5), 'center')
    })
    mod(o, 'flash', '闪光线', () =>
      flash(g, r.o(along(A, L / 2, -11), -3, 21), [[-55, r.d(22), r.d(42), r.d(5)], [0, r.d(22), r.d(45), r.d(5)], [40, r.d(22), r.d(42), r.d(5)]], pcol(o, 'flashCol', '颜色', WHITE), ap(o, 1.1, 0.4))
    )
  }
})

// 06 卖点胶囊（556 × 634）：整屏口播 + 右侧三颗彩色胶囊（红 盾牌 / 蓝 齿轮 / 绿 点赞，白字白图标，竖排略错开）；
// 底部白色干笔块上黑色手写「这款真的值得入手!」+ 黑色双笔下划线
const PILL6 = ['#FD4C61', '#2A91FD', '#6BCB6C']
pb({
  id: 'p16-sell-pills',
  name: '卖点胶囊·值得入手',
  texts: [
    ['list', '卖点（/分隔）', '安全性高/操作简单/性价比高'],
    ['end', '底部手写', '这款真的值得入手!']
  ],
  cells: [host()],
  over: (o, t, g0) => {
    const { g, r } = setup(o, g0, 556, 634)
    const sh = shade(o)
    scrimX(o, 1, 0.45, 0.3 * sh)
    scrim(o, 1, 0.7, 0.35 * sh)
    const Pc = r.p(394, 284)
    const OFF: Pt[] = [
      [-7, -101],
      [0, 0],
      [6, 101]
    ]
    mod(o, 'list', '卖点胶囊', () => {
      const cols = PILL6.map((c, i) => pcol(o, `pill${i + 1}`, `胶囊 ${i + 1} 颜色`, c))
      const gap = pnum(o, 'pillGap', '间距', 1, 0.6, 1.8, 0.01)
      listOf(t('list'))
        .slice(0, 3)
        .forEach((s, i) => {
          pillAt(g, r.o(Pc, OFF[i][0], OFF[i][1] * gap), r.d(270), r.d(77), -5.4, cols[i], ap(o, 0.1 + i * 0.18, 0.5), true, () => {
            const ix = -r.d(90)
            if (i === 0) shieldSolid(g.c, ix, 0, r.d(24), WHITE, cols[0])
            else if (i === 1) gearSolid(g.c, ix, 0, r.d(23), WHITE)
            else solid(g, 'thumb', ix, 0, r.s(23), WHITE)
            line(g, s, -r.d(39), r.d(1), { ...HEI(r.s(34), WHITE, 800, { shadow: undefined }), align: 'left', maxW: r.d(172) })
          })
        })
    })
    mod(o, 'end', '底部手写', () => {
      const E = r.bt(357, 520)
      const ink = pcol(o, 'endInk', '字色', INK2)
      const oe = BR(r.s(40), ink, { rot: -6.3, bold: 0.035, maxW: r.d(420) })
      dry(g, E, Math.max(r.d(360), rowW(g, t('end'), oe) + r.d(40)), r.d(83), -6.5, pcol(o, 'endBg', '底色', '#FAFAFA'), ap(o, 0.7, 0.45), 11, { rough: 0.8, lift: true, tex: 'rgba(0,0,0,0.04)' })
      row(g, t('end'), r.o(E, -13, 0), oe, ap(o, 0.85, 0.6), 'center')
      swash(g, ...r.o(E, -139, 56), ...r.o(E, 93, 22), ink, ap(o, 1.3, 0.35), r.s(10), 0.15)
      swash(g, ...r.o(E, -29, 56), ...r.o(E, 73, 46), ink, ap(o, 1.45, 0.3), r.s(6), 0.1)
    })
  }
})

// 07 最美的风景（554 × 634）：整屏湖山 + 白色毛笔两行「最美的风景 / 在路上」+ 黄色太阳涂鸦 + 黄色笔刷下划线（尾巴折回一笔）；
// 下面定位图标 + 白字「西藏 · 纳木错」
pb({
  id: 'p16-best-view',
  name: '最美的风景·定位小字',
  a: YEL,
  texts: [
    ['t1', '第一行', '最美的风景'],
    ['t2', '第二行', '在路上'],
    ['pin', '定位', '西藏 · 纳木错']
  ],
  cells: [host()],
  over: (o, t, g0) => {
    const { g, r } = setup(o, g0, 554, 634)
    const sh = shade(o)
    scrim(o, 0, 0.5, 0.25 * sh)
    scrim(o, 1, 0.65, 0.3 * sh)
    const T = r.t(52, 212)
    mod(o, 'title', '两行标题 + 下划线', () => {
      const ink = pcol(o, 'tInk', '字色', WHITE)
      row(g, t('t1'), T, BR(r.s(90), ink, { rot: -8, bold: 0.05, maxW: r.d(470) }), ap(o, 0.05, 0.7))
      row(g, t('t2'), r.o(T, 83, 96), BR(r.s(97), ink, { rot: -9, bold: 0.05, maxW: r.d(380) }), ap(o, 0.35, 0.6))
      const s1 = r.o(T, 373, 110)
      swash(g, ...r.o(T, 73, 183), ...s1, o.a, ap(o, 0.9, 0.45), r.s(12), 0.3)
      swashTail(g, s1, -13.7, o.a, ap(o, 1.3, 0.25), r.s(95), r.s(11), r.s(5))
    })
    mod(o, 'sun', '太阳涂鸦', () => sunSpiral(g, r.o(T, 428, 40), r.s(45), o.a, ap(o, 0.7, 0.5)))
    mod(o, 'pin', '定位', () => {
      const L = r.bt(153, 483)
      const kp = ap(o, 1.1, 0.5)
      const ink = pcol(o, 'pinInk', '颜色', WHITE)
      pinMark(g, L[0], L[1], r.s(22), ink, kp)
      withK(g, kp, () => {
        g.c.beginPath()
        g.c.ellipse(L[0], L[1] + r.d(25), r.d(16), r.d(5.5), 0, 0, TAU)
        strokeIt(g.c, ink, r.d(3))
      })
      row(g, t('pin'), r.o(L, 46, 7), HEI(r.s(30), ink, 600, { maxW: r.d(340) }), ap(o, 1.2, 0.5))
    })
  }
})

// 08 实测结果（556 × 634）：整屏相机（暗）+ 黄色干笔块黑字「实测结果」；三行黄色粗勾 + 白字（整行斜 -12°）；
// 底部白色细手写「值得推荐!」+ 白色 Z 折下划线
pb({
  id: 'p16-test-result',
  name: '实测结果·黄勾清单',
  a: YEL,
  texts: [
    ['tag', '黄色标签', '实测结果'],
    ['list', '清单（/分隔）', '画质清晰/色彩真实/防抖优秀'],
    ['end', '底部手写', '值得推荐!']
  ],
  cells: [host()],
  over: (o, t, g0) => {
    const { g, r } = setup(o, g0, 556, 634)
    scrimX(o, 0, 0.65, 0.45 * shade(o))
    const T = r.t(205, 145)
    mod(o, 'tag', '黄色标签', () => {
      const ot = HB(r.s(59), pcol(o, 'tagInk', '字色', INK2), { rot: -9.6, maxW: r.d(300) })
      dry(g, T, Math.max(r.d(320), rowW(g, t('tag'), ot) + r.d(70)), r.d(92), -7.5, o.a, ap(o, 0, 0.45), 12)
      row(g, t('tag'), r.o(T, -5, -3), ot, ap(o, 0.15, 0.5), 'center')
    })
    mod(o, 'list', '黄勾清单', () => {
      const gap = pnum(o, 'listGap', '行距', 78.5, 55, 130, 0.5)
      const ink = pcol(o, 'listInk', '字色', WHITE)
      listOf(t('list'))
        .slice(0, 4)
        .forEach((s, i) => {
          const k = ap(o, 0.45 + i * 0.18, 0.5)
          bigTick(g, r.o(T, -124, 140 + i * gap), r.d(45), o.a, k)
          row(g, s, r.o(T, -70, 136 + i * gap), HEI(r.s(40), ink, 800, { rot: -12, maxW: r.d(280) }), sub(k, 0.2, 1))
        })
    })
    mod(o, 'end', '底部手写', () => {
      const E = r.bt(212, 528)
      const ink = pcol(o, 'endInk', '字色', WHITE)
      row(g, t('end'), E, HW(r.s(48), ink, { rot: -12, maxW: r.d(300) }), ap(o, 1.1, 0.6))
      zline(g, [r.o(E, -20, 56), r.o(E, 158, 2), r.o(E, 120, 24), r.o(E, 215, -9)], r.s(6.5), ink, ap(o, 1.5, 0.5))
    })
  }
})

// 09 前后对比（554 × 620）：左右两格（中间一道白竖线）+ 顶部白色干笔块深蓝字「前后对比」+ 小黄闪光；
// 左下黑色对话框标签白字「使用前」（白边、尖角朝右），右下黄色对话框标签黑字「使用后」（尖角朝左）
pb({
  id: 'p16-before-after',
  name: '前后对比·左右两格',
  anim: 'slide',
  a: YEL,
  b: '#1B2A4A',
  texts: [
    ['tag', '标题', '前后对比'],
    ['l', '左边标签', '使用前'],
    ['rt', '右边标签', '使用后']
  ],
  cells: [cell(0, 0, 287 / 554, 1, { anim: 'none' }), cell(287 / 554, 0, 267 / 554, 1)],
  over: (o, t, g0) => {
    const { g, r } = setup(o, g0, 554, 620)
    const sh = shade(o)
    scrim(o, 0, 0.35, 0.25 * sh)
    scrim(o, 1, 0.7, 0.35 * sh)
    const q0 = cc(o, 0)
    const q1 = cc(o, 1)
    const xm = (q0.r + q1.x) / 2
    mod(o, 'line', '中间白线', () =>
      withK(g, ap(o, 0, 0.5), () => {
        g.c.fillStyle = rgba(pcol(o, 'lineCol', '颜色', WHITE), 0.92)
        const w = pnum(o, 'lineW', '粗细', 4, 0, 16, 0.5)
        g.c.fillRect(xm - r.d(w / 2), 0, r.d(w), o.h)
      })
    )
    const T: Pt = [xm + r.d(3), r.t(0, 128)[1]]
    mod(o, 'tag', '标题', () => {
      const ot = BR(r.s(77), o.b, { rot: -9.3, bold: 0.06, maxW: r.d(360) })
      dry(g, T, Math.max(r.d(400), rowW(g, t('tag'), ot) + r.d(90)), r.d(87), -9.5, pcol(o, 'tagBg', '底色', '#FAFAFA'), ap(o, 0.15, 0.45), 13, { lift: true, tex: 'rgba(0,0,0,0.04)' })
      row(g, t('tag'), r.o(T, -7, 2), ot, ap(o, 0.3, 0.5), 'center')
      flash(g, r.o(T, 182, 34), [[-80, r.d(6), r.d(18), r.d(3.5)], [-35, r.d(6), r.d(18), r.d(3.5)], [10, r.d(6), r.d(16), r.d(3.5)]], o.a, ap(o, 0.8, 0.4))
    })
    const y = r.b(492)
    mod(o, 'l', '左边标签', () =>
      talk(g, [q0.cx - r.d(11), y], r.d(145), r.d(57), r.d(12), 1, rgba(pcol(o, 'lBg', '底色', '#161618'), 0.9), 'rgba(255,255,255,0.85)', r.d(2.5), t('l'), HEI(r.s(28), pcol(o, 'lInk', '字色', WHITE), 800, { shadow: undefined }), ap(o, 0.6, 0.45))
    )
    mod(o, 'rt', '右边标签', () =>
      talk(g, [q1.cx + r.d(17), y], r.d(147), r.d(60), r.d(12), -1, o.a, '', 0, t('rt'), HEI(r.s(31), pcol(o, 'rtInk', '字色', INK2), 900), ap(o, 0.75, 0.45))
    )
  }
})

// 10 你知道吗（556 × 620）：整屏咖啡桌（暗）+ 白色特大毛笔「你知道吗?」+ 黄色笔刷下划线；
// 一张斜放的白色干笔纸卡两行黑字「这个小细节 / 能带来 大改变」（「大改变」更大更粗、垫黄色马克笔）+ 黄色小闪光 + 黄色卷曲箭头
pb({
  id: 'p16-did-you-know',
  name: '你知道吗·撕边纸卡',
  a: YEL,
  texts: [
    ['t', '大字', '你知道吗?'],
    ['l1', '纸卡第一行', '这个小细节'],
    ['l2', '纸卡第二行', '能带来'],
    ['hi', '高亮大字', '大改变']
  ],
  cells: [host()],
  over: (o, t, g0) => {
    const { g, r } = setup(o, g0, 556, 620)
    scrim(o, 0, 0.45, 0.4 * shade(o))
    const T = r.t(50, 186)
    mod(o, 't', '大字 + 下划线', () => {
      row(g, t('t'), T, BR(r.s(104), pcol(o, 'tInk', '字色', WHITE), { rot: -9, maxW: r.d(480) }), ap(o, 0.05, 0.7))
      swash(g, ...r.o(T, 15, 79), ...r.o(T, 440, 0), o.a, ap(o, 0.7, 0.45), r.s(20), 0.25)
    })
    const P0 = r.bt(259, 390)
    mod(o, 'card', '纸卡', () => {
      const ink = pcol(o, 'cardInk', '字色', INK2)
      dry(g, P0, r.d(445), r.d(180), -6.3, pcol(o, 'cardBg', '纸卡颜色', '#FDFDFD'), ap(o, 0.5, 0.5), 14, { rough: 0.4, lift: true, tex: 'rgba(0,0,0,0.035)' })
      flash(g, r.o(P0, 205, -90), [[-82, r.d(14), r.d(36), r.d(5)], [-48, r.d(14), r.d(36), r.d(5)], [-14, r.d(14), r.d(32), r.d(5)]], o.a, ap(o, 1.2, 0.4))
      row(g, t('l1'), r.o(P0, -183, -15), HEI(r.s(53), ink, 600, { rot: -6.7, maxW: r.d(370) }), ap(o, 0.7, 0.5))
      const p2 = r.o(P0, -180, 55)
      const o2 = HEI(r.s(54), ink, 600, { rot: -6, maxW: r.d(180) })
      row(g, t('l2'), p2, o2, ap(o, 0.85, 0.4))
      const oh = HEI(r.s(66), ink, 900, { rot: -6.5, maxW: r.d(240) })
      const ph = r.o(along(p2, rowW(g, t('l2'), o2) + r.d(13), -6), 0, -3)
      const wh = rowW(g, t('hi'), oh)
      dry(g, along(ph, wh / 2, -6.5), wh + r.d(42), r.d(82), -6.5, o.a, ap(o, 1.0, 0.35), 15, { rough: 0.5 })
      row(g, t('hi'), ph, oh, ap(o, 1.1, 0.4))
    })
    mod(o, 'arrow', '卷曲箭头', () => {
      const CURL: Pt[] = [[72, 162], [122, 157], [151, 136], [156, 108], [144, 96], [134, 109], [145, 122], [170, 108], [195, 76]]
      curlArrow(g, CURL.map(([dx, dy]) => r.o(P0, dx, dy)), o.a, ap(o, 1.4, 0.6), r.d(7.5))
    })
  }
})

// 11 强烈推荐（554 × 620）：整屏手机产品图（浅色）+ 粉色干笔块黑字「强烈推荐」+ 右上黑色闪光线；
// 右侧三颗白色胶囊（线稿图标 叶子 / 芯片 / 电池 + 黑字）；底部白色细手写「性价比超高!」+ Z 折下划线
const ICO11: Ico[] = ['leaf', 'chip', 'battery']
pb({
  id: 'p16-strong-pick',
  name: '强烈推荐·白色卖点胶囊',
  a: '#FC8DB9',
  texts: [
    ['tag', '粉色标签', '强烈推荐'],
    ['list', '卖点（/分隔）', '轻薄机身/高性能芯片/超长续航'],
    ['end', '底部手写', '性价比超高!']
  ],
  cells: [host()],
  over: (o, t, g0) => {
    const { g, r } = setup(o, g0, 554, 620)
    scrim(o, 1, 0.7, 0.35 * shade(o))
    const T = r.t(195, 122)
    mod(o, 'tag', '粉色标签', () => {
      const ot = HB(r.s(60), pcol(o, 'tagInk', '字色', INK2), { rot: -12, maxW: r.d(290) })
      const L = Math.max(r.d(310), rowW(g, t('tag'), ot) + r.d(70))
      dry(g, T, L, r.d(90), -11, o.a, ap(o, 0, 0.45), 16)
      row(g, t('tag'), r.o(T, -2, -2), ot, ap(o, 0.15, 0.5), 'center')
      flash(g, r.o(along(T, L / 2, -11), -5, -3), [[-108, r.d(16), r.d(50), r.d(3.5)], [-72, r.d(16), r.d(46), r.d(3.5)], [-14, r.d(18), r.d(50), r.d(3.5)]], INK2, ap(o, 0.5, 0.4))
    })
    const Pc = r.p(388, 312)
    mod(o, 'list', '卖点胶囊', () => {
      const bg = pcol(o, 'pillBg', '胶囊颜色', WHITE)
      const ink = pcol(o, 'pillInk', '字色', INK2)
      const gap = pnum(o, 'pillGap', '行距', 96, 70, 160, 1)
      listOf(t('list'))
        .slice(0, 3)
        .forEach((s, i) => {
          const ox = HEI(r.s(30), ink, 500, { maxW: r.d(220) })
          const w = r.d(91 + 37) + rowW(g, s, ox)
          const left = r.o(Pc, i === 1 ? -138 : -141, (i - 1) * gap)
          pillAt(g, along(left, w / 2, -2.5), w, r.d(80), -2.5, bg, ap(o, 0.35 + i * 0.18, 0.5), true, () => {
            const ix = -w / 2 + r.d(46)
            if (ICO11[i] === 'battery') {
              g.c.save()
              g.c.translate(ix, 0)
              g.c.rotate(-Math.PI / 2)
              ico(g, 'battery', r.d(3), 0, r.s(25), ink, r.s(3.5))
              g.c.restore()
            } else ico(g, ICO11[i], ix, 0, r.s(20), ink, r.s(3.5))
            line(g, s, -w / 2 + r.d(91), r.d(1), { ...ox, align: 'left' })
          })
        })
    })
    mod(o, 'end', '底部手写', () => {
      const E = r.bt(170, 546)
      const ink = pcol(o, 'endInk', '字色', WHITE)
      row(g, t('end'), E, HW(r.s(48), ink, { rot: -9.4, maxW: r.d(300) }), ap(o, 1.0, 0.6))
      zline(g, [r.o(E, 17, 34), r.o(E, 273, -24), r.o(E, 193, 1), r.o(E, 233, -11)], r.s(4), ink, ap(o, 1.4, 0.5))
    })
  }
})

// 12 引言·作者（556 × 620）：整屏夜景（虚化）+ 白色大引号 + 两行白色粗黑体（第二行更大）+ 黄色笔刷下划线（尾巴折回）；
// 左下圆形占位头像 + 「@小鹿 / 生活博主」
pb({
  id: 'p16-quote-author',
  name: '诗和远方·引言作者',
  a: YEL,
  texts: [
    ['l1', '第一行', '生活不只是眼前的苟且'],
    ['l2', '第二行（大字）', '还有诗和远方'],
    ['name', '名字', '@小鹿'],
    ['sub', '身份', '生活博主']
  ],
  cells: [host()],
  over: (o, t, g0) => {
    const { g, r } = setup(o, g0, 556, 620)
    dim(o, 0.2 * shade(o))
    const Q = r.p(62, 270)
    mod(o, 'quote', '引言（引号 + 两行）', () => {
      const ink = pcol(o, 'qInk', '字色', WHITE)
      quote(g, ...r.o(Q, 9, -80), r.s(35), ink, true, ap(o, 0, 0.4))
      row(g, t('l1'), Q, HEI(r.s(43.5), ink, 800, { rot: -8.3, maxW: r.d(450) }), ap(o, 0.15, 0.7))
      row(g, t('l2'), r.o(Q, 18, 83), HEI(r.s(64), ink, 900, { rot: -10, maxW: r.d(410) }), ap(o, 0.45, 0.6))
      const s1 = r.o(Q, 425, 72)
      swash(g, ...r.o(Q, 53, 157), ...s1, o.a, ap(o, 0.9, 0.45), r.s(15), 0.3)
      swashTail(g, s1, -12.9, o.a, ap(o, 1.3, 0.25), r.s(97), r.s(9), r.s(5.5))
    })
    mod(o, 'author', '作者', () => {
      const A = r.bt(108, 525)
      const ka = ap(o, 1.1, 0.5)
      const ink = pcol(o, 'authorInk', '字色', WHITE)
      withK(g, ka, () => avatar(g, A[0], A[1], r.s(42), undefined, undefined, WHITE, r.s(3)))
      row(g, t('name'), r.o(A, 72, -15), HEI(r.s(26), ink, 500, { maxW: r.d(300) }), sub(ka, 0.2, 1))
      row(g, t('sub'), r.o(A, 74, 23), HEI(r.s(24), ink, 700, { maxW: r.d(300) }), sub(ka, 0.3, 1))
    })
  }
})

// 13 总结清单（554 × 686）：整屏蓝色调（口播上压一层副色）+ 一张微斜白色便签（叠两层纸）；左上深蓝干笔块白字「总结」+ 右上蓝色闪光线；
// 四行蓝色实心编号圆 1–4 + 黑字，行间细分隔线
pb({
  id: 'p16-summary-list',
  name: '总结·四条编号便签',
  a: '#0B50A6',
  b: '#2290F7',
  texts: [
    ['tag', '标签', '总结'],
    ['list', '四条（/分隔）', '明确目标/制定计划/持续行动/养成习惯']
  ],
  cells: [host()],
  over: (o, t, g0) => {
    const { g, r } = setup(o, g0, 554, 686)
    const tint = pnum(o, 'tint', '副色罩层', 0.36, 0, 1, 0.01)
    withK(g, ap(o, 0, 0.5), () => {
      g.c.fillStyle = rgba(o.b, tint)
      g.c.fillRect(0, 0, o.w, o.h)
    })
    const Pc = r.p(302, 361)
    mod(o, 'card', '便签清单', () => {
      const paper = (col: string, a: number): void => {
        g.c.beginPath()
        rrSub(g.c, -r.d(231), -r.d(205.5), r.d(462), r.d(411), r.d(15))
        softShadow(g, a, 2.2, 0.6)
        fillIt(g.c, col)
        noShadow(g.c)
      }
      const bg = pcol(o, 'cardBg', '便签颜色', '#F8FAFD')
      const ink = pcol(o, 'listInk', '字色', '#1E2533')
      withK(g, ap(o, 0.05, 0.5), () => {
        rotAt(g, r.o(Pc, -10, 9), -4, () => paper('#E4ECF5', 0.3))
        rotAt(g, Pc, -4.8, () => paper(bg, 0.18))
      })
      const items = listOf(t('list')).slice(0, 4)
      rotAt(g, Pc, -4.8, () => {
        items.forEach((s, i) => {
          const k = ap(o, 0.4 + i * 0.15, 0.5)
          const y = r.d(-137 + i * 85)
          withK(g, k, () => {
            g.c.beginPath()
            g.c.moveTo(-r.d(175), y + r.d(43))
            g.c.lineTo(r.d(167), y + r.d(43))
            strokeIt(g.c, 'rgba(120,170,225,0.45)', r.d(2))
          })
          numDisc(g, [-r.d(113), y], r.d(31), o.b, String(i + 1), r.s(48), sub(k, 0, 0.7))
          line(g, s, -r.d(50), y + r.d(1.6), { ...HEI(r.s(35), ink, 600), align: 'left', maxW: r.d(215) }, sub(k, 0.15, 1))
        })
      })
    })
    mod(o, 'tag', '「总结」标签', () => {
      const T = r.o(Pc, -137.5, -236.5)
      const ot = BR(r.s(75), pcol(o, 'tagInk', '字色', WHITE), { rot: -12, bold: 0.065, maxW: r.d(230) })
      dry(g, T, Math.max(r.d(260), rowW(g, t('tag'), ot) + r.d(80)), r.d(95), -11, o.a, ap(o, 0.2, 0.45), 17)
      row(g, t('tag'), r.o(T, 0, -6), ot, ap(o, 0.35, 0.5), 'center')
    })
    mod(o, 'flash', '闪光线', () =>
      flash(g, r.o(Pc, 167.5, -189.5), [[-101, r.d(16), r.d(78), r.d(10)], [-66, r.d(12), r.d(79), r.d(10)], [-29, r.d(18), r.d(63), r.d(9)]], o.a, ap(o, 0.6, 0.4))
    )
  }
})

// 14 下次试试这些（556 × 686）：整屏暗色美食背景 + 顶上白色毛笔「下次试试这些!」+ 黄色笔刷下划线；
// 2×2 四张白底圆角照片卡（四个格子），每张下面白底黑字菜名
/** 参考像素 → 9:16 画面高的比例（卡宽 556 = 画面宽 100 单位，画面高 177.8 单位） */
const F14 = ((100 / 556) * (9 / 16)) / 100
/** 整组（标题 + 四张卡）在画面里的锚点：横向居中，竖向放在参考卡的 42%（整组中线） */
const A14: Pt = [0.5, 0.42]
const cell14 = (x: number, y: number, h: number) => cell(x / 556, A14[1] + (y - 288.5) * F14, 228 / 556, h * F14, { iso: true, anchor: A14 })
pb({
  id: 'p16-try-these',
  name: '下次试试这些·四格美食',
  anim: 'pop',
  a: YEL,
  texts: [
    ['t', '标题', '下次试试这些!'],
    ['list', '四个菜名（/分隔）', '清蒸鱼/番茄炒蛋/凉拌黄瓜/红烧肉']
  ],
  cells: [host(), cell14(40, 166, 111), cell14(291, 166, 111), cell14(40, 352, 138), cell14(291, 352, 138)],
  defaults: { round: 0.13 },
  over: (o, t, g0) => {
    dim(o, 0.3 * shade(o))
    // 四张图是一组 iso 格：单位按格子的实际宽量（参考图宽 228 px），白卡 / 菜名 / 标题都跟着格子缩放
    const k = 100 / 556
    const q1 = cc(o, 1)
    const U = q1.w / (228 * k)
    const gG: G = { ...g0, u: U }
    const gT: G = { ...g0, u: U * numParam(o.p, 'decoScale', 1) }
    const d = (px: number): number => px * k * U
    const s = (px: number): number => px * k
    const names = listOf(t('list'))
    // 白卡跟着各自的图片格走（「图片格」里挪 / 缩放），不单独做元件
    const cardBg = pcol(o, 'cardBg', '卡片颜色', WHITE)
      ;[1, 2, 3, 4].forEach((i, j) => {
        const q = cc(o, i)
        holeCard(o, gG, q.x - d(4), q.y - d(4), q.w + d(8), q.h + d(60), s(20), cardBg, [i], ap(o, 0.1 + j * 0.12, 0.45))
      })
    mod(o, 'list', '菜名', () => {
      const ink = pcol(o, 'listInk', '字色', INK2)
        ;[1, 2, 3, 4].forEach((i, j) => {
          const q = cc(o, i)
          const kk = ap(o, 0.1 + j * 0.12, 0.45)
          line(gT, names[j] ?? '', q.cx, q.b + d(j < 2 ? 28 : 30), { ...HEI(s(28), ink, 800), align: 'center', maxW: q.w - d(16) }, sub(kk, 0.3, 1))
        })
    })
    mod(o, 't', '标题 + 下划线', () => {
      title(gT, t('t'), q1.x + d(15), q1.y - d(71), { ...BR(s(58), pcol(o, 'tInk', '字色', WHITE), { rot: -6, maxW: d(470) }), align: 'left' }, ap(o, 0.5, 0.6))
      swash(gT, q1.x + d(20), q1.y - d(4), q1.x + d(410), q1.y - d(76), o.a, ap(o, 1, 0.45), s(10), 0.25)
      swash(gT, q1.x + d(205), q1.y - d(37), q1.x + d(320), q1.y - d(58), o.a, ap(o, 1.15, 0.3), s(5), 0.1)
    })
  }
})

// 15 生活很简单（554 × 686）：整屏背影人物 + 湖山（口播）；上方白色细手写两行「生活很简单 / 有你就够了♡」+ 第二行下黄色笔刷（尾巴折回）
pb({
  id: 'p16-simple-life',
  name: '生活很简单·手写两行',
  a: YEL,
  texts: [
    ['t1', '第一行', '生活很简单'],
    ['t2', '第二行', '有你就够了']
  ],
  cells: [host()],
  over: (o, t, g0) => {
    const { g, r } = setup(o, g0, 554, 686)
    scrim(o, 0, 0.45, 0.25 * shade(o))
    const T = r.t(43, 151)
    const ink = pcol(o, 'ink', '字色', WHITE)
    mod(o, 't1', '第一行', () => row(g, t('t1'), T, HW(r.s(63), ink, { rot: -10, maxW: r.d(440) }), ap(o, 0.05, 0.7)))
    mod(o, 't2', '第二行 + 爱心 + 下划线', () => {
      const p2 = r.o(T, 67, 86)
      const o2 = HW(r.s(70), ink, { rot: -12, maxW: r.d(390) })
      row(g, t('t2'), p2, o2, ap(o, 0.4, 0.7))
      const e = along(p2, rowW(g, t('t2'), o2), -12)
      dHeart(g, Math.min(e[0] + r.d(48), o.w - r.d(28)), e[1] - r.d(10), r.s(18), ink, ap(o, 1.0, 0.4), false, 'hand')
      const s1 = r.o(T, 439, 59)
      swash(g, ...r.o(T, 32, 171), ...s1, o.a, ap(o, 1.0, 0.45), r.s(10), 0.3)
      swashTail(g, s1, -15.4, o.a, ap(o, 1.4, 0.25), r.s(85), r.s(8), r.s(4.5))
    })
  }
})

// 16 可爱暴击（556 × 686）：整屏萌宠 + 黄底黑边的倾斜贴纸大字两行「可爱 / 暴击!」（黑字）+ 粉色爱心 + 黄色强调弧 + 黑色小闪光；
// 右下粉色干笔块白字「萌化了~」
pb({
  id: 'p16-cute-hit',
  name: '可爱暴击·贴纸大字',
  a: YEL,
  b: '#FD79AB',
  texts: [
    ['t1', '贴纸第一行', '可爱'],
    ['t2', '贴纸第二行', '暴击!'],
    ['tag', '粉色标签', '萌化了～']
  ],
  cells: [host()],
  over: (o, t, g0) => {
    const { g, r } = setup(o, g0, 556, 686)
    scrim(o, 0, 0.45, 0.3 * shade(o))
    // T = 第一行左端；下面的爱心 / 弧线 / 闪光按 D 放（D 比 T 低 14 参考像素，量图时的锚点）
    const T = r.t(45, 123)
    const D = r.o(T, 0, 14)
    mod(o, 'sticker', '贴纸大字', () => {
      const k1 = ap(o, 0.05, 0.6)
      const rows: Array<[string, Pt, number, number]> = [
        [t('t1'), T, r.s(90), -9],
        [t('t2'), r.o(T, 41, 113), r.s(93), -10]
      ]
      // 贴纸：0 落影 → 1 黑色外框 → 尖角 → 2 黄底 → 3 黑字（每层都是同一行字，描边一层比一层细）
      const layers: Array<[string, number, number]> = [
        ['rgba(0,0,0,0.32)', 0.6, 7],
        [EDGE, 0.56, 0],
        [o.a, 0.36, 0],
        [pcol(o, 'stickerInk', '字色', INK2), 0, 0]
      ]
      layers.forEach(([col, sw, dy], li) => {
        if (li === 2) {
          withK(g, k1, () => {
            g.c.beginPath()
            const a = r.o(D, 61, 149)
            const b = r.o(D, 63, 174)
            const c = r.o(D, 86, 153)
            g.c.moveTo(...a)
            g.c.lineTo(...b)
            g.c.lineTo(...c)
            g.c.closePath()
            strokeIt(g.c, EDGE, r.d(10))
            fillIt(g.c, o.a)
          })
        }
        rows.forEach(([s, p, size, rot], i) => {
          const kk = sub(k1, i * 0.3, 0.7 + i * 0.3)
          const base = HB(size, col, { rot, shadow: undefined, maxW: r.d(300), weight: li === 3 ? 800 : 900 })
          row(g, s, [p[0], p[1] + r.d(dy)], sw > 0 ? { ...base, stroke: col, strokeW: size * sw } : base, kk)
        })
      })
    })
    mod(o, 'heart', '爱心', () => {
      const kh = ap(o, 0.7, 0.4)
      dHeart(g, ...r.o(D, 221, -26), r.s(34), EDGE, kh, true)
      dHeart(g, ...r.o(D, 221, -26), r.s(29.5), pcol(o, 'heartCol', '颜色', '#FD5A90'), kh, true)
    })
    mod(o, 'arcs', '强调弧', () => {
      const ka = ap(o, 0.9, 0.4)
      crescent(g, r.o(D, 231, -64), r.o(D, 263.5, -102.5), r.o(D, 266, -47), r.d(10), o.a, ka, EDGE, r.d(2.5))
      crescent(g, r.o(D, 148, 188), r.o(D, 145.5, 234.5), r.o(D, 193, 235), r.d(11), o.a, sub(ka, 0.2, 1), EDGE, r.d(2.5))
      crescent(g, r.o(D, 131, 248), r.o(D, 146, 270), r.o(D, 181, 256), r.d(9), o.a, sub(ka, 0.4, 1), EDGE, r.d(2.5))
    })
    mod(o, 'flash', '闪光线', () =>
      flash(g, r.o(D, 60, 196), [[165, r.d(8), r.d(28), r.d(3)], [135, r.d(8), r.d(26), r.d(3)], [105, r.d(8), r.d(22), r.d(3)]], EDGE, ap(o, 1.1, 0.4))
    )
    mod(o, 'tag', '粉色标签', () => {
      const E = r.bt(412, 512)
      // 全角「～」比参考里的「~」宽，字号按汉字量（≈53），中心略往左，右端离画面边留 ≈5%
      const oe = BR(r.s(53), pcol(o, 'tagInk', '字色', WHITE), { rot: -7, maxW: r.d(260) })
      dry(g, E, Math.max(r.d(300), rowW(g, t('tag'), oe) + r.d(70)), r.d(100), -8.3, o.b, ap(o, 0.9, 0.45), 18)
      row(g, t('tag'), r.o(E, 4, -1), oe, ap(o, 1.05, 0.5), 'center')
    })
  }
})
