/**
 * 视频效果「多层版式」第十七批：第二十种剪辑风格「漫画分格」（fx-eb3-panels）。
 *
 * 照参考图（黑白漫画分格 + 底下一行撑满的窄粗大字「TYPOGRAPHY」）提炼：
 * 整张是一个矩形：上面一大块是大小不一的矩形分格（细黑框、窄白缝），下面是一行和分格区**同宽**的大标题；
 * 分格里是主画面的不同裁切（全身 / 脸 / 眼睛 / 嘴，同一时刻的同一个人，像漫画一页的几格）和素材（图片 / 视频 / MG）；
 * 分格的版式不是固定的：隔几秒、讲到素材时整页重新分格（格子连续变形过去），有时整页只有一格主画面。
 * **字幕嵌在分格的缝里**：一条横缝撑开成字幕那么高，字就写在缝里（缝的位置挑不切过脸的那条，优先用版式里本来就有的横缝）。
 * 画面可以印成漫画网点（黑 / 网点 / 白 + 描线）、黑白或原色；纸上一层细颗粒。
 *
 * 眉头注释不 import 引擎（技能索引自检会把引擎换成桩），元件表照本文件写，改元件时一起改。
 */

import { withCards } from './fxEb3Cards'
import { trySubFx } from './fxEb3Subs'
import { boolParam, numParam as wnum, strParam as wstr, type MotionValues } from './motionParams'
import { effectFont } from './effectFonts'
import { easeInOut, easeOut, type Eb3EffectDef, type Eb3Painter } from './fxEb3'
import { B, C, I, R, Sel, T, clamp, clamp01, faceRect, frameOf, hash, pictOf, sec, timeOf, type Box, type Ctx, type FxItem, type Pict } from './fxWgKit'

export const EB3Q_EFFECT_ASSETS: Eb3EffectDef[] = [
  {
    id: 'fx-eb3-panels',
    name: '漫画分格（整片：上面大小不一的矩形分格装主画面的不同裁切 / 素材 / MG，版式隔几秒或讲到素材时连续变形；字幕嵌在格子缝里；下面一行同宽的大标题。加在口播片段上）',
    category: 'eb3',
    durationFrames: 300,
    params: [
      T('title', '下面的大标题（撑满整个宽度）', 'TYPOGRAPHY'),
      T('words', '标题区换成重点字（「秒 文字」用 | 分隔，停 hold 秒后换回标题；字前面加 % = 大数字卡（数字/说明）、> = 清单卡（a/b/c）、" = 金句卡、= = 对比卡（左/右））', ''),
      T('shots', '自己排版式（「秒 版式[@素材序号]」用 | 分隔；空 = 自动：隔 every 秒换一种，素材起点换带素材的版式）', ''),
      T('mains', '自动时只有主画面的版式轮着用（逗号分隔：solo / strip / stack / zoom / duo）', 'solo,strip,stack,zoom'),
      T('mlayouts', '自动时带素材的版式轮着用（逗号分隔：mtop / mside / mbig / mcorner / mfull）', 'mtop,mside,mbig,mcorner'),
      sec(R('every', '自动换版式的间隔（字幕缝跟着版式走，换得越勤画面越乱，4–6 秒最舒服）', 'anim', 1, 20, 0.1, 5)),
      sec(R('morph', '换版式变形用时', 'anim', 0.15, 1.5, 0.01, 0.5)),
      Sel('tone', '格子里的画面', 'look', 'manga', [
        ['manga', '漫画网点（黑 / 网点 / 白 + 描线）'],
        ['mono', '黑白'],
        ['color', '原色']
      ]),
      Sel('font', '标题字体', 'look', 'anton', [
        ['anton', '窄高粗体'],
        ['bebas', '窄体'],
        ['unbounded', '宽扁粗体'],
        ['heavy', '中文粗黑']
      ]),
      C('paper', '纸色', '#ebebe7'),
      C('ink', '墨色（框、字）', '#111111'),
      R('gutter', '格子缝宽（× 短边）', 'look', 0.006, 0.05, 0.001, 0.016),
      R('line', '描线多少（漫画网点时）', 'look', 0, 1, 0.01, 0.5),
      // 浅黄的香蕉站在浅紫背景前：亮度几乎一样，只按明暗描线会整只漂成白的。按颜色差再描一道轮廓（角色口播当主画面时 编排工具 自动开）
      { ...R('hueEdge', '按颜色差描轮廓（浅色角色和背景亮度接近时也描得出来；0 = 只按明暗）', 'look', 0, 1, 0.01, 0), when: [{ key: 'tone', not: ['color'] }] },
      R('grain', '纸面颗粒', 'look', 0, 1, 0.01, 0.4),
      B('border', '格子黑框', 'look', true),
      B('subs', '字幕嵌进格子缝（收时间线上的字幕）', 'look', true),
      ...Array.from({ length: 6 }, (_, i) => I(i ? `img${i + 1}` : 'img', `素材 ${i + 1}（进素材格，按素材起点换版式）`)),
      sec(R('hold', '一张素材 / 一个重点字最多停多久', 'anim', 0.8, 10, 0.01, 3))
    ]
  }
]

// 风格 23：同一套分格，格子平时是原色，只有入场 / 换版式的过渡是黑白网点
{
  const base = EB3Q_EFFECT_ASSETS[0]
  EB3Q_EFFECT_ASSETS.push({
    ...base,
    id: 'fx-eb3-cpanels',
    name: '彩色漫画分格（整片：和漫画分格同一套版式 / 字幕缝 / 同宽大标题，格子平时是原色，只在入场和换版式的过渡里印成黑白网点，过渡完显影回原色。加在口播片段上）',
    params: base.params.flatMap((pm) =>
      pm.key === 'tone'
        ? [
          Sel('tone', '过渡时的画面', 'look', 'manga', [
            ['manga', '漫画网点（黑 / 网点 / 白 + 描线）'],
            ['mono', '黑白']
          ]),
          sec(R('bw', '过渡完黑白再停多久（之后显影回原色）', 'anim', 0, 3, 0.01, 0.2))
        ]
        : [pm]
    )
  })
}

export const EB3Q_IDS: ReadonlySet<string> = new Set(EB3Q_EFFECT_ASSETS.map((item) => item.id))

type Tools = { values: (i: FxItem) => MotionValues; snapshot: (s: string, w: HTMLCanvasElement) => HTMLCanvasElement | null; image: (p: string) => CanvasImageSource | null }

// ── 版式库（竖屏的写法，[0,1]² 里的格子；横屏把 x / y 对调） ─────────────

/** crop：full 整个画面 / face 脸 / eyes 眼睛一条 / mouth 嘴和手 / mat 素材 */
type Crop = 'full' | 'face' | 'eyes' | 'mouth' | 'mat'
type Cell = { x: number; y: number; w: number; h: number; crop: Crop }
const c = (x: number, y: number, w: number, h: number, crop: Crop): Cell => ({ x, y, w, h, crop })

const LAYOUTS: Record<string, Cell[]> = {
  solo: [c(0, 0, 1, 1, 'full')],
  duo: [c(0, 0, 1, 0.62, 'full'), c(0, 0.62, 1, 0.38, 'eyes')],
  strip: [c(0, 0, 0.36, 1, 'full'), c(0.36, 0, 0.3, 0.42, 'eyes'), c(0.36, 0.42, 0.3, 0.58, 'mouth'), c(0.66, 0, 0.34, 1, 'face')],
  stack: [c(0, 0, 1, 0.6, 'full'), c(0, 0.6, 0.48, 0.4, 'eyes'), c(0.48, 0.6, 0.52, 0.4, 'mouth')],
  zoom: [c(0, 0, 0.62, 1, 'face'), c(0.62, 0, 0.38, 0.46, 'eyes'), c(0.62, 0.46, 0.38, 0.54, 'full')],
  mtop: [c(0, 0, 1, 0.48, 'mat'), c(0, 0.48, 1, 0.52, 'full')],
  mside: [c(0, 0, 0.56, 1, 'full'), c(0.56, 0, 0.44, 0.6, 'mat'), c(0.56, 0.6, 0.44, 0.4, 'face')],
  mbig: [c(0, 0, 1, 0.64, 'mat'), c(0, 0.64, 0.5, 0.36, 'face'), c(0.5, 0.64, 0.5, 0.36, 'eyes')],
  mcorner: [c(0, 0, 0.64, 0.5, 'mat'), c(0.64, 0, 0.36, 0.5, 'eyes'), c(0, 0.5, 1, 0.5, 'full')],
  mfull: [c(0, 0, 1, 1, 'mat')]
}

type Shot = { t: number; name: string; mat: number }

/** 版式时间表：shots 自己写的优先；否则隔 every 秒轮主画面版式，素材起点换带素材的版式，素材停完换回来 */
function scheduleOf(v: MotionValues, matAt: number[], dur: number, hold: number): Shot[] {
  const own: Shot[] = []
  for (const part of wstr(v, 'shots', '').split('|')) {
    const m = part.trim().match(/^(\d+(?:\.\d+)?)\s+([a-z]+)(?:@(\d+))?$/i)
    if (m && LAYOUTS[m[2].toLowerCase()]) own.push({ t: parseFloat(m[1]), name: m[2].toLowerCase(), mat: m[3] ? Math.max(0, parseInt(m[3], 10) - 1) : 0 })
  }
  if (own.length) return own.sort((a, b) => a.t - b.t)
  const list = (key: string, def: string): string[] => {
    const xs = wstr(v, key, def).split(',').map((s) => s.trim().toLowerCase()).filter((s) => LAYOUTS[s])
    return xs.length ? xs : def.split(',')
  }
  const mains = list('mains', 'solo,strip,stack,zoom')
  const mls = list('mlayouts', 'mtop,mside,mbig,mcorner')
  const every = clamp(wnum(v, 'every', 5), 0.8, 30)
  const out: Shot[] = []
  let mi = 0
  const fill = (a: number, b: number): void => {
    for (let x = a; x < b - 0.7 || (x === a && x < b); x += every) {
      let name = mains[mi % mains.length]
      if (out.length && out[out.length - 1].name === name) name = mains[++mi % mains.length]
      mi += 1
      out.push({ t: x, name, mat: -1 })
    }
  }
  const mats = matAt.map((t, k) => ({ t, k })).filter((m) => Number.isFinite(m.t)).sort((a, b) => a.t - b.t)
  let s = 0
  mats.forEach((m, i) => {
    if (m.t > s + 0.05) fill(s, m.t)
    out.push({ t: Math.max(m.t, s), name: mls[i % mls.length], mat: m.k })
    const next = mats[i + 1]
    s = Math.min(m.t + hold, next ? next.t : Infinity)
  })
  fill(s, dur)
  return out
}

// ── 画面：漫画网点 / 黑白 ──────────────────────────────────────────

const hex = (s: string): [number, number, number] => {
  const n = parseInt(s.replace('#', '').slice(0, 6), 16) || 0
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

let lum: Float32Array | null = null
let chA: Float32Array | null = null
let chB: Float32Array | null = null
/** hueEdge > 0：再按颜色差（红绿 / 黄蓝两路）描一道轮廓，亮度接近、颜色不同的两块（浅黄角色 + 浅紫背景）也分得开；0 = 原来的画法 */
export function toneInPlace(g: Ctx, bx: Box, mode: string, paper: string, ink: string, line: number, hueEdge = 0): void {
  if (mode !== 'manga' && mode !== 'mono') return
  const x0 = Math.max(0, Math.floor(bx.x))
  const y0 = Math.max(0, Math.floor(bx.y))
  const w = Math.min(g.canvas.width - x0, Math.ceil(bx.w))
  const h = Math.min(g.canvas.height - y0, Math.ceil(bx.h))
  if (w < 3 || h < 3) return
  const img = g.getImageData(x0, y0, w, h)
  const d = img.data
  if (!lum || lum.length < w * h) lum = new Float32Array(w * h)
  const L = lum
  for (let i = 0, p = 0; i < w * h; i += 1, p += 4) L[i] = (0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2]) / 255
  const hue = clamp01(hueEdge)
  if (hue > 0) {
    if (!chA || chA.length < w * h) chA = new Float32Array(w * h)
    if (!chB || chB.length < w * h) chB = new Float32Array(w * h)
    for (let i = 0, p = 0; i < w * h; i += 1, p += 4) {
      chA[i] = (d[p] - d[p + 1]) / 255
      chB[i] = ((d[p] + d[p + 1]) / 2 - d[p + 2]) / 255
    }
  }
  const A = chA
  const Bc = chB
  /** 颜色差描线的门槛：拧得越大越容易描出来 */
  const hueT = 0.5 - hue * 0.38
  const hueAt = (i: number, x: number, y: number): boolean => {
    if (hue <= 0 || !A || !Bc) return false
    const xl = x > 1 ? i - 2 : i
    const xr = x < w - 2 ? i + 2 : i
    const yu = y > 1 ? i - 2 * w : i
    const yd = y < h - 2 ? i + 2 * w : i
    const e = Math.abs(A[xr] - A[xl]) + Math.abs(A[yd] - A[yu]) + Math.abs(Bc[xr] - Bc[xl]) + Math.abs(Bc[yd] - Bc[yu])
    return e > hueT
  }
  const [pr, pg, pb] = hex(paper)
  const [ir, ig, ib] = hex(ink)
  const edgeT = 0.34 - line * 0.24
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const i = y * w + x
      const p = i * 4
      let u = clamp01((L[i] - 0.5) * 1.45 + 0.54)
      let k: number
      if (mode === 'mono') {
        u += (hash(i * 0.37 + 1.7) - 0.5) * 0.08
        k = hueAt(i, x, y) ? 0 : clamp01(u)
      } else if (hueAt(i, x, y)) {
        k = 0
      } else {
        // 描线：左右 / 上下隔 2 像素的亮度差
        const xl = x > 1 ? i - 2 : i
        const xr = x < w - 2 ? i + 2 : i
        const yu = y > 1 ? i - 2 * w : i
        const yd = y < h - 2 ? i + 2 * w : i
        const e = Math.abs(L[xr] - L[xl]) + Math.abs(L[yd] - L[yu])
        const gx = (x0 + x) % 3
        const gy = (y0 + y) % 3
        if (line > 0 && e > edgeT) k = 0
        else if (u < 0.2) k = 0
        else if (u < 0.42) k = gx !== 2 && gy !== 2 ? 0 : 1
        else if (u < 0.64) k = gx === 0 && gy === 0 ? 0 : 1
        else k = 1
      }
      d[p] = ir + (pr - ir) * k
      d[p + 1] = ig + (pg - ig) * k
      d[p + 2] = ib + (pb - ib) * k
      d[p + 3] = 255
    }
  }
  g.putImageData(img, x0, y0)
}

/** 纸面颗粒（静止，灰度接近白，正片叠底） */
let grainCv: HTMLCanvasElement | null = null
function grainTile(): HTMLCanvasElement | null {
  if (grainCv || typeof document === 'undefined') return grainCv
  const N = 160
  const cv = document.createElement('canvas')
  cv.width = N
  cv.height = N
  const g = cv.getContext('2d')
  if (!g) return null
  const img = g.createImageData(N, N)
  for (let y = 0; y < N; y += 1) {
    const row = hash(y * 4.1 + 0.3) * 10
    for (let x = 0; x < N; x += 1) {
      const p = (y * N + x) * 4
      const v = 255 - hash(x * 12.9 + y * 78.2) * 34 - row
      img.data[p] = v
      img.data[p + 1] = v
      img.data[p + 2] = v
      img.data[p + 3] = 255
    }
  }
  g.putImageData(img, 0, 0)
  grainCv = cv
  return cv
}

// ── 字 ──────────────────────────────────────────────────────────────

/** 一行字正好撑满 w（横向拉伸 0.45–1.8，字身高 h），在 box 里竖直居中 */
function fillLine(g: Ctx, text: string, font: string, box: Box, color: string, reveal = 1): void {
  if (!text) return
  const gl = glyphOf(text, font, color)
  if (!gl) return
  // 按实际墨迹外框缩放：字高正好 = box.h（不靠 actualBoundingBox，字体量出来的上下沿常偏，字头会被裁）
  let k = box.h / gl.h
  let sx = box.w / Math.max(1, gl.w * k)
  if (sx < 0.45) {
    k *= sx / 0.45
    sx = 0.45
  }
  sx = Math.min(sx, 1.8)
  const dw = gl.w * k * sx
  const dh = gl.h * k
  const x = box.x + (box.w - dw) / 2
  const y = box.y + (box.h - dh) / 2
  const r = clamp01(reveal)
  if (r <= 0) return
  g.drawImage(gl.cv, 0, 0, gl.w * r, gl.h, x, y, dw * r, dh)
}

/** 一行字的墨迹（像素扫出来的实际外框），按 文字|字体|颜色 缓存；字体没加载完不缓存 */
const glyphCache = new Map<string, { cv: HTMLCanvasElement; w: number; h: number }>()
function glyphOf(text: string, font: string, color: string): { cv: HTMLCanvasElement; w: number; h: number } | null {
  const key = `${text}|${font}|${color}`
  const hit = glyphCache.get(key)
  if (hit) return hit
  const F = 160
  const css = effectFont(font, F)
  const probe = document.createElement('canvas').getContext('2d')
  if (!probe) return null
  probe.font = css
  const tw = Math.ceil(probe.measureText(text).width)
  const pad = Math.ceil(F * 0.6)
  const cw = tw + pad * 2
  const ch = F * 2 + pad
  const raw = document.createElement('canvas')
  raw.width = cw
  raw.height = ch
  const rg = raw.getContext('2d', { willReadFrequently: true })
  if (!rg) return null
  rg.font = css
  rg.textBaseline = 'alphabetic'
  rg.fillStyle = color
  rg.fillText(text, pad, F * 1.4)
  const px = rg.getImageData(0, 0, cw, ch).data
  let x0 = cw
  let x1 = -1
  let y0 = ch
  let y1 = -1
  for (let yy = 0; yy < ch; yy++) {
    for (let xx = 0; xx < cw; xx++) {
      if (px[(yy * cw + xx) * 4 + 3] > 24) {
        if (xx < x0) x0 = xx
        if (xx > x1) x1 = xx
        if (yy < y0) y0 = yy
        if (yy > y1) y1 = yy
      }
    }
  }
  if (x1 < x0 || y1 < y0) return null
  const w = x1 - x0 + 1
  const h = y1 - y0 + 1
  const cv = document.createElement('canvas')
  cv.width = w
  cv.height = h
  cv.getContext('2d')?.drawImage(raw, x0, y0, w, h, 0, 0, w, h)
  const out = { cv, w, h }
  let ready = true
  try {
    ready = document.fonts ? document.fonts.check(css, text) : true
  } catch {
    ready = true
  }
  if (ready) {
    if (glyphCache.size > 64) glyphCache.clear()
    glyphCache.set(key, out)
  }
  return out
}

/** 一句字幕拆成前后两段：优先在中间附近的空格 / 标点断开，没有就从中间断；太短（≤ 4 个字）不拆 */
function splitSub(s: string): [string, string] {
  const cs = Array.from(s)
  if (cs.length <= 4) return [s, '']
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

// ── fx-eb3-panels ───────────────────────────────────────────────────

let blockCv: HTMLCanvasElement | null = null

const lerp = (a: number, b: number, k: number): number => a + (b - a) * k
const lerpBox = (a: Box, b: Box, k: number): Box => ({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), w: lerp(a.w, b.w, k), h: lerp(a.h, b.h, k) })
const collapse = (b: Box): Box => ({ x: b.x + b.w / 2, y: b.y + b.h / 2, w: 0, h: 0 })

let toneCv: HTMLCanvasElement | null = null

/** colorful = 风格 23（fx-eb3-cpanels）：格子平时是原色，只在入场 / 换版式的过渡里印成漫画网点，过渡完再显影回原色 */
function paintPanels(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Tools, colorful = false): void {
  const { W, H, S, land } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(0.5, item.duration ?? 5)
  const snap = tools.snapshot('eb3-panels', work)
  if (!snap || typeof document === 'undefined') return
  const paper = wstr(v, 'paper', '#ebebe7')
  const ink = wstr(v, 'ink', '#111111')
  const tone = wstr(v, 'tone', 'manga')
  const font = wstr(v, 'font', 'anton')
  const hold = clamp(wnum(v, 'hold', 3), 0.5, 20)
  const morph = clamp(wnum(v, 'morph', 0.5), 0.1, 3)
  const g = S * clamp(wnum(v, 'gutter', 0.016), 0.003, 0.08)
  const lw = boolParam(v, 'border', true) ? Math.max(1.5, S * 0.005) : 0

  // ── 版面：外边距 M，上面分格区、下面标题区，两块同宽 ──
  const M = S * 0.05
  const titleH = land ? H * 0.17 : H * 0.115
  const titleZ: Box = { x: M, y: H - M - titleH, w: W - M * 2, h: titleH }
  const blk: Box = { x: M, y: M, w: W - M * 2, h: titleZ.y - g * 1.6 - M }

  // 素材
  const matAt = wstr(v, '__materialAt', '').split(',').map((s) => (s.trim() ? parseFloat(s) : Number.NaN))
  const pictAt = (k: number): Pict | null => (k < 0 ? null : pictOf(tools.image(wstr(v, k ? `img${k + 1}` : 'img', '')) ?? null))
  const shots = scheduleOf(v, matAt, dur, hold)
  let si = 0
  shots.forEach((s, i) => {
    if (s.t <= t + 1e-6) si = i
  })
  const cur = shots[si]
  const prev = si > 0 ? shots[si - 1] : null
  const p = easeInOut(clamp01((t - cur.t) / morph))

  const face = faceRect(item, box, null)
  const fcx = face.x + face.w / 2
  const whole = Boolean((item.face as (Box & { body?: unknown }) | undefined)?.body)

  /** 版式 → 屏幕上的格子（外框正好是分格区；格子之间留 g 的缝） */
  const rectsOf = (name: string): Array<Box & { crop: Crop }> =>
    (LAYOUTS[name] ?? LAYOUTS.solo).map((cl) => {
      const q = land ? { x: cl.y, y: cl.x, w: cl.h, h: cl.w } : cl
      const ex = { x: blk.x - g / 2, y: blk.y - g / 2, w: blk.w + g, h: blk.h + g }
      return { x: ex.x + q.x * ex.w + g / 2, y: ex.y + q.y * ex.h + g / 2, w: q.w * ex.w - g, h: q.h * ex.h - g, crop: cl.crop }
    })

  /** 一格里画什么：源图上取景中心 + 缩放（cover 起步，脸 / 眼睛 / 嘴再放大），不露出源图外面 */
  type View = { s: number; cx: number; cy: number }
  const viewOf = (r: Box, crop: Crop, pict: Pict | null): View & { src: CanvasImageSource | null; sb: Box } => {
    if (crop === 'mat') {
      const sb = { x: 0, y: 0, w: pict?.iw ?? 1, h: pict?.ih ?? 1 }
      return { s: Math.max(r.w / sb.w, r.h / sb.h), cx: sb.w / 2, cy: sb.h / 2, src: pict?.img ?? null, sb }
    }
    const cover = Math.max(r.w / box.w, r.h / box.h)
    let s = cover
    let cy = face.y + face.h / 2
    if (crop === 'full') cy = face.y + face.h * 0.9
    if (crop === 'face') s = Math.max(cover, (r.h * 0.5) / face.h, (r.w * 0.62) / face.w)
    if (crop === 'eyes') {
      s = Math.max(cover, (r.w * 0.95) / face.w, (r.h * 1.6) / face.h)
      cy = face.y + face.h * 0.42
    }
    if (crop === 'mouth') {
      s = Math.max(cover, (r.w * 0.95) / face.w, (r.h * 0.9) / face.h)
      cy = face.y + face.h * 0.92
    }
    // 角色主播（水果）：脸框就是整只连手（Clip.face 带 body），每一格都把整只装进去，不切眼睛 / 嘴的特写；
    // 格子比画面还扁时宁可两边留白，也不切掉身子
    if (whole) {
      s = Math.min(r.w / face.w, r.h / face.h) * 0.98
      cy = face.y + face.h / 2
      if (s < cover) return { s, cx: fcx, cy, src: snap, sb: box }
    }
    const hw = r.w / s / 2
    const hh = r.h / s / 2
    return { s, cx: clamp(fcx, box.x + hw, box.x + box.w - hw), cy: clamp(cy, box.y + hh, box.y + box.h - hh), src: snap, sb: box }
  }
  /** 主画面格子里脸落在屏幕哪（挑字幕缝时躲开） */
  const faceIn = (r: Box, crop: Crop): Box | null => {
    if (crop === 'mat') return null
    const vw = viewOf(r, crop, null)
    const x = r.x + r.w / 2 + (face.x - vw.cx) * vw.s
    const y = r.y + r.h / 2 + (face.y - face.h * 0.2 - vw.cy) * vw.s
    const b = { x, y, w: face.w * vw.s, h: face.h * 1.3 * vw.s }
    const ix = Math.max(r.x, b.x)
    const iy = Math.max(r.y, b.y)
    const ex = Math.min(r.x + r.w, b.x + b.w)
    const ey = Math.min(r.y + r.h, b.y + b.h)
    return ex > ix && ey > iy ? { x: ix, y: iy, w: ex - ix, h: ey - iy } : null
  }

  // ── 字幕缝：一格的版式 = 一条横贯的缝写一行；几格的版式 = 两条缝（不同的格子、不同的高度），字幕拆成两段 ──
  const sub = boolParam(v, 'subs', true) ? wstr(v, '__sub', '').replace(/\*\*/g, '').trim() : ''
  const fs = S * (land ? 0.05 : 0.052)
  const bandH = fs * 1.55
  /** 一条缝：中线 y，横向从 x 到 x + w（正好是它切开的那几格的外沿），k = 撑开多少（0 = 合上） */
  type Band = { x: number; y: number; w: number; k: number }
  const bandsOf = (name: string): Band[] => {
    const rs = rectsOf(name)
    const faces = rs.map((r) => faceIn(r, r.crop)).filter((b): b is Box => !!b)
    /** 缝的横向范围扩到它碰到的格子的整宽（缝只切整格，不会切出 L 形） */
    const span = (y: number, x0: number, x1: number): Band => {
      let a = x0
      let b = x1
      for (let it = 0; it < 4; it += 1) {
        for (const r of rs) {
          if (r.y < y + bandH / 2 && r.y + r.h > y - bandH / 2 && r.x < b - 1 && r.x + r.w > a + 1) {
            a = Math.min(a, r.x)
            b = Math.max(b, r.x + r.w)
          }
        }
      }
      return { x: a, y, w: b - a, k: 1 }
    }
    // 缝切开一格后，上下剩下的那块不能是一条细缝（太细就不要这条缝）
    const minP = S * 0.18
    const sliver = (bd: Band): boolean =>
      rs.some((r) => {
        if (r.x >= bd.x + bd.w - 1 || r.x + r.w <= bd.x + 1) return false
        const top = bd.y - bandH / 2 - g / 2
        const bot = bd.y + bandH / 2 + g / 2
        if (r.y >= bot || r.y + r.h <= top) return false
        const up = top - r.y
        const dn = r.y + r.h - bot
        return (up > 1 && up < minP) || (dn > 1 && dn < minP)
      })
    const ok = (bd: Band): boolean =>
      // 贴着分格块上下边的缝也行（字像标在那一格上面 / 下面的说明），只是不能出了分格块
      bd.y - bandH / 2 >= blk.y - 1 &&
      bd.y + bandH / 2 <= blk.y + blk.h + 1 &&
      !sliver(bd) &&
      !faces.some((f) => bd.y + bandH / 2 + g > f.y && bd.y - bandH / 2 - g < f.y + f.h && f.x < bd.x + bd.w && f.x + f.w > bd.x)
    // 横贯整块的缝：先用版式里本来就有的横缝，再看几个候选高度
    const wide: Band[] = []
    for (const r of rs) {
      const yb = r.y + r.h + g / 2
      if (yb < blk.y + blk.h - g * 2 && rs.some((o) => Math.abs(o.y - g / 2 - yb) < 1)) wide.push(span(yb, blk.x, blk.x + blk.w))
    }
    wide.sort((a, b) => b.y - a.y)
    for (const f of [0.8, 0.88, 0.7, 0.62, 0.3, 0.22, 0.94]) wide.push(span(blk.y + blk.h * f, blk.x, blk.x + blk.w))
    const one = wide.find((bd) => ok(bd) && bd.w > blk.w * 0.9) ?? { x: blk.x, y: blk.y + blk.h * 0.86, w: blk.w, k: 1 }
    if (rs.length < 2) return [one, { ...one, k: 0 }]
    // 几格：每一格自己的上沿 / 下沿 / 格子里几个高度都是候选，挑两条不重叠、错开高度的
    const cands: Band[] = []
    for (const r of rs) {
      // 上沿 / 下沿那条缝也可以只往这一格里撑（贴着脸的那一格不动）
      const ys = [
        r.y + r.h + g / 2,
        r.y - g / 2,
        r.y + r.h - bandH / 2,
        r.y + bandH / 2,
        ...[0.84, 0.16, 0.7, 0.3, 0.92, 0.08, 0.6, 0.4, 0.5].map((f) => r.y + r.h * f)
      ]
      for (const y of ys) cands.push(span(y, r.x, r.x + r.w))
    }
    cands.push(...wide)
    const good = cands.filter((bd) => ok(bd) && bd.w > S * 0.24)
    const apart = (a: Band, b: Band): boolean => {
      const xo = a.x < b.x + b.w - 1 && b.x < a.x + a.w - 1
      const dy = Math.abs(a.y - b.y)
      // 横向有重叠就得上下分得开；左右分开的也要错开高度（不然看着就是一条缝）
      return xo ? dy > bandH + g + minP : dy > bandH * 1.2
    }
    let pair: [Band, Band] | null = null
    let bestS = Infinity
    good.forEach((a, i) => {
      good.forEach((b, j) => {
        if (j <= i || !apart(a, b)) return
        const side = a.x + a.w <= b.x + 1 || b.x + b.w <= a.x + 1
        // 越靠前的候选越好；左右分开（不同的格子）最好；窄的扣分
        const sc = i + j + (side ? 0 : 6) + (a.w < S * 0.45 ? 2 : 0) + (b.w < S * 0.45 ? 2 : 0)
        if (sc < bestS) {
          bestS = sc
          pair = [a, b]
        }
      })
    })
    if (!pair) return [one, { ...one, k: 0 }]
    const [a, b] = pair as [Band, Band]
    // 阅读顺序：上面的是前半句
    return a.y <= b.y ? [a, b] : [b, a]
  }
  const subT = Math.max(0, wnum(v, '__subT', 0))
  // 字幕缝只跟版式走：一个版式里缝的位置固定，换句、句子长短、句间空档都不动它（不然每句都像换了一次分格）；
  // 片头跟着格子一起撑开，只有换版式时才跟着格子一起变形
  const open = boolParam(v, 'subs', true) ? easeOut(clamp01((t - 0.15) / 0.35)) : 0
  const lerpBand = (a: Band, b: Band, k: number): Band => ({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), w: lerp(a.w, b.w, k), k: lerp(a.k, b.k, k) })
  const bandsNow = bandsOf(cur.name)
  const bands = prev ? bandsOf(prev.name).map((a, i) => lerpBand(a, bandsNow[i], p)) : bandsNow
  const bandRect = (bd: Band): Box => {
    const h = bandH * open * bd.k
    return { x: bd.x - g / 2, y: bd.y - h / 2 - g / 2, w: bd.w + g, h: h + g }
  }

  // ── 画分格 ──
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.fillStyle = paper
  ctx.fillRect(0, 0, W, H)

  blockCv ??= document.createElement('canvas')
  if (blockCv.width !== W) blockCv.width = W
  if (blockCv.height !== H) blockCv.height = H
  const bg = blockCv.getContext('2d')
  if (!bg) {
    ctx.restore()
    return
  }
  bg.setTransform(1, 0, 0, 1, 0, 0)
  bg.fillStyle = paper
  bg.fillRect(0, 0, W, H)

  const now = rectsOf(cur.name)
  // 信息卡（withCards）放哪：挑一块不压脸的地方——没脸的格子整格、有脸的格子取脸下面那截，素材格打六折，挑面积最大的
  {
    let best: Box | null = null
    let bestA = 0
    for (const r of now) {
      const fb = faceIn(r, r.crop)
      const cand: Box = fb ? { x: r.x, y: fb.y + fb.h, w: r.w, h: r.y + r.h - (fb.y + fb.h) } : r
      const a = cand.w * Math.min(cand.h, cand.w * 0.7) * (r.crop === 'mat' ? 0.6 : 1)
      if (cand.h > H * 0.1 && a > bestA) {
        bestA = a
        best = cand
      }
    }
    if (best) v.__cardSlot = `${best.x},${best.y},${best.w},${best.h}`
  }
  const before0 = prev ? rectsOf(prev.name) : []
  // 新旧格子按「挪得最少」配对（格子不超过 6 个，穷举排列），变形时格子不互相穿过去；配不上的从中心长出来 / 缩回去
  const before: Array<(Box & { crop: Crop }) | undefined> = new Array(now.length).fill(undefined)
  const leftover: Array<Box & { crop: Crop }> = []
  if (before0.length) {
    const cost = (a: Box, b: Box): number => Math.abs(a.x - b.x) + Math.abs(a.y - b.y) + Math.abs(a.x + a.w - b.x - b.w) + Math.abs(a.y + a.h - b.y - b.h)
    let best: number[] = []
    let bestC = Infinity
    const used = new Array(before0.length).fill(false)
    const pick: number[] = []
    const walk = (i: number, acc: number): void => {
      if (acc >= bestC) return
      if (i === now.length) {
        bestC = acc
        best = [...pick]
        return
      }
      for (let j = -1; j < before0.length; j += 1) {
        if (j >= 0 && used[j]) continue
        // 不配（从中心长出来）的代价 = 格子的半周长
        const cc = j < 0 ? now[i].w + now[i].h : cost(now[i], before0[j])
        if (j >= 0) used[j] = true
        pick.push(j)
        walk(i + 1, acc + cc)
        pick.pop()
        if (j >= 0) used[j] = false
      }
    }
    walk(0, 0)
    best.forEach((j, i) => (before[i] = j >= 0 ? before0[j] : undefined))
    before0.forEach((r, j) => {
      if (!best.includes(j)) leftover.push(r)
    })
  }
  type Draw = { r: Box; crop: Crop; pict: Pict | null; fade: number }
  const draws: Draw[] = []
  // 缩回去的旧格子先画（压在新格子下面）
  for (const r of leftover) {
    if (p >= 1) break
    const pict = r.crop === 'mat' && prev ? pictAt(prev.mat) : null
    draws.push({ r: lerpBox(r, collapse(r), p), crop: r.crop === 'mat' && !pict ? 'face' : r.crop, pict, fade: 0 })
  }
  now.forEach((r, i) => {
    const old = before[i]
    const from = old ?? collapse(r)
    const changed = !old || old.crop !== r.crop || (r.crop === 'mat' && prev?.mat !== cur.mat)
    // 素材片段已经结束（引擎不再给画面）时素材格先放主画面的脸，不留黑格
    const pict = r.crop === 'mat' ? pictAt(cur.mat) : null
    const crop: Crop = r.crop === 'mat' && !pict ? 'face' : r.crop
    draws.push({ r: lerpBox(from, r, p), crop, pict, fade: changed ? 1 - easeOut(clamp01((t - cur.t) / Math.min(0.24, morph * 0.6))) : 0 })
  })

  // 字幕缝把格子切开：每格去掉缝那一块（内容照原位，缝像纸条压在上面）
  const cutBy = (r: Box, c2: Box): Box[] => {
    if (c2.h <= g + 0.5 || c2.y >= r.y + r.h || c2.y + c2.h <= r.y) return [r]
    // 缝总是切整格的宽（变形途中缝和格子横向只对上一部分时，盖住一半以上才切，免得切出一条竖的细边）
    const ov = Math.min(r.x + r.w, c2.x + c2.w) - Math.max(r.x, c2.x)
    if (ov < r.w * 0.5) return [r]
    const out: Box[] = []
    if (c2.y > r.y) out.push({ x: r.x, y: r.y, w: r.w, h: c2.y - r.y })
    if (c2.y + c2.h < r.y + r.h) out.push({ x: r.x, y: c2.y + c2.h, w: r.w, h: r.y + r.h - c2.y - c2.h })
    return out.filter((b) => b.h > 1 && b.w > 1)
  }
  const pieces = (r: Box): Box[] => {
    if (open <= 0) return [r]
    let out = [r]
    for (const bd of bands) out = out.flatMap((pc) => cutBy(pc, bandRect(bd)))
    return out
  }

  for (const d of draws) {
    const r = d.r
    if (r.w < 2 || r.h < 2) continue
    // 内容按变形后的格子重新取景（格子变形时画面跟着重新裁）
    const vw = viewOf(r, d.crop, d.pict)
    bg.save()
    bg.beginPath()
    bg.rect(r.x, r.y, r.w, r.h)
    bg.clip()
    if (vw.src) {
      bg.translate(r.x + r.w / 2, r.y + r.h / 2)
      bg.scale(vw.s, vw.s)
      bg.translate(-vw.cx, -vw.cy)
      bg.drawImage(vw.src, 0, 0)
    } else {
      bg.fillStyle = ink
      bg.fillRect(r.x, r.y, r.w, r.h)
    }
    bg.restore()
  }
  const tbx: Box = { x: blk.x - 2, y: blk.y - 2, w: blk.w + 4, h: blk.h + 4 }
  const line = clamp01(wnum(v, 'line', 0.5))
  const hueEdge = clamp01(wnum(v, 'hueEdge', 0))
  // 风格 23：过渡（变形 + 停 bw 秒）里整块是黑白网点，然后 0.35 秒显影回原色
  let mono = 0
  let toned: HTMLCanvasElement | null = null
  if (colorful) {
    const since = t - cur.t
    const bw = clamp(wnum(v, 'bw', 0.2), 0, 5)
    mono = since < morph + bw ? 1 : 1 - easeInOut(clamp01((since - morph - bw) / 0.35))
    if (mono > 0.01) {
      toneCv ??= document.createElement('canvas')
      if (toneCv.width !== W) toneCv.width = W
      if (toneCv.height !== H) toneCv.height = H
      const tg = toneCv.getContext('2d')
      if (tg) {
        tg.setTransform(1, 0, 0, 1, 0, 0)
        tg.drawImage(blockCv, 0, 0)
        toneInPlace(tg, tbx, tone === 'mono' ? 'mono' : 'manga', paper, ink, line, hueEdge)
        toned = toneCv
      }
    }
  } else toneInPlace(bg, tbx, tone, paper, ink, line, hueEdge)

  // 拷回主画布：只拷格子（缝是纸）
  for (const d of draws) {
    const r = d.r
    if (r.w < 2 || r.h < 2) continue
    for (const pc of pieces(r)) {
      ctx.drawImage(blockCv, pc.x, pc.y, pc.w, pc.h, pc.x, pc.y, pc.w, pc.h)
      if (toned) {
        ctx.globalAlpha = mono
        ctx.drawImage(toned, pc.x, pc.y, pc.w, pc.h, pc.x, pc.y, pc.w, pc.h)
        ctx.globalAlpha = 1
      }
      // 换了内容的格子：一道粗墨线从上往下扫过，线下面还是纸（像一格一格画出来）
      if (d.fade > 0.01) {
        const yw = pc.y + pc.h * (1 - d.fade)
        ctx.fillStyle = paper
        ctx.fillRect(pc.x, yw, pc.w, pc.y + pc.h - yw)
        ctx.fillStyle = ink
        ctx.fillRect(pc.x, yw - S * 0.004, pc.w, S * 0.008)
      }
      if (lw) {
        ctx.lineWidth = lw
        ctx.strokeStyle = ink
        ctx.strokeRect(pc.x + lw / 2, pc.y + lw / 2, pc.w - lw, pc.h - lw)
      }
    }
  }

  // 字幕：写在撑开的缝里（逐字打出来）；两条缝时前半句在上面那条、后半句在下面那条；放不下就缩字号
  // 选了共享字幕动画（subFx）就画在第一条缝上（缝照常撑开；高度撑到放得下两行、垫纸色底），逐字打字那套不画
  const fxBand = bands[0]
  const fxH = Math.max(bandH, fs * 3)
  const fxDone =
    open > 0.3 &&
    fxBand.k >= 0.3 &&
    trySubFx(ctx, v, { x: fxBand.x, y: fxBand.y - fxH / 2, w: fxBand.w, h: fxH }, { fg: ink, hl: colorful ? '#ff3366' : '#e0a800', pill: paper, family: 'heavy', size: fs })
  if (sub && open > 0.3 && !fxDone) {
    const segs = bandsNow[1].k > 0.5 ? splitSub(sub) : [sub, '']
    const all = Array.from(segs[0] + segs[1])
    let n = Math.ceil(all.length * clamp01((subT - 0.05) / 0.3))
    ctx.fillStyle = ink
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    segs.forEach((seg, i) => {
      const bd = bands[i]
      const cs = Array.from(seg)
      const shown = cs.slice(0, Math.max(0, n)).join('')
      n -= cs.length
      if (!seg || bd.k < 0.3) return
      ctx.font = effectFont('heavy', fs)
      const k = Math.min(1, (bd.w - S * 0.04) / Math.max(1, ctx.measureText(seg).width))
      ctx.font = effectFont('heavy', fs * k)
      const fw = ctx.measureText(seg).width
      ctx.globalAlpha = clamp01((open * bd.k - 0.3) / 0.5)
      // 字底下垫一块纸（变形途中格子还没让开时字也读得清；缝撑开后它和缝一样是纸，看不出来）
      const ph = bandH * open * bd.k
      ctx.fillStyle = paper
      ctx.fillRect(bd.x + bd.w / 2 - fw / 2 - fs * 0.4, bd.y - ph / 2, fw + fs * 0.8, ph)
      ctx.fillStyle = ink
      ctx.fillText(shown, bd.x + bd.w / 2 - fw / 2, bd.y + fs * k * 0.04)
    })
    ctx.globalAlpha = 1
  }

  // ── 标题区：大标题撑满同宽；讲到重点字时整行往上翻走，换成重点字，停 hold 秒再翻回 ──
  const title = wstr(v, 'title', 'TYPOGRAPHY').trim()
  const words: Array<{ t: number; text: string }> = []
  for (const part of wstr(v, 'words', '').split('|')) {
    const m = part.trim().match(/^(\d+(?:\.\d+)?)\s+(.+)$/)
    if (m) words.push({ t: parseFloat(m[1]), text: m[2].trim() })
  }
  words.sort((a, b) => a.t - b.t)
  // 时间轴上的「标题区内容」：0 秒标题，重点字起点换字，停够了换回标题
  const slots: Array<{ t: number; text: string }> = [{ t: 0, text: title }]
  words.forEach((w2, i) => {
    slots.push({ t: w2.t, text: w2.text })
    const nx = words[i + 1]
    const back = w2.t + hold
    if (!nx || nx.t > back) slots.push({ t: back, text: title })
  })
  let ti = 0
  slots.forEach((s, i) => {
    if (s.t <= t + 1e-6) ti = i
  })
  const tk = easeInOut(clamp01((t - slots[ti].t) / 0.4))
  ctx.save()
  ctx.beginPath()
  ctx.rect(titleZ.x - 2, titleZ.y - 2, titleZ.w + 4, titleZ.h + 4)
  ctx.clip()
  const tfont = /[\u3400-\u9fff]/.test(slots[ti].text) && font !== 'heavy' ? 'heavy' : font
  if (ti === 0) fillLine(ctx, slots[0].text, tfont, titleZ, ink, easeOut(clamp01((t - 0.1) / 0.6)))
  else {
    const old = slots[ti - 1].text
    const ofont = /[\u3400-\u9fff]/.test(old) && font !== 'heavy' ? 'heavy' : font
    if (tk < 1) fillLine(ctx, old, ofont, { ...titleZ, y: titleZ.y - titleZ.h * 1.1 * tk }, ink)
    fillLine(ctx, slots[ti].text, tfont, { ...titleZ, y: titleZ.y + titleZ.h * 1.1 * (1 - tk) }, ink)
  }
  ctx.restore()

  // 纸面颗粒
  const gr = clamp01(wnum(v, 'grain', 0.4))
  const tile = gr > 0.01 ? grainTile() : null
  if (tile) {
    const pat = ctx.createPattern(tile, 'repeat')
    if (pat) {
      ctx.globalCompositeOperation = 'multiply'
      ctx.globalAlpha = gr
      ctx.fillStyle = pat
      ctx.fillRect(0, 0, W, H)
    }
  }
  ctx.restore()
}

export const EB3Q_PAINTERS: Record<string, Eb3Painter> = {
  'fx-eb3-panels': withCards((work, ctx, box, item, v, tools) => paintPanels(work, ctx, box, item, v, tools, false), { paper: '#ffffff', edge: '#111111', fg: '#111111', accent: '#ffd400', onAccent: '#111111', radius: 0.008 }, 'words'),
  'fx-eb3-cpanels': withCards((work, ctx, box, item, v, tools) => paintPanels(work, ctx, box, item, v, tools, true), { paper: '#ffffff', edge: '#111111', fg: '#111111', accent: '#ff3366', radius: 0.008 }, 'words')
}

/** 效果面板缩略图：几格黑框分格 + 底下一条粗黑字 */
export function paintEb3qThumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!EB3Q_IDS.has(id)) return false
  const W = width
  const H = height
  const S = Math.min(W, H)
  const m = S * 0.08
  ctx.save()
  ctx.fillStyle = '#ebebe7'
  ctx.fillRect(0, 0, W, H)
  ctx.strokeStyle = '#111'
  ctx.lineWidth = Math.max(1, S * 0.02)
  const bw = W - m * 2
  const bh = H * 0.62
  const cols = [0, 0.22, 0.48, 0.7, 1]
  for (let i = 0; i < 4; i += 1) {
    const x = m + bw * cols[i] + S * 0.015
    const w = bw * (cols[i + 1] - cols[i]) - S * 0.03
    // 彩色分格：两格原色、两格黑白（过渡里的那一下）
    ctx.fillStyle = id === 'fx-eb3-cpanels' ? ['#d9826f', '#333', '#6f9fc9', '#bbb'][i] : i % 2 ? '#333' : '#bbb'
    ctx.fillRect(x, m, w, bh)
    ctx.strokeRect(x, m, w, bh)
  }
  ctx.fillStyle = '#111'
  ctx.fillRect(m, m + bh + S * 0.06, bw, H - m * 2 - bh - S * 0.06)
  ctx.restore()
  return true
}
