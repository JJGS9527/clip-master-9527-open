/**
 * 排版 · 旅行短视频（「20款旅行生活短视频模板合集」20 款）：每款是一种短视频模板玩法——滑动切换、文字动画、
 * 对比转场、竖向滚动、倾斜构图、复古胶片、竖屏拼接、画中画、纯文字、互动引导、手账、时间线、主题色块、文字遮罩、
 * 对角分屏、背景虚化、动态文字、形状蒙版、滤镜调色、全屏大图。
 * 参考图每格顶上那条「01 滑动切换模板 · 人物故事」是图集自己的标注（编号 + 类型名），不做进画面，类型名拿来当效果名。
 *
 * 量法同 P10：参考格宽 = 100 单位，竖向位置按「y / 格高」的比例放进画面，元件尺寸按单位。
 * 每款注释里写参考格放大 2 倍后的宽 × 高（像素），代码里的坐标就是在这张放大图上量的像素，用 ref(o, W, H) 换算。
 *
 * 元件（mod，见 layoutMods.ts）：标题 / 手写字（连同下面的细线、旁边的小涂鸦）、小字、滑杆、按钮列、便条、胶片边、
 * 分隔线、取景框……各是一个元件；逐字出场的字、14 的镂空字也是元件（镂空字画在格子遮罩里，自己按元件参数变换，见 maskXf）。
 * 压暗 / 白雾渐层统一一个「画面压暗」（白雾的款叫「白雾浓度」，同一个参数 shade）。
 */
import { modKey } from '../layoutMods'
import { boolParam, numParam, strParam, type MotionValues } from '../motionParams'
import type { SplitMask } from '../split'
import { TAU, clamp, rgba, rrSub } from '../stickerPack/kit'
import {
  type Box,
  type G,
  type Pt,
  type TS,
  type TitleOpt,
  FONT,
  INK,
  WHITE,
  dArrow,
  dCrown,
  dHeart,
  dPlane,
  dSparkle,
  dSun,
  eb,
  eo,
  fillIt,
  hash,
  ico,
  line,
  lines,
  noShadow,
  onRow,
  pinMark,
  rowsAt,
  softShadow,
  solid,
  solidByName,
  strokeIt,
  sub,
  swash,
  tape,
  textW,
  title,
  tornPath,
  wave
} from './els'
import { corners, recDot } from './elsUi'
import { SH, ap, bgFill, bgPaper, cc, cell, circleCell, gOf, grayRegion, host, layered, listOf, mod, P, pb, pcol, photoEdge, ph, pnum, polyCell, scrim, ts, wide, withK, type O } from './kit'

/** 参考格（放大 2 倍后宽 W、高 H 像素）上量的点 → 画面像素；s(px) = 这段长度合几个单位（格宽 = 100 单位） */
function ref(o: O, W: number, H: number): { p: (x: number, y: number) => Pt; s: (px: number) => number } {
  return { p: (x, y) => P(o, x / W, y / H), s: (px) => (px * 100) / W }
}

/** 「画面压暗」：这一款所有压暗 / 托底渐层的浓度倍数（0 = 不压暗）；托底是白雾的款面板上叫「白雾浓度」 */
const shade = (o: O, label = '画面压暗'): number => pnum(o, 'shade', label, 1, 0, 2, 0.01)

/** 滤镜里的小数（三位，免得 1 - 0.7 这种写成 0.30000000000000004） */
const f3 = (x: number): number => +x.toFixed(3)

/** 手写中文（参考图是细钢笔字：楷体常规字重 + 一点点同色描边；白字带落影） */
const HW = (size: number, color = WHITE, x: Partial<TitleOpt> = {}): TitleOpt => ts.kai(size, color, { weight: 500, bold: 0.014, shadow: color === WHITE ? SH : undefined, ...x })
/** 英文手写（参考图都是细笔画：常规字重） */
const SC = (size: number, color = WHITE, x: Partial<TitleOpt> = {}): TitleOpt => ts.script(size, color, { weight: 400, shadow: color === WHITE ? SH : undefined, ...x })
/** 正文小字（细黑体，字距略开） */
const BODY = (size: number, color = WHITE, x: Partial<TS> = {}): TS => ({ size, family: FONT.hei, weight: 500, color, ls: 0.08, shadow: color === WHITE ? SH : undefined, ...x })

/** 离屏画布（遮罩 / 虚化 / 压暗层共用的缓存，按名字各一张） */
const plates = new Map<string, HTMLCanvasElement>()
function plate(name: string, w: number, h: number): CanvasRenderingContext2D | null {
  if (typeof document === 'undefined') return null
  let cv = plates.get(name)
  if (!cv) {
    cv = document.createElement('canvas')
    plates.set(name, cv)
  }
  const W = Math.max(2, Math.ceil(w))
  const H = Math.max(2, Math.ceil(h))
  if (cv.width !== W || cv.height !== H) {
    cv.width = W
    cv.height = H
  }
  const x = cv.getContext('2d')
  if (!x) return null
  x.setTransform(1, 0, 0, 1, 0, 0)
  x.globalCompositeOperation = 'source-over'
  x.globalAlpha = 1
  x.filter = 'none'
  x.clearRect(0, 0, W, H)
  return x
}

/**
 * 多行起点：后一行至少比前一行低 gap 像素（横屏 / 方屏里竖向比例变小，按比例放会叠字）。
 * rot = 行的斜度（度，往右上斜为负）：后一行起点比前一行靠左时，斜着上去的那段会贴近上一行，按斜度多让出这一截
 */
function spread(pts: Pt[], gap: number, rot = 0): Pt[] {
  const out: Pt[] = []
  const tn = Math.tan((Math.abs(rot) * Math.PI) / 180)
  pts.forEach((p, i) => {
    if (!i) return out.push(p)
    const q = out[i - 1]
    out.push([p[0], Math.max(p[1], q[1] + gap + Math.max(0, q[0] - p[0]) * tn)])
  })
  return out
}

/** 当前画面在画布上的像素区域（装饰层可能带设备缩放；有旋转 / 斜切时拿不到，返回 null） */
function srcRect(o: O): [number, number, number, number] | null {
  const m = o.c.getTransform()
  if (Math.abs(m.b) > 1e-6 || Math.abs(m.c) > 1e-6) return null
  return [m.e, m.f, o.w * m.a, o.h * m.d]
}

// ═══════════════════════════════════════════════════════════════════
// 共用件
// ═══════════════════════════════════════════════════════════════════

/**
 * 逐字出场的一行字（「文字动画」「动态文字」两款）：每个字单独落下 / 弹出，字字错开。
 * x,y = 行首字左边的中线，rot 整行斜度（度）。live：出场后每个字还轻轻上下起伏。返回外接框
 */
function charsIn(g: G, text: string, x: number, y: number, o: TS, rot: number, k: number, mode: 'drop' | 'pop', live = false): Box {
  const c = g.c
  const chars = [...text]
  const n = Math.max(1, chars.length)
  const S = o.size * g.u
  const ws = chars.map((ch) => textW(g, ch, o))
  const total = ws.reduce((a, b) => a + b, 0)
  const a = (rot * Math.PI) / 180
  let acc = 0
  chars.forEach((ch, i) => {
    const w = ws[i]
    const kk = sub(k, (i / n) * 0.65, (i / n) * 0.65 + 0.35)
    const cx = acc + w / 2
    acc += w
    if (kk <= 0 || ch === ' ') return
    let dy = 0
    let s = 1
    if (mode === 'drop') dy = -(1 - eb(kk)) * S * 1.1
    else s = eb(kk)
    if (live && k >= 1 && !g.still) dy += wave(g, 1.8, i * 0.11) * S * 0.07
    c.save()
    c.translate(x, y)
    c.rotate(a)
    c.translate(cx, dy)
    c.scale(s, s)
    c.globalAlpha *= clamp(kk * 2.2, 0, 1)
    line(g, ch, 0, 0, { ...o, align: 'center', maxW: undefined })
    c.restore()
  })
  const pts: Pt[] = [[0, -S * 0.6], [total, -S * 0.6], [0, S * 0.6], [total, S * 0.6]]
  const gx = pts.map(([px, py]) => x + px * Math.cos(a) - py * Math.sin(a))
  const gy = pts.map(([px, py]) => y + px * Math.sin(a) + py * Math.cos(a))
  return { x0: Math.min(...gx), y0: Math.min(...gy), x1: Math.max(...gx), y1: Math.max(...gy) }
}

/** 白色分隔线 / 撕纸缝：从 a 到 b 一条宽 th 单位的白条，按 k 从 a 画到 b；torn = 边缘撕毛（对比转场那条缝） */
function seam(g: G, a: Pt, b: Pt, th: number, k: number, torn = false, seed = 3, col = WHITE): void {
  if (k <= 0) return
  const c = g.c
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const T = th * g.u
  c.save()
  c.translate(a[0], a[1])
  c.rotate(Math.atan2(dy, dx))
  const len = Math.hypot(dx, dy) * eo(k)
  if (torn) tornPath(c, 0, -T / 2, len, T, seed, T * 0.32, 1)
  else {
    c.beginPath()
    c.rect(0, -T / 2, len, T)
  }
  softShadow(g, 0.22, 1.2, 0.2)
  fillIt(c, col)
  c.restore()
}

/** 第 i 格（多边形格）原地去色：先按格子轮廓裁，再把这块画面带滤镜重画一遍 */
function filterCell(o: O, i: number, filter: string): void {
  const cl = o.cells[i]
  if (!cl) return
  const c = o.c
  c.save()
  if (cl.poly?.length) {
    c.beginPath()
    cl.poly.forEach(([x, y], j) => (j ? c.lineTo(x, y) : c.moveTo(x, y)))
    c.closePath()
    c.clip()
  }
  grayRegion(o, cl.x, cl.y, cl.w, cl.h, filter)
  c.restore()
}

/** 折角便条：白纸、四边微微不齐、右下角折起一只角。x,y 中心，w,h,fold 像素；inner 在便条自己的坐标里画字（原点 = 中心） */
function foldNote(g: G, x: number, y: number, w: number, h: number, rot: number, col: string, fold: number, k: number, inner: () => void): void {
  const kk = eb(sub(k, 0, 0.5))
  if (kk <= 0) return
  const c = g.c
  c.save()
  c.translate(x, y)
  c.rotate((rot * Math.PI) / 180)
  c.scale(0.8 + 0.2 * kk, 0.8 + 0.2 * kk)
  c.globalAlpha *= clamp(kk * 2, 0, 1)
  const j = (i: number): number => (hash(i, 7) - 0.5) * 0.5 * g.u
  c.beginPath()
  c.moveTo(-w / 2 + j(1), -h / 2 + j(2))
  c.lineTo(w * 0.1, -h / 2 + j(3))
  c.lineTo(w / 2 + j(4), -h / 2 + j(5))
  c.lineTo(w / 2 + j(6), h / 2 - fold)
  c.lineTo(w / 2 - fold, h / 2)
  c.lineTo(-w * 0.2, h / 2 + j(7))
  c.lineTo(-w / 2 + j(8), h / 2 + j(9))
  c.closePath()
  softShadow(g, 0.26, 2, 0.6)
  fillIt(c, col)
  noShadow(c)
  // 折起来的那只角：一块略暗的三角，带一点阴影压在纸面上
  c.beginPath()
  c.moveTo(w / 2, h / 2 - fold)
  c.lineTo(w / 2 - fold, h / 2)
  c.lineTo(w / 2 - fold * 0.92, h / 2 - fold * 0.95)
  c.closePath()
  softShadow(g, 0.2, 1, 0.2)
  fillIt(c, '#E9E4DA')
  noShadow(c)
  inner()
  c.restore()
}

/** 牛皮纸条（02 底部）：上沿撕边带一圈浅色纸毛、纸面细纤维。x0..x1 × y0..y1 像素，col 纸色 */
function kraft(g: G, x0: number, y0: number, x1: number, y1: number, seed: number, k: number, col = '#C7A378'): void {
  if (k <= 0) return
  const c = g.c
  const step = 1.3 * g.u
  const n = Math.max(8, Math.ceil((x1 - x0) / step))
  const edge: Pt[] = []
  for (let i = 0; i <= n; i += 1) edge.push([x0 + ((x1 - x0) * i) / n, y0 + (hash(i, seed) - 0.5) * 1.6 * g.u + Math.sin(i * 0.37 + seed) * 0.6 * g.u])
  c.save()
  c.globalAlpha *= clamp(k * 1.5, 0, 1)
  c.translate(0, (1 - eo(k)) * (y1 - y0) * 0.4)
  c.beginPath()
  edge.forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py)))
  c.lineTo(x1, y1)
  c.lineTo(x0, y1)
  c.closePath()
  softShadow(g, 0.3, 1.6, -0.3)
  fillIt(c, col)
  noShadow(c)
  c.save()
  c.clip()
  for (let i = 0; i < 70; i += 1) {
    const fx = x0 + hash(i, seed + 3) * (x1 - x0)
    const fy = y0 + hash(i, seed + 5) * (y1 - y0)
    const L = (1 + hash(i, seed + 7) * 3) * g.u
    const ang = (hash(i, seed + 9) - 0.5) * 0.8
    c.beginPath()
    c.moveTo(fx, fy)
    c.lineTo(fx + Math.cos(ang) * L, fy + Math.sin(ang) * L)
    strokeIt(c, i % 3 ? 'rgba(110,72,36,0.16)' : 'rgba(255,240,215,0.22)', 0.18 * g.u)
  }
  c.restore()
  c.beginPath()
  edge.forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py)))
  strokeIt(c, 'rgba(250,243,230,0.9)', 0.55 * g.u)
  c.restore()
}

/** 五瓣小花（干花 / 黄花）：s 半径（单位） */
function bloom(g: G, x: number, y: number, s: number, petal: string, center: string, k: number, rot = 0): void {
  const kk = eb(k)
  if (kk <= 0) return
  const c = g.c
  const R = s * g.u * kk
  c.save()
  c.translate(x, y)
  c.rotate(((rot + wave(g, 5) * 3) * Math.PI) / 180)
  c.globalAlpha *= clamp(k * 2, 0, 1)
  softShadow(g, 0.16, 0.8, 0.2)
  for (let i = 0; i < 5; i += 1) {
    c.save()
    c.rotate((i / 5) * TAU)
    c.beginPath()
    c.ellipse(0, -R * 0.52, R * 0.36, R * 0.52, 0, 0, TAU)
    fillIt(c, petal)
    c.restore()
  }
  noShadow(c)
  c.beginPath()
  c.arc(0, 0, R * 0.24, 0, TAU)
  fillIt(c, center)
  c.restore()
}

/** 线描小花：五瓣空心花 + 弯茎 + 两片叶（18 右下 / 11 右下），按 k 画出来。x,y 花心，s 花半径（单位），stem 茎长（花半径的倍数） */
function lineFlower(g: G, x: number, y: number, s: number, col: string, k: number, lw = 0.3, stem = 3): void {
  if (k <= 0) return
  const c = g.c
  const R = s * g.u
  const kf = eo(sub(k, 0, 0.5))
  c.save()
  c.globalAlpha *= clamp(k * 2, 0, 1)
  c.translate(x, y)
  c.beginPath()
  for (let i = 0; i < 5; i += 1) {
    const a = (i / 5) * TAU - Math.PI / 2
    const px = Math.cos(a) * R * 0.55
    const py = Math.sin(a) * R * 0.55
    c.moveTo(px + R * 0.42 * kf, py)
    c.ellipse(px, py, R * 0.42 * kf, R * 0.42 * kf, 0, 0, TAU)
  }
  strokeIt(c, col, lw * g.u)
  c.beginPath()
  c.arc(0, 0, R * 0.16 * kf, 0, TAU)
  strokeIt(c, col, lw * g.u)
  const ks = sub(k, 0.3, 1)
  if (ks > 0) {
    const pts: Pt[] = []
    for (let i = 0; i <= 20; i += 1) {
      const t = (i / 20) * ks
      pts.push([Math.sin(t * 2.2) * R * 0.35, R + t * R * stem])
    }
    c.beginPath()
    pts.forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py)))
    strokeIt(c, col, lw * g.u)
    const twig = (t: number, side: number): void => {
      if (ks < t) return
      const [px, py] = pts[Math.round(t * 20)] ?? pts[pts.length - 1]
      c.beginPath()
      c.moveTo(px, py)
      c.quadraticCurveTo(px + side * R * 0.9, py - R * 0.6, px + side * R * 1.3, py - R * 0.2)
      c.quadraticCurveTo(px + side * R * 0.7, py + R * 0.15, px, py)
      strokeIt(c, col, lw * g.u)
    }
    twig(0.45, -1)
    twig(0.7, 1)
  }
  c.restore()
}

/** 细格纹（手账纸 / 方格便条）：在 (x,y,w,h) 像素框里每 step 单位一条线 */
function gridLines(g: G, x: number, y: number, w: number, h: number, step: number, col: string): void {
  const c = g.c
  const S = step * g.u
  c.save()
  c.beginPath()
  for (let xx = x + S; xx < x + w; xx += S) {
    c.moveTo(xx, y)
    c.lineTo(xx, y + h)
  }
  for (let yy = y + S; yy < y + h; yy += S) {
    c.moveTo(x, yy)
    c.lineTo(x + w, yy)
  }
  strokeIt(c, col, Math.max(0.6, 0.12 * g.u))
  c.restore()
}

// ═══════════════════════════════════════════════════════════════════

// 01 人物故事·滑动切换（368 × 734）：整屏口播 + 英文手写「Life」+ 纸飞机 + 三行小字；右侧竖滑杆；
// 底部四张白边缩略图（另四路素材）+「← ✦ →」+「向上滑动」，下半屏压暗
const TH1 = [0.027, 0.266, 0.511, 0.755]
pb({
  id: 'p07-swipe-story',
  name: '人物故事·滑动切换',
  anim: 'slideup',
  texts: [
    ['t', '英文手写', 'Life'],
    ['sub', '小字', 'is better\nwhen you\nare happy.'],
    ['hint', '底部提示', '向上滑动']
  ],
  cells: [host(), ...TH1.map((x) => cell(x, 0.681, 0.223, 0.166))],
  cellsWide: [host(), ...[0, 1, 2, 3].map((i) => cell(0.294 + i * 0.106, 0.62, 0.094, 0.222))],
  defaults: { round: 0.09 },
  over: (o, t, g) => {
    const r = ref(o, 368, 734)
    const sh = shade(o)
    scrim(o, 0, 0.34, 0.32 * sh)
    scrim(o, 1, 0.56, 0.86 * sh, '0,0,0', [1, 2, 3, 4])
    mod(o, 't', '英文手写 + 纸飞机', () => {
      const ink = pcol(o, 'tInk', '颜色', WHITE)
      title(g, t('t'), ...r.p(42, 96), SC(r.s(54), ink, { align: 'left', rot: -5 }), ap(o, 0.1, 0.7))
      dPlane(g, ...r.p(193, 81), 3.2, ink, ap(o, 0.6, 0.4), -16)
      swash(g, ...r.p(150, 112), ...r.p(196, 101), ink, ap(o, 0.7, 0.4), 0.45, 0.2)
    })
    mod(o, 'sub', '三行小字', () =>
      lines(g, t('sub'), ...r.p(42, 152), { ...BODY(r.s(21), pcol(o, 'subInk', '字色', WHITE), { family: FONT.en, ls: 0.06, align: 'left' }), lh: 1.25 }, ap(o, 0.5, 0.8))
    )
    mod(o, 'slider', '竖滑杆', () => {
      const [sx] = r.p(330, 0)
      slider(g, sx, r.p(0, 166)[1], r.p(0, 470)[1], pcol(o, 'sliderCol', '颜色', WHITE), ap(o, 0.3, 0.6))
    })
    photoEdge(o, g, [1, 2, 3, 4], 0.85, WHITE, ap(o, 0, 0.4))
    mod(o, 'hint', '滑动提示', () => {
      // 「← ✦ →」：比缩略图低一截，横屏跟着缩略图走
      const ink = pcol(o, 'hintInk', '颜色', WHITE)
      const th = cc(o, 1)
      const yA = Math.max(r.p(0, 655)[1], th.b + 6.5 * g.u)
      const kA = ap(o, 0.8, 0.5)
      const cx = o.w / 2
      dArrow(g, cx - 3.4 * g.u, yA, cx - 11.5 * g.u, yA, ink, kA, 0, 0.32)
      dArrow(g, cx + 3.4 * g.u, yA, cx + 11.5 * g.u, yA, ink, kA, 0, 0.32)
      dSparkle(g, cx, yA, 1.7, ink, kA)
      line(g, t('hint'), cx, yA + 8.4 * g.u, BODY(r.s(21), ink, { ls: 0.14 }), ap(o, 0.9, 0.5))
    })
  }
})

/** 竖向滑杆（01 右侧）：一根细虚线，上下各一颗白钮，下面那颗随时间慢慢上下滑 */
function slider(g: G, x: number, y0: number, y1: number, col: string, k: number): void {
  if (k <= 0) return
  const c = g.c
  c.save()
  c.globalAlpha *= clamp(k * 1.5, 0, 1)
  c.beginPath()
  c.moveTo(x, y0)
  c.lineTo(x, y0 + (y1 - y0) * eo(k))
  strokeIt(c, rgba(col, 0.8), 0.24 * g.u)
  // 杆上几小段亮一点的刻度
  c.beginPath()
  for (let i = 1; i < 9; i += 1) {
    const yy = y0 + ((y1 - y0) * (0.115 + i * 0.09)) * eo(k)
    c.moveTo(x, yy - 0.8 * g.u)
    c.lineTo(x, yy + 0.8 * g.u)
  }
  strokeIt(c, col, 0.42 * g.u)
  const knob = (f: number): void => {
    c.beginPath()
    c.ellipse(x, y0 + (y1 - y0) * f, 0.95 * g.u, 1.25 * g.u, 0, 0, TAU)
    fillIt(c, col)
  }
  knob(0.115)
  knob(0.9 + 0.02 * wave(g, 4))
  c.restore()
}

// 02 旅行日记·文字动画（362 × 734）：整屏风景 + 深色手写大标题逐字落下 + 英文手写 + 纸飞机；
// 底部一条撕边牛皮纸，压一张折角白便条（三行手写 + 小心 + 一道细线）
pb({
  id: 'p07-travel-diary',
  name: '旅行日记·文字动画',
  texts: [
    ['t', '标题', '旅行日记'],
    ['en', '英文手写', 'Travel Diary'],
    ['list', '便条（换行分行）', '去看山\n去看海\n去遇见更好的自己']
  ],
  cells: [host()],
  over: (o, t, g) => {
    const r = ref(o, 362, 734)
    scrim(o, 0, 0.3, 0.3 * shade(o, '顶部白雾'), '255,255,255')
    const box = mod(o, 't', '标题（逐字落下）', () =>
      charsIn(g, t('t'), ...r.p(35, 88), { size: r.s(62), family: FONT.kai, weight: 500, color: pcol(o, 'tInk', '字色', '#2A2A2A'), bold: 0.012 }, -3, ap(o, 0.1, 1.2), 'drop')
    )
    mod(o, 'en', '英文手写 + 纸飞机', () => {
      // 英文行跟着标题走（横屏 / 方屏里竖向比例变小，不按比例放会顶到标题上）
      const [ex, ey] = r.p(82, 150)
      const eb0 = title(g, t('en'), ex, Math.max(ey, box.y1 + 5.5 * g.u), SC(r.s(26), pcol(o, 'enInk', '字色', '#333333'), { align: 'left', rot: -6 }), ap(o, 0.9, 0.6))
      dPlane(g, eb0.x1 + 6 * g.u, eb0.y0 + 1.5 * g.u, 5, pcol(o, 'planeCol', '纸飞机颜色', '#2A2A2A'), ap(o, 1.2, 0.5), -12)
    })
    mod(o, 'kraft', '牛皮纸条', () => {
      const [, ky] = r.p(0, 560)
      kraft(g, -2 * g.u, ky, o.w + 2 * g.u, o.h + 2 * g.u, 5, ap(o, 0, 0.6), pcol(o, 'kraftCol', '颜色', '#C7A378'))
    })
    mod(o, 'list', '折角便条', () => {
      const [nx, ny] = r.p(182, 590)
      const NW = Math.min(r.s(327) * g.u, o.w * 0.92)
      // 便条高：参考格比 9:16 高，按单位算会显得太高 → 按画面高的比例取，但至少留得下三行字
      const NH = Math.min(r.s(200) * g.u, Math.max(0.275 * o.h, 44 * g.u))
      const kn = ap(o, 0.4, 0.8)
      const ink = pcol(o, 'listInk', '字色', '#383838')
      foldNote(g, nx, ny, NW, NH, -3, pcol(o, 'noteBg', '便条颜色', '#F8F5EE'), 4.6 * g.u, kn, () => {
        const rows = t('list').split('\n').slice(0, 4)
        const L = -NW / 2 + 10.2 * g.u
        const top = -NH / 2 + Math.max(9 * g.u, (NH - 27.6 * g.u) * 0.55) - Math.max(0, rows.length - 3) * 4.6 * g.u
        rows.forEach((row, i) => {
          line(g, row, L, top + i * 9.4 * g.u, { size: r.s(24), family: FONT.kai, weight: 600, color: ink, align: 'left', maxW: NW - 14 * g.u }, sub(kn, 0.35 + i * 0.12, 0.7 + i * 0.12))
        })
        dHeart(g, L + 57 * g.u, top - 0.4 * g.u, 2.4, ink, sub(kn, 0.8, 1), false, 'hand')
        const yl = top + rows.length * 9.4 * g.u - 1.8 * g.u
        swash(g, L, yl, L + 44 * g.u, yl - 0.4 * g.u, 'rgba(90,90,90,0.65)', sub(kn, 0.85, 1), 0.3, 0)
      })
    })
  }
})

// 03 过去与现在·对比转场（362 × 734）：一道斜撕纸缝把画面分成左右两格（左格去色 =「过去」、右格原色 =「现在」），
// 两边各一个深色手写字 + 小记号，中间两道白色弯箭头；底部两行白字 + 短线
const SEAM3: [number, number] = [0.61, 0.325]
pb({
  id: 'p07-past-now',
  name: '过去与现在·对比转场',
  anim: 'reveal',
  texts: [
    ['l', '左字', '过去'],
    ['r', '右字', '现在'],
    ['t', '底部两行', '同一个地方\n不同的我们']
  ],
  cells: [
    polyCell([[0, 0], [SEAM3[0], 0], [SEAM3[1], 1], [0, 1]]),
    polyCell([[SEAM3[0], 0], [1, 0], [1, 1], [SEAM3[1], 1]])
  ],
  over: (o, t, g) => {
    const r = ref(o, 362, 734)
    // 左格「过去」去色（0 = 原色）
    const gk = pnum(o, 'gray', '左格去色', 1, 0, 1, 0.01)
    if (gk > 0) filterCell(o, 0, `grayscale(${f3(gk)}) contrast(${f3(1 + 0.06 * gk)}) brightness(${f3(1 + 0.03 * gk)})`)
    scrim(o, 1, 0.66, 0.62 * shade(o))
    mod(o, 'seam', '撕纸缝', () => {
      const T = 2.2 * g.u
      seam(g, [SEAM3[0] * o.w, -T], [SEAM3[1] * o.w, o.h + T], 2.2, ap(o, 0, 0.6), true, 4, pcol(o, 'seamCol', '颜色', WHITE))
    })
    const tS = (ink: string): TitleOpt => ts.kai(r.s(40), ink, { weight: 700, bold: 0.03, rot: -4, shadow: 'rgba(255,255,255,0.35)' })
    mod(o, 'l', '左字 + 定位', () => {
      const ink = pcol(o, 'lInk', '字色', '#262626')
      const bl = title(g, t('l'), ...r.p(75, 130), tS(ink), ap(o, 0.3, 0.6))
      pinMark(g, (bl.x0 + bl.x1) / 2 + 2 * g.u, bl.y1 + 3.6 * g.u, 2.1, ink, ap(o, 0.7, 0.4))
    })
    mod(o, 'r', '右字 + 小三角', () => {
      const ink = pcol(o, 'rInk', '字色', '#262626')
      const br = title(g, t('r'), ...r.p(290, 136), tS(ink), ap(o, 0.6, 0.6))
      withK(g, ap(o, 1, 0.4), () => {
        const c = g.c
        const x = (br.x0 + br.x1) / 2 - 1 * g.u
        const y = br.y1 + 4 * g.u
        c.beginPath()
        c.moveTo(x - 2.4 * g.u, y - 1.8 * g.u)
        c.lineTo(x + 2.4 * g.u, y - 1.8 * g.u)
        c.lineTo(x, y + 2.1 * g.u)
        c.closePath()
        strokeIt(c, ink, 0.5 * g.u)
      })
    })
    mod(o, 'arrows', '两道弯箭头', () => {
      const col = pcol(o, 'arrowCol', '颜色', WHITE)
      const kA = ap(o, 0.9, 0.6)
      dArrow(g, ...r.p(142, 124), ...r.p(228, 120), col, kA, -0.32, 0.42)
      dArrow(g, ...r.p(238, 206), ...r.p(120, 214), col, ap(o, 1.1, 0.6), -0.32, 0.42)
    })
    mod(o, 't', '底部两行 + 短线', () => {
      const ink = pcol(o, 'tInk', '字色', WHITE)
      lines(g, t('t'), ...r.p(176, 603), { ...BODY(r.s(25), ink, { ls: 0.1 }), lh: 1.38 }, ap(o, 1, 0.8))
      const [lx, ly] = r.p(178, 690)
      swash(g, lx - 7.6 * g.u, ly, lx + 7.6 * g.u, ly, ink, ap(o, 1.4, 0.4), 0.32, 0)
    })
  }
})

// 04 多场景切换·竖向滚动（364 × 734）：五条圆角横幅（五路素材）从上到下排满，每条左下地名、右下小字；
// 右侧一根竖滚动轴，当前那颗圆点大一圈、随时间一条条往下走
const BANDS4: Array<[number, number]> = [
  [0.008, 0.188],
  [0.204, 0.188],
  [0.401, 0.19],
  [0.597, 0.19],
  [0.796, 0.19]
]
pb({
  id: 'p07-scroll-scenes',
  name: '多场景切换·竖向滚动',
  anim: 'slideup',
  texts: [
    ['labels', '左下地名（/分隔）', '海边/森林/城市/雪山/田野'],
    ['tags', '右下小字（/分隔）', '治愈/静谧/繁华/壮阔/浪漫']
  ],
  cells: BANDS4.map(([y, h]) => cell(0.012, y, 0.866, h)),
  defaults: { round: 0.085 },
  under: (o) => bgFill(pcol(o, 'bg', '底色', '#F3F5F8'))(o),
  over: (o, t, g) => {
    const r = ref(o, 364, 734)
    // 地名 / 小字是各条横幅自己的说明字（按格子定位，挪「图片格」时跟着走），不做元件，只给字色
    const labels = listOf(t('labels'))
    const tags = listOf(t('tags'))
    const tL: TS = { size: r.s(19), family: FONT.hei, weight: 700, color: pcol(o, 'labelInk', '地名字色', WHITE), shadow: 'rgba(0,0,0,0.55)', align: 'left', ls: 0.06 }
    const tagInk = pcol(o, 'tagInk', '小字字色', WHITE)
    BANDS4.forEach((_, i) => {
      const b = cc(o, i)
      const k = ap(o, 0.15 + i * 0.1, 0.5)
      if (labels[i]) line(g, labels[i], b.x + 3 * g.u, b.b - 3.8 * g.u, tL, k)
      if (tags[i]) line(g, tags[i], b.r - 3 * g.u, b.b - 3.8 * g.u, { ...tL, color: tagInk, size: r.s(16), weight: 600, align: 'right' }, k)
    })
    mod(o, 'rail', '滚动轴', () => {
      // 滚动轴：上端小点 + 第 2–5 条中线各一颗点，下端空心圈（参考图第一条那里没有点，上端点替它）
      const [rx, ry0] = r.p(346, 35)
      const stops = [ry0, ...BANDS4.slice(1).map((_, i) => cc(o, i + 1).cy)]
      const active = o.thumb ? 2 : Math.floor(ph(o, 7.5) * stops.length)
      rail(g, rx, stops, r.p(0, 694)[1], active, pcol(o, 'railCol', '颜色', '#34425C'), ap(o, 0.2, 0.7), pcol(o, 'bg', '底色', '#F3F5F8'))
    })
  }
})

/** 竖滚动轴（04）：细线 + 一串圆点（当前那颗大一圈带白环），第一颗是上端小点，y1 处一个空心圈（里面填底色 bg） */
function rail(g: G, x: number, ys: number[], y1: number, active: number, col: string, k: number, bg = '#F3F5F8'): void {
  if (k <= 0 || !ys.length) return
  const c = g.c
  const y0 = ys[0]
  c.save()
  c.globalAlpha *= clamp(k * 1.5, 0, 1)
  c.beginPath()
  c.moveTo(x, y0)
  c.lineTo(x, y0 + (y1 - y0) * eo(k))
  strokeIt(c, col, 0.45 * g.u)
  ys.forEach((yy, i) => {
    if (i === 0 && i !== active) {
      c.beginPath()
      c.arc(x, yy, 0.7 * g.u, 0, TAU)
      fillIt(c, col)
      return
    }
    const on = i === active
    c.beginPath()
    c.arc(x, yy, (on ? 1.55 : 1.05) * g.u, 0, TAU)
    softShadow(g, 0.12, 0.6, 0.1)
    fillIt(c, on ? col : '#7C8BA6')
    noShadow(c)
    c.beginPath()
    c.arc(x, yy, (on ? 0.6 : 0.42) * g.u, 0, TAU)
    fillIt(c, 'rgba(255,255,255,0.85)')
  })
  c.beginPath()
  c.arc(x, y1, 1.25 * g.u, 0, TAU)
  fillIt(c, bg)
  strokeIt(c, col, 0.3 * g.u)
  c.restore()
}

// 05 创意视觉·倾斜构图（362 × 734）：两道不平行的白斜线把画面切成三条（中间人物 = 口播、上天空、下花海），
// 左上英文手写「Summer Vibes」+ 双细线 + 太阳；右下手写两行 + 太阳 + 心
const L5A: [number, number] = [0.4035, 0.14]
const L5B: [number, number] = [0.8, 0.627]
pb({
  id: 'p07-tilt-bands',
  name: '创意视觉·倾斜构图',
  anim: 'slideright',
  texts: [
    ['en', '英文手写', 'Summer\nVibes'],
    ['t', '手写两行', '夏天的风\n很温柔']
  ],
  cells: [
    polyCell([[0, L5A[0]], [1, L5A[1]], [1, L5B[1]], [0, L5B[0]]], { anim: 'none' }),
    polyCell([[0, 0], [1, 0], [1, L5A[1]], [0, L5A[0]]]),
    polyCell([[0, L5B[0]], [1, L5B[1]], [1, 1], [0, 1]])
  ],
  over: (o, t, g) => {
    const r = ref(o, 362, 734)
    mod(o, 'seams', '两道白斜线', () => {
      const col = pcol(o, 'seamCol', '颜色', WHITE)
      const T = 2.2
      seam(g, [-2 * g.u, L5A[0] * o.h], [o.w + 2 * g.u, L5A[1] * o.h], T, ap(o, 0, 0.6), false, 3, col)
      seam(g, [-2 * g.u, L5B[0] * o.h], [o.w + 2 * g.u, L5B[1] * o.h], T, ap(o, 0.15, 0.6), false, 3, col)
    })
    mod(o, 'en', '英文手写 + 双细线', () => {
      const ink = pcol(o, 'enInk', '颜色', WHITE)
      const bx = title(g, t('en'), ...r.p(40, 100), SC(r.s(38), ink, { align: 'left', rot: -12, lh: 1.1, step: r.s(28) }), ap(o, 0.3, 0.8))
      const kS = ap(o, 0.9, 0.4)
      swash(g, bx.x0 + 9 * g.u, bx.y1 + 1.2 * g.u, bx.x1 - 1 * g.u, bx.y1 - 4.6 * g.u, ink, kS, 0.4, 0.2)
      swash(g, bx.x0 + 12 * g.u, bx.y1 + 2.6 * g.u, bx.x1 - 5 * g.u, bx.y1 - 2.4 * g.u, ink, kS, 0.3, 0.2)
    })
    mod(o, 'sun', '左上太阳', () => dSun(g, ...r.p(52, 206), 3.3, WHITE, ap(o, 1, 0.4)))
    mod(o, 't', '手写两行', () => title(g, t('t'), ...r.p(178, 602), HW(r.s(32), pcol(o, 'tInk', '字色', WHITE), { align: 'left', rot: -12, lh: 1.55, step: r.s(32) }), ap(o, 0.8, 0.8)))
    mod(o, 'sun2', '右下太阳', () => dSun(g, ...r.p(312, 526), 2.9, WHITE, ap(o, 1.2, 0.4)))
    mod(o, 'heart', '小心', () => dHeart(g, ...r.p(306, 690), 2.6, WHITE, ap(o, 1.4, 0.4), false, 'hand'))
  }
})

// 06 怀旧风格·复古胶片（368 × 674）：黑底整条胶片，两侧琥珀色齿孔 + 边码小字（齿孔慢慢往上走），
// 三格圆角画面（三路素材，统一压一层旧照片色），第一格里英文手写「Good Times」；底部「2024 · 记忆」
const FRAMES6: Array<[number, number]> = [
  [0.067, 0.282],
  [0.371, 0.249],
  [0.642, 0.245]
]
pb({
  id: 'p07-film-nostalgia',
  name: '怀旧风格·复古胶片',
  anim: 'slideup',
  texts: [
    ['t', '英文手写', 'Good\nTimes'],
    ['end', '底部', '2024 · 记忆']
  ],
  cells: FRAMES6.map(([y, h]) => cell(0.125, y, 0.75, h)),
  defaults: { round: 0.06 },
  under: (o) => {
    o.c.fillStyle = pcol(o, 'bg', '胶片底色', '#0B0B0B')
    o.c.fillRect(0, 0, o.w, o.h)
  },
  over: (o, t, g) => {
    const r = ref(o, 368, 674)
    // 两侧齿孔 + 边码（齿孔慢慢往上走）：一个元件。在格子外面，挪到上层画和原来垫在底层的画面一样
    mod(o, 'film', '胶片边', () => {
      const col = pcol(o, 'filmCol', '颜色', '#C99848')
      const sc = o.thumb ? 0 : o.t * 0.35
      filmEdge(o, 0.052, sc, col)
      filmEdge(o, 0.948, sc, col)
    })
    // 三格统一压一层旧照片色（0 = 原色）
    const tone = pnum(o, 'tone', '旧照片色', 1, 0, 2, 0.01)
    if (tone > 0) {
      const filter = `sepia(${f3(0.3 * tone)}) saturate(${f3(1 - 0.12 * tone)}) contrast(${f3(1 + 0.05 * tone)}) brightness(${f3(1 - 0.03 * tone)})`
      FRAMES6.forEach((_, i) => {
        const b = cc(o, i)
        grayRegion(o, b.x, b.y, b.w, b.h, filter)
      })
    }
    mod(o, 't', '英文手写', () => {
      const ink = pcol(o, 'tInk', '颜色', WHITE)
      const f = cc(o, 0)
      const k = ap(o, 0.3, 0.8)
      const bx = title(g, t('t'), f.x + 4.6 * g.u, f.y + f.h * 0.5, SC(r.s(36), ink, { align: 'left', rot: -8, lh: 1.15, step: r.s(10) }), k)
      swash(g, bx.x0 + 3 * g.u, bx.y1 + 0.4 * g.u, bx.x1, bx.y1 - 2.6 * g.u, ink, ap(o, 1, 0.4), 0.42, 0.2)
    })
    mod(o, 'end', '底部小字', () => {
      const last = cc(o, FRAMES6.length - 1)
      line(g, t('end'), o.w / 2, Math.max(r.p(0, 632)[1], last.b + 6 * g.u), BODY(r.s(17), pcol(o, 'endInk', '字色', WHITE), { weight: 600, ls: 0.12, shadow: undefined }), ap(o, 0.8, 0.6))
    })
  }
})

/** 胶片一侧（06）：琥珀细边的暗灰齿孔一列 + 边码小字，fx = 这一列中线在画面宽的比例，scroll = 往上走了几格，col 齿孔边 / 边码的颜色 */
function filmEdge(o: O, fx: number, scroll: number, col = '#C99848'): void {
  const c = o.c
  const u = o.u
  const x = fx * o.w
  const step = 6.4 * u
  const hw = 1.25 * u
  const hh = 1.9 * u
  const off = ((scroll * step) % step + step) % step
  c.save()
  for (let y = -step - off; y < o.h + step; y += step) {
    c.beginPath()
    rrSub(c, x - hw, y - hh, hw * 2, hh * 2, 0.45 * u)
    fillIt(c, '#1C1A17')
    strokeIt(c, rgba(col, 0.42), 0.16 * u)
  }
  c.fillStyle = rgba(col, 0.62)
  c.font = `700 ${(1.5 * u).toFixed(2)}px ${FONT.cond}`
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  let n = 0
  for (let y = -step * 2 - off; y < o.h + step * 2; y += step * 4) {
    c.save()
    c.translate(x + (fx < 0.5 ? 2.6 : -2.6) * u, y + step * 0.5)
    c.rotate(-Math.PI / 2)
    c.fillText(n % 2 ? '▸ 24A' : 'KODAK 400', 0, 0)
    c.restore()
    n += 1
  }
  c.restore()
}

// 07 人物+风景·竖屏拼接（362 × 674）：左边大幅人物（口播，顶上一层白雾托住字）+ 右列三张圆角风景；
// 左上深色手写两行（第二行缩进）
pb({
  id: 'p07-portrait-scenery',
  name: '人物+风景·竖屏拼接',
  texts: [['t', '手写两行', '和喜欢的风景\n在一起 ♡']],
  cells: [cell(0, 0, 0.637, 1), cell(0.655, 0.003, 0.32, 0.335), cell(0.655, 0.35, 0.32, 0.338), cell(0.655, 0.7, 0.32, 0.294)],
  defaults: { round: 0.05 },
  under: (o) => bgFill(pcol(o, 'bg', '底色', '#F6F7F9'))(o),
  over: (o, t, g) => {
    const r = ref(o, 362, 674)
    scrim(o, 0, 0.42, 0.78 * shade(o, '顶部白雾'), '255,255,255', [1, 2, 3])
    const hostR = cc(o, 0).r
    mod(o, 't', '手写两行', () =>
      title(g, t('t'), ...r.p(22, 72), HW(r.s(31), pcol(o, 'tInk', '字色', '#3A3A3A'), { align: 'left', rot: -12, lh: 1.42, step: r.s(48), maxW: hostR - 4 * g.u }), ap(o, 0.3, 0.9))
    )
  }
})

// 08 叠加小窗·画中画（362 × 674）：整屏风景（口播 / 主画面）+ 中间一扇白边小窗（第二路）；
// 四角取景框 + 左上 ● REC、左下红点 + 走动的时间码、右下角标；小窗下面两行白色手写
pb({
  id: 'p07-pip-window',
  name: '叠加小窗·画中画',
  texts: [
    ['t', '手写两行', '记录美好\n的瞬间 ♡'],
    ['q', '右下角标', '4K']
  ],
  cells: [host(), cell(0.238, 0.329, 0.646, 0.272, { mat: 'card', iso: true, anim: 'pop' })],
  defaults: { round: 0.02 },
  over: (o, t, g) => {
    const r = ref(o, 362, 674)
    const sh = shade(o)
    scrim(o, 1, 0.62, 0.45 * sh)
    scrim(o, 0, 0.14, 0.3 * sh)
    photoEdge(o, g, [1], 1.5, WHITE, ap(o, 0.1, 0.4))
    mod(o, 'corners', '取景框', () => {
      const [x0, y0] = r.p(12, 18)
      const [x1, y1] = r.p(350, 655)
      corners(g, x0, y0, x1 - x0, y1 - y0, 12, pcol(o, 'cornerCol', '颜色', WHITE), 1, ap(o, 0, 0.5))
    })
    mod(o, 'rec', 'REC 标志', () => recDot(g, ...r.p(38, 47), r.s(24), WHITE, 'REC', ap(o, 0.2, 0.4)))
    const kB = ap(o, 0.4, 0.5)
    mod(o, 'time', '红点 + 时间码', () => {
      withK(g, kB, () => {
        const [dx, dy] = r.p(35, 630)
        g.c.beginPath()
        g.c.arc(dx, dy, 1.25 * g.u, 0, TAU)
        fillIt(g.c, pcol(o, 'dotCol', '红点颜色', '#FF3B47'))
        strokeIt(g.c, WHITE, 0.32 * g.u)
      })
      const sec = 15 + (g.still ? 0 : Math.floor(o.t))
      const tc = `00:00:${String(sec % 60).padStart(2, '0')}`
      line(g, tc, ...r.p(48, 631), { size: r.s(14), family: FONT.mono, weight: 600, color: WHITE, align: 'left', shadow: SH }, kB)
    })
    mod(o, 'q', '右下角标', () => line(g, t('q'), ...r.p(332, 631), { size: r.s(15), family: FONT.cond, weight: 700, color: WHITE, align: 'right', shadow: SH }, kB))
    mod(o, 't', '手写两行', () => title(g, t('t'), ...r.p(40, 516), HW(r.s(36), pcol(o, 'tInk', '字色', WHITE), { align: 'left', rot: -13, lh: 1.32, step: r.s(86) }), ap(o, 0.5, 0.9)))
  }
})

// 09 极简风·纯文字（364 × 674）：整屏海上日落，只有一行白色手写 + 一行英文手写 + 两道细笔刷
pb({
  id: 'p07-pure-text',
  name: '极简风·纯文字',
  texts: [
    ['t', '手写标题', '去有风的地方'],
    ['en', '英文手写', 'Live a good life ♡']
  ],
  cells: [host()],
  over: (o, t, g) => {
    const r = ref(o, 364, 674)
    scrim(o, 0, 0.5, 0.26 * shade(o))
    mod(o, 't', '手写标题', () => title(g, t('t'), ...r.p(178, 192), HW(r.s(47), pcol(o, 'tInk', '字色', WHITE), { rot: -12, maxW: o.w * 0.88 }), ap(o, 0.1, 1)))
    mod(o, 'en', '英文手写', () => title(g, t('en'), ...r.p(172, 258), SC(r.s(23), pcol(o, 'enInk', '字色', WHITE), { rot: -8, maxW: o.w * 0.8 }), ap(o, 0.8, 0.6)))
    mod(o, 'swash', '两道细笔刷', () => {
      const col = pcol(o, 'swashCol', '颜色', WHITE)
      swash(g, ...r.p(78, 332), ...r.p(262, 296), col, ap(o, 1.2, 0.5), 0.42, 0.3)
      swash(g, ...r.p(150, 335), ...r.p(232, 319), col, ap(o, 1.35, 0.4), 0.3, 0.2)
    })
  }
})

// 10 关注订阅·互动引导（362 × 674）：整屏人物（口播，顶上白雾）+ 左上蓝色手写两行 + 蓝笔刷 + 心 + 黄皇冠；
// 右下一列白胶囊按钮（点赞 / 评论 / 分享，最后一颗黄色「订阅」）
pb({
  id: 'p07-follow-guide',
  name: '关注订阅·互动引导',
  a: '#2C4C8C',
  texts: [
    ['t', '标题', '喜欢的话\n记得关注哦！'],
    ['btns', '按钮（/分隔）', '点赞/评论/分享/订阅']
  ],
  cells: [host()],
  over: (o, t, g) => {
    const r = ref(o, 362, 674)
    scrim(o, 0, 0.38, 0.6 * shade(o, '顶部白雾'), '255,255,255')
    mod(o, 't', '标题 + 笔刷', () => {
      const col = o.a
      const { rows } = rowsAt(g, t('t'), spread([r.p(44, 84), r.p(52, 146)], r.s(44) * 1.3 * g.u), [r.s(44)], [-16], ts.kai(r.s(44), col, { weight: 700, bold: 0.03, maxW: o.w * 0.82 }), ap(o, 0.1, 1))
      // 笔刷压在最后一行底下：从行首往后扫到大约七成
      const last = rows[rows.length - 1]
      if (last) swash(g, ...onRow(g, last, -2, 8.6), ...onRow(g, last, (last.w / g.u) * 0.72, 8.6), col, ap(o, 1, 0.5), 1.5, 0.3)
    })
    mod(o, 'heart', '小心', () => dHeart(g, ...r.p(297, 150), 3.4, o.a, ap(o, 1.1, 0.4), false, 'hand'))
    mod(o, 'crown', '黄皇冠', () => dCrown(g, ...r.p(206, 202), 6.2, pcol(o, 'crownCol', '颜色', '#F2C744'), ap(o, 1.2, 0.4), false, 'rgba(255,214,77,0.16)'))
    mod(o, 'btns', '按钮列', () => {
      // 按钮列：放不下（方屏）就整列按比例收小，最后一颗不出画
      const items = listOf(t('btns')).slice(0, 5)
      const [bx, by] = r.p(200, 366)
      let H = r.s(60)
      let gap = Math.max(r.p(0, 444)[1] - by, (H + 3) * g.u)
      const need = (items.length - 1) * gap + (H / 2) * g.u
      const s = clamp((o.h - 3 * g.u - by) / Math.max(1, need), 0.6, 1)
      H *= s
      gap *= s
      const W = r.s(137) * s
      const look = { bg: rgba(pcol(o, 'btnBg', '按钮颜色', WHITE), 0.94), last: pcol(o, 'lastBg', '最后一颗颜色', '#FFD84D'), ink: pcol(o, 'btnInk', '字色', '#2B3550') }
      btnColumn(g, items, Math.min(bx, o.w - (W + 3) * g.u), by, gap, W, H, o.a, ap(o, 0.6, 0.9), look)
    })
  }
})

/**
 * 竖排一列白胶囊按钮（10）：图标 + 字，最后一颗是黄色（订阅）；从右边依次滑进来。x 左边、y0 第一颗中线、gap 像素，w/h 单位；
 * ink 图标色，look = 按钮底色 / 最后一颗底色 / 字色
 */
function btnColumn(
  g: G,
  items: string[],
  x: number,
  y0: number,
  gap: number,
  w: number,
  h: number,
  ink: string,
  k: number,
  look: { bg: string; last: string; ink: string } = { bg: 'rgba(255,255,255,0.94)', last: '#FFD84D', ink: '#2B3550' }
): void {
  const c = g.c
  const W = w * g.u
  const H = h * g.u
  items.forEach((label, i) => {
    const kk = eo(sub(k, i * 0.14, i * 0.14 + 0.5))
    if (kk <= 0) return
    const last = i === items.length - 1
    const y = y0 + i * gap
    const xx = x + (1 - kk) * 10 * g.u
    const fg = last ? INK : ink
    c.save()
    c.globalAlpha *= clamp(kk * 1.6, 0, 1)
    c.beginPath()
    rrSub(c, xx, y - H / 2, W, H, H / 2)
    softShadow(g, 0.16, 1.8, 0.5)
    fillIt(c, last ? look.last : look.bg)
    noShadow(c)
    const kind = solidByName(label, 'heart')
    const ix = xx + H * 0.6
    const ir = (H * 0.25) / g.u
    if (kind === 'chat' || kind === 'share') ico(g, kind, ix, y, ir, fg)
    else solid(g, kind, ix, y, ir, fg)
    line(g, label, xx + H * 1.12, y + 0.1 * g.u, { size: h * 0.36, family: FONT.hei, weight: 600, color: last ? INK : look.ink, align: 'left', maxW: W - H * 1.3 })
    c.restore()
  })
}

// 11 手账风·折叠纸张（368 × 632）：米色方格纸底 + 一张斜贴的白边照片（两条胶带）+ 黄花；
// 下面一张斜放的方格撕边便条（三行手写 + 小心），左边一朵干花压绿纸条，右下线描小花
pb({
  id: 'p07-paper-journal',
  name: '手账风·折叠纸张',
  anim: 'drop',
  texts: [['t', '便条（换行分行）', '生活\n很简单\n但很美好']],
  cells: [cell(0.16, 0.112, 0.72, 0.293, { rotate: -5, mat: 'polaroid', matPad: 0.08, matFoot: 1.35 })],
  defaults: { round: 0.01 },
  under: layered((o) => bgPaper(pcol(o, 'bg', '纸色', '#E9DDC8'), 'rgba(110,85,50,0.07)')(o), (o) => gridLines(gOf(o), 0, 0, o.w, o.h, 6.2, 'rgba(120,96,64,0.08)')),
  over: (o, t, g) => {
    const r = ref(o, 368, 632)
    mod(o, 'tape', '照片胶带', () => {
      tape(g, ...r.p(155, 48), 36, -8, rgba(pcol(o, 'tapeCol', '米色胶带', '#EEE2C6'), 0.86), ap(o, 0.1, 0.5))
      tape(g, ...r.p(292, 39), 9, 38, rgba(pcol(o, 'tape2Col', '青色胶带', '#76BAB0'), 0.8), ap(o, 0.2, 0.4))
    })
    mod(o, 'flower', '黄花', () => {
      const kF = ap(o, 0.5, 0.5)
      leaf(g, ...r.p(296, 236), 8, -150, '#7FA25E', kF)
      leaf(g, ...r.p(304, 248), 7, 150, '#93B26F', kF)
      leaf(g, ...r.p(306, 252), 9, 95, '#7FA25E', kF)
      bloom(g, ...r.p(305, 210), 8.5, pcol(o, 'petalCol', '花瓣颜色', '#F3C24D'), '#D98A2B', kF, 10)
    })
    mod(o, 't', '方格便条', () => {
      // 方格便条：参考位置在照片下沿稍压一点；方屏里照片相对变大，便条整张按剩下的高收小
      const photo = cc(o, 0)
      const [nx, ny0] = r.p(195, 418)
      const NW0 = r.s(280) * g.u
      const NH0 = r.s(317) * g.u
      const top = Math.max(ny0 - NH0 / 2, photo.b - 2 * g.u)
      const s = clamp((o.h - 2.5 * g.u - top) / NH0, 0.62, 1)
      const NW = NW0 * s
      const NH = NH0 * s
      const kn = ap(o, 0.3, 0.8)
      const ink = pcol(o, 'tInk', '字色', '#3A3A3A')
      gridNote(
        g,
        nx,
        top + NH / 2,
        NW,
        NH,
        -4,
        kn,
        () => {
          const rows = t('t').split('\n').slice(0, 4)
          const S = r.s(33) * s
          const lh = S * 1.5 * g.u
          const y0 = -NH / 2 + 22 * g.u * s
          rows.forEach((row, i) => line(g, row, 0, y0 + i * lh, { size: S, family: FONT.kai, weight: 700, bold: 0.025, color: ink, maxW: NW * 0.8 }, sub(kn, 0.3 + i * 0.15, 0.65 + i * 0.15)))
          dHeart(g, -2 * g.u * s, y0 + (rows.length - 1) * lh + 14 * g.u * s, 2.8 * s, ink, sub(kn, 0.85, 1), false, 'hand')
        },
        pcol(o, 'noteBg', '便条颜色', '#F8F6F0')
      )
    })
    mod(o, 'dried', '干花 + 绿纸条', () => {
      tape(g, ...r.p(64, 442), 16, 80, 'rgba(146,176,118,0.84)', ap(o, 0.5, 0.4))
      bloom(g, ...r.p(59, 370), 9.5, pcol(o, 'driedCol', '花瓣颜色', '#F2C6A4'), '#E59A55', ap(o, 0.6, 0.5), -12)
    })
    mod(o, 'sketch', '线描小花', () => {
      tape(g, ...r.p(312, 578), 14, -38, 'rgba(146,176,118,0.8)', ap(o, 0.7, 0.4))
      lineFlower(g, ...r.p(324, 470), 4.4, pcol(o, 'sketchCol', '颜色', '#4A4A4A'), ap(o, 0.8, 0.8), 0.32, 6.5)
    })
  }
})

/** 方格撕边便条（11）：x,y 中心，w,h 像素；inner 在便条坐标里画字（原点 = 中心），bg 纸色 */
function gridNote(g: G, x: number, y: number, w: number, h: number, rot: number, k: number, inner: () => void, bg = '#F8F6F0'): void {
  const kk = eb(sub(k, 0, 0.5))
  if (kk <= 0) return
  const c = g.c
  c.save()
  c.translate(x, y)
  c.rotate((rot * Math.PI) / 180)
  c.scale(0.85 + 0.15 * kk, 0.85 + 0.15 * kk)
  c.globalAlpha *= clamp(kk * 2, 0, 1)
  tornPath(c, -w / 2, -h / 2, w, h, 6, 0.9 * g.u, 1)
  softShadow(g, 0.22, 1.8, 0.5)
  fillIt(c, bg)
  noShadow(c)
  c.save()
  c.clip()
  gridLines(g, -w / 2, -h / 2, w, h, 3.4, 'rgba(140,128,110,0.16)')
  c.restore()
  inner()
  c.restore()
}

/** 一片叶子（实心）：从 (x,y) 朝 ang 度长出 len 单位 */
function leaf(g: G, x: number, y: number, len: number, ang: number, col: string, k: number): void {
  const kk = eb(k)
  if (kk <= 0) return
  const c = g.c
  const L = len * g.u * kk
  c.save()
  c.translate(x, y)
  c.rotate((ang * Math.PI) / 180)
  c.beginPath()
  c.moveTo(0, 0)
  c.quadraticCurveTo(L * 0.5, -L * 0.32, L, 0)
  c.quadraticCurveTo(L * 0.5, L * 0.32, 0, 0)
  fillIt(c, col)
  c.restore()
}

// 12 旅程记录·竖向时间线（362 × 632）：浅底 + 左边一根竖线四个节点；四张圆形照片（四路素材），
// 每张右边「DAY n」+ 行程；底部英文手写「Travel」+ 细线 + 纸飞机
const NODES12 = [0.114, 0.316, 0.519, 0.72]
pb({
  id: 'p07-day-timeline',
  name: '旅程记录·竖向时间线',
  anim: 'pop',
  texts: [
    ['days', '天数（/分隔）', 'DAY 1/DAY 2/DAY 3/DAY 4'],
    ['places', '行程（/分隔）', '出发 · 城市/山间 · 徒步/湖泊 · 露营/海边 · 日落'],
    ['en', '英文手写', 'Travel']
  ],
  cells: NODES12.map((y) => circleCell(0.337, y, 0.29)),
  under: (o) => bgFill(pcol(o, 'bg', '底色', '#F2F5F7'))(o),
  over: (o, t, g) => {
    const r = ref(o, 362, 632)
    const [lx] = r.p(35, 0)
    // 竖线 + 节点（节点按各张圆照片的高度落位）
    mod(o, 'line', '时间线', () => {
      const ink = pcol(o, 'lineCol', '颜色', '#3D4A63')
      const yTop = r.p(0, 20)[1]
      const yBot = r.p(0, 612)[1]
      const kL = ap(o, 0, 0.8)
      withK(g, kL, () => {
        g.c.beginPath()
        g.c.moveTo(lx, yTop)
        g.c.lineTo(lx, yTop + (yBot - yTop) * eo(kL))
        strokeIt(g.c, ink, 0.5 * g.u)
      })
      NODES12.forEach((_, i) => {
        const b = cc(o, i)
        const k = ap(o, 0.2 + i * 0.15, 0.5)
        withK(g, k, () => {
          g.c.beginPath()
          g.c.arc(lx, b.cy, 1.35 * g.u * eb(k), 0, TAU)
          fillIt(g.c, ink)
        })
      })
    })
    // 每张圆照片右边「DAY n」+ 行程：照片自己的说明字（跟着各自的照片走），不做元件，只给字色
    const days = listOf(t('days'))
    const places = listOf(t('places'))
    const dayInk = pcol(o, 'dayInk', '天数字色', '#3F5276')
    const placeInk = pcol(o, 'placeInk', '行程字色', '#4A5873')
    NODES12.forEach((_, i) => {
      const b = cc(o, i)
      const k = ap(o, 0.2 + i * 0.15, 0.5)
      const tx = b.r + 7.2 * g.u
      if (days[i]) line(g, days[i], tx, b.cy - 3.9 * g.u, { size: r.s(18), family: FONT.en, weight: 600, color: dayInk, align: 'left', ls: 0.05 }, k)
      if (places[i]) line(g, places[i], tx, b.cy + 4.4 * g.u, { size: r.s(16), family: FONT.hei, weight: 500, color: placeInk, align: 'left', ls: 0.1 }, k)
    })
    mod(o, 'en', '英文手写 + 纸飞机', () => {
      const ink = pcol(o, 'enInk', '颜色', '#3A3A3A')
      const bx = title(g, t('en'), ...r.p(116, 573), SC(r.s(33), ink, { align: 'left', rot: -6 }), ap(o, 1, 0.7))
      swash(g, bx.x0 - 1 * g.u, bx.y1 + 0.6 * g.u, bx.x0 + (bx.x1 - bx.x0) * 0.55, bx.y1 - 0.2 * g.u, rgba(ink, 0.7), ap(o, 1.5, 0.4), 0.32, 0.1)
      dPlane(g, bx.x1 + 8 * g.u, bx.y0 + 2 * g.u, 4.6, ink, ap(o, 1.6, 0.5), -20, 5, true)
    })
  }
})

// 13 清新文艺·主题色块（362 × 632）：白底网格拼贴——花 / 天空 / 人物（口播）/ 竖长海面 / 一小条青色水面五格，
// 左边一列莫兰迪蓝色卡圆点 + 淡绿色块，右边米色块上英文手写「Blue Sky」，左下两行手写
const DOTS13: Array<[number, string]> = [
  [0.365, '#A8C8E2'],
  [0.428, '#7FAEDA'],
  [0.488, '#97A8BF'],
  [0.558, '#ECE3DA'],
  [0.722, '#2F78A8'],
  [0.771, '#CBD1AE']
]
pb({
  id: 'p07-color-blocks',
  name: '清新文艺·主题色块',
  anim: 'pop',
  texts: [
    ['en', '色块手写', 'Blue\nSky'],
    ['t', '左下手写', '和阳光\n一起出发 ♡']
  ],
  cells: [
    cell(0.243, 0.324, 0.365, 0.348),
    cell(0.097, 0.028, 0.414, 0.276),
    cell(0.539, 0.028, 0.428, 0.272),
    cell(0.641, 0.573, 0.34, 0.373),
    cell(0.243, 0.688, 0.365, 0.111)
  ],
  defaults: { round: 0.03 },
  // 白底和三块主题色块是网格拼贴的底（垫在格子之间），只给颜色
  under: (o) => {
    const c = o.c
    c.fillStyle = pcol(o, 'bg', '底色', '#FFFFFF')
    c.fillRect(0, 0, o.w, o.h)
    c.fillStyle = pcol(o, 'blockL', '左列色块', '#EEF1F1')
    c.fillRect(0, 0.324 * o.h, 0.207 * o.w, 0.348 * o.h)
    c.fillStyle = pcol(o, 'blockG', '淡绿色块', '#D3E5D1')
    c.fillRect(0.092 * o.w, 0.546 * o.h, 0.12 * o.w, 0.128 * o.h)
    c.fillStyle = pcol(o, 'blockB', '米色块', '#F4EFE3')
    c.fillRect(0.641 * o.w, 0.324 * o.h, 0.34 * o.w, 0.23 * o.h)
  },
  over: (o, t, g) => {
    const r = ref(o, 362, 632)
    mod(o, 'dots', '色卡圆点', () =>
      DOTS13.forEach(([fy, col], i) => {
        const k = eb(ap(o, 0.2 + i * 0.08, 0.4))
        if (k <= 0) return
        const [x, y] = r.p(30, fy * 632)
        g.c.beginPath()
        g.c.arc(x, y, 4 * g.u * k, 0, TAU)
        fillIt(g.c, col)
      })
    )
    mod(o, 'en', '色块手写', () => title(g, t('en'), ...r.p(250, 246), SC(r.s(38), pcol(o, 'enInk', '字色', '#2B2B2B'), { align: 'left', lh: 1.15, step: r.s(18) }), ap(o, 0.5, 0.7)))
    mod(o, 't', '左下手写', () => title(g, t('t'), ...r.p(35, 547), HW(r.s(25), pcol(o, 'tInk', '字色', '#6E7C8C'), { align: 'left', lh: 1.45, weight: 600 }), ap(o, 0.8, 0.7)))
  }
})

// 14 视觉冲击·文字遮罩（364 × 632）：底下整屏人物（口播）压暗，上面一层第二路素材只从超大窄粗体字里透出来；
// 字下面一行白字 + 短线。镂空字可改（格子遮罩和压暗层读同一个文案）
const MASK_FONT = 'Impact,Haettenschweiler,"Arial Narrow",Bahnschrift,sans-serif'
type Rect = { x: number; y: number; w: number; h: number }
/** 镂空字的外框（像素）：竖屏照参考图（宽 0.887、高 = 宽 / 1.47），横屏 / 方屏按高收住 */
function maskBox(w: number, h: number): Rect {
  const bw = Math.min(w * 0.887, h * 0.6 * 1.47)
  const bh = bw / 1.47
  return { x: w * 0.477 - bw / 2, y: h * 0.459 - bh / 2, w: bw, h: bh }
}
/** 把字铺满外框画出来（横竖分别拉伸成海报那种窄长粗体），用当前 fillStyle */
function maskText(c: CanvasRenderingContext2D, text: string, b: Rect): void {
  if (!text.trim()) return
  c.save()
  c.font = `900 100px ${MASK_FONT}`
  c.textAlign = 'left'
  c.textBaseline = 'alphabetic'
  const m = c.measureText(text)
  const tw = Math.max(1, m.actualBoundingBoxLeft + m.actualBoundingBoxRight)
  const th = Math.max(1, m.actualBoundingBoxAscent + m.actualBoundingBoxDescent)
  c.translate(b.x, b.y)
  c.scale(b.w / tw, b.h / th)
  c.fillText(text, m.actualBoundingBoxLeft, m.actualBoundingBoxAscent)
  c.restore()
}

/**
 * 镂空字是元件「镂空字」（key mask）：字不在装饰层里画，而是画在格子遮罩（travelMask，split.ts 调）和压暗层（darkOutside）里，
 * 不经过 mod() 的画布变换 —— 这两处自己读 m_mask_* 参数，按和 mod() 一样的算法变换（显示 / 不透明度 / 位移按画面比例 /
 * 缩放、旋转绕字框中心）。over 里那一句 mod() 只登记这一节参数、给出元件的外接框（字框），不出像素。
 */
type MaskXf = { on: boolean; o: number; x: number; y: number; s: number; r: number }
const maskXf = (p: MotionValues): MaskXf => ({
  on: boolParam(p, modKey('mask', 'on'), true),
  o: numParam(p, modKey('mask', 'o'), 1),
  x: numParam(p, modKey('mask', 'x'), 0),
  y: numParam(p, modKey('mask', 'y'), 0),
  s: numParam(p, modKey('mask', 's'), 1),
  r: numParam(p, modKey('mask', 'r'), 0)
})
/** 按镂空字元件的参数把 c 变换到位（同 layoutMods 的 mod()）；隐藏 / 全透明返回 false（不用画字） */
function maskTurn(c: CanvasRenderingContext2D, m: MaskXf, w: number, h: number, b: Rect): boolean {
  if (!m.on || m.o <= 0.001) return false
  if (m.o < 0.999) c.globalAlpha *= m.o
  if (m.x || m.y) c.translate(m.x * w, m.y * h)
  const scaled = Math.abs(m.s - 1) > 1e-6
  if (scaled || Math.abs(m.r) > 1e-6) {
    const cx = b.x + b.w / 2
    const cy = b.y + b.h / 2
    c.translate(cx, cy)
    if (m.r) c.rotate((m.r * Math.PI) / 180)
    if (scaled) c.scale(Math.max(0.001, m.s), Math.max(0.001, m.s))
    c.translate(-cx, -cy)
  }
  return true
}
const travelMask: SplitMask = (c, w, h, values) => {
  const b = maskBox(w, h)
  c.save()
  if (maskTurn(c, maskXf(values), w, h, b)) maskText(c, strParam(values, 't', 'TRAVEL'), b)
  c.restore()
}

/** 镂空字外面压一层暗（字里不压）：离屏画一层半透明黑 + 四角更暗，再把字挖掉贴回来（字的位置跟着「镂空字」元件） */
function darkOutside(o: O, text: string, a: number): void {
  if (a <= 0.002) return
  const d = plate('dark', o.w, o.h)
  if (!d) return
  d.fillStyle = `rgba(10,8,8,${a.toFixed(3)})`
  d.fillRect(0, 0, o.w, o.h)
  const vg = d.createRadialGradient(o.w / 2, o.h * 0.46, Math.min(o.w, o.h) * 0.3, o.w / 2, o.h * 0.46, Math.hypot(o.w, o.h) * 0.62)
  vg.addColorStop(0, 'rgba(0,0,0,0)')
  vg.addColorStop(1, `rgba(0,0,0,${(a * 1.1).toFixed(3)})`)
  d.fillStyle = vg
  d.fillRect(0, 0, o.w, o.h)
  const b = maskBox(o.w, o.h)
  d.save()
  if (maskTurn(d, maskXf(o.p), o.w, o.h, b)) {
    d.globalCompositeOperation = 'destination-out'
    d.fillStyle = '#000000'
    maskText(d, text, b)
  }
  d.restore()
  o.c.drawImage(d.canvas, 0, 0, d.canvas.width, d.canvas.height, 0, 0, d.canvas.width, d.canvas.height)
}

pb({
  id: 'p07-text-mask',
  name: '视觉冲击·文字遮罩',
  texts: [
    ['t', '镂空字', 'TRAVEL'],
    ['sub', '底部', '在路上 · 遇见更好的自己']
  ],
  cells: [host(), cell(0, 0, 1, 1, { mask: travelMask, anim: 'fade' })],
  over: (o, t, g) => {
    const r = ref(o, 364, 632)
    // 只登记 + 量字框（透明填充不出像素）；字本身见 maskXf
    mod(o, 'mask', '镂空字', () => {
      const b = maskBox(o.w, o.h)
      o.c.save()
      o.c.beginPath()
      o.c.rect(b.x, b.y, b.w, b.h)
      o.c.fillStyle = 'rgba(0,0,0,0)'
      o.c.fill()
      o.c.restore()
    })
    darkOutside(o, t('t'), 0.42 * shade(o) * ap(o, 0, 0.8))
    mod(o, 'sub', '底部小字 + 短线', () => {
      const ink = pcol(o, 'subInk', '字色', WHITE)
      line(g, t('sub'), ...r.p(182, 548), BODY(r.s(16), ink, { ls: 0.1 }), ap(o, 0.6, 0.6))
      const [lx, ly] = r.p(182, 588)
      swash(g, lx - 4.5 * g.u, ly, lx + 4.5 * g.u, ly, ink, ap(o, 0.9, 0.4), 0.3, 0)
    })
  }
})

// 15 动静结合·分屏对角线（362 × 632）：一道白斜线从左上斜到右下，上格城市夜景（第二路）、下格人物（口播）；
// 左上英文手写三行「City & Nature.」+ 心 + 小箭头
const L15: [number, number] = [0.254, 0.761]
/** 线段 a→b 两头各往外延长 e 像素（分隔线画出画面外，不在边上露头） */
const ext = (a: Pt, b: Pt, e: number): [Pt, Pt] => {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
  const ux = (b[0] - a[0]) / L
  const uy = (b[1] - a[1]) / L
  return [[a[0] - ux * e, a[1] - uy * e], [b[0] + ux * e, b[1] + uy * e]]
}
pb({
  id: 'p07-diagonal-split',
  name: '动静结合·分屏对角线',
  texts: [['en', '英文手写', 'City\n&\nNature.']],
  cells: [polyCell([[0, L15[0]], [1, L15[1]], [1, 1], [0, 1]]), polyCell([[0, 0], [1, 0], [1, L15[1]], [0, L15[0]]])],
  over: (o, t, g) => {
    const r = ref(o, 362, 632)
    scrim(o, 0, 0.32, 0.25 * shade(o))
    mod(o, 'seam', '斜白线', () => seam(g, ...ext([0, L15[0] * o.h], [o.w, L15[1] * o.h], 4 * g.u), 3.2, ap(o, 0, 0.6), false, 3, pcol(o, 'seamCol', '颜色', WHITE)))
    mod(o, 'en', '英文手写', () =>
      rowsAt(g, t('en'), spread([r.p(52, 76), r.p(100, 120), r.p(76, 166)], r.s(40) * 0.95 * g.u, -6), [r.s(40), r.s(26), r.s(38)], [-6], SC(r.s(40), pcol(o, 'enInk', '字色', WHITE)), ap(o, 0.3, 1))
    )
    mod(o, 'heart', '小心', () => dHeart(g, ...r.p(138, 202), 3.6, WHITE, ap(o, 1.2, 0.4), false, 'hand'))
    mod(o, 'arrow', '小箭头', () => dArrow(g, ...r.p(142, 72), ...r.p(164, 57), WHITE, ap(o, 1.1, 0.3), 0, 0.32))
  }
})

// 16 突出主体·背景虚化（368 × 618）：整屏人物（口播），画面四周按径向渐渐虚掉、中间人物保持清楚；左上白色手写两行 + 细线 + 小闪光
pb({
  id: 'p07-bokeh-focus',
  name: '突出主体·背景虚化',
  texts: [['t', '手写两行', '有些美好\n值得被看见 ♡']],
  cells: [host()],
  over: (o, t, g) => {
    const r = ref(o, 368, 618)
    // 虚化强度（模糊半径）和清晰范围（中间不虚的那一圈有多大）
    const amt = pnum(o, 'blur', '虚化强度', 1.6, 0, 4, 0.05)
    const f = pnum(o, 'focus', '清晰范围', 1, 0.3, 2, 0.01)
    edgeBlur(o, 0.5, 0.62, 0.16 * f, 0.56 * f, amt * ap(o, 0, 1))
    scrim(o, 0, 0.3, 0.22 * shade(o))
    mod(o, 't', '手写两行 + 闪光', () => {
      const ink = pcol(o, 'tInk', '字色', WHITE)
      const { box } = rowsAt(g, t('t'), spread([r.p(57, 76), r.p(88, 126)], r.s(34) * 1.3 * g.u), [r.s(34)], [-12], HW(r.s(34), ink), ap(o, 0.3, 1))
      const k = ap(o, 1.1, 0.5)
      const W = box.x1 - box.x0
      const ly = Math.max(r.p(0, 153)[1], box.y1 + 1.5 * g.u)
      swash(g, box.x0 + W * 0.42, ly, box.x0 + W * 0.66, ly - 1.4 * g.u, ink, k, 0.3, 0.1)
      dSparkle(g, box.x0 + W * 0.71, ly - 1.6 * g.u, 1.4, ink, k)
    })
  }
})

/**
 * 径向虚化（16）：画面缩到 1/4 模糊一遍，按径向渐变留出中间（r0 以内全清楚、r1 以外全虚），再贴回来。
 * fx,fy 中心（画面比例），r0/r1 半径（长边比例），amt 模糊半径（短边 %）
 */
function edgeBlur(o: O, fx: number, fy: number, r0: number, r1: number, amt: number): void {
  if (amt <= 0.01) return
  const src = srcRect(o)
  if (!src) return
  const q = 4
  const W = o.w / q
  const H = o.h / q
  const b = plate('blur', W, H)
  if (!b) return
  const blurPx = (amt * Math.min(W, H)) / 100
  const pad = blurPx * 2
  b.filter = `blur(${blurPx.toFixed(2)}px)`
  try {
    b.drawImage(o.c.canvas as CanvasImageSource, src[0], src[1], src[2], src[3], -pad, -pad, W + pad * 2, H + pad * 2)
  } catch {
    return
  }
  b.filter = 'none'
  b.globalCompositeOperation = 'destination-in'
  const M = Math.max(W, H)
  const gr = b.createRadialGradient(fx * W, fy * H, r0 * M, fx * W, fy * H, r1 * M)
  gr.addColorStop(0, 'rgba(0,0,0,0)')
  gr.addColorStop(0.6, 'rgba(0,0,0,0.7)')
  gr.addColorStop(1, 'rgba(0,0,0,1)')
  b.fillStyle = gr
  b.fillRect(0, 0, W + 1, H + 1)
  b.globalCompositeOperation = 'source-over'
  o.c.save()
  o.c.imageSmoothingEnabled = true
  o.c.drawImage(b.canvas, 0, 0, b.canvas.width, b.canvas.height, 0, 0, o.w, o.h)
  o.c.restore()
}

// 17 趣味表达·动态文字（362 × 618）：整屏人物（口播）+ 两行白色手写逐字弹出、出场后字字轻轻起伏；纸飞机带虚线尾迹 + 两颗小闪光
pb({
  id: 'p07-motion-text',
  name: '趣味表达·动态文字',
  texts: [
    ['t1', '第一行', '出发吧！'],
    ['t2', '第二行', '去看更大的世界']
  ],
  cells: [host()],
  over: (o, t, g) => {
    const r = ref(o, 362, 618)
    scrim(o, 0, 0.36, 0.25 * shade(o))
    const st = (color: string): TS => ({ size: r.s(44), family: FONT.kai, weight: 600, color, bold: 0.016, shadow: SH })
    const [p1, p2] = spread([r.p(58, 111), r.p(36, 177)], r.s(44) * 1.3 * g.u, -16)
    mod(o, 't1', '第一行（逐字弹出）', () => charsIn(g, t('t1'), ...p1, st(pcol(o, 't1Ink', '字色', WHITE)), -16, ap(o, 0.1, 0.9), 'pop', true))
    mod(o, 't2', '第二行（逐字弹出）', () => charsIn(g, t('t2'), ...p2, st(pcol(o, 't2Ink', '字色', WHITE)), -16, ap(o, 0.6, 1.1), 'pop', true))
    // 纸飞机和两颗小闪光一起（闪光只有几个像素大，单独一个元件几乎看不出来）
    mod(o, 'plane', '纸飞机 + 小闪光', () => {
      const col = pcol(o, 'planeCol', '颜色', WHITE)
      dPlane(g, ...r.p(292, 196), 5.2, col, ap(o, 1.5, 0.7), -24, 9)
      dSparkle(g, ...r.p(232, 208), 1, col, ap(o, 1.7, 0.3))
      dSparkle(g, ...r.p(244, 74), 0.9, col, ap(o, 1.8, 0.3), 0.5)
    })
  }
})

// 18 创意构图·形状蒙版（362 × 618）：浅纸底，一张四瓣花形（四个圆的并集）的照片；下面绿灰色手写 + 绿笔刷 + 线描小花
/**
 * 四瓣花形轮廓：几个圆的并集（比例点，竖屏设计稿）。cx 横向比例、cy 竖向比例；R 瓣半径；
 * lobes 瓣心相对中心的偏移，和 R 一样按画面宽的比例（每个瓣都要盖住中心，轮廓才能按角度一圈扫出来）
 */
function cloverPts(cx: number, cy: number, R: number, lobes: Array<[number, number]>, n = 160): Array<[number, number]> {
  const ky = 9 / 16
  const cs = lobes
  const out: Array<[number, number]> = []
  for (let i = 0; i < n; i += 1) {
    const a = (i / n) * TAU
    const ux = Math.cos(a)
    const uy = Math.sin(a)
    let best = 0
    for (const [px, py] of cs) {
      const b = ux * px + uy * py
      const disc = b * b - (px * px + py * py) + R * R
      if (disc >= 0) best = Math.max(best, b + Math.sqrt(disc))
    }
    out.push([cx + ux * best, cy + uy * best * ky])
  }
  return out
}
pb({
  id: 'p07-shape-mask',
  name: '创意构图·形状蒙版',
  anim: 'zoom',
  texts: [['t', '手写', '生活很美好 ♡']],
  // 参考图四瓣整体歪了十来度：瓣心 (±0.152, ±0.249) 转 -12°
  cells: [polyCell(cloverPts(0.505, 0.38, 0.295, [[-0.2006, -0.212], [0.0969, -0.275], [-0.0969, 0.275], [0.2006, 0.212]]), { iso: true })],
  under: (o) => bgPaper(pcol(o, 'bg', '纸色', '#F4F4F0'), 'rgba(120,120,100,0.05)')(o),
  over: (o, t, g) => {
    const r = ref(o, 362, 618)
    mod(o, 't', '手写 + 笔刷', () => {
      // 字放在花形下面（方屏 / 横屏里花形相对变大，按比例放会压上去）；横屏放左下角
      const shape = cc(o, 0)
      // 方屏 / 横屏下面空得少：字放平一点贴底，免得斜上去的右半截顶进花瓣
      const tall = o.h > o.w * 1.4
      const [tx0, ty0] = r.p(40, 492)
      const [tx, ty] = wide(o) ? P(o, 0.05, 0.86) : tall ? [tx0, Math.max(ty0, shape.b + 8 * g.u)] : [tx0, o.h - 8 * g.u]
      const rot = tall ? -14 : -6
      const b = title(g, t('t'), tx, ty, HW(r.s(40), pcol(o, 'tInk', '字色', '#6F8A5E'), { align: 'left', rot, maxW: o.w * 0.8 }), ap(o, 0.4, 0.9))
      const L = (b.x1 - b.x0) * 0.6
      swash(g, b.x0 + 3 * g.u, b.y1 + 0.8 * g.u, b.x0 + 3 * g.u + L, b.y1 + 0.8 * g.u - L * Math.tan((-rot * Math.PI) / 180), pcol(o, 'swashCol', '笔刷颜色', '#8FAE7E'), ap(o, 1.2, 0.4), 0.55, 0.1)
    })
    mod(o, 'flower', '线描小花', () => lineFlower(g, ...r.p(310, 520), 4.2, pcol(o, 'flowerCol', '颜色', '#7A7A72'), ap(o, 1, 0.9), 0.3, 3.4))
  }
})

// 19 电影感·滤镜调色（364 × 618）：整屏海边背影（口播），压一层电影感调色（上青下暖 + 四角压暗）；
// 英文手写两行「The Next Chapter」+ 一行小字 + 短线
pb({
  id: 'p07-film-grade',
  name: '电影感·滤镜调色',
  texts: [
    ['en', '英文手写', 'The\nNext Chapter'],
    ['sub', '小字', '下一章 · 更好的我们']
  ],
  cells: [host()],
  over: (o, t, g) => {
    const r = ref(o, 364, 618)
    filmGrade(o, ap(o, 0, 1), pnum(o, 'grade', '调色浓度', 1, 0, 1, 0.01), shade(o, '四角压暗'))
    const { box } = mod(o, 'en', '英文手写', () =>
      rowsAt(g, t('en'), spread([r.p(86, 97), r.p(56, 165)], r.s(38) * 1.25 * g.u, -14), [r.s(38)], [-14], SC(r.s(38), pcol(o, 'enInk', '字色', WHITE)), ap(o, 0.3, 1))
    )
    mod(o, 'sub', '小字 + 短线', () => {
      const ink = pcol(o, 'subInk', '字色', WHITE)
      const [sx, sy] = r.p(171, 213)
      const yS = Math.max(sy, box.y1 + 4 * g.u)
      title(g, t('sub'), sx, yS, { ...BODY(r.s(16), ink, { ls: 0.12 }), rot: -9 }, ap(o, 1, 0.6))
      const lx = r.p(176, 0)[0]
      const ly = yS + 7.8 * g.u
      swash(g, lx - 3.8 * g.u, ly, lx + 3.8 * g.u, ly, ink, ap(o, 1.3, 0.4), 0.3, 0)
    })
  }
})

/** 电影感调色（19）：柔光叠一层「上青、中暖、下青」的渐变（浓度 grade）+ 四角压暗（浓度 × sh） */
function filmGrade(o: O, k: number, grade = 1, sh = 1): void {
  if (k <= 0) return
  const c = o.c
  c.save()
  c.globalAlpha *= clamp(k, 0, 1)
  if (grade > 0) {
    c.save()
    if (grade < 1) c.globalAlpha *= grade
    c.globalCompositeOperation = 'soft-light'
    const gr = c.createLinearGradient(0, 0, 0, o.h)
    gr.addColorStop(0, 'rgba(20,96,124,0.85)')
    gr.addColorStop(0.5, 'rgba(236,140,62,0.7)')
    gr.addColorStop(1, 'rgba(16,70,96,0.8)')
    c.fillStyle = gr
    c.fillRect(0, 0, o.w, o.h)
    c.restore()
  }
  const vg = c.createRadialGradient(o.w / 2, o.h / 2, Math.min(o.w, o.h) * 0.36, o.w / 2, o.h / 2, Math.hypot(o.w, o.h) * 0.6)
  vg.addColorStop(0, 'rgba(0,0,0,0)')
  vg.addColorStop(1, `rgba(0,0,0,${0.42 * sh})`)
  c.fillStyle = vg
  c.fillRect(0, 0, o.w, o.h)
  c.restore()
}

// 20 极简大图·竖向全屏（362 × 618）：整屏山湖栈桥，白色手写两行（第二行大一号）+ 小心
pb({
  id: 'p07-big-photo',
  name: '极简大图·竖向全屏',
  texts: [['t', '手写两行', '愿你\n所见皆美好']],
  cells: [host()],
  over: (o, t, g) => {
    const r = ref(o, 362, 618)
    scrim(o, 0, 0.36, 0.28 * shade(o))
    const { box } = mod(o, 't', '手写两行', () =>
      rowsAt(g, t('t'), spread([r.p(80, 111), r.p(105, 165)], r.s(44) * 1.3 * g.u), [r.s(44)], [-14], HW(r.s(44), pcol(o, 'tInk', '字色', WHITE)), ap(o, 0.2, 1))
    )
    mod(o, 'heart', '小心', () => dHeart(g, box.x0 + (box.x1 - box.x0) * 0.42, box.y1 + 4.4 * g.u, 4.2, pcol(o, 'heartCol', '颜色', WHITE), ap(o, 1.2, 0.4), false, 'hand'))
  }
})
