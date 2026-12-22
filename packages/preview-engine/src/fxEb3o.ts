/**
 * 视频效果「多层版式」第十五批：第十八种剪辑风格「斜切字海报」（fx-eb3-shear）。
 *
 * 照三张海报提炼：白底上大块的黑色色块，粗窄的字整行撑满色块的宽；色块和字是**一张平的海报纸在 3D 里转过去**，
 * 离镜头近的一边大、远的一边小（透视），所以字从一头到另一头越来越高、色块的上下边往远处收拢；
 * 几颗带白圈的彩色圆点散在四周；人物夹在中间：身后是转过去的字块和色块，身前又压着一块（只压身体，不压脸）。
 *
 * 做法：每个字块 / 素材卡先在离屏画布上平着排好（字整行撑满、黑底白字或直接黑字），当成一张贴图；
 * 再把这张贴图放进 3D（绕 Y 轴转 tilt，绕 X 轴、Z 轴各一点），用透视相机投到屏幕上，
 * 贴图按三角网格（mg/mesh.ts 的 drawMesh）逐块仿射贴上去；纯色色块直接投四个角画四边形。
 * 入场 / 出场是整张纸绕 Y 轴从侧面转进来 / 转出去。
 *
 * 整条片子分三层：
 * - 背后层：顶上一块标题（整片都在）、讲到重点时出的字块（黑底白字 / 白底黑字轮着来、左右轮着放）、素材卡、竖条色块、圆点；
 * - 中间层：主画面。抠了像 = 人形，身后可以垫一个小窗（圆窗 / 3D 转过去的色块窗，里面是原背景或主题色），
 *   **小窗的上沿在下巴以下，不包含头部**，头从小窗上面探出来；没抠像 = 主画面贴进一张 3D 转过去的卡片里；
 * - 前面层：压在身体上的字块、前景素材卡、小圆点（只在下巴以下或脸旁边，投影后的范围碰到脸就往下挪 / 缩小）；
 *   最底下一条 3D 的黑色字幕带（效果收走时间线上的字幕）。
 *
 * 眉头注释不 import 引擎（技能索引自检会把引擎换成桩），元件表照本文件写，改元件时一起改。
 */

import { withCards } from './fxEb3Cards'
import { trySubFx } from './fxEb3Subs'
import { boolParam, numParam as wnum, strParam as wstr, type MotionValues } from './motionParams'
import { effectFont } from './effectFonts'
import { drawMesh } from './mg/mesh'
import { easeBack, easeInOut, easeOut, type Eb3EffectDef, type Eb3Painter } from './fxEb3'
import { B, I, R, Sel, T, clamp, clamp01, faceRect, frameOf, hash, isMatted, pictOf, sec, timeOf, type Box, type Ctx, type FxItem, type Pict } from './fxWgKit'

const THEMES: Record<string, { accent: string; accent2: string; ink: string; bg: string }> = {
  red: { accent: '#e8312e', accent2: '#e8312e', ink: '#0d0f12', bg: '#ffffff' },
  lilac: { accent: '#c3a0d0', accent2: '#c3a0d0', ink: '#0d0f12', bg: '#ffffff' },
  coral: { accent: '#ef6e6a', accent2: '#1f5a7a', ink: '#0d0f12', bg: '#ffffff' },
  mono: { accent: '#0d0f12', accent2: '#8a8a8a', ink: '#0d0f12', bg: '#f4f2ee' }
}

export const EB3O_EFFECT_ASSETS: Eb3EffectDef[] = [
  {
    id: 'fx-eb3-shear',
    name: '斜切字海报（整片：字块 / 素材卡 / 色块是 3D 里转过去的海报纸，背后一层、身前一层，中间是抠像人形 + 不含头的小窗；3D 字幕带，彩色圆点。加在抠好的人像层上）',
    category: 'eb3',
    durationFrames: 300,
    params: [
      T('title', '顶上的标题字块（/ 换行，**词** 上主题色；空 = 不要）', '把日子/过成海报'),
      T('back', '背后的字块（「秒 文字」用 | 分隔，/ 换行，**词** 上主题色；字前面加 % = 大数字卡（数字/说明）、> = 清单卡（a/b/c）、" = 金句卡、= = 对比卡（左/右））', ''),
      T('front', '前面压在身体上的字块（「秒 文字」用 | 分隔；不压脸）', ''),
      T('mlayers', '素材各自放哪层（back / front，逗号分隔，按素材出现的先后；默认 back）', ''),
      Sel('theme', '配色', 'look', 'red', [
        ['red', '黑 + 红（默认）'],
        ['lilac', '黑 + 淡紫'],
        ['coral', '黑 + 珊瑚红 + 深蓝'],
        ['mono', '纯黑白（米白底）']
      ]),
      Sel('person', '主画面', 'look', 'auto', [
        ['auto', '自动（抠了像 = 人形 + 小窗，没抠 = 3D 卡片）'],
        ['cutout', '抠像人形'],
        ['window', '3D 卡片']
      ]),
      Sel('win', '人身后的小窗（上沿在下巴以下，不含头）', 'look', 'circle', [
        ['circle', '圆窗'],
        ['card', '3D 转过去的色块窗'],
        ['none', '不要']
      ]),
      Sel('winFill', '小窗里放什么', 'look', 'orig', [
        ['orig', '原背景（抠像下面那层原画）'],
        ['accent', '主题色'],
        ['ink', '黑色']
      ]),
      R('tilt', '转过去多少（绕竖轴的角度，弧度）', 'look', 0, 1.3, 0.01, 0.95),
      R('persp', '透视强弱（相机距离 × 短边，越小近大远小越夸张）', 'look', 0.6, 4, 0.01, 0.95),
      R('scale', '人物大小（< 1 按底边缩小，人本来不贴画面边时才用；近景会自动往下挪给字留地方）', 'transform', 0.6, 1.1, 0.01, 1),
      B('dots', '彩色圆点', 'look', true),
      B('sink', '背后层出东西 / 弹信息卡时人缩小下沉，让出头顶上方', 'anim', true),
      B('bars', '背后竖条色块', 'look', true),
      B('subs', '字幕画成 3D 黑色字幕带（收时间线上的字幕）', 'look', true),
      ...Array.from({ length: 6 }, (_, i) => I(i ? `img${i + 1}` : 'img', `素材 ${i + 1}（3D 素材卡，按素材起点出来）`)),
      sec(R('hold', '一块字 / 一张素材最多停多久', 'anim', 0.8, 10, 0.01, 3.2)),
      sec(R('inSec', '转进来用时', 'anim', 0.15, 1.5, 0.01, 0.55))
    ]
  }
]

export const EB3O_IDS: ReadonlySet<string> = new Set(EB3O_EFFECT_ASSETS.map((item) => item.id))

type Tools = { values: (i: FxItem) => MotionValues; snapshot: (s: string, w: HTMLCanvasElement) => HTMLCanvasElement | null; image: (p: string) => CanvasImageSource | null }
type Pt = { x: number; y: number }

// ── 3D：平面卡片 → 透视投影 ─────────────────────────────────────────

/** 一张卡在 3D 里的摆法：屏幕上的中心、平放时的宽高、三个转角（rz 先、再 rx、最后 ry）、往里推的深度 */
type Pose = { cx: number; cy: number; w: number; h: number; rx: number; ry: number; rz: number; z: number }

/** 卡面 (u,v)∈[0,1]² → 屏幕点；f = 相机到画面的距离（像素）。点到了相机后面返回 null */
function projector(p: Pose, f: number): (u: number, v: number) => Pt | null {
  const cz = Math.cos(p.rz)
  const sz = Math.sin(p.rz)
  const cxr = Math.cos(p.rx)
  const sxr = Math.sin(p.rx)
  const cy = Math.cos(p.ry)
  const sy = Math.sin(p.ry)
  return (u, v) => {
    const x = (u - 0.5) * p.w
    const y = (v - 0.5) * p.h
    const x1 = x * cz - y * sz
    const y1 = x * sz + y * cz
    const y2 = y1 * cxr
    const z2 = y1 * sxr
    const x3 = x1 * cy + z2 * sy
    const z3 = -x1 * sy + z2 * cy + p.z
    const d = f + z3
    if (d < f * 0.08) return null
    const k = f / d
    return { x: p.cx + x3 * k, y: p.cy + y2 * k }
  }
}

function quadOf(p: Pose, f: number): Pt[] | null {
  const m = projector(p, f)
  const q = [m(0, 0), m(1, 0), m(1, 1), m(0, 1)]
  return q.every((x) => x) ? (q as Pt[]) : null
}

function bboxOf(q: Pt[]): Box {
  const xs = q.map((p) => p.x)
  const ys = q.map((p) => p.y)
  const x = Math.min(...xs)
  const y = Math.min(...ys)
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }
}

/**
 * 把一张宽高比 ar 的卡摆进 zone：先按目标宽 tw 摆，投影后的外框按 align（-1 靠左 / 0 居中 / 1 靠右）放进 zone、超出就缩小。
 * 透视让缩放不完全线性，迭代两次。
 */
function fitPose(zone: Box, ar: number, tw: number, rot: { rx: number; ry: number; rz: number }, f: number, align: number, vAlign = 0): Pose {
  const p: Pose = { cx: zone.x + zone.w / 2, cy: zone.y + zone.h / 2, w: tw, h: tw / ar, ...rot, z: 0 }
  for (let i = 0; i < 3; i += 1) {
    const q = quadOf(p, f)
    if (!q) break
    const b = bboxOf(q)
    // 转过去以后看上去变窄了：放大到撑满 zone（最多放大 3 倍），超出就缩小
    const k = Math.min(3, zone.w / Math.max(1, b.w), zone.h / Math.max(1, b.h))
    if (i < 2 && Math.abs(k - 1) > 0.01) {
      p.w *= k
      p.h *= k
      continue
    }
    const tx = align < 0 ? zone.x : align > 0 ? zone.x + zone.w - b.w : zone.x + (zone.w - b.w) / 2
    const ty = vAlign < 0 ? zone.y : vAlign > 0 ? zone.y + zone.h - b.h : zone.y + (zone.h - b.h) / 2
    p.cx += tx - b.x
    p.cy += ty - b.y
  }
  return p
}

let scratch: HTMLCanvasElement | null = null

/** 贴图卡：网格贴进透视四边形；先画进一张草稿再整体合成（三角形外扩的半像素不会叠两次） */
function drawTexCard(ctx: Ctx, tex: HTMLCanvasElement, p: Pose, f: number, alpha: number, W: number, H: number): void {
  if (alpha <= 0.01) return
  const q = quadOf(p, f)
  if (!q) return
  const b = bboxOf(q)
  const x0 = Math.max(0, Math.floor(b.x) - 2)
  const y0 = Math.max(0, Math.floor(b.y) - 2)
  const x1 = Math.min(W, Math.ceil(b.x + b.w) + 2)
  const y1 = Math.min(H, Math.ceil(b.y + b.h) + 2)
  if (x1 <= x0 || y1 <= y0) return
  scratch ??= document.createElement('canvas')
  if (scratch.width !== W) scratch.width = W
  if (scratch.height !== H) scratch.height = H
  const g = scratch.getContext('2d')
  if (!g) return
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.clearRect(x0, y0, x1 - x0, y1 - y0)
  g.imageSmoothingEnabled = true
  g.imageSmoothingQuality = 'high'
  const ar = p.w / Math.max(1, p.h)
  const cols = 12
  const rows = clamp(Math.round(cols / ar), 2, 12)
  drawMesh(g, tex, { x: 0, y: 0, w: tex.width, h: tex.height }, cols, rows, projector(p, f), { inflate: 0.6 })
  ctx.save()
  ctx.globalAlpha *= alpha
  ctx.drawImage(scratch, x0, y0, x1 - x0, y1 - y0, x0, y0, x1 - x0, y1 - y0)
  ctx.restore()
}

/** 纯色卡（色块）：直接投四个角 */
function fillCard(ctx: Ctx, p: Pose, f: number, color: string, alpha = 1): void {
  const q = quadOf(p, f)
  if (!q || alpha <= 0.01) return
  ctx.save()
  ctx.globalAlpha *= alpha
  ctx.fillStyle = color
  ctx.beginPath()
  q.forEach((pt, i) => (i ? ctx.lineTo(pt.x, pt.y) : ctx.moveTo(pt.x, pt.y)))
  ctx.closePath()
  ctx.fill()
  ctx.restore()
}

// ── 字块贴图：平着排，整行撑满 ───────────────────────────────────────

const FONT = 'anton'
const STRETCH = 1.12
const texCache = new Map<string, HTMLCanvasElement>()

function parseMark(s: string): Array<{ ch: string; accent: boolean }> {
  const out: Array<{ ch: string; accent: boolean }> = []
  s.split('**').forEach((seg, i) => {
    for (const ch of Array.from(seg)) out.push({ ch, accent: i % 2 === 1 })
  })
  return out
}

/**
 * 字块贴图：宽 TW，每行字横向压窄后撑满（字少的行更高，单字一行最多 0.62 宽那么高），黑底白字（panel）或透明底黑字。
 * 返回画布（宽高比就是卡的宽高比）。按文字 + 样式 + 宽缓存。
 */
function textTex(text: string, TW: number, o: { panel: boolean; ink: string; paper: string; accent: string }): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null
  TW = Math.round(clamp(TW, 160, 1800) / 40) * 40
  const key = `${text}|${TW}|${o.panel ? 1 : 0}|${o.ink}|${o.paper}|${o.accent}`
  const hit = texCache.get(key)
  if (hit) return hit
  const lines = text.split('/').map((s) => s.trim()).filter(Boolean)
  if (!lines.length) return null
  const cv = document.createElement('canvas')
  const g = cv.getContext('2d')
  if (!g) return null
  const pad = Math.round(TW * (o.panel ? 0.055 : 0.015))
  const inner = TW - pad * 2
  type L = { chars: Array<{ ch: string; accent: boolean; w: number }>; F: number; hx: number; asc: number; h: number }
  const ls: L[] = lines.map((raw) => {
    const chars = parseMark(raw)
    g.font = effectFont(FONT, 100)
    const nat = chars.reduce((s, c) => s + g.measureText(c.ch).width, 0) * 0.84
    let F = (100 * inner) / Math.max(1, nat)
    F = Math.min(F, (TW * 0.62) / STRETCH)
    g.font = effectFont(FONT, F)
    const plain = chars.map((c) => c.ch).join('')
    const m = g.measureText(plain)
    const asc = Math.max(m.actualBoundingBoxAscent || F * 0.75, F * 0.5)
    const desc = Math.max(m.actualBoundingBoxDescent || 0, 0)
    const ws = chars.map((c) => g.measureText(c.ch).width)
    const sum = ws.reduce((s, x) => s + x, 0)
    const hx = inner / Math.max(1, sum)
    return { chars: chars.map((c, i) => ({ ...c, w: ws[i] })), F, hx, asc: asc * STRETCH, h: (asc + desc) * STRETCH }
  })
  const gap = Math.round(TW * 0.018)
  const TH = Math.round(pad * 2 + ls.reduce((s, l) => s + l.h, 0) + gap * (ls.length - 1))
  cv.width = TW
  cv.height = Math.max(8, TH)
  if (o.panel) {
    g.fillStyle = o.ink
    g.fillRect(0, 0, cv.width, cv.height)
  }
  let y = pad
  g.textBaseline = 'alphabetic'
  g.textAlign = 'left'
  for (const l of ls) {
    g.font = effectFont(FONT, l.F)
    let x = pad
    for (const c of l.chars) {
      g.save()
      g.translate(x, y + l.asc)
      g.scale(l.hx, STRETCH)
      g.fillStyle = c.accent ? o.accent : o.panel ? o.paper : o.ink
      g.fillText(c.ch, 0, 0)
      g.restore()
      x += c.w * l.hx
    }
    y += l.h + gap
  }
  texCache.set(key, cv)
  while (texCache.size > 32) {
    const first = texCache.keys().next().value
    if (first === undefined) break
    texCache.delete(first)
  }
  return cv
}

/** 素材卡贴图（每帧画：视频素材在动）：黑边 + 画面 cover */
const picCvs: HTMLCanvasElement[] = []
function picTex(slot: number, p: Pict, TW: number, ink: string): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null
  const ar = clamp(p.iw / p.ih, 0.6, 2)
  const w = Math.round(clamp(TW, 120, 1400))
  const h = Math.round(w / ar)
  const cv = (picCvs[slot] ??= document.createElement('canvas'))
  if (cv.width !== w) cv.width = w
  if (cv.height !== h) cv.height = h
  const g = cv.getContext('2d')
  if (!g) return null
  const bw = Math.max(3, Math.round(w * 0.025))
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.fillStyle = ink
  g.fillRect(0, 0, w, h)
  const c = Math.max((w - bw * 2) / p.iw, (h - bw * 2) / p.ih)
  g.save()
  g.beginPath()
  g.rect(bw, bw, w - bw * 2, h - bw * 2)
  g.clip()
  g.drawImage(p.img, w / 2 - (p.iw * c) / 2, h / 2 - (p.ih * c) / 2, p.iw * c, p.ih * c)
  g.restore()
  return cv
}

// ── 出场表 ──────────────────────────────────────────────────────────

type Show = { t: number; end: number; text: string; pict: Pict | null; slot: number; idx: number }

function timed(raw: string, hold: number): Show[] {
  const out: Show[] = []
  for (const part of raw.split('|')) {
    const m = part.trim().match(/^(\d+(?:\.\d+)?)\s+(.+)$/)
    if (m) out.push({ t: parseFloat(m[1]), end: parseFloat(m[1]) + hold, text: m[2].trim(), pict: null, slot: -1, idx: 0 })
  }
  return out
}

/** 同一层一次只在一个：下一个出来，上一个就转走 */
function chain(list: Show[]): Show[] {
  list.sort((a, b) => a.t - b.t)
  list.forEach((s, i) => {
    s.idx = i
    const n = list[i + 1]
    if (n) s.end = Math.min(s.end, n.t)
  })
  return list
}

const intersects = (a: Box, b: Box): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

// ── fx-eb3-shear ────────────────────────────────────────────────────

let origCv: HTMLCanvasElement | null = null
let winCv: HTMLCanvasElement | null = null

function paintShear(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Tools): void {
  const { W, H, S, land } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(0.5, item.duration ?? 5)
  const matted = isMatted(work, ctx, box, item)
  const snap = tools.snapshot('eb3-shear', work)
  if (!snap || typeof document === 'undefined') return
  const th = THEMES[wstr(v, 'theme', 'red')] ?? THEMES.red
  const ink = th.ink
  const paper = th.bg
  const tilt = clamp(wnum(v, 'tilt', 0.95), 0, 1.35)
  const f = S * clamp(wnum(v, 'persp', 0.95), 0.5, 6)
  const hold = clamp(wnum(v, 'hold', 3.2), 0.5, 20)
  const inSec = clamp(wnum(v, 'inSec', 0.55), 0.1, 2)
  const cutout = wstr(v, 'person', 'auto') === 'window' ? false : matted
  // 素材（按起点），各自在哪一层
  const at = wstr(v, '__materialAt', '').split(',').map((s) => (s.trim() ? parseFloat(s) : Number.NaN))
  const layers = wstr(v, 'mlayers', '').split(',').map((s) => s.trim().toLowerCase())
  const mats: Array<Show & { front: boolean }> = []
  at.forEach((x, k) => {
    const p = pictOf(tools.image(wstr(v, k ? `img${k + 1}` : 'img', '')) ?? null)
    if (Number.isFinite(x) && p) mats.push({ t: x, end: x + hold, text: '', pict: p, slot: k, idx: 0, front: false })
  })
  mats.sort((a, b) => a.t - b.t)
  mats.forEach((m, i) => (m.front = layers[i] === 'front'))
  const back = chain([...timed(wstr(v, 'back', ''), hold), ...mats.filter((m) => !m.front)])
  const front = chain([...timed(wstr(v, 'front', ''), hold), ...mats.filter((m) => m.front)])
  const showAt = (list: Show[]): Show | null => {
    let cur: Show | null = null
    for (const s of list) if (s.t <= t + 1e-6) cur = s
    return cur && t < cur.end + 0.45 ? cur : null
  }

  // 背后层出东西（字块 / 素材）或者弹信息卡时，人缩小一点、往下沉一截，把头顶上方让出来（不然东西全被头挡住）
  const bNow = showAt(back)
  const backK = bNow ? easeInOut(clamp01((t - bNow.t + 0.15) / 0.4)) * (1 - easeInOut(clamp01((t - bNow.end) / 0.45))) : 0
  const make = cutout && boolParam(v, 'sink', true) ? Math.max(backK, clamp01(wnum(v, '__cardK', 0))) : 0

  // 人：scale < 1 按底边中点缩小；近景（头顶很高）整个人往下挪，给背后层留地方
  const face0 = faceRect(item, box, matted ? snap : null)
  const ps = cutout ? clamp(wnum(v, 'scale', 1), 0.5, 1.3) * (1 - 0.14 * make) : 1
  const ax = W / 2
  const ay = H
  const headTop0 = ay + (face0.y - face0.h * 0.35 - ay) * ps
  const dy = cutout ? clamp(H * (land ? 0.3 : 0.32) - headTop0, 0, H * (land ? 0.2 : 0.16)) + make * H * (land ? 0.08 : 0.12) : 0
  const tf = (x: number, y: number): Pt => ({ x: ax + (x - ax) * ps, y: ay + (y - ay) * ps + dy })
  const placePerson = (g: Ctx): void => {
    g.translate(ax, ay + dy)
    g.scale(ps, ps)
    g.translate(-ax, -ay)
  }
  const fp = tf(face0.x, face0.y)
  const face: Box = cutout ? { x: fp.x, y: fp.y, w: face0.w * ps, h: face0.h * ps } : face0
  const fcx = face.x + face.w / 2
  const chin = face.y + face.h * 1.05
  const faceGuard: Box = { x: face.x - S * 0.03, y: face.y - face.h * 0.35, w: face.w + S * 0.06, h: face.h * 1.45 }

  // 原画（抠像层下面那层）
  let orig: HTMLCanvasElement | null = null
  const op = pictOf(tools.image(wstr(v, '__orig', '')) ?? null)
  if (matted && op) {
    origCv ??= document.createElement('canvas')
    if (origCv.width !== W) origCv.width = W
    if (origCv.height !== H) origCv.height = H
    const g = origCv.getContext('2d')
    if (g) {
      g.setTransform(1, 0, 0, 1, 0, 0)
      g.clearRect(0, 0, W, H)
      g.drawImage(op.img, box.x, box.y, box.w, box.h)
      orig = origCv
    }
  }

  // ── 版面 ──
  const subZ: Box = { x: W * 0.05, y: H * (land ? 0.83 : 0.865), w: W * 0.9, h: H * (land ? 0.14 : 0.1) }
  const titleZ: Box = land ? { x: W * 0.04, y: H * 0.05, w: W * 0.42, h: H * 0.36 } : { x: W * 0.05, y: H * 0.03, w: W * 0.82, h: H * 0.23 }
  const by0 = titleZ.y + titleZ.h + S * 0.01
  const backZ: Box = land
    ? { x: W * 0.04, y: H * 0.42, w: W * 0.92, h: H * 0.38 }
    : { x: W * 0.04, y: by0, w: W * 0.92, h: clamp(face.y + face.h * 0.8 - by0, H * 0.2, H * 0.42) }
  const frontTop = Math.max(chin + S * 0.03, H * (land ? 0.55 : 0.58))
  let frontZ: Box = { x: W * 0.05, y: frontTop, w: W * 0.9, h: Math.max(0, subZ.y - S * 0.015 - frontTop) }
  if (frontZ.h < H * 0.13) {
    const leftRoom = face.x - W * 0.03 - S * 0.03
    const rightRoom = W * 0.97 - (face.x + face.w) - S * 0.03
    const y = face.y + face.h * 0.35
    const h = Math.max(0, subZ.y - S * 0.015 - y)
    if (Math.max(leftRoom, rightRoom) > W * 0.24)
      frontZ = leftRoom >= rightRoom ? { x: W * 0.03, y, w: leftRoom, h } : { x: face.x + face.w + S * 0.03, y, w: rightRoom, h }
  }

  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.fillStyle = paper
  ctx.fillRect(0, 0, W, H)

  /** 入场 / 出场：绕竖轴从侧面转进来、转出去（dir = 转进来的方向） */
  const swing = (e: number, out: number, dir: number): { dry: number; alpha: number; dz: number } => {
    const ei = easeBack(clamp01(e), 1.25)
    const eo = easeInOut(clamp01(out))
    return { dry: dir * (1 - ei) * 1.3 - dir * eo * 1.3, alpha: clamp01(e * 3) * (1 - clamp01((out - 0.6) / 0.4)), dz: (1 - Math.min(1, ei)) * S * 0.25 + eo * S * 0.25 }
  }

  // ── 圆点（2D，避开脸） ──
  const dotsOn = boolParam(v, 'dots', true)
  const dotsAt = (front: boolean): void => {
    if (!dotsOn) return
    const n = front ? 2 : 4
    for (let i = 0; i < n; i += 1) {
      const sd = (front ? 50 : 10) + i * 7.3
      let x = W * (0.08 + hash(sd) * 0.84)
      let y = H * (front ? 0.62 + hash(sd + 1) * 0.2 : 0.08 + hash(sd + 1) * 0.6)
      const r = S * (front ? 0.025 + hash(sd + 2) * 0.025 : 0.035 + hash(sd + 2) * 0.08)
      const ddx = x - fcx
      const ddy = y - (face.y + face.h / 2)
      const need = Math.max(face.w, face.h) * 0.75 + r
      const d = Math.hypot(ddx, ddy)
      if (d < need) {
        x = fcx + (ddx * need) / Math.max(1, d)
        y = face.y + face.h / 2 + (ddy * need) / Math.max(1, d)
      }
      y += Math.sin(t * 1.1 + i * 2.1) * S * 0.008
      const k = easeBack(clamp01((t - 0.15 - i * 0.12) / 0.45), 2)
      if (k <= 0.01) continue
      ctx.beginPath()
      ctx.arc(clamp(x, r, W - r), y, r * k, 0, Math.PI * 2)
      ctx.fillStyle = i % 2 && th.accent2 !== th.accent ? th.accent2 : th.accent
      ctx.fill()
      ctx.lineWidth = Math.max(1.5, r * 0.12 * k)
      ctx.strokeStyle = '#ffffff'
      ctx.stroke()
    }
  }

  // ── 背后层 ──
  if (boolParam(v, 'bars', true)) {
    // 两条竖着的黑色块，也是转过去的纸：一条在右上、一条在左边，从上往下长出来
    const k1 = easeOut(clamp01((t - 0.05) / 0.6))
    const k2 = easeOut(clamp01((t - 0.2) / 0.6))
    const hb1 = H * 0.46 * k1
    const hb2 = H * 0.3 * k2
    if (hb1 > 1) fillCard(ctx, { cx: W * 0.78, cy: H * 0.13 + hb1 / 2, w: W * 0.24, h: hb1, rx: 0, ry: -tilt * 0.7, rz: 0, z: 0 }, f, ink)
    if (hb2 > 1) fillCard(ctx, { cx: W * 0.2, cy: H * 0.4 + hb2 / 2, w: W * 0.2, h: hb2, rx: 0, ry: tilt * 0.7, rz: 0, z: 0 }, f, ink)
  }
  dotsAt(false)

  const texOpt = (panel: boolean) => ({ panel, ink, paper, accent: th.accent })
  /** 一块字：贴图 + 3D 摆进 zone */
  const wordCard = (text: string, zone: Box, panel: boolean, side: number, tiltK: number, e: number, out: number, avoidFace: boolean, tw = zone.w * 0.75): void => {
    const tex = textTex(text, tw * 1.4, texOpt(panel))
    if (!tex) return
    const rot = { rx: -0.1, ry: side * tilt * tiltK, rz: -side * 0.05 }
    const p = fitPose(zone, tex.width / tex.height, tw, rot, f, side > 0 ? -1 : 1)
    if (avoidFace) avoid(p)
    const sw = swing(e, out, side)
    drawTexCard(ctx, tex, { ...p, ry: p.ry + sw.dry, z: sw.dz }, f, sw.alpha, W, H)
  }
  /** 投影后的外框碰到脸：先往下挪，挪不开就缩小 */
  const avoid = (p: Pose): void => {
    for (let i = 0; i < 6; i += 1) {
      const q = quadOf(p, f)
      if (!q) return
      const b = bboxOf(q)
      if (!intersects(b, faceGuard)) return
      const down = faceGuard.y + faceGuard.h - b.y + S * 0.01
      if (b.y + b.h + down <= subZ.y) p.cy += down
      else {
        p.w *= 0.85
        p.h *= 0.85
      }
    }
  }
  const matCard = (s: Show, zone: Box, side: number, e: number, out: number, avoidFace: boolean): void => {
    if (!s.pict) return
    const tw = zone.w * (land ? 0.55 : 0.68)
    const tex = picTex(s.slot, s.pict, tw * 1.3, ink)
    if (!tex) return
    // 背后层的素材卡放在离脸远的那一边、贴着 zone 上沿（少被头挡住）
    const align = avoidFace ? (side > 0 ? -1 : 1) : fcx > W / 2 ? -1 : 1
    const p = fitPose(zone, tex.width / tex.height, tw, { rx: 0.08, ry: -align * tilt * 0.8, rz: -align * 0.04 }, f, align, avoidFace ? 0 : -1)
    if (avoidFace) avoid(p)
    const sw = swing(e, out, side)
    drawTexCard(ctx, tex, { ...p, ry: p.ry + sw.dry, z: sw.dz }, f, sw.alpha, W, H)
  }

  const title = wstr(v, 'title', '把日子/过成海报').trim()
  if (title) wordCard(title, titleZ, true, 1, 1, clamp01(t / (inSec * 1.4)), clamp01((t - (dur - 0.4)) / 0.4), false, titleZ.w * 0.9)

  const drawShow = (s: Show, zone: Box, isFront: boolean): void => {
    const e = clamp01((t - s.t) / inSec)
    const out = clamp01((t - s.end) / 0.45)
    // 左右轮着：背后层第一块靠左（右边让给竖条色块），前面层第一块靠右；窄的区块（脸旁边）就占满
    const side = (s.idx % 2 === 0 ? 1 : -1) * (isFront ? -1 : 1)
    if (s.pict) {
      matCard(s, zone, side, e, out, isFront)
      return
    }
    const tw = zone.w < W * 0.6 ? zone.w : zone.w * (land ? 0.55 : 0.72)
    wordCard(s.text, zone, isFront || s.idx % 2 === 0, side, isFront ? 1.1 : 0.95, e, out, isFront, tw)
  }
  const b = bNow
  if (b) drawShow(b, backZ, false)
  // 信息卡放进背后层那一块（人这时已经沉下去了）
  // 横屏背后层是整条横带，卡片放中间会压脸：放到脸另一边那块（宽的那边）
  const cardZ: Box = land
    ? fcx > W / 2
      ? { x: W * 0.04, y: backZ.y, w: Math.max(W * 0.3, face.x - S * 0.05 - W * 0.04), h: backZ.h }
      : { x: Math.min(W * 0.66, face.x + face.w + S * 0.05), y: backZ.y, w: W * 0.96 - Math.min(W * 0.66, face.x + face.w + S * 0.05), h: backZ.h }
    : backZ
  v.__cardSlot = `${cardZ.x},${cardZ.y},${cardZ.w},${cardZ.h}`

  // ── 中间层：主画面 ──
  if (cutout) {
    const win = wstr(v, 'win', 'circle')
    const fill = wstr(v, 'winFill', 'orig')
    const wk = easeBack(clamp01((t - 0.1) / 0.6), 1.5)
    if (win === 'circle' && wk > 0.01) {
      // 圆窗：上沿在下巴往下一点（不含头）；近景时下半截出画，只露出肩膀后面那一截
      const r = W * (land ? 0.2 : 0.4)
      const cy = chin + S * 0.02 + r
      ctx.save()
      ctx.beginPath()
      ctx.arc(fcx, cy, r * wk, 0, Math.PI * 2)
      ctx.save()
      ctx.clip()
      if (fill === 'orig' && orig) {
        placePerson(ctx)
        ctx.drawImage(orig, 0, 0)
      } else {
        ctx.fillStyle = fill === 'ink' ? ink : th.accent
        ctx.fillRect(0, 0, W, H)
      }
      ctx.restore()
      ctx.lineWidth = Math.max(2, S * 0.008)
      ctx.strokeStyle = ink
      ctx.stroke()
      ctx.restore()
    } else if (win === 'card' && wk > 0.01) {
      // 3D 色块窗：转过去的一张卡，上沿在下巴往下
      const ww = W * (land ? 0.4 : 0.78)
      const wh = Math.min(H * 0.5, H - chin)
      const zone: Box = { x: fcx - ww * 0.6, y: chin + S * 0.02, w: ww * 1.2, h: wh }
      const p = fitPose(zone, ww / wh, ww, { rx: 0, ry: -tilt * 0.8, rz: 0.04 }, f, 0, -1)
      const sw = swing(clamp01((t - 0.1) / 0.6), 0, -1)
      const pose = { ...p, ry: p.ry + sw.dry, z: sw.dz }
      if (fill === 'orig' && orig) {
        winCv ??= document.createElement('canvas')
        const tw = Math.round(clamp(ww, 120, 1200))
        const tht = Math.round(tw / (ww / wh))
        if (winCv.width !== tw) winCv.width = tw
        if (winCv.height !== tht) winCv.height = tht
        const g = winCv.getContext('2d')
        if (g) {
          // 窗里的原背景：取人身后那一块（按窗在屏幕上的大概位置）
          g.setTransform(tw / ww, 0, 0, tht / wh, 0, 0)
          g.translate(-(p.cx - ww / 2), -(p.cy - wh / 2))
          placePerson(g)
          g.drawImage(orig, 0, 0)
          drawTexCard(ctx, winCv, pose, f, sw.alpha, W, H)
        }
      } else fillCard(ctx, pose, f, fill === 'ink' ? ink : th.accent, sw.alpha)
    }
    ctx.save()
    placePerson(ctx)
    ctx.drawImage(snap, 0, 0)
    ctx.restore()
  } else {
    // 3D 卡片：主画面贴进一张转过去的卡（脸在卡的 0.38 高处）
    const cw = W * (land ? 0.42 : 0.82)
    const ch = Math.min(H * (land ? 0.66 : 0.52), frontZ.y + frontZ.h * 0.5 - H * 0.22)
    const zone: Box = land ? { x: W * 0.5, y: H * 0.12, w: W * 0.46, h: H * 0.7 } : { x: W * 0.06, y: H * 0.22, w: W * 0.88, h: ch * 1.08 }
    winCv ??= document.createElement('canvas')
    const tw = Math.round(clamp(cw * 1.3, 160, 1400))
    const tht = Math.round(tw / (cw / ch))
    if (winCv.width !== tw) winCv.width = tw
    if (winCv.height !== tht) winCv.height = tht
    const g = winCv.getContext('2d')
    if (g) {
      g.setTransform(1, 0, 0, 1, 0, 0)
      g.fillStyle = ink
      g.fillRect(0, 0, tw, tht)
      const bw = Math.max(3, Math.round(tw * 0.02))
      const sc = Math.max((tw - bw * 2) / box.w, (tht - bw * 2) / box.h) * 1.15
      const tx = tw / 2 - (face0.x + face0.w / 2) * sc
      const ty = tht * 0.38 - (face0.y + face0.h / 2) * sc
      g.save()
      g.beginPath()
      g.rect(bw, bw, tw - bw * 2, tht - bw * 2)
      g.clip()
      g.setTransform(sc, 0, 0, sc, clamp(tx, tw - (box.x + box.w) * sc, -box.x * sc), clamp(ty, tht - (box.y + box.h) * sc, -box.y * sc))
      g.drawImage(matted && orig ? orig : snap, 0, 0)
      if (matted && orig) g.drawImage(snap, 0, 0)
      g.restore()
      const p = fitPose(zone, cw / ch, cw, { rx: 0.05, ry: -tilt * 0.55, rz: 0.03 }, f, 0)
      const sw = swing(clamp01((t - 0.05) / 0.6), 0, -1)
      drawTexCard(ctx, winCv, { ...p, ry: p.ry + sw.dry, z: sw.dz }, f, sw.alpha, W, H)
    }
  }

  // ── 前面层（下巴以下 / 脸旁边，碰到脸就挪开） ──
  const fr = showAt(front)
  if (fr && frontZ.h > H * 0.06) drawShow(fr, frontZ, true)
  dotsAt(true)

  // 字幕：3D 黑色字幕带（每句转进来）
  // 选了共享字幕动画（subFx）就画在字幕带那一块，3D 字幕带不画
  const fxDone = trySubFx(ctx, v, subZ, { fg: '#ffffff', hl: th.accent, pill: ink, family: FONT, weight: 400, size: Math.min(subZ.h * 0.42, S * 0.06) })
  const sub = !fxDone && boolParam(v, 'subs', true) ? wstr(v, '__sub', '').trim() : ''
  if (sub) {
    const subT = Math.max(0, wnum(v, '__subT', 0))
    const subD = Math.max(0.3, wnum(v, '__subD', 2))
    const chars = Array.from(sub.replace(/\*\*/g, ''))
    const text = chars.length > 16 ? `${chars.slice(0, Math.ceil(chars.length / 2)).join('')}/${chars.slice(Math.ceil(chars.length / 2)).join('')}` : sub
    const tw = Math.min(subZ.w, Math.max(W * 0.45, Math.min(chars.length, 16) * S * 0.062))
    const tex = textTex(text, tw * 1.3, { panel: true, ink, paper: '#ffffff', accent: th.accent })
    if (tex) {
      const p = fitPose(subZ, tex.width / tex.height, tw, { rx: -0.05, ry: tilt * 0.35, rz: -0.02 }, f, 0)
      const e = clamp01(subT / 0.35)
      const out = clamp01((subT - (subD - 0.15)) / 0.15)
      const sw = swing(e, out, 1)
      drawTexCard(ctx, tex, { ...p, ry: p.ry + sw.dry * 0.6, z: sw.dz * 0.5 }, f, sw.alpha, W, H)
    }
  }
  ctx.restore()
}

export const EB3O_PAINTERS: Record<string, Eb3Painter> = {
  'fx-eb3-shear': withCards(paintShear, { paper: '#111111', fg: '#ffffff', accent: '#ff3b30', tilt: -0.06, radius: 0 }, 'back')
}

/** 效果面板缩略图：白底 + 一张转过去的黑色字块 + 红圆点 */
export function paintEb3oThumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!EB3O_IDS.has(id)) return false
  const W = width
  const H = height
  const S = Math.min(W, H)
  ctx.save()
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, W, H)
  const f = S * 1.5
  fillCard(ctx, { cx: W * 0.4, cy: H * 0.32, w: W * 0.62, h: H * 0.42, rx: -0.1, ry: 0.65, rz: -0.05, z: 0 }, f, '#0d0f12')
  fillCard(ctx, { cx: W * 0.78, cy: H * 0.62, w: W * 0.26, h: H * 0.6, rx: 0, ry: -0.5, rz: 0, z: 0 }, f, '#0d0f12')
  ctx.fillStyle = '#e8312e'
  ctx.beginPath()
  ctx.arc(W * 0.84, H * 0.22, S * 0.12, 0, Math.PI * 2)
  ctx.fill()
  ctx.beginPath()
  ctx.arc(W * 0.16, H * 0.74, S * 0.08, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
  return true
}
