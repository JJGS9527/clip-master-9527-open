/**
 * 三维动效 风格18「3D 科技金融卡」的版式：主画面（口播）怎么摆、卡片放在哪块、谁压在谁上面、切入切出。
 *
 * - 主画面去黑边 hostContent：快照缩到 96 px 宽，按列 / 按行取亮度 90 分位，左右（上下）对称的暗条就是黑边，
 *   结果按片段 id 缓存；没黑边的素材原样用。
 * - 人脸 hostFocus：有 item.face（源画面 0..1）就按它，没有按口播最常见的构图猜（脸在内容框水平正中、44% 高）。
 * - 35 种版式（TF_LAYOUTS）：每种竖屏 / 横屏各一套几何，layoutGeom 给出这一刻的卡片区域、主画面窗口、前后顺序和画法步骤，
 *   paintLayout 按步骤画舞台底、主画面（平面窗口）和卡片。
 * - 主画面（真人）只画正的平面窗口（缩放、移位、圆角、描边、淡入淡出），不贴透视网格、不被斜线裁、不拆开；
 *   3D 只给卡片、手机 / 显示器外壳和玻璃板（立方体、翻牌、开门、折起、卡堆里的空板）。透视中心在画面正中（f = 1.15 × 长边）。
 *   tfHostDraws() 记下最近一帧主画面的画法，审核图 mode=host 用它核对。
 * - 卡片区域都在字幕带以上（竖屏 y + h ≤ 0.78H，横屏 ≤ 0.86H）。layIn / layOut = 切入 / 切出秒数（0 = 直接到位）。
 * - 主画面接力：隐藏参数 prevLayout = 前一段的版式（工具写，前一段 layOut 写 0）。两种都是 morph 版式时，主画面在 layIn 秒里
 *   从前一种停稳的窗口（框、圆角、描边、脸取景）直接移到这一种，不先回全屏；没有 prevLayout 时和原来一样。
 *   卡片时间窗默认 layIn × 0.4（接力时 × 0.6）到 D − layOut：上一张卡离场完主画面才动，主画面快到位下一张卡才入场。
 */
import { solveHostCrop, drawHostCrop } from './hostFraming'
import type { MotionParamDef, MotionValues } from './motionParams'
import { clamp, E, fam, lerp, mixColor, rgba } from './motionLib/kit'
import { C, R as Rng, Sel, T } from './fxWgKit'
import { drawMesh } from './mg/mesh'
import { acquireSurface, canUseSurfaces, releaseSurface, type Surface } from './mg/surface'
import { paintStage, TF_STAGES } from './fxEb7TfStage'
import { chain, mApply, mRot, mRotAt, mRx, mRy, mT, STAGE_COLOR, type Box, type CardO, type Mat, type P2, type TfFamily, type TfFit, type V3 } from './fxEb7TfKit'

// ── 主画面：去黑边、人脸 ─────────────────────────────────────────────

type Src = CanvasImageSource & { width: number; height: number }
const CONTENT = new Map<string, { w: number; h: number; b: Box }>()
let probe: HTMLCanvasElement | null = null

function p90(vals: number[]): number {
  vals.sort((a, b) => a - b)
  return vals[Math.min(vals.length - 1, Math.floor(vals.length * 0.9))]
}

/** 主画面里真正有画面的那块（快照像素坐标）：去掉左右 / 上下对称的黑边（透明也算黑） */
export function hostContent(snap: Src, key?: string): Box {
  const W = snap.width
  const H = snap.height
  const full: Box = { x: 0, y: 0, w: W, h: H }
  if (key) {
    const hit = CONTENT.get(key)
    if (hit && hit.w === W && hit.h === H) return hit.b
  }
  if (typeof document === 'undefined' || W < 8 || H < 8) return full
  const sw = 96
  const sh = Math.max(8, Math.round((sw * H) / W))
  probe ??= document.createElement('canvas')
  probe.width = sw
  probe.height = sh
  const g = probe.getContext('2d', { willReadFrequently: true })
  if (!g) return full
  let d: Uint8ClampedArray
  try {
    g.clearRect(0, 0, sw, sh)
    g.drawImage(snap, 0, 0, sw, sh)
    d = g.getImageData(0, 0, sw, sh).data
  } catch {
    return full
  }
  const lum = (i: number): number => (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) * (d[i + 3] / 255)
  const col: number[] = []
  for (let x = 0; x < sw; x += 1) {
    const v: number[] = []
    for (let y = 0; y < sh; y += 1) v.push(lum((y * sw + x) * 4))
    col.push(p90(v))
  }
  const row: number[] = []
  for (let y = 0; y < sh; y += 1) {
    const v: number[] = []
    for (let x = 0; x < sw; x += 1) v.push(lum((y * sw + x) * 4))
    row.push(p90(v))
  }
  const thr = 16
  const span = (a: number[]): [number, number] | null => {
    let i0 = 0
    while (i0 < a.length && a[i0] <= thr) i0 += 1
    let i1 = a.length - 1
    while (i1 >= 0 && a[i1] <= thr) i1 -= 1
    return i1 >= i0 ? [i0, i1] : null
  }
  const sx = span(col)
  const sy = span(row)
  if (!sx || !sy) return full
  // 只认对称的暗条（差 3 格以内），而且内容至少占三成
  const symX = Math.abs(sx[0] - (sw - 1 - sx[1])) <= 3 && sx[1] - sx[0] + 1 >= sw * 0.3
  const symY = Math.abs(sy[0] - (sh - 1 - sy[1])) <= 3 && sy[1] - sy[0] + 1 >= sh * 0.3
  const x0 = symX ? ((sx[0] + 0.6) / sw) * W : 0
  const x1 = symX ? ((sx[1] + 0.4) / sw) * W : W
  const y0 = symY ? ((sy[0] + 0.6) / sh) * H : 0
  const y1 = symY ? ((sy[1] + 0.4) / sh) * H : H
  const b: Box = { x: x0, y: y0, w: Math.max(1, x1 - x0), h: Math.max(1, y1 - y0) }
  if (key) {
    if (CONTENT.size > 64) CONTENT.clear()
    CONTENT.set(key, { w: W, h: H, b })
  }
  return b
}

/** 人脸在内容框里的位置：fx / fy = 脸中心（0..1），fh = 脸高占内容框高的比例 */
export type Focus = { fx: number; fy: number; fh: number; known: boolean; softBounds?: boolean; measured?: Box; faceAt?: number }
export const DEFAULT_FOCUS: Focus = { fx: 0.5, fy: 0.44, fh: 0.2, known: false }

/** face = 源画面 0..1 的人脸框；box = 源画面画在快照里的位置（不知道就是整张） */
export function hostFocus(face: Box | undefined, content: Box, box: Box): Focus {
  if (!face || face.w < 0.01 || face.h < 0.01) return DEFAULT_FOCUS
  const cx = box.x + (face.x + face.w / 2) * box.w
  const cy = box.y + (face.y + face.h / 2) * box.h
  return {
    fx: clamp((cx - content.x) / content.w, 0.05, 0.95),
    fy: clamp((cy - content.y) / content.h, 0.05, 0.95),
    fh: clamp((face.h * box.h) / content.h, 0.04, 0.8),
    measured: (face as Box & { body?: unknown }).body ? undefined : { x: box.x + face.x * box.w, y: box.y + face.y * box.h, w: face.w * box.w, h: face.h * box.h },
    known: true
  }
}

/** 主画面铺进 dst 时从内容框里裁哪块（按人脸取景；faceFrac = 脸高占窗口高的比例，不写就只按 zoom 推近） */
export function hostCrop(content: Box, dst: Box, f: Focus, zoom = 1, faceFrac = 0): Box {
  if (f.measured) return solveHostCrop(content, dst, f.measured, {
    softBounds:f.softBounds, headFrac: faceFrac > 0 ? faceFrac * 1.64 : 0, faceAt: f.faceAt ?? (faceFrac > 0 ? .42 : .5), zoom
  })
  const a = dst.w / Math.max(1, dst.h)
  let ch = content.w / content.h > a ? content.h : content.w / a
  ch /= Math.max(1, zoom)
  if (faceFrac > 0) {
    const want = (f.fh * content.h) / faceFrac
    ch = Math.min(ch, Math.max(want, content.h * (f.known ? 0.25 : 0.45)))
  }
  const cw = Math.min(content.w, ch * a)
  ch = cw / a
  const cx = content.x + f.fx * content.w
  const cy = content.y + (f.fy + (faceFrac > 0 ? 0.12 * (ch / content.h) : 0)) * content.h
  return {
    x: clamp(cx - cw / 2, content.x, content.x + content.w - cw),
    y: clamp(cy - ch / 2, content.y, content.y + content.h - ch),
    w: cw,
    h: ch
  }
}

function rrect(c: CanvasRenderingContext2D, b: Box, r: number): void {
  const rr = Math.max(0, Math.min(r, b.w / 2, b.h / 2))
  c.beginPath()
  c.moveTo(b.x + rr, b.y)
  c.arcTo(b.x + b.w, b.y, b.x + b.w, b.y + b.h, rr)
  c.arcTo(b.x + b.w, b.y + b.h, b.x, b.y + b.h, rr)
  c.arcTo(b.x, b.y + b.h, b.x, b.y, rr)
  c.arcTo(b.x, b.y, b.x + b.w, b.y, rr)
  c.closePath()
}

export type HostO = { zoom?: number; faceFrac?: number; radius?: number; alpha?: number; dim?: number; blur?: number; border?: number; borderColor?: string; shadow?: number }

/** 把主画面（去黑边、按人脸取景）画进 dst 窗口 */
export function drawHost(c: CanvasRenderingContext2D, snap: Src | null, content: Box | null, dst: Box, f: Focus, o: HostO = {}): void {
  const a = clamp(o.alpha ?? 1, 0, 1)
  if (a <= 0.003 || dst.w < 2 || dst.h < 2) return
  c.save()
  c.globalAlpha *= a
  const r = o.radius ?? 0
  if ((o.shadow ?? 0) > 0) {
    c.save()
    c.shadowColor = `rgba(0,0,0,${clamp(o.shadow ?? 0, 0, 1) * 0.5})`
    c.shadowBlur = Math.min(dst.w, dst.h) * 0.08
    c.shadowOffsetY = Math.min(dst.w, dst.h) * 0.03
    c.fillStyle = '#000'
    rrect(c, dst, r)
    c.fill()
    c.restore()
  }
  c.save()
  rrect(c, dst, r)
  c.clip()
  if (snap && content) {
    const s = hostCrop(content, dst, f, o.zoom ?? 1, o.faceFrac ?? 0)
    if ((o.blur ?? 0) > 0.3) c.filter = `blur(${(o.blur ?? 0).toFixed(1)}px)`
    const pad = (o.blur ?? 0) * 2
    drawHostCrop(c, snap, content, s, { x: dst.x - pad, y: dst.y - pad, w: dst.w + pad * 2, h: dst.h + pad * 2 })
    c.filter = 'none'
  } else {
    const g = c.createLinearGradient(0, dst.y, 0, dst.y + dst.h)
    g.addColorStop(0, '#6B7686')
    g.addColorStop(1, '#3A4250')
    c.fillStyle = g
    c.fillRect(dst.x, dst.y, dst.w, dst.h)
    c.fillStyle = '#C9D2DD'
    const u = Math.min(dst.w, dst.h)
    c.beginPath()
    c.ellipse(dst.x + dst.w / 2, dst.y + dst.h * 0.42, u * 0.13, u * 0.16, 0, 0, Math.PI * 2)
    c.ellipse(dst.x + dst.w / 2, dst.y + dst.h * 1.02, u * 0.34, u * 0.4, 0, 0, Math.PI * 2)
    c.fill()
  }
  if ((o.dim ?? 0) > 0.003) {
    c.fillStyle = `rgba(0,0,0,${clamp(o.dim ?? 0, 0, 1).toFixed(3)})`
    c.fillRect(dst.x, dst.y, dst.w, dst.h)
  }
  c.restore()
  if ((o.border ?? 0) > 0.05) {
    c.strokeStyle = o.borderColor ?? '#FFFFFF'
    c.lineWidth = o.border ?? 0
    rrect(c, dst, r)
    c.stroke()
  }
  c.restore()
}

// ── 3D 小工具：主画面面板（屏幕像素 + z，透视中心在画面正中） ─────────

type Cam = { cx: number; cy: number; f: number }
const camOf = (W: number, H: number): Cam => ({ cx: W / 2, cy: H / 2, f: 1.15 * Math.max(W, H) })
const camAt = (W: number, H: number, R: Box): Cam => ({ cx: R.x + R.w / 2, cy: R.y + R.h / 2, f: 1.15 * Math.max(W, H) })
function proj(cam: Cam, p: V3): P2 | null {
  const d = cam.f + p[2]
  if (d < cam.f * 0.08) return null
  const s = cam.f / d
  return { x: cam.cx + (p[0] - cam.cx) * s, y: cam.cy + (p[1] - cam.cy) * s }
}
/** 面板映射：局部 (−w/2..w/2, −h/2..h/2, 0) 经 M 到世界、再投影；u / v = 0..1 */
const panelMap = (cam: Cam, M: Mat, w: number, h: number) => (u: number, v: number): P2 | null => proj(cam, mApply(M, [(u - 0.5) * w, (v - 0.5) * h, 0]))
/** 面板法线朝镜头的程度（1 = 正对，0 = 侧着，< 0 背对） */
function facing(cam: Cam, M: Mat): number {
  const n: V3 = [-M[2], -M[6], -M[10]]
  const c: V3 = [M[3] - cam.cx, M[7] - cam.cy, M[11] + cam.f]
  const l = Math.hypot(c[0], c[1], c[2]) || 1
  return -(n[0] * c[0] + n[1] * c[1] + n[2] * c[2]) / l
}

/** 圆角矩形轮廓（uv 0..1） */
function rrUV(w: number, h: number, r: number): Array<[number, number]> {
  const rr = clamp(r, 0, Math.min(w, h) / 2)
  if (rr < 0.5) return [[0, 0], [1, 0], [1, 1], [0, 1]]
  const out: Array<[number, number]> = []
  const seg = 6
  const corner = (cx: number, cy: number, a0: number): void => {
    for (let i = 0; i <= seg; i += 1) {
      const a = a0 + (i / seg) * (Math.PI / 2)
      out.push([(cx + rr * Math.cos(a)) / w, (cy + rr * Math.sin(a)) / h])
    }
  }
  corner(w - rr, rr, -Math.PI / 2)
  corner(w - rr, h - rr, 0)
  corner(rr, h - rr, Math.PI / 2)
  corner(rr, rr, Math.PI)
  return out
}

function pathPts(g: CanvasRenderingContext2D, pts: P2[]): void {
  g.beginPath()
  pts.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)))
  g.closePath()
}

const devScale = (c: CanvasRenderingContext2D): number => {
  try {
    const m = c.getTransform()
    return Math.sqrt(Math.abs(m.a * m.d - m.b * m.c)) || 1
  } catch {
    return 1
  }
}

type Tex = { img: CanvasImageSource; src: Box }
type MeshO = { outline?: Array<[number, number]>; alpha?: number; shade?: number; light?: number; border?: number; borderColor?: string; shadow?: number; nx?: number; ny?: number }

/** 把贴图按 map 贴成一块透视面板（裁成轮廓、上明暗、描边、投影） */
function meshPanel(c: CanvasRenderingContext2D, tex: Tex, map: (u: number, v: number) => P2 | null, o: MeshO = {}): P2[] | null {
  const a = clamp(o.alpha ?? 1, 0, 1)
  if (a <= 0.003) return null
  const ol = (o.outline ?? [[0, 0], [1, 0], [1, 1], [0, 1]]).map(([u, v]) => map(u, v))
  if (ol.some((p) => !p)) return null
  const pts = ol as P2[]
  const draw = (g: CanvasRenderingContext2D): void => {
    if ((o.shadow ?? 0) > 0.003) {
      g.save()
      let x0 = Infinity
      let x1 = -Infinity
      let y0 = Infinity
      let y1 = -Infinity
      for (const p of pts) {
        x0 = Math.min(x0, p.x)
        x1 = Math.max(x1, p.x)
        y0 = Math.min(y0, p.y)
        y1 = Math.max(y1, p.y)
      }
      const u = Math.min(x1 - x0, y1 - y0)
      g.shadowColor = `rgba(0,0,0,${(0.5 * clamp(o.shadow ?? 0, 0, 1)).toFixed(3)})`
      g.shadowBlur = u * 0.08 * devScale(g)
      g.shadowOffsetY = u * 0.03
      g.fillStyle = '#000'
      pathPts(g, pts)
      g.fill()
      g.restore()
    }
    g.save()
    pathPts(g, pts)
    g.clip()
    drawMesh(g, tex.img, tex.src, o.nx ?? 8, o.ny ?? 6, map, { inflate: 0.6 })
    g.restore()
    if ((o.shade ?? 0) > 0.004 || (o.light ?? 0) > 0.004) {
      g.save()
      g.fillStyle = (o.shade ?? 0) > 0.004 ? `rgba(0,0,0,${clamp(o.shade ?? 0, 0, 0.9).toFixed(3)})` : `rgba(255,255,255,${clamp(o.light ?? 0, 0, 0.5).toFixed(3)})`
      pathPts(g, pts)
      g.fill()
      g.restore()
    }
    if ((o.border ?? 0) > 0.05) {
      g.save()
      g.strokeStyle = o.borderColor ?? '#FFFFFF'
      g.lineWidth = o.border ?? 0
      g.lineJoin = 'round'
      pathPts(g, pts)
      g.stroke()
      g.restore()
    }
  }
  if (a < 0.995 && canUseSurfaces()) {
    const s = acquireSurface(c.canvas.width, c.canvas.height)
    try {
      s.ctx.setTransform(c.getTransform())
      draw(s.ctx)
      c.save()
      c.setTransform(1, 0, 0, 1, 0, 0)
      c.globalAlpha *= a
      c.drawImage(s.canvas, 0, 0, s.w, s.h, 0, 0, s.w, s.h)
      c.restore()
    } finally {
      releaseSurface(s)
    }
  } else draw(c)
  return pts
}

/** 投影点的外框（裁进画面） */
function ptsBox(pts: Array<P2 | null>, W: number, H: number): Box | null {
  let x0 = Infinity
  let y0 = Infinity
  let x1 = -Infinity
  let y1 = -Infinity
  for (const p of pts) {
    if (!p) continue
    x0 = Math.min(x0, p.x)
    y0 = Math.min(y0, p.y)
    x1 = Math.max(x1, p.x)
    y1 = Math.max(y1, p.y)
  }
  if (!Number.isFinite(x0)) return null
  x0 = clamp(x0, 0, W)
  x1 = clamp(x1, 0, W)
  y0 = clamp(y0, 0, H)
  y1 = clamp(y1, 0, H)
  return x1 - x0 > 1 && y1 - y0 > 1 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null
}

// ── 版式表 ───────────────────────────────────────────────────────────

export type TfLayCat = 'full' | 'overlay' | 'split' | 'pip' | 'host3d' | 'card3d'
/** 前后：host = 主画面压在卡片上（小窗 / 门 / 折页），card = 卡片压在主画面上，side = 并排不重叠 */
export type TfFront = 'host' | 'card' | 'side'
export type TfLayout = {
  id: string
  cn: string
  cat: TfLayCat
  desc: string
  fit: TfFit[]
  /** 露出舞台底（舞台参数挂在这些版式上） */
  stage: boolean
  /** 主画面压暗 / 虚化参数挂在这些版式上 */
  host: boolean
  /** 要下面的口播画面（false = 主画面不出现） */
  needsHost: boolean
  front: TfFront
  /** 能接力：主画面是一块普通窗口，相邻两段都是 morph 版式时主画面从上一种的窗口直接移过来（prevLayout） */
  morph: boolean
  note: string
}

/** 能接力的版式（主画面是一块普通的正窗口；其余的主画面装在手机 / 显示器里、绕圈、或者整个淡出，接力会跳，还是先回全屏） */
const MORPH_LAYS = new Set([
  'overlay-side', 'overlay-lower', 'overlay-corner', 'glass-panel', 'spotlight', 'hologram',
  'split-half', 'split-book', 'split-diagonal', 'split-third', 'split-swap',
  'pip-corner', 'pip-tilt', 'pip-circle', 'pip-strip',
  'host-panel', 'host-push', 'host-floor', 'ticker-band', 'card-carousel', 'card-desk', 'card-wall'
])

const L = (id: string, cn: string, cat: TfLayCat, desc: string, fit: TfFit[], stage: boolean, host: boolean, front: TfFront, needsHost = true): TfLayout => ({
  id, cn, cat, desc, fit, stage, host, needsHost, front, morph: MORPH_LAYS.has(id),
  note: `配别的卡片：用那张卡的视频效果，参数「版式」选「${cn}」`
})

export const TF_LAYOUTS: TfLayout[] = [
  L('full-stage', '整屏·透视地台', 'full', '主画面后退变暗消失，卡片立在整屏舞台上（盖住跳剪、换段落时用）', ['any'], true, false, 'card', false),
  L('full-dof', '整屏·景深', 'full', '主画面全屏虚化压暗当背景，卡片浮在前景', ['any'], false, false, 'card'),
  L('overlay-side', '侧边浮卡', 'overlay', '主画面全屏不动，卡片浮在人的一侧（横屏左 / 右，竖屏下半），从外侧滑进来', ['tall', 'any'], false, true, 'card'),
  L('overlay-lower', '下三分之一浮卡', 'overlay', '主画面全屏，卡片在字幕上方的下三分之一，由下立起', ['wide'], false, true, 'card'),
  L('overlay-corner', '角落小卡', 'overlay', '主画面全屏，小卡片从画面一角翻出来（横屏右上、竖屏头顶上方）', ['any'], false, true, 'card'),
  L('overlay-top', '上方浮卡', 'overlay', '主画面下移让出上方，卡片从上面落下来成一条横卡', ['wide'], true, true, 'card'),
  L('glass-panel', '毛玻璃半屏', 'overlay', '一块磨砂玻璃从一侧推进来盖住半屏（透出后面的主画面），卡片在玻璃上', ['any'], false, true, 'card'),
  L('spotlight', '聚光', 'overlay', '主画面压暗，只留卡片那块光斑', ['any'], false, true, 'card'),
  L('split-half', '对半分屏', 'split', '主画面占一半（横屏左右、竖屏上下），卡片在另一半的舞台上', ['any', 'wide', 'dense'], true, true, 'side'),
  L('split-book', '书本对开', 'split', '主画面正着占一页，卡片那页朝中缝内倾，切入时像书一样打开', ['any'], true, true, 'side'),
  L('split-diagonal', '斜切分屏', 'split', '一条斜线把画面切成两块，主画面是斜线一侧正着的窗口，卡片在另一块', ['any'], true, true, 'side'),
  L('split-third', '三七分', 'split', '主画面收成窄条（横屏左 30%、竖屏上 30%），卡片占宽的那块', ['dense'], true, true, 'side'),
  L('split-push', '推入分屏', 'split', '卡片从侧面推进来，把主画面整体推到一边', ['wide'], true, true, 'side'),
  L('split-swap', '分屏换位', 'split', '先对半分屏，片段中途主画面和卡片对调位置', ['any'], true, true, 'side'),
  L('pip-corner', '小窗·角落', 'pip', '主画面缩成角落小窗压在上面，卡片整屏在下层', ['any', 'wide', 'dense'], true, true, 'host'),
  L('pip-tilt', '小窗·斜卡', 'pip', '主画面缩成正着的角落小窗，后面的卡片带 3D 倾角朝小窗转', ['any'], true, true, 'host'),
  L('pip-circle', '圆形头像窗', 'pip', '主画面收成按脸取景的圆形头像窗', ['any'], true, true, 'host'),
  L('pip-phone', '手机竖窗', 'pip', '主画面装进一部正对镜头的 3D 手机立在旁边，卡片朝手机侧转', ['tall'], true, true, 'side'),
  L('pip-monitor', '显示器窗', 'pip', '主画面装进一台正对镜头的 3D 显示器（横屏在左、竖屏在上），卡片在旁边朝显示器侧转', ['any'], true, true, 'side'),
  L('pip-strip', '条带窗', 'pip', '主画面收成胶片条带（竖屏上方横条、横屏左侧竖条），卡片占其余', ['dense'], true, true, 'side'),
  L('pip-orbit', '环绕小窗', 'pip', '主画面小窗绕卡片转半圈停到一侧', ['any'], true, true, 'host'),
  L('host-panel', '侧立卡片', 'host3d', '主画面正着放一边，卡片面板朝主画面斜着立', ['any'], true, true, 'side'),
  L('host-push', '后退景深', 'host3d', '主画面正着往后退、变小变暗，卡片飞到前景', ['any'], true, true, 'card'),
  L('host-floor', '台面倒影', 'host3d', '主画面立在反光台面上带倒影，卡片悬在上方', ['wide'], true, true, 'side'),
  L('host-cube', '立方体转面', 'full', '主画面正着缩小淡出，一块玻璃立方体转 90°，卡片那一面转到正面', ['any'], true, true, 'card'),
  L('host-flip', '翻牌', 'full', '主画面正着缩小淡出，一张玻璃牌翻过去，卡片在牌的背面', ['any'], true, true, 'card'),
  L('host-door', '开门', 'full', '主画面正着缩小淡出，两扇玻璃门向外打开，卡片在门后', ['any'], true, true, 'card'),
  L('host-fold', '折起', 'full', '主画面正着缩小淡出，一块玻璃板像纸一样折起来，露出卡片', ['wide'], true, true, 'card'),
  L('host-stack', '卡堆抽出', 'host3d', '主画面正着当卡堆最前面一张，卡片从卡堆后面抽到前面', ['any'], true, true, 'card'),
  L('card-carousel', '旋转木马', 'card3d', '卡片在一圈卡环上转到正面，主画面是旁边的小窗', ['any'], true, true, 'host'),
  L('card-desk', '桌面俯视', 'card3d', '卡片平放在透视桌面上，主画面在上方小窗', ['wide'], true, true, 'host'),
  L('card-wall', '巨墙', 'card3d', '卡片挂在后面一面透视大墙上，主画面是前景小窗', ['dense'], true, true, 'host'),
  L('hologram', '全息投影', 'overlay', '主画面全屏，卡片从底座投射升起，带扫描线', ['any'], false, true, 'card'),
  L('zoom-through', '穿越', 'full', '卡片由小到满屏，最后镜头推进穿过卡片回到主画面', ['any'], true, true, 'card'),
  L('ticker-band', '滚动条带', 'overlay', '主画面上移缩小，卡片在旁边（竖屏在下面），底部一条 3D 滚动条带滚着要点文字', ['wide', 'any'], true, true, 'side')
]
const LAY = new Map(TF_LAYOUTS.map((l) => [l.id, l]))
export const LAYOUT_OPTIONS: Array<[string, string]> = TF_LAYOUTS.map((l) => [l.id, l.cn])
export const tfLayout = (id: string): TfLayout | undefined => LAY.get(id)

// ── 版式参数（每个只挂在用得上的版式上；lays 的第一项要是横屏下拧了会动的那种，体检按它试） ──

type LP = { def: MotionParamDef; lays: string[]; also?: MotionParamDef['when'] }
const ids = (f: (l: TfLayout) => boolean): string[] => TF_LAYOUTS.filter(f).map((l) => l.id)
const first = (a: string, list: string[]): string[] => [a, ...list.filter((x) => x !== a)]
const STAGE_LAYS = ids((l) => l.stage)
const HOST_LAYS = first('overlay-side', ids((l) => l.host))
const ZOOM_LAYS = first('overlay-side', ids((l) => l.needsHost))
const SIDE_LAYS = ['overlay-side', 'split-half', 'glass-panel', 'spotlight', 'hologram', 'split-book', 'split-diagonal', 'split-third', 'split-push', 'split-swap', 'host-panel']
const RATIO_LAYS = ['split-half', 'split-book', 'split-diagonal', 'split-push', 'split-swap']
const PIPSIZE_LAYS = ['pip-corner', 'pip-tilt', 'pip-circle', 'pip-orbit', 'card-carousel', 'card-desk', 'card-wall']
const PIPCORNER_LAYS = ['pip-corner', 'pip-tilt', 'pip-circle']
const PIPRADIUS_LAYS = ['pip-corner', 'pip-tilt', 'pip-strip', 'pip-orbit', 'card-carousel', 'card-desk', 'card-wall']
const PIPBORDER_LAYS = ['pip-corner', 'pip-tilt', 'pip-circle', 'pip-strip', 'pip-orbit', 'card-carousel', 'card-desk', 'card-wall']

function layParamList(family: TfFamily): LP[] {
  return [
    { def: Sel('stage', '舞台样式', 'look', 'grid', TF_STAGES), lays: STAGE_LAYS },
    { def: C('stageColor', '舞台底色', STAGE_COLOR[family]), lays: STAGE_LAYS },
    { def: Rng('stageFlow', '舞台流动速度', 'anim', 0, 3, 0.1, 1), lays: STAGE_LAYS, also: [{ key: 'stage', not: ['plain'] }] },
    { def: Rng('hostDim', '主画面压暗', 'look', 0, 0.8, 0.02, 0), lays: HOST_LAYS },
    { def: Rng('hostBlur', '主画面虚化', 'look', 0, 30, 1, 0, 'px'), lays: HOST_LAYS },
    { def: Rng('hostZoom', '主画面推近', 'look', 1, 2.5, 0.05, 1), lays: ZOOM_LAYS },
    {
      def: Sel('side', '放哪边（分屏类 = 主画面那边；浮卡 / 玻璃 / 聚光 / 全息 = 卡片那边）', 'look', 'auto', [
        ['auto', '自动（按人脸）'],
        ['left', '左 / 上'],
        ['right', '右 / 下']
      ]),
      lays: SIDE_LAYS
    },
    { def: Rng('splitRatio', '分屏·主画面占比', 'look', 0.35, 0.65, 0.01, 0.5), lays: RATIO_LAYS },
    { def: Rng('pipSize', '主画面小窗大小（占画面宽）', 'look', 0.16, 0.42, 0.01, 0.28), lays: PIPSIZE_LAYS },
    {
      def: Sel('pipCorner', '小窗放哪个角', 'look', 'br', [
        ['br', '右下'],
        ['bl', '左下'],
        ['tr', '右上'],
        ['tl', '左上']
      ]),
      lays: PIPCORNER_LAYS
    },
    { def: Rng('pipRadius', '小窗圆角', 'look', 0, 0.5, 0.01, 0.12), lays: PIPRADIUS_LAYS },
    { def: Rng('pipBorder', '小窗描边粗细', 'look', 0, 12, 0.5, 3, 'px'), lays: PIPBORDER_LAYS },
    { def: Rng('dofBlur', '景深·背景虚化', 'look', 4, 40, 1, 16, 'px'), lays: ['full-dof'] },
    { def: Rng('dofDim', '景深·背景压暗', 'look', 0, 0.8, 0.02, 0.4), lays: ['full-dof'] },
    {
      def: Sel('cardCorner', '角落小卡放哪个角', 'look', 'auto', [
        ['auto', '自动（人的另一边上角）'],
        ['tr', '右上'],
        ['tl', '左上'],
        ['br', '右下（字幕上方）'],
        ['bl', '左下（字幕上方）']
      ]),
      lays: ['overlay-corner']
    },
    { def: Rng('glassBlur', '玻璃磨砂程度', 'look', 4, 40, 1, 18, 'px'), lays: ['glass-panel'] },
    { def: C('glassTint', '玻璃颜色', '#0B1830'), lays: ['glass-panel'] },
    { def: Rng('glassAlpha', '玻璃着色浓度', 'look', 0, 0.9, 0.02, 0.45), lays: ['glass-panel'] },
    { def: Rng('spotDim', '聚光·周围压暗', 'look', 0.2, 0.95, 0.01, 0.7), lays: ['spotlight'] },
    { def: Rng('spotSoft', '聚光·光斑边缘柔和', 'look', 0, 1, 0.02, 0.5), lays: ['spotlight'] },
    { def: Rng('bookAngle', '卡片页倾角', 'look', 5, 35, 1, 18, '°'), lays: ['split-book'] },
    { def: Rng('cutAngle', '斜切角度', 'look', 5, 30, 1, 14, '°'), lays: ['split-diagonal'] },
    { def: Rng('thirdRatio', '三七分·主画面窄条占比', 'look', 0.2, 0.4, 0.01, 0.3), lays: ['split-third'] },
    { def: Rng('swapAt', '换位时刻（占片长）', 'anim', 0.3, 0.7, 0.01, 0.5), lays: ['split-swap'] },
    { def: Rng('pipTilt', '卡片倾角', 'look', 5, 35, 1, 18, '°'), lays: ['pip-tilt'] },
    { def: Rng('phoneTilt', '卡片朝手机侧转角度', 'look', 0, 35, 1, 16, '°'), lays: ['pip-phone'] },
    { def: Rng('monitorTilt', '卡片朝显示器侧转角度', 'look', 0, 35, 1, 14, '°'), lays: ['pip-monitor'] },
    { def: Rng('stripSize', '条带粗细（竖屏占画面高、横屏占画面宽）', 'look', 0.16, 0.34, 0.01, 0.24), lays: ['pip-strip'] },
    {
      def: Sel('orbitDir', '环绕方向', 'anim', 'front', [
        ['front', '从卡片前面绕过去'],
        ['back', '从卡片后面绕过去']
      ]),
      lays: ['pip-orbit']
    },
    { def: Rng('panelAngle', '卡片面板倾角', 'look', 10, 35, 1, 20, '°'), lays: ['host-panel'] },
    { def: Rng('pushDepth', '主画面后退深度', 'look', 0.2, 1.2, 0.02, 0.6), lays: ['host-push'] },
    { def: Rng('reflect', '台面倒影强度', 'look', 0, 1, 0.02, 0.4), lays: ['host-floor'] },
    {
      def: Sel('cubeDir', '立方体往哪转', 'anim', 'left', [
        ['left', '往左转'],
        ['right', '往右转'],
        ['up', '往上翻']
      ]),
      lays: ['host-cube']
    },
    {
      def: Sel('flipAxis', '翻牌方向', 'anim', 'y', [
        ['y', '左右翻（绕竖轴）'],
        ['x', '上下翻（绕横轴）']
      ]),
      lays: ['host-flip']
    },
    { def: Rng('doorAngle', '开门角度', 'look', 60, 100, 1, 66, '°'), lays: ['host-door'] },
    {
      def: Sel('foldEdge', '往哪边折', 'anim', 'top', [
        ['top', '往上折（卡片在下）'],
        ['bottom', '往下折（卡片在上）'],
        ['left', '往左折（卡片在右）']
      ]),
      lays: ['host-fold']
    },
    { def: Rng('stackCount', '卡堆张数（含主画面）', 'look', 2, 5, 1, 3), lays: ['host-stack'] },
    { def: Rng('carouselN', '卡环上几张卡', 'look', 3, 8, 1, 5), lays: ['card-carousel'] },
    { def: Rng('deskTilt', '桌面倾角', 'look', 15, 55, 1, 30, '°'), lays: ['card-desk'] },
    { def: Rng('wallAngle', '大墙侧转角度', 'look', 10, 45, 1, 25, '°'), lays: ['card-wall'] },
    { def: C('holoColor', '全息颜色', '#3BE0FF'), lays: ['hologram'] },
    { def: Rng('scanlines', '全息扫描线', 'look', 0, 1, 0.02, 0.5), lays: ['hologram'] },
    { def: Rng('throughAt', '穿越时刻（占片长）', 'anim', 0.5, 0.95, 0.01, 0.75), lays: ['zoom-through'] },
    { def: Rng('tickerSpeed', '条带滚动速度', 'anim', 0, 3, 0.1, 1), lays: ['ticker-band'] },
    { def: T('tickerText', '条带滚动文字', '今日要点 · 科技 · 金融 · 市值 · 算力 · 内存'), lays: ['ticker-band'] }
  ]
}

const LAY_IO: MotionParamDef[] = [
  Rng('layIn', '版式切入用时', 'anim', 0, 1.5, 0.05, 0.5, '秒'),
  Rng('layOut', '版式切出用时（穿越 = 推进穿过卡片的用时）', 'anim', 0, 1.5, 0.05, 0.4, '秒'),
  { ...T('prevLayout', '前一段的版式（工具写，主画面从那里接过来）', ''), hidden: true }
]

/** 卡片视频效果的版式参数：「版式」下拉 + 各版式参数（只在用得上的版式显示） */
export function layoutParams(def: string, family: TfFamily): MotionParamDef[] {
  return [
    Sel('layout', '版式', 'look', LAY.has(def) ? def : 'pip-corner', LAYOUT_OPTIONS),
    ...layParamList(family).map((p) => ({ ...p.def, when: [{ key: 'layout', is: p.lays }, ...(p.also ?? [])] })),
    ...LAY_IO
  ]
}

/** 固定一种版式的效果（fx-eb7t-lay-<id>）：只要这一种用得上的参数，不挂「版式」条件 */
export function layoutParamsOf(id: string, family: TfFamily): MotionParamDef[] {
  return [
    ...layParamList(family)
      .filter((p) => p.lays.includes(id))
      .map((p) => (p.also?.length ? { ...p.def, when: p.also } : p.def)),
    ...LAY_IO
  ]
}

// ── 几何 + 画法步骤 ─────────────────────────────────────────────────

/** 画卡片：g = 画到哪（全息要先画进离屏面），R = 卡片区域，t / D = 卡片自己的秒和片长，o = 版式给的额外姿态 */
export type DrawCard = (g: CanvasRenderingContext2D, R: Box, t: number, D: number, o?: CardO) => void

export type LayoutPaint = {
  family: TfFamily
  accent: string
  accent2: string
  /** 这一层快照（口播画面）；null = 缩略图 / 没有画面，画示意人形 */
  snap: Src | null
  /** 快照里源画面的位置（人脸换算用） */
  box: Box
  face?: Box
  clipId?: string
}

type LayCtx = {
  c: CanvasRenderingContext2D
  W: number
  H: number
  U: number
  v: MotionValues
  t: number
  D: number
  o: LayoutPaint
  content: Box | null
  f: Focus
  cam: Cam
  g: LayGeom
  drawCard: DrawCard
  surfs: Surface[]
}
type Op = (x: LayCtx) => void

export type LayGeom = {
  /** 卡片区域（这一刻） */
  card: Box
  /** 主画面在画面上占的框（3D 面板 = 投影外框裁进画面；null = 不画） */
  host: Box | null
  hostA: number
  hostR: number
  hostBorder: number
  /** 主画面压在卡片上面 */
  hostOver: boolean
  stageA: number
  /** 取景：脸高占窗口高（0 = 只铺满） */
  faceFrac: number
  /** 版式进度：0 = 主画面全屏，1 = 落位 */
  k: number
  /** 卡片在片段里的起止秒 */
  cardT0: number
  cardT1: number
  /** 分屏分割线（画面坐标，null = 没有） */
  divider: [number, number, number, number] | null
  /** 画法步骤（按顺序画） */
  ops: Op[]
}

const num = (v: MotionValues, k: string, d: number): number => {
  const x = v[k]
  return typeof x === 'number' && Number.isFinite(x) ? x : typeof x === 'string' && x.trim() && Number.isFinite(Number(x)) ? Number(x) : d
}
const str = (v: MotionValues, k: string, d: string): string => (typeof v[k] === 'string' && v[k] ? String(v[k]) : d)
const lerpBox = (a: Box, b: Box, k: number): Box => ({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), w: lerp(a.w, b.w, k), h: lerp(a.h, b.h, k) })
const fr = (W: number, H: number, x0: number, y0: number, x1: number, y1: number): Box => ({ x: x0 * W, y: y0 * H, w: (x1 - x0) * W, h: (y1 - y0) * H })
const shift = (b: Box, dx: number, dy: number): Box => ({ x: b.x + dx, y: b.y + dy, w: b.w, h: b.h })
const center = (b: Box, s: number): Box => ({ x: b.x + (b.w * (1 - s)) / 2, y: b.y + (b.h * (1 - s)) / 2, w: b.w * s, h: b.h * s })
const c01 = (x: number): number => clamp(x, 0, 1)

type Q = {
  id: string
  W: number
  H: number
  P: boolean
  U: number
  v: MotionValues
  t: number
  D: number
  k: number
  kIn: number
  kOut: number
  layIn: number
  layOut: number
  content: Box | null
  f: Focus
  /** 主画面全屏铺满时脸在画面上的位置（0..1）和脸高（占画面高） */
  face: { x: number; y: number; h: number }
  full: Box
  band: number
  n: (key: string, d: number) => number
  s: (key: string, d: string) => string
  /** 接力：前一种版式停稳时的主画面窗口（框、圆角、描边、脸取景）；null = 从全屏切入 */
  from: { box: Box; r: number; bd: number; ff: number } | null
}

type HK = { box: Box; r: number; bd: number; ff: number; sh: number }
/** 主画面窗口这一刻：接力时切入那 layIn 秒按 kIn 从 q.from 移到停稳的窗口，否则按 k 从全屏缩过去。r / bd / ff = 停稳时的圆角 / 描边 / 脸取景，sh = 投影 */
function hk(q: Q, target: Box, r: number, bd: number, ff: number): HK {
  const fm = q.from
  if (fm && q.t < q.layIn) {
    const e = q.kIn
    return { box: lerpBox(fm.box, target, e), r: lerp(fm.r, r, e), bd: lerp(fm.bd, bd, e), ff: lerp(fm.ff, ff, e), sh: 1 }
  }
  const k = q.k
  return { box: lerpBox(q.full, target, k), r: r * k, bd: bd * k, ff: ff * k, sh: k }
}
/** hk 的窗口交给 opHost 的圆角 / 描边 / 脸取景 */
const hkO = (h: HK): HostO => ({ radius: h.r, border: h.bd, faceFrac: h.ff })
/** hk 的窗口写进版式几何（下一段接力时从这里接） */
const hkG = (h: HK): { host: Box; hostR: number; hostBorder: number; faceFrac: number } => ({ host: h.box, hostR: h.r, hostBorder: h.bd, faceFrac: h.ff })

function faceOnScreen(W: number, H: number, content: Box | null, f: Focus): { x: number; y: number; h: number } {
  if (!content) return { x: f.fx, y: f.fy, h: f.fh }
  const s = hostCrop(content, { x: 0, y: 0, w: W, h: H }, f)
  return {
    x: c01((content.x + f.fx * content.w - s.x) / s.w),
    y: c01((content.y + f.fy * content.h - s.y) / s.h),
    h: (f.fh * content.h) / s.h
  }
}

// 画法步骤的零件

/** 合并取景参数（没写的项不覆盖） */
function mergeHO(a: HostO, b: HostO): HostO {
  const o: Record<string, unknown> = { ...a }
  for (const [k, v] of Object.entries(b)) if (v !== undefined) o[k] = v
  return o as HostO
}
const hoBase = (x: LayCtx): HostO => ({ zoom: num(x.v, 'hostZoom', 1), dim: num(x.v, 'hostDim', 0), blur: num(x.v, 'hostBlur', 0) * x.U })
const opStage = (a = 1, clip?: Box): Op => (x) => {
  if (a <= 0.003) return
  x.c.save()
  if (clip) {
    x.c.beginPath()
    x.c.rect(clip.x, clip.y, clip.w, clip.h)
    x.c.clip()
  }
  x.c.globalAlpha *= a
  paintStage(x.c, x.W, x.H, str(x.v, 'stage', 'grid'), { color: str(x.v, 'stageColor', STAGE_COLOR[x.o.family]), accent: x.o.accent, accent2: x.o.accent2, flow: num(x.v, 'stageFlow', 1), t: x.t })
  x.c.restore()
}
/** 主画面这一帧是怎么画的（审核用：flat = 正的平面窗口，mesh = 贴到透视网格；clip = 再裁的形状；sub = 拆成几块子贴图） */
export type TfHostDraw = { kind: 'flat' | 'mesh'; clip: 'none' | 'rect' | 'poly'; sub: boolean }
let HOST_DRAWS: TfHostDraw[] = []
/** 上一次 paintLayout 里主画面的画法记录 */
export const tfHostDraws = (): TfHostDraw[] => HOST_DRAWS
const axisClip = (pts: P2[]): boolean => pts.every((p, i) => {
  const n = pts[(i + 1) % pts.length]
  return Math.abs(p.x - n.x) < 0.01 || Math.abs(p.y - n.y) < 0.01
})
/** 平面主画面窗口（clip = 再裁一个多边形，推入分屏用） */
const opHost = (dst: Box, ho: HostO = {}, clip?: P2[]): Op => (x) => {
  HOST_DRAWS.push({ kind: 'flat', clip: !clip ? 'none' : axisClip(clip) ? 'rect' : 'poly', sub: false })
  if (clip) {
    x.c.save()
    pathPts(x.c, clip)
    x.c.clip()
  }
  drawHost(x.c, x.o.snap, x.content, dst, x.f, mergeHO({ borderColor: x.o.accent, ...hoBase(x) }, ho))
  if (clip) x.c.restore()
}
const opCard = (R: Box, co?: CardO): Op => (x) => {
  const { cardT0, cardT1 } = x.g
  if (x.t >= cardT0 && x.t <= cardT1) x.drawCard(x.c, R, x.t - cardT0, cardT1 - cardT0, co)
}
const opDivider = (seg: [number, number, number, number], a: number): Op => (x) => {
  if (a <= 0.01) return
  const [x0, y0, x1, y1] = seg
  const mx = (x0 + x1) / 2
  const my = (y0 + y1) / 2
  x.c.save()
  x.c.strokeStyle = rgba(x.o.accent, 0.8 * a)
  x.c.lineWidth = Math.max(1.5, Math.min(x.W, x.H) * 0.004)
  x.c.shadowColor = x.o.accent
  x.c.shadowBlur = Math.min(x.W, x.H) * 0.02
  x.c.beginPath()
  x.c.moveTo(mx + (x0 - mx) * a, my + (y0 - my) * a)
  x.c.lineTo(mx + (x1 - mx) * a, my + (y1 - my) * a)
  x.c.stroke()
  x.c.restore()
}
/** 主画面按取景画进 w × h 的离屏面（台面倒影用） */
function hostTex(x: LayCtx, w: number, h: number, ho: HostO = {}): Tex | null {
  if (!canUseSurfaces() || w < 2 || h < 2) return null
  const ds = devScale(x.c)
  const sw = Math.round(clamp(w * ds, 2, 2600))
  const sh = Math.round(clamp(h * ds, 2, 2600))
  const s = acquireSurface(sw, sh)
  x.surfs.push(s)
  s.ctx.setTransform(sw / w, 0, 0, sh / h, 0, 0)
  drawHost(s.ctx, x.o.snap, x.content, { x: 0, y: 0, w, h }, x.f, { ...mergeHO(hoBase(x), ho), radius: 0, border: 0, shadow: 0, alpha: 1 })
  return { img: s.canvas, src: { x: 0, y: 0, w: sw, h: sh } }
}
/** 面板四角的投影（版式几何检查用） */
function panelBox(cam: Cam, M: Mat, w: number, h: number, W: number, H: number): Box | null {
  const m = panelMap(cam, M, w, h)
  return ptsBox([m(0, 0), m(1, 0), m(1, 1), m(0, 1)], W, H)
}
/** 不旋转的面板（M 只有平移）投影出来的正矩形，不裁进画面（主画面窗口装进手机 / 显示器 / 卡堆时用） */
function flatBox(cam: Cam, M: Mat, w: number, h: number): Box {
  const m = panelMap(cam, M, w, h)
  const a = m(0, 0)
  const b = m(1, 1)
  return a && b ? { x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y } : { x: M[3] - w / 2, y: M[7] - h / 2, w, h }
}
/** 立着的玻璃板（立方体 / 翻牌转过来的那一面、卡堆里的空卡、卡环上的影子卡） */
const opPlate = (M: Mat, w: number, h: number, a: number, cam?: Cam): Op => (x) => {
  if (a <= 0.003) return
  const cm = cam ?? x.cam
  const ft = facing(cm, M)
  const m = panelMap(cm, M, w, h)
  const pts = rrUV(w, h, Math.min(w, h) * 0.04).map(([u, v]) => m(u, v))
  if (pts.some((p) => !p)) return
  const P2s = pts as P2[]
  const g = x.c
  g.save()
  g.globalAlpha *= a
  const p0 = m(0, 0) as P2
  const p1 = m(1, 1) as P2
  const gr = g.createLinearGradient(p0.x, p0.y, p1.x, p1.y)
  const back = ft < 0
  gr.addColorStop(0, back ? 'rgba(10,16,30,0.9)' : rgba(mixColor(x.o.accent, '#0B1428', 0.78), 0.86))
  gr.addColorStop(1, back ? 'rgba(4,8,16,0.92)' : 'rgba(6,12,24,0.9)')
  g.fillStyle = gr
  pathPts(g, P2s)
  g.fill()
  g.strokeStyle = rgba(x.o.accent, 0.75)
  g.lineWidth = Math.max(1, 2 * x.U)
  g.shadowColor = x.o.accent
  g.shadowBlur = 14 * x.U * devScale(g)
  g.stroke()
  g.restore()
}

/** 小窗放在哪、卡片区域在哪（pip-corner / pip-tilt / pip-circle 共用） */
function pipPlace(q: Q): { pip: Box; card: Box } {
  const { W, H, P } = q
  const corner = q.s('pipCorner', 'br')
  const size = clamp(q.n('pipSize', 0.28), 0.1, 0.6) * W
  const right = corner === 'br' || corner === 'tr'
  const bottom = corner === 'br' || corner === 'bl'
  const m = W * 0.03
  const band = (P ? 0.76 : 0.84) * H
  const top = (P ? 0.07 : 0.06) * H
  const pip: Box = { x: right ? W - m - size : m, y: bottom ? band - size : top, w: size, h: size }
  let card: Box
  if (P) card = bottom ? { x: W * 0.05, y: H * 0.08, w: W * 0.9, h: Math.max(H * 0.25, pip.y - H * 0.09) } : { x: W * 0.05, y: pip.y + size + H * 0.01, w: W * 0.9, h: Math.max(H * 0.25, H * 0.77 - pip.y - size - H * 0.01) }
  else card = right ? { x: W * 0.04, y: H * 0.08, w: Math.max(W * 0.4, pip.x - W * 0.06), h: H * 0.76 } : { x: pip.x + size + W * 0.02, y: H * 0.08, w: Math.max(W * 0.4, W * 0.96 - pip.x - size - W * 0.02), h: H * 0.76 }
  return { pip, card }
}

/** 对半分屏的几何（hostFirst = 主画面在左 / 上） */
function splitHalf(q: Q, hostFirst: boolean): { host: Box; card: Box; divider: [number, number, number, number]; ph: number } {
  const { W, H, P } = q
  const r = clamp(q.n('splitRatio', 0.5), 0.2, 0.8)
  if (P) {
    // 竖屏底下还有字幕带：主画面占比 0.35–0.65 换成 0.38–0.56 个画面高，卡片那块至少留 0.19 个画面高
    const ph = lerp(0.38, 0.56, c01((r - 0.35) / 0.3))
    return hostFirst
      ? { host: { x: 0, y: 0, w: W, h: H * ph }, card: fr(W, H, 0.04, ph + 0.02, 0.96, 0.77), divider: [0, H * ph, W, H * ph], ph }
      : { host: { x: 0, y: H * (0.78 - ph), w: W, h: H * ph }, card: fr(W, H, 0.04, 0.03, 0.96, 0.78 - ph - 0.015), divider: [0, H * (0.78 - ph), W, H * (0.78 - ph)], ph }
  }
  return hostFirst
    ? { host: { x: 0, y: 0, w: W * r, h: H }, card: fr(W, H, r + 0.03, 0.1, 0.96, 0.82), divider: [W * r, 0, W * r, H], ph: r }
    : { host: { x: W * (1 - r), y: 0, w: W * r, h: H }, card: fr(W, H, 0.04, 0.1, 1 - r - 0.03, 0.82), divider: [W * (1 - r), 0, W * (1 - r), H], ph: r }
}

/** 竖屏浮卡类的上沿：脸下沿再往下一点（主画面全屏铺满时，画面高的比例） */
const lowY = (q: Q, lo = 0.4, hi = 0.56): number => clamp(q.face.y + q.face.h * 0.55 + 0.02, lo, hi)
/** 横屏：脸宽的一半（脸宽约 0.8 个脸高，换成画面宽的比例） */
const faceHalfW = (q: Q): number => 0.4 * q.face.h * (q.H / q.W)
/** 横屏卡片放右边时的左沿 / 放左边时的右沿：让开脸再留 0.03，最多让到 lim */
const rightFrom = (q: Q, min: number, lim = 0.66): number => clamp(q.face.x + faceHalfW(q) + 0.03, min, lim)
const leftTo = (q: Q, max: number, lim = 0.34): number => clamp(q.face.x - faceHalfW(q) - 0.03, lim, max)

/** 浮卡类：卡片放右边 / 下边（side = 卡片那边；自动 = 人的另一边） */
const cardRight = (q: Q): boolean => {
  const s = q.s('side', 'auto')
  return s === 'right' ? true : s === 'left' ? false : q.face.x <= 0.55
}
/** 分屏类：主画面在左 / 上（side = 主画面那边；自动 = 人偏右就放右边） */
const hostFirst = (q: Q): boolean => {
  const s = q.s('side', 'auto')
  return s === 'right' ? false : s === 'left' ? true : q.face.x <= 0.6
}

type Plan = Partial<Omit<LayGeom, 'ops' | 'card' | 'k'>> & { card: Box; ops: Op[] }

// 整屏 / 叠加类

function planFull(q: Q): Plan | null {
  const { W, H, P, U, k, kIn, full } = q
  switch (q.id) {
    case 'full-stage': {
      const card = P ? fr(W, H, 0.06, 0.12, 0.94, 0.74) : fr(W, H, 0.08, 0.08, 0.92, 0.82)
      const hb = lerpBox(full, { x: W * 0.3, y: H * 0.3, w: W * 0.4, h: H * 0.4 }, k)
      const hr = Math.min(W, H) * 0.04 * k
      return { card, host: hb, hostA: 1 - k, hostR: hr, stageA: 1, ops: [opStage(), opHost(hb, { alpha: 1 - k, radius: hr }), opCard(card)] }
    }
    case 'full-dof': {
      const card = P ? fr(W, H, 0.06, 0.14, 0.94, 0.72) : fr(W, H, 0.1, 0.1, 0.9, 0.8)
      const ho: HostO = { zoom: q.n('hostZoom', 1) * (1 + 0.06 * k), blur: q.n('dofBlur', 16) * U * k, dim: q.n('dofDim', 0.4) * k }
      return { card, host: full, ops: [opHost(full, ho), opCard(card)] }
    }
    case 'overlay-side': {
      const right = cardRight(q)
      let R: Box
      if (P) {
        // 竖屏放下半：从脸下沿往下（主画面全屏铺满时脸在画面上的位置）
        R = fr(W, H, 0.06, clamp(q.face.y + q.face.h * 0.55 + 0.02, 0.4, 0.54), 0.94, 0.77)
      } else {
        // 脸宽约 0.8 个脸高，换成画面宽的比例
        const faceHalf = 0.4 * q.face.h * (H / W)
        R = right ? fr(W, H, Math.max(0.52, q.face.x + faceHalf + 0.03), 0.12, 0.96, 0.78) : fr(W, H, 0.04, 0.12, Math.min(0.48, q.face.x - faceHalf - 0.03), 0.78)
        if (R.w < W * 0.3) R = right ? fr(W, H, 0.66, 0.12, 0.96, 0.78) : fr(W, H, 0.04, 0.12, 0.34, 0.78)
      }
      const card = P ? shift(R, 0, H * 0.35 * (1 - kIn)) : shift(R, (right ? 1 : -1) * W * 0.45 * (1 - kIn), 0)
      const h = hk(q, full, 0, 0, 0)
      return { card, ...hkG(h), ops: [opHost(h.box, hkO(h)), opCard(card)] }
    }
    case 'overlay-lower': {
      const R = P ? fr(W, H, 0.06, 0.56, 0.94, 0.76) : fr(W, H, 0.1, 0.6, 0.9, 0.84)
      const card = shift(R, 0, H * 0.25 * (1 - kIn))
      const h = hk(q, full, 0, 0, 0)
      return { card, ...hkG(h), ops: [opHost(h.box, hkO(h)), opCard(card, { pre: mRotAt(0, R.h * 0.46, 0, 70 * (1 - kIn), 0, 0), alpha: kIn })] }
    }
    case 'overlay-corner': {
      let cc = q.s('cardCorner', 'auto')
      if (cc === 'auto') cc = q.face.x > 0.55 ? 'tl' : 'tr'
      const right = cc.endsWith('r')
      const top = cc.startsWith('t')
      const R = P
        ? top
          ? right ? fr(W, H, 0.48, 0.06, 0.94, 0.28) : fr(W, H, 0.06, 0.06, 0.52, 0.28)
          : right ? fr(W, H, 0.5, 0.54, 0.94, 0.76) : fr(W, H, 0.06, 0.54, 0.5, 0.76)
        : top
          ? right ? fr(W, H, 0.64, 0.06, 0.96, 0.4) : fr(W, H, 0.04, 0.06, 0.36, 0.4)
          : right ? fr(W, H, 0.64, 0.48, 0.96, 0.84) : fr(W, H, 0.04, 0.48, 0.36, 0.84)
      const a = 1 - kIn
      // 从角上翻出来：绕外侧的竖边 + 上 / 下边转进来
      const pre = mRotAt((right ? 1 : -1) * R.w * 0.46, (top ? -1 : 1) * R.h * 0.46, 0, (top ? -1 : 1) * 40 * a, (right ? -1 : 1) * 80 * a, 0)
      const h = hk(q, full, 0, 0, 0)
      return { card: R, ...hkG(h), ops: [opHost(h.box, hkO(h)), opCard(R, { pre, alpha: kIn })] }
    }
    case 'overlay-top': {
      const R = P ? fr(W, H, 0.06, 0.05, 0.94, 0.27) : fr(W, H, 0.12, 0.05, 0.88, 0.29)
      const dy = H * 0.06 * k
      const card = shift(R, 0, -(R.y + R.h) * 1.1 * (1 - kIn))
      return { card, host: { x: 0, y: dy, w: W, h: H - dy }, stageA: 1, ops: [opStage(), opHost(shift(full, 0, dy)), opCard(card)] }
    }
    case 'glass-panel': {
      let glass: Box
      let R: Box
      let off: [number, number]
      let edge: [number, number, number, number]
      if (P) {
        const low = q.s('side', 'auto') !== 'left'
        const y0 = lowY(q)
        glass = low ? fr(W, H, 0, y0 - 0.02, 1, 1) : fr(W, H, 0, 0, 1, 0.3)
        R = low ? fr(W, H, 0.05, y0, 0.95, 0.77) : fr(W, H, 0.05, 0.03, 0.95, 0.28)
        off = [0, (low ? 1 : -1) * glass.h * (1 - k)]
        edge = low ? [0, glass.y, W, glass.y] : [0, glass.y + glass.h, W, glass.y + glass.h]
      } else {
        const right = cardRight(q)
        const x0 = rightFrom(q, 0.5)
        const x1 = leftTo(q, 0.5)
        glass = right ? fr(W, H, x0 - 0.02, 0, 1, 1) : fr(W, H, 0, 0, x1 + 0.02, 1)
        R = right ? fr(W, H, x0 + 0.01, 0.06, 0.97, 0.84) : fr(W, H, 0.03, 0.06, x1 - 0.01, 0.84)
        off = [(right ? 1 : -1) * glass.w * (1 - k), 0]
        edge = right ? [glass.x, 0, glass.x, H] : [glass.x + glass.w, 0, glass.x + glass.w, H]
      }
      const gb = shift(glass, off[0], off[1])
      const card = shift(R, off[0], off[1])
      const opGlass: Op = (x) => {
        if (k <= 0.003) return
        const g = x.c
        g.save()
        g.beginPath()
        g.rect(gb.x, gb.y, gb.w, gb.h)
        g.clip()
        const b = hoBase(x)
        drawHost(g, x.o.snap, x.content, full, x.f, { ...b, blur: (b.blur ?? 0) + q.n('glassBlur', 18) * U })
        g.fillStyle = rgba(q.s('glassTint', '#0B1830'), clamp(q.n('glassAlpha', 0.45), 0, 1))
        g.fillRect(gb.x, gb.y, gb.w, gb.h)
        const sh = g.createLinearGradient(gb.x, gb.y, gb.x + gb.w * 0.6, gb.y + gb.h * 0.6)
        sh.addColorStop(0, 'rgba(255,255,255,0.10)')
        sh.addColorStop(1, 'rgba(255,255,255,0)')
        g.fillStyle = sh
        g.fillRect(gb.x, gb.y, gb.w, gb.h)
        g.restore()
      }
      const seg = edge.map((v, i) => v + off[i % 2]) as [number, number, number, number]
      const h = hk(q, full, 0, 0, 0)
      return { card, ...hkG(h), ops: [opHost(h.box, hkO(h)), opGlass, opCard(card), opDivider(seg, k)] }
    }
    case 'spotlight': {
      const R = P ? fr(W, H, 0.08, lowY(q), 0.92, 0.77) : cardRight(q) ? fr(W, H, rightFrom(q, 0.48), 0.12, 0.96, 0.8) : fr(W, H, 0.04, 0.12, leftTo(q, 0.52), 0.8)
      const opSpot: Op = (x) => {
        const dim = clamp(q.n('spotDim', 0.7), 0, 1) * k
        if (dim <= 0.003) return
        const g = x.c
        const soft = c01(q.n('spotSoft', 0.5))
        const cx = R.x + R.w / 2
        const cy = R.y + R.h / 2
        const rx = R.w * 0.64 * lerp(0.2, 1, k)
        const ry = R.h * 0.68 * lerp(0.2, 1, k)
        const sy = ry / rx
        g.save()
        g.translate(cx, cy)
        g.scale(1, sy)
        const gr = g.createRadialGradient(0, 0, 0, 0, 0, rx)
        gr.addColorStop(0, 'rgba(0,0,0,0)')
        gr.addColorStop(clamp(1 - 0.85 * soft, 0.02, 0.98), 'rgba(0,0,0,0)')
        gr.addColorStop(1, `rgba(0,0,0,${dim.toFixed(3)})`)
        g.fillStyle = gr
        g.fillRect(-cx - 2, (-cy - 2) / sy, W + 4, (H + 4) / sy)
        g.restore()
      }
      const h = hk(q, full, 0, 0, 0)
      return { card: R, ...hkG(h), ops: [opHost(h.box, hkO(h)), opSpot, opCard(R)] }
    }
    case 'hologram': {
      const right = cardRight(q)
      // 竖屏：底座椭圆 + 光晕整个留在字幕带（0.78H）以上
      const R = P ? fr(W, H, 0.06, lowY(q, 0.4, 0.54), 0.94, 0.72) : right ? fr(W, H, rightFrom(q, 0.52), 0.08, 0.96, 0.74) : fr(W, H, 0.04, 0.08, leftTo(q, 0.48), 0.74)
      const baseY = P ? H * 0.745 : H * 0.8
      const col = q.s('holoColor', '#3BE0FF')
      const bx = R.x + R.w / 2
      const brx = R.w * 0.3
      const bry = Math.min(W, H) * 0.022
      const opBase: Op = (x) => {
        if (k <= 0.003) return
        const g = x.c
        g.save()
        g.globalAlpha *= k
        // 光束：底座到卡片底部的梯形
        const top = R.y + R.h * (1 - kIn * 0.92)
        const gr = g.createLinearGradient(0, baseY, 0, top)
        gr.addColorStop(0, rgba(col, 0.32))
        gr.addColorStop(1, rgba(col, 0.02))
        g.fillStyle = gr
        g.beginPath()
        g.moveTo(bx - brx * 0.7, baseY)
        g.lineTo(bx + brx * 0.7, baseY)
        g.lineTo(bx + R.w * 0.46, top)
        g.lineTo(bx - R.w * 0.46, top)
        g.closePath()
        g.fill()
        g.shadowColor = col
        g.shadowBlur = 22 * U * devScale(g)
        for (let i = 0; i < 3; i += 1) {
          g.strokeStyle = rgba(col, 0.9 - i * 0.25)
          g.lineWidth = Math.max(1, (3 - i) * 1.4 * U)
          g.beginPath()
          g.ellipse(bx, baseY, brx * (1 - i * 0.22), bry * (1 - i * 0.22), 0, 0, Math.PI * 2)
          g.stroke()
        }
        g.fillStyle = rgba(col, 0.35)
        g.beginPath()
        g.ellipse(bx, baseY, brx * 0.5, bry * 0.5, 0, 0, Math.PI * 2)
        g.fill()
        g.restore()
      }
      const opHolo: Op = (x) => {
        const { cardT0, cardT1 } = x.g
        if (x.t < cardT0 || x.t > cardT1) return
        if (!canUseSurfaces()) {
          x.drawCard(x.c, R, x.t - cardT0, cardT1 - cardT0)
          return
        }
        const c = x.c
        const s = acquireSurface(c.canvas.width, c.canvas.height)
        x.surfs.push(s)
        s.ctx.setTransform(c.getTransform())
        x.drawCard(s.ctx, R, x.t - cardT0, cardT1 - cardT0)
        const g = s.ctx
        g.save()
        g.globalCompositeOperation = 'source-atop'
        g.fillStyle = rgba(col, 0.36)
        g.fillRect(0, 0, W, H)
        const sl = c01(q.n('scanlines', 0.5))
        if (sl > 0.01) {
          g.globalCompositeOperation = 'destination-out'
          g.fillStyle = `rgba(0,0,0,${(0.75 * sl).toFixed(3)})`
          const step = Math.max(2, 5 * U)
          for (let y = R.y - R.h * 0.2; y < R.y + R.h * 1.2; y += step) g.fillRect(R.x - R.w * 0.2, y, R.w * 1.4, step * 0.45)
        }
        g.restore()
        // 从底座往上扫出来
        const yRev = lerp(baseY, R.y - R.h * 0.15, kIn)
        c.save()
        c.beginPath()
        c.rect(0, yRev, W, H - yRev)
        c.clip()
        c.setTransform(1, 0, 0, 1, 0, 0)
        c.globalAlpha *= 0.9 + 0.06 * Math.sin(x.t * 23)
        c.drawImage(s.canvas, 0, 0, s.w, s.h, 0, 0, s.w, s.h)
        c.globalCompositeOperation = 'lighter'
        c.globalAlpha *= 0.12
        c.drawImage(s.canvas, 0, 0, s.w, s.h, 0, 0, s.w, s.h)
        c.restore()
      }
      const h = hk(q, full, 0, 0, 0)
      return { card: R, ...hkG(h), ops: [opHost(h.box, hkO(h)), opBase, opHolo] }
    }
    case 'zoom-through': {
      const R = P ? fr(W, H, 0.06, 0.12, 0.94, 0.74) : fr(W, H, 0.08, 0.08, 0.92, 0.82)
      const tTh = clamp(q.n('throughAt', 0.75), 0.3, 0.95) * q.D
      const thDur = q.layOut
      const kT = thDur > 0.01 ? E.in3(c01((q.t - tTh) / thDur)) : q.t >= tTh ? 1 : 0
      const card = lerpBox(center(R, 0.35), R, kIn)
      const inA = 1 - kIn
      return {
        card: R,
        host: full,
        stageA: kIn * (1 - kT),
        cardT0: q.layIn * 0.4,
        cardT1: tTh + thDur + 0.02,
        ops: [
          opStage(kIn * (1 - kT)),
          opHost(center(full, 1 + 0.35 * kIn), { alpha: inA }),
          opCard(card, { post: { s: 1 + kT * 3.2 }, alpha: 1 - kT }),
          opHost(center(full, 1 + 0.25 * (1 - kT)), { alpha: kT })
        ]
      }
    }
    case 'ticker-band': {
      const band = P ? fr(W, H, 0, 0.62, 1, 0.77) : fr(W, H, 0, 0.66, 1, 0.84)
      const hb0 = P ? { x: 0, y: 0, w: W, h: H * 0.36 } : fr(W, H, 0.02, 0.04, 0.5, 0.62)
      const card = P ? fr(W, H, 0.05, 0.38, 0.95, 0.6) : fr(W, H, 0.53, 0.04, 0.97, 0.62)
      const h = hk(q, hb0, P ? 0 : Math.min(W, H) * 0.02, P ? 0 : 1.5 * U, P ? 0 : 0.3)
      const hb = h.box
      const off = H * 0.3 * (1 - k)
      const bb = shift(band, 0, off)
      const opBand: Op = (x) => {
        if (k <= 0.003 || !canUseSurfaces()) return
        const g0 = x.c
        const ds = devScale(g0)
        const tw = Math.round(clamp(bb.w * ds, 2, 2600))
        const th = Math.round(clamp(bb.h * ds, 2, 2600))
        const s = acquireSurface(tw, th)
        x.surfs.push(s)
        const g = s.ctx
        g.setTransform(tw / bb.w, 0, 0, th / bb.h, 0, 0)
        const gr = g.createLinearGradient(0, 0, 0, bb.h)
        gr.addColorStop(0, 'rgba(10,20,40,0.94)')
        gr.addColorStop(1, 'rgba(4,8,18,0.96)')
        g.fillStyle = gr
        g.fillRect(0, 0, bb.w, bb.h)
        g.fillStyle = x.o.accent
        g.fillRect(0, 0, bb.w, Math.max(2, bb.h * 0.04))
        g.fillRect(0, bb.h - Math.max(2, bb.h * 0.04), bb.w, Math.max(2, bb.h * 0.04))
        const txt = q.s('tickerText', '') || ' '
        const size = bb.h * 0.3
        g.font = `700 ${size.toFixed(1)}px ${fam('sans')}`
        g.textBaseline = 'middle'
        const sep = '   ◆   '
        const unit = g.measureText(txt + sep).width || bb.w
        const speed = q.n('tickerSpeed', 1) * W * 0.12
        let x0 = -((x.t * speed) % unit)
        g.fillStyle = '#F2F7FF'
        while (x0 < bb.w) {
          g.fillText(txt, x0, bb.h / 2)
          g.fillStyle = x.o.accent
          g.fillText(sep, x0 + g.measureText(txt).width, bb.h / 2)
          g.fillStyle = '#F2F7FF'
          x0 += unit
        }
        // 条带往后倒一点（上沿往里）
        const M = chain(mT(bb.x + bb.w / 2, bb.y + bb.h / 2, 0), mRx(16))
        meshPanel(g0, { img: s.canvas, src: { x: 0, y: 0, w: tw, h: th } }, panelMap(x.cam, M, bb.w * 1.04, bb.h), { nx: 10, ny: 2, alpha: k })
      }
      return { card, ...hkG(h), stageA: 1, ops: [opStage(), opHost(hb, hkO(h)), opBand, opCard(card)] }
    }
  }
  return null
}

// 分屏类

function planSplit(q: Q): Plan | null {
  const { W, H, P, k, kIn, full } = q
  switch (q.id) {
    case 'split-half': {
      const s = splitHalf(q, hostFirst(q))
      const h = hk(q, s.host, 0, 0, 0)
      return { card: s.card, ...hkG(h), stageA: 1, divider: s.divider, ops: [opStage(), opHost(h.box, hkO(h)), opCard(s.card), opDivider(s.divider, k)] }
    }
    case 'split-book': {
      const hf = hostFirst(q)
      const s = splitHalf(q, hf)
      const ang = q.n('bookAngle', 18) * k
      // 书页留边（四条边都看得见，透视才看得出来）；两页都朝中缝转：外沿朝镜头、靠中缝那边往里
      const page: Box = P
        ? { x: s.host.x + W * 0.04, y: s.host.y + H * 0.025, w: s.host.w - W * 0.08, h: s.host.h - H * 0.045 }
        : { x: s.host.x + (hf ? W * 0.025 : W * 0.02), y: s.host.y + H * 0.07, w: s.host.w - W * 0.045, h: s.host.h - H * 0.14 }
      const h = hk(q, page, 0, 1.5 * q.U, 0)
      const sw = (1 - kIn) * 70
      // 主画面那页正着放；书页倾角全给卡片那页（绕中缝转）
      const pre = P
        ? mRotAt(0, ((hf ? -1 : 1) * s.card.h) / 2, 0, (hf ? 1 : -1) * (ang + sw), 0, 0)
        : mRotAt(((hf ? -1 : 1) * s.card.w) / 2, 0, 0, 0, (hf ? -1 : 1) * (ang + sw), 0)
      return { card: s.card, ...hkG(h), stageA: 1, divider: s.divider, ops: [opStage(), opHost(h.box, { ...hkO(h), shadow: h.sh }), opCard(s.card, { pre }), opDivider(s.divider, k)] }
    }
    case 'split-diagonal': {
      const hf = hostFirst(q)
      const rr = c01((q.n('splitRatio', 0.5) - 0.35) / 0.3)
      const ta = Math.tan((clamp(q.n('cutAngle', 14), 0, 40) * Math.PI) / 180)
      // 主画面 = 斜线（停稳时）这一侧最大的正矩形；斜线和三角空档交给舞台和分割线
      let hb0: Box
      let card: Box
      let seg: [number, number, number, number]
      if (P) {
        const cFin = (hf ? lerp(0.36, 0.5, rr) : lerp(0.56, 0.42, rr)) * H
        const cy = hf ? lerp(H * 1.3, cFin, k) : lerp(-H * 0.3, cFin, k)
        const yl = cy + (ta * W) / 2
        const yr = cy - (ta * W) / 2
        const yMin = clamp(cFin - (ta * W) / 2, 1, H - 1)
        const yMax = clamp(cFin + (ta * W) / 2, 1, H - 1)
        if (hf) {
          hb0 = { x: 0, y: 0, w: W, h: yMin }
          card = fr(W, H, 0.04, (cFin + ta * W * 0.25) / H + 0.02, 0.96, 0.77)
        } else {
          hb0 = { x: 0, y: yMax, w: W, h: H - yMax }
          card = fr(W, H, 0.04, 0.05, 0.96, (cFin - ta * W * 0.25) / H - 0.02)
        }
        seg = [0, yl, W, yr]
      } else {
        const cFin = lerp(0.4, 0.56, rr) * W
        const xFin = hf ? cFin : W - cFin
        const cx = hf ? lerp(W * 1.3, xFin, k) : lerp(-W * 0.3, xFin, k)
        const xt = cx + (ta * H) / 2
        const xb = cx - (ta * H) / 2
        const xMin = clamp(xFin - (ta * H) / 2, 1, W - 1)
        const xMax = clamp(xFin + (ta * H) / 2, 1, W - 1)
        if (hf) {
          hb0 = { x: 0, y: 0, w: xMin, h: H }
          card = fr(W, H, (xFin + ta * H * 0.25) / W + 0.02, 0.1, 0.96, 0.82)
        } else {
          hb0 = { x: xMax, y: 0, w: W - xMax, h: H }
          card = fr(W, H, 0.04, 0.1, (xFin - ta * H * 0.25) / W - 0.02, 0.82)
        }
        seg = [xt, 0, xb, H]
      }
      const h = hk(q, hb0, 0, 0, 0)
      return { card, ...hkG(h), stageA: 1, divider: seg, ops: [opStage(), opHost(h.box, hkO(h)), opCard(card), opDivider(seg, 1)] }
    }
    case 'split-third': {
      const hf = hostFirst(q)
      const r3 = clamp(q.n('thirdRatio', 0.3), 0.15, 0.45)
      let hb0: Box
      let card: Box
      let seg: [number, number, number, number]
      if (P) {
        hb0 = hf ? { x: 0, y: 0, w: W, h: H * r3 } : { x: 0, y: H * (1 - r3), w: W, h: H * r3 }
        card = hf ? fr(W, H, 0.04, r3 + 0.03, 0.96, 0.77) : fr(W, H, 0.04, 0.05, 0.96, Math.min(0.77, 1 - r3 - 0.03))
        seg = hf ? [0, H * r3, W, H * r3] : [0, H * (1 - r3), W, H * (1 - r3)]
      } else {
        hb0 = hf ? { x: 0, y: 0, w: W * r3, h: H } : { x: W * (1 - r3), y: 0, w: W * r3, h: H }
        card = hf ? fr(W, H, r3 + 0.03, 0.08, 0.96, 0.84) : fr(W, H, 0.04, 0.08, 1 - r3 - 0.03, 0.84)
        seg = hf ? [W * r3, 0, W * r3, H] : [W * (1 - r3), 0, W * (1 - r3), H]
      }
      const h = hk(q, hb0, 0, 0, P ? 0 : 0.3)
      return { card, ...hkG(h), stageA: 1, divider: seg, ops: [opStage(), opHost(h.box, hkO(h)), opCard(card), opDivider(seg, k)] }
    }
    case 'split-push': {
      const hf = hostFirst(q)
      const s = splitHalf(q, hf)
      let hostBox: Box
      let hostClip: Box
      let stageClip: Box
      let card: Box
      let seg: [number, number, number, number]
      if (P) {
        const ph = s.ph * H
        if (hf) {
          const d = clamp(q.face.y * H - ph / 2, 0, H - ph) * k
          const edge = H - (H - ph) * k
          hostBox = shift(full, 0, -d)
          hostClip = { x: 0, y: 0, w: W, h: edge }
          stageClip = { x: 0, y: edge, w: W, h: H - edge }
          card = shift(s.card, 0, (H - ph) * (1 - k))
          seg = [0, edge, W, edge]
        } else {
          const top = 0.78 * H - ph
          const d = clamp(top + ph / 2 - q.face.y * H, 0, H) * k
          const edge = top * k
          hostBox = shift(full, 0, d)
          hostClip = { x: 0, y: edge, w: W, h: H - edge }
          stageClip = { x: 0, y: 0, w: W, h: edge }
          card = shift(s.card, 0, -(top + s.card.h) * (1 - k))
          seg = [0, edge, W, edge]
        }
      } else {
        const rw = s.ph * W
        if (hf) {
          const d = clamp(q.face.x * W - rw / 2, 0, W - rw) * k
          const edge = W - (W - rw) * k
          hostBox = shift(full, -d, 0)
          hostClip = { x: 0, y: 0, w: edge, h: H }
          stageClip = { x: edge, y: 0, w: W - edge, h: H }
          card = shift(s.card, (W - rw) * (1 - k), 0)
          seg = [edge, 0, edge, H]
        } else {
          const d = clamp(W - rw / 2 - q.face.x * W, 0, W - rw) * k
          const edge = (W - rw) * k
          hostBox = shift(full, d, 0)
          hostClip = { x: edge, y: 0, w: W - edge, h: H }
          stageClip = { x: 0, y: 0, w: edge, h: H }
          card = shift(s.card, -(W - rw) * (1 - k), 0)
          seg = [edge, 0, edge, H]
        }
      }
      const clip: P2[] = [
        { x: hostClip.x, y: hostClip.y },
        { x: hostClip.x + hostClip.w, y: hostClip.y },
        { x: hostClip.x + hostClip.w, y: hostClip.y + hostClip.h },
        { x: hostClip.x, y: hostClip.y + hostClip.h }
      ]
      return { card, host: hostClip, stageA: 1, divider: seg, ops: [opStage(1, stageClip), opHost(hostBox, {}, clip), opCard(card), opDivider(seg, k)] }
    }
    case 'split-swap': {
      const hf = hostFirst(q)
      const A = splitHalf(q, hf)
      const B = splitHalf(q, !hf)
      const tS = clamp(q.n('swapAt', 0.5), 0.1, 0.9) * q.D
      const sw = E.io3(c01((q.t - tS) / 0.6))
      const h = hk(q, lerpBox(A.host, B.host, sw), 0, 0, 0)
      const card = lerpBox(A.card, B.card, sw)
      const seg = A.divider.map((v, i) => lerp(v, B.divider[i], sw)) as [number, number, number, number]
      return { card, ...hkG(h), stageA: 1, divider: seg, ops: [opStage(), opHost(h.box, hkO(h)), opCard(card), opDivider(seg, k * (1 - Math.sin(sw * Math.PI)))] }
    }
  }
  return null
}

// 小窗类

/** 立体外壳（手机、显示器、底座）：圆角轮廓挤出厚度 d，正面在 z = −d/2 */
const opDevice = (M: Mat, w: number, h: number, d: number, r: number, body: string, rim: string, alpha = 1): Op => (x) => {
  if (alpha <= 0.003) return
  const ol = rrUV(w, h, r)
  const at = (u: number, v: number, z: number): P2 | null => proj(x.cam, mApply(M, [(u - 0.5) * w, (v - 0.5) * h, z]))
  const front = ol.map(([u, v]) => at(u, v, -d / 2))
  const back = ol.map(([u, v]) => at(u, v, d / 2))
  if (front.some((p) => !p) || back.some((p) => !p)) return
  const F = front as P2[]
  const B = back as P2[]
  const g = x.c
  g.save()
  g.globalAlpha *= alpha
  const side = mixColor(body, '#000000', 0.35)
  g.fillStyle = side
  g.strokeStyle = side
  g.lineWidth = 1
  pathPts(g, B)
  g.fill()
  for (let i = 0; i < F.length; i += 1) {
    const j = (i + 1) % F.length
    g.beginPath()
    g.moveTo(F[i].x, F[i].y)
    g.lineTo(F[j].x, F[j].y)
    g.lineTo(B[j].x, B[j].y)
    g.lineTo(B[i].x, B[i].y)
    g.closePath()
    g.fill()
    g.stroke()
  }
  const p0 = F[0]
  const p1 = F[Math.floor(F.length / 2)]
  const gr = g.createLinearGradient(p0.x, p0.y, p1.x, p1.y)
  gr.addColorStop(0, mixColor(body, '#FFFFFF', 0.12))
  gr.addColorStop(1, body)
  g.fillStyle = gr
  pathPts(g, F)
  g.fill()
  g.strokeStyle = rim
  g.lineWidth = Math.max(1, 1.6 * x.U)
  g.stroke()
  g.restore()
}

function planPip(q: Q): Plan | null {
  const { W, H, P, U, k, full } = q
  const cam = camOf(W, H)
  switch (q.id) {
    case 'pip-corner': {
      const { pip, card } = pipPlace(q)
      const h = hk(q, pip, clamp(q.n('pipRadius', 0.12), 0, 0.5) * pip.w, Math.max(0, q.n('pipBorder', 3)) * U, 0.36)
      return { card, ...hkG(h), hostOver: true, stageA: 1, ops: [opStage(), opCard(card), opHost(h.box, { ...hkO(h), shadow: h.sh })] }
    }
    case 'pip-tilt': {
      const { pip, card } = pipPlace(q)
      const tilt = q.n('pipTilt', 18) * k
      const right = pip.x + pip.w / 2 > W / 2
      const bottom = pip.y + pip.h / 2 > H / 2
      const h = hk(q, pip, clamp(q.n('pipRadius', 0.12), 0, 0.5) * pip.w, Math.max(0, q.n('pipBorder', 3)) * U, 0.36)
      // 主画面是正着的小窗；卡片带倾角朝小窗那边转（小窗在右 = 卡片右沿往后，在下 = 下沿往后）
      const pre = mRot((bottom ? -1 : 1) * tilt * 0.35, (right ? 1 : -1) * tilt, 0)
      return {
        card, ...hkG(h), hostOver: true, stageA: 1,
        ops: [opStage(), opCard(card, { pre }), opHost(h.box, { ...hkO(h), shadow: h.sh })]
      }
    }
    case 'pip-circle': {
      const { pip, card } = pipPlace(q)
      const h = hk(q, pip, pip.w / 2, Math.max(0, q.n('pipBorder', 3)) * U, 0.45)
      return { card, ...hkG(h), hostOver: true, stageA: 1, ops: [opStage(), opCard(card), opHost(h.box, { ...hkO(h), shadow: h.sh })] }
    }
    case 'pip-phone': {
      const reg = P ? fr(W, H, 0.62, 0.1, 0.96, 0.74) : fr(W, H, 0.66, 0.05, 0.95, 0.84)
      const card = P ? fr(W, H, 0.04, 0.08, 0.6, 0.76) : fr(W, H, 0.04, 0.08, 0.62, 0.84)
      let bh = reg.h
      let bw = (bh * 9) / 19.5
      if (bw > reg.w) {
        bw = reg.w
        bh = (bw * 19.5) / 9
      }
      // 手机正对镜头从右边滑进来；侧转角度给卡片（卡面朝手机那边转）
      const M = chain(mT(reg.x + reg.w / 2 + (1 - k) * W * 0.35, reg.y + reg.h / 2, 0))
      const d = bw * 0.07
      const sw = bw * 0.92
      const sh = bh * 0.955
      const Ms = chain(M, mT(0, 0, -d / 2 - 0.5))
      const scr = flatBox(cam, Ms, sw, sh)
      const opNotch: Op = (x) => {
        const m = panelMap(x.cam, Ms, sw, sh)
        const pts = rrUV(sw * 0.28, sh * 0.028, sh * 0.014).map(([u, v]) => m(0.36 + u * 0.28, 0.02 + v * 0.028))
        if (pts.some((p) => !p) || k <= 0.01) return
        x.c.save()
        x.c.globalAlpha *= k
        x.c.fillStyle = '#05070B'
        pathPts(x.c, pts as P2[])
        x.c.fill()
        x.c.restore()
      }
      return {
        card, host: panelBox(cam, M, bw, bh, W, H), stageA: 1,
        ops: [
          opStage(), opDevice(M, bw, bh, d, bw * 0.16, '#121823', mixColor('#9AA6B8', '#FFFFFF', 0.2), k),
          opHost(scr, { faceFrac: 0.3, radius: scr.w * 0.12, alpha: k }), opNotch, opHost(full, { alpha: 1 - k }),
          opCard(card, { pre: mRot(0, q.n('phoneTilt', 16), 0) })
        ]
      }
    }
    case 'pip-monitor': {
      const reg = P ? fr(W, H, 0.06, 0.04, 0.94, 0.4) : fr(W, H, 0.03, 0.1, 0.5, 0.84)
      const card = P ? fr(W, H, 0.04, 0.44, 0.96, 0.76) : fr(W, H, 0.52, 0.1, 0.96, 0.82)
      const standH = reg.h * 0.17
      let sw = reg.w * 0.92
      let sh = (sw * 9) / 16
      if (sh > (reg.h - standH) * 0.94) {
        sh = (reg.h - standH) * 0.94
        sw = (sh * 16) / 9
      }
      const s = lerp(0.55, 1, k)
      const bw = sw * 1.05 * s
      const bh = (sh + sw * 0.05) * s
      // 显示器正对镜头由小放大；侧转角度给卡片（卡面朝显示器那边转）
      const cx = reg.x + reg.w / 2
      const cy = reg.y + bh / 2 + (reg.h - standH - bh) / 2
      const M = chain(mT(cx, cy, 0))
      const mt = q.n('monitorTilt', 14)
      const pre = P ? mRot(mt, 0, 0) : mRot(0, -mt, 0)
      const d = bw * 0.035
      const Ms = chain(M, mT(0, 0, -d / 2 - 0.5))
      const neck = chain(M, mT(0, bh / 2 + standH * 0.42 * s, d * 1.2))
      const foot = chain(M, mT(0, bh / 2 + standH * 0.9 * s, d * 1.2), mRx(70))
      const black: Op = (x) => {
        const m = panelMap(x.cam, Ms, sw * s, sh * s)
        const pts = [m(0, 0), m(1, 0), m(1, 1), m(0, 1)]
        if (pts.some((p) => !p)) return
        x.c.save()
        x.c.globalAlpha *= k
        x.c.fillStyle = '#020306'
        pathPts(x.c, pts as P2[])
        x.c.fill()
        x.c.restore()
      }
      return {
        card, host: panelBox(cam, M, bw, bh, W, H), stageA: 1,
        ops: [
          opStage(),
          opDevice(foot, sw * 0.34 * s, standH * 0.6 * s, standH * 0.08 * s, standH * 0.2 * s, '#2A3242', '#5E6B80', k),
          opDevice(neck, sw * 0.07 * s, standH * 0.9 * s, sw * 0.03 * s, sw * 0.012 * s, '#2A3242', '#5E6B80', k),
          opDevice(M, bw, bh, d, bw * 0.015, '#151B26', '#7C889C', k),
          black,
          opHost(flatBox(cam, Ms, sw * s, sh * s), { faceFrac: 0.28, alpha: k * k }),
          opHost(full, { alpha: 1 - k }),
          opCard(card, { pre })
        ]
      }
    }
    case 'pip-strip': {
      const ss = clamp(q.n('stripSize', 0.24), 0.1, 0.4)
      const strip: Box = P ? { x: W * 0.04, y: H * 0.03, w: W * 0.92, h: H * ss } : { x: W * 0.02, y: H * 0.04, w: W * ss, h: H * 0.8 }
      const card = P ? fr(W, H, 0.04, 0.03 + ss + 0.03, 0.96, 0.77) : fr(W, H, 0.02 + ss + 0.03, 0.08, 0.96, 0.84)
      const h = hk(q, strip, clamp(q.n('pipRadius', 0.12), 0, 0.5) * Math.min(strip.w, strip.h), Math.max(0, q.n('pipBorder', 3)) * U, 0.5)
      const sb = h.box
      const hole = (P ? sb.h : sb.w) * 0.1 * k
      const inner: Box = P ? { x: sb.x + hole * 0.3, y: sb.y + hole, w: sb.w - hole * 0.6, h: sb.h - hole * 2 } : { x: sb.x + hole, y: sb.y + hole * 0.3, w: sb.w - hole * 2, h: sb.h - hole * 0.6 }
      const r = h.r
      const bd = h.bd
      const opFilm: Op = (x) => {
        if (k <= 0.01) return
        const g = x.c
        g.save()
        g.globalAlpha *= k
        g.fillStyle = '#05080F'
        rrect(g, sb, r)
        g.fill()
        // 胶片孔：沿长边两排
        g.fillStyle = 'rgba(255,255,255,0.22)'
        const len = P ? sb.w : sb.h
        const step = hole * 1.7
        const n = Math.max(2, Math.floor(len / step))
        for (let i = 0; i < n; i += 1) {
          const a = (i + 0.5) * (len / n)
          for (const e of [0, 1]) {
            const hb2: Box = P
              ? { x: sb.x + a - hole * 0.28, y: e ? sb.y + sb.h - hole * 0.72 : sb.y + hole * 0.22, w: hole * 0.56, h: hole * 0.5 }
              : { x: e ? sb.x + sb.w - hole * 0.72 : sb.x + hole * 0.22, y: sb.y + a - hole * 0.28, w: hole * 0.5, h: hole * 0.56 }
            rrect(g, hb2, hole * 0.12)
            g.fill()
          }
        }
        g.restore()
        if (bd > 0.05) {
          g.save()
          g.strokeStyle = x.o.accent
          g.lineWidth = bd
          rrect(g, sb, r)
          g.stroke()
          g.restore()
        }
      }
      // 主画面窗口 = 胶片里面那块（下一段接力从这里接）
      return { card, host: inner, stageA: 1, faceFrac: h.ff, hostR: r * 0.6, hostBorder: 0, ops: [opStage(), opFilm, opHost(inner, { faceFrac: h.ff, radius: r * 0.6 }), opCard(card)] }
    }
    case 'pip-orbit': {
      const size = clamp(q.n('pipSize', 0.28), 0.1, 0.6) * (P ? W : W * 0.62)
      const card = P ? fr(W, H, 0.05, 0.06, 0.95, 0.56) : fr(W, H, 0.05, 0.08, 0.66, 0.84)
      const fin: Box = P ? { x: W * 0.97 - size, y: H * 0.76 - size, w: size, h: size } : { x: W * 0.7, y: H * 0.46 - size / 2, w: size, h: size }
      const ccx = card.x + card.w / 2
      const ccy = card.y + card.h / 2
      const ax = fin.x + size / 2 - ccx
      const az = Math.min(W, H) * 0.32
      const front = q.s('orbitDir', 'front') !== 'back'
      // 切入：先在 layIn 秒里缩到卡片左边，再绕 0.8 秒停到右边；切出直接放大回全屏
      const kS = k
      const ok = q.layIn > 0.01 ? E.io3(c01((q.t - q.layIn) / 0.8)) : 1
      // θ = 90° 停在右边；从卡片前面绕 = 经过 θ = 0（z < 0），从后面绕 = 经过 θ = 180°
      const th = Math.PI / 2 + (front ? -1 : 1) * Math.PI * (1 - ok)
      const z = -az * Math.cos(th)
      const pc = proj(cam, [ccx + ax * Math.sin(th), lerp(ccy, fin.y + size / 2, ok), z]) ?? { x: fin.x + size / 2, y: fin.y + size / 2 }
      const sc = cam.f / (cam.f + z)
      const ob: Box = { x: pc.x - (size * sc) / 2, y: pc.y - (size * sc) / 2, w: size * sc, h: size * sc }
      const hb = lerpBox(full, ob, kS)
      const r = clamp(q.n('pipRadius', 0.12), 0, 0.5) * hb.w * kS
      const bd = Math.max(0, q.n('pipBorder', 3)) * U * kS
      const over = z < -1
      const h = opHost(hb, { faceFrac: 0.36 * kS, radius: r, border: bd, shadow: kS, dim: over ? undefined : q.n('hostDim', 0) + 0.25 * c01(z / az) })
      return { card, host: hb, hostOver: over, stageA: 1, faceFrac: 0.36 * kS, hostR: r, hostBorder: bd, ops: over ? [opStage(), opCard(card), h] : [opStage(), h, opCard(card)] }
    }
  }
  return null
}

// 主画面 3D 类（一）

function plan3dA(q: Q): Plan | null {
  const { W, H, P, U, k, kIn, full } = q
  const cam = camOf(W, H)
  switch (q.id) {
    case 'host-panel': {
      const hf = hostFirst(q)
      const ang = q.n('panelAngle', 20)
      const sw = (1 - kIn) * 70
      // 主画面正着放一边；面板倾角全给卡片（朝主画面斜着立）
      let pb: Box
      let card: Box
      let pre: Mat
      if (P) {
        pb = hf ? fr(W, H, 0.06, 0.03, 0.94, 0.46) : fr(W, H, 0.06, 0.42, 0.94, 0.85)
        card = hf ? fr(W, H, 0.04, 0.5, 0.96, 0.77) : fr(W, H, 0.04, 0.05, 0.96, 0.38)
        pre = mRot((hf ? 1 : -1) * (ang + sw), 0, 0)
      } else {
        pb = hf ? fr(W, H, 0.03, 0.08, 0.48, 0.84) : fr(W, H, 0.52, 0.08, 0.97, 0.84)
        card = hf ? fr(W, H, 0.52, 0.1, 0.96, 0.82) : fr(W, H, 0.04, 0.1, 0.48, 0.82)
        pre = mRot(0, (hf ? -1 : 1) * (ang + sw), 0)
      }
      const h = hk(q, pb, 0, 0, 0)
      return { card, ...hkG(h), stageA: 1, ops: [opStage(), opHost(h.box, { ...hkO(h), shadow: h.sh }), opCard(card, { pre })] }
    }
    case 'host-push': {
      const card = P ? fr(W, H, 0.06, 0.4, 0.94, 0.76) : fr(W, H, 0.36, 0.1, 0.96, 0.8)
      const tgt = P ? { x: 0.5 * W, y: 0.26 * H } : { x: 0.22 * W, y: 0.46 * H }
      // 主画面正着往后退：停稳时的大小 = 退到 pushDepth 深处的透视缩放，框放进画面里
      const s1 = cam.f / (cam.f + clamp(q.n('pushDepth', 0.6), 0, 2) * Math.max(W, H))
      const tw = W * s1
      const th = H * s1
      const tb: Box = { x: clamp(tgt.x - tw / 2, 0, W - tw), y: clamp(tgt.y - th / 2, 0, H - th), w: tw, h: th }
      const h = hk(q, tb, 0, 1.5 * U, 0)
      const dim = q.n('hostDim', 0) + 0.4 * k
      return { card, ...hkG(h), stageA: 1, ops: [opStage(), opHost(h.box, { ...hkO(h), dim, shadow: h.sh }), opCard(card)] }
    }
    case 'host-floor': {
      const card = P ? fr(W, H, 0.06, 0.05, 0.94, 0.42) : fr(W, H, 0.08, 0.05, 0.92, 0.45)
      const pb = P ? fr(W, H, 0.19, 0.46, 0.81, 0.74) : fr(W, H, 0.36, 0.48, 0.64, 0.84)
      const h = hk(q, pb, 0, 1.5 * U, 0.3)
      const hb = h.box
      const floorY = hb.y + hb.h
      const opRefl: Op = (x) => {
        const a = clamp(q.n('reflect', 0.4), 0, 1) * k
        if (a <= 0.003 || !canUseSurfaces()) return
        const tex = hostTex(x, hb.w, hb.h, { faceFrac: h.ff })
        if (!tex) return
        const s = acquireSurface(tex.src.w, tex.src.h)
        x.surfs.push(s)
        const g = s.ctx
        g.save()
        g.translate(0, tex.src.h)
        g.scale(1, -1)
        g.drawImage(tex.img, 0, 0, tex.src.w, tex.src.h, 0, 0, tex.src.w, tex.src.h)
        g.restore()
        g.globalCompositeOperation = 'destination-in'
        const gr = g.createLinearGradient(0, 0, 0, tex.src.h * 0.85)
        gr.addColorStop(0, 'rgba(0,0,0,1)')
        gr.addColorStop(1, 'rgba(0,0,0,0)')
        g.fillStyle = gr
        g.fillRect(0, 0, tex.src.w, tex.src.h)
        x.c.save()
        x.c.globalAlpha *= a * 0.7
        x.c.drawImage(s.canvas, 0, 0, tex.src.w, tex.src.h, hb.x, floorY, hb.w, hb.h)
        x.c.restore()
      }
      const opFloor: Op = (x) => {
        if (k <= 0.01) return
        const g = x.c
        g.save()
        g.globalAlpha *= k
        g.beginPath()
        g.rect(0, floorY, W, H - floorY)
        g.clip()
        g.strokeStyle = rgba(x.o.accent, 0.28)
        g.lineWidth = Math.max(1, 1.2 * U)
        const vx = W / 2
        const vy = floorY - H * 0.35
        for (let i = -10; i <= 10; i += 1) {
          const bx = vx + i * W * 0.1
          g.beginPath()
          g.moveTo(vx + (bx - vx) * ((floorY - vy) / (H - vy)), floorY)
          g.lineTo(bx, H)
          g.stroke()
        }
        for (let j = 1; j <= 6; j += 1) {
          const y = floorY + (H - floorY) * Math.pow(j / 6, 1.8)
          g.beginPath()
          g.moveTo(0, y)
          g.lineTo(W, y)
          g.stroke()
        }
        g.strokeStyle = rgba(x.o.accent, 0.8)
        g.lineWidth = Math.max(1.5, 2.2 * U)
        g.shadowColor = x.o.accent
        g.shadowBlur = 16 * U * devScale(g)
        g.beginPath()
        g.moveTo(0, floorY)
        g.lineTo(W, floorY)
        g.stroke()
        g.restore()
      }
      return { card, ...hkG(h), stageA: 1, ops: [opStage(), opRefl, opFloor, opHost(hb, { ...hkO(h), shadow: h.sh }), opCard(card)] }
    }
    case 'host-cube': {
      const dir = q.s('cubeDir', 'left')
      const R = P ? fr(W, H, 0.08, 0.1, 0.92, 0.72) : fr(W, H, 0.12, 0.08, 0.88, 0.82)
      const w = lerp(W, R.w, k)
      const h = lerp(H, R.h, k)
      const d = dir === 'up' ? R.h : R.w
      const cx = lerp(W / 2, R.x + R.w / 2, k)
      const cy = lerp(H / 2, R.y + R.h / 2, k)
      const a = 90 * k
      const C0 = chain(mT(cx, cy, d / 2), dir === 'left' ? mRy(-a) : dir === 'right' ? mRy(a) : mRx(a))
      const Mh = chain(C0, mT(0, 0, -d / 2))
      // 转进来的那一面：往左转 = 右面、往右转 = 左面、往上翻 = 底面
      const Mc = dir === 'left' ? chain(C0, mT(w / 2, 0, 0), mRy(90)) : dir === 'right' ? chain(C0, mT(-w / 2, 0, 0), mRy(-90)) : chain(C0, mT(0, h / 2, 0), mRx(-90))
      const cw = dir === 'up' ? w : d
      const ch = dir === 'up' ? d : h
      const plateA = 1 - c01((k - 0.8) / 0.2)
      // 立方体两面都是空玻璃板；主画面正着缩小淡出，画在最上层
      const faces = [
        { z: Mh[11], op: opPlate(Mh, w, h, c01(k / 0.3)) },
        { z: Mc[11], op: opPlate(Mc, cw, ch, plateA) }
      ].sort((p, q2) => q2.z - p.z)
      const hb = center(full, lerp(1, 0.4, k))
      return {
        card: R, host: hb, hostA: 1 - k, hostR: Math.min(W, H) * 0.04 * k, stageA: 1, cardT0: q.layIn * 0.75, cardT1: q.D - q.layOut,
        ops: [opStage(), ...faces.map((f) => f.op), opCard(R), opHost(hb, { alpha: 1 - k, radius: Math.min(W, H) * 0.04 * k })]
      }
    }
    case 'host-flip': {
      const axis = q.s('flipAxis', 'y')
      const R = P ? fr(W, H, 0.06, 0.1, 0.94, 0.72) : fr(W, H, 0.1, 0.08, 0.9, 0.82)
      const w = lerp(W, R.w, k)
      const h = lerp(H, R.h, k)
      const cx = lerp(W / 2, R.x + R.w / 2, k)
      const cy = lerp(H / 2, R.y + R.h / 2, k)
      const a = 180 * k
      const z = Math.sin((a * Math.PI) / 180) * 0.3 * Math.max(W, H)
      const rot = (deg: number): Mat => (axis === 'x' ? mRx(deg) : mRy(deg))
      const Mh = chain(mT(cx, cy, z), rot(a))
      const Mb = chain(mT(cx, cy, z), rot(a - 180))
      const front = a < 90
      // 翻的是一张空玻璃牌；主画面正着缩小淡出，画在最上层
      const hb = center(full, lerp(1, 0.4, k))
      return {
        card: R, host: hb, hostA: 1 - k, hostR: Math.min(W, H) * 0.04 * k, stageA: 1, cardT0: q.layIn * 0.75, cardT1: q.D - q.layOut,
        ops: [opStage(), front ? opPlate(Mh, w, h, c01(k / 0.3)) : opPlate(Mb, w, h, 1 - c01((k - 0.8) / 0.2)), opCard(R), opHost(hb, { alpha: 1 - k, radius: Math.min(W, H) * 0.04 * k })]
      }
    }
  }
  return null
}

// 主画面 3D 类（二）+ 卡片 3D 类

/** 主画面小窗（卡环 / 桌面 / 巨墙共用）：pipSize / pipRadius / pipBorder */
function winOp(q: Q, win: Box): { op: Op; geo: ReturnType<typeof hkG> } {
  const h = hk(q, win, clamp(q.n('pipRadius', 0.12), 0, 0.5) * Math.min(win.w, win.h), Math.max(0, q.n('pipBorder', 3)) * q.U, 0.36)
  return { op: opHost(h.box, { ...hkO(h), shadow: h.sh }), geo: hkG(h) }
}

/** 卡片区域里的一块透视平面（桌面、墙）：局部 x0..x1 × y0..y1，z，经 pre 变换，透视中心 = 卡片区域中心 */
const opSurface = (R: Box, pre: Mat, x0: number, y0: number, x1: number, y1: number, z: number, a: number, top: string, bottom: string, lines: number): Op => (x) => {
  if (a <= 0.003) return
  const cam = camAt(x.W, x.H, R)
  const cx = R.x + R.w / 2
  const cy = R.y + R.h / 2
  const at = (u: number, v: number): P2 | null => {
    const p = mApply(pre, [lerp(x0, x1, u), lerp(y0, y1, v), z])
    return proj(cam, [cx + p[0], cy + p[1], p[2]])
  }
  const q = [at(0, 0), at(1, 0), at(1, 1), at(0, 1)]
  if (q.some((p) => !p)) return
  const pts = q as P2[]
  const g = x.c
  g.save()
  g.globalAlpha *= a
  const gr = g.createLinearGradient(pts[0].x, pts[0].y, pts[3].x, pts[3].y)
  gr.addColorStop(0, top)
  gr.addColorStop(1, bottom)
  g.fillStyle = gr
  pathPts(g, pts)
  g.fill()
  g.clip()
  g.strokeStyle = rgba(x.o.accent, 0.3)
  g.lineWidth = Math.max(1, x.U)
  for (let i = 1; i < lines; i += 1) {
    const u = i / lines
    const a0 = at(u, 0)
    const a1 = at(u, 1)
    const b0 = at(0, u)
    const b1 = at(1, u)
    g.beginPath()
    if (a0 && a1) {
      g.moveTo(a0.x, a0.y)
      g.lineTo(a1.x, a1.y)
    }
    if (b0 && b1) {
      g.moveTo(b0.x, b0.y)
      g.lineTo(b1.x, b1.y)
    }
    g.stroke()
  }
  g.restore()
  g.save()
  g.globalAlpha *= a
  g.strokeStyle = rgba(x.o.accent, 0.7)
  g.lineWidth = Math.max(1, 1.6 * x.U)
  pathPts(g, pts)
  g.stroke()
  g.restore()
}

function plan3dB(q: Q): Plan | null {
  const { W, H, P, k, kIn } = q
  const cam = camOf(W, H)
  switch (q.id) {
    case 'host-door': {
      const ang = q.n('doorAngle', 66) * E.io3(c01((k - 0.25) / 0.75))
      const R = P ? fr(W, H, 0.14, 0.12, 0.86, 0.72) : fr(W, H, 0.13, 0.08, 0.87, 0.82)
      // 两扇空玻璃门：铰链在画面左右两边，门缝朝镜头打开；主画面正着缩小淡出，画在最上层
      const ML = chain(mT(0, H / 2, 0), mRy(-ang), mT(W / 4, 0, 0))
      const MR = chain(mT(W, H / 2, 0), mRy(ang), mT(-W / 4, 0, 0))
      const da = c01(k / 0.3)
      const hb = center(q.full, lerp(1, 0.4, k))
      const hr = Math.min(W, H) * 0.04 * k
      return {
        card: R, host: hb, hostA: 1 - k, hostR: hr, stageA: 1, cardT0: q.layIn * 0.5, cardT1: q.D - q.layOut,
        ops: [opStage(), opCard(R), opPlate(ML, W / 2, H, da), opPlate(MR, W / 2, H, da), opHost(hb, { alpha: 1 - k, radius: hr })]
      }
    }
    case 'host-fold': {
      const edge = q.s('foldEdge', 'top')
      const a = 75 * E.io3(c01((k - 0.25) / 0.75))
      const M = edge === 'bottom' ? chain(mT(W / 2, H, 0), mRx(a), mT(0, -H / 2, 0)) : edge === 'left' ? chain(mT(0, H / 2, 0), mRy(a), mT(W / 2, 0, 0)) : chain(mT(W / 2, 0, 0), mRx(-a), mT(0, H / 2, 0))
      const R =
        edge === 'bottom' ? (P ? fr(W, H, 0.06, 0.05, 0.94, 0.58) : fr(W, H, 0.1, 0.05, 0.9, 0.62))
          : edge === 'left' ? (P ? fr(W, H, 0.37, 0.08, 0.96, 0.76) : fr(W, H, 0.4, 0.08, 0.96, 0.84))
            : P ? fr(W, H, 0.06, 0.4, 0.94, 0.76) : fr(W, H, 0.1, 0.36, 0.9, 0.84)
      // 折起来的是一块空玻璃板；主画面正着缩小淡出，画在最上层
      const hb = center(q.full, lerp(1, 0.4, k))
      const hr = Math.min(W, H) * 0.04 * k
      return {
        card: R, host: hb, hostA: 1 - k, hostR: hr, stageA: 1, cardT0: q.layIn * 0.5, cardT1: q.D - q.layOut,
        ops: [opStage(), opCard(R), opPlate(M, W, H, c01(k / 0.3)), opHost(hb, { alpha: 1 - k, radius: hr })]
      }
    }
    case 'host-stack': {
      const n = Math.round(clamp(q.n('stackCount', 3), 2, 6))
      const card = P ? fr(W, H, 0.05, 0.4, 0.95, 0.76) : fr(W, H, 0.04, 0.1, 0.56, 0.82)
      const pw = P ? W * 0.8 : W * 0.46
      const ph = P ? H * 0.3 : H * 0.66
      const L0 = Math.max(W, H)
      const slot = (i: number): V3 => (P ? [W * 0.5 + (i - 1) * W * 0.07, H * 0.22 - (i - 1) * H * 0.05, L0 * (0.22 + (i - 1) * 0.1)] : [W * 0.74 + (i - 1) * W * 0.08, H * 0.45 - (i - 1) * H * 0.07, L0 * (0.18 + (i - 1) * 0.09)])
      const rotOf = (kk: number): Mat => (P ? mRx(-10 * kk) : mRy(-14 * kk))
      const at = (p: V3): V3 => {
        // 让投影落在 p 的屏幕位置
        const s = cam.f / (cam.f + p[2])
        return [cam.cx + (p[0] - cam.cx) / s, cam.cy + (p[1] - cam.cy) / s, p[2]]
      }
      const s1 = slot(1)
      const hp = at([lerp(W / 2, s1[0], k), lerp(H / 2, s1[1], k), s1[2] * k])
      const hw = lerp(W, pw, k)
      const hh = lerp(H, ph, k)
      // 主画面是卡堆最前面那张，正着不转；后面的空板才带倾角
      const Mh = chain(mT(hp[0], hp[1], hp[2]))
      const plates: Op[] = []
      for (let i = n - 1; i >= 2; i -= 1) {
        const p = at(slot(i))
        plates.push(opPlate(chain(mT(p[0], p[1], p[2]), rotOf(1)), pw, ph, k))
      }
      // 卡片从卡堆后面抽到前面
      const ccx = card.x + card.w / 2
      const ccy = card.y + card.h / 2
      const dz = (s1[2] + L0 * 0.06) * (1 - kIn)
      const sD = (cam.f + dz) / cam.f
      const pre = mT((s1[0] - ccx) * sD * (1 - kIn), (s1[1] - ccy) * sD * (1 - kIn), dz)
      return { card, host: panelBox(cam, Mh, hw, hh, W, H), stageA: 1, ops: [opStage(), ...plates, opHost(flatBox(cam, Mh, hw, hh), { shadow: k }), opCard(card, { pre })] }
    }
    case 'card-carousel': {
      const N = Math.round(clamp(q.n('carouselN', 5), 3, 10))
      const s = clamp(q.n('pipSize', 0.28), 0.1, 0.6)
      let win: Box
      let card: Box
      if (P) {
        const ww = s * W * 1.1
        win = { x: W / 2 - ww / 2, y: H * 0.03, w: ww, h: ww * 0.8 }
        card = fr(W, H, 0.06, (win.y + win.h) / H + 0.03, 0.94, 0.76)
      } else {
        const ww = s * W * 0.75
        win = { x: W * 0.03, y: H * 0.5 - ww * 0.4, w: ww, h: ww * 0.8 }
        card = fr(W, H, (win.x + win.w) / W + 0.03, 0.08, 0.96, 0.84)
      }
      const asp = clamp(card.w / card.h, 0.75, 1.9)
      const fw = Math.min(card.w, card.h * asp) * 0.92
      const fh = fw / asp
      const rr = (fw / 2 / Math.tan(Math.PI / N)) * 1.08
      const th = (1 - kIn) * (360 / N) * 1.5
      const pre = chain(mT(0, 0, rr), mRy(th), mT(0, 0, -rr))
      const camR = camAt(W, H, card)
      const back: Op[] = []
      const front: Op[] = []
      for (let j = 1; j < N; j += 1) {
        const ang = th + (j * 360) / N
        const M = chain(mT(card.x + card.w / 2, card.y + card.h / 2, rr), mRy(ang), mT(0, 0, -rr))
          ; (M[11] < 0 ? front : back).push(opPlate(M, fw, fh, k * 0.85, camR))
      }
      const w = winOp(q, win)
      return { card, ...w.geo, hostOver: true, stageA: 1, ops: [opStage(), ...back, opCard(card, { pre }), ...front, w.op] }
    }
    case 'card-desk': {
      const s = clamp(q.n('pipSize', 0.28), 0.1, 0.6)
      const ww = s * W * (P ? 1.5 : 0.9)
      const wh = ww * (P ? 0.7 : 0.68)
      const win: Box = { x: W / 2 - ww / 2, y: H * 0.03, w: ww, h: wh }
      const card = P ? fr(W, H, 0.04, (win.y + wh) / H + 0.02, 0.96, 0.76) : fr(W, H, 0.08, (win.y + wh) / H + 0.03, 0.92, 0.84)
      const tilt = q.n('deskTilt', 30) * k
      const pre = mRotAt(0, card.h * 0.46, 0, tilt, 0, 0)
      const w = winOp(q, win)
      return {
        card, ...w.geo, hostOver: true, stageA: 1,
        ops: [opStage(), opSurface(card, pre, -card.w * 0.6, -card.h * 0.75, card.w * 0.6, card.h * 0.62, 3, k, '#14203A', '#0A1222', 10), opCard(card, { pre }), w.op]
      }
    }
    case 'card-wall': {
      const s = clamp(q.n('pipSize', 0.28), 0.1, 0.6)
      const ww = s * W * (P ? 1.5 : 0.9)
      const wh = ww * 0.75
      const win: Box = P ? { x: W * 0.04, y: H * 0.76 - wh, w: ww, h: wh } : { x: W * 0.02, y: H * 0.84 - wh, w: ww, h: wh }
      const card = P ? fr(W, H, 0.04, 0.05, 0.96, clamp(win.y / H - 0.02, 0.3, 0.55)) : fr(W, H, 0.22, 0.06, 0.96, 0.84)
      const ang = q.n('wallAngle', 25)
      const zf = (1 - k) * 2.5 * Math.min(card.w, card.h)
      const pre = chain(mT(0, 0, zf), mRy(-ang))
      const w = winOp(q, win)
      return {
        card, ...w.geo, hostOver: true, stageA: 1,
        ops: [opStage(), opSurface(card, pre, -card.w * 0.85, -card.h * 0.8, card.w * 0.85, card.h * 0.8, 6, k, '#101A2C', '#070C16', 12), opCard(card, { pre }), w.op]
      }
    }
  }
  return null
}

// ── 入口 ─────────────────────────────────────────────────────────────

/** 这一刻的版式几何（卡片区域、主画面框、前后顺序、画法步骤） */
export function layoutGeom(id: string, W: number, H: number, v: MotionValues, t: number, D: number, content: Box | null = null, f: Focus = DEFAULT_FOCUS): LayGeom {
  const P = H > W * 1.08
  const layIn = Math.max(0, num(v, 'layIn', 0.5))
  const layOut = Math.max(0, num(v, 'layOut', 0.4))
  const kIn = layIn > 0.01 ? E.io3(c01(t / layIn)) : 1
  const kOut = layOut > 0.01 ? E.io3(c01((D - t) / layOut)) : 1
  const k = Math.min(kIn, kOut)
  const lid = LAY.has(id) ? id : 'pip-corner'
  // 接力：前一种版式按停稳（k = 1、换位类已换完）算一遍，拿它的主画面窗口
  const prev = str(v, 'prevLayout', '')
  let from: Q['from'] = null
  if (prev && prev !== lid && LAY.get(prev)?.morph && LAY.get(lid)?.morph && layIn > 0.01) {
    const pg = layoutGeom(prev, W, H, { ...v, layout: prev, prevLayout: '', layIn: 0, layOut: 0 }, 2, 2, content, f)
    if (pg.hostA >= 0.5) from = { box: pg.host ?? { x: 0, y: 0, w: W, h: H }, r: pg.hostR, bd: pg.hostBorder, ff: pg.faceFrac }
  }
  const q: Q = {
    id: lid,
    W, H, P, U: Math.min(W, H) / 1080, v, t, D, k, kIn, kOut, layIn, layOut, content, f,
    face: faceOnScreen(W, H, content, f),
    full: { x: 0, y: 0, w: W, h: H },
    band: (P ? 0.78 : 0.86) * H,
    n: (key, d) => num(v, key, d),
    s: (key, d) => str(v, key, d),
    from
  }
  const p = planFull(q) ?? planSplit(q) ?? planPip(q) ?? plan3dA(q) ?? plan3dB(q) ?? (planPip({ ...q, id: 'pip-corner' }) as Plan)
  // 卡片时间窗：离场做完主画面才切出；接力时主画面基本到位才入场
  let t0 = p.cardT0 ?? layIn * (from ? 0.6 : 0.4)
  let t1 = p.cardT1 ?? D - layOut
  if (t1 - t0 < 0.5) {
    t0 = 0
    t1 = D
  }
  return {
    card: p.card, host: p.host === undefined ? q.full : p.host, hostA: p.hostA ?? 1, hostR: p.hostR ?? 0, hostBorder: p.hostBorder ?? 0, hostOver: p.hostOver ?? false,
    stageA: p.stageA ?? 0, faceFrac: p.faceFrac ?? 0, k, cardT0: t0, cardT1: t1, divider: p.divider ?? null, ops: p.ops
  }
}

/** 版式：清空 → 按这一种版式的步骤画舞台 / 主画面 / 卡片。drawCard(画到哪, 区域, 卡片内秒, 卡片片长, 额外姿态) */
export function paintLayout(c: CanvasRenderingContext2D, W: number, H: number, id: string, v: MotionValues, t: number, D: number, o: LayoutPaint, drawCard: DrawCard): LayGeom {
  const content = o.snap ? hostContent(o.snap, o.clipId) : null
  const f = content ? hostFocus(o.face, content, o.box) : DEFAULT_FOCUS
  const g = layoutGeom(id, W, H, v, t, D, content, f)
  const x: LayCtx = { c, W, H, U: Math.min(W, H) / 1080, v, t, D, o, content, f, cam: camOf(W, H), g, drawCard, surfs: [] }
  c.save()
  try {
    c.fillStyle = '#05070C'
    c.fillRect(0, 0, W, H)
    HOST_DRAWS = []
    for (const op of g.ops) op(x)
  } finally {
    for (const s of x.surfs) releaseSurface(s)
    c.restore()
  }
  return g
}

function stageOf(c: CanvasRenderingContext2D, W: number, H: number, v: MotionValues, t: number, o: LayoutPaint, a: number): void {
  if (a <= 0.003) return
  c.save()
  c.globalAlpha *= a
  paintStage(c, W, H, str(v, 'stage', 'grid'), { color: str(v, 'stageColor', STAGE_COLOR[o.family]), accent: o.accent, accent2: o.accent2, flow: num(v, 'stageFlow', 1), t })
  c.restore()
}

// ── 底板：两张卡之间只有主画面时 ─────────────────────────────────────

export function baseParams(family: TfFamily, accent: string, accent2: string): MotionParamDef[] {
  const notCover = [{ key: 'hostMode', not: ['cover'] }]
  const isStage = [{ key: 'hostMode', is: ['stage'] }]
  const isBlur = [{ key: 'hostMode', is: ['blur'] }]
  return [
    Sel('hostMode', '主画面怎么摆', 'look', 'cover', [
      ['cover', '铺满（去掉黑边）'],
      ['stage', '方窗 + 舞台'],
      ['blur', '方窗 + 原画虚化底']
    ]),
    Rng('hostZoom', '主画面推近', 'look', 1, 2.5, 0.05, 1),
    Rng('hostDim', '主画面压暗', 'look', 0, 0.8, 0.02, 0),
    { ...Rng('winSize', '方窗大小（占画面短边）', 'look', 0.5, 0.95, 0.01, 0.78), when: notCover },
    { ...Rng('winRadius', '方窗圆角', 'look', 0, 0.3, 0.01, 0.06), when: notCover },
    { ...Rng('winBorder', '方窗描边粗细', 'look', 0, 12, 0.5, 2, 'px'), when: notCover },
    { ...C('accent', '描边 / 舞台主色', accent), when: notCover },
    { ...C('accent2', '舞台辅色', accent2), when: isStage },
    { ...Sel('stage', '舞台样式', 'look', 'grid', TF_STAGES), when: isStage },
    { ...C('stageColor', '舞台底色', STAGE_COLOR[family]), when: isStage },
    { ...Rng('stageFlow', '舞台流动速度', 'anim', 0, 3, 0.1, 1), when: [...isStage, { key: 'stage', not: ['plain'] }] },
    { ...Rng('bgBlur', '底层虚化', 'look', 4, 40, 1, 18, 'px'), when: isBlur },
    { ...Rng('bgDim', '底层压暗', 'look', 0, 0.8, 0.02, 0.35), when: isBlur }
  ]
}

/** 底板：主画面铺满 / 方窗 + 舞台 / 方窗 + 原画虚化底 */
export function paintHostOnly(c: CanvasRenderingContext2D, W: number, H: number, v: MotionValues, t: number, o: LayoutPaint): void {
  const content = o.snap ? hostContent(o.snap, o.clipId) : null
  const f = content ? hostFocus(o.face, content, o.box) : DEFAULT_FOCUS
  const P = H > W * 1.08
  const U = Math.min(W, H) / 1080
  const mode = str(v, 'hostMode', 'cover')
  const zoom = num(v, 'hostZoom', 1)
  const dim = num(v, 'hostDim', 0)
  c.save()
  c.fillStyle = '#05070C'
  c.fillRect(0, 0, W, H)
  const full: Box = { x: 0, y: 0, w: W, h: H }
  if (mode === 'cover') {
    drawHost(c, o.snap, content, full, f, { zoom, dim })
    c.restore()
    return
  }
  if (mode === 'stage') stageOf(c, W, H, v, t, { ...o, accent: str(v, 'accent', o.accent), accent2: str(v, 'accent2', o.accent2) }, 1)
  else drawHost(c, o.snap, content, full, f, { zoom: 1.08, blur: num(v, 'bgBlur', 18) * U, dim: num(v, 'bgDim', 0.35) })
  const side = clamp(num(v, 'winSize', 0.78), 0.2, 1) * Math.min(W, H)
  const cy = P ? Math.min(H * 0.42, H * 0.76 - side / 2) : Math.min(H * 0.47, H * 0.84 - side / 2)
  const win: Box = { x: W / 2 - side / 2, y: cy - side / 2, w: side, h: side }
  drawHost(c, o.snap, content, win, f, {
    zoom, dim, radius: clamp(num(v, 'winRadius', 0.06), 0, 0.5) * side,
    border: Math.max(0, num(v, 'winBorder', 2)) * U, borderColor: str(v, 'accent', o.accent), shadow: 1
  })
  c.restore()
}
