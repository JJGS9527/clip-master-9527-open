/**
 * 细节展示口播（fx-split-detail-show）的画法。几何和方案格式见 detailShowLayout.ts，题材模板见 detailShowLooks.ts；
 * 预览和导出走同一条路（分屏合成：效果条下面的口播片段和素材片段是 sources）。
 *
 * 一帧的画法（从下往上）：
 * 1. 主题底（渐变 + 样式会动的装饰 / 主画面虚化 / 压暗）—— 只在露出来的时候画（主画面让位、变成遮罩、有拼底）；
 * 2. 拼底的素材（主画面遮罩 + 素材拼在底层的编排）；
 * 3. 主画面：整屏 / 平移让位 / 遮罩窗口（四角椭圆半径的圆角形，整屏 ↔ 圆 ↔ 拱门连续变形，窗口带投影和描边）；
 *    穿搭展示的组可以在大窗里放全身素材（方案里的 bm）；
 * 4. 推进来 / 让出来的那一块铺主题底（压在主画面被推走的那一侧上），交界处一道柔和的阴影；
 * 5. 指示线（侧边小窗连到对应部位）；
 * 6. 素材小窗：形状遮罩（矩形 / 圆角 / 圆 / 椭圆 / 胶囊 / 拱门 / 六边形 / 爱心）+ 边框（跟样式 / 拍立得 / 贴纸 / 胶片）+ 标签；
 * 7. 样式的整体叠层（暗角 / 颗粒…）。
 *
 * 没有方案（效果面板缩略图、手动加的效果条）时按模板的演示内容轮着演示几种编排；效果条上「演示编排」选了某个就固定成它。
 * 窗口边框 / 投影的画法和运动口播同一套写法，单独放一份：两边各改各的，互不牵连。
 */
import { fontString } from './fontKit'
import { boolParam, numParam, strParam, type MotionValues } from './motionParams'
import type { SplitBox, SplitPaintSource } from './split'
import {
  DS_ARRS,
  DS_DETAIL_ARRS,
  DS_OUTFIT_ARRS,
  decodeDetailShowPlan,
  dsArr,
  dsCoverBox,
  dsDefaultFace,
  dsFrameAt,
  dsPersonBox,
  type DsArr,
  type DsBoard,
  type DsBox,
  type DsGeom,
  type DsGroup,
  type DsHostView,
  type DsItem,
  type DsPanel,
  type DsPlan,
  type DsRect,
  type DsWinState
} from './detailShowLayout'
import { DS_TEMPLATES, dsTemplate, type DsTemplate } from './detailShowLooks'
import { motionLook, type MtChip, type MtDeco, type MtFrame as MtFrameKind, type MtLook, type MtOverlay, type MtShadow, type MtTheme, type MtTone } from './motionTalkLooks'
import { applyTone, paintDeco, paintOverlays, withAlpha } from './motionTalkDeco'
import { MOTION_TALK_THEMES } from './splitMotionTalk'

type Ctx = CanvasRenderingContext2D

export const DETAIL_SHOW_BG_OPTIONS: Array<[string, string]> = [
  ['theme', '主题色渐变 + 样式装饰'],
  ['blur', '主画面虚化铺底'],
  ['dim', '主画面压暗铺底']
]
export const DETAIL_SHOW_BORDER_OPTIONS: Array<[string, string]> = [
  ['white', '白色'],
  ['accent', '强调色'],
  ['ink', '主题字色']
]
export const DETAIL_SHOW_ARR_OPTIONS: Array<[string, string]> = [
  ['auto', '轮播演示（没有方案时）'],
  ...DS_DETAIL_ARRS.map((a): [string, string] => [a.id, `D${a.no}. ${a.name}`]),
  ...DS_OUTFIT_ARRS.map((a): [string, string] => [a.id, `O${a.no}. ${a.name}`])
]

// ── 样式 ─────────────────────────────────────────────────────────────

type St = {
  S: number
  th: MtTheme
  look: MtLook | null
  tpl: DsTemplate | null
  font: string
  deco: MtDeco
  decor: number
  frame: MtFrameKind
  shadowKind: MtShadow
  chip: MtChip
  overlay: readonly MtOverlay[]
  tone: MtTone
  bg: 'theme' | 'blur' | 'dim'
  labels: boolean
  sizeK: number
  border: number
  borderColor: string
  shadow: number
  roundK: number
  trans: number
  float: boolean
  zoom: number
  push: boolean
  lines: boolean
}

const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v))
const clamp01 = (v: number): number => clamp(v, 0, 1)
const pickKey = <T extends string>(v: string, list: Array<[string, string]>, fallback: T): T => (list.some(([k]) => k === v) ? (v as T) : fallback)

/** 参数怎么定：效果条上明确选了的 > 样式（look）> 模板（template）> 默认 */
function styleOf(values: MotionValues, W: number, H: number): St {
  const tpl = dsTemplate(strParam(values, 'template', '')) ?? null
  const lookKey = strParam(values, 'look', 'auto')
  const look = (lookKey === 'classic' ? null : motionLook(lookKey === 'auto' ? tpl?.look : lookKey)) ?? null
  const themeKey = strParam(values, 'theme', 'auto')
  // 模板自带的配色（农业 / 探店这种样式表里没有的）只在跟随模板的样式时生效；单独换了样式就用样式的
  const th = (MOTION_TALK_THEMES[themeKey] ?? (lookKey === 'auto' ? tpl?.th : undefined) ?? look?.th ?? MOTION_TALK_THEMES.cream) as MtTheme
  const auto = (key: string): string => {
    const v = strParam(values, key, 'auto')
    return v === 'auto' ? '' : v
  }
  return {
    S: Math.max(1, Math.min(W, H)),
    th,
    look,
    tpl,
    font: look?.font ?? 'sans',
    deco: (lookKey === 'auto' ? tpl?.deco : undefined) ?? look?.deco ?? 'none',
    decor: clamp(numParam(values, 'decor', 1), 0, 1),
    frame: look?.frame ?? 'solid',
    shadowKind: look?.shadow ?? 'soft',
    chip: look?.chip ?? 'pill',
    overlay: boolParam(values, 'filmFx', true) ? look?.overlay ?? [] : [],
    tone: boolParam(values, 'tone', true) ? look?.tone ?? 'none' : 'none',
    bg: pickKey(auto('bg') || tpl?.bg || 'theme', DETAIL_SHOW_BG_OPTIONS, 'theme'),
    labels: boolParam(values, 'labels', true),
    sizeK: clamp(numParam(values, 'size', 1), 0.6, 1.5),
    border: clamp(numParam(values, 'border', 0.6), 0, 1),
    borderColor: auto('borderColor'),
    shadow: clamp(numParam(values, 'shadow', 0.6), 0, 1),
    roundK: clamp(numParam(values, 'round', 1), 0, 2.5) * (look?.round ?? 1),
    trans: clamp(numParam(values, 'trans', 0.5), 0.2, 1.2),
    float: boolParam(values, 'float', true),
    zoom: clamp(numParam(values, 'zoom', 1), 0.5, 3),
    push: boolParam(values, 'push', true),
    lines: boolParam(values, 'lines', true)
  }
}

// ── 路径 ─────────────────────────────────────────────────────────────

function rrPath(ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2))
  ctx.beginPath()
  ctx.moveTo(x + rr, y)
  ctx.arcTo(x + w, y, x + w, y + h, rr)
  ctx.arcTo(x + w, y + h, x, y + h, rr)
  ctx.arcTo(x, y + h, x, y, rr)
  ctx.arcTo(x, y, x + w, y, rr)
  ctx.closePath()
}

/** 形状路径：四角椭圆半径（矩形 / 圆角 / 圆 / 椭圆 / 胶囊 / 拱门）、六边形、爱心 */
function geomPath(ctx: Ctx, g: DsGeom): void {
  if (g.shape === 'hex') {
    const r = Math.min(g.w, g.h) / 2
    const cx = g.x + g.w / 2
    const cy = g.y + g.h / 2
    ctx.beginPath()
    for (let k = 0; k < 6; k += 1) {
      const a = ((-90 + 60 * k) * Math.PI) / 180
      const px = cx + r * Math.cos(a)
      const py = cy + r * Math.sin(a)
      if (k === 0) ctx.moveTo(px, py)
      else ctx.lineTo(px, py)
    }
    ctx.closePath()
    return
  }
  if (g.shape === 'heart') {
    const s = Math.min(g.w, g.h)
    const x = g.x + (g.w - s) / 2
    const y = g.y + (g.h - s) / 2
    ctx.beginPath()
    ctx.moveTo(x + s * 0.5, y + s * 0.96)
    ctx.bezierCurveTo(x + s * 0.12, y + s * 0.7, x - s * 0.04, y + s * 0.38, x + s * 0.12, y + s * 0.16)
    ctx.bezierCurveTo(x + s * 0.27, y - s * 0.03, x + s * 0.47, y + s * 0.04, x + s * 0.5, y + s * 0.22)
    ctx.bezierCurveTo(x + s * 0.53, y + s * 0.04, x + s * 0.73, y - s * 0.03, x + s * 0.88, y + s * 0.16)
    ctx.bezierCurveTo(x + s * 1.04, y + s * 0.38, x + s * 0.88, y + s * 0.7, x + s * 0.5, y + s * 0.96)
    ctx.closePath()
    return
  }
  const cr = (i: number): { rx: number; ry: number } => ({ rx: clamp(g.r[i].rx, 0, g.w / 2), ry: clamp(g.r[i].ry, 0, g.h / 2) })
  const tl = cr(0)
  const tr = cr(1)
  const br = cr(2)
  const bl = cr(3)
  ctx.beginPath()
  ctx.moveTo(g.x + tl.rx, g.y)
  ctx.lineTo(g.x + g.w - tr.rx, g.y)
  if (tr.rx > 0 && tr.ry > 0) ctx.ellipse(g.x + g.w - tr.rx, g.y + tr.ry, tr.rx, tr.ry, 0, -Math.PI / 2, 0)
  ctx.lineTo(g.x + g.w, g.y + g.h - br.ry)
  if (br.rx > 0 && br.ry > 0) ctx.ellipse(g.x + g.w - br.rx, g.y + g.h - br.ry, br.rx, br.ry, 0, 0, Math.PI / 2)
  ctx.lineTo(g.x + bl.rx, g.y + g.h)
  if (bl.rx > 0 && bl.ry > 0) ctx.ellipse(g.x + bl.rx, g.y + g.h - bl.ry, bl.rx, bl.ry, 0, Math.PI / 2, Math.PI)
  ctx.lineTo(g.x, g.y + tl.ry)
  if (tl.rx > 0 && tl.ry > 0) ctx.ellipse(g.x + tl.rx, g.y + tl.ry, tl.rx, tl.ry, 0, Math.PI, Math.PI * 1.5)
  ctx.closePath()
}

/** 形状往外扩 d（四角半径跟着扩；六边形 / 爱心按外框扩） */
function growGeom(g: DsGeom, d: number, bottom = 0): DsGeom {
  const c = (k: { rx: number; ry: number }): { rx: number; ry: number } => (k.rx > 0 && k.ry > 0 ? { rx: k.rx + d, ry: k.ry + d } : { rx: 0, ry: 0 })
  return { ...g, x: g.x - d, y: g.y - d, w: g.w + 2 * d, h: g.h + 2 * d + bottom, r: [c(g.r[0]), c(g.r[1]), c(g.r[2]), c(g.r[3])] }
}

const rectGeom = (r: DsRect, radius: number): DsGeom => {
  const c = { rx: radius, ry: radius }
  return { ...r, r: [c, c, c, c], shape: radius > 0 ? 'round' : 'rect' }
}

function makeCanvas(w: number, h: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(w))
  c.height = Math.max(1, Math.round(h))
  return c
}

// ── 边框 / 投影（跟着样式；和运动口播同一套写法） ─────────────────────────

const frameColor = (st: St, fallback: string): string =>
  st.borderColor === 'accent' ? st.th.accent : st.borderColor === 'ink' ? st.th.ink : st.borderColor === 'white' ? '#ffffff' : fallback

function shadowUnder(ctx: Ctx, g: DsGeom, st: St, a: number, back: string): void {
  if (a <= 0.01) return
  const S = st.S
  ctx.save()
  if (st.shadowKind === 'hard') {
    ctx.globalAlpha *= a
    ctx.translate(S * 0.012, S * 0.012)
    geomPath(ctx, g)
    ctx.fillStyle = st.th.alt ?? st.th.ink
    ctx.fill()
  } else if (st.shadowKind === 'glow') {
    ctx.shadowColor = withAlpha(st.th.accent, 0.8 * a)
    ctx.shadowBlur = S * 0.05
    geomPath(ctx, g)
    ctx.fillStyle = back
    ctx.fill()
  } else if (st.shadowKind === 'soft' && st.shadow > 0) {
    ctx.shadowColor = `rgba(0,0,0,${((0.16 + 0.3 * st.shadow) * a).toFixed(3)})`
    ctx.shadowBlur = S * 0.035
    ctx.shadowOffsetY = S * 0.01
    geomPath(ctx, g)
    ctx.fillStyle = back
    ctx.fill()
  }
  ctx.restore()
}

function strokeOver(ctx: Ctx, g: DsGeom, st: St, a: number, kind: MtFrameKind): void {
  if (st.border <= 0 || a <= 0.01) return
  const S = st.S
  const b = st.border
  const accent = st.th.accent
  ctx.save()
  ctx.globalAlpha *= a
  ctx.lineJoin = 'round'
  switch (kind) {
    case 'solid':
    case 'sticker':
      geomPath(ctx, g)
      ctx.lineWidth = Math.max(1.5, S * 0.007 * b)
      ctx.strokeStyle = frameColor(st, '#ffffff')
      ctx.stroke()
      break
    case 'thin':
      geomPath(ctx, g)
      ctx.lineWidth = Math.max(1.2, S * 0.003 * b)
      ctx.strokeStyle = frameColor(st, accent)
      ctx.stroke()
      break
    case 'double':
      geomPath(ctx, g)
      ctx.lineWidth = Math.max(1, S * 0.0026 * b)
      ctx.strokeStyle = frameColor(st, accent)
      ctx.stroke()
      geomPath(ctx, growGeom(g, S * 0.01))
      ctx.lineWidth = Math.max(1, S * 0.002 * b)
      ctx.stroke()
      break
    case 'dashed':
      geomPath(ctx, growGeom(g, S * 0.008))
      ctx.setLineDash([S * 0.018, S * 0.012])
      ctx.lineCap = 'round'
      ctx.lineWidth = Math.max(1.5, S * 0.005 * b)
      ctx.strokeStyle = frameColor(st, accent)
      ctx.stroke()
      break
    case 'glow':
      ctx.shadowColor = accent
      ctx.shadowBlur = S * 0.03
      geomPath(ctx, g)
      ctx.lineWidth = Math.max(1.5, S * 0.005 * b)
      ctx.strokeStyle = frameColor(st, accent)
      ctx.stroke()
      ctx.stroke()
      break
    case 'brackets': {
      geomPath(ctx, g)
      ctx.lineWidth = Math.max(1, S * 0.002)
      ctx.strokeStyle = withAlpha(frameColor(st, accent), 0.4)
      ctx.stroke()
      const o = growGeom(g, S * 0.012)
      const L = Math.min(o.w, o.h) * 0.16
      ctx.lineWidth = Math.max(2, S * 0.005 * b)
      ctx.strokeStyle = frameColor(st, accent)
      ctx.lineCap = 'square'
      ctx.beginPath()
      const cs: Array<[number, number, number, number]> = [
        [o.x, o.y, 1, 1],
        [o.x + o.w, o.y, -1, 1],
        [o.x + o.w, o.y + o.h, -1, -1],
        [o.x, o.y + o.h, 1, -1]
      ]
      for (const [x, y, sx, sy] of cs) {
        ctx.moveTo(x + sx * L, y)
        ctx.lineTo(x, y)
        ctx.lineTo(x, y + sy * L)
      }
      ctx.stroke()
      break
    }
    case 'comic':
      geomPath(ctx, g)
      ctx.lineWidth = Math.max(2, S * 0.006)
      ctx.strokeStyle = st.th.ink
      ctx.stroke()
      break
    default:
      break
  }
  ctx.restore()
}

// ── 底 ───────────────────────────────────────────────────────────────

const bgCache = new Map<string, HTMLCanvasElement>()
let blurCanvas: HTMLCanvasElement | null = null

function themeBackground(W: number, H: number, th: MtTheme): HTMLCanvasElement | null {
  const key = `${W}x${H}|${th.name}|${th.bg}|${th.bg2}`
  const hit = bgCache.get(key)
  if (hit) return hit
  const c = makeCanvas(W, H)
  const ctx = c?.getContext('2d')
  if (!c || !ctx) return null
  const g = ctx.createLinearGradient(0, 0, W * 0.4, H)
  g.addColorStop(0, th.bg)
  g.addColorStop(1, th.bg2)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)
  const S = Math.min(W, H)
  const vg = ctx.createRadialGradient(W / 2, H * 0.45, S * 0.2, W / 2, H / 2, Math.hypot(W, H) * 0.62)
  vg.addColorStop(0, 'rgba(0,0,0,0)')
  vg.addColorStop(1, th.dark ? 'rgba(0,0,0,0.36)' : 'rgba(60,40,20,0.09)')
  ctx.fillStyle = vg
  ctx.fillRect(0, 0, W, H)
  if (bgCache.size > 8) bgCache.clear()
  bgCache.set(key, c)
  return c
}

function mediaBox(srcW: number, srcH: number, r: DsRect, fit: 'cover' | 'contain', push = 1): SplitBox {
  const sw = Math.max(1, srcW)
  const sh = Math.max(1, srcH)
  const k = (fit === 'contain' ? Math.min(r.w / sw, r.h / sh) : Math.max(r.w / sw, r.h / sh)) * push
  const w = sw * k
  const h = sh * k
  return { x: r.x + (r.w - w) / 2, y: r.y + (r.h - h) / 2, w, h }
}

/** 底：主题渐变 + 样式装饰 / 主画面虚化 / 主画面压暗 */
function paintBackground(ctx: Ctx, W: number, H: number, st: St, host: SplitPaintSource | null, t: number): void {
  if (st.bg !== 'theme' && host) {
    const sw = Math.max(8, Math.round(W / 24))
    const sh = Math.max(8, Math.round(H / 24))
    if (st.bg === 'blur') {
      if (!blurCanvas) blurCanvas = makeCanvas(sw, sh)
      const bctx = blurCanvas?.getContext('2d')
      if (blurCanvas && bctx) {
        if (blurCanvas.width !== sw || blurCanvas.height !== sh) {
          blurCanvas.width = sw
          blurCanvas.height = sh
        }
        bctx.clearRect(0, 0, sw, sh)
        host.paint(bctx, mediaBox(host.srcW ?? W, host.srcH ?? H, { x: 0, y: 0, w: sw, h: sh }, 'cover', 1.15))
        ctx.save()
        ctx.imageSmoothingEnabled = true
        ctx.imageSmoothingQuality = 'high'
        ctx.drawImage(blurCanvas, 0, 0, W, H)
        ctx.fillStyle = 'rgba(0,0,0,0.3)'
        ctx.fillRect(0, 0, W, H)
        ctx.globalAlpha = 0.25
        ctx.fillStyle = st.th.bg
        ctx.fillRect(0, 0, W, H)
        ctx.restore()
        return
      }
    } else {
      ctx.save()
      host.paint(ctx, mediaBox(host.srcW ?? W, host.srcH ?? H, { x: 0, y: 0, w: W, h: H }, 'cover'))
      ctx.fillStyle = 'rgba(0,0,0,0.58)'
      ctx.fillRect(0, 0, W, H)
      ctx.restore()
      return
    }
  }
  const bg = themeBackground(W, H, st.th)
  if (bg) ctx.drawImage(bg, 0, 0)
  else {
    ctx.fillStyle = st.th.bg
    ctx.fillRect(0, 0, W, H)
  }
  paintDeco(ctx, W, H, st.deco, st.th, t, st.decor)
}

// ── 主画面 ───────────────────────────────────────────────────────────

/** 推进来 / 让出来的那一块：铺主题底（盖住主画面被推走的那一侧），交界处一道柔和的阴影 */
function drawPanel(ctx: Ctx, p: DsPanel, W: number, H: number, st: St, t: number): void {
  const r = p.rect
  if (r.w < 1 || r.h < 1) return
  ctx.save()
  ctx.beginPath()
  ctx.rect(r.x, r.y, r.w, r.h)
  ctx.clip()
  const bg = themeBackground(W, H, st.th)
  if (bg) ctx.drawImage(bg, 0, 0)
  else {
    ctx.fillStyle = st.th.bg
    ctx.fillRect(0, 0, W, H)
  }
  paintDeco(ctx, W, H, st.deco, st.th, t, st.decor * 0.8)
  ctx.restore()
  // 交界阴影画在主画面那一侧
  const d = st.S * 0.03
  const edge = p.edge
  const g =
    edge === 't'
      ? ctx.createLinearGradient(0, r.y + r.h, 0, r.y + r.h + d)
      : edge === 'b'
        ? ctx.createLinearGradient(0, r.y, 0, r.y - d)
        : edge === 'l'
          ? ctx.createLinearGradient(r.x + r.w, 0, r.x + r.w + d, 0)
          : ctx.createLinearGradient(r.x, 0, r.x - d, 0)
  g.addColorStop(0, 'rgba(0,0,0,0.28)')
  g.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.save()
  ctx.fillStyle = g
  if (edge === 't') ctx.fillRect(0, r.y + r.h, W, d)
  else if (edge === 'b') ctx.fillRect(0, r.y - d, W, d)
  else if (edge === 'l') ctx.fillRect(r.x + r.w, 0, d, H)
  else ctx.fillRect(r.x - d, 0, d, H)
  // 交界一道强调色细线
  ctx.fillStyle = withAlpha(st.th.accent, 0.85)
  const lw = Math.max(2, st.S * 0.004)
  if (edge === 't') ctx.fillRect(0, r.y + r.h - lw / 2, W, lw)
  else if (edge === 'b') ctx.fillRect(0, r.y - lw / 2, W, lw)
  else if (edge === 'l') ctx.fillRect(r.x + r.w - lw / 2, 0, lw, H)
  else ctx.fillRect(r.x - lw / 2, 0, lw, H)
  ctx.restore()
}

function drawHost(ctx: Ctx, v: DsHostView, src: SplitPaintSource | null, st: St, big: SplitPaintSource | null, bigA: number): void {
  const g = v.clip
  const framed = clamp01(v.framed)
  if (framed > 0.01) shadowUnder(ctx, g, st, framed, st.th.hostBack)
  ctx.save()
  geomPath(ctx, g)
  ctx.clip()
  if (framed > 0.01) {
    ctx.fillStyle = st.th.hostBack
    ctx.fillRect(g.x, g.y, g.w, g.h)
  }
  if (src) {
    ctx.save()
    ctx.globalAlpha *= src.opacity
    src.paint(ctx, v.img)
    ctx.restore()
  }
  // 穿搭展示：大窗里放全身素材（随主画面变成窗口淡进来）
  if (big && bigA > 0.01) {
    ctx.save()
    ctx.globalAlpha *= big.opacity * bigA
    const sw = big.srcW ?? g.w
    const sh = big.srcH ?? g.h
    big.paint(ctx, dsPersonBox(sw, sh, g, big.face ?? dsDefaultFace(sw, sh), 'body', false, 1))
    ctx.restore()
  }
  applyTone(ctx, g, st.tone)
  ctx.restore()
  if (framed > 0.01) strokeOver(ctx, g, st, framed, st.frame === 'polaroid' || st.frame === 'sticker' ? 'solid' : st.frame)
}

// ── 小窗 ─────────────────────────────────────────────────────────────

function mediaOf(item: DsItem | undefined, sources: SplitPaintSource[]): SplitPaintSource | null {
  if (!item?.m) return null
  const ids = [item.m, ...(item.mx ?? [])]
  return sources.find((s) => Boolean(s.clipId) && ids.includes(s.clipId as string)) ?? null
}

function placeholderIn(ctx: Ctx, r: DsRect, st: St): void {
  ctx.fillStyle = st.th.box
  ctx.fillRect(r.x, r.y, r.w, r.h)
  ctx.fillStyle = withAlpha(st.th.muted, 0.6)
  ctx.font = fontString({ family: 'sans', size: Math.max(10, Math.min(r.w, r.h) * 0.14), weight: 700 })
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('素材', r.x + r.w / 2, r.y + r.h / 2)
}

/** 素材铺进框（调用方已经 clip）：cover 慢慢推近；contain 不裁，空的地方铺主题卡片色 */
function paintMediaIn(ctx: Ctx, r: DsRect, src: SplitPaintSource | null, item: DsItem | undefined, st: St, age: number): void {
  if (!src) {
    placeholderIn(ctx, r, st)
    return
  }
  const fit = item?.fit ?? 'cover'
  if (fit === 'contain') {
    ctx.fillStyle = st.th.card
    ctx.fillRect(r.x, r.y, r.w, r.h)
  }
  const kb = st.push && fit === 'cover' ? 1 + 0.05 * clamp01(age / 6) : 1
  ctx.save()
  ctx.globalAlpha *= src.opacity
  src.paint(ctx, mediaBox(src.srcW ?? r.w, src.srcH ?? r.h, r, fit, kb))
  ctx.restore()
  applyTone(ctx, r, st.tone)
}

function fitFont(ctx: Ctx, text: string, family: string, weight: number, maxW: number, size: number, min: number): number {
  let s = size
  for (let i = 0; i < 8; i += 1) {
    ctx.font = fontString({ family, size: s, weight })
    if (ctx.measureText(text).width <= maxW || s <= min) break
    s = Math.max(min, s * 0.88)
  }
  return s
}

/** 标签胶囊（压在小窗下沿正中）：细节词 + 价格 / 色号（强调色） */
function drawBadge(ctx: Ctx, cx: number, by: number, maxW: number, lb: string, note: string, st: St): void {
  const S = st.S
  const text = lb.trim()
  const extra = note.trim()
  if (!text && !extra) return
  const size0 = S * 0.03
  const size = fitFont(ctx, extra ? `${text}  ${extra}` : text, st.font, 800, maxW * 1.25 - S * 0.04, size0, S * 0.018)
  ctx.font = fontString({ family: st.font, size, weight: 800 })
  const w1 = text ? ctx.measureText(text).width : 0
  ctx.font = fontString({ family: 'sans', size: size * 0.92, weight: 900 })
  const w2 = extra ? ctx.measureText(extra).width : 0
  const padX = size * 0.7
  const sep = text && extra ? size * 0.45 : 0
  const w = w1 + w2 + sep + padX * 2
  const h = size * 1.7
  const x = cx - w / 2
  const y = by - h * 0.55
  ctx.save()
  ctx.shadowColor = 'rgba(0,0,0,0.22)'
  ctx.shadowBlur = S * 0.012
  ctx.shadowOffsetY = S * 0.004
  rrPath(ctx, x, y, w, h, st.chip === 'tag' ? h * 0.18 : h / 2)
  ctx.fillStyle = st.chip === 'outline' ? st.th.card : st.th.accent
  ctx.fill()
  ctx.restore()
  if (st.chip === 'outline' || st.chip === 'sticker') {
    ctx.save()
    rrPath(ctx, x, y, w, h, h / 2)
    ctx.lineWidth = Math.max(1.5, S * 0.0035)
    ctx.strokeStyle = st.chip === 'sticker' ? '#ffffff' : st.th.accent
    ctx.stroke()
    ctx.restore()
  }
  const ink = st.chip === 'outline' ? st.th.ink : st.th.onAccent ?? '#ffffff'
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'left'
  let tx = x + padX
  if (text) {
    ctx.font = fontString({ family: st.font, size, weight: 800 })
    ctx.fillStyle = ink
    ctx.fillText(text, tx, y + h / 2 + size * 0.04)
    tx += w1 + sep
  }
  if (extra) {
    ctx.font = fontString({ family: 'sans', size: size * 0.92, weight: 900 })
    ctx.fillStyle = st.chip === 'outline' ? st.th.accent : st.th.dark ? '#141418' : '#fff6c9'
    ctx.fillText(extra, tx, y + h / 2 + size * 0.04)
  }
}

/** 卡片标签（小窗下面一截写字：拍立得 / 价签）：名字一行，价格 / 色号一行 */
function drawCardText(ctx: Ctx, r: DsRect, lb: string, note: string, st: St, ink: string, hand: boolean): void {
  const S = st.S
  const text = lb.trim()
  const extra = note.trim()
  if (!text && !extra) return
  const two = Boolean(text && extra)
  const size0 = Math.min(r.h * (two ? 0.4 : 0.56), S * 0.034)
  const family = hand ? 'marker' : st.font
  ctx.save()
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  if (text) {
    const size = fitFont(ctx, text, family, 800, r.w * 0.9, size0, S * 0.016)
    ctx.font = fontString({ family, size, weight: 800 })
    ctx.fillStyle = ink
    ctx.fillText(text, r.x + r.w / 2, r.y + r.h * (two ? 0.34 : 0.52))
  }
  if (extra) {
    const size = fitFont(ctx, extra, 'sans', 900, r.w * 0.9, size0 * 0.95, S * 0.016)
    ctx.font = fontString({ family: 'sans', size, weight: 900 })
    ctx.fillStyle = st.th.accent
    ctx.fillText(extra, r.x + r.w / 2, r.y + r.h * (two ? 0.74 : 0.52))
  }
  ctx.restore()
}

/** 胶片框：深色底 + 上下两排齿孔，画面在中间 */
function drawFilm(ctx: Ctx, g: DsGeom, src: SplitPaintSource | null, item: DsItem | undefined, st: St, age: number): void {
  const band = g.h * 0.13
  ctx.fillStyle = '#141414'
  ctx.fillRect(g.x, g.y, g.w, g.h)
  ctx.fillStyle = 'rgba(255,255,255,0.82)'
  const holeW = band * 0.42
  const holeH = band * 0.46
  const n = Math.max(3, Math.floor(g.w / (holeW * 2.2)))
  for (let k = 0; k < n; k += 1) {
    const x = g.x + ((k + 0.5) * g.w) / n - holeW / 2
    rrPath(ctx, x, g.y + (band - holeH) / 2, holeW, holeH, holeW * 0.25)
    ctx.fill()
    rrPath(ctx, x, g.y + g.h - band + (band - holeH) / 2, holeW, holeH, holeW * 0.25)
    ctx.fill()
  }
  const r: DsRect = { x: g.x + band * 0.25, y: g.y + band, w: g.w - band * 0.5, h: g.h - band * 2 }
  ctx.save()
  ctx.beginPath()
  ctx.rect(r.x, r.y, r.w, r.h)
  ctx.clip()
  paintMediaIn(ctx, r, src, item, st, age)
  ctx.restore()
}

function drawWin(ctx: Ctx, w: DsWinState, plan: DsPlan, sources: SplitPaintSource[], st: St): void {
  const item = plan.it[w.item]
  const src = mediaOf(item, sources)
  const g = w.geom
  const S = st.S
  const cx = g.x + g.w / 2
  const cy = g.y + g.h / 2
  ctx.save()
  ctx.globalAlpha *= clamp01(w.alpha)
  ctx.translate(cx + w.dx, cy + w.dy + w.bob)
  if (w.rot) ctx.rotate((w.rot * Math.PI) / 180)
  ctx.scale(w.scale * w.flip, w.scale)
  ctx.translate(-cx, -cy)
  if (w.iris < 0.999) {
    ctx.beginPath()
    ctx.arc(cx, cy, (Math.hypot(g.w, g.h) / 2) * Math.max(0.001, w.iris), 0, Math.PI * 2)
    ctx.clip()
  }
  const lb = st.labels ? item?.lb ?? '' : ''
  const note = st.labels ? item?.n ?? '' : ''
  const kind = w.frame === 'look' ? (st.frame === 'polaroid' ? 'polaroid' : st.frame === 'sticker' ? 'sticker' : 'look') : w.frame
  const squareish = g.shape === 'circle' || g.shape === 'hex' || g.shape === 'heart' || g.shape === 'oval'
  if (w.tile) {
    // 拼底：铺满这一格，标签压在左下角
    ctx.save()
    ctx.beginPath()
    ctx.rect(g.x, g.y, g.w, g.h)
    ctx.clip()
    paintMediaIn(ctx, g, src, item, st, w.age)
    ctx.restore()
    if (lb || note) drawBadge(ctx, g.x + Math.min(g.w * 0.5, S * 0.16), g.y + g.h - S * 0.05, g.w * 0.8, lb, note, st)
    ctx.restore()
    return
  }
  if (kind === 'polaroid') {
    // 拍立得：整个外框是白卡，画面在里面，下边宽、写细节词
    const pad = Math.min(g.w, g.h) * 0.055
    const foot = w.label === 'card' && (lb || note) ? g.h * 0.2 : pad * 2.4
    shadowUnder(ctx, rectGeom(g, S * 0.004), { ...st, shadowKind: 'soft', shadow: Math.max(0.5, st.shadow) }, 1, '#fbf7ef')
    ctx.fillStyle = '#fbf7ef'
    ctx.fillRect(g.x, g.y, g.w, g.h)
    const r: DsRect = { x: g.x + pad, y: g.y + pad, w: g.w - pad * 2, h: g.h - pad - foot }
    ctx.save()
    ctx.beginPath()
    ctx.rect(r.x, r.y, r.w, r.h)
    ctx.clip()
    paintMediaIn(ctx, r, src, item, st, w.age)
    ctx.restore()
    if (w.label === 'card') drawCardText(ctx, { x: g.x, y: r.y + r.h, w: g.w, h: foot }, lb, note, st, '#3a2f28', true)
    else if (lb || note) drawBadge(ctx, cx, g.y + g.h, g.w, lb, note, st)
    ctx.restore()
    return
  }
  if (kind === 'film') {
    shadowUnder(ctx, rectGeom(g, 0), { ...st, shadowKind: 'soft' }, 1, '#141414')
    drawFilm(ctx, g, src, item, st, w.age)
    if (lb || note) drawBadge(ctx, cx, g.y + g.h, g.w, lb, note, st)
    ctx.restore()
    return
  }
  // 价签卡：图在上，下面一截卡片写名字和价格（圆 / 六边形 / 爱心没有卡片位，改成胶囊标签）
  const card = w.label === 'card' && !squareish && (lb || note)
  const cardH = card ? g.h * 0.24 : 0
  const outer = g
  const sticker = kind === 'sticker'
  if (sticker) {
    const o = growGeom(outer, S * 0.012 * Math.max(0.4, st.border + 0.3))
    shadowUnder(ctx, o, { ...st, shadowKind: st.shadowKind === 'none' ? 'soft' : st.shadowKind }, 1, '#ffffff')
    ctx.save()
    geomPath(ctx, o)
    ctx.fillStyle = '#ffffff'
    ctx.fill()
    ctx.restore()
  } else {
    shadowUnder(ctx, outer, st, 1, st.th.box)
  }
  ctx.save()
  geomPath(ctx, outer)
  ctx.clip()
  const imgR: DsRect = { x: outer.x, y: outer.y, w: outer.w, h: outer.h - cardH }
  ctx.save()
  ctx.beginPath()
  ctx.rect(imgR.x, imgR.y, imgR.w, imgR.h)
  ctx.clip()
  paintMediaIn(ctx, imgR, src, item, st, w.age)
  ctx.restore()
  if (card) {
    ctx.fillStyle = st.th.card
    ctx.fillRect(outer.x, outer.y + outer.h - cardH, outer.w, cardH)
    drawCardText(ctx, { x: outer.x, y: outer.y + outer.h - cardH, w: outer.w, h: cardH }, lb, note, st, st.th.cardInk ?? st.th.ink, false)
  }
  ctx.restore()
  if (!sticker) strokeOver(ctx, outer, st, 1, kind === 'look' ? st.frame : 'solid')
  if (!card && (lb || note)) drawBadge(ctx, cx, outer.y + outer.h, outer.w, lb, note, st)
  ctx.restore()
}

/** 指示线：小窗内侧边 → 部位（一段折线 + 端点圆点） */
function drawLine(ctx: Ctx, w: DsWinState, st: St): void {
  if (!w.line || w.lineA <= 0.01 || !st.lines) return
  const [x0, y0, x1, y1] = w.line
  const S = st.S
  const a = clamp01(w.lineA) * clamp01(w.alpha)
  const dx = x1 - x0
  const kx = x0 + dx * 0.38
  ctx.save()
  ctx.globalAlpha *= a
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  const path = (): void => {
    ctx.beginPath()
    ctx.moveTo(x0 + w.dx, y0 + w.dy + w.bob)
    ctx.lineTo(kx + w.dx * 0.5, y0 + w.dy * 0.5)
    ctx.lineTo(x1, y1)
  }
  path()
  ctx.lineWidth = Math.max(3, S * 0.008)
  ctx.strokeStyle = 'rgba(0,0,0,0.28)'
  ctx.stroke()
  path()
  ctx.lineWidth = Math.max(1.5, S * 0.0038)
  ctx.strokeStyle = '#ffffff'
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(x1, y1, S * 0.011, 0, Math.PI * 2)
  ctx.fillStyle = st.th.accent
  ctx.fill()
  ctx.lineWidth = Math.max(1.5, S * 0.004)
  ctx.strokeStyle = '#ffffff'
  ctx.stroke()
  ctx.restore()
}

// ── 演示（没有方案时） ───────────────────────────────────────────────

const DEMO_STEP = 4.2
const DEMO_MEDIA = '__ds_demo_'

function demoPlan(pinned: DsArr | undefined, tpl: DsTemplate | null, board: DsBoard): DsPlan {
  const labels = tpl?.demo ?? (board === 'outfit' ? [{ lb: '外套', sl: 'outer' as const }, { lb: '上衣', sl: 'top' as const }, { lb: '裤子', sl: 'bottom' as const }, { lb: '鞋', sl: 'shoes' as const }] : [{ lb: '口红', sl: 'lips' as const }, { lb: '眼影', sl: 'eyes' as const }, { lb: '腮红', sl: 'cheek' as const }])
  const arrs = pinned ? [pinned] : (tpl?.arrs ?? (board === 'outfit' ? ['edge-l-col3', 'board-l-callout', 'tiles-arch-body'] : ['top-alt', 'push-down-row', 'tiles-circle-center'])).slice(0, 3).map((id) => dsArr(id)).filter((a): a is DsArr => Boolean(a))
  const it: DsItem[] = []
  const g: DsGroup[] = []
  arrs.forEach((a, gi) => {
    const t0 = gi * DEMO_STEP
    const n = Math.min(3, Math.max(1, a.cap))
    const idx: number[] = []
    for (let k = 0; k < n; k += 1) {
      const d = labels[(gi + k) % labels.length] as { lb: string; sl?: DsItem['sl']; n?: string }
      idx.push(it.length)
      it.push({ t: t0 + 0.55 + k * 0.62, m: `${DEMO_MEDIA}${k}`, lb: d.lb, ...(d.n ? { n: d.n } : {}), ...(d.sl ? { sl: d.sl } : {}) })
    }
    g.push({ t: t0 + 0.05, e: t0 + DEMO_STEP - 0.75, ar: a.id, i: idx })
  })
  return { v: 1, it, g, sb: 0.12 }
}

/** 主画面片段：方案里记着的那几段优先（最上面那条）；对不上就用最下面一条不是素材的 */
function pickHost(plan: DsPlan, sources: SplitPaintSource[], demo: boolean): SplitPaintSource | null {
  if (!sources.length) return null
  const ordered = [...sources].sort((a, b) => (a.lane ?? 1) - (b.lane ?? 1))
  if (demo) return ordered[0] ?? null
  if (plan.h?.length) {
    const ids = new Set(plan.h)
    const hit = ordered.filter((s) => s.clipId && ids.has(s.clipId))
    if (hit.length) return hit[hit.length - 1] as SplitPaintSource
  }
  const mats = new Set<string>()
  for (const it of plan.it) for (const id of [it.m, ...(it.mx ?? [])]) if (id) mats.add(id)
  for (const g of plan.g) for (const id of [g.bm, ...(g.bmx ?? [])]) if (id) mats.add(id)
  return ordered.find((s) => !s.clipId || !mats.has(s.clipId)) ?? null
}

/** 每组用哪个人脸框：工具量的 fb 是对着这条主画面量的就用它，否则用片段的人脸框 */
function facesOf(plan: DsPlan, host: SplitPaintSource | null, demo: boolean): Array<DsBox | undefined> {
  return plan.g.map((g) => {
    if (demo) return host?.face ?? undefined
    // 角色主播的水果：按片段上标的整只范围取景（人脸检测在水果上量出来的框不算数）
    if (host?.face?.body) return host.face
    if (g.fb && (!g.fc || g.fc === host?.clipId)) return { x: g.fb[0], y: g.fb[1], w: g.fb[2], h: g.fb[3] }
    return host?.face ?? undefined
  })
}

function bigOf(g: DsGroup | undefined, sources: SplitPaintSource[]): SplitPaintSource | null {
  if (!g?.bm) return null
  const ids = [g.bm, ...(g.bmx ?? [])]
  return sources.find((s) => Boolean(s.clipId) && ids.includes(s.clipId as string)) ?? null
}

// ── 入口 ─────────────────────────────────────────────────────────────

export function paintDetailShow(
  dest: CanvasRenderingContext2D,
  width: number,
  height: number,
  sources: SplitPaintSource[],
  values: MotionValues,
  time: number,
  frameSec = 0
): void {
  dest.save()
  dest.globalCompositeOperation = 'source-over'
  dest.filter = 'none'
  dest.globalAlpha = 1
  try {
    const W = width
    const H = height
    const st = styleOf(values, W, H)
    const stored = decodeDetailShowPlan(values.plan)
    const thumb = sources.length > 0 && !sources.some((s) => s.clipId)
    const demo = !stored || !stored.g.length || thumb
    const pinnedKey = strParam(values, 'arr', 'auto')
    const pinned = pinnedKey !== 'auto' ? dsArr(pinnedKey) : undefined
    const board: DsBoard = pinned?.board ?? st.tpl?.board ?? (strParam(values, 'board', 'detail') === 'outfit' ? 'outfit' : 'detail')
    const plan = demo ? demoPlan(pinned, st.tpl, board) : (stored as DsPlan)
    const cycle = DEMO_STEP * Math.max(1, plan.g.length)
    const t = demo ? (time % cycle) + (frameSec || 0) / 2 : time + (frameSec || 0) / 2
    const frameIndex = Math.floor(time / (frameSec > 0 ? frameSec : 1 / 30))
    const host = pickHost(plan, sources, demo)
    const ordered = [...sources].sort((a, b) => (a.lane ?? 1) - (b.lane ?? 1))
    const mediaSources = demo
      ? (() => {
        const rest = ordered.filter((s) => s !== host)
        const pool = rest.length ? rest : host ? [host] : []
        return Array.from({ length: 4 }, (_, k) => {
          const s = pool[k % Math.max(1, pool.length)]
          return s ? { ...s, clipId: `${DEMO_MEDIA}${k}` } : null
        }).filter((s): s is SplitPaintSource & { clipId: string } => Boolean(s))
      })()
      : sources
    const sw = host?.srcW ?? W
    const sh = host?.srcH ?? H
    const faces = facesOf(plan, host, demo)
    const f = dsFrameAt(plan, t, { W, H, sw, sh, sb: plan.sb ?? 0.17, sizeK: st.sizeK, labels: st.labels, roundK: st.roundK, zoom: st.zoom, trans: st.trans, float: st.float }, faces)
    if (f.themed || !host) paintBackground(dest, W, H, st, host, t)
    // 拼底的素材在主画面下面（主画面遮罩 + 素材拼底）
    for (const w of f.wins) if (w.under) drawWin(dest, w, plan, mediaSources, st)
    if (host) {
      const g = f.group >= 0 ? plan.g[f.group] : undefined
      const big = demo ? null : bigOf(g, sources)
      drawHost(dest, f.host, host, st, big, f.host.win ? clamp01(f.host.framed) : 0)
    } else if (!f.themed) {
      // 没有主画面：至少铺主题底，别黑屏
      paintBackground(dest, W, H, st, null, t)
    }
    if (f.host.panel) drawPanel(dest, f.host.panel, W, H, st, t)
    // 推进来的那一块里拼接 / 大窗旁边无缝拼接：在主画面和推进来的底上面
    for (const w of f.wins) if (w.tile && !w.under) drawWin(dest, w, plan, mediaSources, st)
    for (const w of f.wins) if (!w.tile) drawLine(dest, w, st)
    for (const w of f.wins) if (!w.tile) drawWin(dest, w, plan, mediaSources, st)
    paintOverlays(dest, W, H, st.overlay, t, frameIndex)
  } finally {
    dest.restore()
  }
}

/** 自检 / 预览脚本用：所有编排 id（按类别）、模板 */
export const DETAIL_SHOW_ARR_IDS: readonly string[] = DS_ARRS.map((a) => a.id)
export const DETAIL_SHOW_TEMPLATE_IDS: readonly string[] = DS_TEMPLATES.map((t) => t.id)
/** 默认主画面铺满的位置（工具报告格子像素时用） */
export const detailShowCover = dsCoverBox
