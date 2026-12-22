/**
 * 「排版」一族的脚手架。
 *
 * 每款模板 = 格子（时间线上的素材按轨道顺序填进去，第 0 格是最下层轨道 = 口播主画面）
 * + 底层（纸纹 / 水彩 / 渐变）+ 上层装饰（标题、名片、清单、气泡……全部是可改文案的元件）。
 * 走 splitRef 的同一条注册通道（defPb → fx-split-pb-<id>，效果分类「排版」）。
 *
 * - pb()：登记一款。over(o, t, g)：o 是分屏装饰上下文，t(key) 读文案（默认值取自 texts），
 *   g 是元件画笔环境（u 已乘「装饰字号」，横屏 / 方屏按画幅收小一点，竖排设计稿在宽画面里不至于叠字）。
 * - 坐标：P(o, fx, fy) 把 9:16 设计稿上的比例点换成像素；尺寸一律按 g.u。
 * - 整屏的口播格用 host()：不做入场动画（直接就是原画面），装饰在上面依次出现。
 *
 * id 会存进工程，发布后不能改名。
 */
import { numParam } from '../motionParams'
import { roundedPolySub, splitCellRadius } from '../split'
import { type Deco, type O, type Orient, type RefCell, cell, defPb, paperBg, pt, txt } from '../splitRef'
import { rgba, rrSub } from '../stickerPack/kit'
import { type G, type Ico, INK, SH, WHITE, author, eb, fillIt, hash, ico, listOf, pairsOf, ts, wrapN } from './els'

export { ap, apBack, cc, cell, circleCell, outlineCell, polyCell, tornPts, blobPts, wedgePts, X, Y, ph, osc } from '../splitRef'
// 元件（mod：一组装饰的显示 / 位移 / 缩放 / 旋转 / 颜色）和这一款自己的小参数（pcol / pnum / ptog / psel），见 layoutMods.ts
export { mod, pcol, pnum, psel, ptog } from '../splitRef'
export type { O, RefCell } from '../splitRef'

/** 文案读取器 */
export type T = (key: string) => string

export type PbSpec = {
  /** 版式名（效果 id = fx-split-pb-<id>） */
  id: string
  name: string
  cells: RefCell[]
  /** 横屏用的一套格子（数量和 cells 一样）：整行宽的图文行在宽画面里收窄、挪到右半边 */
  cellsWide?: RefCell[]
  orient?: Orient
  /** 素材格默认入场动画（host() 格自己是「无」） */
  anim?: string
  /** 主色 / 副色默认值（装饰里读了 o.a / o.b 才会出现这两个颜色控件） */
  a?: string
  b?: string
  /** 文案参数：[key, 面板标签, 默认值] */
  texts?: Array<[string, string, string]>
  under?: Deco
  over?: (o: O, t: T, g: G) => void
  /** 通用分屏参数默认值覆盖（默认已是 gap 0） */
  defaults?: Record<string, number | string | boolean>
  /** 分组圆角（[参数 key, 面板标签, 默认值 = 画面短边 %]，格子写 roundKey 用它；见 splitRef 的 RefDef.rounds） */
  rounds?: Array<[string, string, number]>
}

/** 竖版设计稿在宽画面里的元件缩放：16:9 ≈ 0.71，1:1 ≈ 0.84，竖屏 1 */
function aspectScale(o: O): number {
  const ratio = o.h / Math.max(1, o.w) / (16 / 9)
  return ratio >= 1 ? 1 : Math.max(0.6, Math.pow(ratio, 0.3))
}

/** 元件画笔环境 */
export function gOf(o: O): G {
  return { c: o.c, u: o.u * numParam(o.p, 'decoScale', 1) * aspectScale(o), t: o.t, still: o.thumb }
}

export function pb(s: PbSpec): void {
  const dict: Record<string, string> = Object.fromEntries((s.texts ?? []).map(([k, , v]) => [k, v]))
  const over = s.over
  defPb({
    layout: s.id,
    name: s.name,
    cells: s.cells,
    cellsWide: s.cellsWide,
    orient: s.orient ?? 'keep',
    anim: s.anim ?? 'fade',
    a: s.a,
    b: s.b,
    texts: s.texts,
    under: s.under,
    over: over ? (o) => over(o, (key) => txt(o, key, dict[key] ?? ''), gOf(o)) : undefined,
    defaults: { gap: 0, ...(s.defaults ?? {}) },
    rounds: s.rounds
  })
}

/** 第 i 格这一帧实际的圆角（像素）：带 roundKey 的格子按自己的参数，其余按通用「圆角」（和 split.ts 绘制同一套） */
export function cellRad(o: O, i: number): number {
  const cl = o.cells[i]
  if (!cl) return 0
  return Math.min(cl.w, cl.h) * splitCellRadius(cl, o.p, o.w, o.h, numParam(o.p, 'round', 0.06))
}

/** 设计稿比例点 → 像素 */
export const P = pt

// ── 文案拆条 ────────────────────────────────────────────────────────

// listOf（「/」或「|」拆条）、pairsOf（「标题 说明」两段式）、wrapN（按字数均匀折行）在 els.ts
export { listOf, pairsOf, wrapN }

// ── 小件 ────────────────────────────────────────────────────────────

/** 线稿图标（带弹出） */
export function icon(g: G, kind: Ico, x: number, y: number, r: number, col: string, k = 1): void {
  if (k <= 0) return
  const c = g.c
  const s = eb(k)
  c.save()
  c.translate(x, y)
  c.scale(s, s)
  c.globalAlpha *= Math.min(1, k * 2)
  ico(g, kind, 0, 0, r, col)
  c.restore()
}

/** 一整块按 k 淡入（里面画卡片之类没有自带进度的件） */
export function withK(g: G, k: number, fn: () => void): void {
  if (k <= 0) return
  g.c.save()
  g.c.globalAlpha *= Math.min(1, k * 1.5)
  fn()
  g.c.restore()
}

/** 横屏（宽画面）：竖版设计稿里压在人物身上的列表，横屏挪到人物旁边 */
export const wide = (o: O): boolean => o.w > o.h * 1.15
/** 竖屏取 a、横屏取 b */
export const lw = (o: O, a: number, b: number): number => (wide(o) ? b : a)
/** 离底边 n 单位的 y：底部元件按单位贴底，方屏 / 横屏画面矮了也不会挤出去或压到顶部标题 */
export const yb = (o: O, g: G, n: number): number => o.h - n * g.u

/** 整屏格 */
export const full = (extra: Partial<RefCell> = {}): RefCell => cell(0, 0, 1, 1, extra)
/** 整屏口播格：直接就是原画面，不做入场 */
export const host = (extra: Partial<RefCell> = {}): RefCell => cell(0, 0, 1, 1, { anim: 'none', ...extra })

// ═══════════════════════════════════════════════════════════════════
// 底
// ═══════════════════════════════════════════════════════════════════

export function bgFill(col: string): Deco {
  return (o) => {
    o.c.fillStyle = col
    o.c.fillRect(0, 0, o.w, o.h)
  }
}

export function bgGrad(top: string, bottom: string, diag = false): Deco {
  return (o) => {
    const g = diag ? o.c.createLinearGradient(0, 0, o.w, o.h) : o.c.createLinearGradient(0, 0, 0, o.h)
    g.addColorStop(0, top)
    g.addColorStop(1, bottom)
    o.c.fillStyle = g
    o.c.fillRect(0, 0, o.w, o.h)
  }
}

/** 纸纹底（米白 / 手账） */
export const bgPaper = paperBg

/** 水彩晕染底：底色 + 几团大柔光 */
export function bgWash(base: string, blobs: string[]): Deco {
  return (o) => {
    const c = o.c
    c.fillStyle = base
    c.fillRect(0, 0, o.w, o.h)
    blobs.forEach((col, i) => {
      const x = (0.15 + hash(i, 3) * 0.7) * o.w
      const y = (0.1 + hash(i, 5) * 0.8) * o.h
      const r = (0.35 + hash(i, 7) * 0.35) * Math.max(o.w, o.h)
      const g = c.createRadialGradient(x, y, 0, x, y, r)
      g.addColorStop(0, col)
      g.addColorStop(1, 'rgba(255,255,255,0)')
      c.fillStyle = g
      c.fillRect(0, 0, o.w, o.h)
    })
  }
}

/** 蓝天白云底（旅行系列） */
export function bgSky(top = '#3E86E0', bottom = '#BFDFFF'): Deco {
  return (o) => {
    const c = o.c
    const g = c.createLinearGradient(0, 0, 0, o.h)
    g.addColorStop(0, top)
    g.addColorStop(1, bottom)
    c.fillStyle = g
    c.fillRect(0, 0, o.w, o.h)
    c.save()
    for (let i = 0; i < 9; i += 1) {
      const x = hash(i, 11) * o.w
      const y = (0.05 + hash(i, 13) * 0.6) * o.h
      const r = (0.06 + hash(i, 17) * 0.1) * Math.max(o.w, o.h)
      const cg = c.createRadialGradient(x, y, 0, x, y, r)
      cg.addColorStop(0, 'rgba(255,255,255,0.75)')
      cg.addColorStop(1, 'rgba(255,255,255,0)')
      c.fillStyle = cg
      c.beginPath()
      c.ellipse(x, y, r * 1.6, r * 0.7, 0, 0, Math.PI * 2)
      c.fill()
    }
    c.restore()
  }
}

/** 底 + 一张浅色卡片（莫兰迪 / 小红书卡片风：卡片边距 m，圆角 r，都按短边比例） */
export function bgCard(page: string, cardCol: string, m = 0.035, r = 0.035): Deco {
  return (o) => {
    const c = o.c
    c.fillStyle = page
    c.fillRect(0, 0, o.w, o.h)
    const M = Math.min(o.w, o.h) * m
    const R = Math.min(o.w, o.h) * r
    c.save()
    c.shadowColor = 'rgba(40,50,70,0.12)'
    c.shadowBlur = M * 0.8
    c.shadowOffsetY = M * 0.2
    c.beginPath()
    rrSub(c, M, M, o.w - M * 2, o.h - M * 2, R)
    fillIt(c, cardCol)
    c.restore()
  }
}

/** 两层叠：先 a 再 b */
export function layered(...decos: Deco[]): Deco {
  return (o) => decos.forEach((d) => d(o))
}

// ═══════════════════════════════════════════════════════════════════
// 字样速记
// ═══════════════════════════════════════════════════════════════════

// 字样速记（SH 落影 / ts 字体预设）在 els.ts，动效 / 贴纸「排版」也用，这里转出去给各款模板用
export { SH, ts }

/**
 * 作者名片（头像 + 名字 + 副标），读 t('name') / t('sub')。fx,fy 是头像中心（设计稿比例）。
 * pillSub：副标用白 / 灰小胶囊；side：字在头像右边还是左边。
 */
export function chip(o: O, g: G, t: T, fx: number, fy: number, x: { ink?: string; pillSub?: string; side?: 'right' | 'left'; r?: number; size?: number; k?: number; a?: string; b?: string } = {}): void {
  const [px, py] = pt(o, fx, fy)
  const ink = x.ink ?? WHITE
  const side = x.side ?? 'right'
  const r = x.r ?? 4.6
  author(
    g,
    t('name'),
    t('sub'),
    px,
    py,
    {
      r,
      size: x.size ?? 3,
      ink,
      subInk: x.pillSub ? INK : rgba(ink, 0.72),
      subBg: x.pillSub,
      side,
      a: x.a,
      b: x.b,
      shadow: ink === WHITE ? SH : undefined,
      maxW: side === 'right' ? o.w - px - (r + 4) * g.u : px - (r + 4) * g.u
    },
    x.k ?? 1
  )
}

/** 黑白 / 去饱和一块画面（同一张脸左半素颜、右半妆后那种对比）：把已经画好的像素原地重画一遍加滤镜 */
export function grayRegion(o: O, x: number, y: number, w: number, h: number, filter = 'grayscale(1) brightness(1.04) contrast(0.94)'): void {
  const c = o.c
  const m = c.getTransform()
  if (Math.abs(m.b) > 1e-6 || Math.abs(m.c) > 1e-6) return
  const sx = m.a * x + m.e
  const sy = m.d * y + m.f
  const sw = m.a * w
  const sh = m.d * h
  if (sw < 1 || sh < 1) return
  c.save()
  c.beginPath()
  c.rect(x, y, w, h)
  c.clip()
  c.filter = filter
  try {
    c.drawImage(c.canvas as CanvasImageSource, sx, sy, sw, sh, x, y, w, h)
  } catch {
    // 拿不到画布像素（极少数离屏环境）就不做这一步
  }
  c.restore()
}

// ═══════════════════════════════════════════════════════════════════
// 挖洞（装饰压在整屏口播格上，又要让小格露出来）
// ═══════════════════════════════════════════════════════════════════

/** 第 i 格的轮廓（含旋转 / 圆 / 多边形；带相纸白边的连白边一起），只加子路径不 beginPath */
export function cellSub(o: O, i: number): void {
  const cl = o.cells[i]
  if (!cl) return
  const c = o.c
  if (cl.clip === 'poly' && cl.poly?.length) {
    // 倒圆角的多边形格（roundPoly）和 split.ts 画格子用同一个形状
    const rp = cl.roundPoly ? cellRad(o, i) : 0
    if (rp >= 0.5 && cl.poly.length >= 3) {
      roundedPolySub(c, cl.poly, rp)
      return
    }
    cl.poly.forEach(([px, py], j) => (j ? c.lineTo(px, py) : c.moveTo(px, py)))
    c.closePath()
    return
  }
  const pad = cl.mat === 'polaroid' ? Math.min(cl.w, cl.h) * (cl.matPad ?? 0.06) : cl.mat === 'card' ? 6 : 0
  const extra = cl.mat === 'polaroid' ? pad * (cl.matFoot ?? 1.6) : pad
  const rad = cellRad(o, i)
  c.save()
  c.translate(cl.x + cl.w / 2, cl.y + cl.h / 2)
  c.rotate(((cl.rotate ?? 0) * Math.PI) / 180)
  if (cl.clip === 'circle') {
    c.moveTo(cl.w / 2, 0)
    c.ellipse(0, 0, cl.w / 2, cl.h / 2, 0, 0, Math.PI * 2)
  } else if (cl.clip === 'capsule') rrSub(c, -cl.w / 2, -cl.h / 2, cl.w, cl.h, Math.min(cl.w, cl.h) / 2)
  else rrSub(c, -cl.w / 2 - pad, -cl.h / 2 - pad, cl.w + pad * 2, cl.h + pad + extra, rad + pad)
  c.restore()
}

/** 整屏压暗，但把 holes 这几格挖出来（口播格当背景压暗、上面的产品图 / 小格保持原亮度） */
export function dimHole(o: O, a: number, holes: number[], col = '0,0,0'): void {
  if (a <= 0) return
  const c = o.c
  c.save()
  c.beginPath()
  c.rect(0, 0, o.w, o.h)
  holes.forEach((i) => cellSub(o, i))
  c.fillStyle = `rgba(${col},${a})`
  c.fill('evenodd')
  c.restore()
}

/** 多边形色块挖洞（斜边色带压在口播格上，上面的拍立得 / 小格露出来）：pts 像素点，holes 这几格挖空 */
export function polyHole(o: O, pts: Array<[number, number]>, col: string, holes: number[], k = 1): void {
  if (k <= 0 || pts.length < 3) return
  const c = o.c
  c.save()
  c.globalAlpha *= Math.min(1, k * 1.5)
  // 逐格「整屏减这一格」clip 取交集（同 scrim）：几格互相压着也挖得干净
  for (const i of holes) {
    c.beginPath()
    c.rect(-1, -1, o.w + 2, o.h + 2)
    cellSub(o, i)
    c.clip('evenodd')
  }
  c.beginPath()
  pts.forEach(([x, y], j) => (j ? c.lineTo(x, y) : c.moveTo(x, y)))
  c.closePath()
  c.fillStyle = col
  c.fill()
  c.restore()
}

/**
 * 竖版参考格放进矮画面：参考格宽 100 单位、高 refH 单位；画面高不到 refH 单位（方屏 / 横屏）时把 u 整体收小，
 * 按单位排的一组件（标题块、列表、贴底的结语）在矮画面里不会挤出去、互相压住。9:16 不变
 */
export function fitG(o: O, g: G, refH: number): G {
  const k = Math.min(1, o.h / Math.max(1e-6, g.u) / Math.max(1, refH))
  return k >= 1 ? g : { ...g, u: g.u * k }
}

/** 卡片挖洞：像素框 (x,y,w,h) 的圆角卡，把 holes 这几格的位置挖空（图在左、字在右的图文卡压在口播格上） */
export function holeCard(o: O, g: G, x: number, y: number, w: number, h: number, r: number, col: string, holes: number[], k = 1, lift = true): void {
  if (k <= 0) return
  const c = o.c
  c.save()
  c.globalAlpha *= Math.min(1, k * 1.5)
  c.beginPath()
  rrSub(c, x, y, w, h, r * g.u)
  holes.forEach((i) => cellSub(o, i))
  if (lift) {
    c.shadowColor = 'rgba(0,0,0,0.22)'
    c.shadowBlur = 1.8 * g.u
    c.shadowOffsetY = 0.5 * g.u
  }
  c.fillStyle = col
  c.fill('evenodd')
  c.restore()
}

// ═══════════════════════════════════════════════════════════════════
// 画面处理（装饰层里压在格子上）
// ═══════════════════════════════════════════════════════════════════

/** 第 i 格入场到哪了（0..1）：和 split.ts 逐格的 raw 同一套（序号 × 错开，inSec 秒走完），出场跟着 o.out 退 */
function cellIn(o: O, i: number): number {
  if (o.thumb) return 1
  const inSec = Math.max(0.05, numParam(o.p, 'inSec', 0.6))
  const stagger = numParam(o.p, 'stagger', 0.12)
  return Math.min(1, Math.max(0, (o.t - i * stagger) / inSec)) * o.out
}

/**
 * 压暗渐层（让字压得住画面）：从 y0 到 y1（画面高的比例），y0 处最浓。
 * holes：压在口播上、自己不该跟着变暗的小格（拍立得这类白边相片）——落位后从压暗里挖出来；
 * 还没落位 / 正在离场时洞里照常压暗，入场前不会先露出一块没压暗的格子形状。
 */
export function scrim(o: O, y0: number, y1: number, a = 0.55, col = '0,0,0', holes: number[] = []): void {
  const c = o.c
  const Y0 = y0 * o.h
  const Y1 = y1 * o.h
  const g = c.createLinearGradient(0, Y0, 0, Y1)
  g.addColorStop(0, `rgba(${col},${a})`)
  g.addColorStop(1, `rgba(${col},0)`)
  const fill = (): void => {
    c.fillStyle = g
    c.fillRect(0, Math.min(Y0, Y1), o.w, Math.abs(Y1 - Y0))
  }
  c.save()
  // 逐格「整屏减这一格」clip 取交集 = 挖掉所有格子的并集（格子互相压着也不会负负得正）
  for (const i of holes) {
    c.beginPath()
    c.rect(0, 0, o.w, o.h)
    cellSub(o, i)
    c.clip('evenodd')
  }
  fill()
  c.restore()
  for (const i of holes) {
    const k = 1 - cellIn(o, i)
    if (k <= 0.002) continue
    c.save()
    c.beginPath()
    cellSub(o, i)
    c.clip()
    c.globalAlpha *= k
    fill()
    c.restore()
  }
}

/** 横向压暗渐层：从 x0 到 x1（画面宽的比例），x0 处最浓（左侧 / 右侧放列表时托底） */
export function scrimX(o: O, x0: number, x1: number, a = 0.5, col = '0,0,0'): void {
  const c = o.c
  const g = c.createLinearGradient(x0 * o.w, 0, x1 * o.w, 0)
  g.addColorStop(0, `rgba(${col},${a})`)
  g.addColorStop(1, `rgba(${col},0)`)
  c.save()
  c.fillStyle = g
  c.fillRect(Math.min(x0, x1) * o.w, 0, Math.abs(x1 - x0) * o.w, o.h)
  c.restore()
}

/** 整屏压暗 */
export function dim(o: O, a = 0.3, col = '0,0,0'): void {
  o.c.save()
  o.c.fillStyle = `rgba(${col},${a})`
  o.c.fillRect(0, 0, o.w, o.h)
  o.c.restore()
}

/** 内缩细白框（整屏照片外面那圈细线） */
export function innerFrame(o: O, g: G, inset = 2.6, col = 'rgba(255,255,255,0.85)', lw = 0.28, r = 2.4, k = 1): void {
  if (k <= 0) return
  const c = o.c
  const m = inset * o.u
  c.save()
  c.globalAlpha *= Math.min(1, k * 1.5)
  c.beginPath()
  rrSub(c, m, m, o.w - m * 2, o.h - m * 2, r * o.u)
  c.strokeStyle = col
  c.lineWidth = Math.max(1, lw * g.u)
  c.stroke()
  c.restore()
}

/** 第 i 格描白边（像相片白边，宽 lw 单位） */
export function photoEdge(o: O, g: G, idx: number[], lw = 0.9, col = '#FFFFFF', k = 1): void {
  if (k <= 0) return
  const c = o.c
  for (const i of idx) {
    const cl = o.cells[i]
    if (!cl) continue
    c.save()
    c.translate(cl.x + cl.w / 2, cl.y + cl.h / 2)
    c.rotate(((cl.rotate ?? 0) * Math.PI) / 180)
    c.globalAlpha *= Math.min(1, k * 1.5)
    const r = cellRad(o, i)
    c.beginPath()
    if (cl.clip === 'circle') c.ellipse(0, 0, cl.w / 2, cl.h / 2, 0, 0, Math.PI * 2)
    else rrSub(c, -cl.w / 2, -cl.h / 2, cl.w, cl.h, r)
    c.strokeStyle = col
    c.lineWidth = Math.max(1, lw * g.u)
    c.stroke()
    c.restore()
  }
}
