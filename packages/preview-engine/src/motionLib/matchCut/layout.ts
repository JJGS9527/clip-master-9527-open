/**
 * 同词快切片头的排版：字宽缓存折行、中文两端对齐、把「聚焦的词」当成不能拆开的一块排进去并记下它在页面上的位置，
 * 以及整页调色（黑白 / 暖调在取色时就换掉，不用画布滤镜 —— 滤镜是逐次绘制生效的，几十次 fillText 就是几十个离屏层）。
 */
import { clamp } from '../kit'
import { capturingPaint, paintSection } from '../../paintObjects'

export type C = CanvasRenderingContext2D

export type View = { x0: number; y0: number; x1: number; y1: number; rows?: { y0:number; y1:number } }

/** 关键词在页面坐标里的位置：x = 左端，base = 基线，w = 宽，asc / desc = 墨迹上下（相对基线），em = 字号 */
export type WordBox = { x: number; base: number; w: number; asc: number; desc: number; em: number }

/**
 * 字体串。同一族、同字号、不同字重的字在 Chromium 里会串（可变字体的字形缓存不认字重，书本开场的页码踩过）：
 * 字号按字重错开一点点（700 大 0.6%，看不出来），缓存键就分开了。
 */
export function fontOf(size: number, weight: number, family: string, italic = false): string {
  const wt = Math.round(clamp(weight, 100, 900))
  const s = size * (1 + (wt - 400) * 2e-5)
  return `${italic ? 'italic ' : ''}${wt} ${s.toFixed(3)}px ${family}`
}

// ── 字宽 / 墨迹缓存（字体加载状态变了整个清掉） ─────────────────────

const widths = new Map<string, Map<string, number>>()
const inks = new Map<string, { asc: number; desc: number }>()
let fontsKey = ''

/** 系统 / 字体包里的字体是陆续到的：到了一个就要重新量（返回 true = 变了，页面缓存也该清） */
export function syncFonts(): boolean {
  const fonts = typeof document !== 'undefined' ? document.fonts : undefined
  const key = fonts ? `${fonts.status}:${fonts.size}` : 'none'
  if (key === fontsKey) return false
  fontsKey = key
  widths.clear()
  inks.clear()
  return true
}

export function textW(c: C, font: string, s: string): number {
  let map = widths.get(font)
  if (!map) {
    if (widths.size > 96) widths.clear()
    map = new Map()
    widths.set(font, map)
  }
  let w = map.get(s)
  if (w === undefined) {
    c.font = font
    w = c.measureText(s).width
    if (map.size > 6000) map.clear()
    map.set(s, w)
  }
  return w
}

/** 一段字的墨迹上下沿（相对基线）。量不到（老内核）按中文字面框估 */
export function inkOf(c: C, font: string, s: string, em: number): { asc: number; desc: number } {
  const key = `${font}|${s}`
  let hit = inks.get(key)
  if (!hit) {
    c.font = font
    const m = c.measureText(s)
    const asc = Number.isFinite(m.actualBoundingBoxAscent) && m.actualBoundingBoxAscent > 0 ? m.actualBoundingBoxAscent : em * 0.84
    const desc = Number.isFinite(m.actualBoundingBoxDescent) ? m.actualBoundingBoxDescent : em * 0.08
    hit = { asc, desc }
    if (inks.size > 2000) inks.clear()
    inks.set(key, hit)
  }
  return hit
}

type Spaced = C & { letterSpacing?: string }

export function setLS(c: C, px: number): void {
  const s = c as Spaced
  if (typeof s.letterSpacing === 'string') s.letterSpacing = px ? `${px.toFixed(3)}px` : '0px'
}

export const hasLetterSpacing = (c: C): boolean => typeof (c as Spaced).letterSpacing === 'string'

// ── 折行 ────────────────────────────────────────────────────────────

/** 一段字；at = 关键词（要对齐的那一处）在 text 里的下标，没有 = 这段不含 */
export type Para = { text: string; at?: number }

export type Run = { t: string; x: number; hot: boolean }
/** y = 基线 */
export type Line = { y: number; runs: Run[]; ls: number }

export type Flow = { lines: Line[]; font: string; em: number; bottom: number; focus: WordBox | null }

export type FlowOpts = {
  font: string
  em: number
  x: number
  /** 第一行行框的上沿 */
  y: number
  w: number
  /** 行距（绝对值） */
  lh: number
  /** 段首缩进（em） */
  indent?: number
  /** 非段末行两端对齐（中文书报） */
  justify?: boolean
  /** 段间距（绝对值） */
  gap?: number
  maxLines?: number
  align?: 'left' | 'center' | 'right'
  /** 标题用：折成几行时每行差不多长（不让最后一行只剩一两个字） */
  balance?: boolean
}

const TOKEN = /[A-Za-z0-9][A-Za-z0-9.,'’%\-+#@_/:]*\s*|\s+|./gsu
const NO_START = '，。！？；：、）》」』】,.!?;:)…%”’'
const NO_END = '（《「『【(“‘'

type Tok = { t: string; w: number; hot: boolean; n: number; space: boolean }

function toks(c: C, font: string, s: string, hot: boolean): Tok[] {
  if (!s) return []
  if (hot) return [{ t: s, w: textW(c, font, s), hot: true, n: Array.from(s).length, space: false }]
  return (s.match(TOKEN) ?? []).map((t) => ({ t, w: textW(c, font, t), hot: false, n: Array.from(t).length, space: /^\s+$/.test(t) }))
}

/** 这一段拆成 token：关键词那一处是一整块（不会被折成两行） */
function tokenize(c: C, font: string, para: Para, word: string): Tok[] {
  if (para.at === undefined || para.at < 0 || para.text.slice(para.at, para.at + word.length) !== word) return toks(c, font, para.text, false)
  return [...toks(c, font, para.text.slice(0, para.at), false), ...toks(c, font, word, true), ...toks(c, font, para.text.slice(para.at + word.length), false)]
}

/**
 * 排一组段落。基线放在行框正中偏下（中文字面框的中心在基线上方约 0.38em），
 * 两端对齐靠字间距（canvas letterSpacing，没有就不对齐）。返回每行的几段字和关键词的位置。
 */
export function flow(c: C, word: string, paras: Para[], o: FlowOpts): Flow {
  if (o.balance && paras.length === 1) {
    const total = tokenize(c, o.font, paras[0], word).reduce((s, tk) => s + tk.w, 0)
    const n = Math.ceil(total / Math.max(1, o.w))
    if (n > 1) o = { ...o, balance: false, w: Math.min(o.w, total / n + o.em * 1.2) }
  }
  const lines: Line[] = []
  let focus: WordBox | null = null
  let top = o.y
  const justify = Boolean(o.justify) && hasLetterSpacing(c)
  const full = (): boolean => Boolean(o.maxLines && lines.length >= o.maxLines)
  for (const para of paras) {
    if (full()) break
    const list = tokenize(c, o.font, para, word)
    let first = true
    let cur: Tok[] = []
    let curW = 0
    const avail = (): number => o.w - (first ? (o.indent ?? 0) * o.em : 0)
    const flush = (last: boolean): void => {
      while (cur.length && cur[cur.length - 1].space) curW -= cur.pop()?.w ?? 0
      if (!cur.length) return
      const n = cur.reduce((s, tk) => s + tk.n, 0)
      let ls = 0
      if (justify && !last && n > 1) {
        const extra = avail() - curW
        if (extra > 0 && extra < o.em * 2.2) ls = extra / (n - 1)
      }
      const lineW = curW + ls * (n - 1)
      let x = o.x + (first ? (o.indent ?? 0) * o.em : 0)
      if (o.align === 'center') x = o.x + (o.w - lineW) / 2
      else if (o.align === 'right') x = o.x + o.w - lineW
      const y = top + o.lh / 2 + o.em * 0.36
      const runs: Run[] = []
      let buf = ''
      let bufX = x
      for (const tk of cur) {
        if (tk.hot) {
          if (buf) runs.push({ t: buf, x: bufX, hot: false })
          buf = ''
          runs.push({ t: tk.t, x, hot: true })
          const ink = inkOf(c, o.font, tk.t, o.em)
          focus = { x, base: y, w: tk.w + ls * (tk.n - 1), asc: ink.asc, desc: ink.desc, em: o.em }
          x += tk.w + ls * tk.n
          bufX = x
          continue
        }
        if (!buf) bufX = x
        buf += tk.t
        x += tk.w + ls * tk.n
      }
      if (buf) runs.push({ t: buf, x: bufX, hot: false })
      lines.push({ y, runs, ls })
      top += o.lh
      first = false
      cur = []
      curW = 0
    }
    for (const tk of list) {
      if (cur.length && curW + tk.w > avail() + 0.01) {
        // 行首禁则：标点挂在行尾
        if (!tk.hot && tk.n === 1 && NO_START.includes(tk.t)) {
          cur.push(tk)
          curW += tk.w
          continue
        }
        let carry: Tok | null = null
        const last = cur[cur.length - 1]
        if (cur.length > 1 && !last.hot && last.n === 1 && NO_END.includes(last.t)) {
          carry = cur.pop() ?? null
          curW -= carry?.w ?? 0
        }
        flush(false)
        if (full()) break
        if (carry) {
          cur.push(carry)
          curW += carry.w
        }
        if (tk.space) continue
      }
      cur.push(tk)
      curW += tk.w
    }
    if (!full()) flush(true)
    top += o.gap ?? 0
  }
  return { lines, font: o.font, em: o.em, bottom: top, focus }
}

/** 画一组排好的字（只画落在 view 里的行）；hot = 关键词那一块的颜色（不给 = 和正文一样） */
// A page can show the same word in a search box, links and the highlighted
// result. Identify the exact measured baseline, including nested transforms.
const anchors = new WeakMap<C, DOMPoint>()
export const hasPageAnchor = (c:C) => anchors.has(c)
export function drawFocusedPage(c:C, box:WordBox, draw:()=>void):void {
  if (!capturingPaint(c)) { draw(); return }
  anchors.set(c, c.getTransform().transformPoint({ x:box.x, y:box.base }))
  try { draw() } finally { anchors.delete(c) }
}

export function pageText(c:C, text:string, x:number, y:number):void {
  const anchor = anchors.get(c)
  if (anchor) {
    const pt = c.getTransform().transformPoint({ x, y })
    if (Math.abs(anchor.x - pt.x) < .001 && Math.abs(anchor.y - pt.y) < .001) {
      paintSection(c, { id:'mcword', name:'关键词' }, dest=>dest.fillText(text, x, y))
      return
    }
  }
  c.fillText(text, x, y)
}

export function drawFlow(c: C, f: Flow, color: string, view: View | null, hot?: string, others?: { word: string; color: string }): void {
  c.font = f.font
  c.textAlign = 'left'
  c.textBaseline = 'alphabetic'
  c.fillStyle = color
  const rows = view?.rows ?? view
  for (const line of f.lines) {
    if (rows && (line.y + f.em * 0.5 < rows.y0 || line.y - f.em * 1.2 > rows.y1)) continue
    if (line.ls) setLS(c, line.ls)
    for (const r of line.runs) {
      if (r.hot && hot) {
        c.fillStyle = hot
        pageText(c, r.t, r.x, line.y)
        c.fillStyle = color
      } else if (others && !r.hot && r.t.includes(others.word)) {
        drawWithOthers(c, f.font, r, line, others, color)
      } else pageText(c, r.t, r.x, line.y)
    }
    if (line.ls) setLS(c, 0)
  }
}

/** 一段字里出现的其它关键词也上色（搜索结果飘红、网页里全部匹配） */
function drawWithOthers(c: C, font: string, r: Run, line: Line, others: { word: string; color: string }, color: string): void {
  const parts = r.t.split(others.word)
  let x = r.x
  parts.forEach((part, i) => {
    if (part) {
      c.fillStyle = color
      pageText(c, part, x, line.y)
      x += textW(c, font, part) + line.ls * Array.from(part).length
    }
    if (i < parts.length - 1) {
      c.fillStyle = others.color
      pageText(c, others.word, x, line.y)
      x += textW(c, font, others.word) + line.ls * Array.from(others.word).length
    }
  })
  c.fillStyle = color
  c.font = font
}

/** 单行字（不折行），返回宽度；align 相对 x */
export function line1(c: C, s: string, x: number, y: number, font: string, color: string, align: CanvasTextAlign = 'left', ls = 0): number {
  if (!s) return 0
  c.font = font
  c.fillStyle = color
  c.textAlign = align
  c.textBaseline = 'alphabetic'
  if (ls) setLS(c, ls)
  pageText(c, s, x, y)
  if (ls) setLS(c, 0)
  c.textAlign = 'left'
  return c.measureText(s).width
}

/**
 * 单行里放关键词（标题、搜索框、气泡这类不折行的地方）：返回关键词的位置。
 * text 里关键词那一处在 at；整行按 align 放在 x（基线 y）。
 */
export function lineWithWord(c: C, word: string, text: string, at: number, x: number, y: number, font: string, em: number, align: 'left' | 'center' = 'left'): { runs: Run[]; focus: WordBox; w: number } {
  const before = text.slice(0, at)
  const after = text.slice(at + word.length)
  const wb = textW(c, font, before)
  const ww = textW(c, font, word)
  const wa = textW(c, font, after)
  const total = wb + ww + wa
  const x0 = align === 'center' ? x - total / 2 : x
  const ink = inkOf(c, font, word, em)
  const runs: Run[] = []
  if (before) runs.push({ t: before, x: x0, hot: false })
  runs.push({ t: word, x: x0 + wb, hot: true })
  if (after) runs.push({ t: after, x: x0 + wb + ww, hot: false })
  return { runs, focus: { x: x0 + wb, base: y, w: ww, asc: ink.asc, desc: ink.desc, em }, w: total }
}

export function drawRuns(c: C, runs: Run[], y: number, font: string, color: string, hot?: string): void {
  c.font = font
  c.textAlign = 'left'
  c.textBaseline = 'alphabetic'
  for (const r of runs) {
    c.fillStyle = r.hot && hot ? hot : color
    pageText(c, r.t, r.x, y)
  }
}

// ── 调色：取色时换掉 ─────────────────────────────────────────────────

const toneCache = new Map<string, string>()

function parseHex(hex: string): [number, number, number, number] | null {
  const m = /^#([0-9a-f]{3,8})$/i.exec(hex.trim())
  if (!m) {
    const r = /^rgba?\(([^)]+)\)$/i.exec(hex.trim())
    if (!r) return null
    const p = r[1].split(/[\s,/]+/).filter(Boolean).map(Number)
    return p.length >= 3 ? [p[0], p[1], p[2], Number.isFinite(p[3]) ? p[3] : 1] : null
  }
  let h = m[1]
  if (h.length === 3 || h.length === 4) h = [...h].map((ch) => ch + ch).join('')
  if (h.length !== 6 && h.length !== 8) return null
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1]
}

/** 按整片的调色把一个颜色换掉（natural 原样；mono 去色加一点反差；warm 往旧纸的棕黄里拉） */
export function toneColor(look: string, color: string): string {
  if (look !== 'mono' && look !== 'warm') return color
  const key = `${look}|${color}`
  const hit = toneCache.get(key)
  if (hit) return hit
  const p = parseHex(color)
  let out = color
  if (p) {
    const [r, g, b, a] = p
    let R = r
    let G = g
    let B = b
    if (look === 'mono') {
      const y = clamp((0.299 * r + 0.587 * g + 0.114 * b - 128) * 1.1 + 128, 0, 255)
      R = y
      G = y
      B = y
    } else {
      const sr = 0.393 * r + 0.769 * g + 0.189 * b
      const sg = 0.349 * r + 0.686 * g + 0.168 * b
      const sb = 0.272 * r + 0.534 * g + 0.131 * b
      R = clamp(r * 0.35 + sr * 0.65, 0, 255)
      G = clamp(g * 0.35 + sg * 0.65, 0, 255)
      B = clamp(b * 0.35 + sb * 0.6, 0, 255)
    }
    out = `rgba(${Math.round(R)},${Math.round(G)},${Math.round(B)},${a.toFixed(3)})`
  }
  if (toneCache.size > 1500) toneCache.clear()
  toneCache.set(key, out)
  return out
}

/** 带透明度的颜色（#rrggbb + alpha） */
export function alphaOf(color: string, a: number): string {
  const p = parseHex(color)
  if (!p) return color
  return `rgba(${p[0]},${p[1]},${p[2]},${clamp(p[3] * a, 0, 1).toFixed(3)})`
}

/** 压暗一个颜色（f = 0..1 往黑里拉，透明度不变）：纸下面垫着的那一页 */
export function darker(color: string, f: number): string {
  const p = parseHex(color)
  if (!p) return color
  const k = 1 - clamp(f, 0, 1)
  return `rgba(${Math.round(p[0] * k)},${Math.round(p[1] * k)},${Math.round(p[2] * k)},${p[3].toFixed(3)})`
}

export function lumaOf(color: string): number {
  const p = parseHex(color)
  if (!p) return 0.5
  return (0.299 * p[0] + 0.587 * p[1] + 0.114 * p[2]) / 255
}
