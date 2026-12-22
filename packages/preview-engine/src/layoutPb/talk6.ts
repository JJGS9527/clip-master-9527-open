/**
 * 口播出镜第六批（P42–P47：「排版参考1/排版2」六张）共用的小件：斜着画、圆角块、按墨迹居中的字、白卡 / 深色半透明底、
 * 手写斜排字、白边配图、扁平圆点（编号 / 对勾）、勾号、格子外的糊房间。
 * 坐标 / 字号的量法同 talkKit.ts：参考卡放大 2 倍后的像素，B.k(px) 换成单位。
 */
import { TAU, clamp, rgba, rrSub } from '../stickerPack/kit'
import { type Pt, type TS, type TitleOpt, FONT, fitSize, fontOf, hash, line, plain, rowsAt, textW } from './els'
import { HEI, type BM, type CardLook, type G, type O, type RefCell, bc, blurBack, card, cellBox, cellPath, cellRing, fillIco, outside, pcol, pnum } from './talkKit'

/** 偏方的人像格按人脸取景 */
export const face = (x: Partial<RefCell> = {}): Partial<RefCell> => ({ role: 'face', ring: false, anim: 'none', ...x })

/** 整屏口播 + 上面叠配图：人物格最后画，按 front 那几格挖洞 */
export const hostUnder = (W: number, H: number, front: number[]) => ({ ...bc(0, 0, W, H, { anim: 'none' }, 'xy', 'lrtb'), front })

/** 斜着画（以 x, y 为中心转 deg 度；里面按 0, 0 画） */
export function tilt(g: G, x: number, y: number, deg: number, fn: () => void): void {
  const c = g.c
  c.save()
  c.translate(x, y)
  c.rotate((deg * Math.PI) / 180)
  fn()
  c.restore()
}

/** 圆角块（fill 底色，edge 描边色，ew 描边宽，像素） */
export function block(g: G, x: number, y: number, w: number, h: number, r: number, fill: string | CanvasGradient, edge = '', ew = 0): void {
  const c = g.c
  c.save()
  c.beginPath()
  rrSub(c, x, y, w, h, Math.max(0, Math.min(r, w / 2, h / 2)))
  c.fillStyle = fill
  c.fill()
  if (edge && ew > 0) {
    c.strokeStyle = edge
    c.lineWidth = ew
    c.stroke()
  }
  c.restore()
}

/** 几行字里最宽那行（像素，不超过 maxW） */
export function widest(g: G, rows: string[], ts: TS): number {
  return Math.max(0, ...rows.map((s) => Math.min(textW(g, s, ts), ts.maxW ?? Number.POSITIVE_INFINITY)))
}

/** 居中的一行字按墨迹居中（句尾全角「！」「？」右边那半格空白不算进去）；其余同 line() */
export function inkLine(g: G, s: string, x: number, y: number, ts: TS, k = 1): number {
  if (!s) return 0
  const c = g.c
  c.save()
  c.font = fontOf(g, ts, fitSize(g, s, ts))
  c.textAlign = 'left'
  const m = c.measureText(plain(s))
  c.restore()
  // 左对齐时墨迹 = [x0 − L, x0 + R]、字框 = [x0, x0 + 宽]：墨迹中点比字框中点偏左 (宽 − (R − L)) / 2
  const dx = (m.width - (m.actualBoundingBoxRight - m.actualBoundingBoxLeft)) / 2
  return line(g, s, x + (Number.isFinite(dx) ? dx : 0), y, ts, k)
}

/** 多行字：第一行基线中线 y、行距 lh（像素），逐行写出；返回最宽那行的宽度 */
export function rowsText(g: G, rows: string[], x: number, y: number, lh: number, ts: TS, k = 1): number {
  let w = 0
  rows.forEach((s, i) => {
    w = Math.max(w, line(g, s, x, y + i * lh, ts, clamp(k * (rows.length + 0.3) - i * 0.85, 0, 1)))
  })
  return w
}

/** 白磨砂卡的样子（落影偏淡） */
export function frost(B: BM, fill: string, a = 0.94): CardLook {
  return { fill: rgba(fill, a), sheen: 0, edge: 'rgba(255,255,255,0.95)', edgeW: B.k(1.2), shadow: 'rgba(20,30,50,0.2)', blur: B.k(14), oy: B.k(4) }
}

/** 白卡（颜色 / 不透明度 = cardCol / cardA 参数，col / a 是默认值）：x,y,w,h 像素、r 参考像素；pics = 压在卡上的素材格（卡画在它们外面） */
export function whiteCard(o: O, g: G, B: BM, x: number, y: number, w: number, h: number, r: number, k: number, pics: number[] = [], a = 0.94, col = '#FFFFFF'): void {
  const look = frost(B, pcol(o, 'cardCol', '白卡颜色', col), pnum(o, 'cardA', '白卡不透明度', a, 0, 1, 0.01))
  if (pics.length) outside(o, pics, () => card(g, x, y, w, h, B.k(r), look, k))
  else card(g, x, y, w, h, B.k(r), look, k)
}

/** 几块圆角矩形拼成的一张白卡（顶边凸出的名字签 / 每张配图各自的圆顶）：parts = [x, y, w, h, r]（x..h 像素、r 参考像素），一次填满所以叠的地方不加深；其余同 whiteCard */
export function unionCard(o: O, g: G, B: BM, parts: Array<[number, number, number, number, number]>, k: number, pics: number[] = [], a = 0.94, col = '#FFFFFF'): void {
  if (k <= 0 || !parts.length) return
  const look = frost(B, pcol(o, 'cardCol', '白卡颜色', col), pnum(o, 'cardA', '白卡不透明度', a, 0, 1, 0.01))
  const draw = (): void => {
    const c = g.c
    c.save()
    c.globalAlpha *= clamp(k * 1.5, 0, 1)
    c.shadowColor = look.shadow ?? 'rgba(0,0,0,0)'
    c.shadowBlur = (look.blur ?? 0) * g.u
    c.shadowOffsetY = (look.oy ?? 0) * g.u
    c.beginPath()
    parts.forEach(([x, y, w, h, r]) => rrSub(c, x, y, w, h, Math.min(B.d(r), w / 2, h / 2)))
    c.fillStyle = look.fill ?? '#FFFFFF'
    c.fill()
    c.restore()
  }
  if (pics.length) outside(o, pics, draw)
  else draw()
}

/** 深色半透明底（字幕框 / 胶囊 / 图标栏；颜色 / 不透明度 = boxCol / boxA 参数） */
export const darkFill = (o: O, a: number, col = '#1A1A1E'): string => rgba(pcol(o, 'boxCol', '深色底颜色', col), pnum(o, 'boxA', '深色底不透明度', a, 0, 1, 0.01))

/** 手写字样（楷体 + 一圈同色描边；压在画面上的白字给落影） */
export function hand(col: string, x: Partial<TitleOpt> = {}): TitleOpt {
  return { size: 1, family: FONT.kai, weight: 700, color: col, bold: 0.035, ...x }
}

/**
 * 斜排手写几行：pts = 每行中心（参考像素；行数比点多时按最后两行的间距往下推），n = 字号（参考像素，可每行一个），deg = 角度（可每行一个）。
 * 楷体（hand）；x 改字样（落影 / 描边 / 「*段*」强调色 accent）
 */
export function handRows(g: G, B: BM, s: string, pts: Pt[], n: number | number[], deg: number | number[], col: string, k: number, x: Partial<TitleOpt> = {}): void {
  if (!s || k <= 0) return
  const sizes = (Array.isArray(n) ? n : [n]).map((v) => B.k(v))
  rowsAt(g, s, pts.map(([px, py]) => B.p(px, py)), sizes, Array.isArray(deg) ? deg : [deg], hand(col, x), k, { center: true })
}

/** 白边（参考配图一圈白边）：lw 参考像素；颜色 = frameCol 参数 */
export function frames(o: O, g: G, B: BM, idx: number[], k: number, lw = 4, col = '#FFFFFF', glow = 'rgba(0,0,0,0.2)'): void {
  const fc = pcol(o, 'frameCol', '白边颜色', col)
  idx.forEach((i) => cellRing(o, g, i, fc, B.k(lw), k, glow, B.k(8)))
}

/** 格子外面的糊房间：人像格（第 0 格）的画面放大虚化铺满，keep 这几格不动（横屏 / 方屏两边露出来）；col = 压暗的颜色 */
export function room(o: O, keep: number[], dim = 0.25, col = '#1E1A17'): void {
  blurBack(o, keep, pnum(o, 'blur', '背景虚化', 3.2, 0, 8, 0.1), pnum(o, 'dim', '背景压暗', dim, 0, 0.9, 0.01), col, cellBox(o, 0))
}

/** 扁平圆点（编号圆 / 对勾圆的底）：R 像素；fill 可以是渐变 */
export function dot(g: G, x: number, y: number, R: number, fill: string | CanvasGradient, edge = '', ew = 0): void {
  const c = g.c
  c.save()
  c.beginPath()
  c.arc(x, y, R, 0, TAU)
  c.fillStyle = fill
  c.fill()
  if (edge && ew > 0) {
    c.strokeStyle = edge
    c.lineWidth = ew
    c.stroke()
  }
  c.restore()
}

/** 勾号 ✓（中心 x, y；s = 半宽像素；lw 线宽像素） */
export function tick(g: G, x: number, y: number, s: number, col: string, lw: number): void {
  const c = g.c
  c.save()
  c.beginPath()
  c.moveTo(x - s, y + s * 0.02)
  c.lineTo(x - s * 0.28, y + s * 0.68)
  c.lineTo(x + s, y - s * 0.66)
  c.strokeStyle = col
  c.lineWidth = lw
  c.lineCap = 'round'
  c.lineJoin = 'round'
  c.stroke()
  c.restore()
}

/** 圆底编号（「01」）：R 像素、n 字号（参考像素） */
export function numDot(g: G, B: BM, label: string, x: number, y: number, R: number, fill: string, ink: string, n: number, k = 1): void {
  if (k <= 0) return
  const c = g.c
  c.save()
  c.globalAlpha *= clamp(k * 1.6, 0, 1)
  dot(g, x, y, R, fill)
  inkLine(g, label, x, y + B.d(1), HEI(B.k(n), ink, 800, { align: 'center', maxW: R * 1.7 }))
  c.restore()
}

/** 播放三角（中心 x, y；s = 半高像素） */
export function playTri(g: G, x: number, y: number, s: number, col: string): void {
  const c = g.c
  c.save()
  c.beginPath()
  c.moveTo(x - s * 0.62, y - s)
  c.lineTo(x + s * 0.95, y)
  c.lineTo(x - s * 0.62, y + s)
  c.closePath()
  c.lineJoin = 'round'
  c.fillStyle = col
  c.strokeStyle = col
  c.lineWidth = s * 0.22
  c.fill()
  c.stroke()
  c.restore()
}

/**
 * 深色半透明胶囊：左边实心图标（定位针 / 播放三角）+ 字。x 左边、yc 中线（像素）；h 高、n 字号、ir 图标半径、padL 字的起点离左边、padR 右留白（参考像素）。
 * 底色 = boxCol / boxA，字色 = pillInk。返回胶囊宽（像素）
 */
export function tagPill(o: O, g: G, B: BM, s: string, x: number, yc: number, h: number, n: number, k: number, opt: { icon?: 'pin' | 'play' | ''; ir?: number; padL?: number; padR?: number; r?: number; a?: number; fill?: string } = {}): number {
  if (!s || k <= 0) return 0
  const ink = pcol(o, 'pillInk', '胶囊字色', '#FFFFFF')
  const ts = HEI(B.k(n), ink, 700, { align: 'left', maxW: B.d(360) })
  const icon = opt.icon ?? 'pin'
  const padL = B.d(opt.padL ?? (icon ? h : h * 0.42))
  const w = padL + Math.min(textW(g, s, ts), B.d(360)) + B.d(opt.padR ?? h * 0.36)
  const H = B.d(h)
  const c = g.c
  c.save()
  c.globalAlpha *= clamp(k * 1.5, 0, 1)
  block(g, x, yc - H / 2, w, H, opt.r !== undefined ? B.d(opt.r) : H / 2, darkFill(o, opt.a ?? 0.62, opt.fill))
  const ir = opt.ir ?? h * 0.24
  const icx = x + B.d(h * 0.5)
  if (icon === 'pin') fillIco(g, 'pin', icx, yc, B.k(ir), ink)
  else if (icon === 'play') playTri(g, icx, yc, B.d(ir), ink)
  line(g, s, x + padL, yc + B.d(1), ts)
  c.restore()
  return w
}

/** 圆底对勾：R 像素 */
export function tickDot(g: G, x: number, y: number, R: number, fill: string, ink: string, k = 1): void {
  if (k <= 0) return
  const c = g.c
  c.save()
  c.globalAlpha *= clamp(k * 1.6, 0, 1)
  dot(g, x, y, R, fill)
  tick(g, x, y + R * 0.02, R * 0.46, ink, R * 0.2)
  c.restore()
}

/** 实心相机（深色机身 + 白圈镜头 + 右上闪光灯小白点）：中心 x, y = 机身中心；r = 半宽像素 */
export function camSolid(g: G, x: number, y: number, r: number, col: string, ink = '#FFFFFF'): void {
  const c = g.c
  const hh = r * 0.7
  c.save()
  c.fillStyle = col
  c.beginPath()
  rrSub(c, x - r, y - hh, r * 2, hh * 2, r * 0.24)
  c.fill()
  // 顶上取景凸起（梯形）
  c.beginPath()
  c.moveTo(x - r * 0.46, y - hh + 1)
  c.lineTo(x - r * 0.32, y - hh - r * 0.3)
  c.lineTo(x + r * 0.34, y - hh - r * 0.3)
  c.lineTo(x + r * 0.48, y - hh + 1)
  c.closePath()
  c.fill()
  c.fillStyle = ink
  c.beginPath()
  c.arc(x, y - r * 0.06, r * 0.5, 0, TAU)
  c.fill()
  c.beginPath()
  c.arc(x + r * 0.64, y - hh * 0.6, r * 0.11, 0, TAU)
  c.fill()
  c.fillStyle = col
  c.beginPath()
  c.arc(x, y - r * 0.06, r * 0.32, 0, TAU)
  c.fill()
  c.restore()
}

/** 实心「两座山 + 两朵小云点」（图片图标的简化版，压在色块上）：中心 x, y；r = 半宽像素 */
export function peaksSolid(g: G, x: number, y: number, r: number, col: string): void {
  const c = g.c
  const P: Array<[number, number]> = [
    [-1, 0.7],
    [-0.52, -0.18],
    [-0.13, 0.2],
    [0.36, -0.4],
    [1, 0.7]
  ]
  c.save()
  c.fillStyle = col
  c.beginPath()
  P.forEach(([px, py], i) => (i ? c.lineTo(x + px * r, y + py * r) : c.moveTo(x + px * r, y + py * r)))
  c.closePath()
  c.lineJoin = 'round'
  c.strokeStyle = col
  c.lineWidth = r * 0.08
  c.fill()
  c.stroke()
  for (const [px, py] of [
    [-0.66, -0.52],
    [0.58, -0.52]
  ]) {
    c.beginPath()
    c.arc(x + px * r, y + py * r, r * 0.13, 0, TAU)
    c.fill()
  }
  c.restore()
}

/** 小喇叭（音量）：中心 x, y；s = 半高像素 */
export function speaker(g: G, x: number, y: number, s: number, col: string): void {
  const c = g.c
  c.save()
  c.fillStyle = col
  c.strokeStyle = col
  c.beginPath()
  c.moveTo(x - s, y - s * 0.36)
  c.lineTo(x - s * 0.56, y - s * 0.36)
  c.lineTo(x - s * 0.06, y - s * 0.84)
  c.lineTo(x - s * 0.06, y + s * 0.84)
  c.lineTo(x - s * 0.56, y + s * 0.36)
  c.lineTo(x - s, y + s * 0.36)
  c.closePath()
  c.fill()
  c.lineWidth = s * 0.24
  c.lineCap = 'round'
  c.beginPath()
  c.arc(x + s * 0.12, y, s * 0.64, -0.9, 0.9)
  c.stroke()
  c.restore()
}

/** 实心灯泡（圆泡 + 收腰 + 两道灯座）：中心 x, y；r = 泡半径像素 */
export function bulbSolid(g: G, x: number, y: number, r: number, col: string): void {
  const c = g.c
  const cy = y - r * 0.37
  const a = Math.SQRT1_2
  c.save()
  c.fillStyle = col
  c.beginPath()
  c.arc(x, cy, r, Math.PI * 0.25, Math.PI * 0.75, true)
  c.lineTo(x - r * 0.4, cy + r * 1.22)
  c.lineTo(x + r * 0.4, cy + r * 1.22)
  c.lineTo(x + r * a, cy + r * a)
  c.closePath()
  c.fill()
  c.beginPath()
  rrSub(c, x - r * 0.44, cy + r * 1.34, r * 0.88, r * 0.18, r * 0.09)
  rrSub(c, x - r * 0.32, cy + r * 1.6, r * 0.64, r * 0.18, r * 0.09)
  c.fill()
  c.restore()
}

/** 版面横向实际拉开的倍数（Board.fx 起作用时 > 1）：a..b 之间不能有 gx 缝（没写 gx 时缝默认在版面左右边上，a / b 别取 0 / W） */
export function fxOf(B: BM, a: number, b: number): number {
  return (B.x(b) - B.x(a)) / Math.max(1e-6, B.d(b - a))
}

/**
 * 手写小卷线：先打一个小圈（ℓ）、再拖一条尾巴往右，尾巴末端抬高 up（参考像素）。
 * x, y = 起笔点（像素），s = 参考像素 → 画面像素，len = 总长（参考像素），lw 线宽像素；k 从起笔写出来
 */
export function loopTail(g: G, x: number, y: number, s: number, col: string, k: number, lw: number, up = 18, len = 75): void {
  if (k <= 0) return
  const key: Pt[] = [
    [0, 0],
    [4, -12],
    [9, -20],
    [13, -17],
    [12, -8],
    [8, -3],
    [12, 0],
    [len * 0.32, 1],
    [len * 0.56, 0],
    [len * 0.8, -up * 0.45],
    [len, -up]
  ]
  penPath(
    g,
    key.map(([px, py]): Pt => [x + px * s, y + py * s]),
    col,
    k,
    lw
  )
}

/** 一笔手写线：pts（像素）连成圆滑折线，按 k 从第一个点写出来；lw 线宽像素 */
export function penPath(g: G, pts: Pt[], col: string, k: number, lw: number): void {
  if (k <= 0 || pts.length < 2) return
  const m = Math.max(2, Math.ceil(pts.length * clamp(k, 0, 1)))
  const c = g.c
  c.save()
  c.beginPath()
  c.moveTo(pts[0][0], pts[0][1])
  for (let i = 1; i < m - 1; i += 1) c.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2)
  c.lineTo(pts[m - 1][0], pts[m - 1][1])
  c.lineCap = 'round'
  c.lineJoin = 'round'
  c.strokeStyle = col
  c.lineWidth = lw
  c.stroke()
  c.restore()
}

// ═══════════════════════════════════════════════════════════════════
// P44 起：拼贴 / 纸感几款（整屏底色、两头尖的手写线、箭头尖、撕纸边、像素坐标的手写行、引号）
// ═══════════════════════════════════════════════════════════════════

/**
 * 整屏底色（上 → 下渐变，颜色 = bgTop / bgBot 参数）：横屏 / 方屏版面外面、9:16 上下多出来的高也铺满。
 * 不做成元件（铺满整个画面的底挪 / 缩放都看不出来）
 */
export function paperBg(o: O, top: string, bot: string): void {
  const c = o.c
  const gr = c.createLinearGradient(0, 0, 0, o.h)
  gr.addColorStop(0, pcol(o, 'bgTop', '底色（上）', top))
  gr.addColorStop(1, pcol(o, 'bgBot', '底色（下）', bot))
  c.save()
  c.fillStyle = gr
  c.fillRect(0, 0, o.w, o.h)
  c.restore()
}

/** penPath 同款圆滑（相邻两点之间走二次曲线），采成密点（像素） */
function smoothPts(pts: Pt[], n = 10): Pt[] {
  const out: Pt[] = [pts[0]]
  if (pts.length === 2) {
    const [a, b] = pts
    for (let j = 1; j <= n; j += 1) out.push([a[0] + ((b[0] - a[0]) * j) / n, a[1] + ((b[1] - a[1]) * j) / n])
    return out
  }
  let s = pts[0]
  for (let i = 1; i < pts.length - 1; i += 1) {
    const q = pts[i]
    const e: Pt = i === pts.length - 2 ? pts[i + 1] : [(q[0] + pts[i + 1][0]) / 2, (q[1] + pts[i + 1][1]) / 2]
    for (let j = 1; j <= n; j += 1) {
      const t = j / n
      const u = 1 - t
      out.push([u * u * s[0] + 2 * u * t * q[0] + t * t * e[0], u * u * s[1] + 2 * u * t * q[1] + t * t * e[1]])
    }
    s = e
  }
  return out
}

/**
 * 两头尖的一笔（手写下划线 / 箭杆）：pts 像素点连成圆滑曲线，最粗 w 像素；peak = 最粗处在全长的几成、tip = 两头剩几成粗。
 * k 从第一个点写出来（粗细按全长算，写的过程中不变形）
 */
export function taper(g: G, pts: Pt[], col: string, w: number, k: number, peak = 0.55, tip = 0.18): void {
  if (k <= 0 || pts.length < 2 || w <= 0) return
  const P = smoothPts(pts)
  const L: number[] = [0]
  for (let i = 1; i < P.length; i += 1) L.push(L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]))
  const tot = L[L.length - 1] || 1
  const end = tot * clamp(k, 0, 1)
  const top: Pt[] = []
  const bot: Pt[] = []
  for (let i = 0; i < P.length; i += 1) {
    let p = P[i]
    let s = L[i]
    if (i > 0 && s > end) {
      const a = P[i - 1]
      const u = (end - L[i - 1]) / Math.max(1e-6, s - L[i - 1])
      p = [a[0] + (p[0] - a[0]) * u, a[1] + (p[1] - a[1]) * u]
      s = end
    }
    const a = P[Math.max(0, i - 1)]
    const b = P[Math.min(P.length - 1, i + 1)]
    const dl = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    const nx = -(b[1] - a[1]) / dl
    const ny = (b[0] - a[0]) / dl
    const f = s / tot
    const prof = f < peak ? Math.sin(((f / peak) * Math.PI) / 2) : Math.cos((((f - peak) / Math.max(1e-6, 1 - peak)) * Math.PI) / 2)
    const hw = (w / 2) * (tip + (1 - tip) * clamp(prof, 0, 1))
    top.push([p[0] + nx * hw, p[1] + ny * hw])
    bot.push([p[0] - nx * hw, p[1] - ny * hw])
    if (s >= end) break
  }
  const c = g.c
  c.save()
  c.beginPath()
  top.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)))
  for (let i = bot.length - 1; i >= 0; i -= 1) c.lineTo(bot[i][0], bot[i][1])
  c.closePath()
  c.fillStyle = col
  c.fill()
  c.restore()
}

/** 箭头尖（两笔 V）：尖在 x, y，ang = 箭头朝向（弧度），len 每笔长、lw 线宽（像素），spread 张角（弧度） */
export function arrowTip(g: G, x: number, y: number, ang: number, len: number, col: string, lw: number, spread = 0.5): void {
  const c = g.c
  c.save()
  c.beginPath()
  c.moveTo(x - len * Math.cos(ang - spread), y - len * Math.sin(ang - spread))
  c.lineTo(x, y)
  c.lineTo(x - len * Math.cos(ang + spread), y - len * Math.sin(ang + spread))
  c.strokeStyle = col
  c.lineWidth = lw
  c.lineCap = 'round'
  c.lineJoin = 'round'
  c.stroke()
  c.restore()
}

/** 撕纸边多边形子路径（不 beginPath）：pts = 角点（像素），每条边约 step 像素一段、沿法向抖 amp 像素 */
export function roughPoly(c: CanvasRenderingContext2D, pts: Pt[], amp: number, step: number, seed = 1): void {
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length]
    const L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1
    const n = Math.max(1, Math.round(L / Math.max(1, step)))
    const nx = -(q[1] - p[1]) / L
    const ny = (q[0] - p[0]) / L
    for (let j = 0; j < n; j += 1) {
      const t = j / n
      const d = j === 0 ? 0 : (hash(i * 97 + j, seed) - 0.5) * 2 * amp
      const x = p[0] + (q[0] - p[0]) * t + nx * d
      const y = p[1] + (q[1] - p[1]) * t + ny * d
      if (i === 0 && j === 0) c.moveTo(x, y)
      else c.lineTo(x, y)
    }
  })
  c.closePath()
}

/** 斜排手写几行（像素坐标版的 handRows）：pts = 每行中心（像素），n = 字号（单位，可每行一个），deg 角度（可每行一个） */
export function handPx(g: G, s: string, pts: Pt[], n: number | number[], deg: number | number[], col: string, k: number, x: Partial<TitleOpt> = {}): void {
  if (!s || k <= 0) return
  rowsAt(g, s, pts, Array.isArray(n) ? n : [n], Array.isArray(deg) ? deg : [deg], hand(col, x), k, { center: true })
}

/** 一对粗引号（“ = open，” = close）：中心 x, y，s = 单个逗号圆点的半径（像素） */
export function quotes(g: G, x: number, y: number, s: number, col: string, open: boolean): void {
  const c = g.c
  c.save()
  c.translate(x, y)
  // ” 的一个「9」：圆点在上、尾巴往左下；“ 整个转 180°
  if (open) c.rotate(Math.PI)
  c.fillStyle = col
  for (const dx of [-s * 1.25, s * 1.25]) {
    c.beginPath()
    c.arc(dx, -s * 0.45, s, 0, TAU)
    c.moveTo(dx + s * 0.98, -s * 0.35)
    c.quadraticCurveTo(dx + s * 1.05, s * 1.0, dx - s * 0.62, s * 1.65)
    c.quadraticCurveTo(dx + s * 0.2, s * 0.85, dx - s * 0.1, s * 0.5)
    c.closePath()
    c.fill()
  }
  c.restore()
}

/** 第 i 格底下垫一张撕边白纸（跟着格子转；在 under 里画）：pad 四周留白、foot 下边留白（参考像素），amp 毛边抖幅（参考像素） */
export function paperMat(o: O, B: BM, i: number, pad: number, foot: number, seed: number, col = '#FFFFFF', amp = 1.6): void {
  const cl = o.cells[i]
  if (!cl) return
  const c = o.c
  const P = B.d(pad)
  const w = cl.w + P * 2
  const h = cl.h + P + B.d(Math.max(pad, foot))
  c.save()
  c.translate(cl.x + cl.w / 2, cl.y + cl.h / 2)
  c.rotate(((cl.rotate ?? 0) * Math.PI) / 180)
  c.shadowColor = 'rgba(40,30,20,0.2)'
  c.shadowBlur = B.d(10)
  c.shadowOffsetY = B.d(3)
  const x0 = -cl.w / 2 - P
  const y0 = -cl.h / 2 - P
  c.beginPath()
  roughPoly(c, [[x0, y0], [x0 + w, y0], [x0 + w, y0 + h], [x0, y0 + h]], B.d(amp), B.d(amp * 3.5), seed)
  c.fillStyle = col
  c.fill()
  c.restore()
}

/** 一张带落影的（撕边）纸：中心 x, y（像素）转 deg 度；w / h 像素，amp 毛边（像素，0 = 直边圆角 r） */
export function sheet(g: G, x: number, y: number, w: number, h: number, deg: number, col: string, amp: number, seed: number, r = 0, shadow = 'rgba(40,30,20,0.18)'): void {
  tilt(g, x, y, deg, () => {
    const c = g.c
    c.save()
    c.shadowColor = shadow
    c.shadowBlur = Math.min(w, h) * 0.05
    c.shadowOffsetY = Math.min(w, h) * 0.015
    c.beginPath()
    if (amp > 0) roughPoly(c, [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]], amp, amp * 3.5, seed)
    else rrSub(c, -w / 2, -h / 2, w, h, r)
    c.fillStyle = col
    c.fill()
    c.restore()
  })
}

/** 斜放的一行字（以左端中点 x, y 为轴转 deg 度） */
export function slant(g: G, s: string, x: number, y: number, deg: number, ts: TS, k = 1): void {
  tilt(g, x, y, deg, () => line(g, s, 0, 0, ts, k))
}

/** 两笔小闪光（手写「〃」）：x, y 像素，s = 长度像素，deg 朝向 */
export function flick(g: G, x: number, y: number, s: number, deg: number, col: string, lw: number, k = 1): void {
  if (k <= 0) return
  const a = (deg * Math.PI) / 180
  for (const off of [-0.6, 0.6]) {
    const ox = -Math.sin(a) * off * s
    const oy = Math.cos(a) * off * s
    penPath(g, [[x + ox, y + oy], [x + ox + Math.cos(a) * s, y + oy + Math.sin(a) * s]], col, k, lw)
  }
}

/** 一条按 k 写出来的手写箭头：pts 像素，最后一段的方向当箭头朝向 */
export function handArrow(g: G, pts: Pt[], col: string, lw: number, k: number, tip = 1): void {
  if (k <= 0) return
  penPath(g, pts, col, k, lw)
  if (k < 0.98) return
  const [a, b] = [pts[pts.length - 2], pts[pts.length - 1]]
  arrowTip(g, b[0], b[1], Math.atan2(b[1] - a[1], b[0] - a[0]), lw * 4 * tip, col, lw)
}

/** 实心铃铛：中心 x, y，r = 半宽（像素） */
export function bellSolid(g: G, x: number, y: number, r: number, col: string): void {
  const c = g.c
  c.save()
  c.fillStyle = col
  c.beginPath()
  c.moveTo(x - r, y + r * 0.55)
  c.quadraticCurveTo(x - r * 0.72, y + r * 0.3, x - r * 0.72, y - r * 0.1)
  c.bezierCurveTo(x - r * 0.72, y - r * 0.85, x + r * 0.72, y - r * 0.85, x + r * 0.72, y - r * 0.1)
  c.quadraticCurveTo(x + r * 0.72, y + r * 0.3, x + r, y + r * 0.55)
  c.closePath()
  c.fill()
  c.beginPath()
  c.arc(x, y - r * 0.82, r * 0.14, 0, TAU)
  c.arc(x, y + r * 0.72, r * 0.24, 0, Math.PI)
  c.fill()
  c.restore()
}

/** 第 i 格里参考 x = split 左边那半去色（前后对比「过去」那半边黑白）：amt 0..1，saturation 混合压掉彩度 */
export function desatLeft(o: O, B: BM, i: number, split: number, amt: number): void {
  const q = o.cells[i]
  if (!q || amt <= 0) return
  const c = o.c
  c.save()
  c.beginPath()
  cellPath(o, i)
  c.clip()
  c.beginPath()
  c.rect(q.x - 2, q.y - 2, B.x(split) - q.x + 2, q.h + 4)
  c.clip()
  c.globalCompositeOperation = 'saturation'
  c.globalAlpha *= clamp(amt, 0, 1)
  c.fillStyle = '#808080'
  c.fillRect(0, 0, o.w, o.h)
  c.restore()
}
