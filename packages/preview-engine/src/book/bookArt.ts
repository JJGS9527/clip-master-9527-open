/**
 * 书本开场的「平面部分」：材质色板、封面 / 书页上的字（Canvas2D 画成贴图）、没有 WebGL2 时的兜底画法、缩略图。
 *
 * 字全部画进透明底的贴图，alpha = 墨（或烫金）覆盖率；颜色、光影、凹凸在着色器里按材质算，
 * 所以同一张字图既能当烫金用（金属高光 + 压痕），也能当印刷油墨用。
 */
import { EffectMembers, rgbOf } from '../effectMembers'
import { book2dPart, bookTimes, editBookCamera } from './bookParts'
import { bookMark, bookSurface, BookPrinter } from './bookPrint'
import type { ObjectDescriptor } from '../objectLayers'
import { fontString } from '../fontKit'
import { strParam, type MotionValues } from '../motionParams'
import { wrapText } from '../fxWgKit'
import {
  bookPushWindow,
  bookSceneAt,
  BOOK_FOV,
  type BookLayout,
  type BookScene,
  type BookTimeline,
  type FrameFit,
  type PageWindow
} from './bookTimeline'

type Ctx = CanvasRenderingContext2D
type RGB = [number, number, number]

const hex = (h: string): RGB => {
  const s = h.replace('#', '')
  const n = parseInt(s.length === 3 ? s.replace(/./g, (c) => c + c) : s, 16)
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}
const css = (c: RGB, a = 1): string => `rgba(${Math.round(c[0] * 255)},${Math.round(c[1] * 255)},${Math.round(c[2] * 255)},${a})`
const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v))

// ── 材质色板（WebGL 和兜底共用） ─────────────────────────────────────

export type BookMaterialKind = 'leather' | 'cloth' | 'linen' | 'kraft' | 'marble' | 'vintage' | 'hardcover'
export type BookMaterial = {
  id: string
  label: string
  kind: BookMaterialKind
  /** 主色 / 暗部或纹理第二色 */
  base: RGB
  base2: RGB
  /** 高光强度、锐度 */
  spec: number
  shin: number
  /** 封面上贴一块书名签（大理石纹纸这种花底，字直接烫上去看不清）：签的颜色 */
  plate?: RGB
}

export const BOOK_MATERIALS: readonly BookMaterial[] = [
  { id: 'leather-brown', label: '棕色皮革', kind: 'leather', base: hex('#6e3d22'), base2: hex('#3c2012'), spec: 0.34, shin: 36 },
  { id: 'leather-black', label: '黑色皮革', kind: 'leather', base: hex('#262321'), base2: hex('#100e0d'), spec: 0.4, shin: 44 },
  { id: 'leather-red', label: '酒红皮革', kind: 'leather', base: hex('#611826'), base2: hex('#300a12'), spec: 0.36, shin: 40 },
  { id: 'cloth-navy', label: '藏青布面', kind: 'cloth', base: hex('#22305a'), base2: hex('#141c36'), spec: 0.05, shin: 9 },
  { id: 'cloth-green', label: '墨绿布面', kind: 'cloth', base: hex('#23432f'), base2: hex('#13281b'), spec: 0.05, shin: 9 },
  { id: 'linen', label: '亚麻布面', kind: 'linen', base: hex('#d2c4a4'), base2: hex('#a8977a'), spec: 0.04, shin: 8 },
  { id: 'kraft', label: '牛皮纸', kind: 'kraft', base: hex('#bc905e'), base2: hex('#8c663f'), spec: 0.05, shin: 10 },
  { id: 'marble', label: '大理石纹纸', kind: 'marble', base: hex('#22304d'), base2: hex('#c9a56a'), spec: 0.24, shin: 60, plate: hex('#141a2c') },
  { id: 'vintage', label: '复古旧书', kind: 'vintage', base: hex('#6b4a2c'), base2: hex('#38251a'), spec: 0.12, shin: 18 },
  { id: 'hardcover', label: '精装白封', kind: 'hardcover', base: hex('#ece6da'), base2: hex('#a8382d'), spec: 0.14, shin: 34 }
]

export function bookMaterialOf(values: MotionValues): BookMaterial {
  const id = strParam(values, 'material', 'leather-brown')
  return BOOK_MATERIALS.find((m) => m.id === id) ?? BOOK_MATERIALS[0]
}

export const BOOK_FOILS: ReadonlyArray<[string, string]> = [
  ['gold', '烫金'],
  ['silver', '烫银'],
  ['emboss', '压印（无色凹印）'],
  ['ink-light', '浅色印刷'],
  ['ink-dark', '深色印刷']
]

export function foilColorOf(foil: string, mat: BookMaterial): RGB {
  if (foil === 'gold') return hex('#e2b85c')
  if (foil === 'silver') return hex('#dde2e8')
  if (foil === 'ink-light') return hex('#f3ead6')
  if (foil === 'ink-dark') return hex('#1d1916')
  // 压印：比封面本色再暗一档
  return [mat.base[0] * 0.55, mat.base[1] * 0.55, mat.base[2] * 0.55]
}

export const BOOK_PAPERS: ReadonlyArray<[string, string, RGB]> = [
  ['white', '白纸', hex('#f7f5ef')],
  ['cream', '米黄', hex('#f1e8d3')],
  ['aged', '泛黄旧纸', hex('#e6d5ae')]
]

export function paperColorOf(values: MotionValues): RGB {
  const id = strParam(values, 'paper', 'cream')
  return (BOOK_PAPERS.find((p) => p[0] === id) ?? BOOK_PAPERS[1])[2]
}

export const BOOK_DESKS: ReadonlyArray<[string, string, RGB, RGB]> = [
  ['oak', '原木桌', hex('#b98b5c'), hex('#7d5733')],
  ['walnut', '胡桃木', hex('#5d3c25'), hex('#33200f')],
  ['linen', '亚麻桌布', hex('#d8d0c0'), hex('#b4aa96')],
  ['marble', '大理石台面', hex('#ebe8e3'), hex('#a9a39b')],
  ['dark', '深色台面', hex('#2b2b2f'), hex('#18181b')]
]

export function deskOf(values: MotionValues): { id: string; a: RGB; b: RGB } {
  const id = strParam(values, 'desk', 'oak')
  const d = BOOK_DESKS.find((item) => item[0] === id) ?? BOOK_DESKS[0]
  return { id: d[0], a: d[2], b: d[3] }
}

export const INK: RGB = hex('#2a2420')

// ── 文字 ──────────────────────────────────────────────────────────────

export type BookText = {
  title: string
  subtitle: string
  author: string
  chapter: string
  caption: string
  leftTitle: string
  leftItems: string[]
  toc: string[]
  font: string
}

const split = (raw: string): string[] =>
  raw
    .split(/\s*(?:\||\n|；|;)\s*/)
    .map((s) => s.trim())
    .filter(Boolean)

export function bookTextOf(values: MotionValues): BookText {
  return {
    title: strParam(values, 'title', '剪辑教程 第一节').trim(),
    subtitle: strParam(values, 'subtitle', '').trim(),
    author: strParam(values, 'author', '').trim(),
    chapter: strParam(values, 'chapter', '').trim(),
    caption: strParam(values, 'caption', '').trim(),
    leftTitle: strParam(values, 'leftTitle', '本节导读').trim(),
    leftItems: split(strParam(values, 'leftText', '')),
    toc: split(strParam(values, 'toc', '')),
    font: strParam(values, 'font', 'serif')
  }
}

const NUMS = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十']

function makeCanvas(w: number, h: number): { c: HTMLCanvasElement; g: Ctx } | null {
  if (typeof document === 'undefined') return null
  const c = document.createElement('canvas')
  c.width = Math.max(2, Math.round(w))
  c.height = Math.max(2, Math.round(h))
  // The same page must rasterize identically before and after a texture upload.
  const g = c.getContext('2d', { willReadFrequently: true })
  return g ? { c, g } : null
}

/** 居中画一段（自动折行、缩字号），返回这段的底边 y */
function block(
  g: Ctx,
  text: string,
  cx: number,
  top: number,
  size: number,
  maxW: number,
  maxLines: number,
  o: { family: string; weight: number; color: string; lineH?: number; align?: 'center' | 'left'; minRatio?: number; spacing?: number }
): number {
  if (!text) return top
  const fo = { family: o.family, weight: o.weight }
  const { lines, size: s } = wrapText(g, text, size, maxW, maxLines, size * (o.minRatio ?? 0.55), fo)
  const lh = s * (o.lineH ?? 1.45)
  g.font = fontString({ family: o.family, size: s, weight: o.weight })
  g.fillStyle = o.color
  g.textBaseline = 'middle'
  g.textAlign = o.align === 'left' ? 'left' : 'center'
  bookMark(g, 'text', '文字', cx, top + lh * lines.length / 2, text, (c,edit) => {
    const fitted = edit.text !== undefined && edit.text !== text
      ? wrapText(c, edit.text, size, maxW, maxLines, size * (o.minRatio ?? 0.55), fo)
      : { lines, size:s }
    if (edit.text === '') return
    const font = fitted.size * (edit.fontSize ?? 1)
    c.font = fontString({ family: o.family, size: font, weight: o.weight })
    fitted.lines.forEach((line,i) => {
      const y = top + fitted.size * (o.lineH ?? 1.45) * (i + .5)
      const spacing = (o.spacing ?? 0) * font + (edit.spacing ?? 0)
      if (spacing) drawSpaced(c, line, cx, y, spacing, o.align ?? 'center')
      else c.fillText(line, cx, y)
    })
  })
  return top + lh * lines.length
}

/** 字距加宽的一行（封面标题、目录这种疏朗排法） */
function drawSpaced(g: Ctx, line: string, x: number, y: number, extra: number, align: 'center' | 'left'): void {
  const chars = Array.from(line)
  const ws = chars.map((ch) => g.measureText(ch).width)
  const total = ws.reduce((a, b) => a + b, 0) + extra * Math.max(0, chars.length - 1)
  let cursor = align === 'center' ? x - total / 2 : x
  const prev = g.textAlign
  g.textAlign = 'left'
  chars.forEach((ch, i) => {
    g.fillText(ch, cursor, y)
    cursor += ws[i] + extra
  })
  g.textAlign = prev
}

function diamond(g: Ctx, x: number, y: number, r: number): void {
  bookMark(g,'diamond','菱形',x,y,undefined,c=>{
    c.beginPath()
    c.moveTo(x, y - r)
    c.lineTo(x + r, y)
    c.lineTo(x, y + r)
    c.lineTo(x - r, y)
    c.closePath()
    c.fill()
  })
}

/** 小装饰：横线 + 中间菱形 */
function ornament(g: Ctx, cx: number, y: number, half: number, thick: number, color: string): void {
  g.fillStyle = color
  g.fillRect(cx - half, y - thick / 2, half * 0.82, thick)
  g.fillRect(cx + half * 0.18, y - thick / 2, half * 0.82, thick)
  diamond(g, cx, y, thick * 3.2)
  diamond(g, cx - half, y, thick * 1.6)
  diamond(g, cx + half, y, thick * 1.6)
}

/** 双线框 + 四角菱形（封面边框、书名签边框共用） */
function doubleFrame(g: Ctx, x: number, y: number, w: number, h: number, unit: number, color: string): void {
  g.strokeStyle = color
  g.fillStyle = color
  g.lineWidth = unit * 0.006
  g.strokeRect(x, y, w, h)
  g.lineWidth = unit * 0.0025
  const d = unit * 0.018
  g.strokeRect(x + d, y + d, w - d * 2, h - d * 2)
  for (const [px, py] of [
    [x, y],
    [x + w, y],
    [x, y + h],
    [x + w, y + h]
  ]) {
    diamond(g, px, py, unit * 0.012)
  }
}

/** 封面字图 + 书名签的位置（封面 uv：u0, v0, u1, v1；没有签 = null） */
export type CoverArt = { canvas: HTMLCanvasElement | null; label: [number, number, number, number] | null }

/**
 * 封面字图（白字透明底，alpha = 烫金 / 印刷覆盖率）：双线边框 + 四角菱形 + 标题 + 装饰线 + 副标题 + 署名。
 * 花底材质（大理石纹纸）不直接在纹路上烫字：中间贴一块深色书名签，字和边框都烫在签上。
 * （精装白封那条横色带、书名签本身的皮面在着色器里画，不进字图。）
 */
export function drawCoverArt(w: number, h: number, text: BookText, mat: BookMaterial, printer?: BookPrinter): CoverArt {
  const made = printer?.inspect ? makeCanvas(2,2) : makeCanvas(w, h)
  if (!made) return { canvas: null, label: null }
  const { c } = made
  const g = bookSurface(made.g,printer,'cover','封面')
  const white = '#ffffff'
  const fam = text.font
  g.clearRect(0, 0, w, h)
  if (mat.plate) {
    // 字从上往下排，排完按最后一行的位置定签有多高（签只比字块大一圈）
    const lx = w * 0.15
    const lw = w * 0.7
    const top = h * 0.17
    const pad = h * 0.05
    const bottom = block(g, text.title, w / 2, top + pad, w * 0.092, lw * 0.8, 2, {
      family: fam,
      weight: 800,
      color: white,
      lineH: 1.32,
      spacing: 0.06,
      minRatio: 0.55
    })
    ornament(g, w / 2, bottom + h * 0.02, w * 0.14, w * 0.005, white)
    let y = bottom + h * 0.04
    if (text.subtitle) y = block(g, text.subtitle, w / 2, y, w * 0.04, lw * 0.8, 1, { family: fam, weight: 500, color: white, lineH: 1.45 })
    if (text.author) y = block(g, text.author, w / 2, y + h * 0.012, w * 0.032, lw * 0.7, 1, { family: fam, weight: 600, color: white, spacing: 0.25 })
    const lh = Math.min(h * 0.62, y + pad * 0.8 - top)
    doubleFrame(g, lx + w * 0.022, top + w * 0.022, lw - w * 0.044, lh - w * 0.044, w * 0.7, white)
    return { canvas: c, label: [lx / w, top / h, (lx + lw) / w, (top + lh) / h] }
  }
  const inset = w * 0.07
  doubleFrame(g, inset, inset, w - inset * 2, h - inset * 2, w, white)
  // 标题块垂直居中在上 40% 处；两行放不下就缩字
  const titleSize = w * 0.118
  const titleTop = h * (text.subtitle ? 0.25 : 0.3)
  const bottom = block(g, text.title, w / 2, titleTop, titleSize, w * 0.72, 2, {
    family: fam,
    weight: 800,
    color: white,
    lineH: 1.32,
    spacing: 0.06
  })
  ornament(g, w / 2, bottom + h * 0.04, w * 0.2, w * 0.006, white)
  if (text.subtitle) {
    block(g, text.subtitle, w / 2, bottom + h * 0.075, w * 0.048, w * 0.68, 2, { family: fam, weight: 500, color: white, lineH: 1.5 })
  }
  if (text.author) {
    block(g, text.author, w / 2, h * 0.84, w * 0.04, w * 0.6, 1, { family: fam, weight: 600, color: white, spacing: 0.25 })
  }
  return { canvas: c, label: null }
}

/** 目标页排版：页眉要不要、章节标题和图注放哪（页高归一化：0 = 页顶，1 = 页底） */
type TargetPlan = {
  header: boolean
  chapter: { top: number; size: number } | null
  caption: { top: number; size: number } | null
  folio: boolean
}

/**
 * 推近到位时画框会切到页面：章节标题 / 图注要么整行在框里、要么整行在框外（宁可在框外，推满时画面干净），
 * 页眉和页码被框边切到就不画。
 */
function planTarget(L: BookLayout, win: PageWindow, chapterLines: number, captionLines: number): TargetPlan {
  const GAP = 0.014
  const r = L.rect
  const cut = (a: number, b: number): boolean => win.v0 > a - GAP && win.v0 < b + GAP
  const header = !cut(0.02, 0.082)
  const folioMid = 0.935
  const folio = !(win.v1 > folioMid - 0.018 - GAP && win.v1 < folioMid + 0.018 + GAP)
  let chapter: TargetPlan['chapter'] = null
  if (chapterLines > 0) {
    const below = r.v0 - 0.024
    const fit = (bandTop: number, size: number): TargetPlan['chapter'] => {
      const need = size * 1.32
      // 整个带子都在框里（框比页还大，或者标题本来就在视频旁边很近）
      if (win.v0 + GAP <= bandTop && below - bandTop >= need) return { top: bandTop + (below - bandTop - need) / 2, size }
      // 框外：标题整行落在框的上边之外
      const outBottom = Math.min(below, win.v0 - GAP)
      if (outBottom - bandTop >= need) return { top: bandTop + (outBottom - bandTop - need) / 2, size }
      // 框里：标题整行落在框的上边之内
      const inTop = Math.max(bandTop, win.v0 + GAP)
      if (below - inTop >= need) return { top: inTop + (below - inTop - need) / 2, size }
      return null
    }
    chapter = fit(header ? 0.09 : 0.03, 0.04) ?? fit(0.03, 0.04) ?? fit(0.03, 0.03) ?? fit(0.03, 0.022)
    if (chapter && chapter.top < 0.085 && header) {
      // 只有去掉页眉才放得下
      return { header: false, chapter, caption: planCaption(L, win, captionLines, GAP), folio }
    }
  }
  return { header, chapter, caption: planCaption(L, win, captionLines, GAP), folio }
}

function planCaption(L: BookLayout, win: PageWindow, lines: number, GAP: number): TargetPlan['caption'] {
  if (lines <= 0) return null
  const top0 = L.rect.v1 + 0.026
  const bottom = 0.905
  const fit = (size: number): TargetPlan['caption'] => {
    const need = size * 1.55 * lines
    if (win.v1 - GAP >= top0 + need || win.v1 + GAP <= top0) return bottom - top0 >= need ? { top: top0, size } : null
    // 框边切在图注上：挪到框外（紧贴框的下边）；框外放不下就留在框里（整行在框内）
    const outTop = win.v1 + GAP
    if (bottom - outTop >= need) return { top: outTop, size }
    return null
  }
  return fit(0.028) ?? fit(0.023) ?? fit(0.019)
}

export type PageKind = 'target' | 'left' | 'title' | 'toc' | 'notes'

/**
 * 书页字图（黑字透明底，alpha = 油墨覆盖率）。target 页在视频位置画一圈细框，视频由着色器贴进框里。
 */
export function drawPageArt(
  kind: PageKind,
  w: number,
  h: number,
  text: BookText,
  L: BookLayout,
  pageNo: number,
  win?: PageWindow,
  printer?: BookPrinter,
  surface = kind as string
): HTMLCanvasElement | null {
  const made = printer?.inspect ? makeCanvas(2,2) : makeCanvas(w, h)
  if (!made) return null
  const { c } = made
  const g = bookSurface(made.g,printer,surface,({target:'视频页',left:'导读页',notes:'笔记页',title:'扉页',toc:'目录页'})[kind]+(pageNo?' '+pageNo:''))
  const ink = '#000000'
  const fam = text.font
  g.clearRect(0, 0, w, h)
  const mx = w * 0.11
  // 页眉：书名小字 + 细线（目标页和左页都有，扉页 / 目录没有）
  const running = (): void => {
    g.globalAlpha = 0.55
    block(g, text.title, w / 2, h * 0.038, h * 0.022, w - mx * 2, 1, { family: fam, weight: 500, color: ink, spacing: 0.3 })
    g.fillStyle = ink
    g.fillRect(mx, h * 0.075, w - mx * 2, Math.max(1, h * 0.0012))
    g.globalAlpha = 1
  }
  const folio = (): void => {
    if (pageNo <= 0) return
    g.globalAlpha = 0.7
    block(g, String(pageNo), w / 2, h * 0.935, h * 0.022, w * 0.3, 1, { family: fam, weight: 500, color: ink })
    g.globalAlpha = 1
  }
  if (kind === 'target') {
    const r = L.rect
    const x0 = r.u0 * w
    const y0 = r.v0 * h
    const x1 = r.u1 * w
    const y1 = r.v1 * h
    const captionLines = text.caption
      ? wrapText(g, text.caption, h * 0.028, w - mx * 2, 2, h * 0.028 * 0.55, { family: fam, weight: 500 }).lines.length
      : 0
    const plan = planTarget(L, win ?? { u0: -1, v0: -1, u1: 2, v1: 2 }, text.chapter ? 1 : 0, Math.min(2, captionLines))
    if (plan.header) running()
    if (text.chapter && plan.chapter) {
      block(g, text.chapter, w / 2, plan.chapter.top * h, plan.chapter.size * h, w - mx * 2, 1, {
        family: fam,
        weight: 700,
        color: ink,
        spacing: 0.08,
        lineH: 1.32
      })
    }
    // 视频外框：外粗内细两道线（像书里印的插图框）
    const pad = h * 0.008
    g.strokeStyle = ink
    g.globalAlpha = 0.85
    g.lineWidth = Math.max(1, h * 0.0022)
    g.strokeRect(x0 - pad, y0 - pad, x1 - x0 + pad * 2, y1 - y0 + pad * 2)
    g.globalAlpha = 0.45
    g.lineWidth = Math.max(1, h * 0.001)
    g.strokeRect(x0 - pad * 1.9, y0 - pad * 1.9, x1 - x0 + pad * 3.8, y1 - y0 + pad * 3.8)
    g.globalAlpha = 1
    if (text.caption && plan.caption) {
      g.globalAlpha = 0.86
      block(g, text.caption, w / 2, plan.caption.top * h, plan.caption.size * h, w - mx * 2, 2, {
        family: fam,
        weight: 500,
        color: ink,
        lineH: 1.55
      })
      g.globalAlpha = 1
    }
    if (plan.folio) folio()
  } else if (kind === 'left') {
    running()
    const top = block(g, text.leftTitle || '本节导读', w / 2, h * 0.13, h * 0.046, w - mx * 2, 1, {
      family: fam,
      weight: 800,
      color: ink,
      spacing: 0.12
    })
    ornament(g, w / 2, top + h * 0.025, w * 0.14, Math.max(1, h * 0.0022), ink)
    let y = top + h * 0.075
    const items = text.leftItems.length ? text.leftItems : [text.caption || text.subtitle].filter(Boolean)
    items.slice(0, 6).forEach((item, i) => {
      const label = `${NUMS[i] ?? i + 1}、`
      const size = h * 0.031
      // 序号和正文同一个字重：加粗时 Chromium 画可变字体（Noto Serif SC VF）同字号两种字重会混，
      // 实测「四、」是粗的、「一 二 三、」却是细的，一列序号粗细不齐；同字重就没有这个问题
      g.font = fontString({ family: fam, size, weight: 500 })
      g.fillStyle = ink
      g.textAlign = 'left'
      g.textBaseline = 'middle'
      g.fillText(label, mx, y + size * 0.72)
      const lw = g.measureText(label).width
      const bottom = block(g, item, mx + lw, y, size, w - mx * 2 - lw, 3, {
        family: fam,
        weight: 500,
        color: ink,
        align: 'left',
        lineH: 1.5,
        minRatio: 0.75
      })
      y = bottom + h * 0.022
    })
    folio()
  } else if (kind === 'title') {
    const top = block(g, text.title, w / 2, h * 0.3, h * 0.062, w - mx * 2, 2, { family: fam, weight: 800, color: ink, lineH: 1.35, spacing: 0.08 })
    ornament(g, w / 2, top + h * 0.035, w * 0.16, Math.max(1, h * 0.0024), ink)
    if (text.subtitle) block(g, text.subtitle, w / 2, top + h * 0.07, h * 0.03, w - mx * 2, 2, { family: fam, weight: 500, color: ink })
    if (text.author) {
      g.globalAlpha = 0.8
      block(g, text.author, w / 2, h * 0.78, h * 0.026, w - mx * 2, 1, { family: fam, weight: 600, color: ink, spacing: 0.3 })
      g.globalAlpha = 1
    }
  } else if (kind === 'toc') {
    const top = block(g, '目 录', w / 2, h * 0.12, h * 0.05, w - mx * 2, 1, { family: fam, weight: 800, color: ink, spacing: 0.5 })
    const items = text.toc.length ? text.toc : [text.chapter || text.title, ...text.leftItems].filter(Boolean)
    const size = h * 0.03
    items.slice(0, 9).forEach((item, i) => {
      const y = top + h * 0.06 + i * h * 0.068
      g.font = fontString({ family: fam, size, weight: 500 })
      g.fillStyle = ink
      g.textBaseline = 'middle'
      g.textAlign = 'left'
      let label = item
      const maxW = w - mx * 2 - size * 3
      while (label.length > 1 && g.measureText(label).width > maxW) label = label.slice(0, -1)
      if (label !== item) label = label.slice(0, -1) + '…'
      g.fillText(label, mx, y)
      const lw = g.measureText(label).width
      g.textAlign = 'right'
      g.fillText(String(i * 6 + 3), w - mx, y)
      // 点线引导
      g.globalAlpha = 0.45
      const x0 = mx + lw + size * 0.5
      const x1 = w - mx - size * 1.6
      bookMark(g,'dots','目录引线',(x0+x1)/2,y,undefined,c=>{
        for (let x = x0; x < x1; x += size * 0.42) c.fillRect(x, y + size * 0.28, size * 0.09, size * 0.09)
      })
      g.globalAlpha = 1
    })
  } else {
    // 笔记页：页眉小标题 + 浅色横格
    g.globalAlpha = 0.6
    block(g, '笔 记', w / 2, h * 0.1, h * 0.032, w - mx * 2, 1, { family: fam, weight: 700, color: ink, spacing: 0.4 })
    g.globalAlpha = 0.16
    g.fillStyle = ink
    for (let y = h * 0.2; y < h * 0.9; y += h * 0.05) g.fillRect(mx, y, w - mx * 2, Math.max(1, h * 0.0012))
    g.globalAlpha = 1
    folio()
  }
  return c
}

/**
 * 文字贴图缓存键：字的内容、字体、版面、推近到位时的取景（目标页按它避让画框），
 * 加上字体加载状态（字体后到时要重画，不然一直是回退字形）。
 */
export function bookArtKey(values: MotionValues, L: BookLayout, flips: number, frameAspect: number): string {
  const t = bookTextOf(values)
  const fonts = typeof document !== 'undefined' && document.fonts ? `${document.fonts.status}:${document.fonts.size}` : ''
  const win = bookPushWindow(L, values, frameAspect)
  const w = [win.u0, win.v0, win.u1, win.v1].map((n) => n.toFixed(3)).join(',')
  return JSON.stringify([t, strParam(values, 'material', ''), L.aspect.toFixed(3), flips, w, fonts, new EffectMembers(values).staticKey('bk-art-')])
}

export type BookArt = {
  cover: HTMLCanvasElement | null
  /** 封面书名签（封面 uv）；没有 = null */
  label: [number, number, number, number] | null
  target: HTMLCanvasElement | null
  left: HTMLCanvasElement | null
  /** 第 k 张翻页的正面 / 背面 */
  front: Array<HTMLCanvasElement | null>
  back: Array<HTMLCanvasElement | null>
}

/** 整本书的字图。目标页画 2048 宽（推近后整页铺满画面，字要清楚），其余 1024 宽就够 */
export function buildBookArt(values: MotionValues, L: BookLayout, flips: number, frameAspect: number, inspect?:ObjectDescriptor[]): BookArt {
  const changes=new EffectMembers(values)
  const printer=inspect||changes.staticKey('bk-art-')?new BookPrinter(changes,inspect):undefined
  const text = bookTextOf(values)
  const ratio = L.pageH / L.pageW
  const coverW = 1536
  const coverArt = drawCoverArt(coverW, coverW * (L.boardH / L.boardW), text, bookMaterialOf(values),printer)
  const win = bookPushWindow(L, values, frameAspect)
  const target = drawPageArt('target', 2048, 2048 * ratio, text, L, flips * 2 + 1, win,printer)
  const left = flips > 0 ? drawPageArt('left', 1024, 1024 * ratio, text, L, flips * 2,undefined,printer) : null
  const front: Array<HTMLCanvasElement | null> = []
  const back: Array<HTMLCanvasElement | null> = []
  for (let k = 0; k < flips; k += 1) {
    front.push(drawPageArt(k === 0 ? 'title' : 'toc', 1024, 1024 * ratio, text, L, k === 0 ? 0 : k * 2 + 1,undefined,printer,'front'+k))
    back.push(k === flips - 1 ? left : drawPageArt('notes', 1024, 1024 * ratio, text, L, k * 2 + 2,undefined,printer,'back'+k))
  }
  printer?.finish()
  return { cover: coverArt.canvas, label: coverArt.label, target, left, front, back }
}

// ── 没有 WebGL2 时的兜底：平面版（镜头只做推拉，翻页用横向压扁） ───────────────

function tint(c: RGB, k: number): RGB {
  return [clamp(c[0] * k, 0, 1), clamp(c[1] * k, 0, 1), clamp(c[2] * k, 0, 1)]
}

/** 透明底字图按指定颜色上色（兜底用，只上色不做光影） */
function tinted(art: HTMLCanvasElement | null, color: string, cache: Map<string, HTMLCanvasElement>): HTMLCanvasElement | null {
  if (!art) return null
  const key = `${color}:${art.width}x${art.height}:${(art as unknown as { __id?: number }).__id ?? 0}`
  const hit = cache.get(key)
  if (hit) return hit
  const made = makeCanvas(art.width, art.height)
  if (!made) return null
  made.g.drawImage(art, 0, 0)
  made.g.globalCompositeOperation = 'source-in'
  made.g.fillStyle = color
  made.g.fillRect(0, 0, art.width, art.height)
  if (cache.size > 24) cache.clear()
  cache.set(key, made.c)
  return made.c
}

const tintCache = new Map<string, HTMLCanvasElement>()
let artSerial = 0
export function stampArt(art: BookArt): BookArt {
  for (const c of [art.cover, art.target, art.left, ...art.front, ...art.back]) {
    if (c) (c as unknown as { __id?: number }).__id = ++artSerial
  }
  return art
}

/**
 * Canvas2D 兜底：正上方看的平面书。镜头按 3D 版同一套机位换算成缩放平移；封面 / 书页翻动用横向压扁 + 明暗。
 * 只在拿不到 WebGL2 的机器上走（远程桌面、虚拟机），保证效果不会变成空白。
 */
export function paintBook2d(
  ctx: Ctx,
  W: number,
  H: number,
  video: CanvasImageSource | null,
  videoBox: { x: number; y: number; w: number; h: number },
  values: MotionValues,
  L: BookLayout,
  tl: BookTimeline,
  t: number,
  art: BookArt
): BookScene {
  const frame: FrameFit = { fw: videoBox.w / W, fh: videoBox.h / H, aspect: W / H }
  const parts=new EffectMembers(values)
  const clocks=bookTimes(parts,t,tl)
  const snapshot=(at:number)=>bookSceneAt(L,values,tl,at,frame)
  const scene=snapshot(clocks.cameraAt)
  if(clocks.coverAt!==clocks.cameraAt)scene.cover=snapshot(clocks.coverAt).cover
  scene.sheets=scene.sheets.map((s,i)=>clocks.leaves[i].time===clocks.cameraAt?s:snapshot(clocks.leaves[i].time).sheets[i])
  const cam = scene.camera
  editBookCamera(cam,clocks.camera)
  const ppu = H / (2 * cam.dist * Math.tan(BOOK_FOV / 2))
  const sx = (x: number): number => W / 2 + (x - cam.target[0]) * ppu
  const sy = (y: number): number => H / 2 - (y - cam.target[1]) * ppu
  const desk = deskOf(values)
  const mat = bookMaterialOf(values)
  const paper = paperColorOf(values)
  const foil = strParam(values, 'foil', 'gold')
  const g = ctx
  g.save()
  g.setTransform(1, 0, 0, 1, 0, 0)
  if(clocks.camera.angle) {
    g.translate(W/2,H/2)
    g.rotate(clocks.camera.angle*Math.PI/180)
    g.translate(-W/2,-H/2)
  }
  for(const edit of parts.at('bk-desk',t))book2dPart(g,edit,W/2,H/2,ppu,()=>{
  const bg = g.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.hypot(W, H) / 2)
  bg.addColorStop(0, css(desk.a))
  bg.addColorStop(1, css(desk.b))
  g.fillStyle = edit.tint??bg
  g.fillRect(0, 0, W, H)
  })
  const x0 = sx(0)
  const yTop = sy(L.boardH / 2)
  const bw = L.boardW * ppu
  const bh = L.boardH * ppu
  for(const edit of parts.at('bk-back',t))book2dPart(g,edit,x0,yTop+bh/2,ppu,()=>{
  g.save()
  g.shadowColor = 'rgba(0,0,0,0.45)'
  g.shadowBlur = bh * 0.06
  g.shadowOffsetX = bh * 0.015
  g.shadowOffsetY = bh * 0.025
  g.fillStyle = edit.tint??css(tint(mat.base, 0.6))
  const openW = scene.cover > Math.PI / 2 ? bw * Math.min(1, -Math.cos(scene.cover)) : 0
  g.fillRect(x0 - openW, yTop, bw + openW, bh)
  g.restore()
  })
  // 右侧书页（目标页 + 视频）
  const px = sx(L.gutter)
  const py = sy(L.pageH / 2)
  const pw = L.pageW * ppu
  const ph = L.pageH * ppu
  for(const edit of parts.at('bk-page',t))book2dPart(g,edit,x0,yTop+bh/2,ppu,()=>{
  g.fillStyle = edit.tint??css(paper)
  g.fillRect(px, py, pw, ph)
  const source=video
  if (source) for(const media of parts.at('bk-video',t))book2dPart(g,media,px+(L.rect.u0+L.rect.u1)*pw/2,py+(L.rect.v0+L.rect.v1)*ph/2,pw,()=>{
    const r = L.rect
    g.drawImage(source, videoBox.x, videoBox.y, videoBox.w, videoBox.h, px + r.u0 * pw, py + r.v0 * ph, (r.u1 - r.u0) * pw, (r.v1 - r.v0) * ph)
  })
  const inkTarget = tinted(art.target, css(INK, 0.92), tintCache)
  if (inkTarget) g.drawImage(inkTarget, px, py, pw, ph)
  // 书脊处的阴影
  })
  for(const edit of parts.at('bk-edges',t))book2dPart(g,edit,px,py+ph/2,ppu,()=>{
  const gut = g.createLinearGradient(px, 0, px + pw * 0.08, 0)
  gut.addColorStop(0, 'rgba(0,0,0,0.28)')
  gut.addColorStop(1, 'rgba(0,0,0,0)')
  g.fillStyle = edit.tint??gut
  g.fillRect(px, py, pw * 0.08, ph)
  })
  // 左边：翻过去的最后一页（背面）或封面内侧
  let landed=0
  scene.sheets.forEach((s,i)=>{if(s.p>=1&&clocks.leaves[i]?.alpha!==0)landed=i+1})
  if (scene.cover > Math.PI / 2) book2dPart(g,landed?clocks.leaves[landed-1]:clocks.cover,x0,yTop+bh/2,ppu,()=>{
    const k = Math.min(1, -Math.cos(scene.cover))
    g.fillStyle = landed > 0 ? css(paper) : css(tint(paper, 0.94))
    g.fillRect(x0 - pw * k - L.gutter * ppu, py, pw * k, ph)
    if (landed > 0) {
      const leftArt = tinted(art.back[landed - 1], css(INK, 0.9), tintCache)
      if (leftArt) g.drawImage(leftArt, x0 - pw * k - L.gutter * ppu, py, pw * k, ph)
    }
  })
  // 正在翻的页：横向压扁 + 越立起来越暗
  scene.sheets.forEach((s, k) => {
    for(const edit of parts.at('bk-leaf-'+k,t))book2dPart(g,edit,x0,yTop+bh/2,ppu,()=>{
    if (s.p <= 0 || s.p >= 1) {
      if (s.p <= 0 && scene.cover > Math.PI * 0.6) {
        // 还没翻的最上面一页盖在目标页上
        const still = scene.sheets.findIndex((o,i) => o.p <= 0&&clocks.leaves[i]?.alpha!==0)
        if (still === k) {
          g.fillStyle = edit.tint??css(paper)
          g.fillRect(px, py, pw, ph)
          const art2 = tinted(art.front[k], css(INK, 0.92), tintCache)
          if (art2) g.drawImage(art2, px, py, pw, ph)
        }
      }
      return
    }
    const ang = s.p * Math.PI
    const c = Math.cos(ang)
    const w2 = Math.abs(c) * pw
    const showFront = c > 0
    const xs = showFront ? px : px - w2 - L.gutter * ppu * 2
    g.fillStyle = edit.tint??css(tint(paper, 0.8 + 0.2 * Math.abs(c)))
    g.fillRect(xs, py, w2, ph)
    const art2 = tinted(showFront ? art.front[k] : art.back[k], css(INK, 0.9), tintCache)
    if (art2 && w2 > 2) g.drawImage(art2, xs, py, w2, ph)
    })
  })
  // 封面：没翻过 90° 时压扁盖在右边，带标题
  if (scene.cover < Math.PI / 2) for(const edit of parts.at('bk-front',t))book2dPart(g,edit,x0,yTop+bh/2,ppu,()=>{
    const c = Math.cos(scene.cover)
    const w2 = bw * c
    g.fillStyle = edit.tint??css(tint(mat.base, 0.75 + 0.25 * c))
    g.fillRect(x0, yTop, w2, bh)
    if (art.label && mat.plate) {
      const [u0, v0, u1, v1] = art.label
      g.fillStyle = css(tint(mat.plate, 0.75 + 0.25 * c))
      g.fillRect(x0 + u0 * w2, yTop + v0 * bh, (u1 - u0) * w2, (v1 - v0) * bh)
    }
    const art2 = tinted(art.cover, css(foilColorOf(foil, mat)), tintCache)
    if (art2 && w2 > 2) g.drawImage(art2, x0, yTop, w2, bh)
  })
  const light=parts.first('bk-light',t)
  if(light.tint||light.alpha!=null||light.x||light.y||light.z){
    const shade=g.createRadialGradient(W*(.5+(light.x??0)),H*(.5+(light.y??0)),0,W/2,H/2,Math.hypot(W,H)*.7)
    const intensity=(light.alpha??1)*Math.max(.05,1+(light.z??0))
    const color=rgbOf(light.tint,intensity<1?[0,0,0]:[1,1,1])
    shade.addColorStop(0,css(color,Math.min(.9,(light.tint?0.3:0.05)+Math.abs(1-intensity)*.5)))
    shade.addColorStop(1,css(color,0))
    g.fillStyle=shade
    g.fillRect(0,0,W,H)
  }
  const shade=parts.first('bk-vignette',t)
  // 暗角
  if (scene.vignette > 0) {
    const v = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.hypot(W, H) * 0.6)
    v.addColorStop(0, 'rgba(0,0,0,0)')
    v.addColorStop(1,css(rgbOf(shade.tint,[0,0,0]),0.35*scene.vignette*(shade.alpha??1)))
    g.fillStyle = v
    g.fillRect(0, 0, W, H)
  }
  g.restore()
  return scene
}

// ── 缩略图 ────────────────────────────────────────────────────────────

export function paintBookThumbArt(ctx: Ctx, width: number, height: number): void {
  const s = Math.min(width, height)
  const g = ctx
  const bg = g.createLinearGradient(0, 0, 0, height)
  bg.addColorStop(0, '#8a6038')
  bg.addColorStop(1, '#5d3c22')
  g.fillStyle = bg
  g.fillRect(0, 0, width, height)
  const cx = width / 2
  const cy = height / 2
  const pw = s * 0.4
  const ph = s * 0.56
  g.save()
  g.shadowColor = 'rgba(0,0,0,0.45)'
  g.shadowBlur = s * 0.05
  g.shadowOffsetY = s * 0.02
  g.fillStyle = '#4a2716'
  g.fillRect(cx - pw - s * 0.02, cy - ph / 2 - s * 0.015, pw * 2 + s * 0.04, ph + s * 0.03)
  g.restore()
  g.fillStyle = '#f1e8d3'
  g.fillRect(cx - pw, cy - ph / 2, pw, ph)
  g.fillRect(cx, cy - ph / 2, pw, ph)
  const gut = g.createLinearGradient(cx - s * 0.04, 0, cx + s * 0.04, 0)
  gut.addColorStop(0, 'rgba(0,0,0,0)')
  gut.addColorStop(0.5, 'rgba(0,0,0,0.25)')
  gut.addColorStop(1, 'rgba(0,0,0,0)')
  g.fillStyle = gut
  g.fillRect(cx - s * 0.04, cy - ph / 2, s * 0.08, ph)
  // 右页：视频框 + 播放三角
  const vx = cx + pw * 0.1
  const vy = cy - ph * 0.18
  const vw = pw * 0.8
  const vh = vw * 0.5625
  g.fillStyle = '#3d6fa8'
  g.fillRect(vx, vy, vw, vh)
  g.fillStyle = '#ffffff'
  g.beginPath()
  g.moveTo(vx + vw * 0.42, vy + vh * 0.3)
  g.lineTo(vx + vw * 0.42, vy + vh * 0.7)
  g.lineTo(vx + vw * 0.62, vy + vh * 0.5)
  g.closePath()
  g.fill()
  // 左页几行字
  g.fillStyle = 'rgba(42,36,32,0.55)'
  for (let i = 0; i < 5; i += 1) g.fillRect(cx - pw * 0.85, cy - ph * 0.3 + i * ph * 0.11, pw * (i === 0 ? 0.45 : 0.7), Math.max(1, s * 0.012))
  g.fillStyle = 'rgba(42,36,32,0.8)'
  g.fillRect(vx, vy - ph * 0.1, vw * 0.5, Math.max(1, s * 0.016))
}
