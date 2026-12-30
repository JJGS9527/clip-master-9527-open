/**
 * 「跟踪」分类里跟踪完做别的事的那几款（参数定义在 fxTrack.ts 的 TRACK_PLUS_ASSETS，和平面跟踪共用
 * 框选区域 / 开始跟踪 / 跟踪数据那一套，属性面板同样是 TrackPanel）：
 *
 * - 屏幕替换·视频：上方轨道的视频（素材位）按跟踪的四角透视贴进屏幕，圆角、亮度、保留一点原来的反光；
 * - 跟踪绑定：自己不画东西，上方轨道的贴纸 / 动效 / 字幕跟着区域走（engine.ts 合成时套 carryMatrix）；
 * - 跟踪标注：圆点 + 引线 + 文字卡 / 手绘圈 / 箭头 / 四角对焦框，画出来的动画，跟着物体走；
 * - 跟踪放大镜：镜片里是放大的物体，镜片放旁边（连线）或直接盖在物体上；
 * - 画面稳定：整层反着跟踪的运动挪回去（平滑防抖 / 锁定机位），自动放大到看不见黑边 —— 变换在
 *   effects.ts 的 foldTransform 里套（stabilizeTransform），这里只画跟踪框；
 * - 跟踪光效：光晕 / 星光 / 十字星芒 / 光环，加色叠在物体上。
 *
 * 都画在 work 阶段（work 坐标 = 画面画在 box 里、镜像过之后），跟着这一层的变换一起走；预览和导出同一条路。
 */
import {
  boundsOf,
  currentRegionOf,
  paintTrackGuide,
  pinImage,
  quadToWork,
  regionOf,
  regionSize,
  sourceToOutput,
  trackMotionOf,
  trackScratch,
  STABILIZE_IDS,
  TRACK_PLUS_IDS,
  type FxGeometry,
  type TrackFxItem,
  type TrackTools
} from './fxTrack'
import { boolParam, numParam, strParam, type MotionValues } from './motionParams'
import { effectFont } from './effectFonts'
import { decodeTrack, mapQuad, trackQuadOf, trackSampleAt, type Quad, type TrackData } from './tracking'

type Ctx = CanvasRenderingContext2D
type Box = { x: number; y: number; w: number; h: number }

export type TrackPlusItem = TrackFxItem & { time?: number; duration?: number; frameSec?: number }

export type TrackPlusTools = TrackTools & {
  snapshot: (slot: string, work: HTMLCanvasElement) => HTMLCanvasElement | null
  /** 素材位 token / 图片路径 → 这一帧的画面（引擎的 effectImageLookup） */
  image: (path: string) => CanvasImageSource | null
}

const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v))
const clamp01 = (v: number): number => clamp(v, 0, 1)
const easeOut = (t: number): number => 1 - (1 - clamp01(t)) ** 3
function easeOutBack(t: number): number {
  const c1 = 1.70158
  const p = clamp01(t) - 1
  return 1 + (c1 + 1) * p * p * p + c1 * p * p
}
const timeOf = (item: TrackPlusItem): number => Math.max(0, (item.time ?? 0) + (item.frameSec ?? 0) / 2)

function hexRgb(raw: string, fallback: [number, number, number]): [number, number, number] {
  const s = raw.trim().replace('#', '')
  const full = s.length === 3 ? s.split('').map((ch) => ch + ch).join('') : s
  const v = Number.parseInt(full.slice(0, 6), 16)
  if (full.length < 6 || !Number.isFinite(v)) return fallback
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255]
}
const rgba = (hex: string, a: number): string => {
  const [r, g, b] = hexRgb(hex, [255, 255, 255])
  return `rgba(${r},${g},${b},${clamp01(a).toFixed(3)})`
}

/** 四边形（8 个数）的相似变换要素：中心、上下两边平均方向、面积开方（大小） */
type Simil = { cx: number; cy: number; angle: number; size: number }
function similOf(q: ArrayLike<number>): Simil {
  const cx = (q[0] + q[2] + q[4] + q[6]) / 4
  const cy = (q[1] + q[3] + q[5] + q[7]) / 4
  const angle = Math.atan2(q[3] - q[1] + (q[5] - q[7]), q[2] - q[0] + (q[4] - q[6]))
  let area = 0
  for (let i = 0; i < 4; i += 1) {
    const j = (i + 1) % 4
    area += q[i * 2] * q[j * 2 + 1] - q[j * 2] * q[i * 2 + 1]
  }
  return { cx, cy, angle, size: Math.sqrt(Math.abs(area / 2)) }
}

const wrapAngle = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a))

function picOf(src: CanvasImageSource | null): { image: CanvasImageSource; width: number; height: number } | null {
  if (!src) return null
  const o = src as unknown as Record<string, unknown>
  const pick = (...keys: string[]): number => {
    for (const key of keys) {
      const x = o[key]
      if (typeof x === 'number' && x > 0) return x
    }
    return 0
  }
  const width = pick('videoWidth', 'naturalWidth', 'displayWidth', 'width')
  const height = pick('videoHeight', 'naturalHeight', 'displayHeight', 'height')
  return width > 0 && height > 0 ? { image: src, width, height } : null
}

/** 往哪边放（标注文字 / 放大镜）：auto = 往画面中间那一侧 */
function sideDir(side: string, cx: number, cy: number, W: number, H: number): [number, number] {
  if (side === 'left') return [-1, 0]
  if (side === 'right') return [1, 0]
  if (side === 'up') return [0, -1]
  if (side === 'down') return [0, 1]
  const dx = W / 2 - cx
  const dy = H / 2 - cy
  // 横向优先（画面左右通常空得多）；物体在正中间时往右上
  if (Math.abs(dx) > W * 0.08) return [Math.sign(dx), dy < -H * 0.25 ? -0.35 : dy > H * 0.25 ? 0.35 : -0.25]
  return [1, -0.45]
}

function roundRectPath(x: number, y: number, w: number, h: number, r: number): Path2D {
  const p = new Path2D()
  const rr = Math.max(0, Math.min(r, w / 2, h / 2))
  p.moveTo(x + rr, y)
  p.arcTo(x + w, y, x + w, y + h, rr)
  p.arcTo(x + w, y + h, x, y + h, rr)
  p.arcTo(x, y + h, x, y, rr)
  p.arcTo(x, y, x + w, y, rr)
  p.closePath()
  return p
}

/** 四边形四个角倒成圆角（r 按相邻两边的较短边比例） */
function roundedQuadPath(q: number[], k: number): Path2D {
  const p = new Path2D()
  const pt = (i: number): [number, number] => [q[(i % 4) * 2], q[(i % 4) * 2 + 1]]
  if (k <= 0.001) {
    p.moveTo(q[0], q[1])
    for (let i = 1; i < 4; i += 1) p.lineTo(q[i * 2], q[i * 2 + 1])
    p.closePath()
    return p
  }
  for (let i = 0; i < 4; i += 1) {
    const [px, py] = pt(i + 3)
    const [cx, cy] = pt(i)
    const [nx, ny] = pt(i + 1)
    const l1 = Math.hypot(cx - px, cy - py) || 1
    const l2 = Math.hypot(nx - cx, ny - cy) || 1
    const r = Math.min(l1, l2) * k
    const ax = cx + ((px - cx) / l1) * r
    const ay = cy + ((py - cy) / l1) * r
    const bx = cx + ((nx - cx) / l2) * r
    const by = cy + ((ny - cy) / l2) * r
    if (i === 0) p.moveTo(ax, ay)
    else p.lineTo(ax, ay)
    p.quadraticCurveTo(cx, cy, bx, by)
  }
  p.closePath()
  return p
}

// ── 屏幕替换·视频 ────────────────────────────────────────────────

function drawScreen(work: HTMLCanvasElement, ctx: Ctx, v: MotionValues, qWork: number[], tools: TrackPlusTools): void {
  const pic = picOf(tools.image(strParam(v, 'video', '').trim()))
  if (!pic) return
  const W = work.width
  const H = work.height
  const size = regionSize(qWork)
  const short = Math.max(1, Math.min(size.w, size.h))
  const featherPx = clamp01(numParam(v, 'feather', 0.02)) * short * 0.3
  const b = boundsOf(qWork, featherPx * 2 + 2, W, H)
  if (!b) return
  const layer = trackScratch('plus-screen', b.w, b.h)
  if (!layer) return
  const lc = layer.ctx
  const qLocal = qWork.map((value, i) => value - (i % 2 === 0 ? b.x : b.y))
  const fit = strParam(v, 'fit', 'cover')
  const aspectImg = pic.width / pic.height
  const aspectQuad = size.w / Math.max(1e-6, size.h)
  let src = { x: 0, y: 0, w: pic.width, h: pic.height }
  let dst = { u0: 0, v0: 0, u1: 1, v1: 1 }
  if (fit === 'contain') {
    if (aspectImg > aspectQuad) {
      const k = aspectQuad / aspectImg
      dst = { u0: 0, v0: (1 - k) / 2, u1: 1, v1: (1 + k) / 2 }
    } else {
      const k = aspectImg / aspectQuad
      dst = { u0: (1 - k) / 2, v0: 0, u1: (1 + k) / 2, v1: 1 }
    }
    // 留边的地方填黑（像屏幕本来的黑边）
    lc.fillStyle = '#000'
    lc.fill(roundedQuadPath(qLocal, 0))
  } else if (fit === 'cover') {
    if (aspectImg > aspectQuad) {
      const w = pic.height * aspectQuad
      src = { x: (pic.width - w) / 2, y: 0, w, h: pic.height }
    } else {
      const h = pic.width / aspectQuad
      src = { x: 0, y: (pic.height - h) / 2, w: pic.width, h }
    }
  }
  lc.imageSmoothingEnabled = true
  lc.imageSmoothingQuality = 'high'
  pinImage(lc, pic, qLocal, src, dst)
  const light = clamp(numParam(v, 'light', 0), -0.5, 0.5)
  if (Math.abs(light) > 0.005) {
    lc.globalCompositeOperation = 'source-atop'
    lc.fillStyle = light > 0 ? `rgba(255,255,255,${(light * 0.8).toFixed(3)})` : `rgba(0,0,0,${(-light * 0.9).toFixed(3)})`
    lc.fillRect(0, 0, b.w, b.h)
  }
  // 原来屏幕上的反光（玻璃上的高光、窗户倒影）按「滤色」叠回去一点：贴上去的画面才像在玻璃后面
  const reflect = clamp01(numParam(v, 'reflect', 0.28))
  if (reflect > 0.005) {
    lc.globalCompositeOperation = 'screen'
    lc.globalAlpha = reflect * 0.8
    lc.drawImage(work, b.x, b.y, b.w, b.h, 0, 0, b.w, b.h)
    lc.globalAlpha = 1
  }
  // 形状：圆角四边形 + 羽化
  const mask = trackScratch('plus-screen-mask', b.w, b.h)
  if (mask) {
    if (featherPx > 0.5) mask.ctx.filter = `blur(${featherPx.toFixed(2)}px)`
    mask.ctx.fillStyle = '#fff'
    mask.ctx.fill(roundedQuadPath(qLocal, clamp(numParam(v, 'radius', 0.04), 0, 0.3)))
    mask.ctx.filter = 'none'
    lc.globalCompositeOperation = 'destination-in'
    lc.drawImage(mask.canvas, 0, 0)
  }
  lc.globalCompositeOperation = 'source-over'
  ctx.globalAlpha = clamp01(numParam(v, 'opacity', 1))
  ctx.drawImage(layer.canvas, 0, 0, b.w, b.h, b.x, b.y, b.w, b.h)
  ctx.globalAlpha = 1
}

// ── 跟踪标注 ─────────────────────────────────────────────────────

/** 文字卡：中心 (x, y)，返回宽高（measure = 只量不画） */
function textCard(ctx: Ctx, text: string, x: number, y: number, px: number, v: MotionValues, scale: number, measure = false): { w: number; h: number } {
  ctx.font = effectFont(strParam(v, 'font', 'heavy'), px)
  const lines = text.split('\n').filter((line) => line.trim())
  const widths = lines.map((line) => ctx.measureText(line).width)
  const w = Math.max(...widths, px) + px * 0.9
  const h = lines.length * px * 1.2 + px * 0.55
  if (measure || scale <= 0.02) return { w, h }
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(scale, scale)
  ctx.shadowColor = 'rgba(0,0,0,0.35)'
  ctx.shadowBlur = px * 0.5
  ctx.shadowOffsetY = px * 0.12
  ctx.fillStyle = strParam(v, 'card', '#FFFFFF')
  ctx.fill(roundRectPath(-w / 2, -h / 2, w, h, px * 0.32))
  ctx.shadowColor = 'transparent'
  ctx.fillStyle = strParam(v, 'ink', '#111111')
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  lines.forEach((line, i) => ctx.fillText(line, 0, (i - (lines.length - 1) / 2) * px * 1.2 + px * 0.04))
  ctx.restore()
  return { w, h }
}

/** 一段折线按进度画出来（0–1） */
function strokePartial(ctx: Ctx, pts: Array<[number, number]>, t: number): [number, number] {
  let total = 0
  for (let i = 1; i < pts.length; i += 1) total += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])
  let left = total * clamp01(t)
  ctx.beginPath()
  ctx.moveTo(pts[0][0], pts[0][1])
  let end: [number, number] = pts[0]
  for (let i = 1; i < pts.length && left > 0; i += 1) {
    const [ax, ay] = pts[i - 1]
    const [bx, by] = pts[i]
    const seg = Math.hypot(bx - ax, by - ay)
    if (seg <= left) {
      ctx.lineTo(bx, by)
      end = [bx, by]
      left -= seg
    } else {
      const k = left / Math.max(1e-6, seg)
      end = [ax + (bx - ax) * k, ay + (by - ay) * k]
      ctx.lineTo(end[0], end[1])
      left = 0
    }
  }
  ctx.stroke()
  return end
}

function drawCallout(work: HTMLCanvasElement, ctx: Ctx, item: TrackPlusItem, v: MotionValues, qWork: number[]): void {
  const W = work.width
  const H = work.height
  const S = Math.min(W, H)
  const f = similOf(qWork)
  const size = regionSize(qWork)
  const style = strParam(v, 'style', 'label')
  const text = strParam(v, 'text', '').trim()
  const color = strParam(v, 'color', '#FFD43B')
  const lw = Math.max(1, numParam(v, 'lineW', 1.4) * S * 0.004)
  const px = Math.max(8, numParam(v, 'size', 0.042) * S)
  const dist = numParam(v, 'dist', 0.16) * S
  const inSec = Math.max(0, numParam(v, 'inSec', 0.5))
  const t = timeOf(item)
  const reveal = inSec > 0.01 ? clamp01(t / inSec) : 1
  const [dx0, dy0] = sideDir(strParam(v, 'side', 'auto'), f.cx, f.cy, W, H)
  const dl = Math.hypot(dx0, dy0) || 1
  const dx = dx0 / dl
  const dy = dy0 / dl
  const halfR = Math.max(size.w, size.h) / 2
  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.strokeStyle = color
  ctx.fillStyle = color
  ctx.lineWidth = lw
  ctx.shadowColor = 'rgba(0,0,0,0.35)'
  ctx.shadowBlur = lw * 2
  if (style === 'circle') {
    // 手绘圈：比区域大一圈的椭圆，起点终点错开一点（像随手画的），沿区域的方向转
    const rx = (size.w / 2) * 1.28 + lw * 2
    const ry = (size.h / 2) * 1.32 + lw * 2
    const pts: Array<[number, number]> = []
    const n = 72
    const turns = 1.12
    for (let i = 0; i <= n; i += 1) {
      const a = -Math.PI * 0.62 + (i / n) * Math.PI * 2 * turns
      const wob = 1 + 0.035 * Math.sin(a * 3 + 1.3) + (i / n) * 0.06
      const ex = Math.cos(a) * rx * wob
      const ey = Math.sin(a) * ry * wob
      pts.push([f.cx + ex * Math.cos(f.angle) - ey * Math.sin(f.angle), f.cy + ex * Math.sin(f.angle) + ey * Math.cos(f.angle)])
    }
    ctx.lineWidth = lw * 2.2
    strokePartial(ctx, pts, easeOut(reveal))
    if (text) {
      const pop = easeOutBack(clamp01((reveal - 0.55) / 0.45))
      const card = textCard(ctx, text, 0, 0, px, v, 1, true)
      const ox = f.cx + dx * (Math.max(rx, ry) + card.w * 0.55 + lw * 3)
      const oy = f.cy + dy * (Math.max(rx, ry) * 0.6 + card.h)
      ctx.shadowColor = 'transparent'
      textCard(ctx, text, clamp(ox, card.w / 2 + 4, W - card.w / 2 - 4), clamp(oy, card.h / 2 + 4, H - card.h / 2 - 4), px, v, pop)
    }
  } else if (style === 'arrow') {
    // 箭头从旁边指过来，停在区域边上；文字在箭尾
    const tipX = f.cx + dx * halfR * 0.9
    const tipY = f.cy + dy * halfR * 0.9
    const tailX = f.cx + dx * (halfR + dist)
    const tailY = f.cy + dy * (halfR + dist)
    const bend = 0.22 * dist
    const mx = (tipX + tailX) / 2 - dy * bend
    const my = (tipY + tailY) / 2 + dx * bend
    const pts: Array<[number, number]> = []
    for (let i = 0; i <= 24; i += 1) {
      const u = i / 24
      const a = (1 - u) * (1 - u)
      const bq = 2 * u * (1 - u)
      const c = u * u
      pts.push([a * tailX + bq * mx + c * tipX, a * tailY + bq * my + c * tipY])
    }
    ctx.lineWidth = lw * 2
    const end = strokePartial(ctx, pts, easeOut(reveal))
    if (reveal > 0.85) {
      const prev = pts[pts.length - 3]
      const ang = Math.atan2(end[1] - prev[1], end[0] - prev[0])
      const head = lw * 7 * easeOutBack(clamp01((reveal - 0.85) / 0.15))
      ctx.beginPath()
      ctx.moveTo(end[0] + Math.cos(ang) * head * 0.2, end[1] + Math.sin(ang) * head * 0.2)
      ctx.lineTo(end[0] - Math.cos(ang - 0.5) * head, end[1] - Math.sin(ang - 0.5) * head)
      ctx.lineTo(end[0] - Math.cos(ang + 0.5) * head, end[1] - Math.sin(ang + 0.5) * head)
      ctx.closePath()
      ctx.fill()
    }
    if (text) {
      const pop = easeOutBack(clamp01(reveal / 0.4))
      const card = textCard(ctx, text, 0, 0, px, v, 1, true)
      const ox = tailX + dx * (card.w * 0.5 + lw * 2)
      const oy = tailY + dy * (card.h * 0.5 + lw * 2)
      ctx.shadowColor = 'transparent'
      textCard(ctx, text, clamp(ox, card.w / 2 + 4, W - card.w / 2 - 4), clamp(oy, card.h / 2 + 4, H - card.h / 2 - 4), px, v, pop)
    }
  } else if (style === 'box') {
    // 四角对焦框：四个角从外面收进来
    const k = 1 - easeOut(reveal)
    const hw = (size.w / 2) * 1.12 + lw * 2 + k * S * 0.06
    const hh = (size.h / 2) * 1.12 + lw * 2 + k * S * 0.06
    const arm = Math.min(hw, hh) * 0.45
    ctx.globalAlpha = clamp01(reveal * 2)
    ctx.lineWidth = lw * 2
    ctx.save()
    ctx.translate(f.cx, f.cy)
    ctx.rotate(f.angle)
    for (const [sx, sy] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1]
    ]) {
      ctx.beginPath()
      ctx.moveTo(sx * hw, sy * (hh - arm))
      ctx.lineTo(sx * hw, sy * hh)
      ctx.lineTo(sx * (hw - arm), sy * hh)
      ctx.stroke()
    }
    ctx.restore()
    if (text) {
      const card = textCard(ctx, text, 0, 0, px, v, 1, true)
      ctx.shadowColor = 'transparent'
      const oy = f.cy - hh - card.h * 0.7 < card.h / 2 + 4 ? f.cy + hh + card.h * 0.7 : f.cy - hh - card.h * 0.7
      textCard(ctx, text, clamp(f.cx, card.w / 2 + 4, W - card.w / 2 - 4), oy, px, v, easeOutBack(clamp01((reveal - 0.4) / 0.6)))
    }
  } else {
    // 圆点 + 引线 + 文字卡：先斜着出去，再横着拐到文字卡
    const dotR = lw * 2.6
    const pulse = 1 + 0.35 * (0.5 + 0.5 * Math.sin(t * Math.PI * 2 * 1.2))
    ctx.beginPath()
    ctx.arc(f.cx, f.cy, dotR, 0, Math.PI * 2)
    ctx.fill()
    ctx.globalAlpha = 0.45
    ctx.lineWidth = lw * 0.8
    ctx.beginPath()
    ctx.arc(f.cx, f.cy, dotR * 1.9 * pulse, 0, Math.PI * 2)
    ctx.stroke()
    ctx.globalAlpha = 1
    ctx.lineWidth = lw
    const sx = dx >= 0 ? 1 : -1
    const ex = f.cx + dx * dist * 0.75
    const ey = f.cy + (dy !== 0 ? dy : -0.6) * dist * 0.75
    const hx = ex + sx * dist * 0.45
    const pts: Array<[number, number]> = [
      [f.cx + dx * dotR * 1.4, f.cy + (dy !== 0 ? dy : -0.6) * dotR * 1.4],
      [ex, ey],
      [hx, ey]
    ]
    const end = strokePartial(ctx, pts, easeOut(clamp01(reveal / 0.75)))
    if (text) {
      const card = textCard(ctx, text, 0, 0, px, v, 1, true)
      const cx = clamp(hx + sx * (card.w / 2 + lw), card.w / 2 + 4, W - card.w / 2 - 4)
      const cy = clamp(ey, card.h / 2 + 4, H - card.h / 2 - 4)
      ctx.shadowColor = 'transparent'
      textCard(ctx, text, cx, cy, px, v, easeOutBack(clamp01((reveal - 0.6) / 0.4)))
    } else if (reveal >= 1) {
      ctx.beginPath()
      ctx.arc(end[0], end[1], lw * 1.4, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  ctx.restore()
}

// ── 跟踪放大镜 ───────────────────────────────────────────────────

function drawMagnifier(work: HTMLCanvasElement, ctx: Ctx, item: TrackPlusItem, v: MotionValues, qWork: number[], tools: TrackPlusTools): void {
  const W = work.width
  const H = work.height
  const S = Math.min(W, H)
  const f = similOf(qWork)
  const size = regionSize(qWork)
  const zoom = clamp(numParam(v, 'zoom', 2.2), 1, 8)
  const R0 = Math.max(6, numParam(v, 'lens', 0.17) * S)
  const inSec = Math.max(0, numParam(v, 'inSec', 0.35))
  const pop = inSec > 0.01 ? easeOutBack(clamp01(timeOf(item) / inSec)) : 1
  const R = R0 * pop
  if (R < 2) return
  const on = strParam(v, 'place', 'side') === 'on'
  const [dx0, dy0] = sideDir(strParam(v, 'side', 'auto'), f.cx, f.cy, W, H)
  const dl = Math.hypot(dx0, dy0) || 1
  const reach = Math.max(size.w, size.h) / 2 + numParam(v, 'dist', 0.26) * S
  const lx = on ? f.cx : clamp(f.cx + (dx0 / dl) * reach, R0 + 4, W - R0 - 4)
  const ly = on ? f.cy : clamp(f.cy + (dy0 / dl) * reach, R0 + 4, H - R0 - 4)
  const snap = tools.snapshot('plus-mag', work)
  if (!snap) return
  const ring = strParam(v, 'ring', '#FFFFFF')
  const ringW = Math.max(0, numParam(v, 'ringW', 1)) * S * 0.007
  ctx.save()
  // 连线 + 物体上的小圈
  if (!on) {
    const rr = Math.max(size.w, size.h) * 0.55
    ctx.strokeStyle = ring
    ctx.lineWidth = Math.max(1, ringW * 0.5)
    ctx.globalAlpha = 0.9 * pop
    ctx.beginPath()
    ctx.arc(f.cx, f.cy, rr, 0, Math.PI * 2)
    ctx.stroke()
    const ang = Math.atan2(ly - f.cy, lx - f.cx)
    ctx.beginPath()
    ctx.moveTo(f.cx + Math.cos(ang) * rr, f.cy + Math.sin(ang) * rr)
    ctx.lineTo(lx - Math.cos(ang) * R, ly - Math.sin(ang) * R)
    ctx.stroke()
    ctx.globalAlpha = 1
  }
  // 投影
  ctx.save()
  ctx.shadowColor = 'rgba(0,0,0,0.45)'
  ctx.shadowBlur = R * 0.25
  ctx.shadowOffsetY = R * 0.06
  ctx.fillStyle = '#000'
  ctx.beginPath()
  ctx.arc(lx, ly, R, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
  // 镜片里：物体按倍数放大
  ctx.save()
  ctx.beginPath()
  ctx.arc(lx, ly, R, 0, Math.PI * 2)
  ctx.clip()
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.translate(lx, ly)
  ctx.scale(zoom, zoom)
  ctx.translate(-f.cx, -f.cy)
  ctx.drawImage(snap, 0, 0)
  ctx.restore()
  // 镜片高光 + 镜框
  const gl = ctx.createLinearGradient(lx - R, ly - R, lx + R * 0.2, ly + R * 0.2)
  gl.addColorStop(0, 'rgba(255,255,255,0.28)')
  gl.addColorStop(0.45, 'rgba(255,255,255,0.04)')
  gl.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = gl
  ctx.beginPath()
  ctx.arc(lx, ly, R, 0, Math.PI * 2)
  ctx.fill()
  if (ringW > 0.2) {
    ctx.strokeStyle = ring
    ctx.lineWidth = ringW
    ctx.beginPath()
    ctx.arc(lx, ly, R, 0, Math.PI * 2)
    ctx.stroke()
  }
  if (boolParam(v, 'handle', false)) {
    const a = Math.PI / 4
    ctx.strokeStyle = '#2b2b30'
    ctx.lineCap = 'round'
    ctx.lineWidth = R * 0.18
    ctx.beginPath()
    ctx.moveTo(lx + Math.cos(a) * R * 1.05, ly + Math.sin(a) * R * 1.05)
    ctx.lineTo(lx + Math.cos(a) * R * 1.75, ly + Math.sin(a) * R * 1.75)
    ctx.stroke()
  }
  ctx.restore()
}

// ── 跟踪光效 ─────────────────────────────────────────────────────

function star4(ctx: Ctx, x: number, y: number, r: number, rot: number, color: string): void {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, rgba(color, 1))
  g.addColorStop(0.25, rgba(color, 0.5))
  g.addColorStop(1, rgba(color, 0))
  ctx.fillStyle = g
  ctx.beginPath()
  for (let i = 0; i < 8; i += 1) {
    const a = rot + (i * Math.PI) / 4
    const rr = i % 2 === 0 ? r : r * 0.16
    if (i === 0) ctx.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr)
    else ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr)
  }
  ctx.closePath()
  ctx.fill()
}

function glowDisc(ctx: Ctx, x: number, y: number, r: number, color: string, a: number): void {
  if (r < 0.5 || a <= 0.002) return
  const g = ctx.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, rgba(color, a))
  g.addColorStop(0.35, rgba(color, a * 0.35))
  g.addColorStop(1, rgba(color, 0))
  ctx.fillStyle = g
  ctx.fillRect(x - r, y - r, r * 2, r * 2)
}

function drawGlow(work: HTMLCanvasElement, ctx: Ctx, item: TrackPlusItem, v: MotionValues, qWork: number[]): void {
  const W = work.width
  const H = work.height
  const S = Math.min(W, H)
  const f = similOf(qWork)
  const size = regionSize(qWork)
  const style = strParam(v, 'style', 'flare')
  const color = strParam(v, 'color', '#FFE29A')
  const R = Math.max(4, numParam(v, 'size', 0.24) * S)
  const power = clamp(numParam(v, 'power', 1), 0, 2)
  const t = timeOf(item)
  const tw = Math.max(0, numParam(v, 'twinkle', 1))
  const anchor = strParam(v, 'anchor', 'center')
  let ax = f.cx
  let ay = f.cy
  if (anchor === 'corner') {
    ax = qWork[2]
    ay = qWork[3]
  } else if (anchor === 'edge') {
    const a = t * Math.PI * 2 * 0.35 * Math.max(0.2, tw)
    const ex = Math.cos(a) * size.w * 0.55
    const ey = Math.sin(a) * size.h * 0.55
    ax = f.cx + ex * Math.cos(f.angle) - ey * Math.sin(f.angle)
    ay = f.cy + ex * Math.sin(f.angle) + ey * Math.cos(f.angle)
  }
  const flick = 0.82 + 0.18 * Math.sin(t * Math.PI * 2 * 1.7 * tw) * Math.sin(t * Math.PI * 2 * 0.63 * tw + 1)
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  if (style === 'sparkle') {
    const n = Math.round(clamp(numParam(v, 'count', 8), 3, 18))
    for (let i = 0; i < n; i += 1) {
      const h1 = Math.sin(i * 91.7 + 13.1) * 43758.5453
      const h2 = Math.sin(i * 47.3 + 7.7) * 15731.743
      const u = (h1 - Math.floor(h1)) * 2 - 1
      const w = (h2 - Math.floor(h2)) * 2 - 1
      const ex = u * size.w * 0.65
      const ey = w * size.h * 0.65
      const x = ax + ex * Math.cos(f.angle) - ey * Math.sin(f.angle)
      const y = ay + ex * Math.sin(f.angle) + ey * Math.cos(f.angle)
      const phase = (t * tw * 0.9 + (h1 - Math.floor(h1)) * 3) % 1
      const k = Math.max(0, Math.sin(phase * Math.PI)) ** 2
      const r = R * (0.35 + 0.65 * ((h2 - Math.floor(h2)) * 0.6 + 0.4)) * k * power
      if (r < 0.8) continue
      glowDisc(ctx, x, y, r * 0.8, color, 0.35 * power)
      star4(ctx, x, y, r, phase * 0.6, color)
    }
  } else if (style === 'beam') {
    const r = R * flick * (0.6 + 0.4 * power)
    glowDisc(ctx, ax, ay, r * 0.9, color, 0.75 * power)
    const rot = t * 0.25
    for (const [k, len, wd] of [
      [0, 1.8, 0.05],
      [Math.PI / 2, 1.8, 0.05],
      [Math.PI / 4, 0.9, 0.035],
      [(3 * Math.PI) / 4, 0.9, 0.035]
    ]) {
      ctx.save()
      ctx.translate(ax, ay)
      ctx.rotate(rot + k)
      const g = ctx.createLinearGradient(-r * len, 0, r * len, 0)
      g.addColorStop(0, rgba(color, 0))
      g.addColorStop(0.5, rgba(color, 0.95 * power))
      g.addColorStop(1, rgba(color, 0))
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.ellipse(0, 0, r * len, r * wd, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }
    glowDisc(ctx, ax, ay, r * 0.18, '#FFFFFF', 1)
  } else if (style === 'halo') {
    ctx.save()
    ctx.translate(ax, ay)
    ctx.rotate(f.angle)
    ctx.shadowColor = rgba(color, 0.9)
    ctx.shadowBlur = R * 0.3
    ctx.strokeStyle = rgba(color, 0.85 * power * flick)
    ctx.lineWidth = Math.max(1.5, R * 0.04)
    ctx.beginPath()
    ctx.ellipse(0, 0, size.w * 0.62, size.h * 0.62, 0, 0, Math.PI * 2)
    ctx.stroke()
    ctx.restore()
    const a = t * Math.PI * 2 * 0.5 * Math.max(0.2, tw)
    const ex = Math.cos(a) * size.w * 0.62
    const ey = Math.sin(a) * size.h * 0.62
    const ox = ax + ex * Math.cos(f.angle) - ey * Math.sin(f.angle)
    const oy = ay + ex * Math.sin(f.angle) + ey * Math.cos(f.angle)
    glowDisc(ctx, ox, oy, R * 0.35, color, 0.9 * power)
    star4(ctx, ox, oy, R * 0.3, a, '#FFFFFF')
  } else {
    // 镜头光晕：光源 + 横向拉丝 + 沿「光源 → 画面中心」那条线上的几个光斑
    const r = R * flick
    glowDisc(ctx, ax, ay, r * 1.4, color, 0.55 * power)
    glowDisc(ctx, ax, ay, r * 0.45, '#FFFFFF', 0.95 * Math.min(1, power))
    ctx.save()
    ctx.translate(ax, ay)
    const streak = ctx.createLinearGradient(-r * 3, 0, r * 3, 0)
    streak.addColorStop(0, rgba(color, 0))
    streak.addColorStop(0.5, rgba(color, 0.7 * power))
    streak.addColorStop(1, rgba(color, 0))
    ctx.fillStyle = streak
    ctx.beginPath()
    ctx.ellipse(0, 0, r * 3, r * 0.06, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
    const vx = W / 2 - ax
    const vy = H / 2 - ay
    for (const [k, rr, a] of [
      [0.55, 0.22, 0.22],
      [0.9, 0.12, 0.28],
      [1.35, 0.35, 0.12],
      [1.7, 0.08, 0.3]
    ]) {
      const gx = ax + vx * k
      const gy = ay + vy * k
      ctx.strokeStyle = rgba(color, a * power)
      ctx.lineWidth = Math.max(1, r * 0.02)
      glowDisc(ctx, gx, gy, r * rr, color, a * 0.8 * power)
      ctx.beginPath()
      ctx.arc(gx, gy, r * rr * 0.8, 0, Math.PI * 2)
      ctx.stroke()
    }
  }
  ctx.restore()
}

// ── 分发 ─────────────────────────────────────────────────────────

/** 屏幕放视频 / 绑定 / 标注 / 放大镜 / 稳定 / 光效：按效果顺序逐个画（绑定、稳定在这里只画跟踪框） */
export function applyTrackPlusWork(work: HTMLCanvasElement, ctx: Ctx, effects: TrackPlusItem[], tools: TrackPlusTools): void {
  for (const item of effects) {
    if (!TRACK_PLUS_IDS.has(item.id)) continue
    const values = tools.values(item)
    const { quad, motion } = currentRegionOf(item, values)
    const qWork = quadToWork(tools.map, quad)
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalCompositeOperation = 'source-over'
    ctx.globalAlpha = 1
    ctx.filter = 'none'
    try {
      if (item.id === 'fx-track-screen') drawScreen(work, ctx, values, qWork, tools)
      else if (item.id === 'fx-track-label' || item.id === 'fx-track-circle' || item.id === 'fx-track-arrow') drawCallout(work, ctx, item, values, qWork)
      else if (item.id === 'fx-track-magnifier') drawMagnifier(work, ctx, item, values, qWork, tools)
      else if (item.id === 'fx-track-flare' || item.id === 'fx-track-sparkle') drawGlow(work, ctx, item, values, qWork)
    } finally {
      ctx.restore()
      if (tools.guides && boolParam(values, 'show', true)) paintTrackGuide(ctx, qWork, strParam(values, 'shape', 'quad'), motion.state, work.width, work.height)
    }
  }
}

// ── 画面稳定（foldTransform 里套） ───────────────────────────────

type XfFrame = { box: Box; width: number; height: number }

type Correction = { ct: [number, number]; cc: [number, number]; s: number; th: number }

function correctionAt(data: TrackData, offset: number, mode: string, strength: number, rot: boolean, scl: boolean, box: Box, smooth:number): Correction | null {
  const toPx = (q: Quad): number[] => q.map((value, i) => (i % 2 === 0 ? box.x + value * box.w : box.y + value * box.h))
  const time = (data.first + offset) / data.fps
  // Denoise the measured registration independently from the desired
  // camera path. A zero radius retains the exact per-frame measurement.
  const cur = similOf(toPx(trackSampleAt(data, time, smooth).quad))
  const tq = mode === 'lock' ? trackQuadOf(data, data.ref - data.first) : trackSampleAt(data, time, strength).quad
  const tgt = similOf(toPx(tq))
  if (!(cur.size > 1e-6) || !(tgt.size > 1e-6)) return null
  return { ct: [tgt.cx, tgt.cy], cc: [cur.cx, cur.cy], s: scl ? clamp(tgt.size / cur.size, 0.6, 1.6) : 1, th: rot ? wrapAngle(tgt.angle - cur.angle) : 0 }
}

/** 这一组修正之下，要放大多少倍才看不到画面外的黑边（box 四角反查回去都还在画面里） */
function coverZoom(c: Correction, box: Box): number {
  const bcx = box.x + box.w / 2
  const bcy = box.y + box.h / 2
  const cos = Math.cos(-c.th)
  const sin = Math.sin(-c.th)
  const inside = (z: number): boolean => {
    for (const [px, py] of [
      [box.x, box.y],
      [box.x + box.w, box.y],
      [box.x + box.w, box.y + box.h],
      [box.x, box.y + box.h]
    ]) {
      // F⁻¹(p) = A⁻¹(boxC + (p − boxC) / z)，A⁻¹(q) = cc + R(−θ)(q − ct) / s
      const qx = bcx + (px - bcx) / z - c.ct[0]
      const qy = bcy + (py - bcy) / z - c.ct[1]
      const ux = c.cc[0] + (cos * qx - sin * qy) / c.s
      const uy = c.cc[1] + (sin * qx + cos * qy) / c.s
      if (ux < box.x - 0.5 || ux > box.x + box.w + 0.5 || uy < box.y - 0.5 || uy > box.y + box.h + 0.5) return false
    }
    return true
  }
  if (inside(1)) return 1
  let lo = 1
  let hi = 1.6
  if (!inside(hi)) return hi
  for (let i = 0; i < 14; i += 1) {
    const mid = (lo + hi) / 2
    if (inside(mid)) hi = mid
    else lo = mid
  }
  return hi
}

const zoomCache = new WeakMap<TrackData, Map<string, number>>()

/** 整段素材里需要的最大放大倍数（逐帧放大会忽大忽小，看着像在呼吸）：按跟踪数据 + 设置缓存 */
function autoZoom(data: TrackData, mode: string, strength: number, rot: boolean, scl: boolean, box: Box, smooth:number): number {
  const key = `${mode}|${strength}|${smooth}|${rot}|${scl}|${box.w.toFixed(0)}x${box.h.toFixed(0)}`
  let byKey = zoomCache.get(data)
  if (!byKey) {
    byKey = new Map()
    zoomCache.set(data, byKey)
  }
  const hit = byKey.get(key)
  if (hit !== undefined) return hit
  let z = 1
  // 长素材隔几帧量一次（每帧量没必要：修正量帧间连续）
  const step = Math.max(1, Math.floor(data.count / 900))
  for (let f = 0; f < data.count; f += step) {
    const c = correctionAt(data, f, mode, strength, rot, scl, box, smooth)
    if (c) z = Math.max(z, coverZoom(c, box))
  }
  z = Math.min(1.6, z * 1.01)
  if (byKey.size>=128) byKey.delete(byKey.keys().next().value!)
  byKey.set(key, z)
  return z
}

/**
 * 画面稳定的整层变换（effects.ts foldTransform 加到这一层上）：x / y 是画布宽高的比例，rotate 是度。
 * 当帧的跟踪四边形 → 目标（平滑后的路径 / 参考帧），整层按这个相似变换挪回去，再绕绘制框中心放大遮黑边。
 */
export function stabilizeTransform(item: TrackPlusItem, values: MotionValues, frame: XfFrame | undefined): { x: number; y: number; scale: number; rotate: number } | null {
  if (!STABILIZE_IDS.has(item.id) || !frame || frame.width <= 0 || frame.height <= 0) return null
  const data = decodeTrack(strParam(values, 'track', ''))
  if (!data || typeof item.srcTime !== 'number' || !Number.isFinite(item.srcTime)) return null
  const asset = strParam(values, 'trackAsset', '')
  if (asset && item.targetAssetId && asset !== item.targetAssetId) return null
  const { box, width: W, height: H } = frame
  const mode = strParam(values, 'mode', item.id === 'fx-track-lock' ? 'lock' : 'smooth')
  const strength = Math.round(clamp(numParam(values, 'strength', 20), 1, 60))
  const rot = boolParam(values, 'rotate', true)
  const scl = boolParam(values, 'scale', false)
  const offset = clamp(Math.round(item.srcTime * data.fps) - data.first, 0, data.count - 1)
  const smooth = Math.round(clamp(numParam(values, 'smooth', 0), 0, 12))
  const c = correctionAt(data, offset, mode, strength, rot, scl, box, smooth)
  if (!c) return null
  const manual = numParam(values, 'zoom', 0)
  const z = manual >= 1 ? clamp(manual, 1, 1.6) : autoZoom(data, mode, strength, rot, scl, box, smooth)
  // A(p) = ct + s·R(θ)(p − cc)；合成时是 boxC + t + s·R(θ)(p − boxC)，于是 t = ct − boxC + s·R(θ)(boxC − cc)；
  // 再绕 boxC 放大 z：t' = z·t，缩放 z·s
  const bcx = box.x + box.w / 2
  const bcy = box.y + box.h / 2
  const cos = Math.cos(c.th) * c.s
  const sin = Math.sin(c.th) * c.s
  const tx = c.ct[0] - bcx + (cos * (bcx - c.cc[0]) - sin * (bcy - c.cc[1]))
  const ty = c.ct[1] - bcy + (sin * (bcx - c.cc[0]) + cos * (bcy - c.cc[1]))
  return { x: (z * tx) / W, y: (z * ty) / H, scale: z * c.s, rotate: (c.th * 180) / Math.PI }
}

// ── 跟踪绑定（engine.ts 合成上方贴纸 / 动效 / 字幕时套） ──────────

/**
 * 跟踪绑定这一帧的变换（输出画布像素的 a b c d e f）：参考帧上的区域 → 当帧区域，
 * 两个都按这一帧的摆放（g，被跟踪的那层画在哪）换到输出画布上，取中心 / 转角 / 大小的相似变换。
 * 贴纸是在参考帧（框选区域的那一帧）上摆好的，之后就跟着物体走。没跟踪 / 素材对不上返回 null（不动）。
 */
export function carryMatrix(g: FxGeometry, item: TrackFxItem, values: MotionValues): [number, number, number, number, number, number] | null {
  const tracked: TrackFxItem = { ...item, srcTime: g.srcTime, targetAssetId: g.targetAssetId }
  const motion = trackMotionOf(tracked, values)
  if (!motion.H || motion.state === 'mismatch' || motion.state === 'none') return null
  const base = regionOf(tracked, values)
  const moved = mapQuad(motion.H, base)
  const toOut = (q: Quad): number[] => {
    const out: number[] = []
    for (let i = 0; i < 4; i += 1) {
      const [x, y] = sourceToOutput(g, q[i * 2], q[i * 2 + 1])
      out.push(x * g.destW, y * g.destH)
    }
    return out
  }
  const r = similOf(toOut(base))
  const c = similOf(toOut(moved))
  if (!(r.size > 1e-6) || !(c.size > 1e-6)) return null
  const s = boolParam(values, 'carryScale', true) ? clamp(c.size / r.size, 0.2, 5) : 1
  const th = boolParam(values, 'carryRotate', true) ? wrapAngle(c.angle - r.angle) : 0
  const a = Math.cos(th) * s
  const b = Math.sin(th) * s
  return [a, b, -b, a, c.cx - (a * r.cx - b * r.cy), c.cy - (b * r.cx + a * r.cy)]
}

// ── 缩略图 ───────────────────────────────────────────────────────

export function paintTrackPlusThumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!TRACK_PLUS_IDS.has(id)) return false
  const s = Math.min(width, height)
  ctx.save()
  const bg = ctx.createLinearGradient(0, 0, width, height)
  bg.addColorStop(0, '#1d2333')
  bg.addColorStop(1, '#121620')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, width, height)
  const cx = width * 0.42
  const cy = height * 0.55
  const box = (w: number, h: number): void => {
    ctx.strokeStyle = 'rgba(56,189,248,0.9)'
    ctx.lineWidth = Math.max(1, s * 0.012)
    ctx.setLineDash([s * 0.03, s * 0.02])
    ctx.strokeRect(cx - w / 2, cy - h / 2, w, h)
    ctx.setLineDash([])
  }
  if (id === 'fx-track-screen') {
    // 斜着的手机，屏幕里是彩色画面
    ctx.translate(cx, cy)
    ctx.rotate(-0.18)
    ctx.fillStyle = '#0b0c10'
    ctx.fill(roundRectPath(-s * 0.2, -s * 0.36, s * 0.4, s * 0.72, s * 0.05))
    const g = ctx.createLinearGradient(0, -s * 0.32, 0, s * 0.32)
    g.addColorStop(0, '#f97316')
    g.addColorStop(0.5, '#ec4899')
    g.addColorStop(1, '#6366f1')
    ctx.fillStyle = g
    ctx.fill(roundRectPath(-s * 0.17, -s * 0.32, s * 0.34, s * 0.64, s * 0.03))
    ctx.fillStyle = 'rgba(255,255,255,0.9)'
    ctx.beginPath()
    ctx.moveTo(-s * 0.04, -s * 0.06)
    ctx.lineTo(s * 0.06, 0)
    ctx.lineTo(-s * 0.04, s * 0.06)
    ctx.closePath()
    ctx.fill()
  } else if (id === 'fx-track-bind') {
    box(s * 0.3, s * 0.3)
    ctx.font = `${Math.round(s * 0.2)}px "Segoe UI Emoji","Apple Color Emoji",sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('⭐', cx + s * 0.02, cy - s * 0.3)
    ctx.strokeStyle = '#FFD43B'
    ctx.lineWidth = Math.max(1, s * 0.012)
    ctx.setLineDash([s * 0.02, s * 0.02])
    ctx.beginPath()
    ctx.moveTo(cx - s * 0.5, cy + s * 0.1)
    ctx.quadraticCurveTo(cx - s * 0.2, cy + s * 0.3, cx, cy)
    ctx.stroke()
    ctx.setLineDash([])
  } else if (id === 'fx-track-label' || id === 'fx-track-circle' || id === 'fx-track-arrow') {
    ctx.fillStyle = '#334155'
    ctx.beginPath()
    ctx.arc(cx, cy, s * 0.13, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = '#FFD43B'
    ctx.fillStyle = '#FFD43B'
    ctx.lineWidth = Math.max(1.5, s * 0.018)
    ctx.lineCap = 'round'
    if (id === 'fx-track-circle') {
      ctx.beginPath()
      ctx.ellipse(cx, cy, s * 0.21, s * 0.18, -0.2, 0.3, Math.PI * 2.2)
      ctx.stroke()
    } else if (id === 'fx-track-arrow') {
      ctx.beginPath()
      ctx.moveTo(cx + s * 0.55, cy - s * 0.25)
      ctx.quadraticCurveTo(cx + s * 0.35, cy - s * 0.02, cx + s * 0.17, cy)
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(cx + s * 0.15, cy)
      ctx.lineTo(cx + s * 0.25, cy - s * 0.06)
      ctx.lineTo(cx + s * 0.24, cy + s * 0.05)
      ctx.closePath()
      ctx.fill()
    } else {
      ctx.beginPath()
      ctx.arc(cx, cy, s * 0.025, 0, Math.PI * 2)
      ctx.fill()
      ctx.beginPath()
      ctx.moveTo(cx, cy)
      ctx.lineTo(cx + s * 0.22, cy - s * 0.2)
      ctx.lineTo(cx + s * 0.4, cy - s * 0.2)
      ctx.stroke()
      ctx.fillStyle = '#fff'
      ctx.fill(roundRectPath(cx + s * 0.4, cy - s * 0.29, s * 0.42, s * 0.18, s * 0.04))
      ctx.fillStyle = '#111'
      ctx.fillRect(cx + s * 0.46, cy - s * 0.215, s * 0.3, s * 0.035)
    }
  } else if (id === 'fx-track-magnifier') {
    ctx.fillStyle = '#334155'
    ctx.beginPath()
    ctx.arc(cx, cy, s * 0.08, 0, Math.PI * 2)
    ctx.fill()
    const lx = cx + s * 0.38
    const ly = cy - s * 0.12
    ctx.strokeStyle = '#fff'
    ctx.lineWidth = Math.max(1, s * 0.012)
    ctx.beginPath()
    ctx.moveTo(cx + s * 0.09, cy - s * 0.03)
    ctx.lineTo(lx - s * 0.22, ly)
    ctx.stroke()
    ctx.fillStyle = '#475569'
    ctx.beginPath()
    ctx.arc(lx, ly, s * 0.22, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#93c5fd'
    ctx.beginPath()
    ctx.arc(lx, ly, s * 0.13, 0, Math.PI * 2)
    ctx.fill()
    ctx.lineWidth = Math.max(1.5, s * 0.02)
    ctx.beginPath()
    ctx.arc(lx, ly, s * 0.22, 0, Math.PI * 2)
    ctx.stroke()
  } else if (id === 'fx-track-stabilize' || id === 'fx-track-lock') {
    // 抖动的几层框 → 稳住的一层
    for (let i = 0; i < 3; i += 1) {
      ctx.strokeStyle = `rgba(148,163,184,${0.25 + i * 0.1})`
      ctx.lineWidth = Math.max(1, s * 0.01)
      ctx.strokeRect(cx - s * 0.32 + (i - 1) * s * 0.04, cy - s * 0.22 + (i % 2 ? 1 : -1) * s * 0.03, s * 0.64, s * 0.44)
    }
    ctx.strokeStyle = '#38bdf8'
    ctx.lineWidth = Math.max(1.5, s * 0.02)
    ctx.strokeRect(cx - s * 0.32 + s * 0.3, cy - s * 0.22, s * 0.64, s * 0.44)
    if (id === 'fx-track-lock') {
      ctx.fillStyle = '#38bdf8'
      ctx.fillRect(cx + s * 0.25, cy - s * 0.02, s * 0.14, s * 0.11)
      ctx.strokeStyle = '#38bdf8'
      ctx.beginPath()
      ctx.arc(cx + s * 0.32, cy - s * 0.02, s * 0.045, Math.PI, 0)
      ctx.stroke()
    }
  } else {
    ctx.fillStyle = '#334155'
    ctx.beginPath()
    ctx.arc(cx, cy, s * 0.12, 0, Math.PI * 2)
    ctx.fill()
    ctx.globalCompositeOperation = 'lighter'
    glowDisc(ctx, cx + s * 0.06, cy - s * 0.06, s * 0.3, id === 'fx-track-sparkle' ? '#FFFFFF' : '#FFE29A', 0.7)
    if (id === 'fx-track-sparkle') {
      star4(ctx, cx - s * 0.12, cy - s * 0.14, s * 0.12, 0.2, '#FFFFFF')
      star4(ctx, cx + s * 0.16, cy + s * 0.08, s * 0.09, 0.5, '#FFFFFF')
      star4(ctx, cx + s * 0.04, cy - s * 0.2, s * 0.06, 0.1, '#FFFFFF')
    } else {
      star4(ctx, cx + s * 0.06, cy - s * 0.06, s * 0.22, 0, '#FFFFFF')
    }
  }
  ctx.restore()
  return true
}
