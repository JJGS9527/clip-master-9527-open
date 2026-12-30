import { withPaintObjects } from './paintObjects'
/**
 * 视频效果「多层版式」：第三十种剪辑风格「双色海报」（fx-eb3-duotone）。
 *
 * 照参考图（独立出版市集的轮播海报：柠檬黄底上砖红色的圆润衬线大字「OPEN CALL」、中间一个墨团小人、
 * 左右两个小词「FUN? FUN!」、底下两行撑满整幅的大字日期；下一张反过来是砖红底黄字，大字一行行叠满上半页，下面一个戴派对帽的笑脸）提炼：
 * 整条片子是一套**只有两种颜色的海报轮播**。每一「页」只用一种底色 + 一种墨色，换页时一团墨从那一页的主角身上涨满整屏，整张反色。
 * - 主页：顶上一行撑满的大标题；中间是抠像的人（印成两色，一圈墨色描边），头两边一左一右两个小词；底下两行撑满的大字就是字幕。
 * - 重点词页：大字一行行叠满上半页（/ 换行），人缩到下面，头上戴一顶条纹派对帽（帽子在头顶上，不压脸）。
 * - 素材页：素材 / MG 印成两色（也可以原色）放进一块墨团 / 拱门 / 圆角形状的框里，人缩成小人站在框的右下角前面。
 * 空白处是墨团涂鸦（笑脸、闪星、波浪线、三个点、爱心），一秒重描几次像定格动画；底部一排轮播小圆点跟着页数走。
 *
 * 眉头注释不 import 引擎（技能索引自检会把引擎换成桩），元件表照本文件写，改元件时一起改。
 */

import { withCards } from './fxEb3Cards'
import { trySubFx } from './fxEb3Subs'
import { boolParam, numParam as wnum, strParam as wstr, type MotionValues } from './motionParams'
import { effectFont } from './effectFonts'
import { easeInOut, easeOut, type Eb3EffectDef, type Eb3Painter } from './fxEb3'
import { B, I, R, Sel, T, clamp, clamp01, faceRect, frameOf, hash, isMatted, pictOf, sec, timeOf, type Box, type Ctx, type FxItem } from './fxWgKit'

/** light = 亮的那色，dark = 深的那色；A 页 = 亮底深墨，B 页 = 深底亮墨 */
const THEMES: Record<string, { light: string; dark: string }> = {
  lemon: { light: '#e8fb00', dark: '#a32a00' },
  tomato: { light: '#ffd23f', dark: '#d2261b' },
  mint: { light: '#c6f3d6', dark: '#1f45c4' },
  pink: { light: '#ffc6dc', dark: '#c4122f' },
  night: { light: '#eefc4d', dark: '#15161d' }
}

const TONES: Array<[string, string]> = [
  ['duo', '两色（深浅分几层）'],
  ['flat', '一刀切的两色（像丝网印）'],
  ['color', '原色']
]

export const EB3DUO_EFFECT_ASSETS: Eb3EffectDef[] = [
  {
    id: 'fx-eb3-duotone',
    name: '双色海报（整片：只有两种颜色的海报轮播，每换一页整张反色、一团墨涨满整屏；顶上撑满的圆润衬线大标题，中间印成两色的抠像人 + 头两边一对小词，底下两行撑满的大字字幕；重点词页大字叠满上半页、人戴派对帽；素材印进墨团形状的框里；空白处墨团涂鸦。最好加在 matte_layer 抠好的层上，没抠就是墨团窗里的原画）',
    category: 'eb3',
    durationFrames: 300,
    params: [
      T('title', '顶上的大标题（/ 换行，英文自动大写；空 = 不要）', 'DAILY LOOK'),
      T('flank', '主页人头两边的一对小词（左|右，空 = 不要）', 'FUN?|FUN!'),
      T('words', '重点词页（「秒 文字」用 | 分隔，/ 换行，停 hold 秒；字前面加 % = 大数字卡（数字/说明）、> = 清单卡（a/b/c）、" = 金句卡、= = 对比卡（左/右））', ''),
      Sel('theme', '两种颜色', 'look', 'lemon', [
        ['lemon', '柠檬黄 + 砖红'],
        ['tomato', '芥末黄 + 番茄红'],
        ['mint', '薄荷绿 + 钴蓝'],
        ['pink', '樱花粉 + 正红'],
        ['night', '黑 + 荧光黄']
      ]),
      B('flip', '每换一页整张反色', 'look', true),
      Sel('tone', '人的颜色', 'look', 'duo', TONES),
      Sel('mtone', '素材的颜色', 'look', 'duo', TONES),
      R('levels', '两色分几层（0 = 连续渐变）', 'look', 0, 6, 1, 3),
      Sel('person', '主画面', 'look', 'auto', [
        ['auto', '抠了像就是人形，没抠就是墨团窗里的原画'],
        ['cutout', '抠像人形'],
        ['window', '墨团窗里的原画']
      ]),
      Sel('mshape', '素材框的形状', 'look', 'blob', [
        ['blob', '墨团'],
        ['arch', '拱门'],
        ['round', '圆角'],
        ['circle', '椭圆']
      ]),
      Sel('font', '大字字体', 'look', 'fraunces', [
        ['fraunces', 'Fraunces Soft（圆润粗衬线）'],
        ['luckiest', 'Luckiest Guy（卡通）'],
        ['poppins', 'Poppins Black（圆粗）'],
        ['anton', 'Anton（窄粗）'],
        ['heavy', '中文粗黑']
      ]),
      B('outline', '人形外面一圈墨色描边', 'look', true),
      B('hat', '重点词页给人戴派对帽', 'look', true),
      R('scale', '人物大小', 'look', 0.6, 1.5, 0.01, 1),
      R('doodle', '空白处涂鸦多少', 'look', 0, 1, 0.01, 0.7),
      R('boil', '涂鸦每秒重描几次（0 = 不动）', 'anim', 0, 12, 1, 4),
      B('dots', '底部轮播小圆点', 'look', true),
      R('grain', '印刷颗粒', 'look', 0, 1, 0.01, 0.35),
      B('subs', '字幕写成底下两行大字（收时间线上的字幕）', 'look', true),
      ...Array.from({ length: 6 }, (_, i) => I(i ? `img${i + 1}` : 'img', `素材 ${i + 1}（进素材页，按素材起点出来）`)),
      sec(R('hold', '一张素材 / 一个重点词停多久', 'anim', 0.8, 10, 0.01, 3)),
      sec(R('wipe', '换页时墨团涨满用时', 'anim', 0.15, 1.5, 0.01, 0.45))
    ]
  }
]

export const EB3DUO_IDS: ReadonlySet<string> = new Set(EB3DUO_EFFECT_ASSETS.map((item) => item.id))

type Tools = { values: (i: FxItem) => MotionValues; snapshot: (s: string, w: HTMLCanvasElement) => HTMLCanvasElement | null; image: (p: string) => CanvasImageSource | null }

const hit = (a: Box, b: Box): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
const grow = (b: Box, d: number): Box => ({ x: b.x - d, y: b.y - d, w: b.w + d * 2, h: b.h + d * 2 })
const easeBack = (u: number): number => {
  const k = clamp01(u) - 1
  return 1 + 2.4 * k * k * k + 1.4 * k * k
}
const hex = (s: string): [number, number, number] => {
  const n = parseInt(s.replace('#', '').slice(0, 6), 16) || 0
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
function canvasOf(cv: HTMLCanvasElement | null, W: number, H: number): HTMLCanvasElement {
  const c = cv ?? document.createElement('canvas')
  if (c.width !== W) c.width = W
  if (c.height !== H) c.height = H
  return c
}
const isCjk = (s: string): boolean => /[\u3400-\u9fff\u3040-\u30ff\uac00-\ud7af]/.test(s)

/** 一句字幕拆成前后两行：优先在中间附近的空格 / 标点断开，没有就从中间断；≤ 5 个字不拆 */
function splitSub(s: string): [string, string] {
  const cs = Array.from(s)
  if (cs.length <= 5) return [s, '']
  const mid = cs.length / 2
  let at = -1
  let best = Infinity
  cs.forEach((ch, i) => {
    if (i < 2 || i > cs.length - 2 || !/[\s，,。.！!？?、；;：:]/.test(ch)) return
    const d = Math.abs(i - mid)
    if (d < best && d <= cs.length * 0.3) {
      best = d
      at = i
    }
  })
  if (at >= 0) return [cs.slice(0, at).join('').trim(), cs.slice(at + 1).join('').trim()]
  const m = Math.round(mid)
  return [cs.slice(0, m).join(''), cs.slice(m).join('')]
}

// ── 形状 ────────────────────────────────────────────────────────────

/** 墨团圆：径向抖一点（几个大起伏 + 小毛边），seed 变了就是重描了一遍 */
function blobPath(g: Ctx, cx: number, cy: number, rx: number, ry: number, seed: number, amp: number, n = 36): void {
  g.beginPath()
  const p1 = hash(seed + 1.3) * Math.PI * 2
  const p2 = hash(seed + 2.7) * Math.PI * 2
  for (let i = 0; i <= n; i += 1) {
    const a = (i / n) * Math.PI * 2
    const k = 1 + amp * (0.55 * Math.sin(a * 3 + p1) + 0.3 * Math.sin(a * 5 + p2) + (hash(seed + (i % n) * 3.1) - 0.5) * 0.5)
    const x = cx + Math.cos(a) * rx * k
    const y = cy + Math.sin(a) * ry * k
    if (i === 0) g.moveTo(x, y)
    else g.lineTo(x, y)
  }
  g.closePath()
}

/** 素材框 / 原画窗的形状 */
function shapePath(g: Ctx, b: Box, kind: string, seed: number): void {
  if (kind === 'circle') {
    g.beginPath()
    g.ellipse(b.x + b.w / 2, b.y + b.h / 2, b.w / 2, b.h / 2, 0, 0, Math.PI * 2)
    return
  }
  if (kind === 'arch') {
    const r = Math.min(b.w / 2, b.h * 0.6)
    g.beginPath()
    g.moveTo(b.x, b.y + b.h)
    g.lineTo(b.x, b.y + r)
    g.ellipse(b.x + b.w / 2, b.y + r, b.w / 2, r, 0, Math.PI, Math.PI * 2)
    g.lineTo(b.x + b.w, b.y + b.h)
    g.closePath()
    return
  }
  if (kind === 'round') {
    const r = Math.min(b.w, b.h) * 0.14
    g.beginPath()
    g.moveTo(b.x + r, b.y)
    g.arcTo(b.x + b.w, b.y, b.x + b.w, b.y + b.h, r)
    g.arcTo(b.x + b.w, b.y + b.h, b.x, b.y + b.h, r)
    g.arcTo(b.x, b.y + b.h, b.x, b.y, r)
    g.arcTo(b.x, b.y, b.x + b.w, b.y, r)
    g.closePath()
    return
  }
  // 墨团：圆角方块往外鼓的超椭圆，边上几个大起伏
  g.beginPath()
  const cx = b.x + b.w / 2
  const cy = b.y + b.h / 2
  const n = 64
  const p1 = hash(seed + 5.1) * Math.PI * 2
  for (let i = 0; i <= n; i += 1) {
    const a = (i / n) * Math.PI * 2
    const c = Math.cos(a)
    const s = Math.sin(a)
    // 超椭圆（指数 4）：比椭圆更撑满框
    const ex = Math.sign(c) * Math.pow(Math.abs(c), 0.5)
    const ey = Math.sign(s) * Math.pow(Math.abs(s), 0.5)
    const k = 0.97 + 0.03 * Math.sin(a * 4 + p1) + (hash(seed + (i % n) * 1.7) - 0.5) * 0.012
    const x = cx + ex * (b.w / 2) * k
    const y = cy + ey * (b.h / 2) * k
    if (i === 0) g.moveTo(x, y)
    else g.lineTo(x, y)
  }
  g.closePath()
}

// ── 涂鸦（墨色实心 + 底色挖出的五官） ─────────────────────────────

type Doodle = { kind: string; x: number; y: number; r: number; seed: number }
const KINDS = ['smile', 'burst', 'squiggle', 'heart', 'dots', 'burst', 'smile']

function drawDoodle(g: Ctx, d: Doodle, ink: string, page: string, bs: number, tw: number): void {
  const { x, y, r } = d
  const sd = d.seed + bs
  g.save()
  g.translate(x, y)
  g.rotate(Math.sin(tw * 1.7 + d.seed) * 0.08)
  g.fillStyle = ink
  g.strokeStyle = ink
  g.lineCap = 'round'
  g.lineJoin = 'round'
  if (d.kind === 'smile') {
    blobPath(g, 0, 0, r, r * 0.96, sd, 0.05)
    g.fill()
    g.fillStyle = page
    g.strokeStyle = page
    g.lineWidth = r * 0.14
    // 左眼一个点，右眼眨眼一道弧，嘴是一道大弧
    g.beginPath()
    g.ellipse(-r * 0.36, -r * 0.22, r * 0.1, r * 0.13, 0, 0, Math.PI * 2)
    g.fill()
    g.beginPath()
    g.arc(r * 0.34, -r * 0.18, r * 0.14, Math.PI * 1.1, Math.PI * 1.9)
    g.stroke()
    g.beginPath()
    g.arc(-r * 0.02, r * 0.02, r * 0.5, Math.PI * 0.18, Math.PI * 0.86)
    g.stroke()
  } else if (d.kind === 'burst') {
    // 圆头闪星：8 个尖，尖头圆一点
    const n = 8
    g.beginPath()
    for (let i = 0; i <= n * 2; i += 1) {
      const a = (i / (n * 2)) * Math.PI * 2 + hash(sd) * 0.3
      const rr = (i % 2 ? r * 0.46 : r) * (0.92 + hash(sd + i) * 0.16)
      const px = Math.cos(a) * rr
      const py = Math.sin(a) * rr
      if (i === 0) g.moveTo(px, py)
      else g.lineTo(px, py)
    }
    g.closePath()
    g.lineWidth = r * 0.12
    g.fill()
    g.stroke()
  } else if (d.kind === 'squiggle') {
    g.lineWidth = r * 0.24
    g.beginPath()
    const n = 18
    for (let i = 0; i <= n; i += 1) {
      const u = i / n
      const px = (u - 0.5) * r * 2.4
      const py = Math.sin(u * Math.PI * 3.2 + hash(sd) * 0.6) * r * 0.36 + (hash(sd + i) - 0.5) * r * 0.06
      if (i === 0) g.moveTo(px, py)
      else g.lineTo(px, py)
    }
    g.stroke()
  } else if (d.kind === 'heart') {
    g.beginPath()
    g.moveTo(0, r * 0.85)
    g.bezierCurveTo(-r * 1.25, -r * 0.05, -r * 0.6, -r * 0.95, 0, -r * 0.35)
    g.bezierCurveTo(r * 0.6, -r * 0.95, r * 1.25, -r * 0.05, 0, r * 0.85)
    g.closePath()
    g.lineWidth = r * 0.08
    g.fill()
    g.stroke()
  } else {
    // 三个点
    for (let i = 0; i < 3; i += 1) {
      blobPath(g, (i - 1) * r * 0.78, (hash(sd + i) - 0.5) * r * 0.15, r * 0.26, r * 0.26, sd + i * 9, 0.08, 16)
      g.fill()
    }
  }
  g.restore()
}

/** 派对帽：底边中点 (x, y)、底宽 w、往一边歪 ang；帽身是底色上几道墨色条纹 + 墨线描边，帽尖一颗闪星 */
function drawHat(g: Ctx, x: number, y: number, w: number, ang: number, ink: string, page: string, bs: number, S: number): void {
  const h = w * 1.35
  g.save()
  g.translate(x, y)
  g.rotate(ang)
  g.beginPath()
  g.moveTo(-w / 2, 0)
  g.lineTo(0, -h)
  g.lineTo(w / 2, 0)
  g.quadraticCurveTo(0, w * 0.12, -w / 2, 0)
  g.closePath()
  g.fillStyle = page
  g.fill()
  g.save()
  g.clip()
  g.fillStyle = ink
  for (let i = 0; i < 5; i += 1) {
    const yy = -h * (0.12 + i * 0.19)
    g.save()
    g.translate(0, yy)
    g.rotate(-0.22)
    g.fillRect(-w, -h * 0.05, w * 2, h * 0.095)
    g.restore()
  }
  g.restore()
  g.lineWidth = Math.max(1.5, S * 0.006)
  g.strokeStyle = ink
  g.lineJoin = 'round'
  g.stroke()
  drawDoodle(g, { kind: 'burst', x: 0, y: -h - w * 0.12, r: w * 0.32, seed: 41 }, ink, page, bs, 0)
  g.restore()
}

// ── 两色 ────────────────────────────────────────────────────────────

/** 区域里不透明的像素按亮度印成两色：暗 = 墨、亮 = 底；levels 层（0 = 连续）；flat = 一刀切 */
export function duoInPlace(g: Ctx, bx: Box, mode: string, ink: string, page: string, levels: number): void {
  if (mode === 'color') return
  const x0 = Math.max(0, Math.floor(bx.x))
  const y0 = Math.max(0, Math.floor(bx.y))
  const w = Math.min(g.canvas.width - x0, Math.ceil(bx.w + (bx.x - x0)))
  const h = Math.min(g.canvas.height - y0, Math.ceil(bx.h + (bx.y - y0)))
  if (w < 2 || h < 2) return
  const img = g.getImageData(x0, y0, w, h)
  const d = img.data
  const [ir, ig, ib] = hex(ink)
  const [pr, pg, pb] = hex(page)
  // 墨比底亮时（深底亮墨的 B 页）亮度要反过来对：暗部还是落在「深的那色」上
  const inkL = 0.299 * ir + 0.587 * ig + 0.114 * ib
  const pageL = 0.299 * pr + 0.587 * pg + 0.114 * pb
  const inv = inkL > pageL
  const lv = mode === 'flat' ? 2 : Math.round(levels)
  for (let p = 0; p < d.length; p += 4) {
    if (d[p + 3] === 0) continue
    let L = (0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2]) / 255
    L = clamp01((L - 0.5) * 1.25 + 0.55)
    if (lv >= 2) L = Math.round(L * (lv - 1)) / (lv - 1)
    const k = inv ? 1 - L : L
    d[p] = ir + (pr - ir) * k
    d[p + 1] = ig + (pg - ig) * k
    d[p + 2] = ib + (pb - ib) * k
  }
  g.putImageData(img, x0, y0)
}

/** 人形外面一圈墨：往八个方向挪一点叠出来，alpha 过阈值就是实的 */
function outlineOf(src: HTMLCanvasElement, dst: HTMLCanvasElement, zone: Box, r: number, ink: string): void {
  const g = dst.getContext('2d', { willReadFrequently: true })
  if (!g) return
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.clearRect(0, 0, dst.width, dst.height)
  for (let a = 0; a < 8; a += 1) g.drawImage(src, Math.cos((a / 8) * Math.PI * 2) * r, Math.sin((a / 8) * Math.PI * 2) * r)
  const x0 = Math.max(0, Math.floor(zone.x))
  const y0 = Math.max(0, Math.floor(zone.y))
  const w = Math.min(dst.width - x0, Math.ceil(zone.w))
  const h = Math.min(dst.height - y0, Math.ceil(zone.h))
  if (w < 2 || h < 2) return
  const img = g.getImageData(x0, y0, w, h)
  const d = img.data
  const [ir, ig, ib] = hex(ink)
  for (let q = 0; q < d.length; q += 4) {
    const on = d[q + 3] > 90
    d[q] = ir
    d[q + 1] = ig
    d[q + 2] = ib
    d[q + 3] = on ? 255 : 0
  }
  g.putImageData(img, x0, y0)
}

let grainCv: HTMLCanvasElement | null = null
function grainTile(): HTMLCanvasElement | null {
  if (grainCv) return grainCv
  if (typeof document === 'undefined') return null
  const N = 160
  const cv = document.createElement('canvas')
  cv.width = N
  cv.height = N
  const g = cv.getContext('2d', { willReadFrequently: true })
  if (!g) return null
  const img = g.createImageData(N, N)
  for (let i = 0; i < N * N; i += 1) {
    const v = 255 - Math.pow(hash(i * 7.77 + 1.3), 3) * 70
    img.data[i * 4] = v
    img.data[i * 4 + 1] = v
    img.data[i * 4 + 2] = v
    img.data[i * 4 + 3] = 255
  }
  g.putImageData(img, 0, 0)
  grainCv = cv
  return cv
}

// ── 大字 ────────────────────────────────────────────────────────────

/** 一行字撑进 (w, h)：先按高度定字号，宽了再缩；返回字号和实际宽 */
function fitLine(g: Ctx, text: string, font: string, w: number, h: number): { fs: number; tw: number } {
  let fs = h / (isCjk(text) ? 0.92 : 0.78)
  g.font = effectFont(isCjk(text) && font !== 'heavy' ? 'heavy' : font, fs)
  const tw = g.measureText(text).width
  if (tw > w) fs *= w / tw
  g.font = effectFont(isCjk(text) && font !== 'heavy' ? 'heavy' : font, fs)
  return { fs, tw: g.measureText(text).width }
}

/** 一行字居中写在 (cx, cy)，带一点墨晕（同色圆角描边，字边像印出来的那样圆一点） */
function inkText(g: Ctx, text: string, font: string, fs: number, cx: number, cy: number, color: string, align: CanvasTextAlign = 'center'): void {
  g.font = effectFont(isCjk(text) && font !== 'heavy' ? 'heavy' : font, fs)
  g.textAlign = align
  g.textBaseline = 'alphabetic'
  const m = g.measureText(text)
  const asc = m.actualBoundingBoxAscent || fs * 0.72
  const desc = m.actualBoundingBoxDescent || 0
  const by = cy + (asc - desc) / 2
  g.fillStyle = color
  g.strokeStyle = color
  g.lineJoin = 'round'
  g.lineWidth = fs * 0.03
  g.strokeText(text, cx, by)
  g.fillText(text, cx, by)
}

// ── 主体 ────────────────────────────────────────────────────────────

type Shot = { t: number; kind: 'main' | 'mat' | 'word'; mat: number; text: string }

let shotA: HTMLCanvasElement | null = null
let shotB: HTMLCanvasElement | null = null
let personCv: HTMLCanvasElement | null = null
let edgeCv: HTMLCanvasElement | null = null
let tmpCv: HTMLCanvasElement | null = null
/** 每张素材最后一帧（「特效 id:素材序号」）：素材片段结束后墨团涨过去的那一下还要画它 */
const lastPict = new Map<string, HTMLCanvasElement>()

function paintDuo(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Tools): void {
  const { W, H, S, land } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(0.5, item.duration ?? 5)
  const matted = isMatted(work, ctx, box, item)
  const snap = tools.snapshot('eb3-duotone', work)
  if (!snap || typeof document === 'undefined') return
  const th = THEMES[wstr(v, 'theme', 'lemon')] ?? THEMES.lemon
  const font = wstr(v, 'font', 'fraunces')
  const hold = clamp(wnum(v, 'hold', 3), 0.5, 20)
  const wipe = clamp(wnum(v, 'wipe', 0.45), 0.1, 3)
  const boil = clamp(wnum(v, 'boil', 4), 0, 24)
  const bs = boil > 0 ? Math.floor(t * boil) * 13.7 : 0
  const pmode = wstr(v, 'person', 'auto')
  const cutout = pmode !== 'window' && matted
  const levels = clamp(wnum(v, 'levels', 3), 0, 8)
  const pscale = clamp(wnum(v, 'scale', 1), 0.5, 1.6)
  const flip = boolParam(v, 'flip', true)
  const orig = matted ? pictOf(tools.image(wstr(v, '__orig', '')) ?? null) : null

  // ── 版面 ──
  const M = S * 0.055
  const title = wstr(v, 'title', 'DAILY LOOK').trim().toUpperCase()
  const titleLines = title ? title.split('/').map((s) => s.trim()).filter(Boolean).slice(0, 3) : []
  const titleZ: Box = land ? { x: M, y: H * 0.04, w: W - M * 2, h: H * (titleLines.length > 1 ? 0.2 : 0.13) } : { x: M, y: H * 0.032, w: W - M * 2, h: H * (titleLines.length > 1 ? 0.15 : 0.095) }
  const subZ: Box = land ? { x: M, y: H * 0.765, w: W - M * 2, h: H * 0.19 } : { x: M, y: H * 0.75, w: W - M * 2, h: H * 0.205 }
  const midTop = titleZ.y + titleZ.h + S * 0.03
  const midZ: Box = { x: M, y: midTop, w: W - M * 2, h: subZ.y - S * 0.025 - midTop }

  // ── 页表：主页 → 素材页 / 重点词页 → 停 hold 秒回主页；每一页的底色轮流反过来 ──
  const matAt = wstr(v, '__materialAt', '').split(',').map((s) => (s.trim() ? parseFloat(s) : Number.NaN))
  type Ev = { t: number; kind: 'mat' | 'word'; mat: number; text: string }
  const evs: Ev[] = []
  matAt.forEach((at, k) => {
    if (Number.isFinite(at) && at < dur) evs.push({ t: at, kind: 'mat', mat: k, text: '' })
  })
  for (const part of wstr(v, 'words', '').split('|')) {
    const m = part.trim().match(/^(\d+(?:\.\d+)?)\s+(.+)$/)
    if (m && parseFloat(m[1]) < dur) evs.push({ t: parseFloat(m[1]), kind: 'word', mat: -1, text: m[2].trim() })
  }
  evs.sort((a, b) => a.t - b.t)
  const shots: Shot[] = [{ t: 0, kind: 'main', mat: -1, text: '' }]
  evs.forEach((e, i) => {
    shots.push({ t: Math.max(e.t, shots[shots.length - 1].t + 0.05), kind: e.kind, mat: e.mat, text: e.text })
    const nx = evs[i + 1]
    const back = e.t + hold
    // 离下一页不到 0.8 秒就不回主页了（不然主页一闪而过）
    if (!nx || nx.t > back + 0.8) shots.push({ t: back, kind: 'main', mat: -1, text: '' })
  })
  let si = 0
  shots.forEach((s, i) => {
    if (s.t <= t + 1e-6) si = i
  })
  const colorsOf = (i: number): { page: string; ink: string } => (flip && i % 2 ? { page: th.dark, ink: th.light } : { page: th.light, ink: th.dark })

  // ── 人：按脸放（脸宽 / 脸的中心 x / 头顶 y），身子被区域底边裁掉 ──
  const face0 = faceRect(item, box, matted ? snap : null)
  const fcx0 = face0.x + face0.w / 2
  const headTop0 = face0.y - face0.h * 0.45
  type Place = { s: number; tx: number; ty: number; face: Box }
  const placeAt = (fw: number, cx: number, headTop: number): Place => {
    const s = clamp(fw / Math.max(1, face0.w), 0.1, 4)
    const tx = cx - fcx0 * s
    const ty = headTop - headTop0 * s
    return { s, tx, ty, face: { x: face0.x * s + tx, y: face0.y * s + ty, w: face0.w * s, h: face0.h * s } }
  }
  /** 人大概占了哪（脸 + 头发一块，下面身子一块）：小词、涂鸦躲开它（只按脸框估，不跟着每帧的轮廓跳） */
  const bodyOf = (pl: Place, clip: Box): Box[] => {
    const f = pl.face
    const cx = f.x + f.w / 2
    const top = f.y - f.h * 0.5
    const chin = f.y + f.h
    // 头发蓬起来比脸宽得多：按脸宽的 2.8 倍躲
    const head: Box = { x: cx - f.w * 1.3, y: top, w: f.w * 2.6, h: chin + f.h * 0.7 - top }
    const torso: Box = { x: cx - f.w * 1.7, y: chin + f.h * 0.25, w: f.w * 3.4, h: Math.max(0, clip.y + clip.h - chin - f.h * 0.25) }
    return [head, torso]
  }

  // ── 弹信息卡（withCards 给的 __cardK）：人缩成小人站到右下角（和素材页一样），卡片放进素材框那块，不压脸、不压字幕 ──
  const ce = easeInOut(clamp01(wnum(v, '__cardK', 0)))
  /** 素材页的素材框 */
  const mbZ: Box = land ? { x: midZ.x, y: midZ.y, w: midZ.w * 0.62, h: midZ.h } : { x: midZ.x, y: midZ.y + S * 0.01, w: midZ.w, h: midZ.h * 0.74 }
  /** 素材页小人的位置（脸宽、脸中心 x、头顶 y） */
  const cornerArgs = (): [number, number, number] => {
    const fw = Math.min(W * (land ? 0.085 : 0.14), (midZ.h * 0.2 * face0.w) / Math.max(1, face0.h)) * pscale
    const cx = land ? midZ.x + midZ.w * 0.82 : W - M - W * 0.17
    return [fw, cx, land ? midZ.y + midZ.h * 0.25 : mbZ.y + mbZ.h - (face0.h / face0.w) * fw * 0.95]
  }
  /** 弹卡片时人从原来的位置挪向右下角小人（ce = 0 原样） */
  const mixPl = (a: [number, number, number]): Place => {
    if (ce <= 0) return placeAt(a[0], a[1], a[2])
    const b = cornerArgs()
    return placeAt(a[0] + (b[0] - a[0]) * ce, a[1] + (b[1] - a[1]) * ce, a[2] + (b[2] - a[2]) * ce)
  }
  /** 卡片那块：竖屏从 top 到右下角小人头顶上面（素材框宽），横屏就是素材框（人在右边）；写回 __cardSlot（只写当前页） */
  const cardSlot = (idx: number, top: number, x = mbZ.x, w = mbZ.w, bottom = mbZ.y + mbZ.h): Box | null => {
    if (ce <= 0) return null
    let bot = bottom
    if (!land) {
      const c = cornerArgs()
      const f = placeAt(c[0], c[1], c[2]).face
      bot = Math.min(bot, f.y - f.h * 0.5 - S * 0.025)
    }
    const b: Box = { x, y: top, w, h: bot - top }
    if (b.h < S * 0.08) return null
    if (idx === si) v.__cardSlot = `${b.x},${b.y},${b.w},${b.h}`
    return b
  }

  /** 把人画到 g 上：抠像 = 人形（两色 + 描边），原画 = 形状窗里的原画（两色） */
  const drawPerson = (g: Ctx, pl: Place, clip: Box, page: string, ink: string, pop: number, win: string): void => {
    const tone = wstr(v, 'tone', 'duo')
    personCv = canvasOf(personCv, W, H)
    const pg = personCv.getContext('2d', { willReadFrequently: true })
    if (!pg) return
    pg.reset()
    let windowBox: Box | undefined
    pg.save()
    if (cutout) {
      // 头顶可以高出区域上沿一点，下面被区域底边裁平
      pg.beginPath()
      pg.rect(clip.x - S, clip.y - S * 0.1, clip.w + S * 2, clip.h + S * 0.1)
      pg.clip()
    } else {
      const f = pl.face
      const ww = Math.min(clip.w, f.w * 3.1)
      const wh = Math.min(clip.h, f.h * 3.2)
      const wb: Box = { x: clamp(f.x + f.w / 2 - ww / 2, clip.x, clip.x + clip.w - ww), y: clamp(f.y - f.h * 0.75, clip.y, clip.y + clip.h - wh), w: ww, h: wh }
      // Quantization can turn a subpixel edge into a full ink/paper change.
      // Align the clip and the colored backing to the same pixel boundaries.
      const x=Math.round(wb.x),y=Math.round(wb.y)
      wb.w=Math.round(wb.x+wb.w)-x
      wb.h=Math.round(wb.y+wb.h)-y
      wb.x=x
      wb.y=y
      windowBox = wb
      pg.fillStyle = ink
      pg.fillRect(wb.x, wb.y, wb.w, wb.h)
    }
    pg.setTransform(pl.s, 0, 0, pl.s, pl.tx, pl.ty)
    if (!cutout && orig) pg.drawImage(orig.img, box.x, box.y, box.w, box.h)
    pg.drawImage(snap, 0, 0)
    pg.restore()
    const zone = grow(clip, S * 0.12)
    duoInPlace(pg, zone, tone, ink, page, levels)
    // 先量化整张人像，最后只应用一次轮廓。半透明边缘不能参与亮度分段。
    if (windowBox) {
      pg.save()
      pg.globalCompositeOperation = 'destination-in'
      shapePath(pg, windowBox, win, 7)
      pg.fillStyle = '#fff'
      pg.fill()
      pg.restore()
    }
    // 出场：从中心弹一下
    const k = 0.9 + 0.1 * easeBack(pop)
    const cx = pl.face.x + pl.face.w / 2
    const cy = clip.y + clip.h
    g.save()
    g.globalAlpha = clamp01(pop * 2.5)
    g.translate(cx, cy)
    g.scale(k, k)
    g.translate(-cx, -cy)
    if (boolParam(v, 'outline', true)) {
      edgeCv = canvasOf(edgeCv, W, H)
      outlineOf(personCv, edgeCv, zone, Math.max(1.5, S * 0.0065), ink)
      g.drawImage(edgeCv, 0, 0)
    }
    g.drawImage(personCv, 0, 0)
    g.restore()
  }

  /** 素材：印进形状框（两色 / 原色），框外一圈墨线；k = 长出来的进度 */
  const drawMat = (g: Ctx, mb: Box, k: number, mi: number, page: string, ink: string): void => {
    if (k <= 0.01) return
    const mkey = `${item.id}:${mi}`
    let pict = mi >= 0 ? pictOf(tools.image(wstr(v, mi ? `img${mi + 1}` : 'img', '')) ?? null) : null
    if (pict) {
      const sc = Math.min(1, 720 / Math.max(pict.iw, pict.ih))
      const cw = Math.max(2, Math.round(pict.iw * sc))
      const ch = Math.max(2, Math.round(pict.ih * sc))
      const keep = canvasOf(lastPict.get(mkey) ?? null, cw, ch)
      const kg = keep.getContext('2d', { willReadFrequently: true })
      if (kg) {
        kg.setTransform(1, 0, 0, 1, 0, 0)
        kg.clearRect(0, 0, cw, ch)
        kg.drawImage(pict.img, 0, 0, cw, ch)
        lastPict.delete(mkey)
        lastPict.set(mkey, keep)
        if (lastPict.size > 12) lastPict.delete(lastPict.keys().next().value as string)
      }
    } else {
      const keep = lastPict.get(mkey)
      if (keep) pict = { img: keep, iw: keep.width, ih: keep.height }
    }
    const kk = easeBack(k)
    const b: Box = { x: mb.x + (mb.w * (1 - kk)) / 2, y: mb.y + (mb.h * (1 - kk)) / 2, w: mb.w * kk, h: mb.h * kk }
    if (b.w < 4 || b.h < 4) return
    tmpCv = canvasOf(tmpCv, W, H)
    const tg = tmpCv.getContext('2d', { willReadFrequently: true })
    if (!tg) return
    tg.setTransform(1, 0, 0, 1, 0, 0)
    tg.clearRect(0, 0, W, H)
    tg.save()
    shapePath(tg, b, wstr(v, 'mshape', 'blob'), 11 + mi * 3)
    tg.clip()
    if (pict) {
      const s = Math.max(b.w / pict.iw, b.h / pict.ih)
      tg.drawImage(pict.img, b.x + b.w / 2 - (pict.iw * s) / 2, b.y + b.h / 2 - (pict.ih * s) / 2, pict.iw * s, pict.ih * s)
    } else {
      // 没有画面：墨色平涂
      tg.fillStyle = ink
      tg.fillRect(b.x, b.y, b.w, b.h)
    }
    tg.restore()
    if (pict) duoInPlace(tg, b, wstr(v, 'mtone', 'duo'), ink, page, levels)
    g.drawImage(tmpCv, 0, 0)
    g.save()
    shapePath(g, b, wstr(v, 'mshape', 'blob'), 11 + mi * 3)
    g.lineWidth = Math.max(2, S * 0.009)
    g.strokeStyle = ink
    g.lineJoin = 'round'
    g.stroke()
    g.restore()
  }

  /** 字幕：底下两行撑满的大字（一句太短就一行），逐行从下面冒上来 */
  const drawSubs = (g: Ctx, ink: string): Box | null => {
    // 选了别的字幕动画：照它画在字幕区里。只有两种颜色：字和原生字幕一样是实心墨色（纸色空心字在纸上认不清）；
    // 重点 / 读到的地方也是墨色，靠各模式自己的放大、未读变淡来区分
    if (trySubFx(g, v, subZ, { fg: ink, hl: ink, family: 'sans', size: subZ.h * 0.34 })) return subZ
    if (!boolParam(v, 'subs', true)) return null
    const sub = wstr(v, '__sub', '').replace(/\*\*/g, '').trim().toUpperCase()
    if (!sub) return null
    const subT = Math.max(0, wnum(v, '__subT', 0))
    const [a, b] = splitSub(sub)
    const lines = b ? [a, b] : [a]
    const lh = b ? subZ.h * 0.5 : subZ.h * 0.62
    const y0 = subZ.y + (subZ.h - lh * lines.length) / 2
    lines.forEach((ln, i) => {
      const k = easeOut(clamp01((subT - i * 0.08) / 0.28))
      if (k <= 0) return
      const { fs } = fitLine(g, ln, font, subZ.w, lh * 0.8)
      const cy = y0 + lh * i + lh / 2
      g.save()
      g.beginPath()
      g.rect(subZ.x - S * 0.05, y0 + lh * i - lh * 0.1, subZ.w + S * 0.1, lh * 1.2)
      g.clip()
      inkText(g, ln, font, fs, W / 2, cy + (1 - k) * lh * 0.9, ink)
      g.restore()
    })
    return subZ
  }

  /** 空白处的涂鸦：候选点躲开人 / 字 / 素材 / 脸，挑离得最开的几个 */
  const placeDoodles = (avoid: Box[], area: Box, n: number, seed: number): Doodle[] => {
    if (n <= 0) return []
    const r = S * 0.045
    const cands: Array<{ x: number; y: number; c: number }> = []
    const cols = 12
    const rows = 14
    for (let i = 0; i < cols; i += 1) {
      for (let j = 0; j < rows; j += 1) {
        const x = area.x + ((i + 0.5) / cols) * area.w
        const y = area.y + ((j + 0.5) / rows) * area.h
        const b: Box = { x: x - r * 1.1, y: y - r * 1.1, w: r * 2.2, h: r * 2.2 }
        if (b.x < M * 0.15 || b.x + b.w > W - M * 0.15 || b.y < M * 0.3 || b.y + b.h > H - M * 0.3) continue
        if (avoid.some((a) => hit(a, b))) continue
        // 越靠角越好
        const c = Math.min(Math.hypot(x - area.x, y - area.y), Math.hypot(x - area.x - area.w, y - area.y), Math.hypot(x - area.x, y - area.y - area.h), Math.hypot(x - area.x - area.w, y - area.y - area.h))
        cands.push({ x, y, c: c + hash(seed + i * 3 + j) * S * 0.05 })
      }
    }
    cands.sort((a, b) => a.c - b.c)
    const out: Doodle[] = []
    for (const c of cands) {
      if (out.length >= n) break
      if (out.some((o) => Math.hypot(o.x - c.x, o.y - c.y) < r * 4.2)) continue
      out.push({ kind: KINDS[(out.length + Math.floor(seed)) % KINDS.length], x: c.x, y: c.y, r: r * (0.85 + hash(seed + out.length * 5.3) * 0.35), seed: seed + out.length * 17 })
    }
    return out
  }

  /** 画一整页 */
  const drawShot = (g: Ctx, idx: number): void => {
    const sh = shots[idx]
    const lt = t - sh.t
    const { page, ink } = colorsOf(idx)
    g.save()
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.globalAlpha = 1
    g.globalCompositeOperation = 'source-over'
    g.fillStyle = page
    g.fillRect(0, 0, W, H)
    const avoid: Box[] = []
    const pop = clamp01((lt - 0.05) / 0.4)

    // 顶上大标题（重点词页不要：上半页让给重点词）
    if (sh.kind !== 'word' && titleLines.length) {
      const lh = titleZ.h / titleLines.length
      titleLines.forEach((ln, i) => {
        const { fs } = fitLine(g, ln, font, titleZ.w, lh * 0.82)
        const k = idx === 0 ? easeOut(clamp01((t - 0.15 - i * 0.1) / 0.4)) : 1
        g.save()
        g.globalAlpha = k
        inkText(g, ln, font, fs, W / 2, titleZ.y + lh * i + lh / 2 + (1 - k) * lh * 0.3, ink)
        g.restore()
      })
      avoid.push(titleZ)
    }
    const sb = drawSubs(g, ink)
    avoid.push(sb ?? subZ)

    if (sh.kind === 'main') {
      // 脸不要太大：人两边要留出放小词的空（头发一般有脸宽的 2.5 倍）
      const fw = Math.min(W * (land ? 0.12 : 0.215), (midZ.h * 0.34 * face0.w) / Math.max(1, face0.h)) * pscale
      const pl = mixPl([fw, W / 2, midZ.y + midZ.h * (land ? 0.05 : 0.07)])
      drawPerson(g, pl, midZ, page, ink, pop, 'arch')
      const body = bodyOf(pl, midZ)
      avoid.push(...body.map((b) => grow(b, S * 0.02)))
      // 弹卡片：卡片进素材框那块（人已经挪到右下角）
      const cs = cardSlot(idx, mbZ.y)
      if (cs) avoid.push(cs)
      // 头两边的小词：脸中线那一行，人左边、右边各一个
      const fl = wstr(v, 'flank', 'FUN?|FUN!').split('|').map((s) => s.trim().toUpperCase())
      const f = pl.face
      const cy = f.y + f.h * 0.55
      // 人在这一行实际有多宽（头发蓬起来比脸框宽得多）：扫人形画布这几行的不透明像素
      let lx = f.x
      let rx = f.x + f.w
      const pg2 = personCv?.getContext('2d', { willReadFrequently: true })
      if (pg2) {
        const y0 = Math.max(0, Math.floor(cy - S * 0.045))
        const hh = Math.max(1, Math.min(H - y0, Math.ceil(S * 0.09)))
        const d = pg2.getImageData(0, y0, W, hh).data
        for (let yy = 0; yy < hh; yy += 3) {
          for (let x = 0; x < W; x += 2) {
            if (d[(yy * W + x) * 4 + 3] > 40) {
              lx = Math.min(lx, x)
              rx = Math.max(rx, x)
            }
          }
        }
      }
      const gap = S * 0.035
      const zones: Box[] = [
        { x: M, y: cy - S * 0.06, w: lx - gap - M, h: S * 0.12 },
        { x: rx + gap, y: cy - S * 0.06, w: W - M - rx - gap, h: S * 0.12 }
      ]
      // 两个小词同一个字号（取两边放得下的小的那个）
      const fsBoth = Math.min(...fl.slice(0, 2).map((word, i) => (word && zones[i].w >= S * 0.1 ? fitLine(g, word, font, zones[i].w, S * 0.07).fs : Infinity)))
      fl.slice(0, 2).forEach((word, i) => {
        const z = zones[i]
        if (!word || z.w < S * 0.1 || !Number.isFinite(fsBoth)) return
        const fs = fsBoth
        g.font = effectFont(isCjk(word) && font !== 'heavy' ? 'heavy' : font, fs)
        const tw = g.measureText(word).width
        if (fs < S * 0.03) return
        // 弹卡片时小词缩没
        const k = easeBack(clamp01((lt - 0.35 - i * 0.12) / 0.35)) * (1 - ce)
        if (k <= 0) return
        const cx = i === 0 ? z.x + z.w - tw / 2 : z.x + tw / 2
        g.save()
        g.translate(cx, cy)
        g.scale(k, k)
        inkText(g, word, font, fs, 0, 0, ink)
        g.restore()
        avoid.push({ x: cx - tw / 2, y: cy - fs * 0.5, w: tw, h: fs })
      })
      avoid.push(grow(f, S * 0.04))
      const nd = Math.round(clamp01(wnum(v, 'doodle', 0.7)) * 4)
      const area: Box = { x: 0, y: midZ.y - S * 0.02, w: W, h: midZ.h + S * 0.04 }
      for (const d of placeDoodles(avoid, area, nd, 3 + idx * 7)) {
        const k = easeBack(clamp01((lt - 0.5 - d.seed * 0.002) / 0.4))
        if (k > 0) drawDoodle(g, { ...d, r: d.r * k }, ink, page, bs, t)
      }
    } else if (sh.kind === 'mat') {
      const mb = mbZ
      // 弹卡片：素材框缩没，卡片占它的位置（小人本来就在右下角，不动）
      drawMat(g, mb, clamp01((lt - 0.08) / 0.42) * (1 - ce), sh.mat, page, ink)
      avoid.push(mb)
      cardSlot(idx, mb.y)
      // 小人站在素材框右下角前面
      const pl = placeAt(...cornerArgs())
      drawPerson(g, pl, midZ, page, ink, clamp01((lt - 0.2) / 0.4), 'circle')
      avoid.push(...bodyOf(pl, midZ).map((b) => grow(b, S * 0.02)))
      const nd = Math.round(clamp01(wnum(v, 'doodle', 0.7)) * 2)
      const area: Box = { x: 0, y: midZ.y, w: W, h: midZ.h + S * 0.02 }
      for (const d of placeDoodles(avoid, area, nd, 5 + idx * 7)) {
        const k = easeBack(clamp01((lt - 0.55) / 0.4))
        if (k > 0) drawDoodle(g, { ...d, r: d.r * k }, ink, page, bs, t)
      }
    } else {
      // 重点词页：大字一行行叠满上半页（像海报第二张），人缩到下面戴派对帽
      const lines = sh.text.toUpperCase().split('/').map((s) => s.trim()).filter(Boolean).slice(0, 4)
      const wz: Box = land ? { x: M, y: H * 0.05, w: W * 0.6 - M, h: subZ.y - H * 0.08 } : { x: M, y: H * 0.04, w: W - M * 2, h: H * 0.4 }
      // 弹卡片：大字收到上面 4 成高，下面空出来放卡片（竖屏人同时挪到右下角当小人）
      const wzT: Box = ce > 0 ? { ...wz, h: wz.h * (1 - 0.6 * ce) } : wz
      const lh = Math.min(wzT.h / Math.max(1, lines.length), wzT.w * 0.42)
      const y0 = wzT.y + (wzT.h - lh * lines.length) / 2
      lines.forEach((ln, i) => {
        const { fs } = fitLine(g, ln, font, wz.w, lh * 0.8)
        const k = easeOut(clamp01((lt - 0.12 - i * 0.09) / 0.32))
        if (k <= 0) return
        g.save()
        g.beginPath()
        g.rect(wz.x - S * 0.05, y0 + lh * i - lh * 0.08, wz.w + S * 0.1, lh * 1.16)
        g.clip()
        inkText(g, ln, font, fs, wz.x + wz.w / 2, y0 + lh * i + lh / 2 + (1 - k) * lh, ink)
        g.restore()
      })
      avoid.push({ x: wz.x, y: y0, w: wz.w, h: lh * lines.length })
      const pz: Box = land ? { x: W * 0.6, y: midZ.y, w: W * 0.4 - M, h: midZ.h } : { x: M, y: wz.y + wz.h + S * 0.02, w: W - M * 2, h: midZ.y + midZ.h - (wz.y + wz.h + S * 0.02) }
      const fw = Math.min(W * (land ? 0.1 : 0.17), (pz.h * 0.42 * face0.w) / Math.max(1, face0.h)) * pscale
      const hatH = fw * 1.25
      const pl = land ? placeAt(fw, pz.x + pz.w / 2, pz.y + Math.min(pz.h * 0.42, hatH * 0.95)) : mixPl([fw, pz.x + pz.w / 2, pz.y + Math.min(pz.h * 0.42, hatH * 0.95)])
      drawPerson(g, pl, pz, page, ink, clamp01((lt - 0.15) / 0.4), 'circle')
      const f = pl.face
      // 卡片那块：大字下面 ~ 小人头顶上面（横屏 = 左栏大字下面）
      const cs = land ? cardSlot(idx, y0 + lh * lines.length + S * 0.03, wz.x, wz.w, wz.y + wz.h) : cardSlot(idx, y0 + lh * lines.length + S * 0.03)
      if (cs) avoid.push(cs)
      if (boolParam(v, 'hat', true)) {
        // 竖屏弹卡片时帽子缩没（不然戳进卡片）
        const k = easeBack(clamp01((lt - 0.35) / 0.4)) * (land ? 1 : 1 - ce)
        if (k > 0) drawHat(g, f.x + f.w * 0.55, f.y - f.h * 0.42, f.w * 0.62 * k, 0.22, ink, page, bs, S)
      }
      avoid.push(...bodyOf(pl, pz).map((b) => grow(b, S * 0.02)), { x: f.x, y: f.y - f.h * 0.42 - fw, w: f.w, h: fw })
      const nd = Math.round(clamp01(wnum(v, 'doodle', 0.7)) * 3)
      for (const d of placeDoodles(avoid, pz, nd, 9 + idx * 7)) {
        const k = easeBack(clamp01((lt - 0.5) / 0.4))
        if (k > 0) drawDoodle(g, { ...d, r: d.r * k }, ink, page, bs, t)
      }
    }

    // 底部轮播小圆点
    if (boolParam(v, 'dots', true)) {
      const n = Math.min(6, Math.max(3, shots.length))
      const r = Math.max(2, S * 0.0085)
      const y = H - M * 0.42
      for (let i = 0; i < n; i += 1) {
        g.beginPath()
        g.arc(W / 2 + (i - (n - 1) / 2) * r * 3.4, y, r, 0, Math.PI * 2)
        g.fillStyle = ink
        g.globalAlpha = i === idx % n ? 1 : 0.35
        g.fill()
      }
      g.globalAlpha = 1
    }

    // 印刷颗粒
    const gr = clamp01(wnum(v, 'grain', 0.35))
    const tile = gr > 0.01 ? grainTile() : null
    if (tile) {
      const pat = g.createPattern(tile, 'repeat')
      if (pat) {
        g.globalCompositeOperation = 'multiply'
        g.globalAlpha = gr
        g.fillStyle = pat
        g.fillRect(0, 0, W, H)
      }
    }
    g.restore()
  }

  /** 换页那一下墨团从哪里涨开：素材页 = 素材框中心，重点词页 = 上半页中间，主页 = 脸 */
  const originOf = (idx: number): [number, number] => {
    const sh = shots[idx]
    if (sh.kind === 'mat') return land ? [midZ.x + midZ.w * 0.31, midZ.y + midZ.h / 2] : [W / 2, midZ.y + midZ.h * 0.37]
    if (sh.kind === 'word') return land ? [W * 0.3, H * 0.4] : [W / 2, H * 0.24]
    return [W / 2, midZ.y + midZ.h * 0.3]
  }

  shotB = canvasOf(shotB, W, H)
  const gb = shotB.getContext('2d', { willReadFrequently: true })
  if (!gb) return
  withPaintObjects(gb,v,surface=>drawShot(surface,si),item.time??0)
  const k = clamp01((t - shots[si].t) / wipe)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  if (k < 1) {
    // 下面垫上一页（片头垫原画），墨团从这一页的主角身上涨满整屏
    if (si > 0) {
      shotA = canvasOf(shotA, W, H)
      const ga = shotA.getContext('2d', { willReadFrequently: true })
      if (ga) {
        drawShot(ga, si - 1)
        ctx.drawImage(shotA, 0, 0)
      }
    } else {
      if (orig) ctx.drawImage(orig.img, box.x, box.y, box.w, box.h)
      ctx.drawImage(snap, 0, 0)
    }
    const [ox, oy] = originOf(si)
    const far = Math.max(Math.hypot(ox, oy), Math.hypot(W - ox, oy), Math.hypot(ox, H - oy), Math.hypot(W - ox, H - oy)) * 1.18
    const r = far * easeInOut(k)
    if (r > 1) {
      ctx.save()
      blobPath(ctx, ox, oy, r, r, 77 + si * 5, 0.12, 48)
      ctx.clip()
      ctx.drawImage(shotB, 0, 0)
      ctx.restore()
    }
  } else ctx.drawImage(shotB, 0, 0)
  ctx.restore()
}

export const EB3DUO_PAINTERS: Record<string, Eb3Painter> = {
  'fx-eb3-duotone': withCards(paintDuo, { paper: '#111111', fg: '#ffffff', accent: '#ff4fa3', radius: 0 }, 'words')
}

/** 效果面板缩略图：柠檬黄底、砖红大字、一个笑脸 */
export function paintEb3DuoThumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!EB3DUO_IDS.has(id)) return false
  const W = width
  const H = height
  const S = Math.min(W, H)
  const { light, dark } = THEMES.lemon
  ctx.save()
  ctx.fillStyle = light
  ctx.fillRect(0, 0, W, H)
  const { fs } = fitLine(ctx, 'DUO', 'fraunces', W * 0.8, H * 0.26)
  inkText(ctx, 'DUO', 'fraunces', fs, W / 2, H * 0.24, dark)
  drawDoodle(ctx, { kind: 'smile', x: W / 2, y: H * 0.64, r: S * 0.22, seed: 3 }, dark, light, 0, 0)
  ctx.restore()
  return true
}
