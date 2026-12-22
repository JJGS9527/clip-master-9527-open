/**
 * 蓝阶实验室（简约演示 风格 9）新一批组件的公共画法：真实透视的直角切边立体卡、卡面贴图、配色、文字、入场出场。
 * 卡面先画进一张离屏画布，再按卡片四角的三维投影分块贴上去，字和图形跟着卡面一起倾斜。
 */
import { clamp, E, fam, mixColor, rgba, shade, type Fam } from './motionLib/kit'
import { numParam, strParam, type MotionValues } from './motionParams'

export type Ctx = CanvasRenderingContext2D
export type Pt = readonly [number, number]
type P3 = readonly [number, number, number]

export const DEG = Math.PI / 180
export const AD_BLUE = '#327EC8'
export const AD_SKY = '#8CC8F2'
export const AD_INK = '#112A50'

/** 一张卡的位置和姿态（角度用弧度，depth 是卡片厚度，单位像素） */
export type Pose = { x: number; y: number; w: number; h: number; z: number; yaw: number; pitch: number; roll: number; depth: number }

/** 配色和质感（全部来自参数） */
export type Skin = {
  accent: string
  accent2: string
  face: string
  ink: string
  sub: string
  shadow: number
  chamfer: number
  font: Fam
  titleScale: number
}

export function skinOf(v: MotionValues, accent = AD_BLUE): Skin {
  const a = strParam(v, 'accent', accent) || accent
  return {
    accent: a,
    accent2: strParam(v, 'accent2', AD_SKY) || AD_SKY,
    face: strParam(v, 'face', '#FFFFFF') || '#FFFFFF',
    ink: strParam(v, 'ink', AD_INK) || AD_INK,
    sub: mixColor(strParam(v, 'ink', AD_INK) || AD_INK, a, 0.45),
    shadow: clamp(numParam(v, 'shadow', 1), 0, 2),
    chamfer: clamp(numParam(v, 'chamfer', 1), 0, 2.5),
    font: (strParam(v, 'font', 'sans') || 'sans') as Fam,
    titleScale: clamp(numParam(v, 'titleScale', 1), 0.5, 1.8)
  }
}

export function polygon(c: Ctx, pts: readonly Pt[]): void {
  c.beginPath()
  c.moveTo(pts[0]![0], pts[0]![1])
  for (let i = 1; i < pts.length; i += 1) c.lineTo(pts[i]![0], pts[i]![1])
  c.closePath()
}

function outline(w: number, h: number, chamfer: number): Pt[] {
  const cut = Math.min(w, h) * 0.085 * chamfer
  if (cut < 0.5) return [[0, 0], [w, 0], [w, h], [0, h]]
  return [[cut, 0], [w - cut, 0], [w, cut], [w, h - cut], [w - cut, h], [cut, h], [0, h - cut], [0, cut]]
}

/** 卡面局部坐标（0..w, 0..h, 往卡片里为负 dz）投到画面 */
export function project(p: Pose): (x: number, y: number, dz?: number) => P3 {
  const sr = Math.sin(p.roll), cr = Math.cos(p.roll)
  const sy = Math.sin(p.yaw), cy = Math.cos(p.yaw)
  const sx = Math.sin(p.pitch), cx = Math.cos(p.pitch)
  const distance = Math.max(p.w, p.h) * 2.35
  return (x, y, dz = 0) => {
    const a = x - p.w / 2
    const b = y - p.h / 2
    const tx = a * cy + dz * sy
    const tz = -a * sy + dz * cy
    const ty = b * cx - tz * sx
    const z = tz * cx + b * sx + p.z
    const k = distance / Math.max(distance * 0.43, distance - z)
    return [p.x + (tx * cr - ty * sr) * k, p.y + (tx * sr + ty * cr) * k, z]
  }
}

let art: OffscreenCanvas | HTMLCanvasElement | undefined

function artCanvas(): OffscreenCanvas | HTMLCanvasElement {
  art ??= typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(1, 1) : document.createElement('canvas')
  return art
}

/**
 * 三角形每条边沿外法线推出 e 像素（顶点取相邻两条外推边的交点，尖角处限长）。
 * 只把顶点从重心往外推时，细长三角形的斜边几乎不动，相邻两块之间会漏出一条斜缝。
 */
function grown(q: readonly P3[], e: number): Pt[] {
  const area = (q[1]![0] - q[0]![0]) * (q[2]![1] - q[0]![1]) - (q[2]![0] - q[0]![0]) * (q[1]![1] - q[0]![1])
  const sg = area >= 0 ? 1 : -1
  const nrm = q.map((p, i) => {
    const r = q[(i + 1) % 3]!
    const dx = r[0] - p[0], dy = r[1] - p[1]
    const L = Math.hypot(dx, dy) || 1
    return [(sg * dy) / L, (-sg * dx) / L] as const
  })
  return q.map((p, i) => {
    const n1 = nrm[(i + 2) % 3]!, n2 = nrm[i]!
    const k = e / Math.max(0.12, 1 + n1[0] * n2[0] + n1[1] * n2[1])
    let dx = (n1[0] + n2[0]) * k, dy = (n1[1] + n2[1]) * k
    const len = Math.hypot(dx, dy)
    if (len > e * 3) { dx *= (e * 3) / len; dy *= (e * 3) / len }
    return [p[0] + dx, p[1] + dy]
  })
}

/** 卡面贴图：分块仿射贴到投影后的四边形上（只画每块对应的源区域，块之间外扩一点点免得出缝） */
function mapArt(c: Ctx, pose: Pose, proj: ReturnType<typeof project>, paint: (g: Ctx, w: number, h: number) => void): void {
  const { w, h } = pose
  const image = artCanvas()
  const scale = Math.min(2, Math.max(1, 900 / Math.max(w, h)))
  const iw = Math.max(1, Math.ceil(w * scale))
  const ih = Math.max(1, Math.ceil(h * scale))
  if (image.width !== iw) image.width = iw
  if (image.height !== ih) image.height = ih
  const g = image.getContext('2d') as Ctx | null
  if (!g) return
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.clearRect(0, 0, iw, ih)
  g.setTransform(iw / w, 0, 0, ih / h, 0, 0)
  paint(g, w, h)
  const cols = Math.abs(pose.yaw) > 0.5 ? 8 : 6
  const rows = Math.abs(pose.pitch) > 0.45 ? 5 : 4
  const dx = w / cols, dy = h / rows
  const sxk = iw / w, syk = ih / h
  const tri = (a: P3, b: P3, d: P3, x: number, y: number, ux: number, uy: number): void => {
    const xx = (b[0] - a[0]) / ux, xy = (b[1] - a[1]) / ux
    const yx = (d[0] - a[0]) / uy, yy = (d[1] - a[1]) / uy
    c.save()
    polygon(c, grown([a, b, d], 0.9))
    c.clip()
    c.transform(xx, xy, yx, yy, a[0] - xx * x - yx * y, a[1] - xy * x - yy * y)
    const x0 = Math.max(0, Math.min(x, x + ux) - 3), y0 = Math.max(0, Math.min(y, y + uy) - 3)
    const x1 = Math.min(w, Math.max(x, x + ux) + 3), y1 = Math.min(h, Math.max(y, y + uy) + 3)
    c.drawImage(image, x0 * sxk, y0 * syk, (x1 - x0) * sxk, (y1 - y0) * syk, x0, y0, x1 - x0, y1 - y0)
    c.restore()
  }
  for (let i = 0; i < cols; i += 1) {
    for (let j = 0; j < rows; j += 1) {
      const x = i * dx, y = j * dy
      const a = proj(x, y), b = proj(x + dx, y), d = proj(x, y + dy), f = proj(x + dx, y + dy)
      tri(a, b, d, x, y, dx, dy)
      tri(f, d, b, x + dx, y + dy, -dx, -dy)
    }
  }
}

export type PanelOpt = {
  /** 0..1 整张卡的不透明度 */
  alpha?: number
  /** 0..1 高亮（卡面带强调色、侧边更亮） */
  lit?: number
  /** 卡面底色（默认皮肤的 face） */
  face?: string
  /** 侧边颜色（默认强调色） */
  edge?: string
  /** 不画投影 */
  flat?: boolean
}

let layer: OffscreenCanvas | HTMLCanvasElement | undefined

function layerOf(w: number, h: number): OffscreenCanvas | HTMLCanvasElement {
  layer ??= typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(1, 1) : document.createElement('canvas')
  if (layer.width < w) layer.width = Math.ceil(w)
  if (layer.height < h) layer.height = Math.ceil(h)
  return layer
}

/**
 * 画一张立体卡：投影、按受光明暗的侧边、白色卡面，卡面内容用 inside 在 0..w × 0..h 里画。
 * 半透明（入场 / 出场淡入淡出、外层不透明度）时先在离屏层里按不透明画好再整张叠上去：
 * 直接半透明画的话，卡面分块贴图的重叠边会显出网格、侧边会从卡面底下透出来。
 */
export function panel(c: Ctx, pose: Pose, sk: Skin, inside?: (g: Ctx, w: number, h: number) => void, o: PanelOpt = {}): void {
  const alpha = clamp(o.alpha ?? 1)
  if (alpha < 0.004 || pose.w < 2 || pose.h < 2) return
  const eff = c.globalAlpha * alpha
  if (eff > 0.995 || typeof c.getTransform !== 'function') {
    c.save()
    c.globalAlpha *= alpha
    drawPanel(c, pose, sk, inside, o)
    c.restore()
    return
  }
  const proj = project(pose)
  const M = c.getTransform()
  const k = Math.hypot(M.a, M.b) || 1
  const pts = [proj(0, 0), proj(pose.w, 0), proj(pose.w, pose.h), proj(0, pose.h), proj(0, 0, -pose.depth), proj(pose.w, 0, -pose.depth), proj(pose.w, pose.h, -pose.depth), proj(0, pose.h, -pose.depth)]
  const dev = pts.map(([x, y]) => [M.a * x + M.c * y + M.e, M.b * x + M.d * y + M.f] as const)
  const S = Math.min(pose.w, pose.h)
  const m = (o.flat ? 4 : S * (0.12 * sk.shadow * 1.6 + 0.1)) * k + 4
  const cw = c.canvas.width
  const ch = c.canvas.height
  const x0 = Math.max(0, Math.floor(Math.min(...dev.map((q) => q[0])) - m))
  const y0 = Math.max(0, Math.floor(Math.min(...dev.map((q) => q[1])) - m))
  const x1 = Math.min(cw, Math.ceil(Math.max(...dev.map((q) => q[0])) + m))
  const y1 = Math.min(ch, Math.ceil(Math.max(...dev.map((q) => q[1])) + m))
  if (x1 - x0 < 1 || y1 - y0 < 1) return
  const L = layerOf(x1 - x0, y1 - y0)
  const g = L.getContext('2d') as Ctx | null
  if (!g) return
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.globalAlpha = 1
  g.globalCompositeOperation = 'source-over'
  g.clearRect(0, 0, x1 - x0, y1 - y0)
  g.setTransform(M.a, M.b, M.c, M.d, M.e - x0, M.f - y0)
  drawPanel(g, pose, sk, inside, o)
  c.save()
  c.setTransform(1, 0, 0, 1, 0, 0)
  c.globalAlpha = eff
  c.drawImage(L, 0, 0, x1 - x0, y1 - y0, x0, y0, x1 - x0, y1 - y0)
  c.restore()
}

function drawPanel(c: Ctx, pose: Pose, sk: Skin, inside: ((g: Ctx, w: number, h: number) => void) | undefined, o: PanelOpt): void {
  const proj = project(pose)
  const front = outline(pose.w, pose.h, sk.chamfer)
  const face = front.map(([x, y]) => proj(x, y))
  const back = front.map(([x, y]) => proj(x, y, -pose.depth))
  const flat = (q: readonly P3[]): Pt[] => q.map(([x, y]) => [x, y])
  const edge = o.edge ?? sk.accent
  const lit = clamp(o.lit ?? 0)
  const S = Math.min(pose.w, pose.h)
  const cx = face.reduce((s, q) => s + q[0], 0) / face.length
  const cy = face.reduce((s, q) => s + q[1], 0) / face.length
  c.save()
  if (!o.flat && sk.shadow > 0.01) {
    c.save()
    c.shadowColor = rgba('#1D4A8C', 0.26 * sk.shadow)
    c.shadowBlur = S * 0.12 * sk.shadow
    c.shadowOffsetX = S * 0.025
    c.shadowOffsetY = S * 0.08 * sk.shadow
    polygon(c, flat(back))
    c.fillStyle = rgba(edge, 0.3)
    c.fill()
    c.restore()
  }
  const sides = face.map((q, i) => {
    const j = (i + 1) % face.length
    const quad = [q, face[j]!, back[j]!, back[i]!]
    const mx = (q[0] + face[j]![0]) / 2 - cx
    const my = (q[1] + face[j]![1]) / 2 - cy
    const r = Math.max(1e-3, Math.hypot(mx, my))
    return { quad, z: quad.reduce((s, p) => s + p[2], 0), light: -(mx / r) * 0.42 - (my / r) * 0.9 }
  }).sort((a, b) => a.z - b.z)
  for (const s of sides) {
    polygon(c, flat(s.quad))
    c.fillStyle = shade(mixColor(edge, '#FFFFFF', lit * 0.25), clamp(0.18 + s.light * 0.42, -0.35, 0.72))
    c.fill()
  }
  polygon(c, flat(face))
  const g = c.createLinearGradient(cx - pose.w / 2, cy - pose.h / 2, cx + pose.w / 2, cy + pose.h / 2)
  const base = o.face ?? sk.face
  g.addColorStop(0, base)
  g.addColorStop(0.55, mixColor(base, edge, 0.05 + lit * 0.08))
  g.addColorStop(1, mixColor(mixColor(base, edge, 0.08 + lit * 0.12), sk.accent2, 0.2))
  c.fillStyle = g
  c.fill()
  c.lineWidth = Math.max(0.8, S * 0.007)
  c.strokeStyle = lit > 0.02 ? mixColor('#F8FCFF', edge, lit * 0.8) : '#F8FCFF'
  c.stroke()
  if (inside) {
    c.save()
    polygon(c, flat(face))
    c.clip()
    mapArt(c, pose, proj, inside)
    c.restore()
  }
  c.restore()
}

/** 一行字：超宽就缩字号（最小到 38%），align 默认左对齐、垂直居中 */
export function write(g: Ctx, value: string, x: number, y: number, size: number, maxW: number, color: string,
  weight = 700, align: CanvasTextAlign = 'left', font: Fam = 'sans'): void {
  const text = Array.from(String(value ?? '').trim()).slice(0, 80).join('')
  if (!text || maxW <= 0 || size <= 0.5) return
  g.font = `${weight} ${size}px ${fam(font)}`
  const fit = clamp(maxW / Math.max(0.01, g.measureText(text).width), 0.38, 1)
  g.font = `${weight} ${size * fit}px ${fam(font)}`
  g.fillStyle = color
  g.textAlign = align
  g.textBaseline = 'middle'
  g.fillText(text, x, y, maxW)
}

/** 多行（中文按字折行，最多 lines 行，超出的最后一行加省略号） */
export function para(g: Ctx, value: string, x: number, y: number, size: number, maxW: number, color: string,
  lines = 2, weight = 520, font: Fam = 'sans', lh = 1.35): number {
  const text = String(value ?? '').trim()
  if (!text || maxW <= 0) return 0
  g.font = `${weight} ${size}px ${fam(font)}`
  const out: string[] = []
  let cur = ''
  for (const ch of Array.from(text)) {
    if (ch === '\n') { out.push(cur); cur = ''; continue }
    if (g.measureText(cur + ch).width > maxW && cur) { out.push(cur); cur = ch } else cur += ch
  }
  if (cur) out.push(cur)
  const shown = out.slice(0, lines)
  if (out.length > lines) shown[lines - 1] = shown[lines - 1]!.slice(0, -1) + '…'
  g.fillStyle = color
  g.textAlign = 'left'
  g.textBaseline = 'middle'
  shown.forEach((line, i) => g.fillText(line, x, y + i * size * lh, maxW))
  return shown.length
}

export const ENTER_MODES: Array<[string, string]> = [
  ['flip', '侧翻转入'], ['rise', '下方升起'], ['slide', '侧向滑入'], ['unfold', '向上翻起'], ['zoom', '由远推近'], ['fade', '原地淡入']
]
export const EXIT_MODES: Array<[string, string]> = [
  ['fade', '原地淡出'], ['sink', '下沉淡出'], ['flip', '侧翻离场'], ['slide', '侧向滑走'], ['zoom', '退远消失']
]

/** 入场（k：0→1）或出场（x：0→1）作用到一张卡的姿态上；dir 决定从哪边来 */
export function moved(p: Pose, mode: string, k: number, dir: number, w: number, h: number, leaving = false): { pose: Pose; alpha: number } {
  const q = clamp(k)
  const r = leaving ? q : 1 - q
  const e = leaving ? E.in2(q) : 1 - E.out3(q)
  switch (mode) {
    case 'flip': return { pose: { ...p, yaw: p.yaw + dir * e * 1.25 }, alpha: clamp(1 - e * 1.1) }
    case 'rise': return { pose: { ...p, y: p.y + e * h * 0.14 }, alpha: clamp(1 - e * 1.2) }
    case 'sink': return { pose: { ...p, y: p.y + e * h * 0.12 }, alpha: clamp(1 - e * 1.1) }
    case 'slide': return { pose: { ...p, x: p.x + dir * e * w * 0.32, yaw: p.yaw + dir * e * 0.35 }, alpha: clamp(1 - e * 1.05) }
    case 'unfold': return { pose: { ...p, pitch: p.pitch - e * 1.2, y: p.y + e * p.h * 0.3 }, alpha: clamp(1 - e * 1.05) }
    case 'zoom': {
      const s = 1 - e * 0.42
      return { pose: { ...p, w: p.w * s, h: p.h * s, depth: p.depth * s }, alpha: clamp(1 - e * 1.4) }
    }
    default: return { pose: p, alpha: clamp(1 - r) }
  }
}

/** 0..1 的局部进度：从 start 秒开始走 dur 秒（缓动 out3） */
export const local = (T: number, start: number, dur: number): number => E.out3(clamp((T - start) / Math.max(1e-3, dur)))

/** 数值文案：保留前后缀，数字按 k 滚动 */
export function fmtValue(raw: string, k: number, dec = -1): string {
  const m = /^(.*?)(-?\d[\d,]*(?:\.\d+)?)(.*)$/.exec(raw)
  if (!m) return raw
  const n = Number(m[2]!.replace(/,/g, ''))
  if (!Number.isFinite(n)) return raw
  const d = dec >= 0 ? dec : (m[2]!.split('.')[1]?.length ?? 0)
  return `${m[1]}${(n * clamp(k)).toFixed(d)}${m[3]}`
}
