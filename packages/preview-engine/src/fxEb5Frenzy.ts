/**
 * 视频效果「节奏快切」第一种剪辑风格「疯狂快闪」（fx-eb5-frenzy）—— 快切、快闪、抽象的短片。
 *
 * 规矩：**背景永远是原画，不动**；所有滤镜、闪光、遮罩只作用在抠出来的人身上。没有字幕，文字只用来打标题。
 *
 * 从一组独立设计师海报里提炼的是「人身上的处理」，不是海报版式：
 * - 人的滤镜（looks）：粉色双色、红色高反差、酸性绿黄、蓝紫噪点、黑黄单色、冷蓝、颗粒黑白、复印网点、一刀切粉红剪影、暗色发光剪影、负片；
 * - 白闪（flash）：每一刀开头人先闪两帧——纯白发光 / 纯黑剪影 / 负片 / 荧光色剪影，之后人身上还有一下白色余光；标题出现那一刻人频闪；
 * - 从主体身上长出来的元素（extras）：剪影回声（一圈圈往外扩的彩色剪影）、贴纸描边影、细节条窗（人的眼睛 / 物体的上部放大进一条横窗）、
 *   选区框（图像编辑的自由变换框吸到主体上，里面再框出细节换一种滤镜）、横切错位（主体切成几条横带、换滤镜左右错开）、尖星；
 * - 抠出来的不一定是人：物体、动物、车、产品都行，排版按透明通道里主体的外框，写过人脸框才按眼睛；
 * - 标题（title / titles）：液态拉扯、熔化锯齿、泡泡涂鸦、竖拉窄体、双线描边几种字，夹在背景和人之间（人挡住标题一部分）。
 * 每一刀整幅画面一起冲击推近、轻微歪斜（只是镜头在动，背景本身不加滤镜），人身上带 RGB 撕裂。
 *
 * 必须加在 matte_layer 抠好的人像层上；没抠像时分不出人，只画标题。
 * 眉头注释不 import 引擎（技能索引自检会把引擎换成桩），元件表照本文件写，改元件时一起改。
 */

import { boolParam, numParam as wnum, strParam as wstr, type MotionValues } from './motionParams'
import { effectFont } from './effectFonts'
import type { Eb3EffectDef, Eb3Painter } from './fxEb3'
import { B, I, R, Sel, T, clamp, clamp01, faceRect, frameOf, hash, isMatted, pictOf, sec, timeOf, type Box, type Ctx, type FxItem } from './fxWgKit'

const LOOKS = ['pink', 'red', 'acid', 'violet', 'lemon', 'ice', 'mono', 'xerox', 'sil', 'ghost', 'neg'] as const
type LookName = (typeof LOOKS)[number]
const EXTRAS = ['echo', 'outline', 'strip', 'select', 'split', 'stars'] as const
type ExtraName = (typeof EXTRAS)[number]
const FLASHES = ['white', 'black', 'neg', 'color'] as const
type FlashKind = (typeof FLASHES)[number]
const TSTYLES = ['liquid', 'melt', 'bubble', 'stretch', 'outline'] as const
type TStyle = (typeof TSTYLES)[number]

export const EB5FRENZY_EFFECT_ASSETS: Eb3EffectDef[] = [
  {
    id: 'fx-eb5-frenzy',
    name: '疯狂快闪（整片，加在 matte_layer 抠好的层上：背景保持原画，只有人在变——每一刀换一种人像滤镜（双色 / 网点 / 剪影 / 负片…），刀口人先白闪两帧；人身上长出剪影回声、眼睛条窗、银框换色、横切错位；标题夹在背景和人之间。没有字幕）',
    category: 'eb3',
    durationFrames: 300,
    params: [
      T('title', '开场标题（/ 换行；空 = 不要）', ''),
      T('titles', '后面的标题（「秒 文字」用 | 分隔，/ 换行；那一刻人频闪、标题砸出来）', ''),
      sec(R('titleHold', '每个标题停多久', 'anim', 0.4, 8, 0.01, 1.6)),
      Sel('tstyle', '标题字', 'look', 'auto', [
        ['auto', '轮着用'],
        ['liquid', '液态拉扯'],
        ['melt', '熔化锯齿'],
        ['bubble', '泡泡涂鸦'],
        ['stretch', '竖拉窄体'],
        ['outline', '双线描边']
      ]),
      Sel('tlayer', '标题在哪层', 'look', 'behind', [
        ['behind', '人后面（人挡住标题一部分）'],
        ['front', '人前面']
      ]),
      T('looks', '人的滤镜（逗号分隔，按 seed 打乱轮着用：pink / red / acid / violet / lemon / ice / mono / xerox / sil / ghost / neg）', LOOKS.join(',')),
      T('extras', '从主体身上长出来的元素（逗号分隔：echo 剪影回声 / outline 贴纸描边影 / strip 细节条窗 / select 选区框 / split 横切错位 / stars 尖星）', EXTRAS.join(',')),
      R('extra', '每一刀带元素的比例', 'anim', 0, 1, 0.01, 0.6),
      B('firstFlash', '片段第一刀先白闪', 'anim', true),
      R('burst', '片段开头连闪几帧（卡重拍）', 'anim', 0, 12, 1, 0),
      T('cuts', '切点（秒，逗号分隔，卡音乐拍点用；空 = 按 rate 自动切）', ''),
      sec(R('rate', '自动切：平均每一刀停多久', 'anim', 0.15, 3, 0.01, 0.5)),
      R('flash', '刀口白闪的比例', 'anim', 0, 1, 0.01, 0.6),
      R('strobe', '标题出现时人频闪几帧', 'anim', 0, 12, 1, 6),
      R('shake', '冲击推近 / 歪斜 / 抖动（整幅画面一起，像镜头在动）', 'anim', 0, 1, 0.01, 0.6),
      R('rgb', '人身上的 RGB 撕裂', 'look', 0, 1, 0.01, 0.6),
      R('grain', '人身上的颗粒', 'look', 0, 1, 0.01, 0.5),
      R('seed', '随机种子（换一个数，滤镜顺序 / 白闪落点就换一套）', 'anim', 0, 99, 1, 7),
      ...Array.from({ length: 6 }, (_, i) => I(i ? `img${i + 1}` : 'img', `换背景素材 ${i + 1}（按素材起点出来，原样铺在人后面）`)),
      sec(R('hold', '一张换背景素材停多久', 'anim', 0.4, 12, 0.01, 2))
    ]
  }
]

export const EB5FRENZY_IDS: ReadonlySet<string> = new Set(EB5FRENZY_EFFECT_ASSETS.map((item) => item.id))

type Tools = { values: (i: FxItem) => MotionValues; snapshot: (s: string, w: HTMLCanvasElement) => HTMLCanvasElement | null; image: (p: string) => CanvasImageSource | null }
type Pt = { x: number; y: number }
type Stops = Array<[number, string]>

/** 眼睛在脸框中心上方多少个脸高 */
const EYE_K = 0.14
const easeOut = (u: number): number => 1 - (1 - clamp01(u)) ** 3
const isCjk = (s: string): boolean => /[\u3400-\u9fff\u3040-\u30ff\uac00-\ud7af]/.test(s)

// ── 画布池 ──────────────────────────────────────────────────────────

const pool = new Map<string, HTMLCanvasElement>()
function cv(name: string, w: number, h: number): [HTMLCanvasElement, Ctx] {
  let c = pool.get(name)
  if (!c) {
    c = document.createElement('canvas')
    pool.set(name, c)
  }
  const W = Math.max(2, Math.round(w))
  const H = Math.max(2, Math.round(h))
  if (c.width !== W) c.width = W
  if (c.height !== H) c.height = H
  const g = c.getContext('2d', { willReadFrequently: true }) as Ctx
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.globalAlpha = 1
  g.globalCompositeOperation = 'source-over'
  g.filter = 'none'
  g.shadowBlur = 0
  g.shadowColor = 'transparent'
  g.imageSmoothingEnabled = true
  g.clearRect(0, 0, W, H)
  return [c, g]
}

// ── 像素滤镜（只对人做） ─────────────────────────────────────────────

let NOISE: Float32Array | null = null
function noiseTab(): Float32Array {
  if (!NOISE) {
    NOISE = new Float32Array(65536)
    for (let i = 0; i < 65536; i += 1) NOISE[i] = hash(i * 1.618 + 0.37)
  }
  return NOISE
}

const hexRgb = (s: string): [number, number, number] => {
  const n = parseInt(s.replace('#', '').slice(0, 6), 16) || 0
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

const lutCache = new Map<string, Uint8ClampedArray>()
function lutOf(stops: Stops): Uint8ClampedArray {
  const key = stops.map(([p, c]) => `${p}${c}`).join(',')
  const hit = lutCache.get(key)
  if (hit) return hit
  const out = new Uint8ClampedArray(256 * 3)
  const cs = stops.map(([p, c]) => [p, ...hexRgb(c)] as [number, number, number, number])
  for (let i = 0; i < 256; i += 1) {
    const u = i / 255
    let j = 0
    while (j < cs.length - 2 && u > cs[j + 1][0]) j += 1
    const a = cs[j]
    const b = cs[Math.min(cs.length - 1, j + 1)]
    const k = b[0] > a[0] ? clamp01((u - a[0]) / (b[0] - a[0])) : 0
    out[i * 3] = a[1] + (b[1] - a[1]) * k
    out[i * 3 + 1] = a[2] + (b[2] - a[2]) * k
    out[i * 3 + 2] = a[3] + (b[3] - a[3]) * k
  }
  lutCache.set(key, out)
  return out
}

/** 按亮度印成一条渐变色，加对比、加噪点；透明像素不动 */
function mapTone(g: Ctx, w: number, h: number, stops: Stops, contrast: number, noise: number, frame: number): void {
  const img = g.getImageData(0, 0, w, h)
  const d = img.data
  const lut = lutOf(stops)
  const N = noiseTab()
  const off = (frame * 7919) & 65535
  for (let p = 0, i = 0; p < d.length; p += 4, i += 1) {
    if (d[p + 3] === 0) continue
    let L = (0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2]) / 255
    L = (L - 0.5) * contrast + 0.5
    if (noise) L += (N[(i + off) & 65535] - 0.5) * noise
    const k = Math.max(0, Math.min(255, Math.round(L * 255))) * 3
    d[p] = lut[k]
    d[p + 1] = lut[k + 1]
    d[p + 2] = lut[k + 2]
  }
  g.putImageData(img, 0, 0)
}

/** 一位网点：暗处落墨，亮处透明 */
function stipple(g: Ctx, w: number, h: number, ink: string, thr: number, amt: number, frame: number): void {
  const img = g.getImageData(0, 0, w, h)
  const d = img.data
  const N = noiseTab()
  const [r, gg, b] = hexRgb(ink)
  const off = (frame * 4241) & 65535
  for (let p = 0, i = 0; p < d.length; p += 4, i += 1) {
    if (d[p + 3] === 0) continue
    const L = (0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2]) / 255
    const on = L + (N[(i + off) & 65535] - 0.5) * amt < thr
    d[p] = r
    d[p + 1] = gg
    d[p + 2] = b
    d[p + 3] = on ? d[p + 3] : 0
  }
  g.putImageData(img, 0, 0)
}

// ── 人的滤镜 ─────────────────────────────────────────────────────────

type LookDef = { stops?: Stops; contrast: number; noise: number; acc: string; ink: string }
const LOOK_DEFS: Record<LookName, LookDef> = {
  pink: { stops: [[0, '#3a0b1d'], [0.5, '#e2407a'], [1, '#ffd9e5']], contrast: 1.3, noise: 0.1, acc: '#ff2d6f', ink: '#3a0b1d' },
  red: { stops: [[0, '#140000'], [0.45, '#d8261a'], [1, '#ffb39c']], contrast: 1.45, noise: 0.14, acc: '#ff3b1f', ink: '#140000' },
  acid: { stops: [[0, '#08200f'], [0.45, '#2f7a3c'], [0.78, '#b9d65a'], [1, '#f4f6a0']], contrast: 1.2, noise: 0.12, acc: '#ffc21a', ink: '#08200f' },
  violet: { stops: [[0, '#0a0870'], [0.5, '#3326ff'], [0.8, '#8b3dff'], [1, '#e070ff']], contrast: 1.4, noise: 0.4, acc: '#ff1d58', ink: '#0a0870' },
  lemon: { stops: [[0, '#0b0b0b'], [0.38, '#3b3909'], [1, '#f3ee3c']], contrast: 1.4, noise: 0.12, acc: '#ece62a', ink: '#0b0b0b' },
  ice: { stops: [[0, '#0a1f3d'], [0.45, '#3f6fa8'], [0.8, '#a9c6e8'], [1, '#f6f9ff']], contrast: 1.15, noise: 0.08, acc: '#ffffff', ink: '#0a1f3d' },
  mono: { stops: [[0, '#0d0d0d'], [0.5, '#6e6e6a'], [1, '#f3f1ea']], contrast: 1.65, noise: 0.38, acc: '#7dfa3c', ink: '#0d0d0d' },
  xerox: { contrast: 1, noise: 0.55, acc: '#ff3b1f', ink: '#0c0c0c' },
  sil: { contrast: 1, noise: 0, acc: '#3326ff', ink: '#ff1d58' },
  ghost: { contrast: 1, noise: 0, acc: '#ff9d1c', ink: '#170d08' },
  neg: { contrast: 1, noise: 0, acc: '#00e5ff', ink: '#0b0b0b' }
}

type Ctx2 = {
  W: number
  H: number
  S: number
  land: boolean
  q: number
  frame: number
  /** 透明底的主体（原位；人、物体、动物都行） */
  person: HTMLCanvasElement
  grain: number
}

/** 人的剪影（纯色，原位） */
function silOf(C: Ctx2, name: string, color: string): HTMLCanvasElement {
  const [c, g] = cv(name, C.W, C.H)
  g.drawImage(C.person, 0, 0)
  g.globalCompositeOperation = 'source-in'
  g.fillStyle = color
  g.fillRect(0, 0, C.W, C.H)
  return c
}

/** 低分辨率层上画 src → 过滤镜 → 放大回原尺寸（只处理不透明的地方） */
function toneLayer(C: Ctx2, name: string, src: CanvasImageSource, look: LookDef): HTMLCanvasElement {
  const [lc, lg] = cv(`${name}:lo`, C.W * C.q, C.H * C.q)
  lg.setTransform(C.q, 0, 0, C.q, 0, 0)
  lg.drawImage(src, 0, 0)
  mapTone(lg, lc.width, lc.height, look.stops ?? [[0, '#000000'], [1, '#ffffff']], look.contrast, look.noise * C.grain * 2, C.frame)
  const [c, g] = cv(name, C.W, C.H)
  g.drawImage(lc, 0, 0, C.W, C.H)
  return c
}

/** 一种滤镜下的人（原位、透明底） */
function treat(C: Ctx2, name: string, look: LookName): HTMLCanvasElement {
  const L = LOOK_DEFS[look]
  if (look === 'sil') return silOf(C, name, L.ink)
  if (look === 'ghost') {
    const s = silOf(C, `${name}:s`, L.ink)
    const [c, g] = cv(name, C.W, C.H)
    g.shadowColor = L.acc
    g.shadowBlur = C.S * 0.035
    g.drawImage(s, 0, 0)
    g.shadowBlur = 0
    g.drawImage(s, 0, 0)
    return c
  }
  if (look === 'neg') {
    const [c, g] = cv(name, C.W, C.H)
    g.filter = 'invert(1) contrast(1.35) saturate(1.6)'
    g.drawImage(C.person, 0, 0)
    g.filter = 'none'
    return c
  }
  if (look === 'xerox') {
    // 人形里先铺一层纸色（盖住下面原画里的人），再印黑色网点
    const [lc, lg] = cv(`${name}:lo`, C.W * C.q, C.H * C.q)
    lg.setTransform(C.q, 0, 0, C.q, 0, 0)
    lg.drawImage(C.person, 0, 0)
    stipple(lg, lc.width, lc.height, L.ink, 0.5, 0.25 + C.grain * 0.6, Math.floor(C.frame / 2))
    const paper = silOf(C, `${name}:p`, '#ece8de')
    const [c, g] = cv(name, C.W, C.H)
    g.drawImage(paper, 0, 0)
    g.drawImage(lc, 0, 0, C.W, C.H)
    return c
  }
  return toneLayer(C, name, C.person, L)
}

/** 白闪下的人 */
function flashPerson(C: Ctx2, kind: FlashKind, color: string): HTMLCanvasElement {
  if (kind === 'neg') return treat(C, 'fl', 'neg')
  const s = silOf(C, 'fl:s', kind === 'white' ? '#ffffff' : kind === 'black' ? '#000000' : color)
  if (kind !== 'white') return s
  const [c, g] = cv('fl', C.W, C.H)
  g.shadowColor = '#ffffff'
  g.shadowBlur = C.S * 0.06
  g.drawImage(s, 0, 0)
  g.shadowBlur = 0
  g.drawImage(s, 0, 0)
  return c
}

// ── 小工具 ──────────────────────────────────────────────────────────

function coverDraw(g: Ctx, src: CanvasImageSource, iw: number, ih: number, b: Box): void {
  const s = Math.max(b.w / iw, b.h / ih)
  g.drawImage(src, b.x + b.w / 2 - (iw * s) / 2, b.y + b.h / 2 - (ih * s) / 2, iw * s, ih * s)
}

function cross(g: Ctx, p: Pt, r: number, color: string, lw: number): void {
  g.save()
  g.strokeStyle = color
  g.lineWidth = lw
  g.beginPath()
  g.moveTo(p.x - r, p.y)
  g.lineTo(p.x + r, p.y)
  g.moveTo(p.x, p.y - r)
  g.lineTo(p.x, p.y + r)
  g.stroke()
  g.restore()
}

/** 尖的闪星：4 根长尖 + 4 根短尖 */
function star(g: Ctx, cx: number, cy: number, r: number, color: string, rot: number): void {
  g.save()
  g.translate(cx, cy)
  g.rotate(rot)
  g.beginPath()
  const n = 16
  for (let i = 0; i <= n; i += 1) {
    const a = (i / n) * Math.PI * 2
    const r0 = i % 2 ? r * 0.1 : i % 4 === 0 ? r : r * 0.52
    if (i === 0) g.moveTo(Math.cos(a) * r0, Math.sin(a) * r0)
    else g.lineTo(Math.cos(a) * r0, Math.sin(a) * r0)
  }
  g.closePath()
  g.fillStyle = color
  g.fill()
  g.restore()
}

/**
 * 图像编辑的选区框（自由变换框）：细线框 + 四角 / 四边中点的小方块控制点 + 中心十字。
 * 线是浅色、外面一圈深色描边（任何底色上都看得清）；ants = 蚂蚁线（虚线随时间走）。
 */
function selectBox(g: Ctx, b: Box, S: number, color: string, t: number, ants: boolean): void {
  const lw = Math.max(1.5, S * 0.0026)
  const hs = Math.max(6, S * 0.013)
  g.save()
  g.lineJoin = 'miter'
  // 深色衬底线
  g.strokeStyle = 'rgba(0,0,0,0.55)'
  g.lineWidth = lw * 2.6
  g.strokeRect(b.x, b.y, b.w, b.h)
  g.strokeStyle = color
  g.lineWidth = lw
  if (ants) {
    g.setLineDash([S * 0.012, S * 0.008])
    g.lineDashOffset = -t * S * 0.06
  }
  g.strokeRect(b.x, b.y, b.w, b.h)
  g.setLineDash([])
  // 八个控制点
  const pts: Pt[] = [
    { x: b.x, y: b.y },
    { x: b.x + b.w / 2, y: b.y },
    { x: b.x + b.w, y: b.y },
    { x: b.x + b.w, y: b.y + b.h / 2 },
    { x: b.x + b.w, y: b.y + b.h },
    { x: b.x + b.w / 2, y: b.y + b.h },
    { x: b.x, y: b.y + b.h },
    { x: b.x, y: b.y + b.h / 2 }
  ]
  for (const p of pts) {
    g.fillStyle = '#ffffff'
    g.fillRect(p.x - hs / 2, p.y - hs / 2, hs, hs)
    g.strokeStyle = '#111111'
    g.lineWidth = Math.max(1, lw * 0.9)
    g.strokeRect(p.x - hs / 2, p.y - hs / 2, hs, hs)
  }
  // 中心点（变换中心）
  const c = { x: b.x + b.w / 2, y: b.y + b.h / 2 }
  g.strokeStyle = 'rgba(0,0,0,0.55)'
  g.lineWidth = lw * 2.4
  g.beginPath()
  g.arc(c.x, c.y, hs * 0.55, 0, Math.PI * 2)
  g.stroke()
  g.strokeStyle = color
  g.lineWidth = lw
  g.stroke()
  cross(g, c, hs * 0.95, color, lw)
  g.restore()
}

/**
 * 主体外框（画布像素）：从透明通道读，64 格宽的低分辨率扫一遍，alpha > 50% 的范围；没有主体返回 null。
 * 抠出来的不一定是人（物体、动物、车、产品）—— 排版都按它，不按人脸。
 */
let probeCv: HTMLCanvasElement | null = null
function subjectBox(src: HTMLCanvasElement): Box | null {
  const W = src.width
  const H = src.height
  const sw = 64
  const sh = Math.max(16, Math.round((sw * H) / Math.max(1, W)))
  probeCv ??= document.createElement('canvas')
  probeCv.width = sw
  probeCv.height = sh
  const g = probeCv.getContext('2d', { willReadFrequently: true })
  if (!g) return null
  g.clearRect(0, 0, sw, sh)
  g.drawImage(src, 0, 0, sw, sh)
  const d = g.getImageData(0, 0, sw, sh).data
  let x0 = sw
  let y0 = sh
  let x1 = -1
  let y1 = -1
  for (let y = 0; y < sh; y += 1) {
    for (let x = 0; x < sw; x += 1) {
      if (d[(y * sw + x) * 4 + 3] < 128) continue
      if (x < x0) x0 = x
      if (x > x1) x1 = x
      if (y < y0) y0 = y
      if (y > y1) y1 = y
    }
  }
  if (x1 < 0) return null
  return { x: (x0 / sw) * W, y: (y0 / sh) * H, w: ((x1 + 1 - x0) / sw) * W, h: ((y1 + 1 - y0) / sh) * H }
}

// ── 标题字 ──────────────────────────────────────────────────────────

function fit(g: Ctx, text: string, font: string, w: number, h: number): number {
  g.font = effectFont(font, 100)
  const m = g.measureText(text)
  const tw = Math.max(1, m.width)
  const th = Math.max(1, (m.actualBoundingBoxAscent || 72) + (m.actualBoundingBoxDescent || 0))
  return Math.max(4, Math.min((100 * w) / tw, (100 * h) / th))
}

function textAt(g: Ctx, text: string, font: string, fs: number, cx: number, cy: number, fill: string | null, stroke?: string, lw = 0): void {
  g.font = effectFont(font, fs)
  g.textAlign = 'center'
  g.textBaseline = 'alphabetic'
  const m = g.measureText(text)
  const asc = m.actualBoundingBoxAscent || fs * 0.72
  const desc = m.actualBoundingBoxDescent || 0
  const by = cy + (asc - desc) / 2
  if (stroke && lw > 0) {
    g.lineJoin = 'round'
    g.lineWidth = lw
    g.strokeStyle = stroke
    g.strokeText(text, cx, by)
  }
  if (fill) {
    g.fillStyle = fill
    g.fillText(text, cx, by)
  }
}

/** 液态拉扯：写进离屏，再按竖条上下错开、伸缩 */
function liquid(g: Ctx, text: string, font: string, b: Box, color: string, phase: number, amp: number, outline = false): void {
  const [tc, tg] = cv('liq', b.w, b.h * 1.4)
  const fs = fit(tg, text, font, b.w * 0.98, b.h * 0.86)
  if (outline) textAt(tg, text, font, fs, tc.width / 2, tc.height / 2, null, color, Math.max(1.5, fs * 0.025))
  else textAt(tg, text, font, fs, tc.width / 2, tc.height / 2, color)
  const n = 90
  const sw = tc.width / n
  for (let i = 0; i < n; i += 1) {
    const u = i / n
    const dy = Math.sin(u * Math.PI * 2.3 + phase) * amp * b.h
    const sy = 1 + 0.24 * Math.sin(u * Math.PI * 5.1 + phase * 1.3)
    g.drawImage(tc, i * sw, 0, sw + 0.6, tc.height, b.x + i * sw, b.y + b.h / 2 - (tc.height * sy) / 2 + dy, sw + 0.6, tc.height * sy)
  }
}

/** 熔化锯齿：横条左右乱错，几条往下拉长像滴下来 */
function melt(g: Ctx, text: string, b: Box, fill: string, stroke: string, seed: number): void {
  const [tc, tg] = cv('melt', b.w, b.h * 1.3)
  const fs = fit(tg, text, 'anton', b.w * 0.94, b.h * 0.8)
  textAt(tg, text, 'anton', fs, tc.width / 2, tc.height / 2, fill, stroke, fs * 0.09)
  const rows = 30
  const rh = tc.height / rows
  const y0 = b.y + (b.h - tc.height) / 2
  // 中文笔画密，错得太狠就认不出：幅度减半、少滴几条
  const cjk = isCjk(text)
  for (let j = 0; j < rows; j += 1) {
    const big = hash(seed + j * 1.7) > 0.62 ? 3 : 1
    const off = (hash(seed + j * 3.3) - 0.5) * b.w * (cjk ? 0.015 : 0.035) * big
    const stretch = hash(seed + j * 7.1) > (cjk ? 0.9 : 0.82) ? 1.9 : 1
    g.drawImage(tc, 0, j * rh, tc.width, rh + 0.5, b.x + off, y0 + j * rh, tc.width, rh * stretch + 0.5)
  }
}

/** 泡泡涂鸦：每个字歪一点、跳一点，粗黑描边 + 黑影 */
function bubble(g: Ctx, text: string, b: Box, fill: string, seed: number, t: number): void {
  const chars = Array.from(text)
  const font = isCjk(text) ? 'heavy' : 'luckiest'
  const fs = fit(g, text + ' ', font, b.w * 0.9, b.h * 0.8)
  g.font = effectFont(font, fs)
  const ws = chars.map((ch) => g.measureText(ch).width * 0.94)
  const total = ws.reduce((a, w) => a + w, 0)
  let x = b.x + (b.w - total) / 2
  const cy = b.y + b.h / 2
  chars.forEach((ch, i) => {
    const w = ws[i]
    g.save()
    g.translate(x + w / 2, cy + (hash(seed + i * 5.1) - 0.5) * fs * 0.18)
    g.rotate((hash(seed + i * 2.3) - 0.5) * 0.32 + Math.sin(t * 9 + i) * 0.04)
    textAt(g, ch, font, fs, fs * 0.07, fs * 0.09, '#111111', '#111111', fs * 0.16)
    textAt(g, ch, font, fs, 0, 0, fill, '#111111', fs * 0.13)
    g.restore()
    x += w
  })
}

/** 竖拉窄体 */
function stretchText(g: Ctx, text: string, b: Box, color: string, k: number): void {
  const fs = fit(g, text, 'anton', b.w, b.h / k)
  g.save()
  g.translate(b.x + b.w / 2, b.y + b.h / 2)
  g.scale(1, k)
  textAt(g, text, 'anton', fs, 0, 0, color)
  g.restore()
}

/** 一个标题（/ 换行）画进框：出场先放大砸下来，头几帧闪烁 */
function drawTitle(g: Ctx, text: string, style: TStyle, b: Box, color: string, lt: number, t: number, seed: number, frame: number): void {
  const lines = text.split('/').map((s) => s.trim()).filter(Boolean).slice(0, 3)
  if (!lines.length) return
  if (lt < 0.1 && frame % 2) return
  const k = 1 + 0.35 * (1 - easeOut(lt / 0.16))
  g.save()
  g.translate(b.x + b.w / 2, b.y + b.h / 2)
  g.scale(k, k)
  g.translate(-(b.x + b.w / 2), -(b.y + b.h / 2))
  const lh = b.h / lines.length
  lines.forEach((ln0, i) => {
    const ln = isCjk(ln0) ? ln0 : ln0.toUpperCase()
    const lb: Box = { x: b.x, y: b.y + lh * i, w: b.w, h: lh }
    if (style === 'liquid') liquid(g, ln, 'unbounded', lb, color, t * 2.2 + seed + i, 0.08)
    else if (style === 'outline') {
      liquid(g, ln, 'fraunces', lb, color, t * 1.6 + i, 0.07)
      liquid(g, ln, 'fraunces', { ...lb, x: lb.x + lb.h * 0.06, y: lb.y - lb.h * 0.05 }, color, t * 1.6 + 1.2 + i, 0.09, true)
    } else if (style === 'melt') melt(g, ln, lb, color, '#e2321b', Math.floor(t * 6) * 3.3 + seed + i)
    else if (style === 'bubble') bubble(g, ln, lb, color, seed + i * 7, t)
    else stretchText(g, ln, lb, color, 1.5)
  })
  g.restore()
}

// ── 主体 ────────────────────────────────────────────────────────────

const parseTimes = (raw: string, dur: number): number[] =>
  raw
    .split(/[,，\s|]+/)
    .map((s) => parseFloat(s))
    .filter((x) => Number.isFinite(x) && x >= 0 && x < dur)

const pickList = <T extends string>(raw: string, all: readonly T[]): T[] => {
  const out = raw
    .split(/[,，\s]+/)
    .map((s) => s.trim().toLowerCase())
    .filter((s): s is T => (all as readonly string[]).includes(s))
  return out.length ? out : [...all]
}

/** 和 n 互质的步长：相邻两刀一定换样 */
const strideOf = (n: number): number => {
  const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a)
  return [3, 5, 7, 1].find((s) => gcd(s, n) === 1 && (n === 1 || s % n !== 0)) ?? 1
}

function paintFrenzy(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Tools): void {
  if (typeof document === 'undefined') return
  const { W, H, S, land } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(0.5, item.duration ?? 5)
  const fdur = clamp(item.frameSec ?? 1 / 30, 1 / 120, 0.2)
  const frame = Math.floor(t / fdur + 1e-4)
  const matted = isMatted(work, ctx, box, item)
  const snap = tools.snapshot('eb5-frenzy', work)
  if (!snap) return
  const orig = matted ? pictOf(tools.image(wstr(v, '__orig', '')) ?? null) : null
  const seed = Math.round(wnum(v, 'seed', 7))
  const shake = clamp01(wnum(v, 'shake', 0.6))
  const hold = clamp(wnum(v, 'hold', 2), 0.3, 20)
  const tHold = clamp(wnum(v, 'titleHold', 1.6), 0.3, 20)

  // ── 标题表 ──
  const titles: Array<{ t: number; text: string }> = []
  const t0 = wstr(v, 'title', '').trim()
  if (t0) titles.push({ t: 0, text: t0 })
  for (const part of wstr(v, 'titles', '').split('|')) {
    // 秒可以是负的：标题在前一段画面里就出来了，这一段接着显示（不再频闪、不再砸一次）
    const m = part.trim().match(/^(-?\d+(?:\.\d+)?)\s+(.+)$/)
    if (m && parseFloat(m[1]) < dur) titles.push({ t: parseFloat(m[1]), text: m[2].trim() })
  }
  titles.sort((a, b) => a.t - b.t)
  let ti = -1
  titles.forEach((x, i) => {
    if (x.t <= t + 1e-6 && t < x.t + tHold) ti = i
  })
  const title = ti >= 0 ? titles[ti] : null

  // ── 换背景素材 ──
  const matAt = wstr(v, '__materialAt', '')
    .split(',')
    .map((s) => (s.trim() ? parseFloat(s) : Number.NaN))
  let bgPict: { img: CanvasImageSource; iw: number; ih: number } | null = null
  let best = -1
  matAt.forEach((at, k) => {
    if (!Number.isFinite(at) || at > t + 1e-6 || t >= at + hold || at < best) return
    const p = pictOf(tools.image(wstr(v, k ? `img${k + 1}` : 'img', '')) ?? null)
    if (p) {
      bgPict = p
      best = at
    }
  })

  // ── 切点 ──
  const rate = clamp(wnum(v, 'rate', 0.5), 0.1, 5)
  let grid = parseTimes(wstr(v, 'cuts', ''), dur)
  if (!grid.length) {
    const mult = [0.5, 1, 1, 1.5, 0.75, 2, 0.6, 1.2]
    for (let x = 0, i = 0; x < dur && i < 4000; i += 1) {
      grid.push(x)
      x += Math.max(0.12, rate * mult[Math.floor(hash(seed * 0.31 + i * 1.37) * mult.length)])
    }
  }
  grid = [0, ...grid, ...titles.map((x) => x.t).filter((x) => x > 0), ...matAt.filter((x) => Number.isFinite(x) && x < dur)].sort((a, b) => a - b)
  const cuts: number[] = []
  for (const x of grid) if (!cuts.length || x - cuts[cuts.length - 1] > 0.06) cuts.push(x)
  let ci = 0
  for (let i = 0; i < cuts.length; i += 1) if (cuts[i] <= t + 1e-6) ci = i
  const start = cuts[ci] ?? 0
  const lt = t - start
  const key = Math.round(start * 1000) / 1000

  const [out, og] = cv('out', W, H)
  // 背景：原画（或换背景素材），原样，不加任何滤镜
  if (bgPict) {
    const p = bgPict as { img: CanvasImageSource; iw: number; ih: number }
    coverDraw(og, p.img, p.iw, p.ih, { x: 0, y: 0, w: W, h: H })
  } else if (orig) og.drawImage(orig.img, box.x, box.y, box.w, box.h)

  const titleStyles = TSTYLES
  const tsel = wstr(v, 'tstyle', 'auto')
  const tstyle: TStyle = (titleStyles as readonly string[]).includes(tsel) ? (tsel as TStyle) : titleStyles[(Math.max(0, ti) + seed) % titleStyles.length]
  // 主体外框：抠出来的不一定是人，排版都按透明通道里主体的范围
  const sb: Box = (matted ? subjectBox(snap) : null) ?? { x: W * 0.2, y: H * 0.25, w: W * 0.6, h: H * 0.7 }
  // 写过人脸框（set_clip_face）才有眼睛；没有就用主体上部那一块当「细节」（物体 / 动物 / 车）
  const face: Box | null = item.face && item.face.w > 0.01 ? faceRect(item, box) : null
  const { box: tb, roomy } = titleBox(W, H, S, land, sb)
  const behind = wstr(v, 'tlayer', 'behind') !== 'front' && roomy

  if (!matted) {
    // 没抠像：分不出人，原样画面 + 标题
    og.drawImage(snap, 0, 0)
    if (title) drawTitle(og, title.text, tstyle, tb, '#ffffff', t - title.t, t, seed, frame)
    blit(ctx, out, W, H, 0, 0, 0, 0)
    return
  }

  const C: Ctx2 = { W, H, S, land, q: Math.min(1, 760 / S), frame, person: snap, grain: clamp01(wnum(v, 'grain', 0.5)) }

  // ── 这一刀：人的滤镜 + 元素 ──
  const looks = pickList(wstr(v, 'looks', LOOKS.join(',')), LOOKS)
  const look = looks[(ci * strideOf(looks.length) + seed) % looks.length]
  const look2 = looks.length > 1 ? looks[(ci * strideOf(looks.length) + seed + 1 + Math.floor(hash(key + 5.5) * (looks.length - 1))) % looks.length] : look
  const LD = LOOK_DEFS[look]
  const extras = pickList(wstr(v, 'extras', EXTRAS.join(',')), EXTRAS)
  const withExtra = hash(key * 3.7 + seed) < clamp01(wnum(v, 'extra', 0.6))
  const extra: ExtraName | null = withExtra ? extras[(ci * strideOf(extras.length) + seed * 3) % extras.length] : null

  // ── 白闪 / 频闪 ──
  const flLen = Math.max(2 * fdur, 0.06)
  const first = boolParam(v, 'firstFlash', true)
  const flashed = (ci === 0 && first) || hash(key * 0.731 + seed * 0.17) < clamp01(wnum(v, 'flash', 0.6))
  const strobeN = Math.round(clamp(wnum(v, 'strobe', 6), 0, 24))
  const burstN = Math.round(clamp(wnum(v, 'burst', 0), 0, 24))
  let flash: FlashKind | null = null
  if (title && t - title.t < strobeN * fdur) flash = FLASHES[frame % FLASHES.length]
  else if (burstN && t < burstN * fdur) flash = FLASHES[(frame + seed) % FLASHES.length]
  else if (flashed && lt < flLen) flash = ci === 0 && first && t < flLen ? 'white' : FLASHES[Math.floor(hash(key * 1.37 + seed) * FLASHES.length)]

  const tcolor = LD.acc
  if (title && behind) drawTitle(og, title.text, tstyle, tb, tcolor, t - title.t, t, seed + ti, frame)

  // 锚点：有人脸用脸，没有用主体上部
  const scx = sb.x + sb.w / 2
  const fcx = face ? face.x + face.w / 2 : scx
  const fcy = face ? face.y + face.h / 2 : sb.y + sb.h * 0.4
  /** 「细节」的中心高度和宽度：人 = 眼睛那一条；物体 = 主体上部 */
  const detailY = face ? fcy - face.h * EYE_K : sb.y + sb.h * 0.28
  const detailW = face ? face.w : Math.max(S * 0.08, sb.w * 0.55)

  // 主体后面的元素
  if (!flash && extra === 'echo') {
    // 剪影回声：四圈剪影绕着主体往外扩、渐淡，颜色轮换
    const cols = [LD.acc, LOOK_DEFS[look2].acc, '#ffffff', LD.ink]
    for (let k = 3; k >= 0; k -= 1) {
      const ph = (lt * 1.6 + k / 4) % 1
      const s = 1 + 0.08 + ph * 0.75
      const sil = silOf(C, `echo${k}`, cols[k % cols.length])
      og.save()
      og.globalAlpha = (1 - ph) * 0.9
      og.translate(fcx, fcy)
      og.scale(s, s)
      og.translate(-fcx, -fcy)
      og.drawImage(sil, 0, 0)
      og.restore()
    }
  } else if (!flash && extra === 'outline') {
    // 贴纸描边影：一层强调色、一层墨色，往右下错开
    const d = S * 0.022
    og.drawImage(silOf(C, 'ol1', LD.ink), d * 1.9, d * 2.2)
    og.drawImage(silOf(C, 'ol2', LD.acc), d, d * 1.1)
  }

  // 人
  const person = flash ? flashPerson(C, flash, LD.acc) : treat(C, 'p', look)
  const split = clamp01(wnum(v, 'rgb', 0.6)) * S * 0.022 * (lt < 0.14 ? 1 - lt / 0.14 : flash ? 0.7 : 0)
  if (split > 0.6) {
    // RGB 撕裂只在人身上：先垫一层不透明的人（盖住原画里的人），再叠红 / 青两份错开
    og.drawImage(person, 0, 0)
    const [rc, rg] = cv('chR', W, H)
    rg.drawImage(person, 0, 0)
    rg.globalCompositeOperation = 'source-in'
    rg.fillStyle = '#ff1a3c'
    rg.fillRect(0, 0, W, H)
    const [cc, cg] = cv('chC', W, H)
    cg.drawImage(person, 0, 0)
    cg.globalCompositeOperation = 'source-in'
    cg.fillStyle = '#00e5ff'
    cg.fillRect(0, 0, W, H)
    og.save()
    og.globalAlpha = 0.75
    og.globalCompositeOperation = 'screen'
    og.drawImage(rc, split, split * 0.2)
    og.drawImage(cc, -split, -split * 0.2)
    og.restore()
    og.drawImage(person, 0, 0)
  } else og.drawImage(person, 0, 0)

  // 白闪之后人身上的白色余光
  if (!flash && flashed) {
    const k = 1 - clamp01((lt - flLen) / 0.14)
    if (k > 0) {
      og.save()
      og.globalAlpha = k * 0.7
      og.drawImage(silOf(C, 'glow', '#ffffff'), 0, 0)
      og.restore()
    }
  }

  // 人前面的元素
  if (!flash && extra === 'strip') {
    // 细节条窗：一条横窗从中间撑开，里面是放大的细节（人 = 眼睛，物体 = 主体上部；换一种滤镜），套一个选区框
    const sh = (land ? H * 0.2 : H * 0.11) * easeOut(lt / 0.12)
    const cy = clamp(sb.y - sh * 0.7, sh / 2 + S * 0.04, H * 0.55)
    const wb: Box = { x: W * 0.05, y: cy - sh / 2, w: W * 0.9, h: sh }
    if (wb.h > 2) {
      const zoom = (wb.w * 0.95) / Math.max(1, detailW)
      const p2 = treat(C, 'st', look2)
      og.save()
      og.beginPath()
      og.rect(wb.x, wb.y, wb.w, wb.h)
      og.clip()
      og.fillStyle = LOOK_DEFS[look2].ink
      og.fillRect(wb.x, wb.y, wb.w, wb.h)
      og.translate(W / 2, cy)
      og.scale(zoom, zoom)
      og.translate(-fcx, -detailY)
      og.drawImage(p2, 0, 0)
      og.restore()
      selectBox(og, wb, S, '#ffffff', lt, false)
    }
  } else if (!flash && extra === 'select') {
    // 选区框：主体外面一个自由变换框（从大一圈「吸」到主体上），里面再框出细节、换一种滤镜（蚂蚁线）
    const k = easeOut(lt / 0.14)
    const pad = S * 0.02
    const grow = 1 + 0.22 * (1 - k)
    const ow = (sb.w + pad * 2) * grow
    const oh = (sb.h + pad * 2) * grow
    // 主体撑满画面时框会出画：控制点要看得见，框收在画面里
    const m = S * 0.03
    const ox0 = Math.max(m, scx - ow / 2)
    const oy0 = Math.max(m, sb.y + sb.h / 2 - oh / 2)
    const outer: Box = { x: ox0, y: oy0, w: Math.min(W - m, scx + ow / 2) - ox0, h: Math.min(H - m, sb.y + sb.h / 2 + oh / 2) - oy0 }
    const dw = detailW * (face ? 1.3 : 1)
    const dh = face ? face.h * 0.34 : Math.max(S * 0.06, sb.h * 0.22)
    const inner: Box = { x: fcx - dw / 2, y: detailY - dh / 2, w: dw, h: dh }
    const p2 = treat(C, 'fr', look2)
    og.save()
    og.beginPath()
    og.rect(inner.x, inner.y, inner.w, inner.h)
    og.clip()
    og.drawImage(p2, 0, 0)
    og.restore()
    selectBox(og, outer, S, '#ffffff', lt, false)
    if (k > 0.6) selectBox(og, inner, S, LOOK_DEFS[look2].acc === '#ffffff' ? '#7dfa3c' : LOOK_DEFS[look2].acc, lt, true)
  } else if (!flash && extra === 'split') {
    // 横切错位：主体切成几条横带，隔一条换另一种滤镜、左右错开
    const p2 = treat(C, 'sp', look2)
    const n = 7
    const top = sb.y
    const bh = sb.h / n
    for (let i = 0; i < n; i += 2) {
      const dx = (hash(key + i * 3.1 + Math.floor(frame / 2) * 0.7) - 0.5) * S * 0.08
      og.save()
      og.beginPath()
      og.rect(0, top + i * bh, W, bh)
      og.clip()
      og.drawImage(p2, dx, 0)
      og.restore()
    }
  } else if (!flash && extra === 'stars') {
    const r = clamp(sb.w * 0.12, S * 0.04, S * 0.12)
    star(og, clamp(sb.x - r * 0.4, r, W - r), clamp(sb.y + sb.h * 0.12, r, H - r), r, LD.acc, lt * 2)
    star(og, clamp(sb.x + sb.w + r * 0.3, r, W - r), clamp(sb.y + sb.h * 0.36, r, H - r), r * 0.7, LD.acc, -lt * 2 + 0.4)
  }

  if (title && !behind) drawTitle(og, title.text, tstyle, tb, tcolor, t - title.t, t, seed + ti, frame)

  // ── 合成：整幅画面一起冲击推近 + 歪斜 + 抖动（镜头动，不改颜色） ──
  const punch = shake * (1 - easeOut(lt / 0.2))
  const rot = (hash(key * 4.1 + seed) - 0.5) * 0.05 * shake * (0.35 + punch)
  const jig = punch > 0.05 ? 1 : 0.15
  const jx = (hash(frame * 1.31 + key) - 0.5) * S * 0.014 * shake * jig
  const jy = (hash(frame * 2.17 + key) - 0.5) * S * 0.014 * shake * jig
  blit(ctx, out, W, H, punch, rot, jx, jy)
}

/**
 * 标题框：放在头顶上方，人头只挡住标题最下面一截（约 25%）。
 * roomy = 头顶上面放得下（标题至少有画面高的 9%）；放不下时标题改到人前面，免得被头挡光。
 */
function titleBox(W: number, H: number, S: number, land: boolean, sb: Box): { box: Box; roomy: boolean } {
  // 固定在画面上部同一块：一个标题跨好几段快切时位置、大小都不跳（只是颜色跟着那一刀的滤镜变）
  const M = S * 0.05
  const box: Box = land ? { x: M, y: H * 0.07, w: W - M * 2, h: H * 0.28 } : { x: M, y: H * 0.1, w: W - M * 2, h: H * 0.15 }
  // 主体要是把标题整个挡住（顶到标题上沿以上、又横跨大半个画面），标题就放到前面
  const covers = sb.y < box.y + box.h * 0.25 && sb.w > W * 0.6
  return { box, roomy: !covers }
}

function blit(ctx: Ctx, out: HTMLCanvasElement, W: number, H: number, punch: number, rot: number, jx: number, jy: number): void {
  const sc = 1 + Math.max(W / H, H / W) * Math.abs(rot) + 0.12 * punch
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
  ctx.filter = 'none'
  ctx.clearRect(0, 0, W, H)
  ctx.translate(W / 2 + jx, H / 2 + jy)
  ctx.rotate(rot)
  ctx.scale(sc, sc)
  ctx.translate(-W / 2, -H / 2)
  ctx.drawImage(out, 0, 0)
  ctx.restore()
}

export const EB5FRENZY_PAINTERS: Record<string, Eb3Painter> = {
  'fx-eb5-frenzy': paintFrenzy
}

/** 效果面板缩略图：灰色原画底上，一个白闪剪影 + 两圈彩色回声 */
export function paintEb5FrenzyThumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!EB5FRENZY_IDS.has(id)) return false
  const W = width
  const H = height
  const S = Math.min(W, H)
  ctx.save()
  const bg = ctx.createLinearGradient(0, 0, 0, H)
  bg.addColorStop(0, '#6d7480')
  bg.addColorStop(1, '#3b4049')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, W, H)
  const head = (s: number, color: string): void => {
    ctx.save()
    ctx.translate(W / 2, H * 0.55)
    ctx.scale(s, s)
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.arc(0, -H * 0.12, S * 0.17, 0, Math.PI * 2)
    ctx.fill()
    ctx.beginPath()
    ctx.ellipse(0, H * 0.48, S * 0.38, S * 0.42, 0, Math.PI, 0)
    ctx.fill()
    ctx.restore()
  }
  head(1.5, 'rgba(255,45,111,0.45)')
  head(1.25, 'rgba(51,38,255,0.7)')
  ctx.shadowColor = '#ffffff'
  ctx.shadowBlur = S * 0.08
  head(1, '#ffffff')
  ctx.restore()
  return true
}
