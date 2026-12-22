/**
 * 三维动效 风格6「SaaS 网页动效」的绘制工具箱（零件在 fxEb7Saas*.ts，注册在 fxEb7Saas.ts）。
 *
 * 画风对标产品官网 / 发布会片：近黑底 + 极光 + 渐隐网格，玻璃卡片（半透明面、1px 渐变描边、顶边高光、长软投影），
 * 边框流光（锥形渐变绕着描边转），大标题逐词由模糊变清晰，界面窗口 3D 倾斜立正，macOS 光标点击涟漪。
 * 运动一律 expo-out / 几乎不回弹的弹簧，不用线性；尺寸按短边的 1%（u）算，横屏 / 竖屏 / 小块区域都按比例排。
 *
 * 约定：
 * - 每个零件拿到一个 Sx（画布 + 这块区域的宽高 + 时间 + 配色 + 参数读取），只管「画什么、什么时候动」；
 * - 随机一律走 hash()，任意时刻 seek 结果一致；
 * - 只用 source-over / lighter 合成（零件可能直接画在主画布上）；要遮罩用 clip 或离屏层。
 */
import type { MotionParamDef, MotionValues } from './motionParams'
import type { MotionSoundCue } from './motionSound'
import type { MotionPicture } from './motionImages'
import { countUp, fam, hasIcon, hash, icon as tablerIcon, layer, rr, type Ease } from './motionLib/kit'
import { C, R, Sel } from './fxWgKit'

export type Ctx = CanvasRenderingContext2D
export type Pt = [number, number]
export type Box = { x: number; y: number; w: number; h: number }

// ── 数学 / 缓动 ───────────────────────────────────────────────────────

export const TAU = Math.PI * 2
export const c01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v)
export const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v)
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t
export const H = (i: number, s = 0): number => hash(i, s)

/** cubic-bezier(x1, y1, x2, y2)，和 CSS 一样（牛顿迭代解 x → t） */
export function bezier(x1: number, y1: number, x2: number, y2: number): Ease {
  const cx = 3 * x1
  const bx = 3 * (x2 - x1) - cx
  const ax = 1 - cx - bx
  const cy = 3 * y1
  const by = 3 * (y2 - y1) - cy
  const ay = 1 - cy - by
  const sx = (t: number): number => ((ax * t + bx) * t + cx) * t
  const sy = (t: number): number => ((ay * t + by) * t + cy) * t
  const dx = (t: number): number => (3 * ax * t + 2 * bx) * t + cx
  return (x: number): number => {
    if (x <= 0) return 0
    if (x >= 1) return 1
    let t = x
    for (let i = 0; i < 6; i++) {
      const d = dx(t)
      if (Math.abs(d) < 1e-6) break
      t -= (sx(t) - x) / d
    }
    return sy(c01(t))
  }
}

/** 官网动效最常用的那几条曲线 */
export const EZ = {
  /** expo-out：起步快、尾巴长（入场默认） */
  out: bezier(0.16, 1, 0.3, 1),
  /** 稍柔一点的出 */
  soft: bezier(0.22, 1, 0.36, 1),
  /** 进出都缓（移动、换位） */
  io: bezier(0.65, 0, 0.35, 1),
  /** 退场加速 */
  in: bezier(0.7, 0, 0.84, 0),
  /** 带一点点回弹（按钮、徽章） */
  back: bezier(0.34, 1.36, 0.64, 1),
  lin: (t: number): number => c01(t)
}

/** 临界阻尼附近的弹簧（几乎不回弹，SaaS 风格的「落位」）：t 秒 → 0..1 */
export function settle(t: number, w = 13, z = 0.82): number {
  if (t <= 0) return 0
  const wd = w * Math.sqrt(1 - z * z)
  return 1 - Math.exp(-z * w * t) * (Math.cos(wd * t) + ((z * w) / wd) * Math.sin(wd * t))
}

// ── 颜色 ─────────────────────────────────────────────────────────────

const colCache = new Map<string, [number, number, number, number]>()
export function rgbOf(input: string): [number, number, number, number] {
  const hit = colCache.get(input)
  if (hit) return hit
  let out: [number, number, number, number] = [255, 255, 255, 1]
  const s = input.trim()
  const m6 = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(s)
  const m3 = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(s)
  const mr = /^rgba?\(([^)]+)\)$/i.exec(s)
  if (m6) {
    const n = parseInt(m6[1], 16)
    out = [(n >> 16) & 255, (n >> 8) & 255, n & 255, m6[2] ? parseInt(m6[2], 16) / 255 : 1]
  } else if (m3) out = [parseInt(m3[1] + m3[1], 16), parseInt(m3[2] + m3[2], 16), parseInt(m3[3] + m3[3], 16), 1]
  else if (mr) {
    const p = mr[1].split(/[\s,/]+/).filter(Boolean).map(Number)
    out = [p[0] || 0, p[1] || 0, p[2] || 0, Number.isFinite(p[3]) ? p[3] : 1]
  }
  if (colCache.size > 600) colCache.clear()
  colCache.set(input, out)
  return out
}
export function al(color: string, a: number): string {
  const [r, g, b, a0] = rgbOf(color)
  return `rgba(${r},${g},${b},${(c01(a) * a0).toFixed(3)})`
}
export function mix(a: string, b: string, t: number): string {
  const pa = rgbOf(a)
  const pb = rgbOf(b)
  const ch = (i: number): number => Math.round(lerp(pa[i], pb[i], t))
  return `rgba(${ch(0)},${ch(1)},${ch(2)},${lerp(pa[3], pb[3], t).toFixed(3)})`
}
/** 色相轮转（做多色的图标底、头像） */
export function hue(color: string, deg: number): string {
  const [r0, g0, b0] = rgbOf(color)
  const r = r0 / 255
  const g = g0 / 255
  const b = b0 / 255
  const mx = Math.max(r, g, b)
  const mn = Math.min(r, g, b)
  let h = 0
  const l = (mx + mn) / 2
  const d = mx - mn
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1))
  if (d) {
    if (mx === r) h = ((g - b) / d) % 6
    else if (mx === g) h = (b - r) / d + 2
    else h = (r - g) / d + 4
  }
  h = (h * 60 + deg + 720) % 360
  return `hsl(${h.toFixed(1)} ${(s * 100).toFixed(1)}% ${(l * 100).toFixed(1)}%)`
}

// ── 配色 ─────────────────────────────────────────────────────────────

export type Pal = {
  id: string
  dark: boolean
  /** 背景底色 / 第二底色（渐变用） */
  bg: string
  bg2: string
  /** 主文字 / 次文字 / 弱文字 */
  fg: string
  fg2: string
  mute: string
  /** 卡片面 / 卡片面（更亮一档）/ 描边 / 分隔线 */
  card: string
  card2: string
  line: string
  line2: string
  /** 主色 / 辅色 / 第三色（主辅之间转出来的） */
  a1: string
  a2: string
  a3: string
  ok: string
  warn: string
  bad: string
  /** 投影 */
  shadow: string
}

export const THEMES: Array<{ id: string; cn: string; dark: boolean; bg: string; bg2: string }> = [
  { id: 'midnight', cn: '午夜（深蓝紫，默认）', dark: true, bg: '#06070d', bg2: '#0d1020' },
  { id: 'graphite', cn: '石墨（纯黑中性）', dark: true, bg: '#08080a', bg2: '#131317' },
  { id: 'aurora', cn: '极光（深青）', dark: true, bg: '#03090c', bg2: '#08161c' },
  { id: 'ember', cn: '余烬（暖黑）', dark: true, bg: '#0b0806', bg2: '#17100b' },
  { id: 'light', cn: '浅色（冷白）', dark: false, bg: '#f6f7fb', bg2: '#eceff7' },
  { id: 'paper', cn: '浅色（暖白）', dark: false, bg: '#faf8f4', bg2: '#f1ede5' }
]

export function palOf(v: MotionValues): Pal {
  const id = str(v, 'theme', 'midnight')
  const th = THEMES.find((t) => t.id === id) ?? THEMES[0]
  const a1 = colorParam(v, 'accent', '#7c5cff')
  const a2 = colorParam(v, 'accent2', '#22d3ee')
  const a3 = mix(a1, '#ff5fa2', 0.55)
  if (th.dark)
    return {
      id: th.id,
      dark: true,
      bg: th.bg,
      bg2: th.bg2,
      fg: '#f5f7ff',
      fg2: 'rgba(226,232,255,0.72)',
      mute: 'rgba(200,210,240,0.46)',
      card: 'rgba(17,19,30,0.78)',
      card2: 'rgba(28,31,46,0.86)',
      line: 'rgba(255,255,255,0.10)',
      line2: 'rgba(255,255,255,0.06)',
      a1,
      a2,
      a3,
      ok: '#34d399',
      warn: '#fbbf24',
      bad: '#f87171',
      shadow: 'rgba(0,0,0,0.55)'
    }
  return {
    id: th.id,
    dark: false,
    bg: th.bg,
    bg2: th.bg2,
    fg: '#0b1020',
    fg2: 'rgba(30,38,64,0.72)',
    mute: 'rgba(60,70,100,0.5)',
    card: 'rgba(255,255,255,0.92)',
    card2: 'rgba(255,255,255,0.98)',
    line: 'rgba(15,23,42,0.10)',
    line2: 'rgba(15,23,42,0.06)',
    a1,
    a2,
    a3,
    ok: '#10b981',
    warn: '#f59e0b',
    bad: '#ef4444',
    shadow: 'rgba(30,40,80,0.16)'
  }
}

// ── 参数读取 ─────────────────────────────────────────────────────────

export function str(v: MotionValues, key: string, def = ''): string {
  const x = v[key]
  return typeof x === 'string' ? x : typeof x === 'number' ? String(x) : def
}
export function num(v: MotionValues, key: string, def = 0): number {
  const x = v[key]
  if (typeof x === 'number' && Number.isFinite(x)) return x
  if (typeof x === 'string' && x.trim() && Number.isFinite(Number(x))) return Number(x)
  return def
}
export function colorParam(v: MotionValues, key: string, def: string): string {
  const x = str(v, key, '').trim()
  return /^#[0-9a-f]{3,8}$/i.test(x) || /^rgba?\(/i.test(x) ? x : def
}
/** 「a/b/c」「a|b|c」「a\nb」拆成条目 */
export function items(raw: string): string[] {
  return raw
    .split(/\s*[\/|｜\n]\s*/)
    .map((s) => s.trim())
    .filter(Boolean)
}
export function numsOf(raw: string): number[] {
  return items(raw)
    .map((s) => Number(s.replace(/[^\d.\-]/g, '')))
    .filter((n) => Number.isFinite(n))
}

// ── 零件拿到的上下文 ─────────────────────────────────────────────────

export type Sx = {
  c: Ctx
  /** 这块区域的宽高（零件只管在 0..w × 0..h 里排） */
  w: number
  h: number
  S: number
  /** 短边的 1% */
  u: number
  /** 竖（高 > 宽 × 1.08）/ 宽（宽 > 高 × 1.3） */
  P: boolean
  W: boolean
  /** 入场时间轴（秒，片段太短时已等比压缩）/ 真实秒 / 片段秒数 / 退场进度 */
  T: number
  t: number
  D: number
  X: number
  /** 局部进度：从 a 秒开始 d 秒走完（默认 expo-out） */
  k: (a: number, d: number, ease?: Ease) => number
  v: MotionValues
  s: (key: string, def?: string) => string
  n: (key: string, def?: number) => number
  b: (key: string, def?: boolean) => boolean
  pal: Pal
  /** 图片参数（素材路径）对应的画面，没选图 / 没加载好返回 null */
  pic: (key: string) => MotionPicture | null
}

// ── 字体 ─────────────────────────────────────────────────────────────

let FONTS: { ui: string; mono: string; num: string } | null = null
export function fonts(): { ui: string; mono: string; num: string } {
  if (!FONTS) {
    const sans = fam('sans')
    FONTS = {
      ui: `"Segoe UI Variable Display", "Segoe UI", "Inter", ${sans}`,
      mono: `"JetBrains Mono", "Cascadia Mono", "Consolas", ${fam('mono')}`,
      num: `"Segoe UI Variable Display", "Segoe UI", "Inter", ${sans}`
    }
  }
  return FONTS
}
export type FontKind = 'ui' | 'mono' | 'num'
type Spaced = Ctx & { letterSpacing?: string }
export function setF(c: Ctx, size: number, weight = 600, kind: FontKind = 'ui', ls = 0): void {
  c.font = `${Math.round(clamp(weight, 100, 900))} ${Math.max(1, Math.round(size))}px ${fonts()[kind]}`
  const s = c as Spaced
  if (typeof s.letterSpacing === 'string') s.letterSpacing = `${(ls * size).toFixed(2)}px`
}
function noLs(c: Ctx): void {
  const s = c as Spaced
  if (typeof s.letterSpacing === 'string' && s.letterSpacing !== '0px') s.letterSpacing = '0px'
}

export type TxO = {
  size: number
  weight?: number
  color?: string | CanvasGradient
  align?: CanvasTextAlign
  base?: CanvasTextBaseline
  font?: FontKind
  /** 字距（em，负数收紧） */
  ls?: number
  maxW?: number
  a?: number
  shadow?: string
  blur?: number
}

export function measureT(c: Ctx, s: string, o: TxO): number {
  setF(c, o.size, o.weight, o.font, o.ls)
  const w = c.measureText(s).width
  noLs(c)
  return w
}

/** 一行字（超宽先缩字号，最多缩到 50%，再截断），返回实际宽度 */
export function tx(c: Ctx, s: string, x: number, y: number, o: TxO): number {
  if (!s) return 0
  const a = o.a ?? 1
  if (a <= 0.003) return 0
  let size = o.size
  setF(c, size, o.weight, o.font, o.ls)
  let w = c.measureText(s).width
  let line = s
  if (o.maxW && w > o.maxW) {
    size = Math.max(o.size * 0.5, (size * o.maxW) / w)
    setF(c, size, o.weight, o.font, o.ls)
    w = c.measureText(line).width
    if (w > o.maxW) {
      const ch = Array.from(line)
      while (ch.length > 1 && c.measureText(`${ch.join('')}…`).width > o.maxW) ch.pop()
      line = `${ch.join('')}…`
      w = c.measureText(line).width
    }
  }
  c.textAlign = o.align ?? 'left'
  c.textBaseline = o.base ?? 'middle'
  const prev = c.globalAlpha
  c.globalAlpha = prev * a
  if (o.shadow) {
    c.shadowColor = o.shadow
    c.shadowBlur = o.blur ?? size * 0.4
  }
  c.fillStyle = o.color ?? '#fff'
  c.fillText(line, x, y)
  if (o.shadow) {
    c.shadowColor = 'rgba(0,0,0,0)'
    c.shadowBlur = 0
  }
  c.globalAlpha = prev
  noLs(c)
  return w
}

/** 一段字横向的线性渐变（标题渐变填色） */
export function gradX(c: Ctx, x0: number, x1: number, stops: string[]): CanvasGradient {
  const g = c.createLinearGradient(x0, 0, x1, 0)
  stops.forEach((col, i) => g.addColorStop(stops.length === 1 ? 0 : i / (stops.length - 1), col))
  return g
}
export function gradY(c: Ctx, y0: number, y1: number, stops: string[]): CanvasGradient {
  const g = c.createLinearGradient(0, y0, 0, y1)
  stops.forEach((col, i) => g.addColorStop(stops.length === 1 ? 0 : i / (stops.length - 1), col))
  return g
}

/** 标题的「白 → 灰」竖向渐变（深色）/「深 → 灰」（浅色） */
export function titleFill(sx: Sx, y: number, size: number): CanvasGradient {
  const { pal } = sx
  return gradY(sx.c, y - size * 0.6, y + size * 0.6, pal.dark ? ['#ffffff', '#ffffff', 'rgba(205,212,235,0.78)'] : ['#0b1020', '#0b1020', 'rgba(40,48,80,0.78)'])
}
/** 主色 → 第三色 → 辅色的横向渐变（重点词） */
export function accentFill(sx: Sx, x0: number, x1: number): CanvasGradient {
  return gradX(sx.c, x0, x1, [sx.pal.a1, sx.pal.a3, sx.pal.a2])
}

// ── 逐词揭示的大字 ───────────────────────────────────────────────────

type Tok = { s: string; w: number; hi: boolean; br: boolean }
export type RevealMode = 'blur' | 'up' | 'fade' | 'mask' | 'scale' | 'none'
export type RevealO = TxO & {
  /** 第几秒开始、每个词错开、每个词走多久 */
  at?: number
  stagger?: number
  dur?: number
  /** 行高（倍） */
  lh?: number
  mode?: RevealMode
  /** 重点词（**词**）的填色：'accent' 主辅渐变（默认）/ 颜色 */
  hi?: string
  /** 普通字的填色：'title' 白 → 灰竖向渐变（默认）/ 颜色 */
  fill?: string
  lines?: number
}

/** 拆词：中文逐字、英文按词（尾随空格算进词里），** 包起来的是重点；/ 或换行强制换行 */
function tokens(c: Ctx, s: string, o: RevealO): Tok[] {
  const out: Tok[] = []
  const parts = s.split(/\*\*/)
  parts.forEach((part, pi) => {
    const hi = pi % 2 === 1
    const re = /\n|\/(?!\/)|[A-Za-z0-9][A-Za-z0-9.,'’%+#@_&\-:]*\s*|\s+|[^\sA-Za-z0-9]/gu
    let m: RegExpExecArray | null
    while ((m = re.exec(part))) {
      const t = m[0]
      if (t === '\n' || t === '/') {
        out.push({ s: '', w: 0, hi, br: true })
        continue
      }
      // 标点贴着前一个字（不单独出场、不放行首）
      if (/^[，。！？；：、,.!?;:)）」』》%…]$/.test(t) && out.length && !out[out.length - 1].br) {
        const prev = out[out.length - 1]
        prev.s += t
        continue
      }
      out.push({ s: t, w: 0, hi, br: false })
    }
  })
  setF(c, o.size, o.weight ?? 700, o.font, o.ls)
  for (const t of out) t.w = t.br ? 0 : c.measureText(t.s).width
  noLs(c)
  return out
}

export type RevealBox = { x: number; y: number; w: number; h: number; lines: number; size: number }
/** 排好的一个词：x 是左边、y 是这一行的中线；i 是第几个词、line 第几行 */
export type LaidTok = { s: string; x: number; y: number; w: number; hi: boolean; i: number; line: number }
export type Laid = { toks: LaidTok[]; box: RevealBox; lineH: number; size: number; rows: Array<{ x: number; y: number; w: number }> }

/**
 * 只排版不画：超过 maxW 自动折行，行数超过 lines 或最宽一行仍超宽时整体缩字号。y = 整块的竖向中心。
 */
export function layoutText(sx: Sx, s: string, x: number, y: number, o: RevealO): Laid {
  const { c } = sx
  let size = o.size
  let toks = tokens(c, s, { ...o, size })
  const maxW = o.maxW ?? sx.w * 0.9
  const lh = o.lh ?? 1.16
  const layout = (): Tok[][] => {
    const rows: Tok[][] = [[]]
    let w = 0
    for (const t of toks) {
      if (t.br) {
        rows.push([])
        w = 0
        continue
      }
      const row = rows[rows.length - 1]
      if (row.length && w + t.w > maxW) {
        rows.push([t])
        w = t.w
      } else {
        row.push(t)
        w += t.w
      }
    }
    return rows.filter((r, i) => r.length || i === 0)
  }
  let rows = layout()
  const maxLines = o.lines ?? 3
  const widest = (): number => Math.max(...rows.map((r) => r.reduce((a, t) => a + t.w, 0) - trailing(c, r, size, o)))
  for (let n = 0; n < 6 && (rows.length > maxLines || widest() > maxW * 1.001); n++) {
    size *= rows.length > maxLines ? 0.88 : Math.max(0.7, (maxW / widest()) * 0.995)
    toks = tokens(c, s, { ...o, size })
    rows = layout()
  }
  const lineH = size * lh
  const totalH = rows.length * lineH
  const align = o.align ?? 'center'
  const out: LaidTok[] = []
  const rowBoxes: Array<{ x: number; y: number; w: number }> = []
  let idx = 0
  let minX = Infinity
  let maxX = -Infinity
  rows.forEach((row, ri) => {
    const rw = row.reduce((a, t) => a + t.w, 0) - trailing(c, row, size, o)
    let px = align === 'center' ? x - rw / 2 : align === 'right' ? x - rw : x
    const py = y - totalH / 2 + lineH * (ri + 0.5)
    rowBoxes.push({ x: px, y: py, w: rw })
    minX = Math.min(minX, px)
    maxX = Math.max(maxX, px + rw)
    for (const t of row) {
      out.push({ s: t.s, x: px, y: py, w: t.w, hi: t.hi, i: idx, line: ri })
      idx += 1
      px += t.w
    }
  })
  return { toks: out, box: { x: minX, y: y - totalH / 2, w: Math.max(0, maxX - minX), h: totalH, lines: rows.length, size }, lineH, size, rows: rowBoxes }
}

/** 画排好的一个词（fill 普通字填色、hi 重点字填色） */
export function drawTok(sx: Sx, t: LaidTok, size: number, o: { weight?: number; font?: FontKind; ls?: number; fill: string | CanvasGradient; dx?: number; dy?: number; scale?: number; a?: number; blur?: number; stroke?: string; lw?: number }): void {
  const { c } = sx
  const a = o.a ?? 1
  if (a <= 0.002 || !t.s.trim()) return
  c.save()
  c.globalAlpha *= c01(a)
  if (o.blur && o.blur > 0.35) c.filter = `blur(${o.blur.toFixed(1)}px)`
  setF(c, size, o.weight ?? 700, o.font, o.ls)
  c.textAlign = 'left'
  c.textBaseline = 'middle'
  const x = t.x + (o.dx ?? 0)
  const y = t.y + (o.dy ?? 0)
  if (o.scale !== undefined && o.scale !== 1) {
    c.translate(x + t.w / 2, y)
    c.scale(o.scale, o.scale)
    c.translate(-(x + t.w / 2), -y)
  }
  if (o.stroke) {
    c.lineJoin = 'round'
    c.lineWidth = o.lw ?? size * 0.03
    c.strokeStyle = o.stroke
    c.strokeText(t.s, x, y)
  } else {
    c.fillStyle = o.fill
    c.fillText(t.s, x, y)
  }
  noLs(c)
  c.restore()
}

/**
 * 一段大字逐词揭示（y = 整块的竖向中心）：blur 由模糊变清晰 + 上移、up 上移淡入、mask 每行从遮罩里升起、scale 由小放大、fade 淡入。
 * 超过 maxW 自动折行；行数超过 lines 时整体缩字号。返回整块的外框。
 */
export function reveal(sx: Sx, s: string, x: number, y: number, o: RevealO): RevealBox {
  const { c } = sx
  const L = layoutText(sx, s, x, y, o)
  const size = L.size
  const at = o.at ?? 0
  const st = o.stagger ?? 0.045
  const dur = o.dur ?? 0.7
  const mode = o.mode ?? 'blur'
  L.rows.forEach((row, ri) => {
    const toks = L.toks.filter((t) => t.line === ri)
    const plain = o.fill && o.fill !== 'title' ? o.fill : titleFill(sx, row.y, size)
    const hiFill = o.hi && o.hi !== 'accent' ? o.hi : accentFill(sx, row.x, row.x + Math.max(row.w, size * 3))
    if (mode === 'mask') {
      c.save()
      c.beginPath()
      c.rect(row.x - size, row.y - L.lineH * 0.62, row.w + size * 2, L.lineH * 1.12)
      c.clip()
    }
    for (const t of toks) {
      const kk = mode === 'none' ? 1 : EZ.out(c01((sx.T - at - (mode === 'mask' ? ri * st * 3 : t.i * st)) / dur))
      if (kk <= 0.002) continue
      const fill = t.hi ? hiFill : plain
      if (mode === 'blur') drawTok(sx, t, size, { ...o, fill, dy: (1 - kk) * size * 0.28, blur: (1 - kk) * size * 0.22, a: kk * (o.a ?? 1) })
      else if (mode === 'up') drawTok(sx, t, size, { ...o, fill, dy: (1 - kk) * size * 0.5, a: kk * (o.a ?? 1) })
      else if (mode === 'mask') drawTok(sx, t, size, { ...o, fill, dy: (1 - kk) * L.lineH, a: o.a ?? 1 })
      else if (mode === 'scale') drawTok(sx, t, size, { ...o, fill, scale: lerp(0.6, 1, kk), a: kk * (o.a ?? 1) })
      else drawTok(sx, t, size, { ...o, fill, a: kk * (o.a ?? 1) })
    }
    if (mode === 'mask') c.restore()
  })
  return L.box
}

function trailing(c: Ctx, row: Tok[], size: number, o: RevealO): number {
  const last = row[row.length - 1]
  if (!last || !/\s$/.test(last.s)) return 0
  setF(c, size, o.weight ?? 700, o.font, o.ls)
  const w = c.measureText(last.s).width - c.measureText(last.s.trimEnd()).width
  noLs(c)
  return w
}

/** 一段说明文字（自动折行，逐行淡入上移），y 是第一行中线，返回占用高度 */
export function para(sx: Sx, s: string, x: number, y: number, o: TxO & { maxW: number; lh?: number; at?: number; stagger?: number; lines?: number }): number {
  const { c } = sx
  if (!s) return 0
  setF(c, o.size, o.weight ?? 400, o.font, o.ls)
  const lines: string[] = []
  for (const p of s.split(/\n|\/(?=\S)/)) {
    let line = ''
    for (const ch of p.match(/[A-Za-z0-9][A-Za-z0-9.,'’%+#@_&\-:]*\s*|\s+|./gu) ?? []) {
      if (line && c.measureText((line + ch).trimEnd()).width > o.maxW) {
        if (/^[，。！？；：、,.!?;:)）」』》%…]/.test(ch)) {
          line += ch
          continue
        }
        lines.push(line.trimEnd())
        line = ch.trimStart()
      } else line += ch
    }
    lines.push(line.trimEnd())
  }
  noLs(c)
  const shown = lines.slice(0, o.lines ?? 6)
  const lh = o.size * (o.lh ?? 1.5)
  shown.forEach((line, i) => {
    const k = o.at === undefined ? 1 : EZ.out(c01((sx.T - o.at - i * (o.stagger ?? 0.08)) / 0.6))
    if (k <= 0.002) return
    tx(c, line, x, y + i * lh + (1 - k) * o.size * 0.6, { ...o, maxW: undefined, a: (o.a ?? 1) * k })
  })
  return shown.length * lh
}

/** 数字按固定字宽画（滚动时不抖），返回宽度 */
export function numTx(c: Ctx, s: string, x: number, y: number, o: TxO): number {
  setF(c, o.size, o.weight ?? 700, o.font ?? 'num', o.ls)
  const dw = c.measureText('0').width
  const chars = Array.from(s)
  const ws = chars.map((ch) => (/\d/.test(ch) ? dw : c.measureText(ch).width))
  let total = ws.reduce((a, b) => a + b, 0)
  let scale = 1
  if (o.maxW && total > o.maxW) {
    scale = o.maxW / total
    total = o.maxW
  }
  const align = o.align ?? 'left'
  let px = align === 'center' ? x - total / 2 : align === 'right' ? x - total : x
  const prev = c.globalAlpha
  c.globalAlpha = prev * (o.a ?? 1)
  c.save()
  if (scale !== 1) {
    c.translate(px, y)
    c.scale(scale, scale)
    c.translate(-px, -y)
  }
  c.textAlign = 'center'
  c.textBaseline = o.base ?? 'middle'
  c.fillStyle = o.color ?? '#fff'
  if (o.shadow) {
    c.shadowColor = o.shadow
    c.shadowBlur = o.blur ?? o.size * 0.4
  }
  const sx0 = px
  chars.forEach((ch, i) => {
    c.fillText(ch, px + ws[i] / 2, y)
    px += ws[i]
  })
  c.restore()
  noLs(c)
  c.globalAlpha = prev
  return (px - sx0) * scale
}

/** 带前后缀的数字文案按进度滚动（「10万+」「99.9%」「¥299」都保留样式） */
export const count = (raw: string, k: number): string => countUp(raw, k)

// ── 形状 ─────────────────────────────────────────────────────────────

export function rrect(c: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  rr(c, x, y, w, h, Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2)))
}
export function fillR(c: Ctx, x: number, y: number, w: number, h: number, r: number, fill: string | CanvasGradient): void {
  rrect(c, x, y, w, h, r)
  c.fillStyle = fill
  c.fill()
}
export function strokeR(c: Ctx, x: number, y: number, w: number, h: number, r: number, stroke: string | CanvasGradient, lw = 1): void {
  rrect(c, x + lw / 2, y + lw / 2, w - lw, h - lw, Math.max(0, r - lw / 2))
  c.strokeStyle = stroke
  c.lineWidth = lw
  c.stroke()
}
export function circ(c: Ctx, x: number, y: number, r: number, fill: string | CanvasGradient): void {
  c.beginPath()
  c.arc(x, y, Math.max(0, r), 0, TAU)
  c.fillStyle = fill
  c.fill()
}
export function shadowOn(c: Ctx, color: string, blur: number, oy = 0, ox = 0): void {
  c.shadowColor = color
  c.shadowBlur = blur
  c.shadowOffsetX = ox
  c.shadowOffsetY = oy
}
export function shadowOff(c: Ctx): void {
  c.shadowColor = 'rgba(0,0,0,0)'
  c.shadowBlur = 0
  c.shadowOffsetX = 0
  c.shadowOffsetY = 0
}
export function line(c: Ctx, x0: number, y0: number, x1: number, y1: number, color: string | CanvasGradient, lw: number, dash?: number[], off = 0): void {
  c.beginPath()
  c.moveTo(x0, y0)
  c.lineTo(x1, y1)
  c.strokeStyle = color
  c.lineWidth = lw
  c.lineCap = 'round'
  if (dash) {
    c.setLineDash(dash)
    c.lineDashOffset = off
  }
  c.stroke()
  if (dash) c.setLineDash([])
}
/** 柔光晕 */
export function glow(c: Ctx, x: number, y: number, r: number, color: string, a = 1): void {
  if (r <= 0 || a <= 0.002) return
  const g = c.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, al(color, a))
  g.addColorStop(0.4, al(color, a * 0.35))
  g.addColorStop(1, al(color, 0))
  c.fillStyle = g
  c.fillRect(x - r, y - r, r * 2, r * 2)
}

/** 玻璃卡片：半透明面 + 1px 渐变描边 + 顶边高光 + 长软投影 */
export function glass(sx: Sx, x: number, y: number, w: number, h: number, r: number, o: { a?: number; fill?: string; strong?: boolean; shadow?: boolean; tint?: string; edge?: number } = {}): void {
  const { c, pal, u } = sx
  const a = o.a ?? 1
  if (a <= 0.002 || w <= 1 || h <= 1) return
  const prev = c.globalAlpha
  c.globalAlpha = prev * a
  if (o.shadow !== false) shadowOn(c, pal.shadow, u * (pal.dark ? 6 : 5), u * (pal.dark ? 2.2 : 1.6))
  if (pal.dark) {
    fillR(c, x, y, w, h, r, o.fill ?? (o.strong ? pal.card2 : pal.card))
    shadowOff(c)
    // 面上一层自上而下的白
    fillR(c, x, y, w, h, r, gradY(c, y, y + h, ['rgba(255,255,255,0.065)', 'rgba(255,255,255,0.018)']))
    if (o.tint) fillR(c, x, y, w, h, r, gradY(c, y, y + h, [al(o.tint, 0.14), al(o.tint, 0.02)]))
    strokeR(c, x, y, w, h, r, gradY(c, y, y + h, [`rgba(255,255,255,${0.2 * (o.edge ?? 1)})`, `rgba(255,255,255,${0.05 * (o.edge ?? 1)})`]), Math.max(1, u * 0.1))
    // 顶边高光
    c.save()
    rrect(c, x, y, w, h, r)
    c.clip()
    line(c, x + r, y + 0.75, x + w - r, y + 0.75, gradX(c, x, x + w, ['rgba(255,255,255,0)', 'rgba(255,255,255,0.35)', 'rgba(255,255,255,0)']), Math.max(1, u * 0.08))
    c.restore()
  } else {
    fillR(c, x, y, w, h, r, o.fill ?? pal.card)
    shadowOff(c)
    if (o.tint) fillR(c, x, y, w, h, r, gradY(c, y, y + h, [al(o.tint, 0.08), al(o.tint, 0)]))
    strokeR(c, x, y, w, h, r, pal.line, Math.max(1, u * 0.1))
  }
  c.globalAlpha = prev
}

/** 边框流光：一束光沿描边绕圈（phase 0..1 一圈；conic 渐变描边 + 外发光） */
export function beam(sx: Sx, x: number, y: number, w: number, h: number, r: number, phase: number, o: { a?: number; lw?: number; c1?: string; c2?: string; len?: number } = {}): void {
  const { c, pal, u } = sx
  const a = o.a ?? 1
  if (a <= 0.002) return
  const cx = x + w / 2
  const cy = y + h / 2
  const conic = (c as Ctx & { createConicGradient?: (a: number, x: number, y: number) => CanvasGradient }).createConicGradient
  const len = o.len ?? 0.16
  const c1 = o.c1 ?? pal.a1
  const c2 = o.c2 ?? pal.a2
  let g: CanvasGradient | string
  if (typeof conic === 'function') {
    const cg = conic.call(c, phase * TAU - Math.PI / 2, cx, cy)
    cg.addColorStop(0, al(c2, 0))
    cg.addColorStop(len * 0.45, al(c1, 0.9))
    cg.addColorStop(len, al(c2, 1))
    cg.addColorStop(Math.min(0.999, len + 0.012), al(c2, 0))
    cg.addColorStop(1, al(c2, 0))
    g = cg
  } else g = al(c1, 0.6)
  const prev = c.globalAlpha
  c.globalAlpha = prev * a
  const lw = o.lw ?? Math.max(1.2, u * 0.16)
  c.save()
  shadowOn(c, al(c1, 0.9), u * 1.4)
  strokeR(c, x, y, w, h, r, g, lw)
  shadowOff(c)
  strokeR(c, x, y, w, h, r, g, lw)
  c.restore()
  c.globalAlpha = prev
}

/** 骨架屏的一条（带一道扫过的亮） */
export function skel(sx: Sx, x: number, y: number, w: number, h: number, r?: number, phase = sx.t): void {
  const { c, pal } = sx
  fillR(c, x, y, w, h, r ?? h / 2, pal.dark ? 'rgba(255,255,255,0.07)' : 'rgba(15,23,42,0.06)')
  const p = ((phase * 0.6) % 1.4) - 0.2
  const gx = x + w * p
  c.save()
  rrect(c, x, y, w, h, r ?? h / 2)
  c.clip()
  c.fillStyle = gradX(c, gx - w * 0.25, gx + w * 0.25, ['rgba(255,255,255,0)', pal.dark ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.7)', 'rgba(255,255,255,0)'])
  c.fillRect(x, y, w, h)
  c.restore()
}

/** Tabler 图标 */
export function ico(c: Ctx, name: string, x: number, y: number, size: number, color: string, o: { lw?: number; k?: number; fill?: boolean; a?: number } = {}): void {
  const n = hasIcon(name) ? name : 'sparkles'
  tablerIcon(c, n, x, y, size, color, { lw: o.lw ?? 1.8, k: o.k, fill: o.fill, a: o.a })
}

/** 应用图标：圆角方块（渐变底 + 顶边高光）+ 白色图标；letter 给了就写字母 */
export function appIcon(sx: Sx, name: string, x: number, y: number, size: number, color: string, o: { letter?: string; a?: number; glowA?: number } = {}): void {
  const { c } = sx
  const a = o.a ?? 1
  if (a <= 0.002) return
  const prev = c.globalAlpha
  c.globalAlpha = prev * a
  const r = size * 0.26
  const x0 = x - size / 2
  const y0 = y - size / 2
  if (o.glowA) glow(c, x, y, size * 1.1, color, o.glowA)
  shadowOn(c, al(color, 0.45), size * 0.35, size * 0.12)
  fillR(c, x0, y0, size, size, r, gradY(c, y0, y0 + size, [mix(color, '#ffffff', 0.18), mix(color, '#000000', 0.18)]))
  shadowOff(c)
  strokeR(c, x0, y0, size, size, r, gradY(c, y0, y0 + size, ['rgba(255,255,255,0.45)', 'rgba(255,255,255,0.05)']), Math.max(1, size * 0.03))
  if (o.letter) tx(c, o.letter, x, y + size * 0.02, { size: size * 0.46, weight: 800, color: '#fff', align: 'center' })
  else ico(c, name, x, y, size * 0.52, '#ffffff', { lw: 2 })
  c.globalAlpha = prev
}

/** 胶囊（眉题 / 标签）：返回宽度 */
export function chip(sx: Sx, s: string, x: number, y: number, o: { size: number; align?: 'left' | 'center' | 'right'; dot?: string; icon?: string; color?: string; bg?: string; border?: string; a?: number; weight?: number; shine?: number; padX?: number }): number {
  const { c, pal } = sx
  const a = o.a ?? 1
  if (a <= 0.002) return 0
  const tw = measureT(c, s, { size: o.size, weight: o.weight ?? 600 })
  const lead = o.dot || o.icon ? o.size * 1.25 : 0
  const padX = o.padX ?? o.size * 0.9
  const w = tw + padX * 2 + lead
  const h = o.size * 2.1
  const x0 = o.align === 'center' ? x - w / 2 : o.align === 'right' ? x - w : x
  const prev = c.globalAlpha
  c.globalAlpha = prev * a
  fillR(c, x0, y - h / 2, w, h, h / 2, o.bg ?? (pal.dark ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.9)'))
  strokeR(c, x0, y - h / 2, w, h, h / 2, o.border ?? (pal.dark ? 'rgba(255,255,255,0.14)' : pal.line), Math.max(1, o.size * 0.07))
  if (o.shine !== undefined && o.shine > 0 && o.shine < 1) {
    c.save()
    rrect(c, x0, y - h / 2, w, h, h / 2)
    c.clip()
    const gx = x0 + (w + h * 2) * o.shine - h
    c.fillStyle = gradX(c, gx - h, gx + h, ['rgba(255,255,255,0)', 'rgba(255,255,255,0.22)', 'rgba(255,255,255,0)'])
    c.fillRect(x0, y - h / 2, w, h)
    c.restore()
  }
  if (o.dot) {
    glow(c, x0 + padX + o.size * 0.35, y, o.size * 0.9, o.dot, 0.5)
    circ(c, x0 + padX + o.size * 0.35, y, o.size * 0.28, o.dot)
  } else if (o.icon) ico(c, o.icon, x0 + padX + o.size * 0.4, y, o.size * 1.05, o.color ?? pal.a1, { lw: 2 })
  tx(c, s, x0 + padX + lead, y + o.size * 0.04, { size: o.size, weight: o.weight ?? 600, color: o.color ?? pal.fg2 })
  c.globalAlpha = prev
  return w
}

/** 按钮：primary 主色渐变（带扫光）/ 次按钮玻璃描边；press 0..1 按下去 */
export function button(sx: Sx, s: string, x: number, y: number, o: { size: number; primary?: boolean; press?: number; shine?: number; icon?: string; a?: number; w?: number; align?: 'left' | 'center' }): Box {
  const { c, pal } = sx
  const a = o.a ?? 1
  const tw = measureT(c, s, { size: o.size, weight: 650 })
  const iw = o.icon ? o.size * 1.4 : 0
  const w = o.w ?? tw + iw + o.size * 2.6
  const h = o.size * 2.7
  const x0 = o.align === 'left' ? x : x - w / 2
  const box: Box = { x: x0, y: y - h / 2, w, h }
  if (a <= 0.002) return box
  const prev = c.globalAlpha
  c.globalAlpha = prev * a
  const sc = 1 - 0.05 * (o.press ?? 0)
  c.save()
  c.translate(x0 + w / 2, y)
  c.scale(sc, sc)
  c.translate(-(x0 + w / 2), -y)
  const r = h * 0.32
  if (o.primary !== false) {
    shadowOn(c, al(pal.a1, 0.55), o.size * 1.6, o.size * 0.4)
    fillR(c, x0, y - h / 2, w, h, r, gradX(c, x0, x0 + w, [pal.a1, mix(pal.a1, pal.a2, 0.55)]))
    shadowOff(c)
    strokeR(c, x0, y - h / 2, w, h, r, gradY(c, y - h / 2, y + h / 2, ['rgba(255,255,255,0.5)', 'rgba(255,255,255,0.06)']), Math.max(1, o.size * 0.06))
    if (o.shine !== undefined && o.shine > 0 && o.shine < 1) {
      c.save()
      rrect(c, x0, y - h / 2, w, h, r)
      c.clip()
      const gx = x0 - h + (w + h * 2) * o.shine
      c.fillStyle = gradX(c, gx - h * 0.8, gx + h * 0.8, ['rgba(255,255,255,0)', 'rgba(255,255,255,0.45)', 'rgba(255,255,255,0)'])
      c.fillRect(x0, y - h / 2, w, h)
      c.restore()
    }
    const fg = '#ffffff'
    if (o.icon) ico(c, o.icon, x0 + (w - tw - iw) / 2 + o.size * 0.5, y, o.size * 1.1, fg, { lw: 2.2 })
    tx(c, s, x0 + (w - tw - iw) / 2 + iw, y + o.size * 0.04, { size: o.size, weight: 650, color: fg })
  } else {
    fillR(c, x0, y - h / 2, w, h, r, pal.dark ? 'rgba(255,255,255,0.05)' : 'rgba(255,255,255,0.95)')
    strokeR(c, x0, y - h / 2, w, h, r, pal.dark ? 'rgba(255,255,255,0.18)' : pal.line, Math.max(1, o.size * 0.06))
    if (o.icon) ico(c, o.icon, x0 + (w - tw - iw) / 2 + o.size * 0.5, y, o.size * 1.1, pal.fg, { lw: 2 })
    tx(c, s, x0 + (w - tw - iw) / 2 + iw, y + o.size * 0.04, { size: o.size, weight: 600, color: pal.fg })
  }
  c.restore()
  c.globalAlpha = prev
  return box
}

/** 开关 */
export function toggle(sx: Sx, x: number, y: number, w: number, on: number, color = sx.pal.a1, a = 1): void {
  const { c, pal } = sx
  const h = w * 0.56
  const prev = c.globalAlpha
  c.globalAlpha = prev * a
  fillR(c, x, y - h / 2, w, h, h / 2, mix(pal.dark ? 'rgba(255,255,255,0.14)' : 'rgba(15,23,42,0.14)', color, on))
  const kx = lerp(x + h / 2, x + w - h / 2, on)
  shadowOn(c, 'rgba(0,0,0,0.3)', h * 0.3, h * 0.08)
  circ(c, kx, y, h * 0.4, '#ffffff')
  shadowOff(c)
  c.globalAlpha = prev
}

/** 圆圈对勾（k 0..1 画出来） */
export function checkDot(sx: Sx, x: number, y: number, r: number, k: number, color = sx.pal.ok): void {
  const { c } = sx
  if (k <= 0.002) return
  circ(c, x, y, r * EZ.back(c01(k * 1.6)), al(color, 0.16))
  c.beginPath()
  c.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + TAU * c01(k * 1.4))
  c.strokeStyle = color
  c.lineWidth = Math.max(1.2, r * 0.14)
  c.stroke()
  const kk = c01((k - 0.45) / 0.55)
  if (kk > 0) {
    const pts: Pt[] = [
      [x - r * 0.42, y + r * 0.02],
      [x - r * 0.1, y + r * 0.32],
      [x + r * 0.45, y - r * 0.3]
    ]
    poly(c, partialPts(pts, kk), color, Math.max(1.4, r * 0.18))
  }
}

/** 折线（按进度 k 画出前一段） */
export function poly(c: Ctx, pts: Pt[], color: string | CanvasGradient, lw: number, close = false): void {
  if (pts.length < 2) return
  c.beginPath()
  c.moveTo(pts[0][0], pts[0][1])
  for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1])
  if (close) c.closePath()
  c.strokeStyle = color
  c.lineWidth = lw
  c.lineCap = 'round'
  c.lineJoin = 'round'
  c.stroke()
}
export function partialPts(pts: Pt[], k: number): Pt[] {
  if (k >= 1 || pts.length < 2) return pts
  const segs: number[] = []
  let total = 0
  for (let i = 1; i < pts.length; i++) {
    const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])
    segs.push(d)
    total += d
  }
  let left = total * c01(k)
  const out: Pt[] = [pts[0]]
  for (let i = 1; i < pts.length; i++) {
    const d = segs[i - 1]
    if (left >= d) {
      out.push(pts[i])
      left -= d
    } else {
      const f = d > 0 ? left / d : 0
      out.push([lerp(pts[i - 1][0], pts[i][0], f), lerp(pts[i - 1][1], pts[i][1], f)])
      break
    }
  }
  return out
}
/** 一串点按 Catmull-Rom 平滑 */
export function smoothPts(pts: Pt[], steps = 8): Pt[] {
  if (pts.length < 3) return pts
  const out: Pt[] = []
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)]
    const p1 = pts[i]
    const p2 = pts[i + 1]
    const p3 = pts[Math.min(pts.length - 1, i + 2)]
    for (let j = 0; j < steps; j++) {
      const t = j / steps
      const t2 = t * t
      const t3 = t2 * t
      out.push([
        0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
        0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)
      ])
    }
  }
  out.push(pts[pts.length - 1])
  return out
}
/** 三次贝塞尔上的点 */
export function bez3(p0: Pt, p1: Pt, p2: Pt, p3: Pt, t: number): Pt {
  const m = 1 - t
  return [
    m * m * m * p0[0] + 3 * m * m * t * p1[0] + 3 * m * t * t * p2[0] + t * t * t * p3[0],
    m * m * m * p0[1] + 3 * m * m * t * p1[1] + 3 * m * t * t * p2[1] + t * t * t * p3[1]
  ]
}
export function curvePts(a: Pt, b: Pt, bend = 0.3, n = 40): Pt[] {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const p1: Pt = [a[0] + dx * 0.35 - dy * bend, a[1] + dy * 0.35 + dx * bend]
  const p2: Pt = [a[0] + dx * 0.65 - dy * bend, a[1] + dy * 0.65 + dx * bend]
  const out: Pt[] = []
  for (let i = 0; i <= n; i++) out.push(bez3(a, p1, p2, b, i / n))
  return out
}
/** 一条连线上跑的光点（流动的数据），phase 0..1 */
export function pulseOn(c: Ctx, pts: Pt[], phase: number, color: string, r: number, tail = 0.18): void {
  if (pts.length < 2 || phase <= 0 || phase >= 1.0001) return
  const head = c01(phase)
  const seg = subPts(pts, Math.max(0, head - tail), head)
  if (seg.length < 2) return
  const start = seg[0]
  const end = seg[seg.length - 1]
  const g = c.createLinearGradient(start[0], start[1], end[0], end[1])
  g.addColorStop(0, al(color, 0))
  g.addColorStop(1, al(color, 0.95))
  poly(c, seg, g, r * 0.9)
  glow(c, end[0], end[1], r * 4, color, 0.7)
  circ(c, end[0], end[1], r, '#ffffff')
}

/** 折线上 a..b（0..1，按长度）那一段 */
export function subPts(pts: Pt[], a: number, b: number): Pt[] {
  if (pts.length < 2) return pts
  const lens: number[] = [0]
  for (let i = 1; i < pts.length; i++) lens.push(lens[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]))
  const total = lens[lens.length - 1] || 1
  const at = (d: number): Pt => {
    for (let i = 1; i < pts.length; i++)
      if (lens[i] >= d) {
        const f = (d - lens[i - 1]) / Math.max(1e-6, lens[i] - lens[i - 1])
        return [lerp(pts[i - 1][0], pts[i][0], f), lerp(pts[i - 1][1], pts[i][1], f)]
      }
    return pts[pts.length - 1]
  }
  const da = total * c01(a)
  const db = total * c01(b)
  const out: Pt[] = [at(da)]
  for (let i = 1; i < pts.length - 1; i++) if (lens[i] > da && lens[i] < db) out.push(pts[i])
  out.push(at(db))
  return out
}
/** 折线上 k（0..1）处的点 */
export const ptAt = (pts: Pt[], k: number): Pt => {
  const s = subPts(pts, 0, k)
  return s[s.length - 1]
}

// ── 光标 ─────────────────────────────────────────────────────────────

/** macOS 箭头光标（尖在 x, y）；press 按下缩一点；label 协作者名牌 */
export function cursor(sx: Sx, x: number, y: number, o: { size?: number; press?: number; a?: number; color?: string; label?: string } = {}): void {
  const { c, u } = sx
  const a = o.a ?? 1
  if (a <= 0.002) return
  const s = (o.size ?? u * 3.4) * (1 - 0.12 * (o.press ?? 0))
  const prev = c.globalAlpha
  c.globalAlpha = prev * a
  c.save()
  c.translate(x, y)
  const p = new Path2D()
  p.moveTo(0, 0)
  p.lineTo(0, s * 0.76)
  p.lineTo(s * 0.18, s * 0.6)
  p.lineTo(s * 0.31, s * 0.88)
  p.lineTo(s * 0.43, s * 0.83)
  p.lineTo(s * 0.3, s * 0.56)
  p.lineTo(s * 0.54, s * 0.56)
  p.closePath()
  shadowOn(c, 'rgba(0,0,0,0.45)', s * 0.25, s * 0.08)
  c.fillStyle = o.color ?? '#ffffff'
  c.fill(p)
  shadowOff(c)
  c.lineJoin = 'round'
  c.lineWidth = Math.max(1, s * 0.055)
  c.strokeStyle = o.color ? '#ffffff' : '#0b0d14'
  c.stroke(p)
  if (o.label) {
    const fs = s * 0.36
    const tw = measureT(c, o.label, { size: fs, weight: 650 })
    const bx = s * 0.42
    const by = s * 0.86
    fillR(c, bx, by, tw + fs * 1.3, fs * 1.75, fs * 0.5, o.color ?? '#3b82f6')
    tx(c, o.label, bx + fs * 0.65, by + fs * 0.9, { size: fs, weight: 650, color: '#fff' })
  }
  c.restore()
  c.globalAlpha = prev
}
/** 点击涟漪（k 0..1） */
export function ripple(sx: Sx, x: number, y: number, k: number, color = sx.pal.a1): void {
  if (k <= 0 || k >= 1) return
  const { c, u } = sx
  const r = u * (1 + 5 * EZ.out(k))
  c.beginPath()
  c.arc(x, y, r, 0, TAU)
  c.strokeStyle = al(color, 0.8 * (1 - k))
  c.lineWidth = Math.max(1, u * 0.35 * (1 - k))
  c.stroke()
  circ(c, x, y, r * 0.55, al(color, 0.22 * (1 - k)))
}

export type CurKey = { t: number; x: number; y: number; click?: boolean }
/**
 * 光标按关键帧走（两帧之间 ease-in-out + 一点弧度），click 的那一帧前后 0.12 秒按下去。
 * 返回当前位置、按下程度、最近一次点击后过了几秒（画涟漪用）。
 */
export function cursorAt(keys: CurKey[], T: number): { x: number; y: number; press: number; since: number; cx: number; cy: number } {
  if (!keys.length) return { x: 0, y: 0, press: 0, since: 99, cx: 0, cy: 0 }
  let x = keys[0].x
  let y = keys[0].y
  if (T >= keys[keys.length - 1].t) {
    x = keys[keys.length - 1].x
    y = keys[keys.length - 1].y
  } else if (T > keys[0].t) {
    for (let i = 0; i < keys.length - 1; i++) {
      const a = keys[i]
      const b = keys[i + 1]
      if (T >= a.t && T <= b.t) {
        const f = EZ.io(c01((T - a.t) / Math.max(1e-3, b.t - a.t)))
        const bend = Math.sin(f * Math.PI) * 0.12
        x = lerp(a.x, b.x, f) - (b.y - a.y) * bend
        y = lerp(a.y, b.y, f) + (b.x - a.x) * bend * 0.5
        break
      }
    }
  }
  let press = 0
  let since = 99
  let cx = 0
  let cy = 0
  for (const kk of keys) {
    if (!kk.click) continue
    const d = T - kk.t
    if (Math.abs(d) < 0.14) press = Math.max(press, 1 - Math.abs(d) / 0.14)
    if (d >= 0 && d < since) {
      since = d
      cx = kk.x
      cy = kk.y
    }
  }
  return { x, y, press, since, cx, cy }
}

// ── 窗口 ─────────────────────────────────────────────────────────────

/**
 * 窗口外框：mac 应用窗口（三个圆点 + 标题）/ browser 浏览器（三个圆点 + 地址栏）/ bare 只有圆角面板。
 * 返回内容区（标题栏以下）。url 可以按 typed（0..1）打出来。
 */
export function windowFrame(sx: Sx, x: number, y: number, w: number, h: number, o: { kind?: 'mac' | 'browser' | 'bare'; title?: string; url?: string; typed?: number; a?: number; r?: number; glowA?: number } = {}): Box {
  const { c, pal } = sx
  const kind = o.kind ?? 'mac'
  const r = o.r ?? Math.min(w, h) * 0.03
  const bar = kind === 'bare' ? 0 : Math.max(sx.u * 2.6, h * 0.065)
  const a = o.a ?? 1
  if (o.glowA) glow(c, x + w / 2, y + h * 0.1, Math.max(w, h) * 0.7, pal.a1, o.glowA * a)
  glass(sx, x, y, w, h, r, { a, strong: true, fill: pal.dark ? 'rgba(13,15,24,0.94)' : 'rgba(255,255,255,0.98)' })
  if (kind === 'bare' || a <= 0.002) return { x, y, w, h }
  const prev = c.globalAlpha
  c.globalAlpha = prev * a
  c.save()
  rrect(c, x, y, w, h, r)
  c.clip()
  c.fillStyle = pal.dark ? 'rgba(255,255,255,0.035)' : 'rgba(15,23,42,0.03)'
  c.fillRect(x, y, w, bar)
  line(c, x, y + bar, x + w, y + bar, pal.line2, 1)
  c.restore()
  const dr = bar * 0.14
    ;['#ff5f57', '#febc2e', '#28c840'].forEach((col, i) => circ(c, x + bar * 0.55 + i * dr * 3.2, y + bar / 2, dr, col))
  if (kind === 'browser') {
    const uw = Math.min(w * 0.5, w - bar * 6)
    const ux = x + (w - uw) / 2
    fillR(c, ux, y + bar * 0.2, uw, bar * 0.6, bar * 0.3, pal.dark ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.05)')
    const url = o.url ?? 'app.example.com'
    const shown = o.typed === undefined ? url : Array.from(url).slice(0, Math.round(Array.from(url).length * c01(o.typed))).join('')
    ico(c, 'lock', ux + bar * 0.45, y + bar / 2, bar * 0.32, pal.mute, { lw: 2 })
    tx(c, shown, ux + bar * 0.75, y + bar / 2, { size: bar * 0.32, weight: 500, color: pal.fg2, maxW: uw - bar })
  } else if (o.title) tx(c, o.title, x + w / 2, y + bar / 2, { size: bar * 0.34, weight: 600, color: pal.fg2, align: 'center', maxW: w * 0.5 })
  c.globalAlpha = prev
  return { x, y: y + bar, w, h: h - bar }
}

// ── 3D 倾斜（离屏画好，按条带做透视） ───────────────────────────────

/**
 * 把一块内容按透视画出来：rotX（弧度，正 = 上边往里倒）或 rotY（正 = 右边往里倒），以 (cx, cy) 为中心、缩放 scale。
 * 角度接近 0 时直接画（不走离屏）。paint 在 (0,0)–(bw,bh) 的坐标里画。
 */
export function tilted(sx: Sx, key: string, bw: number, bh: number, cx: number, cy: number, scale: number, rotX: number, rotY: number, paint: (c: Ctx) => void): void {
  const { c } = sx
  if (Math.abs(rotX) < 0.004 && Math.abs(rotY) < 0.004) {
    c.save()
    c.translate(cx, cy)
    c.scale(scale, scale)
    c.translate(-bw / 2, -bh / 2)
    paint(c)
    c.restore()
    return
  }
  // 离屏按目标像素大小画（别糊），最多 2400；四周留 8% 的边给投影 / 外发光
  const m = Math.max(bw, bh) * 0.08
  const bw0 = bw
  const bh0 = bh
  bw = bw0 + m * 2
  bh = bh0 + m * 2
  const px = Math.min(2.2, Math.max(0.4, scale)) * Math.min(1, 2400 / Math.max(bw, bh))
  const lw = Math.ceil(bw * px)
  const lh = Math.ceil(bh * px)
  const g = layer(`eb7p-tilt-${key}`, lw, lh)
  if (!g) return
  g.save()
  g.scale(px, px)
  g.translate(m, m)
  paint(g)
  g.restore()
  const src = g.canvas
  const f = Math.max(bw, bh) * 2.4
  const prevA = c.globalAlpha
  if (Math.abs(rotX) >= Math.abs(rotY)) {
    const n = 64
    const cos = Math.cos(rotX)
    const sin = Math.sin(rotX)
    const proj = (yy: number): { y: number; s: number } => {
      const yc = yy - bh / 2
      const z = -yc * sin
      const k = f / (f + z)
      return { y: cy + yc * cos * k * scale, s: k * scale }
    }
    for (let i = 0; i < n; i++) {
      const y0 = (bh * i) / n
      const y1 = (bh * (i + 1)) / n
      const a = proj(y0)
      const b = proj(y1)
      const s = (a.s + b.s) / 2
      const dw = bw * s
      c.globalAlpha = prevA
      c.drawImage(src, 0, y0 * px, lw, (y1 - y0) * px + 0.6, cx - dw / 2, a.y, dw, Math.max(0.5, b.y - a.y + 0.6))
    }
  } else {
    const n = 64
    const cos = Math.cos(rotY)
    const sin = Math.sin(rotY)
    const proj = (xx: number): { x: number; s: number } => {
      const xc = xx - bw / 2
      const z = xc * sin
      const k = f / (f + z)
      return { x: cx + xc * cos * k * scale, s: k * scale }
    }
    for (let i = 0; i < n; i++) {
      const x0 = (bw * i) / n
      const x1 = (bw * (i + 1)) / n
      const a = proj(x0)
      const b = proj(x1)
      const s = (a.s + b.s) / 2
      const dh = bh * s
      c.drawImage(src, x0 * px, 0, (x1 - x0) * px + 0.6, lh, a.x, cy - dh / 2, Math.max(0.5, b.x - a.x + 0.6), dh)
    }
  }
  c.globalAlpha = prevA
}

// ── 背景件 ───────────────────────────────────────────────────────────

/** 网格线（从中心往四周淡出）：gap 间距，fade 0..1 的淡出半径（占对角线） */
export function gridLines(sx: Sx, x: number, y: number, w: number, h: number, gap: number, color: string, o: { fade?: number; cx?: number; cy?: number; off?: number } = {}): void {
  const { c } = sx
  c.save()
  c.beginPath()
  const ox = (o.off ?? 0) % gap
  for (let gx = x + (((w / 2) % gap) - gap) + ox; gx <= x + w; gx += gap) {
    c.moveTo(Math.round(gx) + 0.5, y)
    c.lineTo(Math.round(gx) + 0.5, y + h)
  }
  for (let gy = y + (((h / 2) % gap) - gap); gy <= y + h; gy += gap) {
    c.moveTo(x, Math.round(gy) + 0.5)
    c.lineTo(x + w, Math.round(gy) + 0.5)
  }
  const cx = o.cx ?? x + w / 2
  const cy = o.cy ?? y + h / 2
  const R0 = Math.hypot(w, h) * (o.fade ?? 0.45)
  const g = c.createRadialGradient(cx, cy, 0, cx, cy, R0)
  g.addColorStop(0, color)
  g.addColorStop(0.55, al(color, 0.5))
  g.addColorStop(1, al(color, 0))
  c.strokeStyle = g
  c.lineWidth = 1
  c.stroke()
  c.restore()
}

/** 点阵 */
export function dotGrid(sx: Sx, x: number, y: number, w: number, h: number, gap: number, r: number, color: string, o: { fade?: number; cx?: number; cy?: number } = {}): void {
  const { c } = sx
  const cx = o.cx ?? x + w / 2
  const cy = o.cy ?? y + h / 2
  const R0 = Math.hypot(w, h) * (o.fade ?? 0.5)
  for (let gy = y + gap / 2; gy < y + h; gy += gap)
    for (let gx = x + gap / 2; gx < x + w; gx += gap) {
      const d = Math.hypot(gx - cx, gy - cy) / R0
      if (d >= 1) continue
      c.fillStyle = al(color, (1 - d) * (1 - d))
      c.fillRect(gx - r, gy - r, r * 2, r * 2)
    }
}

/** 颗粒噪点（256 像素平铺图案，缓存一次） */
let noisePat: { ctx: Ctx; pat: CanvasPattern } | null = null
let noiseCanvas: HTMLCanvasElement | null = null
export function grain(sx: Sx, amt: number): void {
  if (amt <= 0.002 || typeof document === 'undefined') return
  const { c } = sx
  if (!noiseCanvas) {
    noiseCanvas = document.createElement('canvas')
    noiseCanvas.width = 256
    noiseCanvas.height = 256
    const g = noiseCanvas.getContext('2d')
    if (g) {
      const img = g.createImageData(256, 256)
      for (let i = 0; i < 256 * 256; i++) {
        const v = Math.floor(H(i, 7.3) * 255)
        img.data[i * 4] = v
        img.data[i * 4 + 1] = v
        img.data[i * 4 + 2] = v
        img.data[i * 4 + 3] = 255
      }
      g.putImageData(img, 0, 0)
    }
  }
  if (!noisePat || noisePat.ctx !== c) {
    const pat = c.createPattern(noiseCanvas, 'repeat')
    if (!pat) return
    noisePat = { ctx: c, pat }
  }
  c.save()
  c.globalAlpha *= amt
  c.globalCompositeOperation = 'overlay'
  c.fillStyle = noisePat.pat
  c.fillRect(0, 0, sx.w, sx.h)
  c.restore()
}

/** 极光：几团大色块慢慢漂（screen 叠） */
export function aurora(sx: Sx, n: number, amt: number, colors: string[], seed = 1): void {
  const { c, w, h, t } = sx
  c.save()
  c.globalCompositeOperation = sx.pal.dark ? 'lighter' : 'source-over'
  for (let i = 0; i < n; i++) {
    const col = colors[i % colors.length]
    const bx = w * (0.15 + H(i, seed) * 0.7) + Math.sin(t * (0.07 + H(i, seed + 1) * 0.08) + i * 1.7) * w * 0.14
    const by = h * (0.1 + H(i, seed + 2) * 0.55) + Math.cos(t * (0.06 + H(i, seed + 3) * 0.07) + i) * h * 0.12
    const r = Math.max(w, h) * (0.28 + H(i, seed + 4) * 0.22)
    glow(c, bx, by, r, col, amt * (sx.pal.dark ? 0.32 : 0.22))
  }
  c.restore()
}

/** 暗角 */
export function vignette(sx: Sx, amt: number): void {
  if (amt <= 0.002) return
  const { c, w, h } = sx
  const g = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.hypot(w, h) * 0.62)
  g.addColorStop(0, 'rgba(0,0,0,0)')
  g.addColorStop(1, sx.pal.dark ? `rgba(0,0,0,${amt})` : `rgba(40,50,90,${amt * 0.25})`)
  c.fillStyle = g
  c.fillRect(0, 0, w, h)
}

// ── 小件 ─────────────────────────────────────────────────────────────

const AVA = ['#f472b6', '#60a5fa', '#34d399', '#fbbf24', '#a78bfa', '#f87171', '#22d3ee', '#fb923c']
/** 头像（渐变圆 + 首字） */
export function avatar(sx: Sx, x: number, y: number, r: number, seed: number, label = '', o: { a?: number; ring?: string; img?: MotionPicture | null } = {}): void {
  const { c } = sx
  const a = o.a ?? 1
  if (a <= 0.002) return
  const prev = c.globalAlpha
  c.globalAlpha = prev * a
  const col = AVA[Math.abs(Math.floor(seed)) % AVA.length]
  if (o.ring) circ(c, x, y, r * 1.12, o.ring)
  if (o.img) {
    c.save()
    c.beginPath()
    c.arc(x, y, r, 0, TAU)
    c.clip()
    coverImg(c, o.img, x - r, y - r, r * 2, r * 2)
    c.restore()
  } else {
    circ(c, x, y, r, gradY(c, y - r, y + r, [mix(col, '#ffffff', 0.25), mix(col, '#000000', 0.2)]))
    if (label) tx(c, Array.from(label)[0] ?? '', x, y + r * 0.04, { size: r * 0.9, weight: 700, color: '#fff', align: 'center' })
  }
  c.globalAlpha = prev
}
export const avaColor = (i: number): string => AVA[Math.abs(Math.floor(i)) % AVA.length]

/** 状态小徽标（圆点 + 字，底色是这个颜色的淡色） */
export function badge(sx: Sx, s: string, x: number, y: number, color: string, size: number, align: 'left' | 'center' | 'right' = 'left', a = 1): number {
  const { c } = sx
  const tw = measureT(c, s, { size, weight: 600 })
  const w = tw + size * 2.1
  const h = size * 1.8
  const x0 = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x
  const prev = c.globalAlpha
  c.globalAlpha = prev * a
  fillR(c, x0, y - h / 2, w, h, h / 2, al(color, 0.16))
  circ(c, x0 + size * 0.75, y, size * 0.26, color)
  tx(c, s, x0 + size * 1.25, y + size * 0.04, { size, weight: 600, color })
  c.globalAlpha = prev
  return w
}

/** 图片按 cover 铺满一块 */
export function coverImg(c: Ctx, pic: MotionPicture, x: number, y: number, w: number, h: number, focusY = 0): void {
  const s = Math.max(w / Math.max(1, pic.width), h / Math.max(1, pic.height))
  const dw = pic.width * s
  const dh = pic.height * s
  c.drawImage(pic.image, x + (w - dw) / 2, y + (h - dh) * focusY, dw, dh)
}

/** 迷你折线（数据卡里那条），k 画到哪 */
export function sparkline(sx: Sx, vals: number[], x: number, y: number, w: number, h: number, k: number, color: string, o: { area?: boolean; lw?: number; dot?: boolean } = {}): Pt | null {
  const { c, u } = sx
  if (vals.length < 2 || k <= 0) return null
  const mn = Math.min(...vals)
  const mx = Math.max(...vals)
  const pts: Pt[] = vals.map((v, i) => [x + (w * i) / (vals.length - 1), y + h - ((v - mn) / Math.max(1e-6, mx - mn)) * h])
  const sm = smoothPts(pts, 6)
  const part = partialPts(sm, k)
  if (o.area !== false && part.length > 1) {
    c.beginPath()
    c.moveTo(part[0][0], y + h)
    for (const p of part) c.lineTo(p[0], p[1])
    c.lineTo(part[part.length - 1][0], y + h)
    c.closePath()
    c.fillStyle = gradY(c, y, y + h, [al(color, 0.35), al(color, 0)])
    c.fill()
  }
  poly(c, part, color, o.lw ?? Math.max(1.4, u * 0.28))
  const end = part[part.length - 1]
  if (o.dot !== false) {
    glow(c, end[0], end[1], u * 2.2, color, 0.6)
    circ(c, end[0], end[1], u * 0.55, '#fff')
  }
  return end
}

/** 进度条 */
export function bar(sx: Sx, x: number, y: number, w: number, h: number, k: number, color: string | CanvasGradient, a = 1): void {
  const { c, pal } = sx
  const prev = c.globalAlpha
  c.globalAlpha = prev * a
  fillR(c, x, y, w, h, h / 2, pal.dark ? 'rgba(255,255,255,0.07)' : 'rgba(15,23,42,0.07)')
  if (k > 0.002) fillR(c, x, y, Math.max(h, w * c01(k)), h, h / 2, color)
  c.globalAlpha = prev
}

/** 键帽（⌘ K） */
export function keycap(sx: Sx, s: string, x: number, y: number, size: number, a = 1, press = 0): number {
  const { c, pal } = sx
  const tw = measureT(c, s, { size, weight: 600 })
  const w = Math.max(size * 1.8, tw + size * 1.0)
  const h = size * 1.8
  const prev = c.globalAlpha
  c.globalAlpha = prev * a
  const dy = press * size * 0.12
  fillR(c, x, y - h / 2 + size * 0.12, w, h, size * 0.38, pal.dark ? 'rgba(0,0,0,0.5)' : 'rgba(15,23,42,0.14)')
  fillR(c, x, y - h / 2 + dy, w, h, size * 0.38, pal.dark ? '#22252f' : '#ffffff')
  strokeR(c, x, y - h / 2 + dy, w, h, size * 0.38, pal.line, 1)
  tx(c, s, x + w / 2, y + dy + size * 0.04, { size, weight: 600, color: pal.fg2, align: 'center' })
  c.globalAlpha = prev
  return w
}

// ── 公共参数 ─────────────────────────────────────────────────────────

export const P_THEME: MotionParamDef = Sel(
  'theme',
  '配色',
  'look',
  'midnight',
  THEMES.map((t) => [t.id, t.cn])
)
export const P_ACCENT: MotionParamDef = C('accent', '主色', '#7c5cff')
export const P_ACCENT2: MotionParamDef = C('accent2', '辅色', '#22d3ee')
export const ZONES: Array<[string, string]> = [
  ['full', '整个画面'],
  ['stage', '整个画面（底部留出字幕位）'],
  ['left', '左半边（人在右边）'],
  ['right', '右半边（人在左边）'],
  ['top', '上半部分'],
  ['bottom', '下半部分'],
  ['center', '中间一块']
]
export const P_ZONE: MotionParamDef = Sel('zone', '放在哪', 'transform', 'full', ZONES)
export const P_DRIFT: MotionParamDef = R('drift', '镜头慢推（0 = 不动）', 'transform', 0, 1, 0.05, 0.6)

/** 区域在画面里的框 */
export function zoneBox(zone: string, w: number, h: number): Box {
  const portrait = h > w * 1.08
  switch (zone) {
    case 'stage':
      return portrait ? { x: 0, y: h * 0.05, w, h: h * 0.67 } : { x: 0, y: 0, w, h: h * 0.85 }
    case 'left':
      return portrait ? { x: 0, y: 0, w, h: h * 0.55 } : { x: 0, y: 0, w: w * 0.56, h }
    case 'right':
      return portrait ? { x: 0, y: h * 0.45, w, h: h * 0.55 } : { x: w * 0.44, y: 0, w: w * 0.56, h }
    case 'top':
      return { x: 0, y: 0, w, h: h * 0.56 }
    case 'bottom':
      return { x: 0, y: h * 0.44, w, h: h * 0.56 }
    case 'center':
      return { x: w * 0.14, y: h * 0.14, w: w * 0.72, h: h * 0.72 }
    default:
      return { x: 0, y: 0, w, h }
  }
}

// ── 零件定义 ─────────────────────────────────────────────────────────

/** 面板上的分类：文字标题 / 界面组件 / 数据图表 / 流程与 AI / 卡片版块 / 设备展示 / 背景 / 转场与点缀 */
export type SaasCat = 'text' | 'ui' | 'data' | 'flow' | 'card' | 'device' | 'bg' | 'fx'

export type SaasDesign = {
  id: string
  cn: string
  note: string
  cat: SaasCat
  /** 默认时长（秒） */
  sec: number
  /** 画完整的那一刻（缩略图取这一帧） */
  still: number
  /** 入场要多久（片段比它短时整条时间轴等比压缩），默认 still */
  build?: number
  /** bg 铺满的背景（不按区域、不淡出）/ tr 转场（铺满，自己收尾）/ ov 叠加小件（按区域放，淡出） */
  role?: 'bg' | 'tr' | 'ov'
  params: MotionParamDef[]
  sounds: MotionSoundCue[]
  draw: (sx: Sx) => void
}
