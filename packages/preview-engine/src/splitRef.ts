/**
 * 参考版式分屏（视频效果 → 分屏）：照着「排版参考1/分屏」里 14 张合集图逐款复刻的成品分屏。
 *
 * 和 split.ts 里的通用分屏不同，这里每一款都是「格子 + 装饰」的完整设计：
 * 霓虹渐变边框、手写英文、REC、胶带标签、VS、时间轴、聊天气泡、胶片孔、播放器 UI、地图路线……
 * 格子走自定义分屏通道（registerCustomSplitLayout），装饰画在 paintUnderlay / paintOverlay。
 *
 * 坐标：格子用画面比例 0..1（按 9:16 竖屏设计，横屏同样成立只是拉伸）；
 * 装饰用 u = 画面短边 / 100。id 会存进工程（fx-split-ref-<layout>），发布后不能改名。
 */
import { mod, modParamDefs, noteAccent, pcol, pnum, probeMods, psel, ptog, type ModProbe } from './layoutMods'
import { boolParam, numParam, strParam, type MotionParamDef, type MotionValues } from './motionParams'
import { registerCustomSplitLayout, splitCells, type CustomSplitCell, type SplitCell } from './split'

// 元件（位置 / 大小 / 旋转 / 颜色可调的一组装饰）和这一款自己的小参数，见 layoutMods.ts
export { mod, pcol, pnum, psel, ptog }
import { F, TAU, clamp, font, heart, rgba, rr, star } from './stickerPack/kit'

type C = CanvasRenderingContext2D
export type P = [number, number]

/** 装饰绘制时的上下文 */
export type O = {
  c: C
  w: number
  h: number
  /** 1u = 画面短边 1% */
  u: number
  t: number
  d: number
  p: MotionValues
  thumb: boolean
  /** 格子入场全部结束的时刻（秒） */
  intro: number
  /** 出场淡出系数 0..1 */
  out: number
  /** 当前画面上的格子（像素，和真正绘制用的是同一份） */
  cells: SplitCell[]
  /** 主色 / 副色 */
  a: string
  b: string
  /** 这一帧是不是按「横屏转置」排的（设计稿的 x/y 对调） */
  flip: boolean
}

export type Deco = (o: O) => void

/**
 * 设计稿里的一格：坐标是 **9:16 竖屏设计稿** 的比例。
 * - `iso`：这格要保持形状（正圆、水滴、扇区、斜放的卡片），换画幅时只挪中心、不拉伸
 * - `anchor`：iso 多边形的缩放中心（一组扇区要共用同一个圆心，默认取外接框中心）
 */
export type RefCell = CustomSplitCell & { iso?: boolean; anchor?: P }

/**
 * 换画幅的策略：
 * - `flip`：竖屏按设计稿排；横屏（宽 > 高 × 1.15）把设计稿沿对角线转置——上下分屏变左右、
 *   竖向时间轴变横向、竖胶片变横胶片。9:16 ↔ 16:9 转置后每一格的像素尺寸和竖屏完全一样。
 * - `keep`：任何画幅都按设计稿的相对位置排（左右分栏、主画面 + 侧栏、平台界面这类横竖都成立的）。
 * 两种策略下 `iso` 格都保持形状。
 */
export type Orient = 'flip' | 'keep'

export type RefDef = {
  layout: string
  name: string
  cells: RefCell[]
  /** 横屏（宽 > 高 × 1.15）时换用的一套格子；数量必须和 cells 一样，否则忽略 */
  cellsWide?: RefCell[]
  /**
   * 按画幅直接算格子（可选）：返回这个画幅下的格子（画面比例 0..1），数量必须和 cells 一样，否则忽略。
   * 有它就不走 cellsWide / iso 换算 —— 整张竖版版面等比放进任意画幅的款（layoutPb 口播出镜 P17–P20）用它，
   * 格子和装饰按同一套版面坐标落位。cells 仍是 9:16 下的那一套（数格数、缩略图、面板都按它）。
   */
  cellsAt?: (width: number, height: number) => RefCell[]
  orient?: Orient
  /** 默认动画（面板里仍可改） */
  anim?: string
  /** 主色 / 副色默认值 */
  a?: string
  b?: string
  /** 文案参数：[key, 标签, 默认值] */
  texts?: Array<[string, string, string]>
  under?: Deco
  over?: Deco
  /**
   * 哪一套：ref = 「分屏」里的参考版式（fx-split-ref-<layout>，效果分类「分屏」）；
   * pb = 「排版-开发」模板图复刻的成品排版（fx-split-pb-<layout>，效果分类「排版」，见 layoutPb/）。
   */
  family?: 'ref' | 'pb'
  /** 通用分屏参数的默认值覆盖（排版模板按设计稿定位，间距默认 0 等） */
  defaults?: Record<string, number | string | boolean>
  /**
   * 分组圆角：[参数 key, 面板标签, 默认值（画面短边 %）]。格子写 `roundKey: key` 就按这个参数倒圆
   * （绝对大小，大图小格一样圆），不吃通用「圆角」。比如大图 / 小格分开调。
   */
  rounds?: Array<[string, string, number]>
}

const DEFS: RefDef[] = []
export function def(d: RefDef): void {
  DEFS.push(d)
}
/** 「排版」一族（layoutPb/）登记：同一条注册通道，id 前缀换成 fx-split-pb- */
export function defPb(d: RefDef): void {
  DEFS.push({ ...d, family: 'pb' })
}
/** 注册进自定义分屏通道的版式名（也是效果 id 里 fx-split- 后面那段） */
const keyOf = (d: RefDef): string => `${d.family ?? 'ref'}-${d.layout}`

// ── 时间 ────────────────────────────────────────────────────────────

export const easeOut = (x: number): number => 1 - Math.pow(1 - clamp(x, 0, 1), 3)
export const easeBack = (x: number): number => {
  const v = clamp(x, 0, 1)
  const k = 1.70158
  return 1 + (k + 1) * Math.pow(v - 1, 3) + k * Math.pow(v - 1, 2)
}

/** 装饰出现进度：格子落位后（intro 的 70%）再加 delay 开始，dur 秒走完 */
export function ap(o: O, delay = 0, dur = 0.5): number {
  if (o.thumb) return 1
  return easeOut((o.t - o.intro * 0.7 - delay) / Math.max(0.05, dur)) * o.out
}
export function apBack(o: O, delay = 0, dur = 0.5): number {
  if (o.thumb) return 1
  return easeBack((o.t - o.intro * 0.7 - delay) / Math.max(0.05, dur)) * o.out
}
/** 循环相位 0..1 */
export function ph(o: O, period: number, off = 0): number {
  if (o.thumb) return 0.25
  const v = (o.t / period + off) % 1
  return v < 0 ? v + 1 : v
}
export function osc(o: O, period: number, off = 0): number {
  return Math.sin(ph(o, period, off) * TAU)
}

// ── 文案 / 颜色 ─────────────────────────────────────────────────────

export function txt(o: O, key: string, fallback: string): string {
  return strParam(o.p, key, fallback)
}

// ── 坐标 ────────────────────────────────────────────────────────────

/** 画面横轴 / 纵轴上的比例 → 像素（不随转置变化：用于宽高、尺寸） */
export const X = (o: O, f: number): number => f * o.w
export const Y = (o: O, f: number): number => f * o.h
/** 设计稿上的一点 (fx, fy) → 画面像素。横屏转置时 x/y 对调，装饰跟着格子走 */
export const pt = (o: O, fx: number, fy: number): P => (o.flip ? [fy * o.w, fx * o.h] : [fx * o.w, fy * o.h])

/** 一个比例矩形格 */
export function cell(x: number, y: number, w: number, h: number, extra: Partial<RefCell> = {}): RefCell {
  return { x, y, w, h, ...extra }
}

/** 多边形格（点用画面比例），自动算外接框 */
export function polyCell(pts: P[], extra: Partial<RefCell> = {}): RefCell {
  const xs = pts.map((p) => p[0])
  const ys = pts.map((p) => p[1])
  const x0 = clamp(Math.min(...xs), 0, 1)
  const y0 = clamp(Math.min(...ys), 0, 1)
  const x1 = clamp(Math.max(...xs), 0, 1)
  const y1 = clamp(Math.max(...ys), 0, 1)
  return { x: x0, y: y0, w: Math.max(0.01, x1 - x0), h: Math.max(0.01, y1 - y0), clip: 'poly', poly: pts, ...extra }
}

/** 竖屏 9:16 下的正圆格：w 是宽度比例，高度自动换算 */
export function circleCell(cx: number, cy: number, wf: number, extra: Partial<RefCell> = {}): RefCell {
  const hf = (wf * 9) / 16
  return { x: cx - wf / 2, y: cy - hf / 2, w: wf, h: hf, clip: 'circle', iso: true, ...extra }
}

// ── 换画幅 ──────────────────────────────────────────────────────────

/** 设计稿的宽高比（9:16） */
const DESIGN_ASPECT = 9 / 16

/** 这一帧要不要转置 */
export function isFlip(d: RefDef, width: number, height: number): boolean {
  return (d.orient ?? 'keep') === 'flip' && width > height * 1.15
}

/**
 * 设计稿格子 → 这个画幅下的格子（仍是 0..1 比例，交给 split.ts 换算像素）。
 *
 * 普通格子按比例拉伸；`iso` 格（圆、扇区、水滴、斜放卡片）只按比例挪中心，
 * 尺寸用「和画面等面积、宽高比等于设计稿」的参考框量，所以在任何画幅里都不变形。
 * 9:16 → 9:16、9:16 →（转置）16:9 两种情况下，iso 格的像素和设计稿一模一样。
 */
function adaptCells(d: RefDef, width: number, height: number, values?: MotionValues): CustomSplitCell[] {
  let list = adaptCellsRaw(d, width, height)
  // 只写了 roundKey 的格子：默认圆角取 rounds 里登记的默认值（缩略图 / 参数没存这一项时也对）
  const roundDefs = d.rounds?.length ? new Map(d.rounds.map(([key, , value]) => [key, value])) : null
  if (roundDefs) list = list.map((cell) => (cell.roundKey && cell.roundDef === undefined && roundDefs.has(cell.roundKey) ? { ...cell, roundDef: roundDefs.get(cell.roundKey) } : cell))
  if (!values) return list
  return list.map((cell, i) => moveCell(cell, values, i))
}

/** 「图片格」可调的格子：铺满整屏的口播底不给（挪了只会露黑边） */
export function movableCell(c: RefCell): boolean {
  return !(c.x <= 0.001 && c.y <= 0.001 && c.w >= 0.998 && c.h >= 0.998)
}

/** 图片格参数 key：cell<序号>_x / _y（画面宽 / 高的比例）、_s（绕格子中心缩放） */
export const cellKey = (i: number, f: 'x' | 'y' | 's'): string => `cell${i}_${f}`

/** 按「图片格 i」的位移 / 缩放挪一格（比例坐标，多边形的点一起挪） */
function moveCell(cell: CustomSplitCell, values: MotionValues, i: number): CustomSplitCell {
  const dx = numParam(values, cellKey(i, 'x'), 0)
  const dy = numParam(values, cellKey(i, 'y'), 0)
  const s = Math.max(0.05, numParam(values, cellKey(i, 's'), 1))
  if (!dx && !dy && Math.abs(s - 1) < 1e-6) return cell
  const mx = cell.x + cell.w / 2
  const my = cell.y + cell.h / 2
  const nx = mx + dx
  const ny = my + dy
  const out: CustomSplitCell = { ...cell, x: nx - (cell.w * s) / 2, y: ny - (cell.h * s) / 2, w: cell.w * s, h: cell.h * s }
  if (cell.poly) out.poly = cell.poly.map(([px, py]) => [nx + (px - mx) * s, ny + (py - my) * s] as [number, number])
  return out
}

function adaptCellsRaw(d: RefDef, width: number, height: number): CustomSplitCell[] {
  if (d.cellsAt) {
    const own = d.cellsAt(width, height)
    if (own.length === d.cells.length) {
      return own.map((src) => {
        const { iso, anchor, ...rest } = src
        void iso
        void anchor
        return rest
      })
    }
  }
  const flip = isFlip(d, width, height)
  const aspect = flip ? 1 / DESIGN_ASPECT : DESIGN_ASPECT
  // 等面积参考框（设计稿比例）
  let Wd = Math.sqrt(width * height * aspect)
  let Hd = Math.sqrt((width * height) / aspect)
  if (d.family === 'pb') {
    // 排版模板是竖版设计稿、横屏不转置：倾斜照片 / 头像圆按「等面积」放进宽画面会显得太大、互相压住，
    // 改取「等面积」和「装得下」两种参考框的几何平均（9:16 不变，16:9 ≈ 0.75，1:1 ≈ 0.87）
    const Hc = Math.min(height, width / aspect)
    const k = Math.sqrt(Math.min(1, Hc / Math.max(1, Hd)))
    Wd *= k
    Hd *= k
  }
  // 竖版排版放进宽画面：整行宽的格子会被压成扁条，可以单独给一套横屏格子（数量不变）
  const list = !flip && width > height * 1.15 && d.cellsWide?.length === d.cells.length ? d.cellsWide : d.cells
  return list.map((src) => {
    const { iso, anchor, ...rest } = src
    let cell: CustomSplitCell = { ...rest }
    let anc: P | undefined = anchor
    if (flip) {
      cell = { ...cell, x: src.y, y: src.x, w: src.h, h: src.w }
      if (src.rotate) cell.rotate = -src.rotate
      if (src.poly) cell.poly = src.poly.map(([px, py]) => [py, px])
      if (anchor) anc = [anchor[1], anchor[0]]
    }
    if (!iso && !cell.rotate) return cell
    const ax = anc ? anc[0] : cell.x + cell.w / 2
    const ay = anc ? anc[1] : cell.y + cell.h / 2
    // 中心按比例落位，形状按参考框量
    const toPx = (fx: number, fy: number): P => [ax * width + (fx - ax) * Wd, ay * height + (fy - ay) * Hd]
    const [x0, y0] = toPx(cell.x, cell.y)
    const [x1, y1] = toPx(cell.x + cell.w, cell.y + cell.h)
    const out: CustomSplitCell = { ...cell, x: x0 / width, y: y0 / height, w: (x1 - x0) / width, h: (y1 - y0) / height }
    if (cell.poly) out.poly = cell.poly.map(([px, py]) => {
      const [qx, qy] = toPx(px, py)
      return [qx / width, qy / height] as [number, number]
    })
    return out
  })
}

export function rnd(i: number, k = 0): number {
  const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453
  return s - Math.floor(s)
}

/** 撕纸边矩形：四边逐段抖动 */
export function tornPts(x: number, y: number, w: number, h: number, seed: number, amp = 0.007, n = 14): P[] {
  const pts: P[] = []
  const edge = (ax: number, ay: number, bx: number, by: number, nx: number, ny: number, k: number): void => {
    for (let i = 0; i < n; i += 1) {
      const u = i / n
      const j = (rnd(seed * 31 + k * 7 + i, seed) - 0.5) * 2 * amp
      pts.push([ax + (bx - ax) * u + nx * j, ay + (by - ay) * u + ny * j * (9 / 16)])
    }
  }
  edge(x, y, x + w, y, 0, 1, 1)
  edge(x + w, y, x + w, y + h, 1, 0, 2)
  edge(x + w, y + h, x, y + h, 0, 1, 3)
  edge(x, y + h, x, y, 1, 0, 4)
  return pts
}

/** 不规则圆润形（水滴 / 卵石） */
export function blobPts(cx: number, cy: number, rx: number, ry: number, seed: number, n = 56): P[] {
  const pts: P[] = []
  const k1 = rnd(seed, 1) * TAU
  const k2 = rnd(seed, 2) * TAU
  for (let i = 0; i < n; i += 1) {
    const a = (i / n) * TAU
    const r = 1 + 0.09 * Math.sin(a * 2 + k1) + 0.06 * Math.sin(a * 3 + k2)
    pts.push([cx + Math.cos(a) * rx * r, cy + Math.sin(a) * ry * r])
  }
  return pts
}

/** 扇区（环形分屏 / 饼图）：中心 cx,cy，半径 r（宽度比例），角度 a0..a1（弧度），内半径 r0 */
export function wedgePts(cx: number, cy: number, r: number, a0: number, a1: number, r0 = 0, n = 24): P[] {
  // 竖屏 9:16：同样的像素半径，在 y 方向的比例只有 x 方向的 9/16
  const ky = 9 / 16
  const pts: P[] = []
  for (let i = 0; i <= n; i += 1) {
    const a = a0 + ((a1 - a0) * i) / n
    pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r * ky])
  }
  if (r0 <= 0) pts.push([cx, cy])
  else {
    for (let i = n; i >= 0; i -= 1) {
      const a = a0 + ((a1 - a0) * i) / n
      pts.push([cx + Math.cos(a) * r0, cy + Math.sin(a) * r0 * ky])
    }
  }
  return pts
}

// ── 画笔：路径 ──────────────────────────────────────────────────────

/** 照着 split.ts 的 cellPath 描一遍格子轮廓（含旋转），用来描边 / 发光 */
export function cellOutline(o: O, cl: SplitCell, grow = 0): void {
  const c = o.c
  const radius = numParam(o.p, 'round', 0.06)
  const cx = cl.x + cl.w / 2
  const cy = cl.y + cl.h / 2
  c.beginPath()
  if (cl.clip === 'poly' && cl.poly?.length) {
    cl.poly.forEach(([px, py], i) => {
      const gx = px + (px - cx) * (grow / Math.max(1, cl.w / 2))
      const gy = py + (py - cy) * (grow / Math.max(1, cl.h / 2))
      if (i === 0) c.moveTo(gx, gy)
      else c.lineTo(gx, gy)
    })
    c.closePath()
    return
  }
  c.save()
  c.translate(cx, cy)
  c.rotate(((cl.rotate ?? 0) * Math.PI) / 180)
  const w = cl.w + grow * 2
  const h = cl.h + grow * 2
  if (cl.clip === 'circle') c.ellipse(0, 0, w / 2, h / 2, 0, 0, TAU)
  else rr(c, -w / 2, -h / 2, w, h, Math.min(cl.w, cl.h) * radius + grow)
  c.restore()
}

function stroke(o: O, color: string | CanvasGradient, lw: number, glowCol = '', blur = 0): void {
  const c = o.c
  c.save()
  c.strokeStyle = color
  c.lineWidth = lw * o.u
  c.lineJoin = 'round'
  c.lineCap = 'round'
  if (glowCol && blur) {
    c.shadowColor = glowCol
    c.shadowBlur = blur * o.u
  }
  c.stroke()
  c.restore()
}

/** 给第 i 格描边（白细边 / 霓虹），dash 动画按 k 画出 */
export function outlineCell(o: O, i: number, color: string | CanvasGradient, lw: number, k = 1, glowCol = '', blur = 0, grow = 0): void {
  const cl = o.cells[i]
  if (!cl || k <= 0) return
  const c = o.c
  c.save()
  if (k < 1) {
    const per = 2 * (cl.w + cl.h) + 4 * grow
    c.setLineDash([per * k, per * 2])
  }
  cellOutline(o, cl, grow)
  stroke(o, color, lw, glowCol, blur)
  c.restore()
}

/** 横跨整个画面的双色渐变（霓虹边框用） */
function neonGrad(o: O, a: string, b: string, shift = 0): CanvasGradient {
  const g = o.c.createLinearGradient(0, 0, o.w, o.h)
  const s = (shift % 1 + 1) % 1
  g.addColorStop(0, a)
  g.addColorStop(clamp(0.5 + (s - 0.5) * 0.8, 0.05, 0.95), b)
  g.addColorStop(1, a)
  return g
}

/** 所有格子霓虹描边（双层：外发光 + 内白芯）；lw <= 0 不画 */
function neonAll(o: O, k = ap(o, 0, 0.8), lw = 0.7): void {
  if (lw <= 0) return
  const g = neonGrad(o, o.a, o.b, ph(o, 4))
  for (let i = 0; i < o.cells.length; i += 1) {
    outlineCell(o, i, g, lw, k, o.a, 3.2, lw * 0.6 * o.u)
    outlineCell(o, i, 'rgba(255,255,255,0.85)', lw * 0.28, k, '', 0, lw * 0.6 * o.u)
  }
}

/** 所有格子白细边；lw <= 0 不画 */
export function whiteAll(o: O, lw = 0.5, k = ap(o, 0, 0.6), col = 'rgba(255,255,255,0.92)'): void {
  if (lw <= 0) return
  for (let i = 0; i < o.cells.length; i += 1) outlineCell(o, i, col, lw, k)
}

/** 「白边颜色」：格子白细边的颜色（贴着格子画，不做元件）；a = 原来的透明度 */
function edgeCol(o: O, a?: number): string {
  const col = pcol(o, 'edgeCol', '白边颜色', '#FFFFFF')
  return a === undefined ? col : rgba(col, a)
}

/** 「白边粗细」（0 = 不画） */
const edgeW = (o: O, def: number): number => pnum(o, 'edgeW', '白边粗细', def, 0, 3, 0.05)

/** 所有格子白细边，颜色 / 粗细可调 */
function whiteEdges(o: O, lw: number): void {
  const col = edgeCol(o, 0.92)
  whiteAll(o, edgeW(o, lw), undefined, col)
}

/** 「霓虹线宽」（0 = 不画） */
const neonW = (o: O, def: number): number => pnum(o, 'neonW', '霓虹线宽', def, 0, 2.5, 0.05)

/** 取景框直角（四角括号） */
export function brackets(o: O, x: number, y: number, w: number, h: number, len: number, col: string, lw = 0.6, k = 1): void {
  const c = o.c
  const L = len * o.u * k
  c.save()
  c.beginPath()
  c.moveTo(x, y + L)
  c.lineTo(x, y)
  c.lineTo(x + L, y)
  c.moveTo(x + w - L, y)
  c.lineTo(x + w, y)
  c.lineTo(x + w, y + L)
  c.moveTo(x + w, y + h - L)
  c.lineTo(x + w, y + h)
  c.lineTo(x + w - L, y + h)
  c.moveTo(x + L, y + h)
  c.lineTo(x, y + h)
  c.lineTo(x, y + h - L)
  c.restore()
  stroke(o, col, lw)
}

// ── 画笔：文字 ──────────────────────────────────────────────────────

type TextOpt = {
  size: number
  family?: string
  weight?: number | string
  color?: string
  align?: CanvasTextAlign
  rot?: number
  glow?: string
  stroke?: string
  strokeW?: number
  /** 0..1 从左到右写出 */
  k?: number
  italic?: boolean
}

/** 写一行字（x,y 为基线中心 / 左 / 右），返回宽度。k<1 时从左往右揭开，像手写 */
function say(o: O, str: string, x: number, y: number, t: TextOpt): number {
  const c = o.c
  const k = t.k ?? 1
  if (!str || k <= 0) return 0
  c.save()
  c.translate(x, y)
  c.rotate(((t.rot ?? 0) * Math.PI) / 180)
  c.font = font(t.size * o.u, t.family ?? F.hei, t.weight ?? 800, t.italic)
  c.textAlign = t.align ?? 'center'
  c.textBaseline = 'middle'
  const w = c.measureText(str).width
  if (k < 1) {
    const x0 = t.align === 'left' ? 0 : t.align === 'right' ? -w : -w / 2
    c.beginPath()
    c.rect(x0 - t.size * o.u, -t.size * o.u * 1.4, (w + t.size * o.u) * k + t.size * o.u * 0.2, t.size * o.u * 2.8)
    c.clip()
  }
  if (t.stroke) {
    c.lineJoin = 'round'
    c.strokeStyle = t.stroke
    c.lineWidth = (t.strokeW ?? 1) * o.u
    c.strokeText(str, 0, 0)
  }
  if (t.glow) {
    c.shadowColor = t.glow
    c.shadowBlur = t.size * o.u * 0.5
  }
  c.fillStyle = t.color ?? '#FFFFFF'
  c.fillText(str, 0, 0)
  if (t.glow) {
    c.shadowBlur = t.size * o.u * 0.15
    c.fillText(str, 0, 0)
  }
  c.restore()
  return w
}

/** 霓虹手写英文 + 下划线笔触（参考图里最常见的那种 Good Vibes♡） */
function scriptTitle(o: O, str: string, x: number, y: number, size0: number, col: string, rot = -8, delay = 0, heartAfter = true, ink = '#FFFFFF'): void {
  const size = size0 * 1.3 * numParam(o.p, 'decoScale', 1)
  const k = ap(o, delay, 0.9)
  if (k <= 0) return
  const lines = str.split('\n')
  const c = o.c
  // 比例适配：整块文字（含爱心、斜移）超出画面时平移回来
  {
    c.save()
    c.font = font(size * o.u, F.script, 700)
    let x0 = Infinity
    let x1 = -Infinity
    lines.forEach((line, i) => {
      const lw = c.measureText(line).width
      const lx = x + i * size * o.u * 0.35
      x0 = Math.min(x0, lx - lw / 2)
      x1 = Math.max(x1, lx + lw / 2 + (heartAfter && i === lines.length - 1 ? size * o.u * 0.8 : 0))
    })
    c.restore()
    const m = o.u * 2.5
    if (x1 - x0 < o.w - m * 2) {
      if (x1 > o.w - m) x -= x1 - (o.w - m)
      else if (x0 < m) x += m - x0
    }
    const y0 = y - size * o.u * 0.75
    const y1 = y + (lines.length - 1) * size * o.u * 1.05 + size * o.u * 0.8
    if (y1 - y0 < o.h - m * 2) {
      if (y0 < m) y += m - y0
      else if (y1 > o.h - m) y -= y1 - (o.h - m)
    }
  }
  lines.forEach((line, i) => {
    const ly = y + i * size * o.u * 1.05
    const lx = x + i * size * o.u * 0.35
    const kk = clamp(k * lines.length - i, 0, 1)
    const w = say(o, line, lx, ly, { size, family: F.script, weight: 700, color: ink, rot, glow: col, k: kk })
    if (i === lines.length - 1 && kk >= 1) {
      // 下划线笔触
      const r = (rot * Math.PI) / 180
      const ux = Math.cos(r)
      const uy = Math.sin(r)
      const sx = lx - (w / 2) * ux
      const sy = ly - (w / 2) * uy + size * o.u * 0.62
      const ex = lx + (w / 2) * ux
      const ey = ly + (w / 2) * uy + size * o.u * 0.5
      const ku = ap(o, delay + 0.7, 0.4)
      c.save()
      c.beginPath()
      c.moveTo(sx, sy)
      c.quadraticCurveTo((sx + ex) / 2, (sy + ey) / 2 + size * o.u * 0.18, sx + (ex - sx) * ku, sy + (ey - sy) * ku)
      c.restore()
      stroke(o, col, size * 0.09, col, 2)
      if (heartAfter) doodleHeart(o, ex + size * o.u * 0.45, ey - size * o.u * 0.65, size * 0.32, col, ap(o, delay + 0.9, 0.35))
    }
  })
}

/** 中文竖排（手写感） */
function vsay(o: O, str: string, x: number, y: number, size: number, col: string, family = F.kai, delay = 0, glow = ''): void {
  const chars = [...str]
  chars.forEach((ch, i) => {
    const k = ap(o, delay + i * 0.06, 0.3)
    if (k <= 0) return
    o.c.save()
    o.c.globalAlpha *= k
    say(o, ch, x, y + i * size * o.u * 1.12 + (1 - k) * size * o.u * 0.4, { size, family, weight: 700, color: col, glow })
    o.c.restore()
  })
}

// ── 画笔：涂鸦 ──────────────────────────────────────────────────────

function doodleHeart(o: O, x: number, y: number, s: number, col: string, k = 1): void {
  if (k <= 0) return
  const c = o.c
  c.save()
  c.translate(x, y)
  c.scale(k, k)
  c.rotate(0.18)
  heart(c, 0, 0, s * o.u)
  c.restore()
  stroke(o, col, Math.max(0.35, s * 0.12), col, 1.5)
}

function doodleStar(o: O, x: number, y: number, s: number, col: string, k = 1, fill = false): void {
  if (k <= 0) return
  const c = o.c
  c.save()
  c.translate(x, y)
  c.scale(k, k)
  c.rotate(ph(o, 6) * TAU * 0.1)
  star(c, 0, 0, s * o.u, s * o.u * 0.45, 5)
  if (fill) {
    c.fillStyle = col
    c.fill()
  }
  c.restore()
  stroke(o, col, Math.max(0.3, s * 0.1))
}

/** 四角闪光 ✦ */
function sparkle(o: O, x: number, y: number, s: number, col: string, off = 0): void {
  const k = 0.6 + 0.4 * Math.abs(osc(o, 1.6, off))
  const r = s * o.u * k
  const c = o.c
  c.save()
  c.beginPath()
  c.moveTo(x, y - r)
  c.quadraticCurveTo(x, y, x + r, y)
  c.quadraticCurveTo(x, y, x, y + r)
  c.quadraticCurveTo(x, y, x - r, y)
  c.quadraticCurveTo(x, y, x, y - r)
  c.fillStyle = col
  c.shadowColor = col
  c.shadowBlur = s * o.u
  c.fill()
  c.restore()
}

function doodleSun(o: O, x: number, y: number, s: number, col: string, k = 1): void {
  if (k <= 0) return
  const c = o.c
  const r = s * o.u
  c.save()
  c.beginPath()
  c.arc(x, y, r * 0.45 * k, 0, TAU)
  const rot = ph(o, 8) * TAU
  for (let i = 0; i < 8; i += 1) {
    const a = rot + (i / 8) * TAU
    c.moveTo(x + Math.cos(a) * r * 0.7, y + Math.sin(a) * r * 0.7)
    c.lineTo(x + Math.cos(a) * r * (0.7 + 0.35 * k), y + Math.sin(a) * r * (0.7 + 0.35 * k))
  }
  c.restore()
  stroke(o, col, s * 0.1, col, 1.2)
}

function doodleCrown(o: O, x: number, y: number, s: number, col: string, k = 1): void {
  if (k <= 0) return
  const c = o.c
  const r = s * o.u
  c.save()
  c.translate(x, y + osc(o, 1.8) * r * 0.05)
  c.scale(k, k)
  c.rotate(-0.12)
  c.beginPath()
  c.moveTo(-r, r * 0.5)
  c.lineTo(-r, -r * 0.35)
  c.lineTo(-r * 0.5, r * 0.1)
  c.lineTo(0, -r * 0.6)
  c.lineTo(r * 0.5, r * 0.1)
  c.lineTo(r, -r * 0.35)
  c.lineTo(r, r * 0.5)
  c.closePath()
  c.restore()
  stroke(o, col, s * 0.12, col, 1.5)
}

/** 手绘弯箭头：从 (x0,y0) 弯到 (x1,y1)，bend 为弯曲量（u） */
function doodleArrow(o: O, x0: number, y0: number, x1: number, y1: number, bend: number, col: string, k = 1, lw = 0.55): void {
  if (k <= 0) return
  const c = o.c
  const mx = (x0 + x1) / 2
  const my = (y0 + y1) / 2
  const dx = x1 - x0
  const dy = y1 - y0
  const len = Math.hypot(dx, dy) || 1
  const nx = -dy / len
  const ny = dx / len
  const qx = mx + nx * bend * o.u
  const qy = my + ny * bend * o.u
  const pt = (u: number): P => [
    (1 - u) * (1 - u) * x0 + 2 * (1 - u) * u * qx + u * u * x1,
    (1 - u) * (1 - u) * y0 + 2 * (1 - u) * u * qy + u * u * y1
  ]
  c.save()
  c.beginPath()
  const n = 24
  for (let i = 0; i <= n * k; i += 1) {
    const [px, py] = pt(i / n)
    if (i === 0) c.moveTo(px, py)
    else c.lineTo(px, py)
  }
  c.restore()
  stroke(o, col, lw)
  if (k >= 0.98) {
    const [ax, ay] = pt(1)
    const [bx, by] = pt(0.9)
    const ang = Math.atan2(ay - by, ax - bx)
    const hl = 2.2 * o.u
    c.save()
    c.beginPath()
    c.moveTo(ax - Math.cos(ang - 0.5) * hl, ay - Math.sin(ang - 0.5) * hl)
    c.lineTo(ax, ay)
    c.lineTo(ax - Math.cos(ang + 0.5) * hl, ay - Math.sin(ang + 0.5) * hl)
    c.restore()
    stroke(o, col, lw)
  }
}

/** 纸飞机（线稿） */
function plane(o: O, x: number, y: number, s: number, col: string, rot = -20, fill = ''): void {
  const c = o.c
  const r = s * o.u
  c.save()
  c.translate(x, y)
  c.rotate((rot * Math.PI) / 180)
  c.beginPath()
  c.moveTo(-r, -r * 0.1)
  c.lineTo(r, -r * 0.55)
  c.lineTo(r * 0.25, r * 0.6)
  c.lineTo(-r * 0.05, r * 0.12)
  c.closePath()
  c.moveTo(-r * 0.05, r * 0.12)
  c.lineTo(r, -r * 0.55)
  c.moveTo(-r * 0.05, r * 0.12)
  c.lineTo(-r * 0.12, r * 0.55)
  c.lineTo(r * 0.18, r * 0.3)
  if (fill) {
    c.fillStyle = fill
    c.fill()
  }
  c.restore()
  stroke(o, col, s * 0.09)
}

/** 虚线轨迹 + 末端纸飞机（沿路径飞） */
function flightPath(o: O, pts: P[], col: string, k: number, s = 3.2): void {
  if (k <= 0 || pts.length < 2) return
  const c = o.c
  const segs: number[] = []
  let total = 0
  for (let i = 1; i < pts.length; i += 1) {
    const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])
    segs.push(l)
    total += l
  }
  const want = total * k
  c.save()
  c.setLineDash([1.2 * o.u, 1.2 * o.u])
  c.beginPath()
  c.moveTo(pts[0][0], pts[0][1])
  let acc = 0
  let head: P = pts[0]
  let ang = 0
  for (let i = 1; i < pts.length; i += 1) {
    const l = segs[i - 1]
    const [ax, ay] = pts[i - 1]
    const [bx, by] = pts[i]
    ang = Math.atan2(by - ay, bx - ax)
    if (acc + l >= want) {
      const u = (want - acc) / Math.max(1e-6, l)
      head = [ax + (bx - ax) * u, ay + (by - ay) * u]
      c.lineTo(head[0], head[1])
      break
    }
    c.lineTo(bx, by)
    head = [bx, by]
    acc += l
  }
  stroke(o, col, 0.35)
  c.restore()
  plane(o, head[0], head[1], s, col, (ang * 180) / Math.PI + 25, 'rgba(255,255,255,0.9)')
}

// ── 画笔：UI 元件 ───────────────────────────────────────────────────

function fillPath(o: O, col: string | CanvasGradient, shadow = 0, shadowCol = 'rgba(0,0,0,0.35)'): void {
  const c = o.c
  c.save()
  c.fillStyle = col
  if (shadow) {
    c.shadowColor = shadowCol
    c.shadowBlur = shadow * o.u
    c.shadowOffsetY = shadow * o.u * 0.3
  }
  c.fill()
  c.restore()
}

/** ● REC 录制角标（红点闪烁） */
function rec(o: O, x: number, y: number, s = 3, label = 'REC', dot = '#FF2D3D'): void {
  const k = ap(o, 0.1, 0.3)
  if (k <= 0) return
  const c = o.c
  c.save()
  c.globalAlpha *= k
  const blink = o.thumb || ph(o, 1) < 0.62 ? 1 : 0.15
  c.beginPath()
  c.arc(x, y, s * o.u * 0.32, 0, TAU)
  c.fillStyle = rgba(dot, blink)
  c.shadowColor = dot
  c.shadowBlur = s * o.u * 0.6 * blink
  c.fill()
  c.restore()
  c.save()
  c.globalAlpha *= k
  say(o, label, x + s * o.u * 0.6, y, { size: s * 0.72, family: F.cond, weight: 700, color: '#FFFFFF', align: 'left' })
  c.restore()
}

/** ▶ 236.4K 播放数（小红书 / 抖音封面左下角） */
function playCount(o: O, x: number, y: number, str: string, s = 4.4, col = '#FFFFFF'): void {
  const k = ap(o, 0.5, 0.4)
  if (k <= 0) return
  const c = o.c
  const r = s * o.u
  c.save()
  c.globalAlpha *= k
  c.beginPath()
  c.moveTo(x - r * 0.32, y - r * 0.42)
  c.lineTo(x + r * 0.42, y)
  c.lineTo(x - r * 0.32, y + r * 0.42)
  c.closePath()
  c.lineJoin = 'round'
  c.strokeStyle = col
  c.lineWidth = r * 0.12
  c.stroke()
  say(o, str, x + r * 0.7, y, { size: s * 0.78, family: F.en, weight: 700, color: col, align: 'left' })
  c.restore()
}

/** 笔刷色块标签（Makeup Tutorial / Before / After） */
function brushLabel(o: O, str: string, x: number, y: number, size0: number, bg: string, fg = '#1B1D22', rot = -8, delay = 0, family = F.script): void {
  const size = size0 * 1.25 * numParam(o.p, 'decoScale', 1)
  const k = apBack(o, delay, 0.5)
  if (k <= 0) return
  const c = o.c
  const lines = str.split('\n')
  c.save()
  c.translate(x, y)
  c.rotate((rot * Math.PI) / 180)
  c.font = font(size * o.u, family, 700)
  const w = Math.max(...lines.map((l) => c.measureText(l).width)) + size * o.u * 1.2
  const h = size * o.u * (1.25 * lines.length + 0.35)
  // 笔刷：前后两头不齐的色块 + 一道淡一点的飞白
  const kw = clamp(ap(o, delay, 0.35), 0, 1)
  c.beginPath()
  c.moveTo(-w / 2, -h / 2 + h * 0.08)
  c.lineTo(-w / 2 + w * kw, -h / 2)
  c.lineTo(-w / 2 + w * kw - h * 0.12, h / 2)
  c.lineTo(-w / 2 + h * 0.1, h / 2 - h * 0.05)
  c.closePath()
  c.fillStyle = bg
  c.fill()
  c.globalAlpha *= 0.55
  c.fillRect(-w / 2 + w * 0.05, h / 2 - h * 0.02, w * 0.8 * kw, h * 0.08)
  c.restore()
  const ra = (rot * Math.PI) / 180
  lines.forEach((line, i) => {
    const dy = -h / 2 + size * o.u * (0.82 + i * 1.22)
    say(o, line, x - Math.sin(ra) * dy, y + Math.cos(ra) * dy, { size, family, weight: 700, color: fg, rot, k: ap(o, delay + 0.15, 0.5) })
  })
}

/** 一截半透明胶带 */
function tape(o: O, x: number, y: number, w: number, rot: number, col = 'rgba(245,232,200,0.82)'): void {
  const c = o.c
  const ww = w * o.u
  const hh = ww * 0.32
  c.save()
  c.translate(x, y)
  c.rotate((rot * Math.PI) / 180)
  c.beginPath()
  // 两头锯齿撕口
  c.moveTo(-ww / 2, -hh / 2)
  for (let i = 0; i <= 4; i += 1) c.lineTo(-ww / 2 + (i % 2) * hh * 0.12, -hh / 2 + (hh * i) / 4)
  c.lineTo(ww / 2, hh / 2)
  for (let i = 4; i >= 0; i -= 1) c.lineTo(ww / 2 - (i % 2) * hh * 0.12, -hh / 2 + (hh * i) / 4)
  c.closePath()
  c.fillStyle = col
  c.shadowColor = 'rgba(0,0,0,0.18)'
  c.shadowBlur = o.u * 0.8
  c.fill()
  c.restore()
}

/** 胶带标签（胶带上写字） */
function tapeLabel(o: O, str: string, x: number, y: number, size0: number, bg: string, fg: string, rot = -6, delay = 0): void {
  const size = size0 * 1.3 * numParam(o.p, 'decoScale', 1)
  const k = apBack(o, delay, 0.45)
  if (k <= 0) return
  const c = o.c
  c.save()
  c.translate(x, y)
  c.scale(k, k)
  c.translate(-x, -y)
  c.font = font(size * o.u, F.script, 700)
  const w = c.measureText(str).width / o.u + size * 1.6
  tape(o, x, y, w, rot, bg)
  say(o, str, x, y + size * o.u * 0.05, { size, family: F.script, weight: 700, color: fg, rot })
  c.restore()
}

/** VS 描边大字 + 闪光 */
function vsBadge(o: O, x: number, y: number, size0: number, col: string, delay = 0.2, ink = '#FFFFFF'): void {
  const size = size0 * 1.4 * numParam(o.p, 'decoScale', 1)
  const k = apBack(o, delay, 0.5)
  if (k <= 0) return
  const c = o.c
  c.save()
  c.translate(x, y)
  c.scale(k, k)
  c.rotate(-0.12 + osc(o, 2.4) * 0.03)
  say(o, 'VS', 0, 0, { size, family: F.black, weight: 900, italic: true, color: ink, stroke: col, strokeW: size * 0.16, glow: col })
  c.restore()
  sparkle(o, x + size * o.u * 0.7, y - size * o.u * 0.55, size * 0.16, ink)
}

/** 圆角胶囊标签（可带小图标） */
function pill(o: O, str: string, x: number, y: number, size0: number, bg: string, fg: string, icon?: IconKind, k = 1, align: 'center' | 'left' = 'center'): number {
  if (k <= 0) return 0
  const size = size0 * 1.25 * numParam(o.p, 'decoScale', 1)
  const c = o.c
  c.save()
  c.font = font(size * o.u, F.hei, 700)
  const tw = c.measureText(str).width
  const iw = icon ? size * o.u * 1.3 : 0
  const w = tw + iw + size * o.u * 1.4
  const h = size * o.u * 1.9
  const x0 = align === 'center' ? x - w / 2 : x
  c.globalAlpha *= k
  c.translate(x0 + w / 2, y)
  c.scale(0.7 + 0.3 * k, 0.7 + 0.3 * k)
  rr(c, -w / 2, -h / 2, w, h, h / 2)
  c.fillStyle = bg
  c.shadowColor = 'rgba(0,0,0,0.25)'
  c.shadowBlur = o.u * 1.2
  c.shadowOffsetY = o.u * 0.3
  c.fill()
  c.shadowColor = 'transparent'
  if (icon) icon_(o, icon, -w / 2 + size * o.u * 1.25, 0, size * 0.62, fg)
  say(o, str, -w / 2 + size * o.u * 0.7 + iw + tw / 2, size * o.u * 0.04, { size, family: F.hei, weight: 700, color: fg })
  c.restore()
  return w
}

/** 聊天气泡（尾巴朝左 / 右），返回高度 */
function chatBubble(o: O, str: string, x: number, y: number, size0: number, bg: string, fg: string, side: 'left' | 'right', k = 1): void {
  if (k <= 0) return
  const size = size0 * 1.3 * numParam(o.p, 'decoScale', 1)
  const c = o.c
  c.save()
  c.font = font(size * o.u, F.hei, 600)
  const w = c.measureText(str).width + size * o.u * 2
  const h = size * o.u * 2.2
  const x0 = side === 'left' ? x : x - w
  const sc = 0.4 + 0.6 * easeBack(k)
  c.translate(side === 'left' ? x0 : x0 + w, y + h / 2)
  c.scale(sc, sc)
  c.translate(-(side === 'left' ? x0 : x0 + w), -(y + h / 2))
  c.globalAlpha *= clamp(k * 1.5, 0, 1)
  rr(c, x0, y, w, h, h * 0.45)
  c.fillStyle = bg
  c.shadowColor = 'rgba(0,0,0,0.18)'
  c.shadowBlur = o.u * 1.2
  c.fill()
  c.beginPath()
  const tx = side === 'left' ? x0 + h * 0.2 : x0 + w - h * 0.2
  c.moveTo(tx, y + h * 0.62)
  c.lineTo(side === 'left' ? x0 - h * 0.22 : x0 + w + h * 0.22, y + h * 0.98)
  c.lineTo(side === 'left' ? x0 + h * 0.62 : x0 + w - h * 0.62, y + h * 0.9)
  c.closePath()
  c.fill()
  c.shadowColor = 'transparent'
  say(o, str, x0 + w / 2, y + h / 2, { size, family: F.hei, weight: 600, color: fg })
  c.restore()
}

/** 「…」正在输入 */
function typingDots(o: O, x: number, y: number, s: number, col: string): void {
  for (let i = 0; i < 3; i += 1) {
    const b = o.thumb ? 0 : Math.max(0, Math.sin((o.t * 2.4 - i * 0.25) * TAU)) * s * 0.35
    o.c.beginPath()
    o.c.arc(x + (i - 1) * s * o.u * 0.9, y - b * o.u, s * o.u * 0.28, 0, TAU)
    fillPath(o, col)
  }
}

/** 分页点 ● ○ ○ */
function pageDots(o: O, x: number, y: number, n: number, active: number, col: string, s = 1.1, numbered = false): void {
  for (let i = 0; i < n; i += 1) {
    const cx = x + (i - (n - 1) / 2) * s * o.u * (numbered ? 3.4 : 2.4)
    const on = i === active
    o.c.beginPath()
    o.c.arc(cx, y, s * o.u * (numbered ? 1.05 : on ? 0.6 : 0.42), 0, TAU)
    if (numbered) {
      if (on) fillPath(o, col)
      else stroke(o, col, 0.25)
      say(o, String(i + 1), cx, y + o.u * 0.05, { size: s * 1.1, family: F.en, weight: 700, color: on ? '#1B1D22' : col })
    } else fillPath(o, on ? col : rgba(col, 0.4))
  }
}

/** 播放器进度条（含 ▶ 时间码 + 右侧图标） */
function playerBar(o: O, x: number, y: number, w: number, k: number, col: string, time = true): void {
  const c = o.c
  const u = o.u
  c.save()
  c.beginPath()
  c.moveTo(x, y)
  c.lineTo(x + w, y)
  stroke(o, 'rgba(255,255,255,0.35)', 0.5)
  c.beginPath()
  c.moveTo(x, y)
  c.lineTo(x + w * k, y)
  stroke(o, col, 0.55, col, 1.2)
  c.beginPath()
  c.arc(x + w * k, y, u * 1, 0, TAU)
  fillPath(o, '#FFFFFF', 0.8)
  if (time) {
    const sec = Math.floor(k * 30)
    say(o, `00:${String(sec).padStart(2, '0')} / 00:30`, x + w, y - u * 2.2, { size: 1.9, family: F.mono, weight: 600, color: 'rgba(255,255,255,0.85)', align: 'right' })
    // ▶
    c.beginPath()
    c.moveTo(x, y - u * 3.2)
    c.lineTo(x + u * 1.8, y - u * 2.2)
    c.lineTo(x, y - u * 1.2)
    c.closePath()
    fillPath(o, '#FFFFFF')
  }
  c.restore()
}

/** 胶片片基 + 齿孔（vertical=竖条），齿孔可滚动 */
export function filmBody(o: O, x: number, y: number, w: number, h: number, vertical: boolean, scroll = 0, base = '#0E0F12', holeCol = 'rgba(245,245,245,0.92)'): void {
  const c = o.c
  const u = o.u
  c.save()
  rr(c, x, y, w, h, u * 0.6)
  c.fillStyle = base
  c.shadowColor = 'rgba(0,0,0,0.45)'
  c.shadowBlur = u * 2
  c.fill()
  c.restore()
  c.save()
  rr(c, x, y, w, h, u * 0.6)
  c.clip()
  const hole = u * 1.6
  const step = u * 3.2
  const off = (scroll * step) % step
  c.fillStyle = holeCol
  if (vertical) {
    for (let yy = y - step + off; yy < y + h + step; yy += step) {
      rr(c, x + u * 0.7, yy, hole * 0.9, hole * 1.15, u * 0.3)
      c.fill()
      rr(c, x + w - u * 0.7 - hole * 0.9, yy, hole * 0.9, hole * 1.15, u * 0.3)
      c.fill()
    }
  } else {
    for (let xx = x - step + off; xx < x + w + step; xx += step) {
      rr(c, xx, y + u * 0.7, hole * 1.15, hole * 0.9, u * 0.3)
      c.fill()
      rr(c, xx, y + h - u * 0.7 - hole * 0.9, hole * 1.15, hole * 0.9, u * 0.3)
      c.fill()
    }
  }
  c.restore()
}

/** 黄色便签纸（带胶带） */
function stickyNote(o: O, x: number, y: number, w: number, h: number, rot: number, lines: string[], col = '#FFE98A', ink = '#2B2B2B', delay = 0.2, size = 3.2): void {
  const k = apBack(o, delay, 0.5)
  if (k <= 0) return
  const c = o.c
  const W = w * o.u
  const H = h * o.u
  c.save()
  c.translate(x, y)
  c.rotate((rot * Math.PI) / 180)
  c.scale(k, k)
  c.beginPath()
  c.moveTo(-W / 2, -H / 2)
  c.lineTo(W / 2, -H / 2)
  c.lineTo(W / 2, H / 2 - H * 0.12)
  c.quadraticCurveTo(W / 2 - W * 0.02, H / 2, W / 2 - W * 0.14, H / 2)
  c.lineTo(-W / 2, H / 2)
  c.closePath()
  c.fillStyle = col
  c.shadowColor = 'rgba(0,0,0,0.3)'
  c.shadowBlur = o.u * 2
  c.shadowOffsetY = o.u * 0.8
  c.fill()
  c.restore()
  c.save()
  c.translate(x, y)
  c.rotate((rot * Math.PI) / 180)
  c.scale(k, k)
  c.translate(-x, -y)
  tape(o, x, y - H / 2, w * 0.42, 4)
  lines.forEach((line, i) => {
    say(o, line, x, y - H / 2 + H * 0.3 + i * size * o.u * 1.35, { size, family: F.kai, weight: 700, color: ink, k: ap(o, delay + 0.3 + i * 0.25, 0.4) })
  })
  c.restore()
}

/** 打勾清单（✓ 逐条打上） */
function checklist(o: O, items: string[], x: number, y: number, size: number, ink: string, tick: string, delay = 0.3, gap = 1.55): void {
  items.forEach((item, i) => {
    const k = ap(o, delay + i * 0.22, 0.35)
    if (k <= 0) return
    const yy = y + i * size * o.u * gap
    const c = o.c
    c.save()
    c.beginPath()
    const s = size * o.u
    c.moveTo(x, yy)
    c.lineTo(x + s * 0.32 * Math.min(1, k * 2), yy + s * 0.32 * Math.min(1, k * 2))
    if (k > 0.5) c.lineTo(x + s * 0.32 + s * 0.5 * (k - 0.5) * 2, yy + s * 0.32 - s * 0.75 * (k - 0.5) * 2)
    c.restore()
    stroke(o, tick, size * 0.14)
    say(o, item, x + s * 1.2, yy, { size, family: F.hand, weight: 700, color: ink, align: 'left', k })
  })
}

// ── 图标（线稿，统一 1.6 线宽观感） ─────────────────────────────────

type IconKind =
  | 'pin'
  | 'clock'
  | 'sun'
  | 'heart'
  | 'camera'
  | 'food'
  | 'plane'
  | 'star'
  | 'home'
  | 'user'
  | 'chat'
  | 'share'
  | 'music'
  | 'leaf'
  | 'cup'
  | 'face'
  | 'brush'
  | 'eye'
  | 'lip'
  | 'drop'
  | 'search'
  | 'plus'
  | 'image'
  | 'flag'

function icon_(o: O, kind: IconKind, x: number, y: number, s: number, col: string): void {
  const c = o.c
  const r = s * o.u
  c.save()
  c.translate(x, y)
  c.beginPath()
  switch (kind) {
    case 'pin':
      c.moveTo(0, r)
      c.bezierCurveTo(-r * 1.1, -r * 0.1, -r * 0.7, -r, 0, -r)
      c.bezierCurveTo(r * 0.7, -r, r * 1.1, -r * 0.1, 0, r)
      c.moveTo(r * 0.3, -r * 0.3)
      c.arc(0, -r * 0.3, r * 0.3, 0, TAU)
      break
    case 'clock':
      c.arc(0, 0, r, 0, TAU)
      c.moveTo(0, -r * 0.6)
      c.lineTo(0, 0)
      c.lineTo(r * 0.45, r * 0.25)
      break
    case 'sun':
      c.arc(0, 0, r * 0.45, 0, TAU)
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * TAU
        c.moveTo(Math.cos(a) * r * 0.72, Math.sin(a) * r * 0.72)
        c.lineTo(Math.cos(a) * r, Math.sin(a) * r)
      }
      break
    case 'heart':
      heart(c, 0, r * 0.05, r * 1.05)
      break
    case 'camera':
      rr(c, -r, -r * 0.55, r * 2, r * 1.4, r * 0.3)
      c.moveTo(r * 0.42, r * 0.15)
      c.arc(0, r * 0.15, r * 0.42, 0, TAU)
      c.moveTo(-r * 0.4, -r * 0.55)
      c.lineTo(-r * 0.25, -r * 0.85)
      c.lineTo(r * 0.25, -r * 0.85)
      c.lineTo(r * 0.4, -r * 0.55)
      break
    case 'food':
      c.moveTo(-r, -r * 0.05)
      c.lineTo(r, -r * 0.05)
      c.arc(0, -r * 0.05, r, 0, Math.PI)
      c.moveTo(-r * 0.3, -r * 0.35)
      c.lineTo(-r * 0.1, -r * 0.95)
      c.moveTo(r * 0.25, -r * 0.35)
      c.lineTo(r * 0.45, -r * 0.95)
      break
    case 'plane':
      c.moveTo(-r, r * 0.1)
      c.lineTo(r, -r * 0.1)
      c.moveTo(-r * 0.1, 0)
      c.lineTo(-r * 0.5, -r * 0.8)
      c.moveTo(-r * 0.1, 0)
      c.lineTo(-r * 0.4, r * 0.8)
      c.moveTo(-r * 0.85, r * 0.12)
      c.lineTo(-r, -r * 0.35)
      break
    case 'star':
      star(c, 0, 0, r, r * 0.45, 5)
      break
    case 'home':
      c.moveTo(-r, -r * 0.05)
      c.lineTo(0, -r * 0.9)
      c.lineTo(r, -r * 0.05)
      c.moveTo(-r * 0.7, -r * 0.3)
      c.lineTo(-r * 0.7, r * 0.85)
      c.lineTo(r * 0.7, r * 0.85)
      c.lineTo(r * 0.7, -r * 0.3)
      break
    case 'user':
      c.arc(0, -r * 0.4, r * 0.45, 0, TAU)
      c.moveTo(-r * 0.85, r * 0.9)
      c.quadraticCurveTo(0, -r * 0.2, r * 0.85, r * 0.9)
      break
    case 'chat':
      rr(c, -r, -r * 0.8, r * 2, r * 1.4, r * 0.5)
      c.moveTo(-r * 0.4, r * 0.6)
      c.lineTo(-r * 0.6, r * 1)
      c.lineTo(0, r * 0.6)
      break
    case 'share':
      c.moveTo(r * 0.9, -r * 0.1)
      c.lineTo(r * 0.1, -r * 0.8)
      c.lineTo(r * 0.1, -r * 0.4)
      c.quadraticCurveTo(-r * 0.9, -r * 0.3, -r * 0.9, r * 0.8)
      c.quadraticCurveTo(-r * 0.4, r * 0.1, r * 0.1, r * 0.2)
      c.lineTo(r * 0.1, r * 0.6)
      c.closePath()
      break
    case 'music':
      c.moveTo(-r * 0.3, r * 0.6)
      c.lineTo(-r * 0.3, -r * 0.8)
      c.lineTo(r * 0.7, -r)
      c.lineTo(r * 0.7, r * 0.4)
      c.moveTo(-r * 0.3 + r * 0.32, r * 0.6)
      c.arc(-r * 0.62, r * 0.6, r * 0.32, 0, TAU)
      c.moveTo(r * 0.7 + r * 0.32, r * 0.4)
      c.arc(r * 0.38, r * 0.4, r * 0.32, 0, TAU)
      break
    case 'leaf':
      c.moveTo(-r * 0.8, r * 0.8)
      c.quadraticCurveTo(-r, -r, r * 0.9, -r * 0.9)
      c.quadraticCurveTo(r, r * 0.9, -r * 0.8, r * 0.8)
      c.moveTo(-r * 0.8, r * 0.8)
      c.lineTo(r * 0.3, -r * 0.3)
      break
    case 'cup':
      c.moveTo(-r * 0.8, -r * 0.4)
      c.lineTo(r * 0.5, -r * 0.4)
      c.lineTo(r * 0.35, r * 0.8)
      c.lineTo(-r * 0.65, r * 0.8)
      c.closePath()
      c.moveTo(r * 0.5, -r * 0.15)
      c.quadraticCurveTo(r * 1.05, -r * 0.1, r * 0.42, r * 0.4)
      c.moveTo(-r * 0.3, -r * 0.65)
      c.quadraticCurveTo(-r * 0.15, -r * 0.85, -r * 0.3, -r * 1.05)
      c.moveTo(r * 0.05, -r * 0.65)
      c.quadraticCurveTo(r * 0.2, -r * 0.85, r * 0.05, -r * 1.05)
      break
    case 'face':
      c.arc(0, 0, r, 0, TAU)
      c.moveTo(-r * 0.45, r * 0.25)
      c.quadraticCurveTo(0, r * 0.65, r * 0.45, r * 0.25)
      c.moveTo(-r * 0.3, -r * 0.2)
      c.arc(-r * 0.35, -r * 0.2, r * 0.05, 0, TAU)
      c.moveTo(r * 0.4, -r * 0.2)
      c.arc(r * 0.35, -r * 0.2, r * 0.05, 0, TAU)
      break
    case 'brush':
      c.moveTo(-r * 0.9, r * 0.9)
      c.quadraticCurveTo(-r * 0.75, r * 0.2, -r * 0.25, r * 0.25)
      c.lineTo(r * 0.85, -r * 0.85)
      c.moveTo(-r * 0.25, r * 0.25)
      c.quadraticCurveTo(-r * 0.2, r * 0.75, -r * 0.9, r * 0.9)
      break
    case 'eye':
      c.moveTo(-r, 0)
      c.quadraticCurveTo(0, -r * 0.95, r, 0)
      c.quadraticCurveTo(0, r * 0.95, -r, 0)
      c.moveTo(r * 0.35, 0)
      c.arc(0, 0, r * 0.35, 0, TAU)
      break
    case 'lip':
      c.moveTo(-r, 0)
      c.quadraticCurveTo(-r * 0.5, -r * 0.7, 0, -r * 0.25)
      c.quadraticCurveTo(r * 0.5, -r * 0.7, r, 0)
      c.quadraticCurveTo(0, r * 0.9, -r, 0)
      c.moveTo(-r, 0)
      c.lineTo(r, 0)
      break
    case 'drop':
      c.moveTo(0, -r)
      c.bezierCurveTo(r * 0.3, -r * 0.4, r * 0.8, 0, r * 0.8, r * 0.3)
      c.arc(0, r * 0.3, r * 0.8, 0, Math.PI)
      c.bezierCurveTo(-r * 0.8, 0, -r * 0.3, -r * 0.4, 0, -r)
      break
    case 'search':
      c.arc(-r * 0.15, -r * 0.15, r * 0.65, 0, TAU)
      c.moveTo(r * 0.32, r * 0.32)
      c.lineTo(r * 0.9, r * 0.9)
      break
    case 'plus':
      c.moveTo(-r * 0.7, 0)
      c.lineTo(r * 0.7, 0)
      c.moveTo(0, -r * 0.7)
      c.lineTo(0, r * 0.7)
      break
    case 'image':
      rr(c, -r, -r * 0.8, r * 2, r * 1.6, r * 0.3)
      c.moveTo(-r, r * 0.5)
      c.lineTo(-r * 0.3, -r * 0.1)
      c.lineTo(r * 0.2, r * 0.35)
      c.lineTo(r * 0.5, r * 0.1)
      c.lineTo(r, r * 0.5)
      c.moveTo(r * 0.65, -r * 0.35)
      c.arc(r * 0.5, -r * 0.35, r * 0.15, 0, TAU)
      break
    case 'flag':
      c.moveTo(-r * 0.7, r)
      c.lineTo(-r * 0.7, -r)
      c.lineTo(r * 0.8, -r * 0.55)
      c.lineTo(-r * 0.7, -r * 0.1)
      break
  }
  c.restore()
  stroke(o, col, Math.max(0.25, s * 0.13))
}

// ── 底层 ────────────────────────────────────────────────────────────

/** 深色渐变底（霓虹系列） */
export function darkBg(top = '#101218', bottom = '#05060A'): Deco {
  return (o) => {
    const g = o.c.createLinearGradient(0, 0, 0, o.h)
    g.addColorStop(0, top)
    g.addColorStop(1, bottom)
    o.c.fillStyle = g
    o.c.fillRect(0, 0, o.w, o.h)
  }
}

/** 浅色纸张底（手账 / 拼贴系列）：带细纸纹 */
export function paperBg(col = '#F3EEE6', dot = 'rgba(120,100,80,0.06)'): Deco {
  return (o) => {
    const c = o.c
    c.fillStyle = col
    c.fillRect(0, 0, o.w, o.h)
    c.fillStyle = dot
    for (let i = 0; i < 260; i += 1) {
      c.fillRect(rnd(i, 1) * o.w, rnd(i, 2) * o.h, o.u * 0.25, o.u * 0.25)
    }
  }
}

/** 浅蓝卡片底（分屏 10/11 系列） */
export function skyBg(a = '#EAF4FF', b = '#CFE3F7'): Deco {
  return (o) => {
    const g = o.c.createLinearGradient(0, 0, o.w, o.h)
    g.addColorStop(0, a)
    g.addColorStop(1, b)
    o.c.fillStyle = g
    o.c.fillRect(0, 0, o.w, o.h)
  }
}

/** 浅蓝卡片底，两头颜色可调（「背景色（左上）/（右下）」） */
const skyBgP: Deco = (o) => skyBg(pcol(o, 'bg1', '背景色（左上）', '#EAF4FF'), pcol(o, 'bg2', '背景色（右下）', '#CFE3F7'))(o)

/** 第 i 格的中心 / 边 */
export const cc = (o: O, i: number): { x: number; y: number; w: number; h: number; cx: number; cy: number; r: number; b: number } => {
  const cl = o.cells[i] ?? { x: 0, y: 0, w: o.w, h: o.h }
  return { x: cl.x, y: cl.y, w: cl.w, h: cl.h, cx: cl.x + cl.w / 2, cy: cl.y + cl.h / 2, r: cl.x + cl.w, b: cl.y + cl.h }
}

/** 抖动手绘矩形（动态边框用，seed 每 1/6 秒换一次 → 逐帧手绘抖动感） */
function sketchRect(o: O, x: number, y: number, w: number, h: number, seed: number, amp: number): void {
  const c = o.c
  const j = (i: number): number => (rnd(seed * 13 + i, seed) - 0.5) * amp * o.u
  c.beginPath()
  c.moveTo(x + j(1), y + j(2))
  c.lineTo(x + w + j(3), y + j(4))
  c.lineTo(x + w + j(5), y + h + j(6))
  c.lineTo(x + j(7), y + h + j(8))
  c.closePath()
  c.moveTo(x - amp * o.u, y + j(9) + amp * o.u * 0.6)
  c.lineTo(x + w * 0.35, y + j(10) - amp * o.u * 0.4)
}

// ═══════════════════════════════════════════════════════════════════
// r11：vlog / 穿搭 20 款（深色霓虹渐变描边 + 手写英文）
// ═══════════════════════════════════════════════════════════════════

def({
  layout: 'neon-duo-v',
  orient: 'flip',
  name: '霓虹上下·Good Vibes',
  a: '#FF5FC8',
  b: '#5B8CFF',
  texts: [['hl', '上格手写', 'Good\nVibes'], ['sub', '下格手写', 'Better\nTogether']],
  cells: [cell(0.04, 0.025, 0.92, 0.475), cell(0.04, 0.5, 0.92, 0.475)],
  under: darkBg(),
  over: (o) => {
    neonAll(o, undefined, neonW(o, 0.7))
    const t = cc(o, 0)
    const b = cc(o, 1)
    mod(o, 'frame', '取景框', () =>
      brackets(o, t.x + o.u * 2, t.y + o.u * 2, b.r - t.x - o.u * 4, b.b - t.y - o.u * 4, 5, rgba(pcol(o, 'frameCol', '颜色', '#FFFFFF'), 0.9), 0.45, ap(o, 0.2, 0.5))
    )
    mod(o, 'hl', '上格手写', () => scriptTitle(o, txt(o, 'hl', 'Good\nVibes'), t.x + t.w * 0.26, t.y + t.h * 0.16, 7.5, o.a, -6, 0.2, true, pcol(o, 'hlInk', '字色', '#FFFFFF')))
    mod(o, 'sun', '太阳涂鸦', () => doodleSun(o, t.r - t.w * 0.14, t.y + t.h * 0.12, 4, pcol(o, 'sunCol', '颜色', '#FFFFFF'), ap(o, 0.5, 0.5)))
    mod(o, 'sub', '下格手写', () => scriptTitle(o, txt(o, 'sub', 'Better\nTogether'), b.x + b.w * 0.3, b.b - b.h * 0.3, 7.5, o.b, -8, 0.6, true, pcol(o, 'subInk', '字色', '#FFFFFF')))
    // 中缝的小圆环（参考图里两格交界处的装饰）
    mod(o, 'ring', '中缝小圆环', () => {
      o.c.beginPath()
      o.c.arc(o.flip ? (t.r + b.x) / 2 : t.cx, o.flip ? t.cy : (t.b + b.y) / 2, o.u * 1.2, 0, TAU)
      stroke(o, '#FFFFFF', 0.35)
    })
  }
})

def({
  layout: 'neon-duo-h',
  name: '霓虹左右·Life is Better',
  a: '#FF8A3D',
  b: '#B061FF',
  texts: [['hl', '手写', 'Life\nis Better\nwith You']],
  cells: [cell(0.03, 0.02, 0.47, 0.96), cell(0.5, 0.02, 0.47, 0.96)],
  under: darkBg(),
  over: (o) => {
    neonAll(o, undefined, neonW(o, 0.7))
    const l = cc(o, 0)
    const r = cc(o, 1)
    mod(o, 'hl', '手写', () => scriptTitle(o, txt(o, 'hl', 'Life\nis Better\nwith You'), l.x + l.w * 0.42, l.y + l.h * 0.28, 6.5, o.a, -10, 0.2, true, pcol(o, 'hlInk', '字色', '#FFFFFF')))
    mod(o, 'frame', '取景框', () => brackets(o, l.x + o.u * 2.5, l.y + o.u * 2.5, r.r - l.x - o.u * 5, l.h - o.u * 5, 6, pcol(o, 'frameCol', '颜色', '#FFFFFF'), 0.45, ap(o, 0.4, 0.4)))
    mod(o, 'heart', '爱心涂鸦', () => doodleHeart(o, l.x + l.w * 0.3, l.y + l.h * 0.52, 2.6, o.a, ap(o, 1.2, 0.4)))
  }
})

def({
  layout: 'rec-pip',
  name: 'REC 斜贴画中画',
  a: '#FFFFFF',
  b: '#FF2D3D',
  cells: [cell(0.03, 0.02, 0.94, 0.96), cell(0.46, 0.54, 0.46, 0.34, { rotate: 5, mat: 'card' })],
  under: darkBg(),
  over: (o) => {
    whiteEdges(o, 0.45)
    const f = cc(o, 0)
    // 两个 REC 红点共用一个颜色
    const red = pcol(o, 'recCol', 'REC 红点颜色', '#FF2D3D')
    mod(o, 'rec', 'REC 角标', () => rec(o, f.r - o.u * 13, f.y + o.u * 5, 3.4, 'REC', red))
    mod(o, 'frame', '取景框', () => brackets(o, f.x + o.u * 3, f.y + o.u * 3, f.w - o.u * 6, f.h - o.u * 6, 6, rgba(pcol(o, 'frameCol', '颜色', '#FFFFFF'), 0.95), 0.5, ap(o, 0, 0.6)))
    const p = cc(o, 1)
    mod(o, 'arrow', '箭头涂鸦', () => doodleArrow(o, f.x + f.w * 0.16, p.y + p.h * 0.75, p.x - o.u * 2, p.y + p.h * 0.25, -7, pcol(o, 'arrowCol', '颜色', '#FFFFFF'), ap(o, 0.5, 0.6)))
    mod(o, 'rec2', '小窗 REC', () => rec(o, p.r - o.u * 11, p.y + o.u * 3.2, 2.4, 'REC', red))
  }
})

def({
  layout: 'para3',
  orient: 'flip',
  name: '平行四边三分·Good Day',
  a: '#FF6FB5',
  b: '#7AD7FF',
  texts: [['hl', '手写', 'Good\nDay']],
  cells: [
    polyCell([[0.03, 0.035], [0.97, 0.015], [0.97, 0.315], [0.03, 0.345]]),
    polyCell([[0.03, 0.37], [0.97, 0.34], [0.97, 0.64], [0.03, 0.67]]),
    polyCell([[0.03, 0.695], [0.97, 0.665], [0.97, 0.985], [0.03, 0.985]])
  ],
  under: darkBg(),
  over: (o) => {
    neonAll(o, ap(o, 0, 0.8), neonW(o, 0.55))
    const b = cc(o, 2)
    mod(o, 'hl', '手写', () => scriptTitle(o, txt(o, 'hl', 'Good\nDay'), b.r - b.w * 0.3, b.b - b.h * 0.42, 7, o.a, -8, 0.4, true, pcol(o, 'hlInk', '字色', '#FFFFFF')))
  }
})

def({
  layout: 'bracket-quad',
  name: '角括号四宫格',
  a: '#FF7AC8',
  b: '#FFFFFF',
  texts: [['hl', '手写', 'Daily Life']],
  cells: [cell(0.06, 0.04, 0.44, 0.46), cell(0.5, 0.04, 0.44, 0.46), cell(0.06, 0.5, 0.44, 0.46), cell(0.5, 0.5, 0.44, 0.46)],
  under: darkBg(),
  over: (o) => {
    whiteEdges(o, 0.4)
    const k = ap(o, 0, 0.6)
    mod(o, 'frame', '角括号', () => brackets(o, o.u * 2, o.u * 2, o.w - o.u * 4, o.h - o.u * 4, 7, pcol(o, 'frameCol', '颜色', '#FFFFFF'), pnum(o, 'frameW', '线宽', 0.6, 0.1, 2, 0.05), k))
    const q = cc(o, 1)
    mod(o, 'heart', '爱心涂鸦', () => doodleHeart(o, q.r - o.u * 5, q.y + o.u * 6, 3, o.a, ap(o, 0.4, 0.4)))
    const r = cc(o, 3)
    mod(o, 'hl', '手写', () => scriptTitle(o, txt(o, 'hl', 'Daily Life'), r.cx, r.b - o.u * 7, 5.5, o.a, -6, 0.5, false, pcol(o, 'hlInk', '字色', '#FFFFFF')))
  }
})

def({
  layout: 'ootd-slash',
  orient: 'flip',
  name: '白斜线·OOTD',
  a: '#FFFFFF',
  b: '#FF8BD0',
  texts: [['hl', '手写', 'OOTD']],
  cells: [polyCell([[0, 0], [1, 0], [1, 0.41], [0, 0.6]]), polyCell([[0, 0.625], [1, 0.435], [1, 1], [0, 1]])],
  under: darkBg(),
  over: (o) => {
    const c = o.c
    const k = ap(o, 0, 0.5)
    mod(o, 'line', '白色斜线', () => {
      const col = pcol(o, 'lineCol', '颜色', '#FFFFFF')
      c.beginPath()
      c.moveTo(...pt(o, -0.02, 0.616))
      c.lineTo(...pt(o, -0.02 + 1.04 * k, 0.616 - 0.19 * k * 1.04))
      stroke(o, col, pnum(o, 'lineW', '粗细', 0.9, 0.1, 3, 0.05), rgba(col, 0.8), 2.5)
    })
    mod(o, 'hl', '手写', () => scriptTitle(o, txt(o, 'hl', 'OOTD'), ...pt(o, 0.26, 0.9), 9, o.b, -10, 0.3, true, pcol(o, 'hlInk', '字色', '#FFFFFF')))
    mod(o, 'star', '星星涂鸦', () => doodleStar(o, ...pt(o, 0.84, 0.52), 2.4, '#FFFFFF', ap(o, 0.6, 0.4)))
    mod(o, 'sparkle', '闪光', () => sparkle(o, ...pt(o, 0.9, 0.08), 2.2, '#FFFFFF'))
  }
})

def({
  layout: 'top-big2',
  orient: 'flip',
  name: '上大下二·Travel More',
  a: '#FF6FB5',
  b: '#6FE7FF',
  texts: [['hl', '手写', 'Travel\nMore']],
  cells: [cell(0.03, 0.02, 0.94, 0.56), cell(0.03, 0.58, 0.47, 0.4), cell(0.5, 0.58, 0.47, 0.4)],
  under: darkBg(),
  over: (o) => {
    neonAll(o, ap(o, 0, 0.8), neonW(o, 0.5))
    const t = cc(o, 0)
    mod(o, 'hl', '手写', () => scriptTitle(o, txt(o, 'hl', 'Travel\nMore'), t.x + t.w * 0.3, t.b - t.h * 0.2, 7.5, o.a, -10, 0.3, true, pcol(o, 'hlInk', '字色', '#FFFFFF')))
  }
})

def({
  layout: 'circle-pip',
  name: '粉圈圆形画中画',
  a: '#FF9AD5',
  b: '#FFFFFF',
  texts: [['hl', '手写', 'Sweet\nLife']],
  cells: [cell(0.03, 0.02, 0.94, 0.96), circleCell(0.66, 0.44, 0.5)],
  under: darkBg(),
  over: (o) => {
    whiteEdges(o, 0.4)
    const p = cc(o, 1)
    const k = ap(o, 0.1, 0.6)
    // 粉圈贴着圆格画（跟着图片格走），不做元件：粗细可调，0 = 不画
    const rw = pnum(o, 'ringW', '粉圈粗细', 1.2, 0, 4, 0.05)
    if (rw > 0) {
      o.c.beginPath()
      o.c.arc(p.cx, p.cy, p.w / 2 + o.u * 1.2, -Math.PI / 2, -Math.PI / 2 + TAU * k)
      stroke(o, o.a, rw, o.a, 3)
      o.c.beginPath()
      o.c.arc(p.cx, p.cy, p.w / 2 + o.u * 2.6, -Math.PI / 2 + TAU * 0.1, -Math.PI / 2 + TAU * (0.1 + 0.55 * k))
      stroke(o, 'rgba(255,255,255,0.8)', 0.35)
    }
    mod(o, 'heart', '爱心涂鸦', () => doodleHeart(o, p.r - o.u * 2, p.y - o.u * 2, 3, pcol(o, 'heartCol', '颜色', '#FFFFFF'), ap(o, 0.5, 0.4)))
    mod(o, 'hl', '手写', () => scriptTitle(o, txt(o, 'hl', 'Sweet\nLife'), ...pt(o, 0.26, 0.8), 7.5, o.a, -10, 0.4, true, pcol(o, 'hlInk', '字色', '#FFFFFF')))
  }
})

def({
  layout: 'tape-stack',
  orient: 'flip',
  name: '胶带拍立得叠放·My Vlog',
  a: '#FF8FC4',
  b: '#FFFFFF',
  anim: 'drop',
  texts: [['hl', '手写', 'My\nVlog']],
  cells: [
    cell(0.06, 0.04, 0.66, 0.34, { rotate: -5, mat: 'polaroid' }),
    cell(0.34, 0.33, 0.6, 0.32, { rotate: 6, mat: 'polaroid' }),
    cell(0.08, 0.62, 0.62, 0.32, { rotate: -3, mat: 'polaroid' })
  ],
  under: darkBg('#1A1418', '#0B0A0D'),
  over: (o) => {
    // 三截胶带各贴一张（上下离得远，一起缩放会被挤出画面）：每截一个元件，颜色共用
    const col = rgba(pcol(o, 'tapeCol', '胶带颜色', '#F5E8C8'), 0.82)
    for (let i = 0; i < 3; i += 1) {
      mod(o, `tape${i + 1}`, `胶带 ${i + 1}`, () => {
        const q = cc(o, i)
        const rot = o.cells[i]?.rotate ?? 0
        if (ap(o, 0.15 * i, 0.3) > 0) tape(o, q.cx + Math.sin((rot * Math.PI) / 180) * q.h * 0.5, q.y - o.u * 0.5, 13, rot + (i % 2 ? 8 : -8), col)
      })
    }
    mod(o, 'hl', '手写', () => scriptTitle(o, txt(o, 'hl', 'My\nVlog'), ...pt(o, 0.8, 0.76), 7, o.a, -12, 0.5, true, pcol(o, 'hlInk', '字色', '#FFFFFF')))
  }
})

def({
  layout: 'dyn-frame',
  name: '手绘抖动边框·Flower Time',
  a: '#FFE34D',
  b: '#FFFFFF',
  texts: [['hl', '手写', 'Flower\nTime']],
  cells: [cell(0.07, 0.05, 0.86, 0.9)],
  under: darkBg(),
  over: (o) => {
    const f = cc(o, 0)
    const k = ap(o, 0, 0.6)
    // 抖动边框贴着格子画（跟着图片格走），不做元件：粗细 / 抖动幅度可调，粗细 0 = 不画
    const fw = pnum(o, 'frameW', '边框粗细', 1, 0, 3, 0.05)
    const amp = pnum(o, 'shake', '抖动幅度', 1, 0, 3, 0.05)
    if (k > 0 && fw > 0) {
      const seed = o.thumb ? 1 : Math.floor(o.t * 6)
      o.c.save()
      o.c.globalAlpha *= k
      sketchRect(o, f.x - o.u * 1.6, f.y - o.u * 1.2, f.w + o.u * 3.2, f.h + o.u * 2.4, seed, 1.6 * amp)
      stroke(o, o.a, 0.7 * fw, o.a, 2.5)
      sketchRect(o, f.x - o.u * 0.6, f.y - o.u * 0.4, f.w + o.u * 1.2, f.h + o.u * 0.8, seed + 7, 1.2 * amp)
      stroke(o, o.b, 0.45 * fw)
      o.c.restore()
    }
    mod(o, 'crown', '白色皇冠', () => doodleCrown(o, f.x + o.u * 4, f.y + o.u * 1, 3, '#FFFFFF', ap(o, 0.3, 0.4)))
    mod(o, 'crown2', '彩色皇冠', () => doodleCrown(o, f.r - o.u * 6, f.y + o.u * 3, 2.2, o.a, ap(o, 0.45, 0.4)))
    mod(o, 'hl', '手写', () => scriptTitle(o, txt(o, 'hl', 'Flower\nTime'), f.r - f.w * 0.32, f.b - f.h * 0.14, 7, o.a, -10, 0.4, true, pcol(o, 'hlInk', '字色', '#FFFFFF')))
    // ▷ 播放三角
    mod(o, 'play', '播放三角', () => {
      o.c.beginPath()
      o.c.moveTo(f.x + o.u * 3, f.b - o.u * 9)
      o.c.lineTo(f.x + o.u * 7, f.b - o.u * 6.5)
      o.c.lineTo(f.x + o.u * 3, f.b - o.u * 4)
      o.c.closePath()
      stroke(o, '#FFFFFF', 0.5)
    })
  }
})

def({
  layout: 'ba-outfit',
  name: '穿搭对比·Before/After 胶带',
  a: '#6FB8FF',
  b: '#FF7AC8',
  texts: [['l1', '左标签', 'Before'], ['l2', '右标签', 'After']],
  cells: [cell(0.03, 0.02, 0.47, 0.96), cell(0.5, 0.02, 0.47, 0.96)],
  under: darkBg(),
  over: (o) => {
    whiteEdges(o, 0.45)
    const l = cc(o, 0)
    const r = cc(o, 1)
    // 两个胶带标签共用一个字色
    const ink = pcol(o, 'lblInk', '标签字色', '#FFFFFF')
    mod(o, 'l1', '左标签', () => tapeLabel(o, txt(o, 'l1', 'Before'), l.cx, l.b - l.h * 0.09, 4.4, rgba(o.a, 0.92), ink, -8, 0.2))
    mod(o, 'l2', '右标签', () => tapeLabel(o, txt(o, 'l2', 'After'), r.cx, r.b - r.h * 0.09, 4.4, rgba(o.b, 0.92), ink, -8, 0.4))
    mod(o, 'arrow', '箭头涂鸦', () => doodleArrow(o, l.r - l.w * 0.16, l.cy - o.u * 2, r.x + r.w * 0.16, l.cy - o.u * 2, -4, pcol(o, 'arrowCol', '颜色', '#FFFFFF'), ap(o, 0.3, 0.5), 0.6))
  }
})

def({
  layout: 'detail-split',
  orient: 'flip',
  name: '上下细节·Details',
  a: '#FF8BD0',
  b: '#FFFFFF',
  texts: [['hl', '手写', 'Details']],
  cells: [
    polyCell([[0, 0], [1, 0], [1, 0.47], [0, 0.55]]),
    polyCell([[0, 0.57], [0.6, 0.52], [0.5, 1], [0, 1]]),
    polyCell([[0.62, 0.515], [1, 0.485], [1, 1], [0.52, 1]])
  ],
  under: darkBg(),
  over: (o) => {
    const ec = edgeCol(o)
    const ew = edgeW(o, 0.5)
    if (ew > 0) for (let i = 0; i < o.cells.length; i += 1) outlineCell(o, i, ec, ew, ap(o, 0.1 * i, 0.6))
    mod(o, 'hl', '手写', () => scriptTitle(o, txt(o, 'hl', 'Details'), ...pt(o, 0.55, 0.46), 8, o.a, -9, 0.4, true, pcol(o, 'hlInk', '字色', '#FFFFFF')))
  }
})

def({
  layout: 'ootd-trio',
  name: '标题三竖分·OOTD',
  a: '#FF8BD0',
  b: '#FFFFFF',
  texts: [['hl', '标题', 'OOTD']],
  cells: [cell(0.03, 0.15, 0.313, 0.83), cell(0.343, 0.15, 0.313, 0.83), cell(0.656, 0.15, 0.313, 0.83)],
  under: darkBg('#0B0C10', '#050507'),
  over: (o) => {
    whiteEdges(o, 0.4)
    const k = ap(o, 0, 0.6)
    mod(o, 'frame', '角括号', () => brackets(o, o.u * 2, o.u * 2, o.w - o.u * 4, o.h - o.u * 4, 6, pcol(o, 'frameCol', '颜色', '#FFFFFF'), 0.5, k))
    mod(o, 'hl', '标题', () =>
      say(o, txt(o, 'hl', 'OOTD'), o.w / 2, Y(o, 0.08), { size: 9, family: F.script, weight: 700, italic: true, color: pcol(o, 'hlInk', '字色', '#FFFFFF'), glow: o.a, rot: -4, k: ap(o, 0, 0.8) })
    )
    mod(o, 'heart', '爱心涂鸦', () => doodleHeart(o, ...pt(o, 0.8, 0.07), 3, pcol(o, 'heartCol', '颜色', '#FFFFFF'), ap(o, 0.6, 0.4)))
  }
})

def({
  layout: 'main-side3',
  name: '主画面侧边三小屏·Style',
  a: '#FFFFFF',
  b: '#FF8BD0',
  texts: [['hl', '手写', 'Style']],
  cells: [cell(0.02, 0.02, 0.6, 0.96), cell(0.62, 0.02, 0.36, 0.32), cell(0.62, 0.34, 0.36, 0.32), cell(0.62, 0.66, 0.36, 0.32)],
  under: darkBg(),
  over: (o) => {
    whiteEdges(o, 0.4)
    const m = cc(o, 0)
    mod(o, 'hl', '手写', () => scriptTitle(o, txt(o, 'hl', 'Style'), m.x + m.w * 0.3, m.b - m.h * 0.2, 8, o.b, -14, 0.3, true, pcol(o, 'hlInk', '字色', '#FFFFFF')))
    mod(o, 'star', '星星涂鸦', () => doodleStar(o, m.x + m.w * 0.12, m.b - m.h * 0.35, 2, pcol(o, 'starCol', '颜色', '#FFFFFF'), ap(o, 0.6, 0.4)))
  }
})

def({
  layout: 'vs-quad',
  name: '产品效果对比·VS 四格',
  a: '#FF5FA8',
  b: '#FFB3D6',
  texts: [['l1', '左标签', 'Before'], ['l2', '右标签', 'After']],
  cells: [cell(0.02, 0.02, 0.48, 0.3), cell(0.5, 0.02, 0.48, 0.3), cell(0.02, 0.32, 0.48, 0.66), cell(0.5, 0.32, 0.48, 0.66)],
  under: darkBg(),
  over: (o) => {
    whiteEdges(o, 0.4)
    const l = cc(o, 2)
    const r = cc(o, 3)
    mod(o, 'vs', 'VS', () => vsBadge(o, (l.r + r.x) / 2, l.y + l.h * 0.12, 7, o.a, 0.2, pcol(o, 'vsInk', '字色', '#FFFFFF')))
    mod(o, 'l1', '左标签', () =>
      brushLabel(o, txt(o, 'l1', 'Before'), l.cx, l.b - l.h * 0.1, 4, rgba(pcol(o, 'l1Bg', '底色', '#F4D5C2'), 0.95), pcol(o, 'l1Ink', '字色', '#3B2A22'), -8, 0.3)
    )
    mod(o, 'l2', '右标签', () => brushLabel(o, txt(o, 'l2', 'After'), r.cx, r.b - r.h * 0.1, 4, rgba(o.b, 0.95), pcol(o, 'l2Ink', '字色', '#3B1A2A'), -8, 0.5))
  }
})

def({
  layout: 'slant-tri',
  orient: 'flip',
  name: '三段斜分隔·Good Times',
  a: '#FFFFFF',
  b: '#FF8BD0',
  texts: [['hl', '手写', 'Good\nTimes']],
  cells: [
    polyCell([[0.03, 0.02], [0.97, 0.02], [0.97, 0.3], [0.03, 0.36]]),
    polyCell([[0.03, 0.375], [0.97, 0.315], [0.97, 0.63], [0.03, 0.595]]),
    polyCell([[0.03, 0.61], [0.97, 0.645], [0.97, 0.98], [0.03, 0.98]])
  ],
  under: darkBg(),
  over: (o) => {
    const ec = edgeCol(o)
    const ew = edgeW(o, 0.55)
    if (ew > 0) for (let i = 0; i < o.cells.length; i += 1) outlineCell(o, i, ec, ew, ap(o, 0.12 * i, 0.6), rgba(ec, 0.6), 1.5)
    mod(o, 'hl', '手写', () => scriptTitle(o, txt(o, 'hl', 'Good\nTimes'), ...pt(o, 0.7, 0.86), 6.5, o.b, -8, 0.4, true, pcol(o, 'hlInk', '字色', '#FFFFFF')))
  }
})

def({
  layout: 'fashion-slash',
  name: '斜切加分屏·Fashion',
  a: '#FF8BD0',
  b: '#FFFFFF',
  texts: [['hl', '手写', 'Fashion']],
  cells: [
    polyCell([[0, 0], [0.63, 0], [0.43, 1], [0, 1]]),
    polyCell([[0.655, 0], [1, 0], [1, 0.49], [0.557, 0.49]]),
    polyCell([[0.553, 0.51], [1, 0.51], [1, 1], [0.452, 1]])
  ],
  under: darkBg(),
  over: (o) => {
    const c = o.c
    const k = ap(o, 0, 0.5)
    mod(o, 'line', '白色分隔线', () => {
      const col = pcol(o, 'lineCol', '颜色', '#FFFFFF')
      c.beginPath()
      c.moveTo(...pt(o, 0.642, 0))
      c.lineTo(...pt(o, 0.642 - 0.2 * k, k))
      c.moveTo(...pt(o, 1, 0.5))
      c.lineTo(...pt(o, 1 - 0.45 * k, 0.5))
      stroke(o, col, pnum(o, 'lineW', '粗细', 0.8, 0.1, 3, 0.05), rgba(col, 0.7), 2)
    })
    mod(o, 'hl', '手写', () => scriptTitle(o, txt(o, 'hl', 'Fashion'), ...pt(o, 0.42, 0.86), 8, o.a, -14, 0.4, true, pcol(o, 'hlInk', '字色', '#FFFFFF')))
    mod(o, 'sparkle', '闪光', () => sparkle(o, ...pt(o, 0.12, 0.06), 2, '#FFFFFF'))
  }
})

def({
  layout: 'layer3',
  orient: 'flip',
  name: '三层横屏·Makeup',
  a: '#FF8BD0',
  b: '#FFFFFF',
  texts: [['hl', '手写', 'Makeup']],
  cells: [cell(0.03, 0.02, 0.94, 0.36), cell(0.03, 0.38, 0.94, 0.22), cell(0.03, 0.6, 0.94, 0.38)],
  under: darkBg(),
  over: (o) => {
    whiteEdges(o, 0.4)
    const b = cc(o, 2)
    mod(o, 'hl', '手写', () => scriptTitle(o, txt(o, 'hl', 'Makeup'), b.r - b.w * 0.25, b.b - b.h * 0.12, 6.5, o.a, -8, 0.4, true, pcol(o, 'hlInk', '字色', '#FFFFFF')))
    const t = cc(o, 0)
    mod(o, 'sparkle', '闪光', () => {
      const col = pcol(o, 'sparkleCol', '颜色', '#FFFFFF')
      sparkle(o, t.r - o.u * 6, t.y + o.u * 6, 2.4, col)
      sparkle(o, t.r - o.u * 10, t.y + o.u * 10, 1.4, col, 0.4)
    })
  }
})

def({
  layout: 'vs-label',
  name: 'VS 对比·现状/理想',
  a: '#4C8DFF',
  b: '#FFFFFF',
  texts: [['l1', '左标签', '生活现状'], ['l2', '右标签', '理想生活'], ['s1', '左小字', '迷茫/烦恼/困扰'], ['s2', '右小字', '向往/目标/未来']],
  cells: [cell(0.03, 0.03, 0.5, 0.86), cell(0.55, 0.03, 0.42, 0.43), cell(0.55, 0.46, 0.42, 0.43)],
  under: darkBg('#0F1D33', '#081120'),
  over: (o) => {
    whiteEdges(o, 0.4)
    const l = cc(o, 0)
    const r = cc(o, 2)
    mod(o, 'vs', 'VS', () => vsBadge(o, l.r + o.u * 1, l.y + l.h * 0.45, 8, o.a, 0.2, pcol(o, 'vsInk', '字色', '#FFFFFF')))
    const k1 = apBack(o, 0.3, 0.45)
    const k2 = apBack(o, 0.45, 0.45)
    // 左右两块标签 / 两行小字一个样式：共用颜色
    const bg = rgba(pcol(o, 'pillBg', '标签底色', '#141822'), 0.88)
    const fg = pcol(o, 'pillInk', '标签字色', '#FFFFFF')
    const sc = rgba(pcol(o, 'sInk', '小字颜色', '#FFFFFF'), 0.85)
    mod(o, 'l1', '左标签', () => pill(o, txt(o, 'l1', '生活现状'), l.cx, l.b - o.u * 5, 3.4, bg, fg, undefined, k1))
    mod(o, 'l2', '右标签', () => pill(o, txt(o, 'l2', '理想生活'), r.cx, r.b - o.u * 5, 3.4, bg, fg, undefined, k2))
    mod(o, 's1', '左小字', () => say(o, txt(o, 's1', '迷茫/烦恼/困扰'), l.cx, Y(o, 0.94), { size: 2.6, color: sc, weight: 500, k: ap(o, 0.5, 0.5) }))
    mod(o, 's2', '右小字', () => say(o, txt(o, 's2', '向往/目标/未来'), r.cx, Y(o, 0.94), { size: 2.6, color: sc, weight: 500, k: ap(o, 0.6, 0.5) }))
  }
})

def({
  layout: 'diary-collage',
  name: '多画面拼贴·Travel Diary',
  a: '#FF6FB5',
  b: '#2B2B2B',
  texts: [['hl', '便签', 'Travel\nDiary ♡']],
  cells: [
    cell(0.03, 0.02, 0.57, 0.31),
    cell(0.6, 0.02, 0.37, 0.31),
    cell(0.03, 0.33, 0.37, 0.31),
    cell(0.4, 0.33, 0.57, 0.31),
    cell(0.03, 0.64, 0.6, 0.34)
  ],
  under: darkBg(),
  over: (o) => {
    whiteEdges(o, 0.4)
    mod(o, 'hl', '便签', () => {
      const lines = txt(o, 'hl', 'Travel\nDiary ♡').split('\n')
      stickyNote(o, ...pt(o, 0.8, 0.81), 28, 22, 6, lines, pcol(o, 'noteCol', '便签颜色', '#FFF6D8'), pcol(o, 'noteInk', '字色', '#2B2B2B'), 0.3, 4.2)
    })
    mod(o, 'sun', '太阳涂鸦', () => doodleSun(o, ...pt(o, 0.9, 0.06), 3, pcol(o, 'sunCol', '颜色', '#FFFFFF'), ap(o, 0.5, 0.4)))
  }
})

// ═══════════════════════════════════════════════════════════════════
// 注册
// ═══════════════════════════════════════════════════════════════════

export type SplitRefEntry = {
  /** 效果 id：fx-split-ref-<layout>（分屏）/ fx-split-pb-<layout>（排版） */
  id: string
  name: string
  /** 默认动画 */
  anim: string
  /** 这一款自己的参数（装饰开关、主副色、文案），接在通用分屏参数后面 */
  params: MotionParamDef[]
  /** ref = 效果分类「分屏」，pb = 效果分类「排版」 */
  family: 'ref' | 'pb'
  /** 通用分屏参数的默认值覆盖 */
  defaults?: Record<string, number | string | boolean>
}

/**
 * 这一款的装饰到底读不读主色 / 副色 / 装饰字号：把装饰按缩略图状态（全部出现）真画一遍，记下读了哪些。
 *
 * 四个装饰参数原来是给 84 款一律挂上的，而有的款装饰只用固定色、有的没有字（装饰字号只进文字类装饰），
 * 有两款压根没有上层装饰（「装饰元素」开关只管上层）—— 控件体检里主色 33 款、副色 45 款、
 * 装饰字号 46 款拖了没反应。拿不到画布（非浏览器环境）就全保留。
 *
 * 同一遍顺手量出「元件」和这一款自己的小参数（mod / pcol / pnum… 见 layoutMods.ts）：竖屏 9:16 和横屏 16:9
 * 各画一遍取并集（有的元件只在某个画幅里出现），顺序 = 第一次画到的顺序。
 */
function decoUsage(d: RefDef): { a: boolean; b: boolean; scale: boolean; mods: ModProbe } {
  const mods: ModProbe = { mods: [], extras: [] }
  const all = { a: true, b: true, scale: true, mods }
  if (typeof document === 'undefined') return all
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) return all
  const used = { a: false, b: false, scale: false }
  const params = new Proxy({ thumb: true } as MotionValues, {
    get(target, key) {
      if (key === 'decoScale') used.scale = true
      return target[key as string]
    }
  })
  const n = d.cells.length
  let failed = false
  // 画布取小（启动时三百多款每款量两遍，画布越小越快；量的是「读了什么、进了哪些元件」，不看像素）
  for (const [w, h] of [
    [144, 256],
    [256, 144]
  ]) {
    canvas.width = w
    canvas.height = h
    const o = {
      c: ctx,
      w,
      h,
      u: Math.min(w, h) / 100,
      t: 1,
      d: 5,
      p: params,
      thumb: true,
      intro: 0.6 + 0.12 * Math.max(0, n - 1),
      out: 1,
      cells: splitCells(keyOf(d), n, w, h, 8),
      flip: isFlip(d, w, h)
    } as unknown as O
    let a = d.a ?? '#FF6FB5'
    let b = d.b ?? '#FFFFFF'
    Object.defineProperty(o, 'a', {
      get: () => ((used.a = true), noteAccent('a'), a),
      set: (v: string) => void (a = v),
      enumerable: true
    })
    Object.defineProperty(o, 'b', {
      get: () => ((used.b = true), noteAccent('b'), b),
      set: (v: string) => void (b = v),
      enumerable: true
    })
    probeMods(() => {
      try {
        d.under?.(o)
        d.over?.(o)
      } catch {
        failed = true
      }
    }, mods)
  }
  return failed ? all : { ...used, mods }
}

/** 图片格参数（「元件」组最后几节）：每个不铺满整屏的格子 —— 位移 / 缩放（跟着它的装饰：白边、说明字一起走） */
function cellParams(d: RefDef): MotionParamDef[] {
  const out: MotionParamDef[] = []
  d.cells.forEach((c, i) => {
    if (!movableCell(c)) return
    const base = { group: 'mods' as const, section: `图片格 ${i + 1}` }
    out.push(
      { ...base, key: cellKey(i, 'x'), label: '水平位移', type: 'range', min: -0.5, max: 0.5, step: 0.005, hardMin: -1.5, hardMax: 1.5, default: 0 },
      { ...base, key: cellKey(i, 'y'), label: '垂直位移', type: 'range', min: -0.5, max: 0.5, step: 0.005, hardMin: -1.5, hardMax: 1.5, default: 0 },
      { ...base, key: cellKey(i, 's'), label: '缩放', type: 'range', min: 0.3, max: 2.5, step: 0.01, hardMin: 0.05, hardMax: 6, default: 1 }
    )
  })
  return out
}

function paramsOf(d: RefDef): MotionParamDef[] {
  const use = decoUsage(d)
  const { mods, look } = modParamDefs(use.mods)
  const out: MotionParamDef[] = [
    // 「装饰元素」只管上层装饰（见 painter 里的 overlay 判断），没有上层装饰的款不挂这个开关
    ...(d.over ? [{ key: 'deco', label: '装饰元素', type: 'toggle', group: 'look', default: true } as MotionParamDef] : []),
    ...(use.a ? [{ key: 'accent', label: '主色', type: 'color', group: 'look', default: d.a ?? '#FF6FB5' } as MotionParamDef] : []),
    ...(use.b ? [{ key: 'accent2', label: '副色', type: 'color', group: 'look', default: d.b ?? '#FFFFFF' } as MotionParamDef] : []),
    ...(use.scale
      ? [{ key: 'decoScale', label: '装饰缩放', type: 'range', group: 'look', default: 1, min: 0.5, max: 2, step: 0.01 } as MotionParamDef]
      : []),
    // 分组圆角（画面短边 %，见 RefDef.rounds / split.ts 的 splitCellRadius）
    ...(d.rounds ?? []).map(
      // 滑杆上限至少要放得下默认值（p48 金句便签的人像圆角默认 12%，原来上限 8，滑杆一碰就跳、重置也回不去；fx-lint 2026-12-11）
      ([key, label, value]): MotionParamDef => ({ key, label, type: 'range', group: 'look', min: 0, max: Math.max(8, Math.ceil(value)), step: 0.1, hardMax: 50, unit: '%', default: value })
    ),
    ...look
  ]
  for (const [key, label, value] of d.texts ?? []) out.push({ key, label, type: 'text', group: 'text', default: value })
  out.push(...mods, ...cellParams(d))
  return out
}

function painter(d: RefDef, fn: Deco, overlay: boolean): NonNullable<Parameters<typeof registerCustomSplitLayout>[1]['paintOverlay']> {
  const layout = keyOf(d)
  // These templates expose both a main colour and a local ink picker.
  // A default value populated by mergeEffectParams should inherit the main
  // colour, while a distinct local edit still takes priority.
  const inherited = layout === 'pb-p26-stack-preview' ? 'cardInk'
    : layout === 'pb-p29-wide-oval-product' || layout === 'pb-p30-diagonal-split' ? 'tInk' : undefined
  const n = d.cells.length
  return (ctx, width, height, _progress, time, duration, params) => {
    if (inherited && params[inherited] === d.a && params.accent && params.accent !== d.a)
      params = { ...params, [inherited]: '' }
    if (overlay && !boolParam(params, 'deco', true)) return
    const thumb = params.thumb === true
    const inSec = Math.max(0.05, numParam(params, 'inSec', 0.6))
    const stagger = numParam(params, 'stagger', 0.12)
    const outSec = numParam(params, 'outSec', 0.4)
    const gap = thumb ? Math.max(2, width * 0.03) : numParam(params, 'gap', 8)
    const intro = inSec + stagger * Math.max(0, n - 1)
    // 展示时长 > 0 时装饰和格子一起提前退场（同 split.ts 的 outEnd）；0 = 跟随效果条
    const holdSec = Math.max(0, numParam(params, 'holdSec', 0))
    const outEnd = holdSec > 0 ? Math.min(duration, intro + holdSec + outSec) : duration
    const o: O = {
      c: ctx,
      w: width,
      h: height,
      u: Math.min(width, height) / 100,
      t: time,
      d: duration,
      p: params,
      thumb,
      intro,
      out: thumb ? 1 : outSec <= 0 ? (holdSec > 0 && time >= outEnd ? 0 : 1) : clamp((outEnd - time) / outSec, 0, 1),
      // 和真正绘制的格子同一份（带上参数：图片格挪了，挂在格子上的装饰跟着走）
      cells: splitCells(layout, n, width, height, gap, undefined, 0, { values: params }),
      a: strParam(params, 'accent', d.a ?? '#FF6FB5'),
      b: strParam(params, 'accent2', d.b ?? '#FFFFFF'),
      flip: isFlip(d, width, height)
    }
    ctx.save()
    try {
      fn(o)
    } finally {
      ctx.restore()
    }
  }
}

let installed = false

/** 把参考版式分屏注册进自定义分屏通道（effects.ts 模块加载时调一次） */
export function installSplitRef(): void {
  if (installed) return
  installed = true
  for (const d of DEFS) {
    registerCustomSplitLayout(keyOf(d), {
      cells: d.cells,
      cellsFor: (width, height, values) => adaptCells(d, width, height, values),
      paintUnderlay: d.under ? painter(d, d.under, false) : undefined,
      paintOverlay: d.over ? painter(d, d.over, true) : undefined
    })
  }
}

/** 效果面板条目（effects.ts 拼进 EFFECTS）。params 第一次读时才算（要把装饰空画两遍量元件，见 decoUsage） */
export function splitRefEntries(): SplitRefEntry[] {
  return DEFS.map((d) => {
    let params: MotionParamDef[] | undefined
    const entry = {
      id: `fx-split-${keyOf(d)}`,
      name: d.name,
      anim: d.anim ?? 'reveal',
      family: d.family ?? 'ref',
      defaults: d.defaults
    } as SplitRefEntry
    return Object.defineProperty(entry, 'params', {
      enumerable: true,
      configurable: true,
      get: (): MotionParamDef[] => (params ??= paramsOf(d))
    })
  })
}

// ═══════════════════════════════════════════════════════════════════
// r12：美妆 / 穿搭 小红书封面 9 款（粉色笔刷标签 + ▶ 播放数）
// ═══════════════════════════════════════════════════════════════════

def({
  layout: 'xhs-detail4',
  name: '主图右四细节·Daily Makeup',
  a: '#FF8BC8',
  b: '#FFFFFF',
  texts: [['hl', '大标题', 'Daily\nMakeup'], ['sub', '右上小字', 'Simple ♡\nQuick ♡\nNatural'], ['l1', '笔刷标签', 'Makeup ♡\nTutorial'], ['n', '播放数', '236.4K']],
  cells: [cell(0, 0, 1, 1), cell(0.7, 0.2, 0.27, 0.16), cell(0.7, 0.365, 0.27, 0.16), cell(0.7, 0.53, 0.27, 0.16), cell(0.7, 0.695, 0.27, 0.16)],
  over: (o) => {
    const ec = edgeCol(o)
    const ew = edgeW(o, 0.6)
    if (ew > 0) for (let i = 1; i < o.cells.length; i += 1) outlineCell(o, i, ec, ew, ap(o, 0.08 * i, 0.5))
    mod(o, 'hl', '大标题', () => {
      const hl = txt(o, 'hl', 'Daily\nMakeup').split('\n')
      say(o, hl[0] ?? '', ...pt(o, 0.26, 0.07), { size: 11, family: F.script, weight: 700, color: pcol(o, 'hlInk', '字色', '#FFFFFF'), rot: -10, k: ap(o, 0, 0.6) })
      if (hl[1]) say(o, hl[1], ...pt(o, 0.36, 0.135), { size: 11, family: F.script, weight: 700, color: o.a, rot: -10, k: ap(o, 0.3, 0.6) })
    })
    mod(o, 'sub', '右上小字', () => {
      const ink = pcol(o, 'subInk', '字色', '#FFFFFF')
      txt(o, 'sub', 'Simple ♡\nQuick ♡\nNatural').split('\n').forEach((line, i) => {
        say(o, line, ...pt(o, 0.84, 0.035 + i * 0.03), { size: 3.4, family: F.script, weight: 700, color: ink, rot: -8, k: ap(o, 0.5 + i * 0.15, 0.4) })
      })
    })
    mod(o, 'sparkle', '闪光', () => sparkle(o, ...pt(o, 0.08, 0.2), 2.4, '#FFFFFF'))
    mod(o, 'l1', '笔刷标签', () => brushLabel(o, txt(o, 'l1', 'Makeup ♡\nTutorial'), ...pt(o, 0.72, 0.92), 4.4, o.a, pcol(o, 'l1Ink', '字色', '#1B1D22'), -10, 0.6))
    mod(o, 'n', '播放数', () => playCount(o, ...pt(o, 0.06, 0.965), txt(o, 'n', '236.4K'), 4.4, pcol(o, 'nInk', '颜色', '#FFFFFF')))
  }
})

def({
  layout: 'steps-ba',
  name: '前后对比+步骤栏·Transformation',
  a: '#FF8BC8',
  b: '#F6D9B8',
  texts: [['hl', '大标题', 'Makeup\nTransformation'], ['l1', '左标签', 'Before'], ['l2', '右标签', 'After'], ['steps', '步骤（/分隔）', 'Clean/Base/Eye/Lip'], ['n', '播放数', '182.6K']],
  cells: [cell(0.03, 0.17, 0.47, 0.6), cell(0.5, 0.17, 0.47, 0.6)],
  under: darkBg('#0C0C0F', '#050506'),
  over: (o) => {
    whiteEdges(o, 0.35)
    mod(o, 'hl', '大标题', () => {
      const hl = txt(o, 'hl', 'Makeup\nTransformation').split('\n')
      const ink = pcol(o, 'hlInk', '字色', '#FFFFFF')
      say(o, hl[0] ?? '', ...pt(o, 0.3, 0.05), { size: 8, family: F.script, weight: 700, color: ink, rot: -6, k: ap(o, 0, 0.5) })
      say(o, hl[1] ?? '', ...pt(o, 0.44, 0.11), { size: 7.5, family: F.script, weight: 700, color: ink, rot: -6, k: ap(o, 0.25, 0.6) })
    })
    mod(o, 'crown', '皇冠涂鸦', () => doodleCrown(o, ...pt(o, 0.86, 0.085), 2.6, '#FFD95A', ap(o, 0.6, 0.4)))
    const l = cc(o, 0)
    const r = cc(o, 1)
    mod(o, 'l1', '左标签', () => brushLabel(o, txt(o, 'l1', 'Before'), l.cx - o.u * 6, l.b - o.u * 4, 4, o.b, pcol(o, 'l1Ink', '字色', '#3B2A22'), -8, 0.3))
    mod(o, 'l2', '右标签', () => brushLabel(o, txt(o, 'l2', 'After'), r.cx + o.u * 6, r.b - o.u * 4, 4, o.a, pcol(o, 'l2Ink', '字色', '#3B1A2A'), -8, 0.45))
    mod(o, 'arrow', '箭头涂鸦', () => doodleArrow(o, l.r - o.u * 7, l.cy + o.u * 18, r.x + o.u * 7, l.cy + o.u * 18, -4, '#FFFFFF', ap(o, 0.4, 0.5)))
    mod(o, 'steps', '步骤栏', () => {
      const steps = txt(o, 'steps', 'Clean/Base/Eye/Lip').split('/').filter(Boolean).slice(0, 5)
      const icons: IconKind[] = ['face', 'brush', 'eye', 'lip', 'star']
      const col = pcol(o, 'stepCol', '颜色', '#FFFFFF')
      steps.forEach((s, i) => {
        const k = apBack(o, 0.5 + i * 0.12, 0.4)
        if (k <= 0) return
        const x = X(o, (i + 0.5) / steps.length)
        const y = Y(o, 0.85)
        o.c.save()
        o.c.translate(x, y)
        o.c.scale(k, k)
        o.c.translate(-x, -y)
        o.c.beginPath()
        o.c.arc(x, y, o.u * 5, 0, TAU)
        stroke(o, col, 0.4)
        icon_(o, icons[i] ?? 'star', x, y, 2.6, col)
        say(o, s, x, y + o.u * 8, { size: 2.6, family: F.en, weight: 600, color: rgba(col, 0.85) })
        o.c.restore()
      })
    })
    mod(o, 'n', '播放数', () => playCount(o, ...pt(o, 0.06, 0.965), txt(o, 'n', '182.6K'), 4.4, pcol(o, 'nInk', '颜色', '#FFFFFF')))
  }
})

def({
  layout: 'polaroid-rail',
  name: '主图右侧斜贴三卡·OOTD',
  a: '#9CCBFF',
  b: '#FFFFFF',
  texts: [['hl', '大标题', 'OOTD'], ['sub', '左侧小字', 'Fashion ♡\nStyle ♡\nDaily ♡'], ['l1', '笔刷标签', 'My Outfit\nToday ♡'], ['n', '播放数', '403.2K']],
  cells: [
    cell(0, 0, 1, 1),
    cell(0.63, 0.22, 0.33, 0.19, { rotate: 4, mat: 'card' }),
    cell(0.61, 0.44, 0.33, 0.19, { rotate: -3, mat: 'card' }),
    cell(0.64, 0.66, 0.31, 0.17, { rotate: 5, mat: 'card' })
  ],
  over: (o) => {
    mod(o, 'hl', '大标题', () => {
      say(o, txt(o, 'hl', 'OOTD'), ...pt(o, 0.72, 0.08), { size: 13, family: F.script, weight: 700, color: pcol(o, 'hlInk', '字色', '#FFFFFF'), rot: -8, k: ap(o, 0, 0.6) })
      o.c.beginPath()
      o.c.moveTo(...pt(o, 0.5, 0.13))
      o.c.quadraticCurveTo(...pt(o, 0.7, 0.15), X(o, 0.5 + 0.4 * ap(o, 0.5, 0.4)), Y(o, 0.115))
      stroke(o, o.a, 1.2, o.a, 1.5)
    })
    mod(o, 'heart', '爱心涂鸦', () => doodleHeart(o, ...pt(o, 0.93, 0.04), 3, o.a, ap(o, 0.6, 0.4)))
    mod(o, 'sub', '左侧小字', () => {
      const ink = pcol(o, 'subInk', '字色', '#FFFFFF')
      txt(o, 'sub', 'Fashion ♡\nStyle ♡\nDaily ♡').split('\n').forEach((line, i) => {
        say(o, line, ...pt(o, 0.04, 0.04 + i * 0.03), { size: 3.6, family: F.script, weight: 700, color: ink, align: 'left', rot: -8, k: ap(o, 0.3 + i * 0.15, 0.4) })
      })
    })
    mod(o, 'l1', '笔刷标签', () => brushLabel(o, txt(o, 'l1', 'My Outfit\nToday ♡'), ...pt(o, 0.76, 0.9), 4.2, o.a, pcol(o, 'l1Ink', '字色', '#14243A'), -10, 0.6))
    mod(o, 'n', '播放数', () => playCount(o, ...pt(o, 0.06, 0.965), txt(o, 'n', '403.2K'), 4.4, pcol(o, 'nInk', '颜色', '#FFFFFF')))
  }
})

def({
  layout: 'checklist',
  name: '全屏+撕纸清单·My Favorite',
  a: '#FF8BC8',
  b: '#F5F1E8',
  texts: [['hl', '大标题', 'My\nFavorite\nMakeup'], ['list', '清单（/分隔）', 'Foundation/Eyeshadow/Blush/Lipstick/Brush'], ['sub', '右下小字', 'Good Makeup\nGood Mood'], ['n', '播放数', '267.4K']],
  cells: [cell(0, 0, 1, 1)],
  over: (o) => {
    mod(o, 'hl', '大标题', () => {
      const ink = pcol(o, 'hlInk', '字色', '#FFFFFF')
      const hl = txt(o, 'hl', 'My\nFavorite\nMakeup').split('\n')
      hl.forEach((line, i) => say(o, line, ...pt(o, 0.08 + i * 0.05, 0.07 + i * 0.055), { size: 9, family: F.script, weight: 700, color: ink, align: 'left', rot: -10, k: ap(o, i * 0.25, 0.5) }))
    })
    mod(o, 'crown', '皇冠涂鸦', () => doodleCrown(o, ...pt(o, 0.5, 0.1), 2.4, pcol(o, 'crownCol', '颜色', '#FFD95A'), ap(o, 0.7, 0.4)))
    mod(o, 'heart', '爱心涂鸦', () => doodleHeart(o, ...pt(o, 0.64, 0.2), 3, o.a, ap(o, 0.8, 0.4)))
    // 撕纸卡（纸 = 副色）
    mod(o, 'list', '撕纸清单', () => {
      const k = apBack(o, 0.3, 0.5)
      if (k <= 0) return
      const ink = pcol(o, 'listInk', '字色', '#2B2B2B')
      const gap = pnum(o, 'listGap', '行距', 1.55, 1.1, 2.6, 0.01)
      const c = o.c
      const pts = tornPts(0.56, 0.24, 0.4, 0.27, 5, 0.008, 12)
      c.save()
      c.translate(...pt(o, 0.76, 0.375))
      c.rotate(0.04)
      c.scale(k, k)
      c.translate(-X(o, 0.76), -Y(o, 0.375))
      c.beginPath()
      pts.forEach(([px, py], i) => (i ? c.lineTo(...pt(o, px, py)) : c.moveTo(...pt(o, px, py))))
      c.closePath()
      fillPath(o, o.b, 2)
      checklist(o, txt(o, 'list', 'Foundation/Eyeshadow/Blush/Lipstick/Brush').split('/').filter(Boolean).slice(0, 6), ...pt(o, 0.6, 0.28), 3.4, ink, ink, 0.6, gap)
      c.restore()
    })
    mod(o, 'sub', '右下小字', () => {
      const ink = pcol(o, 'subInk', '字色', '#FFFFFF')
      txt(o, 'sub', 'Good Makeup\nGood Mood').split('\n').forEach((line, i) => {
        say(o, line, ...pt(o, 0.66, 0.88 + i * 0.035), { size: 4.2, family: F.script, weight: 700, color: ink, rot: -8, k: ap(o, 1 + i * 0.2, 0.4) })
      })
      icon_(o, 'face', ...pt(o, 0.9, 0.93), 2.6, ink)
    })
    mod(o, 'n', '播放数', () => playCount(o, ...pt(o, 0.06, 0.965), txt(o, 'n', '267.4K'), 4.4, pcol(o, 'nInk', '颜色', '#FFFFFF')))
  }
})

def({
  layout: 'routine',
  name: '主图右三格+步骤·Skincare',
  a: '#FF8BC8',
  b: '#FFFFFF',
  texts: [['hl', '大标题', 'Skincare\nRoutine'], ['list', '步骤（/分隔）', 'Cleanse/Tone/Serum/Moisturize'], ['l1', '笔刷标签', 'Healthy\nGlowing\nSkin'], ['n', '播放数', '195.6K']],
  cells: [cell(0, 0, 1, 1), cell(0.72, 0.2, 0.25, 0.14), cell(0.72, 0.355, 0.25, 0.14), cell(0.72, 0.51, 0.25, 0.14)],
  over: (o) => {
    const ec = edgeCol(o)
    const ew = edgeW(o, 0.6)
    if (ew > 0) for (let i = 1; i < o.cells.length; i += 1) outlineCell(o, i, ec, ew, ap(o, 0.08 * i, 0.5))
    mod(o, 'hl', '大标题', () => {
      const ink = pcol(o, 'hlInk', '字色', '#FFFFFF')
      const hl = txt(o, 'hl', 'Skincare\nRoutine').split('\n')
      hl.forEach((line, i) => say(o, line, ...pt(o, 0.72 + i * 0.05, 0.065 + i * 0.055), { size: 8, family: F.script, weight: 700, color: ink, rot: -8, k: ap(o, i * 0.25, 0.5) }))
    })
    mod(o, 'heart', '爱心涂鸦', () => doodleHeart(o, ...pt(o, 0.94, 0.04), 2.4, o.a, ap(o, 0.6, 0.4)))
    mod(o, 'list', '步骤清单', () => {
      const ink = pcol(o, 'listInk', '字色', '#FFFFFF')
      const gap = pnum(o, 'listGap', '行距', 1.55, 1.1, 2.6, 0.01)
      checklist(o, txt(o, 'list', 'Cleanse/Tone/Serum/Moisturize').split('/').filter(Boolean).slice(0, 6), ...pt(o, 0.06, 0.7), 4.6, ink, ink, 0.5, gap)
    })
    mod(o, 'l1', '笔刷标签', () => brushLabel(o, txt(o, 'l1', 'Healthy\nGlowing\nSkin'), ...pt(o, 0.78, 0.85), 4, o.a, pcol(o, 'l1Ink', '字色', '#2A1420'), -10, 0.8))
    mod(o, 'n', '播放数', () => playCount(o, ...pt(o, 0.06, 0.965), txt(o, 'n', '195.6K'), 4.4, pcol(o, 'nInk', '颜色', '#FFFFFF')))
  }
})

def({
  layout: 'street-3',
  name: '主图右侧错位三格·Street Style',
  a: '#FF8BC8',
  b: '#FFD95A',
  texts: [['hl', '大标题', 'Street\nStyle'], ['l1', '笔刷标签', 'Simple ♡\nBut Stylish'], ['n', '播放数', '421.9K']],
  cells: [
    cell(0, 0, 1, 1),
    cell(0.7, 0.24, 0.27, 0.15, { mat: 'card', rotate: 2 }),
    cell(0.66, 0.41, 0.27, 0.15, { mat: 'card', rotate: -2 }),
    cell(0.7, 0.58, 0.27, 0.15, { mat: 'card', rotate: 2 })
  ],
  over: (o) => {
    mod(o, 'hl', '大标题', () => {
      const ink = pcol(o, 'hlInk', '字色', '#FFFFFF')
      const hl = txt(o, 'hl', 'Street\nStyle').split('\n')
      hl.forEach((line, i) => say(o, line, ...pt(o, 0.06 + i * 0.06, 0.07 + i * 0.05), { size: 8, family: F.script, weight: 700, color: ink, align: 'left', rot: -8, k: ap(o, i * 0.25, 0.5) }))
    })
    mod(o, 'crown', '皇冠涂鸦', () => doodleCrown(o, ...pt(o, 0.45, 0.065), 2.4, o.b, ap(o, 0.6, 0.4)))
    // 手绘线条闪烁
    mod(o, 'sparkle', '闪光', () => {
      for (let i = 0; i < 4; i += 1) sparkle(o, X(o, 0.1 + rnd(i, 3) * 0.5), Y(o, 0.25 + rnd(i, 4) * 0.4), 1.4, o.a, i * 0.3)
    })
    mod(o, 'l1', '笔刷标签', () => brushLabel(o, txt(o, 'l1', 'Simple ♡\nBut Stylish'), ...pt(o, 0.72, 0.88), 4.4, o.a, pcol(o, 'l1Ink', '字色', '#1B1D22'), -10, 0.6))
    mod(o, 'n', '播放数', () => playCount(o, ...pt(o, 0.06, 0.965), txt(o, 'n', '421.9K'), 4.4, pcol(o, 'nInk', '颜色', '#FFFFFF')))
  }
})

def({
  layout: 'two-looks',
  name: '一天两套·2 Looks 1 Day',
  a: '#9CCBFF',
  b: '#FF9AC8',
  texts: [['hl', '大标题', '2 Looks'], ['tag', '圈注', '1 Day'], ['l1', '左标签', 'Casual'], ['l2', '右标签', 'Chic'], ['n', '播放数', '318.7K']],
  cells: [polyCell([[0.03, 0.17], [0.55, 0.15], [0.5, 0.97], [0.03, 0.97]]), polyCell([[0.57, 0.15], [0.97, 0.13], [0.97, 0.97], [0.52, 0.97]])],
  under: darkBg('#0C0C0F', '#050506'),
  over: (o) => {
    const ec = edgeCol(o)
    const ew = edgeW(o, 0.45)
    if (ew > 0) for (let i = 0; i < 2; i += 1) outlineCell(o, i, ec, ew, ap(o, 0.1 * i, 0.5))
    mod(o, 'hl', '大标题', () => say(o, txt(o, 'hl', '2 Looks'), ...pt(o, 0.36, 0.075), { size: 12, family: F.script, weight: 700, color: pcol(o, 'hlInk', '字色', '#FFFFFF'), rot: -6, k: ap(o, 0, 0.6) }))
    mod(o, 'tag', '圈注', () => {
      const col = pcol(o, 'tagInk', '颜色', '#FFFFFF')
      const k = ap(o, 0.5, 0.5)
      if (k <= 0) return
      o.c.beginPath()
      o.c.ellipse(...pt(o, 0.82, 0.06), o.u * 10, o.u * 4.6, -0.1, -0.5, -0.5 + TAU * 1.08 * k)
      stroke(o, col, 0.45)
      say(o, txt(o, 'tag', '1 Day'), ...pt(o, 0.82, 0.06), { size: 4.4, family: F.script, weight: 700, color: col, rot: -6, k })
    })
    const l = cc(o, 0)
    const r = cc(o, 1)
    mod(o, 'l1', '左标签', () => brushLabel(o, txt(o, 'l1', 'Casual'), l.cx - o.u * 4, l.b - o.u * 16, 4.4, o.a, pcol(o, 'l1Ink', '字色', '#14243A'), -10, 0.3))
    mod(o, 'l2', '右标签', () => brushLabel(o, txt(o, 'l2', 'Chic'), r.cx + o.u * 2, r.b - o.u * 16, 4.4, o.b, pcol(o, 'l2Ink', '字色', '#2A1420'), -10, 0.45))
    mod(o, 'arrow', '箭头涂鸦', () => doodleArrow(o, l.cx + o.u * 4, l.cy, r.cx - o.u * 6, l.cy, -5, '#FFFFFF', ap(o, 0.5, 0.5)))
    mod(o, 'n', '播放数', () => playCount(o, ...pt(o, 0.07, 0.94), txt(o, 'n', '318.7K'), 4.4, pcol(o, 'nInk', '颜色', '#FFFFFF')))
  }
})

def({
  layout: 'summer-look',
  name: '主图右三竖+便签·Summer Look',
  a: '#FFE34D',
  b: '#FFFFFF',
  texts: [['hl', '大标题', 'Summer\nLook'], ['note', '便签', 'Travel ♡\nFashion\nLife ♡'], ['n', '播放数', '298.3K']],
  cells: [cell(0.02, 0.02, 0.68, 0.96), cell(0.7, 0.02, 0.28, 0.22), cell(0.7, 0.24, 0.28, 0.22), cell(0.7, 0.46, 0.28, 0.22)],
  under: skyBg(),
  over: (o) => {
    whiteEdges(o, 0.5)
    // 标题连同下面那道笔刷是一个元件（原来太阳画在两者之间，两者不重叠，挪到后面画不影响画面）
    mod(o, 'hl', '大标题', () => {
      const ink = pcol(o, 'hlInk', '字色', '#FFFFFF')
      const hl = txt(o, 'hl', 'Summer\nLook').split('\n')
      hl.forEach((line, i) => say(o, line, ...pt(o, 0.08 + i * 0.1, 0.08 + i * 0.06), { size: 10, family: F.script, weight: 700, color: ink, align: 'left', rot: -10, glow: 'rgba(0,60,120,0.6)', k: ap(o, i * 0.25, 0.5) }))
      o.c.beginPath()
      o.c.moveTo(...pt(o, 0.2, 0.2))
      o.c.quadraticCurveTo(...pt(o, 0.4, 0.21), X(o, 0.2 + 0.36 * ap(o, 0.7, 0.4)), Y(o, 0.185))
      stroke(o, o.a, 1, o.a, 1)
    })
    mod(o, 'sun', '太阳涂鸦', () => doodleSun(o, ...pt(o, 0.6, 0.12), 3.6, '#FFFFFF', ap(o, 0.6, 0.4)))
    mod(o, 'note', '便签', () =>
      stickyNote(o, ...pt(o, 0.84, 0.84), 26, 24, 4, txt(o, 'note', 'Travel ♡\nFashion\nLife ♡').split('\n'), pcol(o, 'noteCol', '便签颜色', '#FFFDF6'), pcol(o, 'noteInk', '字色', '#2B2B2B'), 0.4, 3.8)
    )
    mod(o, 'n', '播放数', () => playCount(o, ...pt(o, 0.06, 0.965), txt(o, 'n', '298.3K'), 4.4, pcol(o, 'nInk', '颜色', '#FFFFFF')))
  }
})

def({
  layout: 'care-ba',
  name: '左右对比+护理步骤·Skin Care',
  a: '#FF8BC8',
  b: '#FFFFFF',
  texts: [['hl', '大标题', 'Makeup\n& Skin Care'], ['l1', '左标签', 'Before'], ['l2', '右标签', 'After'], ['steps', '步骤（/分隔）', 'Cleanse/Moisturize/Makeup/Glow'], ['n', '播放数', '369.8K']],
  cells: [cell(0, 0, 0.5, 0.82), cell(0.5, 0, 0.5, 0.82)],
  under: darkBg('#0C0C0F', '#050506'),
  over: (o) => {
    const c = o.c
    // 中缝白线贴着两格交界、从画面顶边画下来，不做元件（缩放会被画面边截掉）：颜色 / 粗细可调，粗细 0 = 不画
    const lineCol = rgba(pcol(o, 'lineCol', '中缝线颜色', '#FFFFFF'), 0.9)
    const lw = pnum(o, 'lineW', '中缝线粗细', 0.35, 0, 2, 0.05)
    if (lw > 0) {
      c.beginPath()
      c.moveTo(o.w / 2, 0)
      c.lineTo(o.w / 2, Y(o, 0.82 * ap(o, 0, 0.5)))
      stroke(o, lineCol, lw)
    }
    mod(o, 'hl', '大标题', () => {
      const ink = pcol(o, 'hlInk', '字色', '#FFFFFF')
      const hl = txt(o, 'hl', 'Makeup\n& Skin Care').split('\n')
      hl.forEach((line, i) => say(o, line, ...pt(o, 0.45 + i * 0.05, 0.06 + i * 0.05), { size: 7, family: F.script, weight: 700, color: ink, rot: -8, k: ap(o, i * 0.25, 0.5) }))
    })
    mod(o, 'heart', '爱心涂鸦', () => doodleHeart(o, ...pt(o, 0.84, 0.05), 2.6, o.a, ap(o, 0.6, 0.4)))
    mod(o, 'l1', '左标签', () =>
      say(o, txt(o, 'l1', 'Before'), ...pt(o, 0.22, 0.74), { size: 5, family: F.script, weight: 700, color: pcol(o, 'l1Ink', '字色', '#FFFFFF'), rot: -8, glow: 'rgba(0,0,0,0.6)', k: ap(o, 0.3, 0.5) })
    )
    mod(o, 'l2', '右标签', () => say(o, txt(o, 'l2', 'After'), ...pt(o, 0.78, 0.74), { size: 5, family: F.script, weight: 700, color: o.a, rot: -8, glow: 'rgba(0,0,0,0.6)', k: ap(o, 0.45, 0.5) }))
    mod(o, 'arrow', '箭头涂鸦', () => doodleArrow(o, ...pt(o, 0.38, 0.7), ...pt(o, 0.6, 0.7), -5, '#FFFFFF', ap(o, 0.5, 0.5)))
    mod(o, 'steps', '护理步骤', () => {
      const col = pcol(o, 'stepCol', '颜色', '#FFFFFF')
      const steps = txt(o, 'steps', 'Cleanse/Moisturize/Makeup/Glow').split('/').filter(Boolean).slice(0, 5)
      const icons: IconKind[] = ['drop', 'cup', 'brush', 'star', 'heart']
      steps.forEach((s, i) => {
        const k = ap(o, 0.6 + i * 0.12, 0.4)
        if (k <= 0) return
        const x = X(o, (i + 0.5) / steps.length)
        c.save()
        c.globalAlpha *= k
        icon_(o, icons[i] ?? 'star', x, Y(o, 0.865), 2.8, col)
        say(o, s, x, Y(o, 0.905), { size: 2.6, family: F.script, weight: 700, color: rgba(col, 0.9) })
        c.restore()
      })
    })
    mod(o, 'n', '播放数', () => playCount(o, ...pt(o, 0.06, 0.965), txt(o, 'n', '369.8K'), 4.4, pcol(o, 'nInk', '颜色', '#FFFFFF')))
  }
})

// ═══════════════════════════════════════════════════════════════════
// r13：24 款综合（胶片 / 轮播 / 撕纸 / 时间轴 / 圆形 / 对话 / 直播 / 地图）
// ═══════════════════════════════════════════════════════════════════

def({
  layout: 'film-v',
  orient: 'flip',
  name: '竖向胶片三帧（齿孔滚动）',
  a: '#FFFFFF',
  b: '#FFB13D',
  cells: [cell(0.14, 0.04, 0.72, 0.3), cell(0.14, 0.35, 0.72, 0.3), cell(0.14, 0.66, 0.72, 0.3)],
  under: (o) => {
    darkBg('#16171B', '#0A0A0C')(o)
    const scroll = o.thumb ? 0 : o.t * 1.5
    const base = pcol(o, 'filmCol', '片基颜色', '#0E0F12')
    const hole = rgba(pcol(o, 'holeCol', '齿孔颜色', '#F5F5F5'), 0.92)
    // 横屏转置后胶片变成横向：片基铺满宽度，齿孔在上下两边
    if (o.flip) filmBody(o, -o.u * 2, Y(o, 0.04), o.w + o.u * 4, Y(o, 0.92), false, scroll, base, hole)
    else filmBody(o, X(o, 0.04), -o.u * 2, X(o, 0.92), o.h + o.u * 4, true, scroll, base, hole)
  },
  over: (o) => {
    const side = o.flip ? 0 : -90
    mod(o, 'brand', '胶片字', () => say(o, 'KODAK 400', ...pt(o, 0.09, 0.5), { size: 2, family: F.cond, weight: 700, color: o.b, rot: side, k: ap(o, 0.3, 0.4) }))
    mod(o, 'num', '帧号', () => {
      for (let i = 0; i < 3; i += 1) say(o, `${12 + i}A`, ...pt(o, 0.91, 0.19 + i * 0.31), { size: 1.8, family: F.cond, weight: 700, color: o.b, rot: o.flip ? 0 : 90 })
    })
  }
})

def({
  layout: 'carousel',
  name: '扇形轮播叠卡+分页',
  a: '#FFFFFF',
  b: '#1B1D22',
  anim: 'zoom',
  cells: [
    cell(0.06, 0.27, 0.36, 0.4, { rotate: -9, mat: 'card' }),
    cell(0.58, 0.27, 0.36, 0.4, { rotate: 9, mat: 'card' }),
    cell(0.2, 0.22, 0.6, 0.5, { mat: 'card' })
  ],
  under: (o) => darkBg(pcol(o, 'bgTop', '背景上色', '#2A2C31'), pcol(o, 'bgBot', '背景下色', '#18191C'))(o),
  over: (o) => {
    mod(o, 'arrow', '轮播箭头', () => {
      const col = pcol(o, 'arrowCol', '颜色', '#FFFFFF')
      doodleArrow(o, ...pt(o, 0.38, 0.16), ...pt(o, 0.66, 0.14), -6, col, ap(o, 0.3, 0.5), 0.6)
      doodleArrow(o, ...pt(o, 0.62, 0.12), ...pt(o, 0.36, 0.12), -6, col, ap(o, 0.5, 0.5), 0.6)
    })
    // 分页点连同框住它的角括号
    mod(o, 'dots', '分页点', () => {
      const col = pcol(o, 'dotCol', '颜色', '#FFFFFF')
      brackets(o, ...pt(o, 0.12, 0.76), ...pt(o, 0.76, 0.06), 3, rgba(col, 0.7), 0.4, ap(o, 0.4, 0.4))
      pageDots(o, o.w / 2, Y(o, 0.8), 3, Math.floor(ph(o, 3) * 3), col, 1.6, true)
    })
  }
})

def({
  layout: 'torn-collage',
  orient: 'flip',
  name: '撕纸边不规则拼贴',
  a: '#FFFFFF',
  b: '#E8E2D6',
  anim: 'pop',
  cells: [
    polyCell(tornPts(0.04, 0.05, 0.56, 0.32, 1)),
    polyCell(tornPts(0.58, 0.08, 0.38, 0.22, 2)),
    polyCell(tornPts(0.6, 0.32, 0.36, 0.2, 3)),
    polyCell(tornPts(0.06, 0.42, 0.6, 0.3, 4)),
    polyCell(tornPts(0.3, 0.74, 0.64, 0.22, 5))
  ],
  under: darkBg('#24262B', '#141518'),
  over: (o) => {
    // 撕纸边（副色）贴着格子画，不做元件：粗细 0 = 不画
    const ew = pnum(o, 'edgeW', '纸边粗细', 0.9, 0, 3, 0.05)
    if (ew > 0) for (let i = 0; i < o.cells.length; i += 1) outlineCell(o, i, o.b, ew, ap(o, 0.06 * i, 0.4))
    const col = pcol(o, 'doodle', '涂鸦颜色', '#FFFFFF')
    mod(o, 'arrow', '箭头涂鸦', () => doodleArrow(o, ...pt(o, 0.86, 0.6), ...pt(o, 0.76, 0.67), 4, col, ap(o, 0.5, 0.4)))
    mod(o, 'star', '星星涂鸦', () => doodleStar(o, ...pt(o, 0.14, 0.85), 2.6, col, ap(o, 0.6, 0.4)))
    mod(o, 'sparkle', '闪光', () => sparkle(o, ...pt(o, 0.86, 0.72), 2, col))
  }
})

def({
  layout: 'timeline',
  orient: 'flip',
  name: '竖屏时间轴·出发→返程',
  a: '#FFFFFF',
  b: '#7CC4FF',
  texts: [['steps', '节点（/分隔）', '01 出发/02 抵达/03 游玩/04 返程']],
  cells: [cell(0.36, 0.04, 0.6, 0.22), cell(0.36, 0.27, 0.6, 0.22), cell(0.36, 0.5, 0.6, 0.22), cell(0.36, 0.73, 0.6, 0.22)],
  under: darkBg('#0F1D33', '#081120'),
  over: (o) => {
    mod(o, 'steps', '时间轴', () => {
      const axisCol = rgba(pcol(o, 'axisCol', '轴线颜色', '#FFFFFF'), 0.75)
      const nodeCol = pcol(o, 'nodeCol', '节点颜色', '#FFFFFF')
      const ink = pcol(o, 'stepInk', '字色', '#FFFFFF')
      const steps = txt(o, 'steps', '01 出发/02 抵达/03 游玩/04 返程').split('/')
      // 竖屏：左侧竖轴、节点对齐每格中心；横屏转置：上方横轴、节点对齐每列中心，文字在节点右边
      const axis = o.flip ? Y(o, 0.1) : X(o, 0.1)
      const at = (i: number): number => (o.flip ? cc(o, i).cx : cc(o, i).cy)
      const node = (i: number): P => (o.flip ? [at(i), axis] : [axis, at(i)])
      const k = ap(o, 0, 1.2)
      const [ax, ay] = node(0)
      const [bx, by] = node(3)
      o.c.beginPath()
      o.c.moveTo(ax, ay)
      o.c.lineTo(ax + (bx - ax) * k, ay + (by - ay) * k)
      stroke(o, axisCol, 0.45)
      for (let i = 0; i < 4; i += 1) {
        const [nx, ny] = node(i)
        const kk = apBack(o, i * 0.25, 0.4)
        if (kk <= 0) continue
        o.c.beginPath()
        o.c.arc(nx, ny, o.u * 1.6 * kk, 0, TAU)
        fillPath(o, nodeCol, 1)
        o.c.beginPath()
        o.c.arc(nx, ny, o.u * 2.8 * kk, 0, TAU)
        stroke(o, rgba(o.b, 0.8), 0.3)
        const [num, ...rest] = (steps[i] ?? '').split(' ')
        say(o, num ?? '', nx + o.u * 5, ny - o.u * 2.4, { size: 3.6, family: F.cond, weight: 700, color: ink, align: 'left', k: kk })
        say(o, rest.join(' '), nx + o.u * 5, ny + o.u * 2.6, { size: 3.2, weight: 600, color: rgba(ink, 0.85), align: 'left', k: kk })
      }
    })
    whiteEdges(o, 0.35)
  }
})

def({
  layout: 'tape-side3',
  name: '主画面+右侧胶带三卡',
  a: '#FFFFFF',
  b: '#F5E8C8',
  cells: [
    cell(0, 0, 1, 1),
    cell(0.64, 0.12, 0.3, 0.17, { mat: 'card' }),
    cell(0.64, 0.33, 0.3, 0.17, { mat: 'card' }),
    cell(0.64, 0.54, 0.3, 0.17, { mat: 'card' })
  ],
  over: (o) => {
    mod(o, 'frame', '取景框', () => brackets(o, o.u * 3, o.u * 3, o.w - o.u * 6, o.h - o.u * 6, 6, rgba(pcol(o, 'frameCol', '颜色', '#FFFFFF'), 0.85), 0.45, ap(o, 0, 0.5)))
    mod(o, 'tape', '胶带', () => {
      const col = rgba(pcol(o, 'tapeCol', '颜色', '#F5E8C8'), 0.82)
      for (let i = 1; i < 4; i += 1) {
        const q = cc(o, i)
        if (ap(o, 0.1 * i, 0.3) > 0) tape(o, q.cx, q.y, 10, i % 2 ? -6 : 5, col)
      }
    })
  }
})

def({
  layout: 'ring3',
  orient: 'flip',
  name: '三圆错位+纸飞机',
  a: '#F7C9D4',
  b: '#5A7FA8',
  cells: [circleCell(0.38, 0.26, 0.56), circleCell(0.66, 0.5, 0.5), circleCell(0.36, 0.74, 0.56)],
  under: (o) => {
    paperBg(pcol(o, 'paper', '纸色', '#EEF1F5'), 'rgba(60,80,110,0.05)')(o)
    const c = o.c
    c.save()
    c.globalAlpha = 0.55
    c.beginPath()
    c.arc(...pt(o, 0.66, 0.5), o.u * 33, 0, TAU)
    c.fillStyle = o.a
    c.fill()
    c.beginPath()
    c.arc(...pt(o, 0.3, 0.5), o.u * 20, 0, TAU)
    c.fillStyle = rgba(o.b, 0.35)
    c.fill()
    c.restore()
  },
  over: (o) => {
    const ec = edgeCol(o)
    const ew = edgeW(o, 1.1)
    if (ew > 0) for (let i = 0; i < 3; i += 1) outlineCell(o, i, ec, ew, ap(o, i * 0.1, 0.5), 'rgba(0,0,0,0.2)', 2, o.u * 0.5)
    mod(o, 'plane', '上方纸飞机', () => flightPath(o, [[...pt(o, 0.72, 0.08)], [...pt(o, 0.86, 0.14)], [...pt(o, 0.9, 0.22)]], o.b, ap(o, 0.4, 0.8)))
    mod(o, 'plane2', '下方纸飞机', () => flightPath(o, [[...pt(o, 0.6, 0.92)], [...pt(o, 0.76, 0.88)], [...pt(o, 0.86, 0.82)]], o.b, ap(o, 0.7, 0.8)))
  }
})

def({
  layout: 'talk-rail',
  name: '讲解人物+右侧五格素材',
  a: '#FFFFFF',
  b: '#7CC4FF',
  cells: [
    cell(0, 0, 1, 1),
    cell(0.72, 0.16, 0.25, 0.13),
    cell(0.72, 0.3, 0.25, 0.13),
    cell(0.72, 0.44, 0.25, 0.13),
    cell(0.72, 0.58, 0.25, 0.13),
    cell(0.72, 0.72, 0.25, 0.13)
  ],
  over: (o) => {
    const ec = edgeCol(o)
    const ew = edgeW(o, 0.45)
    if (ew > 0) for (let i = 1; i < o.cells.length; i += 1) outlineCell(o, i, ec, ew, ap(o, 0.06 * i, 0.4))
    const t = cc(o, 1)
    const b = cc(o, 5)
    // 框住整列小格的霓虹框（不是某一格的描边）
    mod(o, 'rail', '侧栏霓虹框', () => {
      o.c.save()
      rr(o.c, t.x - o.u * 1.5, t.y - o.u * 1.5, t.w + o.u * 3, b.b - t.y + o.u * 3, o.u * 2)
      stroke(o, rgba(o.b, 0.8), pnum(o, 'railW', '线宽', 0.4, 0.1, 2, 0.05), o.b, 2)
      o.c.restore()
    })
  }
})

def({
  layout: 'chat-duo',
  orient: 'flip',
  name: '对话式双人画面',
  a: '#9EE3D6',
  b: '#FFB8C8',
  texts: [['l1', '上方气泡', '你听说了吗？'], ['l2', '下方气泡', '真的假的！']],
  cells: [cell(0.03, 0.03, 0.94, 0.47), cell(0.03, 0.5, 0.94, 0.47)],
  under: (o) => paperBg(pcol(o, 'paper', '纸色', '#F4F1EC'))(o),
  over: (o) => {
    whiteEdges(o, 0.8)
    const t = cc(o, 0)
    const b = cc(o, 1)
    const ink = pcol(o, 'ink', '气泡字色', '#1B1D22')
    mod(o, 'l1', '上方气泡', () => {
      chatBubble(o, txt(o, 'l1', '你听说了吗？'), t.r - o.u * 4, t.y + t.h * 0.18, 3.4, o.a, ink, 'right', ap(o, 0.2, 0.4))
      if (!o.thumb && ap(o, 0.2, 0.4) < 1) typingDots(o, t.r - o.u * 10, t.y + t.h * 0.28, 1.4, '#FFFFFF')
    })
    mod(o, 'l2', '下方气泡', () => chatBubble(o, txt(o, 'l2', '真的假的！'), b.r - o.u * 4, b.y + b.h * 0.6, 3.4, o.b, ink, 'right', ap(o, 0.9, 0.4)))
  }
})

def({
  layout: 'pile',
  orient: 'flip',
  name: '照片层级堆叠落下',
  a: '#FFFFFF',
  b: '#000000',
  anim: 'drop',
  cells: [
    cell(0.1, 0.22, 0.8, 0.3, { rotate: -12, mat: 'polaroid' }),
    cell(0.12, 0.3, 0.8, 0.3, { rotate: 8, mat: 'polaroid' }),
    cell(0.08, 0.42, 0.82, 0.3, { rotate: -4, mat: 'polaroid' }),
    cell(0.1, 0.5, 0.8, 0.3, { rotate: 14, mat: 'polaroid' })
  ],
  // 没有上层装饰（照片本身就是全部画面），只给纸色
  under: (o) => paperBg(pcol(o, 'paper', '纸色', '#E7E5E1'), 'rgba(0,0,0,0.04)')(o)
})

def({
  layout: 'masonry',
  orient: 'flip',
  name: '错位九格拼接',
  a: '#FFFFFF',
  b: '#000000',
  cells: [
    cell(0.03, 0.03, 0.31, 0.24), cell(0.345, 0.03, 0.31, 0.18), cell(0.66, 0.03, 0.31, 0.28),
    cell(0.03, 0.27, 0.31, 0.3), cell(0.345, 0.21, 0.31, 0.3), cell(0.66, 0.31, 0.31, 0.24),
    cell(0.03, 0.57, 0.31, 0.4), cell(0.345, 0.51, 0.31, 0.46), cell(0.66, 0.55, 0.31, 0.42)
  ],
  under: darkBg('#3A3632', '#2A2724'),
  // 上层只有贴着格子的白边（不做元件），给颜色 / 粗细
  over: (o) => whiteEdges(o, 0.5)
})

def({
  layout: 'mix-hv',
  orient: 'flip',
  name: '横竖混排拼贴',
  a: '#FFFFFF',
  b: '#000000',
  anim: 'pop',
  cells: [
    cell(0.04, 0.06, 0.48, 0.38, { rotate: -4, mat: 'card' }),
    cell(0.55, 0.12, 0.4, 0.3, { rotate: 3, mat: 'card' }),
    cell(0.3, 0.42, 0.62, 0.22, { rotate: -2, mat: 'card' }),
    cell(0.04, 0.6, 0.4, 0.34, { rotate: 4, mat: 'card' }),
    cell(0.5, 0.68, 0.46, 0.28, { rotate: -5, mat: 'card' })
  ],
  // 没有上层装饰，只给纸色
  under: (o) => paperBg(pcol(o, 'paper', '纸色', '#E9E6E1'), 'rgba(0,0,0,0.05)')(o)
})

def({
  layout: 'live-ui',
  name: '直播录制界面+缩略条',
  a: '#FF2D3D',
  b: '#FFFFFF',
  cells: [
    cell(0.05, 0.08, 0.9, 0.68),
    cell(0.06, 0.78, 0.16, 0.07), cell(0.24, 0.78, 0.16, 0.07), cell(0.42, 0.78, 0.16, 0.07), cell(0.6, 0.78, 0.16, 0.07), cell(0.78, 0.78, 0.16, 0.07)
  ],
  under: darkBg('#141518', '#0A0A0C'),
  over: (o) => {
    const m = cc(o, 0)
    // 取景框嵌在主画面格子里（跟着图片格走），不做元件（放大后只剩画面边上几截，缩放中心判不准）：颜色 / 粗细可调，粗细 0 = 不画
    const frameCol = pcol(o, 'frameCol', '取景框颜色', '#FFFFFF')
    const fw = pnum(o, 'frameW', '取景框粗细', 0.45, 0, 2, 0.05)
    if (fw > 0) brackets(o, m.x + o.u * 3, m.y + o.u * 3, m.w - o.u * 6, m.h - o.u * 6, 5, frameCol, fw, ap(o, 0, 0.5))
    mod(o, 'rec', 'REC 角标', () => rec(o, m.r - o.u * 14, m.y + o.u * 6, 3.2, 'REC', pcol(o, 'recCol', '红点颜色', '#FF2D3D')))
    mod(o, 'time', '时间码', () => {
      const sec = o.thumb ? 12 : Math.floor(o.t)
      say(o, `00:00:${String(sec % 60).padStart(2, '0')}`, m.x + o.u * 6, m.y + o.u * 6, { size: 2.6, family: F.mono, weight: 600, color: pcol(o, 'timeInk', '颜色', '#FFFFFF'), align: 'left' })
    })
    // 当前选中的缩略格高亮（贴着格子，不做元件）
    const active = 1 + (Math.floor(ph(o, 5) * 5) % 5)
    outlineCell(o, active, '#FFFFFF', 0.6, 1)
    // 录制按钮栏：左两个图标 / 录制键 / 右两个图标（整排横贯画面，分三块各自缩放才不会挤出画面）
    const ic = pcol(o, 'iconCol', '图标颜色', '#FFFFFF')
    const y = Y(o, 0.92)
    const icons: IconKind[] = ['home', 'image', 'star', 'user']
    const xs = [0.12, 0.3, 0.7, 0.88]
    mod(o, 'navL', '左侧图标', () => [0, 1].forEach((i) => icon_(o, icons[i], X(o, xs[i]), y, 2.4, rgba(ic, 0.85))))
    mod(o, 'navR', '右侧图标', () => [2, 3].forEach((i) => icon_(o, icons[i], X(o, xs[i]), y, 2.4, rgba(ic, 0.85))))
    mod(o, 'btn', '录制键', () => {
      o.c.beginPath()
      o.c.arc(o.w / 2, y, o.u * 5.2, 0, TAU)
      stroke(o, ic, 0.6)
      const pulse = 1 + 0.06 * osc(o, 1.2)
      o.c.beginPath()
      o.c.arc(o.w / 2, y, o.u * 3.8 * pulse, 0, TAU)
      fillPath(o, o.a)
      o.c.save()
      rr(o.c, o.w / 2 - o.u * 1.4, y - o.u * 1.4, o.u * 2.8, o.u * 2.8, o.u * 0.5)
      fillPath(o, '#FFFFFF')
      o.c.restore()
    })
  }
})

def({
  layout: 'map-route',
  orient: 'flip',
  name: '旅行地图路线',
  a: '#2F5D8A',
  b: '#E25B45',
  anim: 'pop',
  cells: [
    cell(0.12, 0.05, 0.42, 0.2, { rotate: -4, mat: 'polaroid' }),
    cell(0.06, 0.34, 0.38, 0.18, { rotate: 3, mat: 'polaroid' }),
    cell(0.56, 0.4, 0.36, 0.17, { rotate: -5, mat: 'polaroid' }),
    cell(0.24, 0.66, 0.42, 0.19, { rotate: 4, mat: 'polaroid' })
  ],
  under: (o) => {
    paperBg(pcol(o, 'paper', '纸色', '#EFE3CC'), 'rgba(110,80,40,0.08)')(o)
    const sea = rgba(pcol(o, 'seaCol', '海面颜色', '#7EAAC8'), 0.28)
    const c = o.c
    // 地图：海岸线 + 等高线 + 经纬网格
    c.save()
    c.strokeStyle = 'rgba(120,95,60,0.18)'
    c.lineWidth = o.u * 0.2
    for (let i = 1; i < 6; i += 1) {
      c.beginPath()
      c.moveTo(X(o, i / 6), 0)
      c.lineTo(X(o, i / 6), o.h)
      c.moveTo(0, Y(o, i / 6))
      c.lineTo(o.w, Y(o, i / 6))
      c.stroke()
    }
    c.fillStyle = sea
    c.beginPath()
    // 海岸线：设计稿里在右侧，横屏转置后跟着到底边
    c.moveTo(...pt(o, 1, 0.1))
    for (let i = 0; i <= 12; i += 1) c.lineTo(...pt(o, 0.72 + 0.08 * Math.sin(i * 1.3), 0.1 + i * 0.075))
    c.lineTo(o.w, o.h)
    c.lineTo(...pt(o, 1, 1))
    c.closePath()
    c.fill()
    c.restore()
  },
  over: (o) => {
    // 路线（虚线 + 纸飞机 + 每张照片下的定位钉）串起四张照片、跟着图片格走，不做元件（整体挪开就和照片脱节了）：给一个显示开关
    if (ptog(o, 'route', '路线', true)) {
      const pts: P[] = [0, 1, 2, 3].map((i) => {
        const q = cc(o, i)
        return [q.cx, q.b + o.u * 3]
      })
      const k = ap(o, 0.2, 2.2)
      const path: P[] = [pts[0], [...pt(o, 0.62, 0.3)], pts[1], [...pt(o, 0.5, 0.6)], pts[2], [...pt(o, 0.8, 0.7)], pts[3], [...pt(o, 0.86, 0.94)]]
      flightPath(o, path, o.b, k, 3.4)
      pts.forEach(([px, py], i) => {
        if (k * path.length < i * 2 + 1) return
        o.c.save()
        o.c.translate(px, py)
        icon_(o, 'pin', 0, -o.u * 1.4, 1.6, o.b)
        o.c.restore()
      })
    }
    mod(o, 'compass', '指南针', () => compass(o))
  }
})

/** 旅行地图的指南针（map-route）：表盘（表盘色）+ 两色指针（副色 / 主色）+ N */
function compass(o: O): void {
  const [cx, cy] = pt(o, 0.84, 0.9)
  o.c.beginPath()
  o.c.arc(cx, cy, o.u * 6, 0, TAU)
  fillPath(o, rgba(pcol(o, 'compassBg', '表盘颜色', '#FAF4E6'), 0.9), 1.5)
  stroke(o, o.a, 0.5)
  o.c.save()
  o.c.translate(cx, cy)
  o.c.rotate(osc(o, 3) * 0.25)
  o.c.beginPath()
  o.c.moveTo(0, -o.u * 4.8)
  o.c.lineTo(o.u * 1.2, 0)
  o.c.lineTo(-o.u * 1.2, 0)
  o.c.closePath()
  o.c.fillStyle = o.b
  o.c.fill()
  o.c.beginPath()
  o.c.moveTo(0, o.u * 4.8)
  o.c.lineTo(o.u * 1.2, 0)
  o.c.lineTo(-o.u * 1.2, 0)
  o.c.closePath()
  o.c.fillStyle = o.a
  o.c.fill()
  o.c.restore()
  say(o, 'N', cx, cy - o.u * 7.6, { size: 2.2, family: F.serif, weight: 700, color: o.a })
}

def({
  layout: 'daily-scrap',
  orient: 'flip',
  name: '生活日常记录·手账散贴',
  a: '#3B3B3B',
  b: '#FF8FA8',
  anim: 'pop',
  cells: [
    cell(0.06, 0.06, 0.4, 0.2, { rotate: -5, mat: 'polaroid' }),
    cell(0.52, 0.1, 0.42, 0.22, { rotate: 4, mat: 'polaroid' }),
    cell(0.08, 0.36, 0.4, 0.22, { rotate: 3, mat: 'polaroid' }),
    cell(0.54, 0.42, 0.4, 0.22, { rotate: -4, mat: 'polaroid' }),
    cell(0.1, 0.68, 0.42, 0.22, { rotate: -3, mat: 'polaroid' }),
    cell(0.56, 0.72, 0.38, 0.2, { rotate: 5, mat: 'polaroid' })
  ],
  under: (o) => paperBg(pcol(o, 'paper', '纸色', '#F1E9DA'))(o),
  over: (o) => {
    mod(o, 'heart', '爱心涂鸦', () => doodleHeart(o, ...pt(o, 0.48, 0.31), 2.6, o.b, ap(o, 0.5, 0.4)))
    mod(o, 'star', '星星涂鸦', () => doodleStar(o, ...pt(o, 0.92, 0.36), 2.2, o.a, ap(o, 0.6, 0.4)))
    mod(o, 'plane', '纸飞机', () => plane(o, ...pt(o, 0.86, 0.05), 3, o.a, -15))
    mod(o, 'arrow', '箭头涂鸦', () => doodleArrow(o, ...pt(o, 0.46, 0.64), ...pt(o, 0.56, 0.7), 4, o.a, ap(o, 0.7, 0.4)))
    mod(o, 'cup', '咖啡杯', () => icon_(o, 'cup', ...pt(o, 0.06, 0.95), 2.4, o.a))
    mod(o, 'leaf', '叶子', () => icon_(o, 'leaf', ...pt(o, 0.94, 0.96), 2.2, o.a))
  }
})

def({
  layout: 'rows-dots',
  orient: 'flip',
  name: '纵向三画面+分页点',
  a: '#FFFFFF',
  b: '#000000',
  cells: [cell(0.05, 0.05, 0.84, 0.29), cell(0.05, 0.355, 0.84, 0.29), cell(0.05, 0.66, 0.84, 0.29)],
  under: darkBg('#1C1D21', '#111215'),
  over: (o) => {
    whiteEdges(o, 0.5)
    mod(o, 'dots', '分页点', () => {
      const col = pcol(o, 'dotCol', '颜色', '#FFFFFF')
      const active = Math.floor(ph(o, 4.5) * 3)
      for (let i = 0; i < 3; i += 1) {
        o.c.beginPath()
        o.c.arc(...pt(o, 0.945, 0.46 + i * 0.04), o.u * (i === active ? 1.1 : 0.7), 0, TAU)
        fillPath(o, i === active ? col : rgba(col, 0.4))
      }
    })
  }
})

def({
  layout: 'vs-slash',
  name: '斜线中缝 VS 对比',
  a: '#FFFFFF',
  b: '#6FB8FF',
  cells: [polyCell([[0, 0], [0.56, 0], [0.44, 1], [0, 1]]), polyCell([[0.58, 0], [1, 0], [1, 1], [0.46, 1]])],
  under: darkBg(),
  over: (o) => {
    mod(o, 'line', '斜线中缝', () => {
      const col = pcol(o, 'lineCol', '颜色', '#FFFFFF')
      o.c.beginPath()
      o.c.moveTo(...pt(o, 0.57, 0))
      o.c.lineTo(X(o, 0.57 - 0.12 * ap(o, 0, 0.5)), Y(o, ap(o, 0, 0.5)))
      stroke(o, col, pnum(o, 'lineW', '粗细', 0.7, 0.1, 3, 0.05), rgba(col, 0.7), 2)
    })
    mod(o, 'vs', 'VS', () => vsBadge(o, ...pt(o, 0.51, 0.5), 9, o.b, 0.2, pcol(o, 'vsInk', '字色', '#FFFFFF')))
  }
})

// ═══════════════════════════════════════════════════════════════════
// r14：20 款（深蓝卡片系：说明卡 / 便签 / 聊天 / 字幕条 / 色块 / 3D 卡 / 话题标签）
// ═══════════════════════════════════════════════════════════════════

/** 白色圆角说明卡：编号徽 + 标题 + 小字 */
function noteCard(o: O, x: number, y: number, w: number, h: number, num: string, title: string, sub: string, col: string, k: number, bg = 'rgba(255,255,255,0.96)', ink = '#14243A', subInk = '#5B6678'): void {
  if (k <= 0) return
  const c = o.c
  c.save()
  c.globalAlpha *= k
  c.translate((1 - k) * o.u * 6, 0)
  rr(c, x, y, w, h, o.u * 2)
  fillPath(o, bg, 1.5)
  rr(c, x + o.u * 3, y + h * 0.3 - o.u * 2, o.u * 5, o.u * 4, o.u * 1)
  fillPath(o, col)
  say(o, num, x + o.u * 5.5, y + h * 0.3, { size: 2.8, family: F.cond, weight: 700, color: '#FFFFFF' })
  say(o, title, x + o.u * 9.8, y + h * 0.3, { size: 4.2, weight: 800, color: ink, align: 'left' })
  say(o, sub, x + o.u * 3, y + h * 0.68, { size: 3.2, weight: 500, color: subInk, align: 'left' })
  c.restore()
}

def({
  layout: 'thirds-notes',
  orient: 'flip',
  name: '竖屏三分法·图+说明卡',
  a: '#1F4E8C',
  b: '#FFFFFF',
  texts: [['l1', '第1条', '01|人物特写|展示人物情绪表情'], ['l2', '第2条', '02|场景画面|展示环境/氛围'], ['l3', '第3条', '03|细节特写|增强真实感/质感']],
  cells: [cell(0.04, 0.04, 0.46, 0.3), cell(0.04, 0.35, 0.46, 0.3), cell(0.04, 0.66, 0.46, 0.3)],
  under: darkBg('#17355E', '#0E2341'),
  over: (o) => {
    whiteEdges(o, 0.4)
    // 三张说明卡一个样式（颜色共用），每张一个元件（各自跟着自己那格）
    const bg = rgba(pcol(o, 'cardBg', '卡片颜色', '#FFFFFF'), 0.96)
    const ink = pcol(o, 'cardInk', '卡片标题字色', '#14243A')
    const subInk = pcol(o, 'cardSub', '卡片小字颜色', '#5B6678')
    for (let i = 0; i < 3; i += 1) {
      mod(o, `l${i + 1}`, `第${i + 1}条`, () => {
        const q = cc(o, i)
        const parts = txt(o, `l${i + 1}`, ['01|人物特写|展示人物情绪表情', '02|场景画面|展示环境/氛围', '03|细节特写|增强真实感/质感'][i]).split('|')
        const k = ap(o, 0.2 + i * 0.2, 0.45)
        // 竖屏：说明卡在图右边；横屏转置：图在上、说明卡在下
        if (o.flip) noteCard(o, q.x, q.b + o.u * 3, q.w, Math.min(o.u * 20, Y(o, 0.96) - q.b - o.u * 3), parts[0] ?? '', parts[1] ?? '', parts[2] ?? '', o.a, k, bg, ink, subInk)
        else noteCard(o, q.r + o.u * 2, q.y + q.h * 0.18, X(o, 0.96) - q.r - o.u * 2, q.h * 0.64, parts[0] ?? '', parts[1] ?? '', parts[2] ?? '', o.a, k, bg, ink, subInk)
      })
    }
  }
})

def({
  layout: 'sticky-pip',
  orient: 'flip',
  name: '画中画多层叠加+黄便签',
  a: '#FFE98A',
  b: '#FFFFFF',
  texts: [['note', '便签', '生活很美\n还是要有\n一点仪式感']],
  cells: [
    cell(0.05, 0.05, 0.6, 0.66, { rotate: -3, mat: 'polaroid' }),
    cell(0.62, 0.06, 0.33, 0.2, { rotate: 5, mat: 'polaroid' }),
    cell(0.6, 0.3, 0.33, 0.2, { rotate: -4, mat: 'polaroid' })
  ],
  under: (o) => paperBg(pcol(o, 'paper', '纸色', '#ECE8E2'))(o),
  over: (o) => {
    mod(o, 'note', '黄便签', () =>
      stickyNote(o, ...pt(o, 0.66, 0.74), 40, 26, -6, txt(o, 'note', '生活很美\n还是要有\n一点仪式感').split('\n'), o.a, pcol(o, 'noteInk', '字色', '#2B2B2B'), 0.4, 4)
    )
    mod(o, 'heart', '爱心涂鸦', () => {
      const col = pcol(o, 'heartCol', '颜色', '#E3A0A8')
      doodleHeart(o, ...pt(o, 0.12, 0.84), 2.6, col, ap(o, 0.8, 0.4))
      doodleHeart(o, ...pt(o, 0.2, 0.82), 2, col, ap(o, 0.9, 0.4))
    })
  }
})

def({
  layout: 'grid9-text',
  name: '九宫格·中心文字格',
  a: '#FFFFFF',
  b: '#1B1D22',
  texts: [['hl', '中心文字', '记录\n美好生活']],
  cells: [
    cell(0.03, 0.03, 0.313, 0.313), cell(0.343, 0.03, 0.313, 0.313), cell(0.656, 0.03, 0.313, 0.313),
    cell(0.03, 0.343, 0.313, 0.313), cell(0.656, 0.343, 0.313, 0.313),
    cell(0.03, 0.656, 0.313, 0.313), cell(0.343, 0.656, 0.313, 0.313), cell(0.656, 0.656, 0.313, 0.313)
  ],
  under: darkBg('#17355E', '#0E2341'),
  over: (o) => {
    whiteEdges(o, 0.4)
    // 中心文字格（色块 = 副色，字 / 笑脸 = 主色）
    mod(o, 'hl', '中心文字格', () => {
      const gap = pnum(o, 'lineGap', '行距', 6, 4, 10, 0.1)
      const k = apBack(o, 0.3, 0.5)
      if (k <= 0) return
      const x = X(o, 0.5)
      const y = Y(o, 0.5)
      const s = Math.min(...pt(o, 0.29, 0.29))
      o.c.save()
      o.c.translate(x, y)
      o.c.scale(k, k)
      rr(o.c, -s / 2, -s / 2, s, s, o.u * 2)
      fillPath(o, o.b, 1.5)
      o.c.restore()
      txt(o, 'hl', '记录\n美好生活').split('\n').forEach((line, i, all) => {
        say(o, line, x, y + (i - (all.length - 1) / 2) * o.u * gap, { size: 4.6, family: F.kai, weight: 700, color: o.a, k: ap(o, 0.5 + i * 0.2, 0.4) })
      })
      icon_(o, 'face', x + o.u * 7, y + o.u * 8, 1.6, o.a)
    })
  }
})

def({
  layout: 'chat-ui',
  name: '聊天对话框风格',
  a: '#FFFFFF',
  b: '#C8F0B8',
  texts: [['l1', '第1句', '今天去哪里玩呀？'], ['l2', '第2句', '去海边！'], ['l3', '第3句', '好呀！'], ['l4', '第4句', '拍很多照片哦~']],
  cells: [circleCell(0.14, 0.13, 0.18), circleCell(0.86, 0.32, 0.14), circleCell(0.14, 0.5, 0.14), circleCell(0.86, 0.68, 0.14)],
  under: (o) => {
    const g = o.c.createLinearGradient(0, 0, o.w, o.h)
    g.addColorStop(0, pcol(o, 'bg1', '背景色（左上）', '#EEF0FF'))
    g.addColorStop(1, pcol(o, 'bg2', '背景色（右下）', '#E4E0F7'))
    o.c.fillStyle = g
    o.c.fillRect(0, 0, o.w, o.h)
  },
  over: (o) => {
    const ec = edgeCol(o)
    const ew = edgeW(o, 0.9)
    if (ew > 0) for (let i = 0; i < 4; i += 1) outlineCell(o, i, ec, ew, 1, 'rgba(0,0,0,0.15)', 1.5, o.u * 0.4)
    // 四句对话各跟着自己的头像格，每句一个元件；气泡字色共用
    const ink = pcol(o, 'ink', '气泡字色', '#1B1D22')
    for (let i = 0; i < 4; i += 1) {
      mod(o, `l${i + 1}`, `第${i + 1}句`, () => {
        const s = txt(o, `l${i + 1}`, ['今天去哪里玩呀？', '去海边！', '好呀！', '拍很多照片哦~'][i])
        const q = cc(o, i)
        const left = i % 2 === 0
        const k = ap(o, 0.3 + i * 0.55, 0.35)
        if (k <= 0 && !o.thumb && ap(o, 0.3 + (i - 1) * 0.55, 0.35) >= 1) typingDots(o, left ? q.r + o.u * 8 : q.x - o.u * 8, q.cy, 1.2, '#9AA0B4')
        chatBubble(o, s, left ? q.r + o.u * 3 : q.x - o.u * 3, q.cy - o.u * 2.5, 3.2, left ? o.a : o.b, ink, left ? 'left' : 'right', k)
      })
    }
    const doodle = pcol(o, 'doodle', '涂鸦颜色', '#2B2F3A')
    mod(o, 'plane', '纸飞机', () => plane(o, ...pt(o, 0.14, 0.88), 3.4, doodle, -20))
    mod(o, 'heart', '爱心涂鸦', () => doodleHeart(o, ...pt(o, 0.1, 0.75), 2, doodle, ap(o, 2.2, 0.4)))
  }
})

def({
  layout: 'life-slash',
  orient: 'flip',
  name: '三斜带·LIFE 记录风景',
  a: '#FFFFFF',
  b: '#1B1D22',
  texts: [['hl', '英文大字', 'LIFE'], ['sub', '中文小字', '记录不一样的风景']],
  cells: [
    polyCell([[0, 0.04], [1, 0], [1, 0.26], [0, 0.32]]),
    polyCell([[0, 0.34], [1, 0.28], [1, 0.56], [0, 0.62]]),
    polyCell([[0, 0.64], [1, 0.58], [1, 0.8], [0, 0.86]])
  ],
  under: darkBg('#202227', '#141518'),
  over: (o) => {
    const ec = edgeCol(o)
    const ew = edgeW(o, 0.5)
    if (ew > 0) for (let i = 0; i < 3; i += 1) outlineCell(o, i, ec, ew, ap(o, i * 0.1, 0.5))
    // 横屏：斜带变竖条，右侧留白竖写
    mod(o, 'hl', '英文大字', () => {
      const ink = pcol(o, 'hlInk', '字色', '#FFFFFF')
      if (o.flip) say(o, txt(o, 'hl', 'LIFE'), X(o, 0.93), Y(o, 0.3), { size: 9, family: F.script, weight: 700, color: ink, rot: -8, k: ap(o, 0.3, 0.6) })
      else say(o, txt(o, 'hl', 'LIFE'), ...pt(o, 0.6, 0.89), { size: 11, family: F.script, weight: 700, color: ink, rot: -8, k: ap(o, 0.3, 0.6) })
    })
    mod(o, 'sub', '中文小字', () => {
      const ink = pcol(o, 'subInk', '字色', '#FFFFFF')
      if (o.flip) vsay(o, txt(o, 'sub', '记录不一样的风景'), X(o, 0.93), Y(o, 0.46), 3.6, ink, F.kai, 0.7)
      else say(o, txt(o, 'sub', '记录不一样的风景'), ...pt(o, 0.5, 0.95), { size: 3.6, family: F.kai, weight: 700, color: ink, rot: -6, k: ap(o, 0.7, 0.6) })
    })
    mod(o, 'arrow', '箭头涂鸦', () => doodleArrow(o, ...pt(o, 0.12, 0.92), ...pt(o, 0.32, 0.88), -3, pcol(o, 'arrowCol', '颜色', '#FFFFFF'), ap(o, 0.5, 0.4)))
  }
})

def({
  layout: 'blob-mask',
  orient: 'flip',
  name: '创意形状遮罩·在路上',
  a: '#1B1D22',
  b: '#FFFFFF',
  texts: [['hl', '竖排文字', '在路上']],
  cells: [polyCell(blobPts(0.38, 0.33, 0.33, 0.25, 3), { iso: true }), polyCell(blobPts(0.74, 0.55, 0.2, 0.13, 7), { iso: true }), polyCell(blobPts(0.5, 0.8, 0.27, 0.15, 11), { iso: true })],
  under: (o) => paperBg(pcol(o, 'paper', '纸色', '#F2F2F0'), 'rgba(0,0,0,0.03)')(o),
  over: (o) => {
    const ec = edgeCol(o)
    const ew = edgeW(o, 1)
    if (ew > 0) for (let i = 0; i < 3; i += 1) outlineCell(o, i, ec, ew, ap(o, i * 0.1, 0.6), 'rgba(0,0,0,0.2)', 2)
    mod(o, 'hl', '文字', () => say(o, txt(o, 'hl', '在路上'), ...pt(o, 0.84, 0.15), { size: 6, family: F.kai, weight: 700, color: o.a, rot: -6, k: ap(o, 0.3, 0.5) }))
    mod(o, 'plane', '纸飞机', () => plane(o, ...pt(o, 0.88, 0.24), 3, o.a, -20))
    mod(o, 'plane2', '左下纸飞机', () => plane(o, ...pt(o, 0.12, 0.92), 3.6, o.a, -30))
    mod(o, 'heart', '爱心涂鸦', () => doodleHeart(o, ...pt(o, 0.26, 0.66), 2.2, o.a, ap(o, 0.8, 0.4)))
  }
})

def({
  layout: 'subtitle-v',
  name: '竖屏字幕条+播放器',
  a: '#2F6FD6',
  b: '#FFFFFF',
  texts: [['list', '字幕（/分隔）', '有些风景/只适合/一个人看']],
  cells: [cell(0, 0, 1, 1)],
  over: (o) => {
    // 字幕条（条 = 主色，字 = 副色）
    mod(o, 'list', '字幕条', () => {
      const alpha = pnum(o, 'barA', '底色浓度', 0.88, 0, 1, 0.01)
      const gap = pnum(o, 'listGap', '行距', 1.15, 0.9, 2, 0.01)
      const lines = txt(o, 'list', '有些风景/只适合/一个人看').split('/').filter(Boolean)
      lines.forEach((s, i) => {
        const k = ap(o, 0.2 + i * 0.4, 0.35)
        if (k <= 0) return
        const c = o.c
        c.save()
        c.font = font(4.4 * o.u, F.kai, 700)
        const w = c.measureText(s).width + o.u * 4
        const h = o.u * 7.6
        const x = X(o, 0.95) - w
        const y = Y(o, 0.32) + i * h * gap
        c.beginPath()
        c.rect(x + w * (1 - k), y, w * k, h)
        c.fillStyle = rgba(o.a, alpha)
        c.fill()
        c.restore()
        say(o, s, x + w / 2, y + h / 2, { size: 4.4, family: F.kai, weight: 700, color: o.b, k })
      })
    })
    mod(o, 'player', '播放进度条', () =>
      playerBar(o, ...pt(o, 0.06, 0.95), X(o, 0.88), o.thumb ? 0.3 : clamp(o.t / Math.max(1, o.d), 0, 1), pcol(o, 'progCol', '进度颜色', '#FF3D5A'))
    )
    mod(o, 'arrow', '箭头涂鸦', () => doodleArrow(o, ...pt(o, 0.86, 0.6), ...pt(o, 0.76, 0.64), 3, pcol(o, 'arrowCol', '颜色', '#FFFFFF'), ap(o, 1.4, 0.4)))
  }
})

def({
  layout: 'role-tags',
  orient: 'flip',
  name: '角色分屏+场景标签',
  a: '#FFFFFF',
  b: '#1B1D22',
  texts: [['l1', '标签1', '我'], ['l2', '标签2', '风景'], ['l3', '标签3', '出发']],
  cells: [
    cell(0.04, 0.03, 0.44, 0.3), cell(0.48, 0.03, 0.48, 0.3),
    polyCell([[0.04, 0.35], [0.96, 0.33], [0.96, 0.63], [0.04, 0.66]]),
    polyCell([[0.04, 0.68], [0.96, 0.65], [0.96, 0.97], [0.04, 0.97]])
  ],
  under: darkBg('#17355E', '#0E2341'),
  over: (o) => {
    const ec = edgeCol(o)
    const ew = edgeW(o, 0.45)
    if (ew > 0) for (let i = 0; i < 4; i += 1) outlineCell(o, i, ec, ew, ap(o, i * 0.08, 0.4))
    // 三个标签各贴一格，每个一个元件（色块 = 主色，字 = 副色）
    const tags: Array<[number, string, string]> = [
      [0, 'l1', '我'],
      [2, 'l2', '风景'],
      [3, 'l3', '出发']
    ]
    tags.forEach(([ci, key, fallback], i) => {
      mod(o, key, `标签${i + 1}`, () => {
        const s = txt(o, key, fallback)
        const q = cc(o, ci)
        const k = apBack(o, 0.3 + i * 0.2, 0.4)
        if (k <= 0 || !s) return
        const left = ci === 0
        const x = left ? q.x + o.u * 2 : q.r - o.u * 2
        const y = left ? q.y + o.u * 6 : q.y + q.h * 0.3
        const c = o.c
        c.save()
        c.font = font(4 * o.u, F.hei, 900)
        const w = c.measureText(s).width + o.u * 4
        c.translate(x, y)
        c.scale(k, k)
        rr(c, left ? 0 : -w, -o.u * 3.4, w, o.u * 6.8, o.u * 1)
        fillPath(o, o.a, 1.2)
        c.restore()
        say(o, s, left ? x + w / 2 : x - w / 2, y, { size: 4, weight: 900, color: o.b, k })
      })
    })
  }
})

def({
  layout: 'color-block',
  name: '主题色块分类+右图列',
  a: '#E8C94A',
  b: '#FFFFFF',
  texts: [['hl', '手写标题', 'Travel\nVlog'], ['list', '分类（/分隔）', '美食/风景/日常/碎片']],
  cells: [cell(0.48, 0.03, 0.49, 0.23), cell(0.48, 0.27, 0.49, 0.23), cell(0.48, 0.51, 0.49, 0.23), cell(0.48, 0.75, 0.49, 0.22)],
  under: (o) => {
    o.c.fillStyle = pcol(o, 'bg', '背景色', '#FFF4C9')
    o.c.fillRect(0, 0, o.w, o.h)
  },
  over: (o) => {
    whiteEdges(o, 0.8)
    mod(o, 'hl', '手写标题', () => {
      const ink = pcol(o, 'hlInk', '字色', '#3E6E8E')
      txt(o, 'hl', 'Travel\nVlog').split('\n').forEach((line, i) => say(o, line, ...pt(o, 0.2 + i * 0.05, 0.1 + i * 0.07), { size: 8, family: F.script, weight: 700, color: ink, rot: -8, k: ap(o, i * 0.25, 0.5) }))
    })
    mod(o, 'list', '分类色块', () => {
      const ink = pcol(o, 'listInk', '字色', '#2B3A4A')
      const items = txt(o, 'list', '美食/风景/日常/碎片').split('/').filter(Boolean).slice(0, 6)
      const cols = ['#CFEFC8', '#CDE6FA', '#CFF2EE', '#D9E3FA', '#FAD9E4', '#FFE3C2']
      const icons: IconKind[] = ['food', 'image', 'home', 'heart', 'star', 'cup']
      items.forEach((s, i) => {
        const k = ap(o, 0.4 + i * 0.15, 0.4)
        if (k <= 0) return
        const y = Y(o, 0.32 + i * 0.12)
        const c = o.c
        c.save()
        c.globalAlpha *= k
        c.translate(-(1 - k) * o.u * 10, 0)
        rr(c, X(o, 0.04), y - o.u * 4.5, X(o, 0.4), o.u * 9, o.u * 4.5)
        fillPath(o, cols[i % cols.length], 1)
        icon_(o, icons[i % icons.length], X(o, 0.1), y, 2.2, ink)
        say(o, s, X(o, 0.17), y, { size: 3.4, weight: 700, color: ink, align: 'left' })
        c.restore()
      })
    })
  }
})

def({
  layout: 'film-tilt',
  orient: 'flip',
  name: '倾斜胶片·Life is a journey',
  a: '#FFFFFF',
  b: '#FFB13D',
  texts: [['hl', '手写', 'Life\nis a\njourney']],
  cells: [cell(0.26, 0.05, 0.62, 0.26, { rotate: 8 }), cell(0.22, 0.36, 0.62, 0.26, { rotate: 8 }), cell(0.18, 0.67, 0.62, 0.26, { rotate: 8 })],
  under: (o) => {
    darkBg('#16171B', '#0A0A0C')(o)
    const base = pcol(o, 'filmCol', '片基颜色', '#0E0F12')
    const hole = rgba(pcol(o, 'holeCol', '齿孔颜色', '#F5F5F5'), 0.92)
    const c = o.c
    c.save()
    c.translate(o.w * 0.53, o.h * 0.5)
    c.rotate(((o.flip ? -8 : 8) * Math.PI) / 180)
    c.translate(-o.w * 0.53, -o.h * 0.5)
    // 横屏转置：胶片横着走
    if (o.flip) filmBody(o, -o.w * 0.05, Y(o, 0.12), o.w * 1.1, Y(o, 0.82), false, o.thumb ? 0 : o.t * 1.2, base, hole)
    else filmBody(o, X(o, 0.12), -o.h * 0.05, X(o, 0.82), o.h * 1.1, true, o.thumb ? 0 : o.t * 1.2, base, hole)
    c.restore()
  },
  over: (o) => {
    mod(o, 'hl', '手写', () => {
      const ink = pcol(o, 'hlInk', '字色', '#FFFFFF')
      // 横屏：三行合成一行，放在胶片上方的空白处
      if (o.flip) say(o, txt(o, 'hl', 'Life\nis a\njourney').replace(/\n/g, ' '), o.w * 0.3, o.h * 0.075, { size: 5.6, family: F.script, weight: 700, color: ink, rot: -4, k: ap(o, 0.3, 0.6) })
      // 竖屏/方屏：合成一行竖排在胶片左侧空白里，避免多行旋转后互相压字
      else say(o, txt(o, 'hl', 'Life\nis a\njourney').replace(/\n/g, ' '), o.w * 0.055, o.h * 0.6, { size: 4.8, family: F.script, weight: 700, color: ink, rot: -82, k: ap(o, 0.3, 0.6) })
    })
    mod(o, 'camera', '相机图标', () => icon_(o, 'camera', ...pt(o, 0.86, 0.92), 3.2, pcol(o, 'camCol', '颜色', '#FFFFFF')))
  }
})

def({
  layout: 'cards-3d',
  name: '立体透视卡片·Keep Going',
  a: '#FFFFFF',
  b: '#2F6FD6',
  anim: 'flipy',
  texts: [['hl', '手写', 'Keep\nGoing']],
  cells: [
    polyCell([[0.08, 0.16], [0.6, 0.24], [0.6, 0.7], [0.08, 0.78]]),
    polyCell([[0.68, 0.18], [0.94, 0.16], [0.94, 0.32], [0.68, 0.33]]),
    polyCell([[0.66, 0.4], [0.94, 0.38], [0.94, 0.54], [0.66, 0.55]]),
    polyCell([[0.68, 0.62], [0.94, 0.6], [0.94, 0.76], [0.68, 0.77]])
  ],
  under: (o) => {
    const g = o.c.createLinearGradient(0, 0, o.w, o.h)
    g.addColorStop(0, pcol(o, 'bg1', '背景色（左上）', '#3D7FD9'))
    g.addColorStop(1, pcol(o, 'bg2', '背景色（右下）', '#1D4E9E'))
    o.c.fillStyle = g
    o.c.fillRect(0, 0, o.w, o.h)
    // 卡片厚度阴影
    for (let i = 0; i < 4; i += 1) {
      const cl = o.cells[i]
      if (!cl?.poly) continue
      o.c.beginPath()
      cl.poly.forEach(([px, py], j) => (j ? o.c.lineTo(px + o.u * 1.6, py + o.u * 2) : o.c.moveTo(px + o.u * 1.6, py + o.u * 2)))
      o.c.closePath()
      fillPath(o, 'rgba(0,0,0,0.28)', 3)
    }
  },
  over: (o) => {
    const ec = edgeCol(o)
    const ew = edgeW(o, 0.9)
    if (ew > 0) for (let i = 0; i < 4; i += 1) outlineCell(o, i, ec, ew, ap(o, i * 0.1, 0.5))
    mod(o, 'hl', '手写', () => {
      const ink = pcol(o, 'hlInk', '字色', '#FFFFFF')
      txt(o, 'hl', 'Keep\nGoing').split('\n').forEach((line, i) => say(o, line, ...pt(o, 0.16 + i * 0.06, 0.84 + i * 0.055), { size: 7, family: F.script, weight: 700, color: ink, rot: -14, k: ap(o, 0.4 + i * 0.25, 0.5) }))
    })
    mod(o, 'arrow', '箭头涂鸦', () => doodleArrow(o, ...pt(o, 0.42, 0.94), ...pt(o, 0.6, 0.9), -3, pcol(o, 'arrowCol', '颜色', '#FFFFFF'), ap(o, 0.9, 0.4)))
  }
})

def({
  layout: 'hashtags',
  name: '关键词话题标签排版',
  a: '#1B1D22',
  b: '#FFFFFF',
  texts: [['list', '话题（/分隔）', '旅行/美食/生活/日常'], ['hl', '手写', 'Good Day']],
  cells: [cell(0.05, 0.06, 0.52, 0.62, { rotate: -3, mat: 'polaroid' })],
  under: (o) => paperBg(pcol(o, 'paper', '纸色', '#F4F2EE'), 'rgba(0,0,0,0.03)')(o),
  over: (o) => {
    mod(o, 'list', '话题标签', () => {
      const gap = pnum(o, 'listGap', '行距', 0.09, 0.06, 0.16, 0.005)
      const tags = txt(o, 'list', '旅行/美食/生活/日常').split('/').filter(Boolean).slice(0, 6)
      const cols = ['#FF7BA6', '#FFD84D', '#5DDC9A', '#58B4FF', '#B38CFF', '#FF9E5A']
      tags.forEach((s, i) => {
        const k = apBack(o, 0.3 + i * 0.18, 0.4)
        pill(o, `# ${s}`, ...pt(o, 0.62, 0.12 + i * gap), 4.2, cols[i % cols.length], i === 1 ? '#3A2A00' : '#FFFFFF', undefined, k, 'left')
      })
    })
    // 手写连同旁边的笑脸
    mod(o, 'hl', '手写', () => {
      say(o, txt(o, 'hl', 'Good Day'), ...pt(o, 0.5, 0.86), { size: 7.5, family: F.script, weight: 700, color: o.a, rot: -10, k: ap(o, 1, 0.6) })
      icon_(o, 'face', ...pt(o, 0.82, 0.84), 2.6, o.a)
    })
  }
})

def({
  layout: 'focus-rec',
  name: '居中聚焦取景框·此刻很美',
  a: '#FF4D6D',
  b: '#FFFFFF',
  texts: [['hl', '大字', '此刻很美'], ['sub', '小字', '每一帧都是风景']],
  cells: [cell(0, 0, 1, 1)],
  over: (o) => {
    const k = ap(o, 0, 0.5)
    // 取景框（连同中心十字）铺满画面、是整屏口播格的取景框，不做元件（放大后只剩画面边上几截，缩放中心判不准）：
    // 颜色 / 粗细可调，粗细 0 = 不画
    const frameCol = pcol(o, 'frameCol', '取景框颜色', '#FFFFFF')
    const fw = pnum(o, 'frameW', '取景框粗细', 0.6, 0, 2, 0.05)
    if (fw > 0) {
      const pad = o.u * (10 - 4 * k)
      brackets(o, pad, Y(o, 0.15), o.w - pad * 2, Y(o, 0.7), 8, frameCol, fw, k)
      // 中心十字
      o.c.beginPath()
      o.c.moveTo(o.w / 2 - o.u * 2, o.h / 2)
      o.c.lineTo(o.w / 2 + o.u * 2, o.h / 2)
      o.c.moveTo(o.w / 2, o.h / 2 - o.u * 2)
      o.c.lineTo(o.w / 2, o.h / 2 + o.u * 2)
      stroke(o, rgba(frameCol, 0.7), fw * 0.5)
    }
    mod(o, 'rec', 'REC 角标', () => rec(o, ...pt(o, 0.78, 0.12), 3.2, 'REC', pcol(o, 'recCol', '红点颜色', '#FF2D3D')))
    mod(o, 'hl', '大字', () => say(o, txt(o, 'hl', '此刻很美'), o.w / 2, Y(o, 0.42), { size: 10, family: F.brush, weight: 700, color: pcol(o, 'hlInk', '字色', '#FFFFFF'), glow: o.a, k: ap(o, 0.3, 0.8) }))
    mod(o, 'sub', '小字', () =>
      say(o, txt(o, 'sub', '每一帧都是风景'), o.w / 2, Y(o, 0.49), { size: 4, family: F.kai, weight: 700, color: pcol(o, 'subInk', '字色', '#FFFFFF'), glow: 'rgba(0,0,0,0.5)', k: ap(o, 0.9, 0.6) })
    )
  }
})

def({
  layout: 'grid-text',
  name: '左文案+右网格',
  a: '#2B2F3A',
  b: '#FFFFFF',
  texts: [['list', '文案（/分行）', '生活/不是赶路/而是/享受沿途的风景']],
  cells: [
    cell(0.46, 0.04, 0.25, 0.3), cell(0.72, 0.04, 0.25, 0.3),
    cell(0.46, 0.35, 0.25, 0.3), cell(0.72, 0.35, 0.25, 0.3),
    cell(0.46, 0.66, 0.25, 0.3), cell(0.72, 0.66, 0.25, 0.3)
  ],
  under: (o) => {
    paperBg(pcol(o, 'paper', '纸色', '#FBFAF8'), 'rgba(0,0,0,0.02)')(o)
    const c = o.c
    const cols = ['rgba(255,182,206,0.5)', 'rgba(168,214,255,0.5)', 'rgba(255,233,140,0.5)']
    cols.forEach((col, i) => {
      c.save()
      c.translate(...pt(o, 0.05 + i * 0.1, 0.82 - i * 0.04))
      c.rotate(-0.8)
      c.fillStyle = col
      c.fillRect(-o.u * 10, -o.u * 1.6, o.u * 20, o.u * 3.2)
      c.restore()
    })
  },
  over: (o) => {
    whiteEdges(o, 0.6)
    mod(o, 'list', '文案', () => {
      const gap = pnum(o, 'listGap', '行距', 0.07, 0.04, 0.14, 0.005)
      txt(o, 'list', '生活/不是赶路/而是/享受沿途的风景').split('/').forEach((line, i) => {
        say(o, line, ...pt(o, 0.05, 0.14 + i * gap), { size: 5.2, family: F.kai, weight: 700, color: o.a, align: 'left', k: ap(o, 0.2 + i * 0.3, 0.5) })
      })
    })
    mod(o, 'face', '笑脸', () => icon_(o, 'face', ...pt(o, 0.16, 0.48), 2.4, o.a))
  }
})

def({
  layout: 'player-ui',
  name: '播放器分区·主画+三缩略',
  a: '#FF3D5A',
  b: '#FFFFFF',
  cells: [cell(0.06, 0.06, 0.88, 0.52), cell(0.06, 0.6, 0.285, 0.16), cell(0.358, 0.6, 0.285, 0.16), cell(0.655, 0.6, 0.285, 0.16)],
  under: (o) => {
    darkBg('#1B2C4A', '#0F1A2E')(o)
    o.c.save()
    rr(o.c, ...pt(o, 0.03, 0.03), ...pt(o, 0.94, 0.92), o.u * 3)
    fillPath(o, pcol(o, 'panel', '面板颜色', '#0B0D12'), 3)
    o.c.restore()
  },
  over: (o) => {
    whiteEdges(o, 0.35)
    const k = o.thumb ? 0.35 : clamp(o.t / Math.max(1, o.d), 0, 1)
    mod(o, 'player', '进度条', () => playerBar(o, ...pt(o, 0.08, 0.84), X(o, 0.84), k, o.a, false))
    const y = Y(o, 0.9)
    mod(o, 'icons', '点赞评论分享', () => {
      const col = pcol(o, 'iconCol', '颜色', '#FFFFFF')
      icon_(o, 'heart', X(o, 0.7), y, 2.2, col)
      icon_(o, 'chat', X(o, 0.8), y, 2, col)
      icon_(o, 'share', X(o, 0.9), y, 2, col)
    })
    mod(o, 'ctrl', '播放键 + 时间', () => {
      const col = pcol(o, 'ctrlCol', '颜色', '#FFFFFF')
      o.c.beginPath()
      o.c.moveTo(X(o, 0.08), y - o.u * 1.6)
      o.c.lineTo(X(o, 0.08) + o.u * 2.4, y)
      o.c.lineTo(X(o, 0.08), y + o.u * 1.6)
      o.c.closePath()
      fillPath(o, col)
      say(o, `0${Math.floor(k * 3)}:${String(Math.floor(k * 180) % 60).padStart(2, '0')} / 03:00`, X(o, 0.14), y, { size: 2.4, family: F.mono, weight: 600, color: rgba(col, 0.8), align: 'left' })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// r1–r10：社交媒体 / TikTok / 浅蓝卡片系里通用分屏没覆盖到的款
// ═══════════════════════════════════════════════════════════════════

def({
  layout: 'info-capsules',
  name: '单图+信息胶囊（地点/时间/天气/心情）',
  a: '#FFFFFF',
  b: '#2F5D8A',
  texts: [['list', '胶囊（/分隔）', '大理·洱海/2026.10.04/晴 24°C/心情超好']],
  cells: [cell(0.04, 0.04, 0.56, 0.92)],
  under: skyBgP,
  over: (o) => {
    whiteEdges(o, 0.8)
    // 信息胶囊（底 = 主色，字 / 图标 = 副色）
    mod(o, 'list', '信息胶囊', () => {
      const gap = pnum(o, 'listGap', '行距', 0.1, 0.06, 0.16, 0.005)
      const items = txt(o, 'list', '大理·洱海/2026.10.04/晴 24°C/心情超好').split('/').filter(Boolean).slice(0, 5)
      const icons: IconKind[] = ['pin', 'clock', 'sun', 'heart', 'star']
      items.forEach((s, i) => {
        pill(o, s, ...pt(o, 0.63, 0.3 + i * gap), 2.8, o.a, o.b, icons[i], apBack(o, 0.3 + i * 0.15, 0.4), 'left')
      })
    })
  }
})

def({
  layout: 'sym-strips',
  name: '对称·中大两侧窄条+标语',
  a: '#FFFFFF',
  b: '#2F5D8A',
  texts: [['hl', '底部标语', '— 让生活更美好 —']],
  cells: [cell(0.03, 0.04, 0.2, 0.84), cell(0.24, 0.04, 0.52, 0.84), cell(0.77, 0.04, 0.2, 0.84)],
  under: skyBgP,
  over: (o) => {
    whiteEdges(o, 0.8)
    mod(o, 'hl', '底部标语', () => say(o, txt(o, 'hl', '— 让生活更美好 —'), o.w / 2, Y(o, 0.94), { size: 4.8, family: F.kai, weight: 700, color: o.b, k: ap(o, 0.4, 0.8) }))
  }
})

def({
  layout: 'circles-left',
  orient: 'flip',
  name: '左侧三圆+右大图·Summer Time',
  a: '#FFFFFF',
  b: '#FF8BC8',
  texts: [['hl', '手写', 'Summer\nTime']],
  cells: [circleCell(0.17, 0.2, 0.28), circleCell(0.17, 0.4, 0.28), circleCell(0.17, 0.6, 0.28), cell(0.35, 0.04, 0.62, 0.92)],
  under: skyBgP,
  over: (o) => {
    whiteEdges(o, 0.9)
    mod(o, 'hl', '手写', () => scriptTitle(o, txt(o, 'hl', 'Summer\nTime'), ...pt(o, 0.56, 0.8), 7, o.b, -10, 0.4, true, pcol(o, 'hlInk', '字色', '#FFFFFF')))
  }
})

def({
  layout: 'side-icons',
  name: '竖大图+右侧图标列',
  a: '#2F5D8A',
  b: '#FFFFFF',
  texts: [['list', '图标文字（/分隔）', '旅行/拍照/美食/打卡']],
  cells: [cell(0.04, 0.04, 0.7, 0.92)],
  under: skyBgP,
  over: (o) => {
    whiteEdges(o, 0.8)
    mod(o, 'list', '图标列', () => {
      const disc = pcol(o, 'discCol', '圆底颜色', '#FFFFFF')
      const gap = pnum(o, 'listGap', '间距', 0.16, 0.1, 0.24, 0.005)
      const items = txt(o, 'list', '旅行/拍照/美食/打卡').split('/').filter(Boolean).slice(0, 5)
      const icons: IconKind[] = ['plane', 'camera', 'food', 'flag', 'heart']
      items.forEach((s, i) => {
        const k = apBack(o, 0.3 + i * 0.15, 0.4)
        if (k <= 0) return
        const x = X(o, 0.87)
        const y = Y(o, 0.2 + i * gap)
        o.c.save()
        o.c.translate(x, y)
        o.c.scale(k, k)
        o.c.beginPath()
        o.c.arc(0, 0, o.u * 6, 0, TAU)
        fillPath(o, disc, 1.5)
        icon_(o, icons[i] ?? 'star', 0, -o.u * 0.4, 2.6, o.a)
        o.c.restore()
        say(o, s, x, y + o.u * 9, { size: 3, weight: 700, color: o.a, k })
      })
    })
  }
})

def({
  layout: 'orbit-cards',
  name: '中心圆人像+环绕斜卡',
  a: '#FFFFFF',
  b: '#FF8BC8',
  anim: 'zoom',
  cells: [
    cell(0.04, 0.05, 0.4, 0.2, { rotate: -8, mat: 'card' }),
    cell(0.56, 0.06, 0.4, 0.2, { rotate: 7, mat: 'card' }),
    cell(0.03, 0.74, 0.4, 0.2, { rotate: 6, mat: 'card' }),
    cell(0.56, 0.75, 0.4, 0.2, { rotate: -6, mat: 'card' }),
    circleCell(0.5, 0.5, 0.72)
  ],
  under: skyBgP,
  over: (o) => {
    const f = cc(o, 4)
    const k = ap(o, 0, 0.7)
    // 白圈贴着中心圆格（跟着图片格走），不做元件：颜色 / 粗细可调，粗细 0 = 不画
    const ringCol = pcol(o, 'ringCol', '白圈颜色', '#FFFFFF')
    const rw = pnum(o, 'ringW', '白圈粗细', 1.2, 0, 4, 0.05)
    if (rw > 0) {
      o.c.beginPath()
      o.c.arc(f.cx, f.cy, f.w / 2 + o.u * 1.5, -Math.PI / 2, -Math.PI / 2 + TAU * k)
      stroke(o, ringCol, rw, 'rgba(0,0,0,0.2)', 2)
    }
    // 外面一圈转动的虚线轨道（副色）
    mod(o, 'orbit', '虚线轨道', () => {
      o.c.save()
      o.c.translate(f.cx, f.cy)
      o.c.rotate(ph(o, 10) * TAU)
      o.c.setLineDash([o.u * 1, o.u * 1.6])
      o.c.beginPath()
      o.c.arc(0, 0, f.w / 2 + o.u * 4, 0, TAU)
      stroke(o, rgba(o.b, 0.9), 0.4)
      o.c.restore()
    })
  }
})

def({
  layout: 'retro-frame',
  orient: 'flip',
  name: '复古相框·回形针 Memories',
  a: '#8A6A4A',
  b: '#F2D46B',
  texts: [['hl', '手写', 'Memories']],
  cells: [cell(0.12, 0.1, 0.76, 0.58, { rotate: -3, mat: 'polaroid' })],
  under: (o) => paperBg(pcol(o, 'paper', '纸色', '#EADFCB'), 'rgba(110,80,40,0.08)')(o),
  over: (o) => {
    const q = cc(o, 0)
    const c = o.c
    // 回形针
    mod(o, 'clip', '回形针', () => {
      const x = q.x + q.w * 0.75
      const y = q.y - o.u * 1
      c.save()
      c.translate(x, y)
      c.rotate(0.15)
      c.beginPath()
      const w = o.u * 2.4
      const h = o.u * 9
      c.moveTo(-w * 0.5, h * 0.55)
      c.lineTo(-w * 0.5, -h * 0.35)
      c.arc(0, -h * 0.35, w * 0.5, Math.PI, 0)
      c.lineTo(w * 0.5, h * 0.4)
      c.arc(-w * 0.05, h * 0.4, w * 0.55, 0, Math.PI)
      c.lineTo(-w * 0.6, -h * 0.25)
      c.restore()
      stroke(o, pcol(o, 'clipCol', '颜色', '#9AA3AE'), 0.5)
    })
    // 小雏菊（三朵一组；花心 = 副色）
    mod(o, 'daisy', '小雏菊', () => {
      const petal = pcol(o, 'petalCol', '花瓣颜色', '#FFFFFF')
      const daisy = (dx: number, dy: number, s: number, k: number): void => {
        if (k <= 0) return
        for (let i = 0; i < 10; i += 1) {
          const a = (i / 10) * TAU
          c.beginPath()
          c.ellipse(dx + Math.cos(a) * s * o.u * 0.9 * k, dy + Math.sin(a) * s * o.u * 0.9 * k, s * o.u * 0.6 * k, s * o.u * 0.25 * k, a, 0, TAU)
          fillPath(o, petal, 0.4, 'rgba(0,0,0,0.15)')
        }
        c.beginPath()
        c.arc(dx, dy, s * o.u * 0.4 * k, 0, TAU)
        fillPath(o, o.b)
      }
      daisy(q.x + o.u * 2, q.b - o.u * 2, 2.2, apBack(o, 0.4, 0.4))
      daisy(q.x + o.u * 7, q.b + o.u * 2, 1.6, apBack(o, 0.5, 0.4))
      daisy(q.r - o.u * 1, q.y + o.u * 8, 1.8, apBack(o, 0.6, 0.4))
    })
    mod(o, 'hl', '手写', () => say(o, txt(o, 'hl', 'Memories'), ...pt(o, 0.5, 0.82), { size: 9, family: F.script, weight: 700, color: o.a, rot: -6, k: ap(o, 0.6, 0.8) }))
  }
})

def({
  layout: 'slider-ba',
  name: '滑动对比·拖柄 Before/After',
  a: '#FFFFFF',
  b: '#1B1D22',
  texts: [['l1', '左标签', 'Before'], ['l2', '右标签', 'After']],
  cells: [cell(0, 0, 0.5, 1), cell(0.5, 0, 0.5, 1)],
  under: darkBg(),
  over: (o) => {
    // 拖柄：竖线 + 圆把手（箭头 = 副色）
    mod(o, 'slider', '拖柄', () => {
      const col = pcol(o, 'sliderCol', '颜色', '#FFFFFF')
      const x = o.w / 2 + osc(o, 3) * o.u * 1.2
      o.c.beginPath()
      o.c.moveTo(x, 0)
      o.c.lineTo(x, o.h * ap(o, 0, 0.5))
      stroke(o, col, 0.6, 'rgba(0,0,0,0.4)', 2)
      const k = apBack(o, 0.3, 0.4)
      if (k > 0) {
        o.c.save()
        o.c.translate(x, o.h / 2)
        o.c.scale(k, k)
        o.c.beginPath()
        o.c.arc(0, 0, o.u * 5, 0, TAU)
        fillPath(o, col, 2)
        o.c.beginPath()
        o.c.moveTo(-o.u * 1, -o.u * 1.8)
        o.c.lineTo(-o.u * 2.8, 0)
        o.c.lineTo(-o.u * 1, o.u * 1.8)
        o.c.moveTo(o.u * 1, -o.u * 1.8)
        o.c.lineTo(o.u * 2.8, 0)
        o.c.lineTo(o.u * 1, o.u * 1.8)
        stroke(o, o.b, 0.6)
        o.c.restore()
      }
    })
    mod(o, 'l1', '左标签', () =>
      pill(o, txt(o, 'l1', 'Before'), ...pt(o, 0.2, 0.06), 3, rgba(pcol(o, 'l1Bg', '底色', '#000000'), 0.55), pcol(o, 'l1Ink', '字色', '#FFFFFF'), undefined, ap(o, 0.4, 0.4))
    )
    mod(o, 'l2', '右标签', () =>
      pill(o, txt(o, 'l2', 'After'), ...pt(o, 0.8, 0.06), 3, rgba(pcol(o, 'l2Bg', '底色', '#FFFFFF'), 0.9), pcol(o, 'l2Ink', '字色', '#1B1D22'), undefined, ap(o, 0.5, 0.4))
    )
  }
})

def({
  layout: 'reaction',
  orient: 'flip',
  name: '反应分屏·中间斜条 Good Music',
  a: '#FF8BC8',
  b: '#FFFFFF',
  texts: [['hl', '手写', 'Good Music']],
  cells: [polyCell([[0, 0], [1, 0], [1, 0.4], [0, 0.46]]), polyCell([[0, 0.56], [1, 0.5], [1, 1], [0, 1]])],
  under: (o) => {
    const band = pcol(o, 'band', '中间条颜色', '#0A0A0C')
    darkBg(band, band)(o)
  },
  over: (o) => {
    // 横屏转置后中间黑带是竖的，字跟着竖排
    mod(o, 'hl', '手写', () => scriptTitle(o, txt(o, 'hl', 'Good Music'), ...pt(o, 0.5, 0.475), 6.5, o.a, o.flip ? -86 : -4, 0.3, true, pcol(o, 'hlInk', '字色', '#FFFFFF')))
    mod(o, 'music', '音符', () => icon_(o, 'music', ...pt(o, 0.12, 0.48), 2.2, pcol(o, 'musicCol', '颜色', '#FFFFFF')))
  }
})

/**
 * TikTok 风 UI：右侧头像点赞评论分享栏 + 底部导航。四个元件：状态栏时间 / 右侧互动栏 / 作者 · 音乐 / 底部导航；
 * 白色的字和图标共用「界面颜色」（「+」号按钮和红色关注点照旧）
 */
function tiktokChrome(o: O): void {
  const k = ap(o, 0.2, 0.5)
  const c = o.c
  const ui = pcol(o, 'uiCol', '界面颜色', '#FFFFFF')
  // 每个元件里自己判 k、自己淡入（mod() 不放进分支）
  const fade = (fn: () => void): void => {
    if (k <= 0) return
    c.save()
    c.globalAlpha *= k
    fn()
    c.restore()
  }
  mod(o, 'clock', '状态栏时间', () => fade(() => say(o, '9:41', ...pt(o, 0.08, 0.02), { size: 2.4, family: F.en, weight: 700, color: ui })))
  mod(o, 'side', '右侧互动栏', () =>
    fade(() => {
      const x = X(o, 0.9)
      c.beginPath()
      c.arc(x, Y(o, 0.48), o.u * 4.2, 0, TAU)
      fillPath(o, '#DDD')
      stroke(o, ui, 0.4)
      c.beginPath()
      c.arc(x, Y(o, 0.48) + o.u * 4.2, o.u * 1.6, 0, TAU)
      fillPath(o, '#FE2C55')
      say(o, '+', x, Y(o, 0.48) + o.u * 4.1, { size: 2.6, weight: 900, color: '#FFFFFF' })
      const items: Array<[IconKind, string]> = [['heart', '124.6K'], ['chat', '2,341'], ['share', '6,078']]
      items.forEach(([ic, n], i) => {
        const y = Y(o, 0.58 + i * 0.08)
        c.save()
        c.translate(x, y)
        if (ic === 'heart') {
          const b = 1 + 0.12 * Math.max(0, osc(o, 1.4))
          c.scale(b, b)
          heart(c, 0, 0, o.u * 3.2)
          fillPath(o, ui, 1)
        } else icon_(o, ic, 0, 0, 2.4, ui)
        c.restore()
        say(o, n, x, y + o.u * 3.8, { size: 2, family: F.en, weight: 700, color: ui })
      })
    })
  )
  mod(o, 'author', '作者 · 音乐', () =>
    fade(() => {
      say(o, '@vlog_daily', ...pt(o, 0.05, 0.86), { size: 3, family: F.en, weight: 700, color: ui, align: 'left' })
      icon_(o, 'music', ...pt(o, 0.07, 0.895), 1.4, ui)
      say(o, 'Original Sound - vlog_daily', ...pt(o, 0.1, 0.895), { size: 2.2, family: F.en, weight: 600, color: ui, align: 'left' })
    })
  )
  mod(o, 'nav', '底部导航', () =>
    fade(() => {
      rr(c, 0, Y(o, 0.93), o.w, Y(o, 0.07), 0)
      fillPath(o, rgba(pcol(o, 'navBg', '导航栏颜色', '#000000'), 0.85))
      const nav: Array<[IconKind, string]> = [['home', 'Home'], ['user', 'Friends'], ['plus', ''], ['chat', 'Inbox'], ['user', 'Profile']]
      nav.forEach(([ic, n], i) => {
        const nx = X(o, 0.1 + i * 0.2)
        const ny = Y(o, 0.955)
        if (ic === 'plus') {
          rr(c, nx - o.u * 4, ny - o.u * 2.4, o.u * 8, o.u * 4.8, o.u * 1.2)
          fillPath(o, '#FFFFFF')
          icon_(o, 'plus', nx, ny, 2, '#000000')
          return
        }
        icon_(o, ic, nx, ny - o.u * 1, 1.6, ui)
        say(o, n, nx, ny + o.u * 2.4, { size: 1.6, family: F.en, weight: 600, color: ui })
      })
    })
  )
}

def({
  layout: 'tiktok-duo',
  name: 'TikTok 界面·上下分屏',
  a: '#FE2C55',
  b: '#25F4EE',
  cells: [cell(0, 0.04, 1, 0.445), cell(0, 0.485, 1, 0.445)],
  under: darkBg('#000000', '#000000'),
  over: (o) => tiktokChrome(o)
})

def({
  layout: 'tiktok-quad',
  name: 'TikTok 界面·四宫+文字贴',
  a: '#FE2C55',
  b: '#FFE34D',
  texts: [['hl', '手写1', 'Good Day'], ['sub', '手写2', 'Life is good']],
  cells: [cell(0, 0.04, 0.5, 0.445), cell(0.5, 0.04, 0.5, 0.445), cell(0, 0.485, 0.5, 0.445), cell(0.5, 0.485, 0.5, 0.445)],
  under: darkBg('#000000', '#000000'),
  over: (o) => {
    mod(o, 'hl', '手写1', () => scriptTitle(o, txt(o, 'hl', 'Good Day'), ...pt(o, 0.26, 0.4), 5.5, o.b, -8, 0.3, true, pcol(o, 'hlInk', '字色', '#FFFFFF')))
    mod(o, 'sun', '太阳涂鸦', () => doodleSun(o, ...pt(o, 0.42, 0.1), 3, o.b, ap(o, 0.5, 0.4)))
    mod(o, 'sub', '手写2', () => scriptTitle(o, txt(o, 'sub', 'Life is good'), ...pt(o, 0.7, 0.8), 5, o.a, -8, 0.6, true, pcol(o, 'subInk', '字色', '#FFFFFF')))
    tiktokChrome(o)
  }
})

def({
  layout: 'radial',
  name: '环形放射分屏',
  a: '#FFFFFF',
  b: '#5BE7FF',
  texts: [['hl', '中心手写', 'Good Trip']],
  cells: [
    ...Array.from({ length: 6 }, (_, i) =>
      polyCell(wedgePts(0.5, 0.5, 1.6, -Math.PI / 2 + (i / 6) * TAU + 0.025, -Math.PI / 2 + ((i + 1) / 6) * TAU - 0.025, 0.33, 12), { iso: true, anchor: [0.5, 0.5] })
    ),
    circleCell(0.5, 0.5, 0.6)
  ],
  under: darkBg(),
  over: (o) => {
    const f = cc(o, 6)
    // 中心圆的发光圈贴着圆格（跟着图片格走），不做元件：粗细 0 = 不画
    const rw = pnum(o, 'ringW', '光圈粗细', 0.8, 0, 3, 0.05)
    if (rw > 0) {
      o.c.beginPath()
      o.c.arc(f.cx, f.cy, f.w / 2 + o.u * 1, 0, TAU * ap(o, 0, 0.6))
      stroke(o, o.b, rw, o.b, 3)
    }
    mod(o, 'hl', '中心手写', () => scriptTitle(o, txt(o, 'hl', 'Good Trip'), f.cx, f.b + o.u * 6, 6, o.b, -6, 0.4, true, pcol(o, 'hlInk', '字色', '#FFFFFF')))
  }
})

def({
  layout: 'pie-spin',
  name: '旋转饼图拼图·Travel 徽章',
  a: '#FFFFFF',
  b: '#2F5D8A',
  anim: 'zoomrot',
  texts: [['hl', '徽章文字', 'Travel']],
  cells: Array.from({ length: 4 }, (_, i) => polyCell(wedgePts(0.5, 0.5, 0.44, (i / 4) * TAU + 0.03, ((i + 1) / 4) * TAU - 0.03, 0, 20), { iso: true, anchor: [0.5, 0.5] })),
  under: skyBgP,
  over: (o) => {
    const ec = edgeCol(o)
    const ew = edgeW(o, 0.8)
    if (ew > 0) for (let i = 0; i < 4; i += 1) outlineCell(o, i, ec, ew, ap(o, i * 0.1, 0.5))
    // 中心徽章（细圈 / 字 = 副色）
    mod(o, 'hl', '徽章', () => {
      const bg = pcol(o, 'badgeBg', '徽章底色', '#FFFFFF')
      const k = apBack(o, 0.4, 0.5)
      if (k <= 0) return
      o.c.save()
      o.c.translate(o.w / 2, o.h / 2)
      o.c.scale(k, k)
      o.c.beginPath()
      o.c.arc(0, 0, o.u * 11, 0, TAU)
      fillPath(o, bg, 2)
      o.c.beginPath()
      o.c.arc(0, 0, o.u * 9.6, 0, TAU)
      stroke(o, o.b, 0.3)
      o.c.restore()
      say(o, txt(o, 'hl', 'Travel'), o.w / 2, o.h / 2, { size: 4.6, family: F.script, weight: 700, color: o.b, k })
    })
  }
})

def({
  layout: 'mid-title',
  orient: 'flip',
  name: '上下双画面+中间标题条',
  a: '#FFFFFF',
  b: '#1B1D22',
  texts: [['hl', '标题', 'TRAVEL VLOG'], ['sub', '副标题', '— My Journey —']],
  cells: [cell(0, 0, 1, 0.43), cell(0, 0.57, 1, 0.43)],
  under: (o) => {
    const bg = pcol(o, 'bg', '背景色', '#0E0F12')
    darkBg(bg, bg)(o)
  },
  over: (o) => {
    const k = ap(o, 0.1, 0.6)
    // 横屏转置后标题条是竖的，字转 90° 顺着条写
    const rot = o.flip ? -90 : 0
    // 标题连同底下那道半透明条
    mod(o, 'hl', '标题条', () => {
      const band = rgba(pcol(o, 'bandCol', '条底颜色', '#FFFFFF'), pnum(o, 'bandA', '条底浓度', 0.2, 0, 1, 0.01))
      o.c.beginPath()
      o.c.moveTo(...pt(o, 0.5 - 0.4 * k, 0.5))
      o.c.lineTo(...pt(o, 0.5 + 0.4 * k, 0.5))
      stroke(o, band, 6)
      say(o, txt(o, 'hl', 'TRAVEL VLOG'), ...pt(o, 0.5, 0.488), { size: 6.4, family: F.black, weight: 900, color: pcol(o, 'hlInk', '字色', '#FFFFFF'), rot, k: ap(o, 0.2, 0.6) })
    })
    mod(o, 'sub', '副标题', () =>
      say(o, txt(o, 'sub', '— My Journey —'), ...pt(o, 0.5, 0.525), { size: 3, family: F.script, weight: 700, color: rgba(pcol(o, 'subInk', '字色', '#FFFFFF'), 0.85), rot, k: ap(o, 0.6, 0.6) })
    )
  }
})

def({
  layout: 'live-stack',
  name: '多层叠加·REC LIVE 声波',
  a: '#FF2D3D',
  b: '#5BE7FF',
  cells: [cell(0, 0, 1, 1), cell(0.5, 0.1, 0.44, 0.26, { mat: 'card', rotate: 3 }), cell(0.06, 0.6, 0.4, 0.24, { mat: 'card', rotate: -4 })],
  over: (o) => {
    mod(o, 'rec', 'REC 角标', () => rec(o, ...pt(o, 0.07, 0.05), 3.4, 'REC', pcol(o, 'recCol', '红点颜色', '#FF2D3D')))
    const k = ap(o, 0.2, 0.4)
    mod(o, 'live', 'LIVE 标签', () => {
      if (k <= 0) return
      o.c.save()
      o.c.globalAlpha *= k
      rr(o.c, ...pt(o, 0.07, 0.08), o.u * 10, o.u * 4.4, o.u * 1)
      fillPath(o, o.a)
      say(o, 'LIVE', X(o, 0.07) + o.u * 5, Y(o, 0.08) + o.u * 2.3, { size: 2.6, family: F.cond, weight: 700, color: '#FFFFFF' })
      o.c.restore()
    })
    // 声波（单数条 = 副色）
    mod(o, 'wave', '声波', () => {
      const col = pcol(o, 'waveCol', '颜色', '#FFFFFF')
      const amp0 = pnum(o, 'waveAmp', '幅度', 4, 1, 8, 0.1)
      const y = Y(o, 0.92)
      for (let i = 0; i < 28; i += 1) {
        const amp = (0.3 + 0.7 * Math.abs(Math.sin(i * 0.9 + (o.thumb ? 0 : o.t * 6)))) * o.u * amp0 * k
        o.c.beginPath()
        o.c.moveTo(X(o, 0.2) + i * o.u * 2.2, y - amp)
        o.c.lineTo(X(o, 0.2) + i * o.u * 2.2, y + amp)
        stroke(o, i % 2 ? o.b : col, 0.8)
      }
    })
    mod(o, 'player', '进度条', () => playerBar(o, ...pt(o, 0.08, 0.97), X(o, 0.84), o.thumb ? 0.4 : clamp(o.t / Math.max(1, o.d), 0, 1), o.a, false))
  }
})

def({
  layout: 'book',
  name: '书本翻开·两页画面',
  a: '#F5EEDF',
  b: '#7A5A3A',
  anim: 'unfold',
  cells: [
    polyCell([[0.05, 0.27], [0.49, 0.3], [0.49, 0.7], [0.05, 0.73]]),
    polyCell([[0.51, 0.3], [0.95, 0.27], [0.95, 0.73], [0.51, 0.7]])
  ],
  under: (o) => {
    paperBg(pcol(o, 'paper', '纸色', '#D9CBB4'), 'rgba(80,50,20,0.08)')(o)
    const c = o.c
    // 书皮 + 内页厚度
    c.beginPath()
    c.moveTo(...pt(o, 0.02, 0.24))
    c.quadraticCurveTo(...pt(o, 0.26, 0.24), ...pt(o, 0.5, 0.28))
    c.quadraticCurveTo(...pt(o, 0.74, 0.24), ...pt(o, 0.98, 0.24))
    c.lineTo(...pt(o, 0.98, 0.77))
    c.quadraticCurveTo(...pt(o, 0.74, 0.77), ...pt(o, 0.5, 0.73))
    c.quadraticCurveTo(...pt(o, 0.26, 0.77), ...pt(o, 0.02, 0.77))
    c.closePath()
    fillPath(o, o.a, 3)
    for (let i = 1; i < 4; i += 1) {
      c.beginPath()
      c.moveTo(...pt(o, 0.02 + i * 0.006, 0.77 - i * 0.004))
      c.quadraticCurveTo(...pt(o, 0.26, 0.77 - i * 0.004), ...pt(o, 0.5, 0.73))
      c.quadraticCurveTo(...pt(o, 0.74, 0.77 - i * 0.004), ...pt(o, 0.98 - i * 0.006, 0.77 - i * 0.004))
      stroke(o, 'rgba(120,90,50,0.25)', 0.2)
    }
  },
  over: (o) => {
    // 书脊阴影
    mod(o, 'spine', '书脊阴影', () => {
      const a = pnum(o, 'spineA', '浓度', 0.35, 0, 1, 0.01)
      const g = o.c.createLinearGradient(X(o, 0.44), 0, X(o, 0.56), 0)
      g.addColorStop(0, 'rgba(0,0,0,0)')
      g.addColorStop(0.5, `rgba(0,0,0,${a})`)
      g.addColorStop(1, 'rgba(0,0,0,0)')
      o.c.fillStyle = g
      o.c.fillRect(...pt(o, 0.44, 0.27), ...pt(o, 0.12, 0.46))
    })
    // 翻起的书页角
    mod(o, 'curl', '书页翻角', () => {
      const k = ap(o, 0.3, 0.6)
      o.c.beginPath()
      o.c.moveTo(...pt(o, 0.95, 0.73 - 0.06 * k))
      o.c.quadraticCurveTo(...pt(o, 0.93, 0.72), ...pt(o, 0.95 - 0.06 * k, 0.73))
      o.c.lineTo(...pt(o, 0.95, 0.73))
      o.c.closePath()
      fillPath(o, pcol(o, 'curlCol', '颜色', '#FFFDF6'), 1)
    })
  }
})

def({
  layout: 'orbit-circles',
  name: '大圆+四小圆环绕·Good Day',
  a: '#FFFFFF',
  b: '#2F5D8A',
  texts: [['hl', '手写', 'Good Day']],
  cells: [
    circleCell(0.5, 0.42, 0.7),
    circleCell(0.16, 0.2, 0.24),
    circleCell(0.84, 0.2, 0.24),
    circleCell(0.16, 0.64, 0.24),
    circleCell(0.84, 0.64, 0.24)
  ],
  under: skyBgP,
  over: (o) => {
    const ec = edgeCol(o)
    // 白边：大圆 1.2、小圆 0.8，「白边粗细」按倍数调（0 = 不画）
    const ek = pnum(o, 'edgeW', '白边粗细', 1, 0, 3, 0.05)
    if (ek > 0) for (let i = 0; i < 5; i += 1) outlineCell(o, i, ec, (i ? 0.8 : 1.2) * ek, ap(o, i * 0.08, 0.5), 'rgba(0,0,0,0.15)', 1.5, o.u * 0.4)
    const m = cc(o, 0)
    mod(o, 'orbit', '虚线轨道', () => {
      o.c.save()
      o.c.translate(m.cx, m.cy)
      o.c.rotate(ph(o, 12) * TAU)
      o.c.setLineDash([o.u * 0.6, o.u * 1.4])
      o.c.beginPath()
      o.c.arc(0, 0, m.w / 2 + o.u * 9, 0, TAU)
      stroke(o, rgba(pcol(o, 'orbitCol', '颜色', '#2F5D8A'), 0.5), 0.35)
      o.c.restore()
    })
    mod(o, 'hl', '手写', () => say(o, txt(o, 'hl', 'Good Day'), o.w / 2, Y(o, 0.86), { size: 8, family: F.script, weight: 700, color: o.b, rot: -6, k: ap(o, 0.5, 0.7) }))
  }
})

def({
  layout: 'focus-ring',
  name: '中心聚焦+周边压暗·四角小图',
  a: '#FFFFFF',
  b: '#000000',
  texts: [['hl', '手写', 'Enjoy the moment']],
  cells: [
    cell(0, 0, 1, 1),
    circleCell(0.5, 0.46, 0.66),
    cell(0.04, 0.03, 0.22, 0.12, { mat: 'card' }),
    cell(0.74, 0.03, 0.22, 0.12, { mat: 'card' }),
    cell(0.04, 0.85, 0.22, 0.12, { mat: 'card' }),
    cell(0.74, 0.85, 0.22, 0.12, { mat: 'card' })
  ],
  over: (o) => {
    // 主圆以外的区域压暗（环形 evenodd，跟着主圆格走，不做元件），再把四角小图重新描亮边
    const f = cc(o, 1)
    const k = ap(o, 0, 0.7)
    const c = o.c
    const sh = pnum(o, 'shade', '周边压暗', 1, 0, 2, 0.01)
    c.save()
    c.beginPath()
    c.rect(0, 0, o.w, o.h)
    c.arc(f.cx, f.cy, f.w / 2, 0, TAU, true)
    c.fillStyle = `rgba(0,0,0,${0.45 * k * sh})`
    c.fill('evenodd')
    c.restore()
    const ec = edgeCol(o)
    outlineCell(o, 1, ec, 0.9, k, rgba(ec, 0.6), 3, o.u * 0.4)
    for (let i = 2; i < 6; i += 1) outlineCell(o, i, ec, 0.4, k)
    mod(o, 'hl', '手写', () => scriptTitle(o, txt(o, 'hl', 'Enjoy the moment'), o.w / 2, f.b + o.u * 9, 5.6, pcol(o, 'hlCol', '颜色', '#FFFFFF'), -4, 0.4, false))
    mod(o, 'dots', '分页点', () => pageDots(o, o.w / 2, Y(o, 0.8), 3, Math.floor(ph(o, 4) * 3), pcol(o, 'dotCol', '颜色', '#FFFFFF')))
  }
})

def({
  layout: 'waterfall',
  name: '瀑布流·底部标签',
  a: '#2F5D8A',
  b: '#FFFFFF',
  texts: [['hl', '底部标签', '自然 · 治愈 · 放松']],
  cells: [
    cell(0.03, 0.03, 0.313, 0.36), cell(0.343, 0.03, 0.313, 0.24), cell(0.656, 0.03, 0.313, 0.42),
    cell(0.03, 0.39, 0.313, 0.48), cell(0.343, 0.27, 0.313, 0.36), cell(0.656, 0.45, 0.313, 0.42),
    cell(0.343, 0.63, 0.313, 0.24)
  ],
  under: skyBgP,
  over: (o) => {
    whiteEdges(o, 0.6)
    // 底部标签（字 / 叶子 = 主色）
    mod(o, 'hl', '底部标签', () => pill(o, txt(o, 'hl', '自然 · 治愈 · 放松'), o.w / 2, Y(o, 0.93), 3.4, pcol(o, 'pillBg', '底色', '#FFFFFF'), o.a, 'leaf', apBack(o, 0.5, 0.4)))
  }
})

def({
  layout: 'side-poem',
  name: '左图右竖排诗句',
  a: '#2B2F3A',
  b: '#FFFFFF',
  texts: [['l1', '第一列', '最美的不是风景'], ['l2', '第二列', '而是遇见你']],
  cells: [cell(0.04, 0.04, 0.6, 0.92)],
  under: (o) => paperBg(pcol(o, 'paper', '纸色', '#F6F3EC'))(o),
  over: (o) => {
    whiteEdges(o, 0.8)
    mod(o, 'l1', '第一列', () => vsay(o, txt(o, 'l1', '最美的不是风景'), ...pt(o, 0.86, 0.14), 4.6, o.a, F.kai, 0.2))
    mod(o, 'l2', '第二列', () => vsay(o, txt(o, 'l2', '而是遇见你'), ...pt(o, 0.75, 0.26), 4.6, o.a, F.kai, 0.8))
    mod(o, 'heart', '爱心涂鸦', () => doodleHeart(o, X(o, 0.75), Y(o, 0.26) + o.u * 30, 2.2, pcol(o, 'heartCol', '颜色', '#E36A8A'), ap(o, 1.5, 0.4)))
  }
})

def({
  layout: 'video-list',
  name: '顶部视频+下方列表',
  a: '#2F5D8A',
  b: '#FFFFFF',
  texts: [['list', '列表（/分隔）', '01 高山湖泊/02 林间小路/03 海边日落']],
  cells: [cell(0.04, 0.04, 0.92, 0.42), cell(0.16, 0.52, 0.3, 0.13), cell(0.16, 0.67, 0.3, 0.13), cell(0.16, 0.82, 0.3, 0.13)],
  under: skyBgP,
  over: (o) => {
    whiteEdges(o, 0.6)
    const m = cc(o, 0)
    // 主视频中间的播放键（三角 = 主色）
    mod(o, 'play', '播放键', () => {
      o.c.beginPath()
      o.c.arc(m.cx, m.cy, o.u * 7, 0, TAU)
      fillPath(o, rgba(pcol(o, 'playBg', '底色', '#FFFFFF'), 0.85), 2)
      o.c.beginPath()
      o.c.moveTo(m.cx - o.u * 2, m.cy - o.u * 3.2)
      o.c.lineTo(m.cx + o.u * 3.4, m.cy)
      o.c.lineTo(m.cx - o.u * 2, m.cy + o.u * 3.2)
      o.c.closePath()
      fillPath(o, o.a)
    })
    // 小图左边的竖线 + 圆点（第一个圆点 = 主色）
    mod(o, 'rail', '左侧时间线', () => {
      o.c.beginPath()
      o.c.moveTo(X(o, 0.08), cc(o, 1).cy)
      o.c.lineTo(X(o, 0.08), cc(o, 3).cy)
      stroke(o, rgba(o.a, 0.5), 0.35)
      for (let i = 0; i < 3; i += 1) {
        const q = cc(o, i + 1)
        o.c.beginPath()
        o.c.arc(X(o, 0.08), q.cy, o.u * 1.4, 0, TAU)
        fillPath(o, i === 0 ? o.a : '#FFFFFF', 0.6)
      }
    })
    // 每条小图右边的标题 + 进度条（主色）
    mod(o, 'list', '列表文字', () => {
      const items = txt(o, 'list', '01 高山湖泊/02 林间小路/03 海边日落').split('/')
      for (let i = 0; i < 3; i += 1) {
        const q = cc(o, i + 1)
        const k = ap(o, 0.3 + i * 0.2, 0.4)
        say(o, items[i] ?? '', q.r + o.u * 4, q.cy - o.u * 1.5, { size: 3.4, weight: 800, color: o.a, align: 'left', k })
        o.c.save()
        rr(o.c, q.r + o.u * 4, q.cy + o.u * 2, X(o, 0.36) * k, o.u * 1.2, o.u * 0.6)
        fillPath(o, rgba(o.a, 0.2))
        o.c.restore()
      }
    })
  }
})

def({
  layout: 'player-pills',
  orient: 'flip',
  name: '上下分屏+播放胶囊',
  a: '#FFFFFF',
  b: '#2F5D8A',
  cells: [cell(0.04, 0.03, 0.92, 0.465), cell(0.04, 0.505, 0.92, 0.465)],
  under: skyBgP,
  over: (o) => {
    whiteEdges(o, 0.7)
    // 两个播放胶囊各贴一格（上下离得远），每个一个元件，颜色共用
    const bg = rgba(pcol(o, 'pillBg', '胶囊底色', '#000000'), 0.55)
    const fg = pcol(o, 'pillInk', '胶囊字色', '#FFFFFF')
    for (let i = 0; i < 2; i += 1) {
      mod(o, `pill${i + 1}`, `播放胶囊 ${i + 1}`, () => {
        const q = cc(o, i)
        const sec = o.thumb ? 12 : Math.floor(o.t) + (i ? 8 : 12)
        pill(o, `▶  00:${String(sec % 60).padStart(2, '0')}`, q.x + o.u * 4, q.b - o.u * 5, 2.6, bg, fg, undefined, ap(o, 0.3 + i * 0.15, 0.4), 'left')
      })
    }
  }
})

def({
  layout: 'num-strips',
  orient: 'flip',
  name: '三段式·大号编号小标题',
  a: '#FFFFFF',
  b: '#2F5D8A',
  texts: [['l1', '第1段', '01|清晨出发'], ['l2', '第2段', '02|山间徒步'], ['l3', '第3段', '03|日落归途']],
  cells: [cell(0.04, 0.03, 0.92, 0.305), cell(0.04, 0.345, 0.92, 0.305), cell(0.04, 0.66, 0.92, 0.305)],
  under: skyBgP,
  over: (o) => {
    whiteEdges(o, 0.7)
    // 每段的大号编号 + 小标题跟着自己那格，每段一个元件；字色共用
    const ink = pcol(o, 'numInk', '字色', '#FFFFFF')
    for (let i = 0; i < 3; i += 1) {
      mod(o, `l${i + 1}`, `第${i + 1}段`, () => {
        const q = cc(o, i)
        const [num, title] = txt(o, `l${i + 1}`, ['01|清晨出发', '02|山间徒步', '03|日落归途'][i]).split('|')
        const k = ap(o, 0.2 + i * 0.2, 0.5)
        say(o, num ?? '', q.x + o.u * 4, q.y + o.u * 8, { size: 9, family: F.black, weight: 900, color: ink, align: 'left', glow: 'rgba(0,0,0,0.35)', k })
        say(o, title ?? '', q.x + o.u * 5, q.y + o.u * 15, { size: 3.4, weight: 800, color: ink, align: 'left', glow: 'rgba(0,0,0,0.5)', k })
      })
    }
  }
})

def({
  layout: 'tri-tags',
  name: '三画面横排+底部编号标签',
  a: '#2F5D8A',
  b: '#FFFFFF',
  texts: [['list', '标签（/分隔）', '01 旅行/02 人物/03 日落']],
  cells: [cell(0.03, 0.06, 0.313, 0.76), cell(0.343, 0.06, 0.313, 0.76), cell(0.656, 0.06, 0.313, 0.76)],
  under: skyBgP,
  over: (o) => {
    whiteEdges(o, 0.6)
    // 三个编号标签一排（底 = 主色，字 = 副色）
    mod(o, 'list', '编号标签', () => {
      const items = txt(o, 'list', '01 旅行/02 人物/03 日落').split('/')
      for (let i = 0; i < 3; i += 1) {
        const q = cc(o, i)
        pill(o, items[i] ?? '', q.cx, q.b + o.u * 6, 3, o.a, o.b, undefined, apBack(o, 0.3 + i * 0.15, 0.4))
      }
    })
  }
})

def({
  layout: 'film-h',
  name: '横向胶片三帧·相机',
  a: '#FFFFFF',
  b: '#FFB13D',
  texts: [['hl', '手写', 'Life is a journey']],
  cells: [cell(0.08, 0.36, 0.27, 0.22), cell(0.365, 0.36, 0.27, 0.22), cell(0.65, 0.36, 0.27, 0.22)],
  under: (o) => {
    skyBgP(o)
    const base = pcol(o, 'filmCol', '片基颜色', '#0E0F12')
    const hole = rgba(pcol(o, 'holeCol', '齿孔颜色', '#F5F5F5'), 0.92)
    filmBody(o, -o.u * 2, Y(o, 0.33), o.w + o.u * 4, Y(o, 0.28), false, o.thumb ? 0 : o.t * 1.5, base, hole)
  },
  over: (o) => {
    mod(o, 'hl', '手写', () => scriptTitle(o, txt(o, 'hl', 'Life is a journey'), o.w / 2, Y(o, 0.7), 6, pcol(o, 'hlCol', '颜色', '#2F5D8A'), -4, 0.4, false))
    mod(o, 'camera', '相机图标', () => icon_(o, 'camera', ...pt(o, 0.84, 0.22), 3.4, pcol(o, 'camCol', '颜色', '#2F5D8A')))
  }
})
