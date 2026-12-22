/**
 * 视频效果「多层版式」：第二十八种剪辑风格「信封」（fx-eb3-envelope）。
 *
 * 照一张「手里拿着牛皮纸信封、信从信封里抽出来」的海报提炼：
 * - 背景是一层渐变（两色斜向 + 一团柔光），信封放在背景上，下面有一圈软阴影，整只信封像拿在手里一样轻轻晃；
 * - 下半部分是牛皮纸信封的前片（口沿是一条往下凹的弧，两侧有折缝）：第一行是字幕（油墨印在牛皮纸上，带一点磨损），
 *   字幕下面是带遮罩（票根 / 圆角 / 拱门）的主画面，像印在信封上一样（压一层牛皮纸纹理）；
 * - 信封里露出的第一张信是标题信（白纸，左边色块字标 + 竖线 + 两行标题，像参考图的 STUDIO / TANZANIA）；
 * - 素材 / MG / 关键词 / 重点句都是标题信后面的信：讲到它时从信封里往上弹出来（带回弹、歪一点），停着展示，
 *   下一张出来时往下收回信封；挨得很近的几张素材并成一张「九宫格」信（参考图上那张印满效果图的信纸）。
 * - 主画面、素材都像纹理一样印在纸上：压纸纹、轻微去饱和、白边。
 *
 * 眉头注释不 import 引擎（技能索引自检会把引擎换成桩），元件表照本文件写，改元件时一起改。
 */

import { withCards } from './fxEb3Cards'
import { trySubFx } from './fxEb3Subs'
import { boolParam, numParam as wnum, strParam as wstr, type MotionValues } from './motionParams'
import { effectFont } from './effectFonts'
import { easeBack, easeInOut, easeOut, type Eb3EffectDef, type Eb3Painter } from './fxEb3'
import { B, C, I, R, Sel, T, clamp, clamp01, faceRect, frameOf, hash, pictOf, sec, timeOf, type Box, type Ctx, type FxItem, type Pict } from './fxWgKit'
import { rand } from './fxEb3c'

const SLOTS = 6
const slotKey = (k: number): string => (k ? `img${k + 1}` : 'img')

export const EB3ENV_EFFECT_ASSETS: Eb3EffectDef[] = [
  {
    id: 'fx-eb3-envelope',
    name: '信封（整片：渐变背景上一只牛皮纸信封，下半是信封前片（第一行字幕 + 带遮罩的主画面，印在牛皮纸上），信封里露出标题信，素材 / MG / 关键词 / 重点句从标题信后面往上弹出。加在口播片段上）',
    category: 'eb3',
    durationFrames: 300,
    params: [
      T('title', '标题信上的两行标题（| 分行）', 'STUDIO|DIARY'),
      T('badge', '标题信左边的色块字标（1–3 个字）', 'KB'),
      T(
        'cards',
        '信（「秒 内容」用 | 分隔；内容：@ / @2 = 素材信，@1+2+3 = 几张素材拼成一张九宫格信，#文字 = 重点句信（/ 换行），其他文字 = 关键词信。没写 @ 时素材按起点自动出信，挨得近的并成九宫格）',
        ''
      ),
      Sel('mask', '信封上主画面的遮罩', 'look', 'ticket', [
        ['ticket', '票根（两侧半圆缺口 + 外面一圈墨线框）'],
        ['round', '圆角矩形'],
        ['arch', '拱门'],
        ['circle', '圆']
      ]),
      C('bg1', '背景渐变色 1', '#14935f'),
      C('bg2', '背景渐变色 2', '#c9f0dc'),
      C('kraft', '信封牛皮纸色', '#c9a77c'),
      C('letter', '信纸色', '#f7f6f2'),
      C('ink', '油墨色（字幕、关键词、框）', '#2a2622'),
      C('accent', '强调色（字标、关键词下划线）', '#1f8a86'),
      Sel('font', '关键词 / 字幕字体', 'look', 'anton', [
        ['anton', '窄高粗体（像信封上的印刷字）'],
        ['heavy', '中文粗黑'],
        ['bebas', '窄体'],
        ['poppins', '圆粗体']
      ]),
      R('wear', '油墨磨损', 'look', 0, 1, 0.01, 0.45),
      R('paper', '纸纹多重（主画面 / 素材印在纸上的程度）', 'look', 0, 1, 0.01, 0.55),
      R('sway', '信封晃动', 'look', 0, 2, 0.01, 1),
      R('subSize', '字幕字号（占短边）', 'look', 0.03, 0.09, 0.001, 0.06),
      B('subs', '字幕印在信封第一行（收时间线上的字幕）', 'look', true),
      ...Array.from({ length: SLOTS }, (_, i) => I(slotKey(i), `素材 ${i + 1}（印在弹出来的信上，按素材起点）`)),
      sec(R('hold', '一张信最多停多久（下一张更早就换）', 'anim', 0.8, 10, 0.01, 2.6)),
      sec(R('inSec', '开场：信封从下面升上来', 'anim', 0, 2, 0.01, 0.8))
    ]
  }
]

export const EB3ENV_IDS: ReadonlySet<string> = new Set(EB3ENV_EFFECT_ASSETS.map((item) => item.id))

type Tools = { values: (i: FxItem) => MotionValues; snapshot: (s: string, w: HTMLCanvasElement) => HTMLCanvasElement | null; image: (p: string) => CanvasImageSource | null }

// ── 信（弹出来的那几张） ─────────────────────────────────────────────

type Card = { t: number; end: number; kind: 'mat'; mats: number[] } | { t: number; end: number; kind: 'word'; text: string } | { t: number; end: number; kind: 'quote'; text: string }

function cardsOf(v: MotionValues, dur: number, hold: number, slotsOn: boolean[]): Card[] {
  const out: Card[] = []
  const raw = wstr(v, 'cards', '')
  let anyMat = false
  for (const part of raw.split('|')) {
    const m = part.trim().match(/^(\d+(?:\.\d+)?)\s+(.+)$/)
    if (!m) continue
    const t = parseFloat(m[1])
    const body = m[2].trim()
    if (/^@[\d+\s]*$/.test(body)) {
      anyMat = true
      const ns = body.slice(1).split('+').map((s) => parseInt(s, 10)).filter((n) => Number.isFinite(n))
      out.push({ t, end: 0, kind: 'mat', mats: ns.length ? ns.map((n) => clamp(n - 1, 0, SLOTS - 1)) : [-1] })
    } else if (body.startsWith('#') || body.startsWith('＃')) out.push({ t, end: 0, kind: 'quote', text: body.slice(1).trim() })
    else out.push({ t, end: 0, kind: 'word', text: body })
  }
  const matAt = wstr(v, '__materialAt', '').split(',').map((s) => (s.trim() ? parseFloat(s) : Number.NaN))
  const order = Array.from({ length: SLOTS }, (_, k) => k)
    .filter((k) => slotsOn[k] && Number.isFinite(matAt[k]))
    .sort((a, b) => matAt[a] - matAt[b])
  // 「@N」= 按出现先后的第 N 张素材（不是轨道顺序）；没有起点的素材位排在后面
  const byTime = [...order, ...Array.from({ length: SLOTS }, (_, k) => k).filter((k) => slotsOn[k] && !order.includes(k))]
  for (const cd of out) if (cd.kind === 'mat') cd.mats = cd.mats.map((n) => (n < 0 ? n : (byTime[n] ?? n)))
  if (!anyMat) {
    // 按素材起点自动出信：起点挨着（0.35 秒内）的几张并成一张九宫格信
    let grp: number[] = []
    let gt = 0
    const flush = (): void => {
      if (grp.length) out.push({ t: Math.max(0, gt), end: 0, kind: 'mat', mats: grp })
      grp = []
    }
    for (const k of order) {
      if (grp.length && matAt[k] - gt > 0.35) flush()
      if (!grp.length) gt = matAt[k]
      grp.push(k)
    }
    flush()
  } else {
    // 「@」不带序号：按素材起点的先后轮
    let next = 0
    for (const cd of out) if (cd.kind === 'mat' && cd.mats[0] === -1) cd.mats = [order[next++ % Math.max(1, order.length)] ?? 0]
  }
  out.sort((a, b) => a.t - b.t)
  out.forEach((cd, i) => (cd.end = Math.min(cd.t + hold, out[i + 1]?.t ?? Infinity, dur + 1)))
  return out
}

// ── 纸纹 ──────────────────────────────────────────────────────────────

const texCache = new Map<string, HTMLCanvasElement>()
/** 纸纹（灰度，乘到颜色上）：细颗粒 + 横竖的纤维；kraft = 牛皮纸（纤维更明显、带斑） */
function paperTex(kind: 'kraft' | 'white'): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null
  const hit = texCache.get(kind)
  if (hit) return hit
  const N = 384
  const cv = document.createElement('canvas')
  cv.width = N
  cv.height = N
  const g = cv.getContext('2d')
  if (!g) return null
  const img = g.createImageData(N, N)
  const r = rand(kind === 'kraft' ? 31 : 17)
  const amp = kind === 'kraft' ? 46 : 18
  for (let i = 0; i < N * N; i += 1) {
    const v = 255 - r() * amp
    img.data[i * 4] = v
    img.data[i * 4 + 1] = v
    img.data[i * 4 + 2] = v
    img.data[i * 4 + 3] = 255
  }
  g.putImageData(img, 0, 0)
  // 纤维：很多根短的浅 / 深细线
  const fibers = kind === 'kraft' ? 900 : 260
  for (let i = 0; i < fibers; i += 1) {
    const x = r() * N
    const y = r() * N
    const a = r() * Math.PI
    const len = 4 + r() * (kind === 'kraft' ? 22 : 12)
    g.strokeStyle = r() > 0.5 ? `rgba(255,255,255,${0.25 + r() * 0.3})` : `rgba(70,50,30,${0.06 + r() * (kind === 'kraft' ? 0.14 : 0.05)})`
    g.lineWidth = 0.6 + r() * 0.8
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len)
    g.stroke()
  }
  if (kind === 'kraft') {
    // 几团淡淡的斑
    for (let i = 0; i < 14; i += 1) {
      const x = r() * N
      const y = r() * N
      const rr = 20 + r() * 60
      const gr = g.createRadialGradient(x, y, 0, x, y, rr)
      gr.addColorStop(0, `rgba(90,60,30,${0.05 + r() * 0.06})`)
      gr.addColorStop(1, 'rgba(90,60,30,0)')
      g.fillStyle = gr
      g.fillRect(x - rr, y - rr, rr * 2, rr * 2)
    }
  }
  texCache.set(kind, cv)
  return cv
}

/** 油墨磨损：透明底上一层随机小斑点（destination-out 用） */
let wearCv: HTMLCanvasElement | null = null
function wearTex(): HTMLCanvasElement | null {
  if (wearCv || typeof document === 'undefined') return wearCv
  const N = 256
  const cv = document.createElement('canvas')
  cv.width = N
  cv.height = N
  const g = cv.getContext('2d')
  if (!g) return null
  const r = rand(53)
  for (let i = 0; i < 1400; i += 1) {
    g.fillStyle = `rgba(0,0,0,${0.3 + r() * 0.7})`
    const s = 0.6 + r() * 2.4
    g.beginPath()
    g.arc(r() * N, r() * N, s, 0, Math.PI * 2)
    g.fill()
  }
  wearCv = cv
  return cv
}

/** 在 path 范围里乘一层纸纹（k = 浓淡） */
function multiplyTex(ctx: Ctx, tex: HTMLCanvasElement | null, clip: Path2D | null, area: Box, k: number, scale: number): void {
  if (!tex || k <= 0) return
  const pat = ctx.createPattern(tex, 'repeat')
  if (!pat) return
  ctx.save()
  if (clip) ctx.clip(clip)
  ctx.globalCompositeOperation = 'multiply'
  ctx.globalAlpha *= k
  pat.setTransform(new DOMMatrix().scale(scale, scale))
  ctx.fillStyle = pat
  ctx.fillRect(area.x, area.y, area.w, area.h)
  ctx.restore()
}

// ── 素材最后一帧（视频片段不在播时顶上） ─────────────────────────────

const frameCache = new Map<string, { cv: HTMLCanvasElement; t: number }>()
function remember(path: string, p: Pict, t: number): void {
  if (typeof document === 'undefined' || !path) return
  const hit = frameCache.get(path)
  if (hit && Math.abs(hit.t - t) < 0.2) return
  if (!hit && frameCache.size > 24) frameCache.clear()
  const s = Math.min(1, 720 / Math.max(p.iw, p.ih))
  const cv = hit?.cv ?? document.createElement('canvas')
  cv.width = Math.max(2, Math.round(p.iw * s))
  cv.height = Math.max(2, Math.round(p.ih * s))
  cv.getContext('2d')?.drawImage(p.img, 0, 0, cv.width, cv.height)
  frameCache.set(path, { cv, t })
}

// ── 小件 ──────────────────────────────────────────────────────────────

const lerp = (a: number, b: number, k: number): number => a + (b - a) * k
const hasCjk = (s: string): boolean => /[\u3400-\u9fff\uac00-\ud7af\uff00-\uffef]/.test(s)
const fontOf = (key: string, s: string, px: number): string => effectFont(hasCjk(s) && key !== 'heavy' ? 'heavy' : key, px)

function rr(x: number, y: number, w: number, h: number, r: number): Path2D {
  const p = new Path2D()
  const q = Math.max(0, Math.min(r, w / 2, h / 2))
  p.moveTo(x + q, y)
  p.arcTo(x + w, y, x + w, y + h, q)
  p.arcTo(x + w, y + h, x, y + h, q)
  p.arcTo(x, y + h, x, y, q)
  p.arcTo(x, y, x + w, y, q)
  p.closePath()
  return p
}

/** 主画面遮罩的形状 */
function maskPath(kind: string, b: Box): Path2D {
  if (kind === 'circle') {
    const p = new Path2D()
    p.arc(b.x + b.w / 2, b.y + b.h / 2, Math.min(b.w, b.h) / 2, 0, Math.PI * 2)
    return p
  }
  if (kind === 'arch') {
    const p = new Path2D()
    const r = b.w / 2
    p.moveTo(b.x, b.y + b.h)
    p.lineTo(b.x, b.y + Math.min(r, b.h * 0.6))
    p.arc(b.x + r, b.y + Math.min(r, b.h * 0.6), r, Math.PI, 0)
    p.lineTo(b.x + b.w, b.y + b.h)
    p.closePath()
    return p
  }
  const rad = Math.min(b.w, b.h) * (kind === 'round' ? 0.08 : 0.06)
  if (kind !== 'ticket') return rr(b.x, b.y, b.w, b.h, rad)
  // 票根：圆角矩形，左右两边中间各挖一个半圆缺口
  const n = b.h * 0.12
  const p = new Path2D()
  const cy = b.y + b.h / 2
  p.moveTo(b.x + rad, b.y)
  p.lineTo(b.x + b.w - rad, b.y)
  p.arcTo(b.x + b.w, b.y, b.x + b.w, b.y + rad, rad)
  p.lineTo(b.x + b.w, cy - n)
  p.arc(b.x + b.w, cy, n, -Math.PI / 2, Math.PI / 2, true)
  p.lineTo(b.x + b.w, b.y + b.h - rad)
  p.arcTo(b.x + b.w, b.y + b.h, b.x + b.w - rad, b.y + b.h, rad)
  p.lineTo(b.x + rad, b.y + b.h)
  p.arcTo(b.x, b.y + b.h, b.x, b.y + b.h - rad, rad)
  p.lineTo(b.x, cy + n)
  p.arc(b.x, cy, n, Math.PI / 2, -Math.PI / 2, true)
  p.lineTo(b.x, b.y + rad)
  p.arcTo(b.x, b.y, b.x + rad, b.y, rad)
  p.closePath()
  return p
}

let inkCv: HTMLCanvasElement | null = null
/** 油墨字：先画到小画布上、按磨损挖掉一些斑点，再正片叠底到纸上（像印上去的） */
function inkText(ctx: Ctx, lines: string[], font: string, fs: number, color: string, cx: number, cy: number, align: CanvasTextAlign, wear: number, lh = 1.08): void {
  if (typeof document === 'undefined' || !lines.length) return
  ctx.save()
  ctx.font = font
  const w = Math.ceil(Math.max(...lines.map((l) => ctx.measureText(l).width)) + fs)
  const h = Math.ceil(fs * lh * lines.length + fs * 0.6)
  ctx.restore()
  inkCv ??= document.createElement('canvas')
  if (inkCv.width < w) inkCv.width = w
  if (inkCv.height < h) inkCv.height = h
  const g = inkCv.getContext('2d')
  if (!g) return
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.clearRect(0, 0, inkCv.width, inkCv.height)
  g.font = font
  g.fillStyle = color
  g.textBaseline = 'middle'
  g.textAlign = align
  const ax = align === 'left' ? fs * 0.5 : align === 'right' ? w - fs * 0.5 : w / 2
  lines.forEach((l, i) => g.fillText(l, ax, h / 2 + (i - (lines.length - 1) / 2) * fs * lh))
  const wt = wear > 0 ? wearTex() : null
  if (wt) {
    const pat = g.createPattern(wt, 'repeat')
    if (pat) {
      g.globalCompositeOperation = 'destination-out'
      g.globalAlpha = wear * 0.8
      pat.setTransform(new DOMMatrix().scale(Math.max(0.6, fs / 90)))
      g.fillStyle = pat
      g.fillRect(0, 0, w, h)
      g.globalCompositeOperation = 'source-over'
      g.globalAlpha = 1
    }
  }
  ctx.save()
  ctx.globalCompositeOperation = 'multiply'
  ctx.drawImage(inkCv, 0, 0, w, h, cx - ax, cy - h / 2, w, h)
  ctx.restore()
}

/** 一段字按宽折行（中文按字，英文按词），最多 maxLines 行 */
function wrap(ctx: Ctx, text: string, maxW: number, maxLines: number): string[] {
  const parts = text.split('/').map((s) => s.trim()).filter(Boolean)
  const out: string[] = []
  for (const part of parts) {
    const toks = hasCjk(part) ? Array.from(part) : part.split(/(\s+)/)
    let cur = ''
    for (const tk of toks) {
      if (cur && ctx.measureText(cur + tk).width > maxW) {
        out.push(cur.trim())
        cur = tk.trim() ? tk : ''
      } else cur += tk
    }
    if (cur.trim()) out.push(cur.trim())
  }
  return out.slice(0, maxLines)
}

/** 印在纸上的画面：cover 进 b，轻微去饱和、压一点对比，像印刷品 */
function printPict(ctx: Ctx, p: Pict, b: Box, fx = 0.5, fy = 0.5): void {
  const s = Math.max(b.w / p.iw, b.h / p.ih)
  const dw = p.iw * s
  const dh = p.ih * s
  const dx = clamp(b.x + b.w / 2 - fx * dw, b.x + b.w - dw, b.x)
  const dy = clamp(b.y + b.h / 2 - fy * dh, b.y + b.h - dh, b.y)
  ctx.save()
  ctx.beginPath()
  ctx.rect(b.x, b.y, b.w, b.h)
  ctx.clip()
  ctx.filter = 'saturate(0.88) contrast(0.94) brightness(1.02)'
  ctx.drawImage(p.img, dx, dy, dw, dh)
  ctx.restore()
}

// ── fx-eb3-envelope ──────────────────────────────────────────────────

function paintEnvelope(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Tools): void {
  const { W, H, S } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(0.5, item.duration ?? 5)
  const snap = tools.snapshot('eb3-envelope', work)
  if (!snap || typeof document === 'undefined') return
  const face = faceRect(item, box, null)
  const ink = wstr(v, 'ink', '#2a2622')
  const accent = wstr(v, 'accent', '#1f8a86')
  const kraft = wstr(v, 'kraft', '#c9a77c')
  const letterC = wstr(v, 'letter', '#f7f6f2')
  const fontKey = wstr(v, 'font', 'anton')
  const wear = clamp01(wnum(v, 'wear', 0.45))
  const paperK = clamp01(wnum(v, 'paper', 0.55))
  const hold = clamp(wnum(v, 'hold', 2.6), 0.5, 20)
  const inSec = clamp(wnum(v, 'inSec', 0.8), 0, 4)
  const swayK = clamp(wnum(v, 'sway', 1), 0, 3)
  const slotsOn = Array.from({ length: SLOTS }, (_, k) => !!wstr(v, slotKey(k), '').trim())
  // 素材：在播的取这一帧（顺手存一份），视频片段已经结束 / 还没解出画面时用存下来的那帧（信收回去的那 0.4 秒不留空格）
  const pictAt = (k: number): Pict | null => {
    if (k < 0) return null
    const path = wstr(v, slotKey(k), '')
    const live = pictOf(tools.image(path) ?? null)
    if (live) {
      remember(path, live, t)
      return live
    }
    const hit = frameCache.get(path)
    return hit ? { img: hit.cv, iw: hit.cv.width, ih: hit.cv.height } : null
  }
  const cards = cardsOf(v, dur, hold, slotsOn)
  const kraftTex = paperTex('kraft')
  const whiteTex = paperTex('white')
  const texScale = S / 900

  // ── 版面：信封宽 envW，前片口沿在 mouthY，信封底在 botY ──
  // 横屏：信封按高度算会只剩画面三分之一宽，人像窗是一条细缝；改成按宽铺到约 0.6 宽，口沿上移一点，
  // 让下面的人像窗和上面弹出来的信都更大（信的展示区本来就是横的，正好放横图 / 卡片）
  const land = W > H * 1.2
  const envW = land ? Math.min(W * 0.7, H * 1.05) : Math.min(W * 0.88, H * 0.62)
  const ex = (W - envW) / 2
  const mouthY = land ? H * 0.44 : H * 0.5
  const botY = H * 0.955
  const backTop = mouthY - H * 0.035
  const letterW = envW * 0.9
  const lx = (W - letterW) / 2
  const titlePeek = land ? H * 0.075 : H * 0.085
  const titleTop = mouthY - titlePeek
  // 弹出来的信：顶边停在 cardTop，展示区到标题信顶边为止
  const cardTop = land ? H * 0.04 : H * 0.055

  // 开场：整只信封从下面升上来；平时像拿在手里一样轻轻晃
  const inK = inSec > 0 ? easeOut(t / inSec) : 1
  const rise = (1 - inK) * H * 0.6
  const rot = (Math.sin(t * 0.8) * 0.006 + Math.sin(t * 1.9 + 1) * 0.002) * swayK
  const bob = Math.sin(t * 1.15) * S * 0.004 * swayK

  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1

  // ① 背景：斜向渐变 + 右上一团柔光 + 四角压暗
  {
    const g = ctx.createLinearGradient(0, H, W, 0)
    g.addColorStop(0, wstr(v, 'bg1', '#14935f'))
    g.addColorStop(1, wstr(v, 'bg2', '#c9f0dc'))
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, H)
    const r = ctx.createRadialGradient(W * 0.8, H * 0.15, 0, W * 0.8, H * 0.15, Math.max(W, H) * 0.7)
    r.addColorStop(0, 'rgba(255,255,255,0.35)')
    r.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = r
    ctx.fillRect(0, 0, W, H)
    const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.hypot(W, H) * 0.6)
    vg.addColorStop(0, 'rgba(0,0,0,0)')
    vg.addColorStop(1, 'rgba(0,0,0,0.22)')
    ctx.fillStyle = vg
    ctx.fillRect(0, 0, W, H)
  }

  // 整只信封（含信）一起晃：绕信封底中点转
  ctx.translate(W / 2, botY + rise + bob)
  ctx.rotate(rot)
  ctx.translate(-W / 2, -botY)

  // 前片的形状：口沿是往下凹的弧
  const dip = H * 0.03
  const front = new Path2D()
  const cr = envW * 0.025
  front.moveTo(ex, mouthY)
  front.quadraticCurveTo(W / 2, mouthY + dip * 2, ex + envW, mouthY)
  front.lineTo(ex + envW, botY - cr)
  front.arcTo(ex + envW, botY, ex + envW - cr, botY, cr)
  front.lineTo(ex + cr, botY)
  front.arcTo(ex, botY, ex, botY - cr, cr)
  front.closePath()
  const backP = rr(ex, backTop, envW, botY - backTop, cr)

  // ② 信封在背景上的阴影 + 后片（深一点的牛皮纸）
  ctx.save()
  ctx.shadowColor = 'rgba(0,0,0,0.38)'
  ctx.shadowBlur = S * 0.07
  ctx.shadowOffsetY = S * 0.03
  ctx.shadowOffsetX = S * 0.01
  ctx.fillStyle = kraft
  ctx.fill(backP)
  ctx.restore()
  ctx.save()
  ctx.fillStyle = 'rgba(60,40,20,0.22)'
  ctx.fill(backP)
  ctx.restore()
  multiplyTex(ctx, kraftTex, backP, { x: ex, y: backTop, w: envW, h: botY - backTop }, 0.9, texScale)

  // ③ 弹出来的信（标题信后面）：当前那张往上弹，上一张往下收
  const sheet = (top: number, tilt: number, dx: number, paint: (content: Box) => void): void => {
    const h = botY - top
    ctx.save()
    ctx.translate(W / 2 + dx, mouthY)
    ctx.rotate(tilt)
    ctx.translate(-W / 2, -mouthY)
    const p = rr(lx, top, letterW, h, S * 0.008)
    ctx.save()
    ctx.shadowColor = 'rgba(40,30,20,0.25)'
    ctx.shadowBlur = S * 0.02
    ctx.shadowOffsetY = -S * 0.004
    ctx.fillStyle = letterC
    ctx.fill(p)
    ctx.restore()
    const pad = letterW * 0.05
    // 展示区大小按弹到顶时算（弹的过程中内容不跟着缩，下半截先藏在标题信 / 信封后面）
    const content: Box = { x: lx + pad, y: top + pad, w: letterW - pad * 2, h: titleTop - H * 0.012 - cardTop - pad * 1.4 }
    if (content.h > 4) {
      ctx.save()
      ctx.clip(p)
      paint(content)
      ctx.restore()
    }
    multiplyTex(ctx, whiteTex, p, { x: lx, y: top, w: letterW, h }, 0.9, texScale)
    ctx.restore()
  }
  const paintCard = (cd: Card, b: Box): void => {
    if (cd.kind === 'mat') {
      const ps = cd.mats.map(pictAt)
      const n = ps.length
      const cols = n <= 1 ? 1 : n <= 2 ? 2 : n <= 4 ? 2 : 3
      const rows = Math.ceil(n / cols)
      const gp = S * 0.012
      const cw = (b.w - gp * (cols - 1)) / cols
      const ch = (b.h - gp * (rows - 1)) / rows
      ps.forEach((p, i) => {
        const c = { x: b.x + (i % cols) * (cw + gp), y: b.y + Math.floor(i / cols) * (ch + gp), w: cw, h: ch }
        ctx.fillStyle = '#d8d4cc'
        ctx.fillRect(c.x, c.y, c.w, c.h)
        if (p) printPict(ctx, p, c)
      })
      // 素材印在纸上：再压一层白纸纹
      multiplyTex(ctx, whiteTex, null, b, paperK, texScale)
      return
    }
    if (cd.kind === 'word') {
      let fs = Math.min(b.h * 0.42, S * 0.2)
      ctx.font = fontOf(fontKey, cd.text, fs)
      const lines = wrap(ctx, cd.text, b.w * 0.9, 2)
      const tw = Math.max(...lines.map((l) => ctx.measureText(l).width))
      if (tw > b.w * 0.9) fs *= (b.w * 0.9) / tw
      if (fs * lines.length * 1.05 > b.h * 0.8) fs = (b.h * 0.8) / (lines.length * 1.05)
      const font = fontOf(fontKey, cd.text, fs)
      inkText(ctx, lines, font, fs, ink, b.x + b.w / 2, b.y + b.h * 0.46, 'center', wear * 0.8)
      // 强调色的一笔下划线
      ctx.save()
      ctx.font = font
      const uw = Math.min(b.w * 0.8, Math.max(...lines.map((l) => ctx.measureText(l).width)))
      ctx.globalCompositeOperation = 'multiply'
      ctx.fillStyle = accent
      const uy = b.y + b.h * 0.46 + (fs * 1.05 * lines.length) / 2 + fs * 0.08
      ctx.fillRect(b.x + (b.w - uw) / 2, uy, uw, Math.max(2, fs * 0.09))
      ctx.restore()
      return
    }
    // 重点句：左上一个大引号，下面左对齐几行
    const fs0 = Math.min(b.h * 0.2, S * 0.08)
    let fs = fs0
    let lines: string[] = []
    for (let it = 0; it < 6; it += 1) {
      ctx.font = fontOf(fontKey === 'anton' ? 'heavy' : fontKey, cd.text, fs)
      lines = wrap(ctx, cd.text, b.w * 0.86, 4)
      if (lines.length * fs * 1.2 <= b.h * 0.72) break
      fs *= 0.88
    }
    inkText(ctx, ['“'], effectFont('anton', fs * 2.2), fs * 2.2, accent, b.x + fs * 0.6, b.y + fs * 0.9, 'left', 0)
    inkText(ctx, lines, fontOf(fontKey === 'anton' ? 'heavy' : fontKey, cd.text, fs), fs, ink, b.x + b.w * 0.07, b.y + b.h * 0.58, 'left', wear * 0.5, 1.2)
  }
  // 现在在场的：最近一张（还在停）+ 正在收回去的上一张
  let curI = -1
  for (let i = 0; i < cards.length; i += 1) if (cards[i].t <= t) curI = i
  const upOf = (cd: Card): number => {
    const kIn = clamp(easeBack(clamp01((t - cd.t) / 0.5), 1.3), 0, 1.08)
    const kOut = easeInOut(clamp01((t - cd.end) / 0.38))
    return kIn * (1 - kOut)
  }
  const hidden = mouthY + H * 0.02
  const drawCard = (i: number): void => {
    const cd = cards[i]
    const up = upOf(cd)
    if (up <= 0.001) return
    const top = lerp(hidden, cardTop, up)
    const tilt = (hash(i * 7.7 + 1.3) - 0.5) * 0.05 * (0.4 + 0.6 * up)
    const dx = (hash(i * 3.1 + 0.7) - 0.5) * envW * 0.04
    sheet(top, tilt, dx, (b) => paintCard(cd, b))
  }
  if (curI > 0) drawCard(curI - 1)
  if (curI >= 0) drawCard(curI)
  // 信息卡（withCards）：和素材一样当一张空白信从信封里弹出来（压在正在展示的信前面），卡片放进这张信的展示区，不压主画面里的脸
  const cardK = clamp01(wnum(v, '__cardK', 0))
  if (cardK > 0) {
    const up = easeOut(cardK)
    sheet(lerp(hidden, cardTop, up), 0.012 * up, 0, () => undefined)
    const pad = letterW * 0.05
    v.__cardSlot = `${lx + pad},${cardTop + pad},${letterW - pad * 2},${titleTop - H * 0.012 - cardTop - pad * 1.4}`
  }

  // ④ 标题信：露出一截，左边色块字标 + 竖线 + 两行标题（开场时从信封里冒出来）
  {
    const tk = easeBack(clamp01((t - inSec * 0.6) / 0.5), 1.4)
    const top = lerp(mouthY + H * 0.02, titleTop, tk)
    const p = rr(lx, top, letterW, botY - top, S * 0.008)
    ctx.save()
    ctx.shadowColor = 'rgba(40,30,20,0.28)'
    ctx.shadowBlur = S * 0.025
    ctx.shadowOffsetY = -S * 0.006
    ctx.fillStyle = letterC
    ctx.fill(p)
    ctx.restore()
    // 字标 + 标题：放在露出那一截里（口沿凹下去，中间露得多）
    const band: Box = { x: lx, y: top + titlePeek * 0.1, w: letterW, h: titlePeek * 0.8 + dip * 0.6 }
    const badge = wstr(v, 'badge', 'KB').slice(0, 3)
    const rows = wstr(v, 'title', 'STUDIO|DIARY').split('|').map((s) => s.trim()).filter(Boolean).slice(0, 2)
    const fsT = band.h * (rows.length > 1 ? 0.3 : 0.48)
    const fsB = band.h * 0.62
    ctx.save()
    ctx.clip(p)
    ctx.font = effectFont('poppins', fsB)
    const bw = ctx.measureText(badge).width
    ctx.font = fontOf('poppins', rows.join(''), fsT)
    const tw = Math.max(...rows.map((r) => ctx.measureText(r).width), 1)
    const gap = fsT * 0.8
    const total = bw + gap * 2 + tw
    const x0 = W / 2 - total / 2
    const cy = band.y + band.h / 2
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'left'
    ctx.font = effectFont('poppins', fsB)
    ctx.fillStyle = accent
    ctx.fillText(badge, x0, cy)
    ctx.fillStyle = ink
    ctx.fillRect(x0 + bw + gap * 0.9, cy - band.h * 0.32, Math.max(1, S * 0.0025), band.h * 0.64)
    ctx.font = fontOf('poppins', rows.join(''), fsT)
    rows.forEach((r, i) => ctx.fillText(r, x0 + bw + gap * 2, cy + (i - (rows.length - 1) / 2) * fsT * 1.08))
    ctx.restore()
    multiplyTex(ctx, whiteTex, p, { x: lx, y: top, w: letterW, h: botY - top }, 0.9, texScale)
  }

  // ⑤ 信封前片：牛皮纸 + 折缝 + 第一行字幕 + 带遮罩的主画面（印在纸上）
  ctx.save()
  ctx.shadowColor = 'rgba(40,25,10,0.3)'
  ctx.shadowBlur = S * 0.02
  ctx.shadowOffsetY = -S * 0.004
  ctx.fillStyle = kraft
  ctx.fill(front)
  ctx.restore()
  ctx.save()
  ctx.clip(front)
  // 口沿下面一道浅浅的阴影 + 两侧折缝
  const lip = ctx.createLinearGradient(0, mouthY, 0, mouthY + H * 0.05)
  lip.addColorStop(0, 'rgba(255,240,220,0.35)')
  lip.addColorStop(1, 'rgba(255,240,220,0)')
  ctx.fillStyle = lip
  ctx.fillRect(ex, mouthY, envW, H * 0.06)
  ctx.strokeStyle = 'rgba(80,55,30,0.18)'
  ctx.lineWidth = Math.max(1, S * 0.002)
  ctx.beginPath()
  ctx.moveTo(ex, botY)
  ctx.lineTo(ex + envW * 0.5, botY - (botY - mouthY) * 0.42)
  ctx.lineTo(ex + envW, botY)
  ctx.stroke()
  ctx.restore()

  // 字幕：第一行，油墨印在牛皮纸上
  const sub = boolParam(v, 'subs', true) ? wstr(v, '__sub', '').replace(/\*\*/g, '').trim() : ''
  const subY = mouthY + dip + H * 0.06
  // 选了别的字幕动画：照它画在第一行那一条（以 subY 为中线、上下各 0.05H，不压下面的主画面），油墨色字、强调色重点
  const subFs = clamp(wnum(v, 'subSize', 0.06), 0.02, 0.1) * S
  const fxDone = trySubFx(ctx, v, { x: W / 2 - envW * 0.43, y: subY - H * 0.05, w: envW * 0.86, h: H * 0.1 }, { fg: ink, hl: accent, family: fontKey === 'anton' ? 'anton' : 'sans', weight: fontKey === 'anton' ? 400 : undefined, size: Math.min(subFs, H * (land ? 0.05 : 0.034)) })
  if (!fxDone && sub) {
    const subT = Math.max(0, wnum(v, '__subT', 0))
    const subD = Math.max(0.2, wnum(v, '__subD', 2))
    const kIn = easeOut(subT / 0.25)
    const kOut = clamp01((subT - (subD - 0.12)) / 0.12)
    let fs = clamp(wnum(v, 'subSize', 0.06), 0.02, 0.1) * S
    ctx.font = fontOf(fontKey, sub, fs)
    const tw = ctx.measureText(sub).width
    if (tw > envW * 0.86) fs *= (envW * 0.86) / tw
    ctx.save()
    ctx.globalAlpha = kIn * (1 - kOut)
    // 印章感：落下来时先大一点再压实
    const sc = 1 + (1 - kIn) * 0.12
    ctx.translate(W / 2, subY)
    ctx.scale(sc, sc)
    ctx.translate(-W / 2, -subY)
    inkText(ctx, [sub], fontOf(fontKey, sub, fs), fs, ink, W / 2, subY, 'center', wear)
    ctx.restore()
  }

  // 主画面：字幕下面，带遮罩，按脸取景；印在牛皮纸上（乘一层牛皮纸纹）
  {
    const mb: Box = { x: ex + envW * 0.08, y: subY + H * 0.05, w: envW * 0.84, h: botY - H * 0.035 - (subY + H * 0.05) }
    const kind = wstr(v, 'mask', 'ticket')
    const mp = maskPath(kind, mb)
    const mk = easeOut((t - inSec * 0.4) / 0.5)
    ctx.save()
    ctx.globalAlpha = mk
    ctx.clip(mp)
    ctx.fillStyle = '#3a3128'
    ctx.fillRect(mb.x, mb.y, mb.w, mb.h)
    const cover = Math.max(mb.w / box.w, mb.h / box.h)
    const s = Math.max(cover, (mb.h * 0.42) / Math.max(1, face.h))
    const hw = mb.w / s / 2
    const hh = mb.h / s / 2
    const cx = clamp(face.x + face.w / 2, box.x + hw, box.x + box.w - hw)
    const cy = clamp(face.y + face.h * 0.75, box.y + hh, box.y + box.h - hh)
    ctx.filter = 'saturate(0.9) contrast(0.95)'
    ctx.drawImage(snap, mb.x + mb.w / 2 - cx * s, mb.y + mb.h / 2 - cy * s, W * s, H * s)
    ctx.filter = 'none'
    ctx.restore()
    ctx.save()
    ctx.globalAlpha = mk
    // 印在牛皮纸上：牛皮纸色轻轻正片叠底 + 纸纹
    ctx.save()
    ctx.clip(mp)
    ctx.globalCompositeOperation = 'multiply'
    ctx.globalAlpha *= paperK * 0.35
    ctx.fillStyle = kraft
    ctx.fillRect(mb.x, mb.y, mb.w, mb.h)
    ctx.restore()
    multiplyTex(ctx, kraftTex, mp, mb, paperK, texScale)
    // 外面一圈墨线框（票根版多一圈，像参考图上的票根框）
    ctx.globalCompositeOperation = 'multiply'
    ctx.strokeStyle = ink
    ctx.lineWidth = Math.max(1.5, S * 0.004)
    ctx.stroke(mp)
    if (kind === 'ticket') {
      const o = S * 0.012
      ctx.globalAlpha *= 0.75
      ctx.lineWidth = Math.max(1.5, S * 0.003)
      ctx.stroke(maskPath('ticket', { x: mb.x - o, y: mb.y - o, w: mb.w + o * 2, h: mb.h + o * 2 }))
    }
    ctx.restore()
  }
  // 前片整片压牛皮纸纹（字幕、主画面一起，像都印在同一张纸上）
  multiplyTex(ctx, kraftTex, front, { x: ex, y: mouthY - dip, w: envW, h: botY - mouthY + dip * 3 }, 0.8, texScale)
  ctx.restore()
}

export const EB3ENV_PAINTERS: Record<string, Eb3Painter> = {
  'fx-eb3-envelope': withCards(paintEnvelope, { paper: '#f7f1e3', edge: '#b88a5a', fg: '#3b2a1a', accent: '#c0392b' }, 'cards')
}

/** 效果面板缩略图：绿渐变底上一只牛皮纸信封，一张信纸从里面抽出来 */
export function paintEb3EnvelopeThumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!EB3ENV_IDS.has(id)) return false
  const W = width
  const H = height
  const S = Math.min(W, H)
  ctx.save()
  const g = ctx.createLinearGradient(0, H, W, 0)
  g.addColorStop(0, '#14935f')
  g.addColorStop(1, '#c9f0dc')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)
  const ew = Math.min(W * 0.7, H * 0.62)
  const ex = (W - ew) / 2
  const my = H * 0.52
  ctx.fillStyle = '#f7f6f2'
  ctx.fillRect(ex + ew * 0.06, H * 0.1, ew * 0.88, my)
  ctx.fillStyle = '#7fb39a'
  ctx.fillRect(ex + ew * 0.12, H * 0.15, ew * 0.76, H * 0.25)
  ctx.save()
  ctx.shadowColor = 'rgba(0,0,0,0.35)'
  ctx.shadowBlur = S * 0.06
  ctx.fillStyle = '#c9a77c'
  ctx.beginPath()
  ctx.moveTo(ex, my)
  ctx.quadraticCurveTo(W / 2, my + H * 0.06, ex + ew, my)
  ctx.lineTo(ex + ew, H * 0.92)
  ctx.lineTo(ex, H * 0.92)
  ctx.closePath()
  ctx.fill()
  ctx.restore()
  ctx.fillStyle = '#2a2622'
  ctx.fillRect(ex + ew * 0.2, my + H * 0.08, ew * 0.6, H * 0.04)
  ctx.strokeStyle = '#2a2622'
  ctx.lineWidth = Math.max(1, S * 0.012)
  ctx.strokeRect(ex + ew * 0.12, my + H * 0.16, ew * 0.76, H * 0.18)
  ctx.restore()
  return true
}
