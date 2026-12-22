/**
 * 东方电影风标题（参考「文字-贴纸 / 十六格东方电影风标题海报拼贴」）的共用画法：
 * 贴纸「电影标题」（stickerPack/film.ts）和视频效果「文字遮罩」（fxFilmMask.ts）用的是同一份。
 *
 * 一块标题 = 主标题 + 疏排英文 + 「— 副标题 —」+ 朱红小印 + 竖排侧注 + 拖笔（长竖 / 横扫）。
 * - 主标题默认是毛笔书法：按笔画一笔一笔写（handLetter 笔画引擎，汉字笔画数据由宿主注入），
 *   用户没装毛笔字库也是毛笔字；也可以换成细宋 / 楷体字库字。
 * - 书法标题的章法：之 / 的 / 与 这类虚字写小、往下沉；首字可以放大；每个字微微歪一点、大小差一点；
 *   两行错落（第二行往右让一个字）、竖排（多列从右往左）、竖排阶梯（一字一级往右下走）。
 *
 * 坐标：本地单位，标题块中心在原点（调用方先 translate / scale 好）；kpx = 1 个本地单位是多少设备像素
 * （阴影、发光不跟变换走，要乘它）。时间：秒（t = 标题出现后的秒数；still = 静帧，一切都写完）。
 */
import { handSpec, handStrokeCount, paintHandText } from './handLetter'
import { swash } from './layoutPb/els'
import { F, font, rgba } from './stickerPack/kit'

type C = CanvasRenderingContext2D

export type FilmFace = 'brush' | 'song' | 'kai'
export type FilmLay = 'row' | 'two' | 'col' | 'stair'
/** 印章位置：end 末字右下 / row1 第一行末字右下 / start 首字左上 / below 竖排列下 / next 紧挨着上一枚 */
export type FilmSealAt = 'end' | 'row1' | 'start' | 'below' | 'next'
/** 拖笔：第 at 个字甩出一笔长竖（v）或往左的横扫（h），len 是字号的几倍 */
export type FilmTail = { at: number; dir: 'v' | 'h'; len: number } | null

export const FILM_FACES: Array<[FilmFace, string]> = [
  ['brush', '毛笔书法（一笔一笔写）'],
  ['song', '细宋体'],
  ['kai', '楷体']
]
export const FILM_LAYS: Array<[FilmLay, string]> = [
  ['row', '横排（换行 = 多行居中）'],
  ['two', '两行错落'],
  ['col', '竖排（换行 = 换列）'],
  ['stair', '竖排阶梯']
]

export type FilmSpec = {
  text: string
  face: FilmFace
  lay: FilmLay
  /** 主标题字号（本地单位） */
  size: number
  /** 首字放大倍数 */
  big: number
  ink: string
  /** 渐变终色（每个字自上而下），'' = 不渐变 */
  ink2: string
  /** 毛笔字外描边，'' = 不描 */
  edge: string
  /** 飞白 0..1 */
  dry: number
  /** 笔画粗细倍数 */
  weight: number
  /** 外发光（字号的倍数）与颜色 */
  glow: number
  glowColor: string
  /** 落影浓度 0..1（深底配黑影、浅底配白晕） */
  shadow: number
  shadowColor: string
  /** 宋体字重 */
  fontWeight: number
  en: string
  enInk: string
  sub: string
  subInk: string
  /** 副标里 *星号* 段的颜色 */
  subAccent: string
  /** 印章字，「/」分隔两枚 */
  seal: string
  sealAt: FilmSealAt[]
  sealColor: string
  side: string
  sideInk: string
  tail: FilmTail
  seed: number
  /** 只画主标题（文字遮罩用）：白色实心、不画落影 / 发光 / 描边，也不画英文 / 副标 / 印章 / 侧注 */
  maskOnly: boolean
}

export function filmSpec(p: Partial<FilmSpec>): FilmSpec {
  return {
    text: '',
    face: 'brush',
    lay: 'row',
    size: 60,
    big: 1,
    ink: '#FFFFFF',
    ink2: '',
    edge: '',
    dry: 0.35,
    weight: 1.1,
    glow: 0,
    glowColor: '#FFFFFF',
    shadow: 0.45,
    shadowColor: '#000000',
    fontWeight: 300,
    en: '',
    enInk: '#FFFFFF',
    sub: '',
    subInk: '#FFFFFF',
    subAccent: '#F2B45A',
    seal: '',
    sealAt: ['end'],
    sealColor: '#C8241E',
    side: '',
    sideInk: '',
    tail: null,
    seed: 3,
    maskOnly: false,
    ...p
  }
}

// ── 小工具 ──────────────────────────────────────────────────────────

const TAU = Math.PI * 2
const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v)
const eo = (v: number): number => 1 - Math.pow(1 - clamp01(v), 3)
function hash(i: number, k: number): number {
  const x = Math.sin(i * 127.1 + k * 311.7 + 74.7) * 43758.5453123
  return x - Math.floor(x)
}
function spacing(c: C, px: number): void {
  const x = c as C & { letterSpacing?: string }
  if (typeof x.letterSpacing === 'string') x.letterSpacing = `${px}px`
}

/** 英文：古典罗马大写衬线（装了 Cinzel / Trajan 就用，Windows 上落到 Times New Roman） */
export const FILM_EN_FONT = '"Cinzel","Trajan Pro","Cormorant Garamond","Times New Roman",Georgia,serif'

const SMALL = new Set([...'之的与和及乎也而以于其兮'])
const CJK = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/

// ── 主标题排字 ──────────────────────────────────────────────────────

export type FilmGlyph = { ch: string; x: number; y: number; s: number; rot: number; i: number; row: number; t0: number; dur: number }
export type FilmBox = { x0: number; y0: number; x1: number; y1: number }

function rowsOf(spec: FilmSpec): string[] {
  const raw = spec.text.replace(/\r/g, '').trim()
  if (!raw) return []
  const lines = raw
    .split('\n')
    .map((r) => r.replace(/\s+/g, ''))
    .filter(Boolean)
  if (spec.lay === 'two') {
    if (lines.length >= 2) return [lines[0], lines.slice(1).join('')]
    const ch = [...lines[0]]
    if (ch.length < 2) return lines
    const h = Math.ceil(ch.length / 2)
    return [ch.slice(0, h).join(''), ch.slice(h).join('')]
  }
  if (spec.lay === 'stair') return [lines.join('')]
  return lines
}

type Layout = { gl: FilmGlyph[]; box: FilmBox; writeSec: number }
const layoutCache = new Map<string, Layout>()

/** 主标题每个字的落位（本地单位，主标题外框中心在原点）+ 书写时间表 */
export function filmGlyphs(spec: FilmSpec): Layout {
  const key = `${spec.text}|${spec.face}|${spec.lay}|${spec.size}|${spec.big}|${spec.seed}`
  const hit = layoutCache.get(key)
  if (hit) return hit
  const S = spec.size
  const rows = rowsOf(spec)
  const total = rows.reduce((n, r) => n + [...r].length, 0)
  const vertical = spec.lay === 'col'
  // 虚字写小是书法章法；宋体 / 楷体字库字一样大（参考图「我们的地球」）
  const shrink = spec.face === 'brush'
  const gl: FilmGlyph[] = []
  let i = 0
  rows.forEach((row, ri) => {
    const items: FilmGlyph[] = []
    let pos = 0
    for (const ch of [...row]) {
      const small = shrink && total > 1 && SMALL.has(ch)
      const vary = 1 + (hash(i, spec.seed) - 0.5) * 0.08
      const s = S * (i === 0 ? spec.big : 1) * (small ? 0.7 : 1) * vary
      const latin = !CJK.test(ch)
      const adv = s * (latin ? 0.62 : vertical ? 0.98 : 0.92)
      const g: FilmGlyph = { ch, x: 0, y: 0, s, rot: (hash(i, spec.seed + 5) - 0.5) * 0.08, i, row: ri, t0: 0, dur: 0 }
      if (vertical) {
        g.y = pos + adv / 2
        g.x = small ? S * 0.04 : 0
      } else {
        g.x = pos + adv / 2
        // 虚字往下沉；放大的首字略往上提，让几个字的中线大致对齐
        g.y = small ? S * 0.14 : -(s - S) * 0.3
      }
      pos += adv
      items.push(g)
      i += 1
    }
    if (spec.lay === 'stair') {
      items.forEach((g, k) => {
        g.x = k * S * 0.5
        g.y = k * S * 1.02 + (g.y > S * 0.1 ? S * 0.08 : 0)
      })
    } else if (vertical) {
      items.forEach((g) => (g.x += -ri * S * 1.2))
    } else if (spec.lay === 'two') {
      const off = ri === 0 ? 0 : S * 0.95
      items.forEach((g) => {
        g.x += off
        g.y += (ri === 0 ? -0.56 : 0.56) * S
      })
    } else {
      items.forEach((g) => {
        g.x -= pos / 2
        g.y += ri * S * 1.12
      })
    }
    gl.push(...items)
  })
  const box: FilmBox = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }
  for (const g of gl) {
    box.x0 = Math.min(box.x0, g.x - g.s * 0.5)
    box.x1 = Math.max(box.x1, g.x + g.s * 0.5)
    box.y0 = Math.min(box.y0, g.y - g.s * 0.5)
    box.y1 = Math.max(box.y1, g.y + g.s * 0.5)
  }
  if (!gl.length) Object.assign(box, { x0: 0, y0: 0, x1: 0, y1: 0 })
  const dx = -(box.x0 + box.x1) / 2
  const dy = -(box.y0 + box.y1) / 2
  for (const g of gl) {
    g.x += dx
    g.y += dy
  }
  box.x0 += dx
  box.x1 += dx
  box.y0 += dy
  box.y1 += dy
  // 书写时间表：毛笔按笔画数（每笔 ≈ 0.042 秒），字和字之间稍微叠一点；字库字逐字浮现，叠得多
  const brush = spec.face === 'brush'
  let acc = 0
  for (const g of gl) {
    const n = brush && CJK.test(g.ch) ? handStrokeCount(g.ch) : 3
    g.dur = brush ? Math.min(0.66, Math.max(0.28, 0.12 + n * 0.042)) : 0.42
    g.t0 = acc
    acc += g.dur * (brush ? 0.86 : 0.42)
  }
  const last = gl[gl.length - 1]
  const out: Layout = { gl, box, writeSec: last ? last.t0 + last.dur : 0 }
  layoutCache.set(key, out)
  if (layoutCache.size > 48) {
    const first = layoutCache.keys().next()
    if (!first.done) layoutCache.delete(first.value)
  }
  return out
}

// ── 整块的版面 ──────────────────────────────────────────────────────

export type FilmSealPlan = { str: string; x: number; y: number; w: number; h: number; t0: number }
export type FilmPlan = {
  gl: FilmGlyph[]
  /** 主标题字的外框 */
  box: FilmBox
  /** 连英文 / 副标 / 印章 / 侧注在内的外框 */
  all: FilmBox
  /** 主标题写完的时刻（秒，含开头 0.08 秒的停顿） */
  writeEnd: number
  en: { x: number; y: number; size: number; align: CanvasTextAlign } | null
  sub: { x: number; y: number; size: number; w: number } | null
  seals: FilmSealPlan[]
  side: { x: number; y: number; size: number } | null
  /** 画的时候先平移这么多：整块外框（all）的中心落在原点。坐标都是平移前的 */
  off: { x: number; y: number }
}

const T0 = 0.08
const sealW = (n: number, h: number): number => (n === 2 ? h * 0.56 : h)

function measure(c: C, str: string, size: number, family: string, weight: number, sp: number): number {
  c.font = font(size, family, weight)
  spacing(c, sp)
  const w = c.measureText(str).width - sp
  spacing(c, 0)
  return Math.max(0, w)
}

/** 算一块标题各个件摆在哪（不画）。量英文 / 副标宽度要用 ctx */
export function planFilm(c: C, spec: FilmSpec): FilmPlan {
  const L = filmGlyphs(spec)
  const S = spec.size
  const gl = L.gl
  const box = { ...L.box }
  const all = { ...L.box }
  const grow = (x0: number, y0: number, x1: number, y1: number): void => {
    all.x0 = Math.min(all.x0, x0)
    all.y0 = Math.min(all.y0, y0)
    all.x1 = Math.max(all.x1, x1)
    all.y1 = Math.max(all.y1, y1)
  }
  const writeEnd = T0 + L.writeSec
  const plan: FilmPlan = { gl, box, all, writeEnd, en: null, sub: null, seals: [], side: null, off: { x: 0, y: 0 } }
  if (!gl.length || spec.maskOnly) return plan
  c.save()
  // 拖笔占的地方
  const tg = spec.tail ? gl[Math.min(gl.length - 1, Math.max(0, spec.tail.at))] : null
  if (tg && spec.tail) {
    if (spec.tail.dir === 'v') grow(tg.x - tg.s * 0.2, tg.y, tg.x + tg.s * 0.2, tg.y + tg.s * (0.3 + spec.tail.len))
    else grow(tg.x - tg.s * (0.5 + spec.tail.len), tg.y, tg.x + tg.s * 0.45, tg.y + tg.s * 0.6)
  }
  // 印章
  const parts = spec.seal
    .split(/[/|]/)
    .map((x) => x.replace(/\s+/g, ''))
    .filter(Boolean)
  let prev: FilmSealPlan | null = null
  parts.slice(0, 2).forEach((str, k) => {
    const n = Math.min(4, [...str].length)
    const h = S * (n === 1 ? 0.22 : n === 2 ? 0.32 : 0.3)
    const w = sealW(n, h)
    const at = spec.sealAt[Math.min(k, spec.sealAt.length - 1)] ?? 'end'
    const lastOfRow = (row: number): FilmGlyph => {
      const list = gl.filter((g) => g.row === row)
      return list[list.length - 1] ?? gl[gl.length - 1]
    }
    let x = 0
    let y = 0
    if (at === 'next' && prev) {
      x = prev.x + prev.w / 2 + w / 2 + S * 0.05
      y = prev.y + S * 0.06
    } else if (at === 'start') {
      const g = gl[0]
      x = g.x - g.s * 0.52 - w / 2
      y = g.y - g.s * 0.28
    } else if (at === 'below') {
      const list = gl.filter((g) => g.row === 0)
      const g = list[list.length - 1] ?? gl[gl.length - 1]
      x = g.x
      y = g.y + g.s * 0.5 + h * 0.75
    } else {
      const g = at === 'row1' ? lastOfRow(0) : gl[gl.length - 1]
      x = g.x + g.s * 0.5 + w * 0.62
      y = g.y + g.s * 0.2
    }
    const seal: FilmSealPlan = { str, x, y, w, h, t0: writeEnd + 0.12 + k * 0.16 }
    plan.seals.push(seal)
    grow(x - w / 2, y - h / 2, x + w / 2, y + h / 2)
    prev = seal
  })
  // 竖排侧注：在主标题左边，竖向居中
  const side = spec.side.replace(/\s*\n\s*/g, '')
  if (side) {
    const size = S * 0.2
    const x = box.x0 - S * 0.42
    const y = (box.y0 + box.y1) / 2
    plan.side = { x, y, size }
    const n = [...side].length
    const half = ((n - 1) * size * 1.3) / 2 + size * 1.7
    grow(x - size * 0.6, y - half, x + size * 0.6, y + half)
  }
  // 英文 / 副标：排在主标题（连印章）下面；阶梯排法的英文放在首字左边
  let y = Math.max(box.y1, ...plan.seals.map((s) => s.y + s.h / 2 - S * 0.1))
  // 中间字的长竖拖下来：英文 / 副标排到竖的下面（首字的竖在最左边，下面改成往右让开）
  if (tg && spec.tail?.dir === 'v' && tg.i > 0) y = Math.max(y, tg.y + tg.s * (0.3 + spec.tail.len) - S * 0.2)
  /** 英文 / 副标最宽多少（主标题宽的 1.12 倍，至少 2.6 个字号） */
  const cap = Math.max((box.x1 - box.x0) * 1.12, S * 2.6)
  const en = spec.en.trim()
  if (en) {
    const lines = en.split('\n')
    if (spec.lay === 'stair' && gl.length > 1) {
      const size = S * 0.22
      const w = Math.max(...lines.map((l) => measure(c, l, size, FILM_EN_FONT, 500, size * 0.38)))
      const g = gl[0]
      const x = g.x - g.s * 0.62
      const yy = g.y + g.s * 0.52 - ((lines.length - 1) * size * 1.4) / 2
      plan.en = { x, y: yy, size, align: 'right' }
      grow(x - w, yy - size, x, yy + (lines.length - 1) * size * 1.4 + size)
    } else {
      // 英文比主标题宽太多就缩字号（最多缩到六成），别让一行英文把整块撑大
      let size = S * 0.19
      const w0 = Math.max(...lines.map((l) => measure(c, l, size, FILM_EN_FONT, 500, size * 0.38)))
      if (w0 > cap) size *= Math.max(0.6, cap / w0)
      const yy = y + S * 0.3 + size * 0.5
      plan.en = { x: 0, y: yy, size, align: 'center' }
      y = yy + (lines.length - 1) * size * 1.4 + size * 0.5
    }
  }
  const sub = spec.sub.trim()
  let subHalf = 0
  if (sub) {
    let size = S * 0.24
    const w0 = measure(c, sub.replace(/\*/g, ''), size, F.song, 600, size * 0.3)
    if (w0 > cap * 0.8) size *= Math.max(0.65, (cap * 0.8) / w0)
    const w = measure(c, sub.replace(/\*/g, ''), size, F.song, 600, size * 0.3)
    const yy = y + S * (plan.en && plan.en.align === 'center' ? 0.3 : 0.36) + size * 0.5
    plan.sub = { x: 0, y: yy, size, w }
    subHalf = w / 2 + size * 2.6
  }
  // 首字的长竖拖到英文 / 副标那一带时，英文和副标整体往右让开（参考图「中国风」：竖在左、字在右）
  if (tg && spec.tail?.dir === 'v' && tg.i === 0 && gl.length > 1) {
    const tx = tg.x + tg.s * 0.2
    const tailEnd = tg.y + tg.s * (0.3 + spec.tail.len)
    let dx = 0
    if (plan.en && plan.en.align === 'center' && plan.en.y - plan.en.size < tailEnd) {
      const w = Math.max(...en.split('\n').map((l) => measure(c, l, plan.en!.size, FILM_EN_FONT, 500, plan.en!.size * 0.38)))
      dx = Math.max(dx, tx - (plan.en.x - w / 2))
    }
    let dxSub = 0
    if (plan.sub && plan.sub.y - plan.sub.size < tailEnd) dxSub = tx + plan.sub.size * 0.4 + subHalf
    dx = Math.min(Math.max(dx, dxSub > 0 ? Math.min(dxSub, dx + S * 0.5) : 0), S * 1.4)
    if (dx > 0) {
      if (plan.en && plan.en.align === 'center') plan.en.x += dx
      if (plan.sub) plan.sub.x += Math.min(Math.max(dx, dxSub), S * 1.4)
    }
  }
  if (plan.en && plan.en.align === 'center') {
    const w = Math.max(...en.split('\n').map((l) => measure(c, l, plan.en!.size, FILM_EN_FONT, 500, plan.en!.size * 0.38)))
    const n = en.split('\n').length
    grow(plan.en.x - w / 2, plan.en.y - plan.en.size * 0.6, plan.en.x + w / 2, plan.en.y + (n - 1) * plan.en.size * 1.4 + plan.en.size * 0.6)
  }
  if (plan.sub) grow(plan.sub.x - subHalf, plan.sub.y - plan.sub.size * 0.7, plan.sub.x + subHalf, plan.sub.y + plan.sub.size * 0.7)
  c.restore()
  // 整块（连英文 / 副标 / 印章 / 侧注）居中到原点
  plan.off = { x: -(all.x0 + all.x1) / 2, y: -(all.y0 + all.y1) / 2 }
  return plan
}

// ── 件 ──────────────────────────────────────────────────────────────

function glyphShadow(c: C, spec: FilmSpec, s: number, kpx: number): void {
  if (spec.maskOnly || spec.shadow <= 0 || spec.glow > 0) return
  c.shadowColor = rgba(spec.shadowColor, Math.min(1, spec.shadow))
  c.shadowBlur = s * 0.1 * kpx
  c.shadowOffsetX = 0
  c.shadowOffsetY = s * 0.03 * kpx
}

/** 一个毛笔字：handLetter 按笔画写到 write（0..1） */
function brushGlyph(c: C, spec: FilmSpec, g: FilmGlyph, write: number, time: number, kpx: number): void {
  const mask = spec.maskOnly
  const hs = handSpec({
    text: g.ch,
    size: g.s,
    style: 'brush',
    fill: mask ? '#FFFFFF' : spec.ink,
    fill2: mask ? '' : spec.ink2,
    dry: mask ? Math.min(spec.dry, 0.3) : spec.dry,
    weight: spec.weight,
    taper: 0.92,
    jitter: 0.0025,
    spacing: 0,
    seed: spec.seed * 17 + g.i * 7 + 1,
    reveal: 'stroke',
    edge: mask ? '' : spec.edge,
    edgeWidth: 0.03,
    glow: mask ? 0 : spec.glow,
    glowColor: spec.glowColor
  })
  glyphShadow(c, spec, g.s, kpx)
  paintHandText(c, hs, { write, time })
}

/** 一个字库字（细宋 / 楷体）：淡入 + 微微上浮 + 由大到正 */
function fontGlyph(c: C, spec: FilmSpec, g: FilmGlyph, write: number, kpx: number): void {
  const k = eo(write)
  if (k <= 0) return
  const mask = spec.maskOnly
  c.globalAlpha *= k
  c.translate(0, (1 - k) * g.s * 0.14)
  const sc = 1.08 - 0.08 * k
  c.scale(sc, sc)
  c.font = font(g.s, spec.face === 'kai' ? F.kai : F.song, spec.face === 'kai' ? 400 : spec.fontWeight)
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  let paint: string | CanvasGradient = mask ? '#FFFFFF' : spec.ink
  if (!mask && spec.ink2) {
    const gr = c.createLinearGradient(0, -g.s * 0.5, 0, g.s * 0.5)
    gr.addColorStop(0, spec.ink)
    gr.addColorStop(1, spec.ink2)
    paint = gr
  }
  if (!mask && spec.glow > 0) {
    c.shadowColor = spec.glowColor
    c.shadowBlur = spec.glow * g.s * kpx
  } else glyphShadow(c, spec, g.s, kpx)
  c.fillStyle = paint
  c.fillText(g.ch, 0, g.s * 0.03)
}

/** 拖笔（长竖 / 往左横扫）：笔头圆钝、越拖越细、收笔出尖，k 从起笔扫到收笔 */
function tailStroke(c: C, spec: FilmSpec, g: FilmGlyph, k: number, t: number, still: boolean, kpx: number): void {
  if (!spec.tail || k <= 0) return
  const G = { c, u: 1, t, still }
  const col = spec.maskOnly ? '#FFFFFF' : spec.ink
  c.save()
  glyphShadow(c, spec, g.s, kpx)
  if (spec.tail.dir === 'v') {
    swash(G, g.x + g.s * 0.02, g.y + g.s * 0.26, g.x - g.s * 0.06, g.y + g.s * (0.3 + spec.tail.len), col, k, g.s * 0.115 * spec.weight, -0.12)
  } else {
    swash(G, g.x + g.s * 0.38, g.y + g.s * 0.4, g.x - g.s * (0.5 + spec.tail.len), g.y + g.s * 0.5, col, k, g.s * 0.12 * spec.weight, 0.3)
  }
  c.restore()
}

/** 朱红印章（白文）：1 字方印、2 字竖条、3–4 字方印（从右列读起），k 盖下去（由大到正、落定） */
export function paintFilmSeal(c: C, str: string, x: number, y: number, h: number, col: string, k: number, seed = 3): void {
  const chars = [...str.replace(/\s+/g, '')].slice(0, 4)
  if (!chars.length || k <= 0) return
  const n = chars.length
  const w = sealW(n, h)
  const kk = clamp01(k)
  const pop = 1 + 0.45 * (1 - eo(kk))
  c.save()
  c.translate(x, y)
  c.rotate((hash(seed, 9) - 0.5) * 0.06)
  c.scale(pop, pop)
  c.globalAlpha *= Math.min(1, kk * 2.4)
  // 印面：四边微抖、角上略圆
  const r = Math.min(w, h) * 0.09
  c.beginPath()
  const pts: Array<[number, number]> = []
  const N = 6
  for (let i = 0; i < N; i += 1) pts.push([-w / 2 + r + ((w - 2 * r) * i) / (N - 1), -h / 2 + (hash(i, seed) - 0.5) * h * 0.025])
  for (let i = 0; i < N; i += 1) pts.push([w / 2 + (hash(i + 10, seed) - 0.5) * w * 0.03, -h / 2 + r + ((h - 2 * r) * i) / (N - 1)])
  for (let i = 0; i < N; i += 1) pts.push([w / 2 - r - ((w - 2 * r) * i) / (N - 1), h / 2 + (hash(i + 20, seed) - 0.5) * h * 0.025])
  for (let i = 0; i < N; i += 1) pts.push([-w / 2 + (hash(i + 30, seed) - 0.5) * w * 0.03, h / 2 - r - ((h - 2 * r) * i) / (N - 1)])
  pts.forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py)))
  c.closePath()
  c.fillStyle = col
  c.fill()
  // 白文：每个字撑满自己的格子
  const paper = '#FFF2E8'
  const cells: Array<[number, number, number, number]> =
    n === 1
      ? [[0, 0, w * 0.8, h * 0.8]]
      : n === 2
        ? [
          [0, -h * 0.235, w * 0.78, h * 0.42],
          [0, h * 0.235, w * 0.78, h * 0.42]
        ]
        : n === 3
          ? [
            [w * 0.23, -h * 0.235, w * 0.4, h * 0.42],
            [w * 0.23, h * 0.235, w * 0.4, h * 0.42],
            [-w * 0.23, 0, w * 0.4, h * 0.86]
          ]
          : [
            [w * 0.23, -h * 0.235, w * 0.4, h * 0.42],
            [w * 0.23, h * 0.235, w * 0.4, h * 0.42],
            [-w * 0.23, -h * 0.235, w * 0.4, h * 0.42],
            [-w * 0.23, h * 0.235, w * 0.4, h * 0.42]
          ]
  c.fillStyle = paper
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  chars.forEach((ch, i) => {
    const [cx, cy, cw, chh] = cells[i]
    const cs = Math.min(cw, chh)
    c.save()
    c.translate(cx, cy)
    c.scale(cw / cs, chh / cs)
    c.font = font(cs * 0.96, F.song, 900)
    c.fillText(ch, 0, cs * 0.05)
    c.restore()
  })
  // 印泥斑驳：几点没沾上印泥的露白
  c.globalAlpha *= 0.4
  for (let j = 0; j < 9; j += 1) {
    c.beginPath()
    c.arc((hash(j, seed + 1) - 0.5) * w * 0.86, (hash(j, seed + 2) - 0.5) * h * 0.86, Math.min(w, h) * 0.03 * (0.5 + hash(j, seed + 3)), 0, TAU)
    c.fill()
  }
  c.restore()
}

/** 「— 副标题 —」：宋体疏排，*星号* 段换强调色，两侧细线从字边往外拉出来 */
export function paintFilmSub(c: C, str: string, y: number, size: number, ink: string, accent: string, k: number, kpx: number, shadow = 0, shadowColor = '#000000', cx = 0): void {
  const raw = str.trim()
  if (!raw || k <= 0) return
  const segs: Array<{ s: string; hi: boolean }> = []
  let hi = false
  let cur = ''
  for (const ch of raw) {
    if (ch === '*') {
      if (cur) segs.push({ s: cur, hi })
      cur = ''
      hi = !hi
    } else cur += ch
  }
  if (cur) segs.push({ s: cur, hi })
  const sp = size * 0.3
  const kk = eo(k)
  c.save()
  c.globalAlpha *= kk
  c.font = font(size, F.song, 600)
  spacing(c, sp)
  const ws = segs.map((seg) => c.measureText(seg.s).width)
  const total = Math.max(0, ws.reduce((a, b) => a + b, 0) - sp)
  if (shadow > 0) {
    c.shadowColor = rgba(shadowColor, Math.min(1, shadow * 0.8))
    c.shadowBlur = size * 0.3 * kpx
  }
  c.textAlign = 'left'
  c.textBaseline = 'middle'
  let x = cx - total / 2
  segs.forEach((seg, i) => {
    c.fillStyle = seg.hi ? accent : ink
    c.fillText(seg.s, x, y + size * 0.04)
    x += ws[i]
  })
  spacing(c, 0)
  const L = size * 1.7 * kk
  const gap = size * 0.85
  c.strokeStyle = rgba(ink, 0.82)
  c.lineWidth = Math.max(0.6 / Math.max(0.01, kpx), size * 0.07)
  c.lineCap = 'butt'
  c.beginPath()
  c.moveTo(cx - total / 2 - gap, y)
  c.lineTo(cx - total / 2 - gap - L, y)
  c.moveTo(cx + total / 2 + gap, y)
  c.lineTo(cx + total / 2 + gap + L, y)
  c.stroke()
  c.restore()
}

/** 疏排英文（古典大写衬线）：字距慢慢拉开 + 淡入，可多行 */
export function paintFilmEn(c: C, str: string, x: number, y: number, size: number, ink: string, k: number, kpx: number, align: CanvasTextAlign = 'center', shadow = 0, shadowColor = '#000000'): void {
  const raw = str.trim()
  if (!raw || k <= 0) return
  const kk = eo(k)
  const sp = size * (0.22 + 0.16 * kk)
  c.save()
  c.globalAlpha *= kk
  c.font = font(size, FILM_EN_FONT, 500)
  spacing(c, sp)
  c.textAlign = align
  c.textBaseline = 'middle'
  c.fillStyle = ink
  if (shadow > 0) {
    c.shadowColor = rgba(shadowColor, Math.min(1, shadow * 0.8))
    c.shadowBlur = size * 0.35 * kpx
  }
  // 字距会在最后一个字后面也留一格：居中时往右挪半格，右对齐时往右挪一格
  const dx = align === 'center' ? sp / 2 : align === 'right' ? sp : 0
  raw.split('\n').forEach((line, i) => c.fillText(line, x + dx, y + i * size * 1.4))
  spacing(c, 0)
  c.restore()
}

/** 竖排侧注：宋体小字一字一行、逐字浮现，上下各一截细竖线 */
export function paintFilmSide(c: C, str: string, x: number, y: number, size: number, ink: string, k: number, kpx: number, shadow = 0, shadowColor = '#000000'): void {
  const chars = [...str.replace(/\s+/g, '')]
  if (!chars.length || k <= 0) return
  const n = chars.length
  const gap = size * 1.3
  const top = y - ((n - 1) * gap) / 2
  c.save()
  c.font = font(size, F.song, 600)
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillStyle = ink
  if (shadow > 0) {
    c.shadowColor = rgba(shadowColor, Math.min(1, shadow * 0.8))
    c.shadowBlur = size * 0.3 * kpx
  }
  chars.forEach((ch, i) => {
    const a = clamp01(k * (n + 2) - i)
    if (a <= 0) return
    c.globalAlpha = a
    c.fillText(ch, x, top + i * gap + (1 - a) * size * 0.3)
  })
  const kl = eo(k)
  c.globalAlpha = kl * 0.85
  c.strokeStyle = ink
  c.lineWidth = Math.max(0.6 / Math.max(0.01, kpx), size * 0.07)
  c.beginPath()
  c.moveTo(x, top - gap * 0.85)
  c.lineTo(x, top - gap * 0.85 - size * 1.3 * kl)
  c.moveTo(x, top + (n - 1) * gap + gap * 0.85)
  c.lineTo(x, top + (n - 1) * gap + gap * 0.85 + size * 1.3 * kl)
  c.stroke()
  c.restore()
}

// ── 整块 ────────────────────────────────────────────────────────────

export type FilmFrame = {
  /** 标题出现后的秒数（动作速度已乘进去） */
  t: number
  /** 真实秒数（毛笔字的手绘抖动用） */
  time: number
  still: boolean
}

/**
 * 画一整块标题（本地单位，标题块中心在原点）。顺序：竖排侧注（跟着书写）→ 主标题逐字书写 → 拖笔
 * → 英文字距拉开 → 副标 + 两侧细线 → 印章一枚一枚盖下去。返回版面（外框给调用方用）。
 */
export function paintFilmTitle(c: C, spec: FilmSpec, fr: FilmFrame, kpx: number): FilmPlan {
  const plan = planFilm(c, spec)
  if (!plan.gl.length) return plan
  c.save()
  c.translate(plan.off.x, plan.off.y)
  paintPlan(c, spec, plan, fr, kpx)
  c.restore()
  return plan
}

function paintPlan(c: C, spec: FilmSpec, plan: FilmPlan, fr: FilmFrame, kpx: number): void {
  const t = fr.still ? 1e6 : fr.t
  const brush = spec.face === 'brush'
  const shadow = spec.maskOnly ? 0 : spec.shadow
  if (plan.side && !spec.maskOnly) {
    paintFilmSide(c, spec.side, plan.side.x, plan.side.y, plan.side.size, spec.sideInk || spec.subInk, clamp01((t - 0.25) / Math.max(0.4, plan.writeEnd)), kpx, shadow, spec.shadowColor)
  }
  for (const g of plan.gl) {
    const write = fr.still ? 1 : (t - T0 - g.t0) / g.dur
    if (write <= 0) continue
    c.save()
    c.translate(g.x, g.y)
    if (g.rot) c.rotate(g.rot)
    if (brush && CJK.test(g.ch)) brushGlyph(c, spec, g, Math.min(1, write), fr.time, kpx)
    else fontGlyph(c, { ...spec, face: brush ? 'kai' : spec.face }, g, write, kpx)
    c.restore()
  }
  if (spec.tail) {
    const g = plan.gl[Math.min(plan.gl.length - 1, Math.max(0, spec.tail.at))]
    const k = fr.still ? 1 : eo((t - T0 - g.t0 - g.dur * 0.9) / 0.34)
    tailStroke(c, spec, g, k, fr.time, fr.still, kpx)
  }
  if (spec.maskOnly) return
  paintFilmExtras(c, spec, plan, fr, kpx, 1)
}

/** 英文 / 副标 / 印章（文字遮罩里这些是正常着色叠在上面的）。a = 整体不透明度 */
export function paintFilmExtras(c: C, spec: FilmSpec, plan: FilmPlan, fr: FilmFrame, kpx: number, a: number): void {
  if (a <= 0) return
  const t = fr.still ? 1e6 : fr.t
  const shadow = spec.shadow
  c.save()
  c.globalAlpha *= clamp01(a)
  if (plan.en) paintFilmEn(c, spec.en, plan.en.x, plan.en.y, plan.en.size, spec.enInk, fr.still ? 1 : (t - plan.writeEnd + 0.15) / 0.7, kpx, plan.en.align, shadow, spec.shadowColor)
  if (plan.sub) paintFilmSub(c, spec.sub, plan.sub.y, plan.sub.size, spec.subInk, spec.subAccent, fr.still ? 1 : (t - plan.writeEnd - 0.05) / 0.6, kpx, shadow, spec.shadowColor, plan.sub.x)
  plan.seals.forEach((s, i) => paintFilmSeal(c, s.str, s.x, s.y, s.h, spec.sealColor, fr.still ? 1 : (t - s.t0) / 0.3, spec.seed + i * 3))
  c.restore()
}

/** 只画主标题字（白色实心，给文字遮罩当蒙版）。坐标同 paintFilmTitle，用同一份版面 */
export function paintFilmGlyphs(c: C, spec: FilmSpec, plan: FilmPlan, fr: FilmFrame, kpx: number): void {
  paintPlan(c, { ...spec, maskOnly: true }, plan, fr, kpx)
}

/** 一整块标题什么时候全部出现完（秒）：给缩略图 / 效果时长参考 */
export function filmSettleSec(c: C, spec: FilmSpec): number {
  const plan = planFilm(c, spec)
  const sealEnd = plan.seals.length ? plan.seals[plan.seals.length - 1].t0 + 0.3 : 0
  return Math.max(plan.writeEnd + 0.7, sealEnd)
}
