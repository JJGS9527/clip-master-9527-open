/**
 * 简约演示 风格2「光影叙事」（fx-er1-s2）：电影感的高级口播。一条效果条盖住整段口播。
 *
 * 画面语言：
 * - 调色：电影调（暗部偏青、亮部偏琥珀）/ 干净 / 黑白三种；四角暗角、细颗粒、高光柔光（bloom）；
 * - 2.5D 镜头：抠了像时背景和人分两层，镜头推近时背景推得慢、人推得快（视差），每句一次缓慢推近；
 * - 大字压在人身后：关键词 / 数字是巨大的字，排在头顶到额头那一带，人站在字前面（没抠像时字落在空的那块，带柔影）；
 *   逐字从遮罩下升起、由虚变实，字距从宽收紧；上面一行等宽小字 + 一道细线；
 * - 引语：整个画面虚化压暗，衬线大字逐行显出来，琥珀色大引号垫在后面；
 * - 素材：整屏电影插入（光扫进、缓慢推、横屏加遮幅黑边）/ 斜着浮起的卡片（假 3D，带投影）/ 几张错落的卡片；
 * - 推镜：一下快推（带径向动感模糊 + 色散 + 一点点闪白）；
 * - 姓名条、章节页、底部细进度线；字幕是逐字点亮（说到的字全白、没说到的半透明）。
 *
 * 编排时间串 beats（「秒 内容」用 | 分隔）：
 * - `#标题/小字`          章节页（开场 / 换章节）
 * - `w 主词/小字`         人身后的大字关键词
 * - `n 300%/说明`         数字（从 0 数上去，单位小一号）
 * - `q 引语/出处`         引语页
 * - `m full @2 说明` / `m card @ 说明`   单张素材：整屏电影插入 / 斜卡片
 * - `g @1+2+3` / `g @`    多张素材（错落的卡片）
 * - `l 名字/头衔`         姓名条（和别的同时出现）
 * - `p`                   快推一下（和别的同时出现）
 */
import { boolParam, numParam as wnum, strParam as wstr, type MotionValues } from './motionParams'
import type { Eb3EffectDef, Eb3Painter, Eb3Tools } from './fxEb3'
import { B, I, R, Sel, T, faceRect, frameOf, isMatted, pictOf, sec, timeOf } from './fxWgKit'
import { mkCanvas, type Box, type Pict } from './fxCleanKit'

const ID = 'fx-er1-s2'
const SLOTS = 8
const slotKey = (k: number): string => (k ? `img${k + 1}` : 'img')

type Ctx = CanvasRenderingContext2D

export const ACCENTS: Array<[string, string, string]> = [
  ['amber', '琥珀', '#f2b552'],
  ['ice', '冰蓝', '#7cc8ff'],
  ['rose', '玫瑰', '#ff8a9a'],
  ['lime', '青柠', '#c6ec6a'],
  ['white', '纯白', '#ffffff']
]
export const GRADES: Array<[string, string]> = [
  ['film', '电影调（暗部青、亮部琥珀）'],
  ['clean', '干净（只加一点对比）'],
  ['noir', '黑白（高反差）']
]

export const ER1S2_EFFECT_ASSETS: Eb3EffectDef[] = [
  {
    id: ID,
    name: '简约演示·光影叙事（整片：电影调色 + 2.5D 视差推镜，人身后的大字关键词 / 数字逐字升起，引语页、电影感素材插入、快推、姓名条、逐字点亮字幕）',
    category: 'eb3',
    durationFrames: 300,
    params: [
      T('beats', '编排（「秒 内容」| 分隔）：#标题/小字 章节页；w 主词/小字 人身后的大字；n 300%/说明 数字；q 引语/出处；m full @2 说明 / m card @ 说明 素材；g @1+2 多张；l 名字/头衔 姓名条；p 快推', ''),
      T('overlays', '叠加（「秒 l 名字/头衔」「秒 p」| 分隔，和 beats 里写一样，单独一条好排）', ''),
      T('title', '没写 #文字 时章节页用的字', ''),
      T('kicker', '章节页上面那行小字（栏目名 / 期数）', ''),
      T('brand', '左上角的品牌小字（空 = 不显示）', ''),
      T('sents', '每句开头的秒数（| 分隔，工具按转写自动填；每句一次缓慢推近）', ''),
      Sel('accent', '点缀色', 'look', 'amber', ACCENTS.map(([id, n]) => [id, n])),
      Sel('grade', '调色', 'look', 'film', GRADES),
      R('grain', '颗粒', 'look', 0, 1, 0.01, 0.5),
      R('bloom', '高光柔光', 'look', 0, 1, 0.01, 0.45),
      R('vignette', '暗角', 'look', 0, 1, 0.01, 0.55),
      R('parallax', '视差（抠像后背景比人推得慢多少）', 'anim', 0, 1, 0.01, 0.6),
      R('push', '每句推近多少', 'anim', 0, 0.12, 0.001, 0.045),
      R('subSize', '字幕字号（占短边）', 'look', 0.03, 0.08, 0.001, 0.05),
      B('subs', '字幕画进版面（收时间线上的字幕）', 'look', true),
      B('progress', '底部细进度线', 'look', true),
      sec(R('hold', '大字 / 数字最多停多久', 'anim', 1, 10, 0.1, 3.4)),
      sec(R('matHold', '一组素材最多停多久', 'anim', 1, 15, 0.1, 5)),
      sec(R('titleHold', '章节页停多久', 'anim', 1, 8, 0.1, 2.8)),
      sec(R('quoteHold', '引语页停多久', 'anim', 1.5, 10, 0.1, 4.2)),
      sec(R('nameHold', '姓名条停多久', 'anim', 1.5, 10, 0.1, 3.6)),
      ...Array.from({ length: SLOTS }, (_, i) => I(slotKey(i), `素材 ${i + 1}（按出现先后，配 m / g 行）`))
    ]
  }
]
export const ER1S2_IDS: ReadonlySet<string> = new Set([ID])

// ── 小工具 ─────────────────────────────────────────────────────────────

const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v))
const c01 = (v: number): number => clamp(v, 0, 1)
const expoOut = (x: number): number => (x >= 1 ? 1 : 1 - Math.pow(2, -10 * c01(x)))
const expoInOut = (x: number): number => {
  const t = c01(x)
  if (t === 0 || t === 1) return t
  return t < 0.5 ? Math.pow(2, 20 * t - 10) / 2 : (2 - Math.pow(2, -20 * t + 10)) / 2
}
const cubicInOut = (x: number): number => {
  const t = c01(x)
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}
const quartOut = (x: number): number => 1 - Math.pow(1 - c01(x), 4)
const prog = (t: number, a: number, d: number): number => c01((t - a) / Math.max(1e-3, d))
/** 进出场权重：a 秒淡入、b 秒淡出 */
const life = (age: number, dur: number, a: number, b: number): number => Math.min(expoOut(age / a), 1 - cubicInOut((age - (dur - b)) / b))
const hexRgb = (hex: string): [number, number, number] => {
  const n = parseInt(hex.replace('#', ''), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
const rgba = (hex: string, a: number): string => {
  const [r, g, b] = hexRgb(hex)
  return `rgba(${r},${g},${b},${c01(a).toFixed(3)})`
}
const hash = (n: number): number => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return x - Math.floor(x)
}

const SANS = '"Source Han Sans SC","Noto Sans SC","PingFang SC","Microsoft YaHei",sans-serif'
const SERIF = '"Source Han Serif SC","Noto Serif SC","Songti SC","STSong","SimSun",serif'
const MONO = '"JetBrains Mono","SF Mono","Cascadia Mono",Consolas,monospace'
const font = (size: number, weight: number, family = SANS): string => `${weight} ${Math.max(1, Math.round(size))}px ${family}`

/** 复用的离屏画布（按名字） */
const pool = new Map<string, HTMLCanvasElement>()
function scratch(name: string, w: number, h: number): { cv: HTMLCanvasElement; g: Ctx } | null {
  let cv = pool.get(name) ?? null
  if (!cv) {
    cv = mkCanvas(w, h)
    if (!cv) return null
    pool.set(name, cv)
  }
  if (cv.width !== Math.round(w) || cv.height !== Math.round(h)) {
    cv.width = Math.max(1, Math.round(w))
    cv.height = Math.max(1, Math.round(h))
  }
  const g = cv.getContext('2d')
  if (!g) return null
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.globalAlpha = 1
  g.globalCompositeOperation = 'source-over'
  g.filter = 'none'
  g.clearRect(0, 0, cv.width, cv.height)
  return { cv, g }
}

/** 颗粒贴图（固定一张，每帧换偏移） */
let grainTile: HTMLCanvasElement | null = null
function grain(): HTMLCanvasElement | null {
  if (grainTile) return grainTile
  const cv = mkCanvas(256, 256)
  const g = cv?.getContext('2d')
  if (!cv || !g) return null
  const img = g.createImageData(256, 256)
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 128 + (hash(i * 0.37) - 0.5) * 255 * 0.9
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v
    img.data[i + 3] = 255
  }
  g.putImageData(img, 0, 0)
  grainTile = cv
  return cv
}

// ── 素材画面（视频素材这一帧取不到时用上一张） ───────────────────────────

const lastFrame = new Map<string, HTMLCanvasElement>()
function pictAt(tools: Eb3Tools, path: string): Pict | null {
  if (!path) return null
  const live = pictOf(tools.image(path) ?? null)
  if (live) {
    const s = Math.min(1, 1280 / Math.max(live.iw, live.ih))
    let cv = lastFrame.get(path) ?? null
    if (!cv) {
      cv = mkCanvas(live.iw * s, live.ih * s)
      if (cv) {
        if (lastFrame.size > 24) lastFrame.clear()
        lastFrame.set(path, cv)
      }
    }
    if (cv) {
      cv.width = Math.max(2, Math.round(live.iw * s))
      cv.height = Math.max(2, Math.round(live.ih * s))
      cv.getContext('2d')?.drawImage(live.img, 0, 0, cv.width, cv.height)
    }
    return live
  }
  const hit = lastFrame.get(path)
  return hit ? { img: hit, iw: hit.width, ih: hit.height } : null
}

/** cover 铺进框（cx / cy 取景中心，z 额外放大） */
function cover(g: Ctx, p: Pict, b: Box, z = 1, cx = 0.5, cy = 0.5): void {
  const s = Math.max(b.w / p.iw, b.h / p.ih) * z
  const w = p.iw * s
  const h = p.ih * s
  g.drawImage(p.img, b.x + (b.w - w) * cx, b.y + (b.h - h) * cy, w, h)
}

function rr(g: Ctx, b: Box, r: number): void {
  const rad = Math.min(r, b.w / 2, b.h / 2)
  g.beginPath()
  g.moveTo(b.x + rad, b.y)
  g.arcTo(b.x + b.w, b.y, b.x + b.w, b.y + b.h, rad)
  g.arcTo(b.x + b.w, b.y + b.h, b.x, b.y + b.h, rad)
  g.arcTo(b.x, b.y + b.h, b.x, b.y, rad)
  g.arcTo(b.x, b.y, b.x + b.w, b.y, rad)
  g.closePath()
}

// ── 编排 ───────────────────────────────────────────────────────────────

type Row =
  | { t: number; kind: 'title'; text: string; note: string }
  | { t: number; kind: 'word'; text: string; note: string }
  | { t: number; kind: 'stat'; text: string; note: string }
  | { t: number; kind: 'quote'; text: string; note: string }
  | { t: number; kind: 'mat'; mode: 'full' | 'card'; nums: number[]; label: string }
  | { t: number; kind: 'multi'; nums: number[]; label: string }
  | { t: number; kind: 'name'; text: string; note: string }
  | { t: number; kind: 'punch' }

const split2 = (s: string): { text: string; note: string } => {
  const i = s.indexOf('/')
  return i < 0 ? { text: s.trim(), note: '' } : { text: s.slice(0, i).trim(), note: s.slice(i + 1).trim() }
}
const numsOf = (s: string): number[] =>
  (/@\s*([\d+\s]*)/.exec(s)?.[1] ?? '')
    .split('+')
    .map((x) => parseInt(x, 10))
    .filter((x) => Number.isFinite(x) && x > 0)

export function parseEr1s2(raw: string): Row[] {
  const out: Row[] = []
  for (const part of raw.split('|')) {
    const m = /^\s*(\d+(?:\.\d+)?)\s*(.*)$/.exec(part)
    if (!m) continue
    const t = parseFloat(m[1] as string)
    const body = (m[2] as string).trim()
    if (!body) continue
    if (body.startsWith('#')) {
      out.push({ t, kind: 'title', ...split2(body.slice(1)) })
      continue
    }
    const k = /^([wnqmglp])(?:\s+|$)(.*)$/i.exec(body)
    const letter = (k?.[1] ?? '').toLowerCase()
    const rest = (k?.[2] ?? body).trim()
    if (letter === 'p' || body === 'p') out.push({ t, kind: 'punch' })
    else if (letter === 'n' && rest) out.push({ t, kind: 'stat', ...split2(rest) })
    else if (letter === 'q' && rest) out.push({ t, kind: 'quote', ...split2(rest) })
    else if (letter === 'l' && rest) out.push({ t, kind: 'name', ...split2(rest) })
    else if (letter === 'm') {
      const mode = /^card\b/i.test(rest) ? 'card' : 'full'
      const r2 = rest.replace(/^(card|full)\b\s*/i, '')
      out.push({ t, kind: 'mat', mode, nums: numsOf(r2), label: r2.replace(/^@[\d+\s]*/, '').trim() })
    } else if (letter === 'g') out.push({ t, kind: 'multi', nums: numsOf(rest), label: rest.replace(/^@[\d+\s]*/, '').trim() })
    else if (letter === 'w' && rest) out.push({ t, kind: 'word', ...split2(rest) })
    else if (!letter) out.push({ t, kind: 'word', ...split2(body) })
  }
  return out.sort((a, b) => a.t - b.t)
}

type SceneRow = Extract<Row, { kind: 'title' | 'word' | 'stat' | 'quote' | 'mat' | 'multi' }>
type Scene = { row: SceneRow; t: number; end: number; slots: number[] }

function scenesOf(rows: Row[], dur: number, v: MotionValues, slotsOn: boolean[], at: number[]): Scene[] {
  const hold = clamp(wnum(v, 'hold', 3.4), 0.8, 30)
  const matHold = clamp(wnum(v, 'matHold', 5), 0.8, 30)
  const titleHold = clamp(wnum(v, 'titleHold', 2.8), 0.8, 30)
  const quoteHold = clamp(wnum(v, 'quoteHold', 4.2), 1, 30)
  const list = rows.filter((r): r is SceneRow => ['title', 'word', 'stat', 'quote', 'mat', 'multi'].includes(r.kind))
  const used = new Set<number>()
  return list.map((r, i) => {
    const next = list[i + 1]?.t ?? dur
    const cap = r.kind === 'title' ? titleHold : r.kind === 'quote' ? quoteHold : r.kind === 'mat' || r.kind === 'multi' ? matHold : hold
    let slots: number[] = []
    if (r.kind === 'mat' || r.kind === 'multi') {
      if (r.nums.length) slots = r.nums.map((n) => n - 1).filter((k) => k >= 0 && k < SLOTS && slotsOn[k])
      else {
        slots = at.map((s, k) => ({ s, k })).filter((x) => slotsOn[x.k] && Number.isFinite(x.s) && Math.abs(x.s - r.t) <= 0.7 && !used.has(x.k)).map((x) => x.k)
        if (!slots.length) {
          const k = slotsOn.findIndex((on, kk) => on && !used.has(kk))
          if (k >= 0) slots = [k]
        }
      }
      if (r.kind === 'mat') slots = slots.slice(0, 1)
      else slots = slots.slice(0, 4)
      slots.forEach((k) => used.add(k))
    }
    return { row: r, t: r.t, end: Math.min(next, r.t + cap, dur), slots }
  })
}

// ── 字：逐字从遮罩下升起 ───────────────────────────────────────────────

type Glyph = { ch: string; x: number; w: number }
function layoutGlyphs(g: Ctx, text: string, track: number): { glyphs: Glyph[]; width: number } {
  const glyphs: Glyph[] = []
  let x = 0
  for (const ch of Array.from(text)) {
    const w = g.measureText(ch).width
    glyphs.push({ ch, x, w })
    x += w + track
  }
  return { glyphs, width: Math.max(0, x - track) }
}

/**
 * 一行大字：每个字依次从基线下面的遮罩里升起、由虚变实；退场时依次往上飘走。
 * k：入场进度（0..1，按字错开）；o：退场进度；track：字距（入场时从宽收紧）。
 */
function riseLine(
  g: Ctx,
  text: string,
  cx: number,
  baseY: number,
  size: number,
  o: { weight: number; family?: string; color: string | CanvasGradient; k: number; out: number; track: number; align?: 'center' | 'left'; shadow?: number }
): { x: number; w: number } {
  g.save()
  g.font = font(size, o.weight, o.family)
  g.textBaseline = 'alphabetic'
  const spread = (1 - expoOut(o.k)) * size * 0.18
  const { glyphs, width } = layoutGlyphs(g, text, o.track + spread)
  const x0 = o.align === 'left' ? cx : cx - width / 2
  const n = Math.max(1, glyphs.length)
  const stagger = Math.min(0.5, 2.2 / n) / n
  // 遮罩：只露出基线往上一个字高（字从下面升上来）
  g.beginPath()
  g.rect(x0 - size, baseY - size * 1.2, width + size * 2, size * 1.6)
  g.clip()
  glyphs.forEach((gl, i) => {
    const ki = c01((o.k - i * stagger) / Math.max(0.05, 1 - (n - 1) * stagger))
    const oi = c01((o.out - i * stagger * 0.6) / Math.max(0.05, 1 - (n - 1) * stagger * 0.6))
    const e = quartOut(ki)
    const lift = (1 - e) * size * 0.95 + cubicInOut(oi) * -size * 0.5
    const a = e * (1 - cubicInOut(oi))
    if (a < 0.01) return
    g.globalAlpha = a
    const blur = (1 - e) * size * 0.06 + cubicInOut(oi) * size * 0.05
    g.filter = blur > 0.4 ? `blur(${blur.toFixed(1)}px)` : 'none'
    if (o.shadow) {
      g.shadowColor = `rgba(0,0,0,${(0.45 * o.shadow).toFixed(3)})`
      g.shadowBlur = size * 0.18
      g.shadowOffsetY = size * 0.04
    }
    g.fillStyle = o.color
    g.fillText(gl.ch, x0 + gl.x, baseY + lift)
  })
  g.restore()
  return { x: x0, w: width }
}

/** 等宽小字（字距拉开），按进度逐字打出来 */
function monoLine(g: Ctx, text: string, x: number, y: number, size: number, color: string, k: number, align: 'left' | 'center' = 'left'): void {
  if (!text || k <= 0) return
  g.save()
  g.font = font(size, 500, MONO)
  g.textBaseline = 'middle'
  const chars = Array.from(text.toUpperCase())
  const track = size * 0.32
  const widths = chars.map((c) => g.measureText(c).width)
  const total = widths.reduce((a, b) => a + b, 0) + track * Math.max(0, chars.length - 1)
  let cx = align === 'center' ? x - total / 2 : x
  const shown = Math.floor(chars.length * c01(k * 1.2))
  g.fillStyle = color
  chars.forEach((c, i) => {
    if (i < shown) {
      g.globalAlpha = 1
      g.fillText(c, cx, y)
    } else if (i === shown && k < 1) {
      // 光标块
      g.globalAlpha = 0.8
      g.fillRect(cx, y - size * 0.45, size * 0.55, size * 0.9)
    }
    cx += (widths[i] ?? 0) + track
  })
  g.restore()
}

/** 细线从中间（或左端）画出来 */
function hairline(g: Ctx, x: number, y: number, w: number, k: number, color: string, from: 'center' | 'left' = 'center', thick = 2): void {
  const e = expoInOut(k)
  if (e <= 0) return
  g.save()
  g.fillStyle = color
  const len = w * e
  g.fillRect(from === 'center' ? x + (w - len) / 2 : x, y - thick / 2, len, thick)
  g.restore()
}

/** 字号：一行装进 maxW，最大 cap */
function fitSize(g: Ctx, text: string, maxW: number, cap: number, weight: number, family = SANS, trackEm = -0.02): number {
  g.save()
  g.font = font(100, weight, family)
  const n = Array.from(text).length
  const w100 = g.measureText(text).width + Math.max(0, n - 1) * 100 * trackEm
  g.restore()
  return clamp((maxW / Math.max(1, w100)) * 100, 8, cap)
}

/** 自动折行（中文按字、英文按词），最多 maxLines 行 */
function wrap(g: Ctx, text: string, maxW: number, maxLines: number): string[] {
  const tokens = text.match(/[A-Za-z0-9%.,'’\-]+|\s+|./gu) ?? []
  const lines: string[] = []
  let cur = ''
  for (const tk of tokens) {
    const next = cur + tk
    if (g.measureText(next).width > maxW && cur.trim()) {
      lines.push(cur.trim())
      cur = tk.trimStart()
      if (lines.length >= maxLines) break
    } else cur = next
  }
  if (lines.length < maxLines && cur.trim()) lines.push(cur.trim())
  // 标点别落在行首
  for (let i = 1; i < lines.length; i += 1) {
    const l = lines[i] as string
    if (/^[，。！？、；：,.!?;:）」』”]/.test(l)) {
      lines[i - 1] += l[0]
      lines[i] = l.slice(1)
    }
  }
  return lines.filter(Boolean)
}

/** 数字：「300%」「3.5倍」「10万+」→ 数值 + 前后缀 */
function parseStat(s: string): { pre: string; value: number; decimals: number; post: string } | null {
  const m = /^(\D*?)(\d+(?:\.\d+)?)(.*)$/.exec(s.trim())
  if (!m) return null
  const num = m[2] as string
  return { pre: (m[1] as string).trim(), value: parseFloat(num), decimals: (num.split('.')[1] ?? '').length, post: (m[3] as string).trim() }
}

// ── 主画法 ─────────────────────────────────────────────────────────────

function origOf(tools: Eb3Tools, v: MotionValues): Pict | null {
  const token = wstr(v, '__orig', '')
  return token ? pictOf(tools.image(token) ?? null) : null
}

const paintEr1s2: Eb3Painter = (work, ctx, box, item, v, tools) => {
  const { W, H, S, land } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(0.5, item.duration ?? 5)
  const accentHex = (ACCENTS.find((a) => a[0] === wstr(v, 'accent', 'amber')) ?? ['amber', '琥珀', '#f2b552'])[2]
  const grade = wstr(v, 'grade', 'film')
  const matted = isMatted(work, ctx, box, item)
  const snap = tools.snapshot('er1s2', work)
  if (!snap) return
  const orig = matted ? origOf(tools, v) : null
  const face = faceRect(item, box, matted ? snap : null)
  const fcx = face.x + face.w / 2
  const fcy = face.y + face.h / 2

  // 编排
  const rows = parseEr1s2([wstr(v, 'beats', ''), wstr(v, 'overlays', '')].filter(Boolean).join('|'))
  const slotsOn = Array.from({ length: SLOTS }, (_, k) => !!wstr(v, slotKey(k), '').trim())
  const at = wstr(v, '__materialAt', '').split(',').map((s) => (s.trim() ? parseFloat(s) : Number.NaN))
  const scenes = scenesOf(rows, dur, v, slotsOn, at)
  const cur = [...scenes].reverse().find((s) => s.t <= t + 1e-6 && t < s.end + 1e-3) ?? null
  const age = cur ? t - cur.t : 0
  const span = cur ? Math.max(0.4, cur.end - cur.t) : 1
  const sents = wstr(v, 'sents', '')
    .split('|')
    .map((s) => parseFloat(s))
    .filter((x) => Number.isFinite(x))
    .sort((a, b) => a - b)
  const sentStart = sents.length ? ([...sents].reverse().find((s) => s <= t + 1e-6) ?? 0) : Math.floor(t / 4.5) * 4.5

  // 场景权重
  const kind = cur?.row.kind ?? ''
  const wOf = (k: string, a = 0.55, b = 0.5): number => (kind === k ? life(age, span, a, Math.min(b, span * 0.35)) : 0)
  const wTitle = wOf('title', 0.7, 0.6)
  const wQuote = wOf('quote', 0.7, 0.6)
  const wFull = cur?.row.kind === 'mat' && cur.row.mode === 'full' ? life(age, span, 0.5, Math.min(0.45, span * 0.3)) : 0
  const wCard = (cur?.row.kind === 'mat' && cur.row.mode === 'card') || kind === 'multi' ? life(age, span, 0.6, Math.min(0.5, span * 0.3)) : 0
  const wBig = kind === 'word' || kind === 'stat' ? life(age, span, 0.6, Math.min(0.5, span * 0.3)) : 0

  // 镜头：每句一次缓慢推近 + 快推 + 场景推拉
  const push = clamp(wnum(v, 'push', 0.045), 0, 0.2)
  let zoom = 1 + push * cubicInOut((t - sentStart) / 5)
  let punchVel = 0
  for (const r of rows) {
    if (r.kind !== 'punch' || t < r.t || t > r.t + 1.6) continue
    const a = t - r.t
    const up = expoOut(a / 0.28)
    const down = cubicInOut((a - 0.9) / 0.6)
    zoom *= 1 + 0.16 * up * (1 - down)
    punchVel = Math.max(punchVel, a < 0.28 ? 1 - a / 0.28 : 0)
  }
  zoom *= 1 + 0.035 * wBig - 0.04 * wTitle
  const par = clamp(wnum(v, 'parallax', 0.6), 0, 1)
  const bgZoom = matted ? 1 + (zoom - 1) * (1 - par) : zoom
  // 轻微的呼吸漂移（手持感，很小）
  const driftX = Math.sin(t * 0.37) * S * 0.003
  const driftY = Math.sin(t * 0.29 + 1.3) * S * 0.0025

  const setCam = (g: Ctx, z: number): void => {
    g.translate(fcx + driftX, fcy + driftY)
    g.scale(z, z)
    g.translate(-fcx, -fcy)
  }
  const gradeFilter = grade === 'noir' ? 'grayscale(1) contrast(1.22) brightness(0.98)' : grade === 'clean' ? 'contrast(1.04)' : 'contrast(1.07) saturate(0.9)'

  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
  ctx.filter = 'none'
  ctx.fillStyle = '#0b0c0f'
  ctx.fillRect(0, 0, W, H)

  // 章节页 / 引语页：整个画面虚化压暗
  const veil = Math.max(wTitle * 0.82, wQuote * 0.66, wCard * 0.5)
  const blurPx = (wTitle * 0.02 + wQuote * 0.016 + wCard * 0.012) * S
  const layerFilter = (base: string): string => `${base}${blurPx > 0.5 ? ` blur(${blurPx.toFixed(1)}px)` : ''}${veil > 0.01 ? ` brightness(${(1 - veil).toFixed(3)})` : ''}`

  // ① 背景层（抠像了：原画；没抠像：整幅口播）
  const drawBase = (): void => {
    ctx.save()
    setCam(ctx, bgZoom)
    ctx.filter = layerFilter(matted ? `${gradeFilter} brightness(0.86) saturate(0.85)` : gradeFilter)
    if (matted) {
      if (orig) ctx.drawImage(orig.img, box.x, box.y, box.w, box.h)
      else {
        const g = ctx.createRadialGradient(fcx, fcy, 0, fcx, fcy, Math.max(W, H) * 0.8)
        g.addColorStop(0, '#2a2f3a')
        g.addColorStop(1, '#0b0c10')
        ctx.fillStyle = g
        ctx.fillRect(0, 0, W, H)
      }
    } else ctx.drawImage(snap, 0, 0)
    ctx.restore()
  }
  drawBase()
  // 电影调：暗部青、亮部琥珀（柔光叠一层渐变）
  if (grade === 'film') {
    ctx.save()
    ctx.globalCompositeOperation = 'soft-light'
    const g = ctx.createLinearGradient(0, 0, W * 0.25, H)
    g.addColorStop(0, 'rgba(20,70,90,0.55)')
    g.addColorStop(1, 'rgba(255,170,90,0.4)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, H)
    ctx.restore()
  }

  // ② 人身后的大字（抠了像才「身后」；没抠像画在人前面，见 ④）
  const bigText = (front: boolean): void => {
    if (!cur || (cur.row.kind !== 'word' && cur.row.kind !== 'stat') || wBig <= 0.001) return
    const row = cur.row
    const k = prog(age, 0.05, 0.9)
    const out = prog(age, span - 0.55, 0.55)
    // 位置：抠像 → 头顶到额头一带（人头压住字的下半截）；没抠像 → 头顶上面 / 下巴下面空的那块
    const maxW = land ? W * 0.5 : W * 0.9
    let cx = land ? (fcx < W / 2 ? W * 0.68 : W * 0.32) : W / 2
    let base: number
    const isStat = row.kind === 'stat'
    const g0 = ctx
    const sizeCap = land ? S * 0.3 : S * 0.32
    let size = fitSize(g0, row.text, maxW, sizeCap, 900)
    if (land) base = clamp(fcy + size * 0.32, H * 0.3, H * 0.72)
    else if (!front) {
      // 抠像：字的下三成压在头顶后面（头发挡住一点），字号按头顶上面的空地来
      const headTop = face.y - face.h * 0.72
      size = Math.min(size, (headTop - H * 0.1) / 0.76)
      base = headTop + size * 0.2
    }
    else {
      // 没抠像：头顶上面 / 下巴下面，哪块空得多放哪块（字号跟着空地缩）
      const above = face.y - H * 0.06
      const below = H * 0.74 - (face.y + face.h * 1.25)
      size = Math.max(S * 0.06, Math.min(size, Math.max(above, below) * 0.78))
      if (above >= below) base = clamp(face.y - S * 0.04, size * 1.15, H * 0.5)
      else base = clamp(face.y + face.h * 1.25 + size * 1.05, size * 1.2, H * 0.72)
    }
    if (land && front) cx = fcx < W / 2 ? W * 0.7 : W * 0.3
    const grad = ctx.createLinearGradient(0, base - size, 0, base)
    grad.addColorStop(0, '#ffffff')
    grad.addColorStop(1, 'rgba(255,255,255,0.86)')
    ctx.save()
    ctx.globalAlpha = 1
    if (isStat) {
      const st = parseStat(row.text)
      const shown = st ? `${st.pre}${(st.value * expoOut(prog(age, 0.1, 1.1))).toFixed(st.decimals)}` : row.text
      const post = st?.post ?? ''
      // 数字粗、单位细一号点缀色
      ctx.font = font(size, 900)
      const numW = ctx.measureText(st ? `${st.pre}${st.value.toFixed(st.decimals)}` : shown).width
      ctx.font = font(size * 0.42, 300)
      const postW = post ? ctx.measureText(post).width + size * 0.06 : 0
      const x0 = land ? cx - (numW + postW) / 2 : W / 2 - (numW + postW) / 2
      riseLine(ctx, shown, x0, base, size, { weight: 900, color: grad, k, out, track: -size * 0.02, align: 'left', shadow: front ? 1 : 0.5 })
      if (post) riseLine(ctx, post, x0 + numW + size * 0.06, base, size * 0.42, { weight: 400, color: accentHex, k: prog(age, 0.35, 0.8), out, track: 0, align: 'left', shadow: front ? 1 : 0 })
      // 一圈细弧（进度）
      const arcK = expoOut(prog(age, 0.1, 1.2)) * (1 - cubicInOut(out))
      if (arcK > 0.01) {
        ctx.save()
        ctx.strokeStyle = rgba(accentHex, 0.9)
        ctx.lineWidth = Math.max(2, S * 0.004)
        ctx.lineCap = 'round'
        const r = size * 0.16
        const ax = x0 - r * 1.9
        const ay = base - size * 0.36
        if (ax - r > 0) {
          ctx.globalAlpha = 0.25
          ctx.beginPath()
          ctx.arc(ax, ay, r, 0, Math.PI * 2)
          ctx.stroke()
          ctx.globalAlpha = 1
          ctx.beginPath()
          ctx.arc(ax, ay, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * arcK)
          ctx.stroke()
        }
        ctx.restore()
      }
    } else {
      riseLine(ctx, row.text.replace(/\*\*/g, ''), cx, base, size, { weight: 900, color: grad, k, out, track: -size * 0.02, shadow: front ? 1 : 0.5 })
    }
    // 上面一行等宽小字 + 细线
    const note = row.note
    const ny = base - size * 1.08
    if (note) {
      ctx.save()
      ctx.globalAlpha = 1 - cubicInOut(out)
      monoLine(ctx, note, land ? cx : W / 2, ny - S * 0.03, /[^\x00-\x7f]/.test(note) ? S * 0.032 : S * 0.024, accentHex, prog(age, 0.25, 0.8), 'center')
      ctx.restore()
    }
    ctx.save()
    ctx.globalAlpha = (1 - cubicInOut(out)) * 0.7
    hairline(ctx, (land ? cx : W / 2) - S * 0.06, ny, S * 0.12, prog(age, 0.1, 0.7), accentHex)
    ctx.restore()
    ctx.restore()
  }
  // 抠了像但头顶上没地方（近景、头快顶到画面上沿）：字改画在人前面、落在空的那块
  const behindOk = matted && (land || face.y - face.h * 0.72 - H * 0.1 > S * 0.13 * 0.76)
  if (behindOk) bigText(false)

  // ③ 人（抠像层）：接触阴影 + 轮廓光，推得比背景快（视差）
  if (matted) {
    const pz = zoom
    const sh = scratch('er1s2-sil', W, H)
    if (sh) {
      // 人的剪影（推近后的）
      sh.g.save()
      setCam(sh.g, pz)
      sh.g.drawImage(snap, 0, 0)
      sh.g.restore()
      // 投影：剪影压黑、模糊、往下偏一点，落在背景上
      ctx.save()
      ctx.globalAlpha = 0.55 * (1 - veil * 0.5)
      ctx.filter = `brightness(0) blur(${(S * 0.018).toFixed(1)}px)`
      ctx.drawImage(sh.cv, S * 0.006, S * 0.014)
      ctx.restore()
      // 人本身
      ctx.save()
      ctx.filter = layerFilter(grade === 'noir' ? 'grayscale(1) contrast(1.15)' : 'contrast(1.04) saturate(0.97)')
      ctx.drawImage(sh.cv, 0, 0)
      ctx.restore()
      // 轮廓光：剪影染成暖白，减掉往光源方向挪一点的自己，剩下背光那一侧的细边
      const rim = scratch('er1s2-rim', W, H)
      if (rim && veil < 0.6) {
        rim.g.drawImage(sh.cv, 0, 0)
        rim.g.globalCompositeOperation = 'source-in'
        rim.g.fillStyle = grade === 'noir' ? '#ffffff' : '#ffe2b8'
        rim.g.fillRect(0, 0, W, H)
        rim.g.globalCompositeOperation = 'destination-out'
        rim.g.drawImage(sh.cv, -S * 0.004, S * 0.003)
        ctx.save()
        ctx.globalCompositeOperation = 'screen'
        ctx.globalAlpha = 0.55 * (1 - veil)
        ctx.filter = `blur(${(S * 0.0016).toFixed(1)}px)`
        ctx.drawImage(rim.cv, 0, 0)
        ctx.restore()
      }
    }
  }

  // ④ 没抠像：大字画在人前面（落在空的那块，带柔影）
  if (!behindOk) bigText(true)

  // ⑤ 素材
  if (cur && (cur.row.kind === 'mat' || cur.row.kind === 'multi')) {
    const picts = cur.slots.map((k) => pictAt(tools, wstr(v, slotKey(k), ''))).filter((p): p is Pict => !!p)
    const label = cur.row.label
    if (cur.row.kind === 'mat' && cur.row.mode === 'full' && picts[0]) {
      // 整屏电影插入：光扫进来、慢慢推近；横屏加遮幅黑边
      const p = picts[0]
      const reveal = expoInOut(prog(age, 0, 0.55))
      const leave = cubicInOut(prog(age, span - 0.45, 0.45))
      ctx.save()
      // 斜着擦进来（擦边带一道光）
      const sweep = (reveal - leave) * (W + H)
      ctx.beginPath()
      if (leave > 0) {
        const x = leave * (W + H) * 1.0
        ctx.moveTo(x, 0)
        ctx.lineTo(W + H, 0)
        ctx.lineTo(W + H, H)
        ctx.lineTo(x - H * 0.35, H)
      } else {
        ctx.moveTo(-H * 0.35, 0)
        ctx.lineTo(sweep, 0)
        ctx.lineTo(sweep - H * 0.35, H)
        ctx.lineTo(-H * 0.35, H)
      }
      ctx.closePath()
      ctx.clip()
      ctx.filter = gradeFilter
      cover(ctx, p, { x: 0, y: 0, w: W, h: H }, 1.12 - 0.08 * c01(age / Math.max(1, span)))
      ctx.filter = 'none'
      if (grade === 'film') {
        ctx.globalCompositeOperation = 'soft-light'
        const g = ctx.createLinearGradient(0, 0, W * 0.25, H)
        g.addColorStop(0, 'rgba(20,70,90,0.45)')
        g.addColorStop(1, 'rgba(255,170,90,0.35)')
        ctx.fillStyle = g
        ctx.fillRect(0, 0, W, H)
      }
      ctx.restore()
      // 擦边的光
      const edgeX = leave > 0 ? leave * (W + H) : sweep
      const glowA = leave > 0 ? Math.sin(Math.PI * leave) : Math.sin(Math.PI * reveal)
      if (glowA > 0.02) {
        ctx.save()
        ctx.globalCompositeOperation = 'screen'
        ctx.globalAlpha = glowA * 0.75
        ctx.translate(edgeX - H * 0.175, H / 2)
        ctx.rotate(Math.atan2(H, H * 0.35) - Math.PI / 2)
        const g = ctx.createLinearGradient(-S * 0.12, 0, S * 0.12, 0)
        g.addColorStop(0, 'rgba(255,200,140,0)')
        g.addColorStop(0.5, rgba(accentHex, 0.9))
        g.addColorStop(1, 'rgba(255,200,140,0)')
        ctx.fillStyle = g
        ctx.fillRect(-S * 0.12, -H, S * 0.24, H * 2)
        ctx.restore()
      }
      // 遮幅黑边（横屏）/ 细边框（竖屏）
      const bars = expoInOut(prog(age, 0.1, 0.6)) * (1 - leave)
      if (land && bars > 0.01) {
        const bh = H * 0.11 * bars
        ctx.fillStyle = '#050506'
        ctx.fillRect(0, 0, W, bh)
        ctx.fillRect(0, H - bh, W, bh)
      }
      if (label) {
        ctx.save()
        ctx.globalAlpha = 1 - leave
        const ly = land ? H * 0.89 - H * 0.11 * bars * 0 : H * 0.12
        ctx.fillStyle = accentHex
        ctx.fillRect(S * 0.06, ly - S * 0.009, S * 0.018, S * 0.018)
        monoLine(ctx, label, S * 0.095, ly, S * 0.026, '#ffffff', prog(age, 0.3, 0.5))
        ctx.restore()
      }
    } else if (picts.length) {
      // 卡片：斜着浮起来（假 3D：水平压缩 + 竖向错切），慢慢转正、轻轻漂
      const n = picts.length
      const zone: Box = land
        ? fcx < W / 2
          ? { x: W * 0.52, y: H * 0.14, w: W * 0.42, h: H * 0.64 }
          : { x: W * 0.06, y: H * 0.14, w: W * 0.42, h: H * 0.64 }
        : { x: W * 0.08, y: H * 0.15, w: W * 0.84, h: H * 0.44 }
      picts.forEach((p, i) => {
        const delay = i * 0.12
        const k = expoOut(prog(age, delay, 0.75))
        const out = cubicInOut(prog(age, span - 0.5 + i * 0.05, 0.45))
        const a = k * (1 - out)
        if (a < 0.01) return
        const ar = p.iw / p.ih
        const cardH = n === 1 ? zone.h * 0.92 : zone.h * (n === 2 ? 0.78 : 0.62)
        let cw = cardH * ar
        let ch = cardH
        const maxW = n === 1 ? zone.w * 0.92 : zone.w * (n === 2 ? 0.56 : 0.44)
        if (cw > maxW) {
          cw = maxW
          ch = cw / ar
        }
        const spread = n === 1 ? 0 : (i - (n - 1) / 2) / Math.max(1, n - 1)
        const cx = zone.x + zone.w / 2 + spread * (zone.w - cw) * 0.95
        const cy = zone.y + zone.h / 2 + (n > 1 ? (i % 2 ? 1 : -1) * zone.h * 0.06 : 0) + (1 - k) * S * 0.08 - out * S * 0.04
        const rot = (1 - k) * 0.5 + 0.12 * (n === 1 ? 1 : spread * 1.6) + Math.sin(t * 0.6 + i) * 0.025
        const tilt = (n === 1 ? -0.035 : spread * 0.05) * (1 - out)
        ctx.save()
        ctx.globalAlpha = a
        ctx.translate(cx, cy)
        ctx.rotate(tilt)
        ctx.transform(Math.cos(rot) * 0.98 + 0.02, Math.sin(rot) * 0.18, 0, 1, 0, 0)
        const scale = 0.92 + 0.08 * k + 0.015 * Math.sin(t * 0.5 + i)
        ctx.scale(scale, scale)
        const b: Box = { x: -cw / 2, y: -ch / 2, w: cw, h: ch }
        const r = S * 0.018
        // 投影
        ctx.save()
        ctx.shadowColor = 'rgba(0,0,0,0.55)'
        ctx.shadowBlur = S * 0.06
        ctx.shadowOffsetY = S * 0.025
        rr(ctx, b, r)
        ctx.fillStyle = '#111'
        ctx.fill()
        ctx.restore()
        ctx.save()
        rr(ctx, b, r)
        ctx.clip()
        ctx.filter = (1 - k) * S * 0.01 > 0.5 ? `blur(${((1 - k) * S * 0.01).toFixed(1)}px)` : 'none'
        cover(ctx, p, b, 1.06 - 0.04 * c01(age / Math.max(1, span)))
        ctx.filter = 'none'
        // 玻璃反光：一道斜光随卡片转过去
        const gx = b.x + b.w * (1.4 - 1.8 * k)
        const gl = ctx.createLinearGradient(gx - b.w * 0.3, b.y, gx + b.w * 0.3, b.y + b.h)
        gl.addColorStop(0, 'rgba(255,255,255,0)')
        gl.addColorStop(0.5, 'rgba(255,255,255,0.16)')
        gl.addColorStop(1, 'rgba(255,255,255,0)')
        ctx.fillStyle = gl
        ctx.fillRect(b.x, b.y, b.w, b.h)
        ctx.restore()
        // 细描边
        rr(ctx, b, r)
        ctx.strokeStyle = 'rgba(255,255,255,0.22)'
        ctx.lineWidth = Math.max(1, S * 0.0015)
        ctx.stroke()
        ctx.restore()
      })
      if (label) {
        ctx.save()
        const a = expoOut(prog(age, 0.5, 0.6)) * (1 - cubicInOut(prog(age, span - 0.45, 0.45)))
        ctx.globalAlpha = a
        const ly = zone.y + zone.h + S * 0.04
        monoLine(ctx, label, zone.x + zone.w / 2, ly, S * 0.026, '#ffffff', prog(age, 0.4, 0.5), 'center')
        ctx.restore()
      }
    }
  }

  // ⑥ 章节页 / 引语页的字
  if (cur && cur.row.kind === 'title' && wTitle > 0.001) {
    const row = cur.row
    const text = row.text || wstr(v, 'title', '')
    const kicker = row.note || wstr(v, 'kicker', '')
    const out = prog(age, span - 0.55, 0.55)
    const size = fitSize(ctx, text, land ? W * 0.7 : W * 0.84, land ? S * 0.2 : S * 0.17, 900)
    const base = H * (land ? 0.53 : 0.47)
    // 章节号（第几个章节页）
    const idx = scenes.filter((s) => s.row.kind === 'title' && s.t <= cur.t + 1e-6).length
    ctx.save()
    ctx.globalAlpha = 1 - cubicInOut(out)
    monoLine(ctx, `CHAPTER ${String(idx).padStart(2, '0')}${kicker ? `  ·  ${kicker}` : ''}`, W / 2, base - size * 1.25, S * 0.022, accentHex, prog(age, 0.15, 0.9), 'center')
    hairline(ctx, W / 2 - S * 0.16, base + size * 0.32, S * 0.32, prog(age, 0.35, 0.8), rgba('#ffffff', 0.55), 'center', Math.max(1.5, S * 0.002))
    ctx.restore()
    riseLine(ctx, text, W / 2, base, size, { weight: 900, color: '#ffffff', k: prog(age, 0.2, 1.0), out, track: size * 0.04 })
  }
  if (cur && cur.row.kind === 'quote' && wQuote > 0.001) {
    const row = cur.row
    const out = prog(age, span - 0.55, 0.55)
    const maxW = land ? W * 0.66 : W * 0.8
    const size = land ? S * 0.075 : S * 0.068
    ctx.save()
    ctx.font = font(size, 700, SERIF)
    const lines = wrap(ctx, row.text, maxW, 4)
    ctx.restore()
    const lh = size * 1.42
    const top = H * 0.5 - (lines.length * lh) / 2 + size * 0.6
    // 大引号垫在后面
    ctx.save()
    ctx.globalAlpha = 0.5 * expoOut(prog(age, 0, 0.8)) * (1 - cubicInOut(out))
    ctx.font = font(size * 5, 900, SERIF)
    ctx.fillStyle = accentHex
    ctx.textBaseline = 'alphabetic'
    ctx.textAlign = 'left'
    ctx.fillText('“', (W - maxW) / 2 - size * 0.9, top + size * 2.2)
    ctx.restore()
    lines.forEach((ln, i) => {
      riseLine(ctx, ln, (W - maxW) / 2, top + i * lh, size, { weight: 700, family: SERIF, color: '#f6f1e8', k: prog(age, 0.25 + i * 0.22, 0.9), out, track: size * 0.02, align: 'left' })
    })
    if (row.note) {
      ctx.save()
      ctx.globalAlpha = 1 - cubicInOut(out)
      const ny = top + lines.length * lh + size * 0.2
      hairline(ctx, (W - maxW) / 2, ny, S * 0.05, prog(age, 0.6, 0.6), accentHex, 'left')
      monoLine(ctx, row.note, (W - maxW) / 2 + S * 0.07, ny, S * 0.022, '#d9d4cb', prog(age, 0.7, 0.8))
      ctx.restore()
    }
  }

  // ⑦ 姓名条（和别的同时出现）
  const nameHold = clamp(wnum(v, 'nameHold', 3.6), 1, 30)
  for (const r of rows) {
    if (r.kind !== 'name' || t < r.t || t > r.t + nameHold) continue
    const a2 = t - r.t
    const out = prog(a2, nameHold - 0.5, 0.5)
    const x = land ? W * 0.06 : W * 0.08
    const y = land ? H * 0.72 : H * 0.68
    const size = S * (land ? 0.05 : 0.055)
    // 背后一团暗（左边浓、往右散）
    ctx.save()
    const ga = 0.55 * expoOut(prog(a2, 0, 0.5)) * (1 - cubicInOut(out))
    const g = ctx.createLinearGradient(0, 0, W * 0.75, 0)
    g.addColorStop(0, `rgba(0,0,0,${ga.toFixed(3)})`)
    g.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, y - size * 1.5, W * 0.75, size * 2.9)
    ctx.restore()
    // 竖线长出来
    const bk = expoOut(prog(a2, 0.05, 0.5)) * (1 - cubicInOut(out))
    ctx.fillStyle = accentHex
    ctx.fillRect(x, y - size * 1.0, Math.max(3, S * 0.005), size * 1.75 * bk)
    riseLine(ctx, r.text, x + S * 0.03, y, size, { weight: 800, color: '#ffffff', k: prog(a2, 0.15, 0.8), out, track: size * 0.02, align: 'left', shadow: 0.6 })
    if (r.note) {
      ctx.save()
      ctx.globalAlpha = 1 - cubicInOut(out)
      monoLine(ctx, r.note, x + S * 0.032, y + size * 0.55, S * 0.022, rgba('#ffffff', 0.78), prog(a2, 0.4, 0.8))
      ctx.restore()
    }
  }

  // ⑧ 字幕：逐字点亮
  const sub = boolParam(v, 'subs', true) ? wstr(v, '__sub', '').trim() : ''
  if (sub && wTitle < 0.5 && wQuote < 0.5) {
    const subT = Math.max(0, wnum(v, '__subT', 0))
    const subD = Math.max(0.3, wnum(v, '__subD', 2))
    const size = clamp(wnum(v, 'subSize', 0.05), 0.02, 0.1) * S
    ctx.save()
    ctx.font = font(size, 700)
    const lines = wrap(ctx, sub, W * 0.84, 2)
    const total = lines.reduce((n, l) => n + Array.from(l).length, 0)
    const spoken = total * c01(subT / (subD * 0.92))
    const yBase = (land ? H * 0.9 : H * 0.835) - (lines.length - 1) * size * 1.3
    const enter = expoOut(subT / 0.22)
    ctx.textBaseline = 'alphabetic'
    ctx.shadowColor = 'rgba(0,0,0,0.6)'
    ctx.shadowBlur = size * 0.35
    ctx.shadowOffsetY = size * 0.05
    let n0 = 0
    lines.forEach((ln, li) => {
      const chars = Array.from(ln)
      const widths = chars.map((c) => ctx.measureText(c).width)
      const track = size * 0.03
      const lw = widths.reduce((a, b) => a + b, 0) + track * Math.max(0, chars.length - 1)
      let x = W / 2 - lw / 2
      const y = yBase + li * size * 1.3 + (1 - enter) * size * 0.35
      chars.forEach((c, i) => {
        const idx = n0 + i
        const lit = c01(spoken - idx + 1)
        ctx.globalAlpha = enter * (0.58 + 0.42 * lit)
        ctx.fillStyle = '#ffffff'
        ctx.fillText(c, x, y)
        x += (widths[i] ?? 0) + track
      })
      n0 += chars.length
    })
    ctx.restore()
  }

  // ⑨ 角标 + 进度线
  const brand = wstr(v, 'brand', '').trim()
  if (brand) {
    ctx.save()
    ctx.globalAlpha = 0.85 * (1 - wFull * 0.6)
    ctx.fillStyle = accentHex
    ctx.fillRect(S * 0.05, S * 0.06 - S * 0.007, S * 0.014, S * 0.014)
    monoLine(ctx, brand, S * 0.075, S * 0.06, S * 0.02, '#ffffff', 1)
    ctx.restore()
  }
  if (boolParam(v, 'progress', true)) {
    const ph = Math.max(2, S * 0.003)
    ctx.fillStyle = 'rgba(255,255,255,0.14)'
    ctx.fillRect(0, H - ph, W, ph)
    ctx.fillStyle = accentHex
    ctx.fillRect(0, H - ph, W * c01(t / dur), ph)
  }

  // ⑩ 后期：快推的径向动感模糊 + 色散、换场景的光扫、高光柔光、暗角、颗粒
  const sceneEdge = scenes.reduce((m, s) => Math.max(m, 1 - Math.abs(t - s.t) / 0.35), 0)
  const whip = Math.max(punchVel, kind === 'mat' && cur?.row.kind === 'mat' && cur.row.mode === 'full' ? Math.max(0, 1 - age / 0.4) * 0.6 : 0)
  if (whip > 0.02) {
    const cp = scratch('er1s2-post', W, H)
    if (cp) {
      cp.g.drawImage(ctx.canvas, 0, 0)
      ctx.save()
      const steps = 6
      for (let i = 1; i <= steps; i += 1) {
        const s = 1 + whip * 0.022 * i
        ctx.globalAlpha = 0.5 / (i + 1)
        ctx.setTransform(s, 0, 0, s, fcx * (1 - s), fcy * (1 - s))
        ctx.drawImage(cp.cv, 0, 0)
      }
      ctx.restore()
      // 色散：红、蓝两路往外错开一点
      const off = whip * S * 0.006
      if (off > 0.6) {
        ctx.save()
        ctx.globalCompositeOperation = 'lighter'
        ctx.globalAlpha = 0.22 * whip
        const tint = scratch('er1s2-tint', W, H)
        if (tint) {
          for (const [col, dx] of [['#ff0000', -off], ['#0044ff', off]] as Array<[string, number]>) {
            tint.g.clearRect(0, 0, W, H)
            tint.g.globalCompositeOperation = 'source-over'
            tint.g.drawImage(cp.cv, 0, 0)
            tint.g.globalCompositeOperation = 'multiply'
            tint.g.fillStyle = col
            tint.g.fillRect(0, 0, W, H)
            tint.g.globalCompositeOperation = 'destination-in'
            tint.g.drawImage(cp.cv, 0, 0)
            ctx.drawImage(tint.cv, dx, 0)
          }
        }
        ctx.restore()
      }
    }
  }
  // 换场景那一下：一道柔光从左上扫到右下
  if (sceneEdge > 0.02) {
    ctx.save()
    ctx.globalCompositeOperation = 'screen'
    const near = scenes.reduce((best, s) => (Math.abs(t - s.t) < Math.abs(t - best) ? s.t : best), -99)
    const p = c01((t - near + 0.35) / 0.7)
    const x = -W * 0.4 + p * W * 1.8
    const g = ctx.createLinearGradient(x - S * 0.35, 0, x + S * 0.35, H * 0.4)
    g.addColorStop(0, 'rgba(255,190,120,0)')
    g.addColorStop(0.5, `rgba(255,214,170,${(0.28 * sceneEdge).toFixed(3)})`)
    g.addColorStop(1, 'rgba(255,190,120,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, H)
    ctx.restore()
  }
  // 快推顶点一点点闪白
  if (punchVel > 0.6) {
    ctx.save()
    ctx.globalAlpha = (punchVel - 0.6) * 0.18
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, W, H)
    ctx.restore()
  }
  // 高光柔光：缩到四分之一、模糊、筛色叠回去（只有亮的地方会发光）
  const bloom = c01(wnum(v, 'bloom', 0.45))
  if (bloom > 0.01) {
    const q = scratch('er1s2-bloom', W / 4, H / 4)
    if (q) {
      q.g.filter = `brightness(0.9) contrast(1.6) blur(${(S / 4) * 0.012}px)`
      q.g.drawImage(ctx.canvas, 0, 0, W / 4, H / 4)
      ctx.save()
      ctx.globalCompositeOperation = 'screen'
      ctx.globalAlpha = 0.32 * bloom
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(q.cv, 0, 0, W, H)
      ctx.restore()
    }
  }
  const vig = c01(wnum(v, 'vignette', 0.55))
  if (vig > 0.01) {
    const g = ctx.createRadialGradient(W / 2, H * 0.46, S * 0.35, W / 2, H / 2, Math.hypot(W, H) * 0.6)
    g.addColorStop(0, 'rgba(0,0,0,0)')
    g.addColorStop(1, `rgba(0,0,0,${(0.62 * vig).toFixed(3)})`)
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, H)
  }
  const gr = c01(wnum(v, 'grain', 0.5))
  const tile = gr > 0.01 ? grain() : null
  if (tile) {
    ctx.save()
    ctx.globalCompositeOperation = 'overlay'
    ctx.globalAlpha = 0.14 * gr
    const pat = ctx.createPattern(tile, 'repeat')
    if (pat) {
      const ox = Math.floor(hash(Math.floor(t * 24)) * 256)
      const oy = Math.floor(hash(Math.floor(t * 24) + 7) * 256)
      ctx.translate(-ox, -oy)
      ctx.fillStyle = pat
      ctx.fillRect(0, 0, W + 256, H + 256)
    }
    ctx.restore()
  }
  ctx.restore()
}

export const ER1S2_PAINTERS: Record<string, Eb3Painter> = { [ID]: paintEr1s2 }

/** 效果面板缩略图 */
export function paintEr1s2Thumb(ctx: CanvasRenderingContext2D, id: string, width: number, height: number): boolean {
  if (id !== ID) return false
  const W = width
  const H = height
  const S = Math.min(W, H)
  ctx.save()
  const g = ctx.createLinearGradient(0, 0, W * 0.3, H)
  g.addColorStop(0, '#1d2a33')
  g.addColorStop(1, '#3a2a1c')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)
  ctx.font = font(S * 0.34, 900)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = 'rgba(255,255,255,0.92)'
  ctx.fillText('光影', W / 2, H * 0.52)
  // 人的剪影压在字前面
  ctx.fillStyle = '#0d0f12'
  ctx.beginPath()
  ctx.ellipse(W / 2, H * 0.5, S * 0.11, S * 0.14, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.beginPath()
  ctx.ellipse(W / 2, H * 1.0, S * 0.32, S * 0.36, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#f2b552'
  ctx.fillRect(W * 0.42, H * 0.2, W * 0.16, Math.max(1, S * 0.01))
  ctx.font = font(S * 0.07, 600, MONO)
  ctx.fillStyle = '#f2b552'
  ctx.fillText('CHAPTER 01', W / 2, H * 0.16)
  ctx.restore()
  return true
}
