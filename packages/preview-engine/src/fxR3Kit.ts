/**
 * 简约演示 风格3「双色海报」的底座（字幕动画 / 并列词 / 文字入场 / 素材入场 / MG 动画五个库共用）。
 *
 * 画面语言取自复古双色丝网印刷海报：奶油色纸 + 两种油墨（默认玫红 + 钴蓝），
 * 空心描边大字、圆滚滚的粗字、窄长的大写小字，网点阴影，手绘线条（每秒 8 次轻轻「抖线」，像手翻动画），
 * 太阳、三角旗、爪印、闪光短线、速度线这些小图形。
 *
 * 这里只放画法零件：配色、缓动、逐字排版（每个字单独位移 / 缩放 / 旋转 / 换色）、几种印刷字效
 * （厚描边贴纸字、空心字、错版套印、立体叠层、网点填充）、手绘图形、网点、纸纹、素材卡的形状遮罩。
 */
import { effectFont } from './effectFonts'
import { mkCanvas } from './fxCleanKit'
import type { Box, Pict } from './fxWgKit'

export type { Box, Pict }
export type Ctx = CanvasRenderingContext2D

// ── 配色 ─────────────────────────────────────────────────────────────

/** paper 纸色；a 主油墨（大面积的字）；b 副油墨（描边、线条）；ink 最深的字；soft 浅底块 */
export type Pal3 = { id: string; name: string; paper: string; a: string; b: string; ink: string; soft: string }

export const R3_PALETTES: Pal3[] = [
  { id: 'riso', name: '玫红钴蓝（奶油纸）', paper: '#fbf4e4', a: '#e14b6c', b: '#1f4e9e', ink: '#1a2f5e', soft: '#f6dccf' },
  { id: 'tomato', name: '番茄墨青', paper: '#f8f0e0', a: '#eb5a33', b: '#11636c', ink: '#0d3f46', soft: '#f6d8c2' },
  { id: 'sunny', name: '向日葵藏青', paper: '#fbf3dc', a: '#f2a922', b: '#24356e', ink: '#18234e', soft: '#f8e3a6' },
  { id: 'mint', name: '薄荷葡萄紫', paper: '#f4f4ea', a: '#25a878', b: '#5a3da0', ink: '#38256f', soft: '#d5eedd' },
  { id: 'cherry', name: '樱桃墨黑', paper: '#f8f1e6', a: '#e2304a', b: '#1d1d24', ink: '#111116', soft: '#f3d2cf' }
]
const PAL_BY = new Map(R3_PALETTES.map((p) => [p.id, p]))
export const pal3Of = (id: string): Pal3 => PAL_BY.get(id) ?? (R3_PALETTES[0] as Pal3)

export function rgba(hex: string, a: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return hex
  const n = parseInt(m[1] as string, 16)
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${c01(a).toFixed(3)})`
}
export function mix(a: string, b: string, t: number): string {
  const pa = /^#?([0-9a-f]{6})$/i.exec(a.trim())
  const pb = /^#?([0-9a-f]{6})$/i.exec(b.trim())
  if (!pa || !pb) return a
  const na = parseInt(pa[1] as string, 16)
  const nb = parseInt(pb[1] as string, 16)
  const k = c01(t)
  const ch = (s: number): number => Math.round(((na >> s) & 255) * (1 - k) + ((nb >> s) & 255) * k)
  return `#${[16, 8, 0].map((s) => ch(s).toString(16).padStart(2, '0')).join('')}`
}

// ── 环境 ─────────────────────────────────────────────────────────────

/** t：这一帧的秒数（只用来做持续的小动作 / 抖线）；seed：抖线帧号（每秒 8 次） */
export type Env3 = { ctx: Ctx; W: number; H: number; S: number; land: boolean; t: number; pal: Pal3; seed: number }
export function env3(ctx: Ctx, W: number, H: number, t: number, pal: Pal3): Env3 {
  return { ctx, W, H, S: Math.min(W, H), land: W > H * 1.05, t, pal, seed: Math.floor(t * 8) }
}

// ── 数学 / 缓动 ───────────────────────────────────────────────────────

export const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v))
export const c01 = (v: number): number => clamp(v, 0, 1)
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t
export const prog = (t: number, a: number, d: number): number => c01((t - a) / Math.max(1e-3, d))
export const hash = (n: number): number => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return x - Math.floor(x)
}
export const cubicOut = (x: number): number => 1 - Math.pow(1 - c01(x), 3)
export const cubicIn = (x: number): number => Math.pow(c01(x), 3)
export const cubicInOut = (x: number): number => {
  const t = c01(x)
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}
export const quartOut = (x: number): number => 1 - Math.pow(1 - c01(x), 4)
export const expoOut = (x: number): number => (x >= 1 ? 1 : 1 - Math.pow(2, -10 * c01(x)))
export const backOut = (x: number, s = 1.9): number => {
  const t = c01(x) - 1
  return 1 + (s + 1) * t * t * t + s * t * t
}
export const elasticOut = (x: number): number => {
  const t = c01(x)
  if (t === 0 || t === 1) return t
  return Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1
}
export const bounceOut = (x: number): number => {
  let t = c01(x)
  const n1 = 7.5625
  const d1 = 2.75
  if (t < 1 / d1) return n1 * t * t
  if (t < 2 / d1) return n1 * (t -= 1.5 / d1) * t + 0.75
  if (t < 2.5 / d1) return n1 * (t -= 2.25 / d1) * t + 0.9375
  return n1 * (t -= 2.625 / d1) * t + 0.984375
}
/** 弹簧：0→1，先冲过头再回来（hard 越大晃得越多） */
export const spring = (x: number, hard = 1): number => {
  const t = Math.max(0, x)
  if (t >= 1.6) return 1
  return 1 - Math.exp(-6 * t) * Math.cos(10 * hard * t)
}
/** 进场 / 退场时间里的错开：第 i 个（共 n 个）在 k（0..1）里的进度，spread 是错开占的比例 */
export const stag = (k: number, i: number, n: number, spread = 0.5): number => {
  if (n <= 1) return c01(k)
  const d = spread / (n - 1)
  return c01((k - i * d) / Math.max(0.05, 1 - spread))
}
const DEG = Math.PI / 180
export const deg = (d: number): number => d * DEG

/** 抖线：第 i 个点这一帧的偏移（-1..1），每秒换 8 次 */
export const jit = (e: Env3, i: number): number => (hash(i * 7.31 + e.seed * 31.7) - 0.5) * 2

// ── 字体 ─────────────────────────────────────────────────────────────

/**
 * round 抖音美好体（圆滚滚的粗字，默认）；heavy 思源黑体 Heavy；cond 窄长大写（Anton，中文落到粗黑，画的时候再横向压窄）；
 * cartoon 卡通字（Luckiest Guy + 站酷快乐体）；kuaile 站酷快乐体；hand 霞鹜漫黑；serif 思源宋体 Heavy
 */
export type FontKey = 'round' | 'heavy' | 'cond' | 'cartoon' | 'kuaile' | 'hand' | 'serif'
const CJK = '"KB Heavy SC", "Noto Sans SC", "Source Han Sans SC", "Microsoft YaHei", sans-serif'
export function fontCss(key: FontKey, px: number): string {
  const s = Math.max(1, Math.round(px))
  switch (key) {
    case 'round':
      return effectFont('douyin', s)
    case 'heavy':
      return effectFont('heavy', s)
    case 'cond':
      return effectFont('anton', s)
    case 'cartoon':
      return `400 ${s}px "KB Luckiest", "KB KuaiLe", ${CJK}`
    case 'kuaile':
      return `400 ${s}px "KB KuaiLe", ${CJK}`
    case 'hand':
      return effectFont('marker', s)
    case 'serif':
      return effectFont('serif', s)
  }
}
/** 字形的默认横向比例（cond 压窄） */
export const fontSx = (key: FontKey): number => (key === 'cond' ? 0.82 : 1)

// ── 逐字排版 ─────────────────────────────────────────────────────────

/**
 * 印刷字效（按字号的倍数）：
 * - fill 填色（可以是网点图案）；
 * - stroke / sw：字外面一圈厚描边（贴纸边，画在填色下面）；
 * - line / lw：字上面的细描边（空心字 = fill 纸色 + line 油墨色）；
 * - shadow / sdx / sdy：硬投影（不虚化，印刷感）；
 * - ext / en / edx / edy：立体叠层（往一个方向叠 en 层）；
 * - dots：填色上再压一层网点。
 */
export type TStyle = {
  fill?: string
  stroke?: string
  sw?: number
  line?: string
  lw?: number
  shadow?: string
  sdx?: number
  sdy?: number
  ext?: string
  en?: number
  edx?: number
  edy?: number
  dots?: string
}
/** 每个字的变化：位移（像素）、缩放、横纵拉伸、旋转（弧度）、透明度、换色、竖向裁切（-0.5..0.5 字号，只露这一截） */
export type GFx = { dx?: number; dy?: number; s?: number; sx?: number; sy?: number; rot?: number; a?: number; fill?: string; line?: string; clipTop?: number; clipBot?: number; hide?: boolean; ch?: string }

export type LineIn = { text: string; font: FontKey; style: TStyle; scale?: number; sx?: number; track?: number; rot?: number; dx?: number; align?: 'left' | 'center' | 'right' }
export type Glyph = { ch: string; cx: number; w: number; li: number; gi: number }
export type LaidLine = LineIn & { size: number; x: number; y: number; w: number; glyphs: Glyph[] }
export type Laid = { lines: LaidLine[]; n: number; box: Box; size: number }

const isSpace = (ch: string): boolean => /\s/.test(ch)

function measure(ctx: Ctx, l: LineIn, size: number): { ws: number[]; w: number } {
  ctx.font = fontCss(l.font, size)
  const sx = (l.sx ?? fontSx(l.font)) * 1
  const track = (l.track ?? 0) * size
  const chars = Array.from(l.text)
  const ws = chars.map((ch) => (isSpace(ch) ? size * 0.28 : ctx.measureText(ch).width * sx))
  const w = ws.reduce((a, b) => a + b, 0) + track * Math.max(0, chars.length - 1)
  return { ws, w }
}

/**
 * 把几行字排进 zone：每行按 scale 定相对字号，整体字号取「最宽那行装得下」和「总高装得下」里小的那个，再不超过 cap（像素）。
 * gap 行距（字号倍数）；align 整体对齐；valign 竖向位置（0 顶 / 0.5 中 / 1 底）。
 */
export function typeset(ctx: Ctx, zone: Box, lines: LineIn[], opt: { cap: number; gap?: number; align?: 'left' | 'center' | 'right'; valign?: number; min?: number }): Laid {
  const gap = opt.gap ?? 0.12
  const list = lines.filter((l) => l.text.trim())
  const at100 = list.map((l) => measure(ctx, l, 100 * (l.scale ?? 1)).w)
  const maxW = Math.max(1, ...at100)
  const hSum = list.reduce((a, l) => a + (l.scale ?? 1) * 100, 0) + Math.max(0, list.length - 1) * gap * 100
  let base = Math.min((zone.w / maxW) * 100, (zone.h / Math.max(1, hSum)) * 100, opt.cap)
  base = Math.max(opt.min ?? 6, base)
  const totalH = (hSum / 100) * base
  let y = zone.y + (zone.h - totalH) * (opt.valign ?? 0.5)
  const align = opt.align ?? 'center'
  let gi = 0
  const out: LaidLine[] = []
  let bx0 = Infinity
  let bx1 = -Infinity
  list.forEach((l, li) => {
    const size = base * (l.scale ?? 1)
    const { ws, w } = measure(ctx, l, size)
    const la = l.align ?? align
    const x = (la === 'left' ? zone.x : la === 'right' ? zone.x + zone.w - w : zone.x + (zone.w - w) / 2) + (l.dx ?? 0) * size
    const track = (l.track ?? 0) * size
    let cx = x
    const glyphs: Glyph[] = Array.from(l.text).map((ch, j) => {
      const g = { ch, cx: cx + (ws[j] ?? 0) / 2, w: ws[j] ?? 0, li, gi: gi++ }
      cx += (ws[j] ?? 0) + track
      return g
    })
    out.push({ ...l, size, x, y: y + size / 2, w, glyphs })
    bx0 = Math.min(bx0, x)
    bx1 = Math.max(bx1, x + w)
    y += size * (1 + gap)
  })
  const top = out[0] ? out[0].y - (out[0].size / 2) : zone.y
  const last = out[out.length - 1]
  const bot = last ? last.y + last.size / 2 : zone.y
  return { lines: out, n: gi, box: { x: bx0 === Infinity ? zone.x : bx0, y: top, w: Math.max(0, bx1 - bx0), h: bot - top }, size: base }
}

/** 网点图案（按颜色 + 格子大小缓存） */
const patCache = new WeakMap<Ctx, Map<string, CanvasPattern | null>>()
export function dotPattern(ctx: Ctx, color: string, cell: number, r = 0.32): CanvasPattern | null {
  const c = Math.max(3, Math.round(cell))
  let m = patCache.get(ctx)
  if (!m) {
    m = new Map()
    patCache.set(ctx, m)
  }
  const key = `${color}|${c}|${r}`
  if (m.has(key)) return m.get(key) ?? null
  const tile = mkCanvas(c * 2, c * 2)
  const g = tile?.getContext('2d')
  let pat: CanvasPattern | null = null
  if (tile && g) {
    g.fillStyle = color
    for (const [x, y] of [
      [c * 0.5, c * 0.5],
      [c * 1.5, c * 1.5]
    ] as const) {
      g.beginPath()
      g.arc(x, y, c * r, 0, Math.PI * 2)
      g.fill()
    }
    pat = ctx.createPattern(tile, 'repeat')
  }
  if (m.size > 64) m.clear()
  m.set(key, pat)
  return pat
}

type Pass = 'ext' | 'shadow' | 'stroke' | 'fill' | 'dots' | 'line'
const PASSES: Pass[] = ['ext', 'shadow', 'stroke', 'fill', 'dots', 'line']

/**
 * 把排好的字画出来。fx(g, k) 给每个字的变化（g.gi 是全局第几个字，共 laid.n 个）。
 * 分层画（叠层 → 投影 → 贴纸边 → 填色 → 网点 → 细描边），相邻字的描边不会压住旁边的字。
 */
export function paintLaid(e: Env3, laid: Laid, fx?: (g: Glyph, l: LaidLine) => GFx | null): void {
  const ctx = e.ctx
  const all: Array<{ g: Glyph; l: LaidLine; f: GFx }> = []
  for (const l of laid.lines) for (const g of l.glyphs) {
    if (isSpace(g.ch)) continue
    const f = fx ? fx(g, l) : {}
    if (!f || f.hide || (f.a ?? 1) <= 0.004 || (f.s ?? 1) <= 0.002) continue
    all.push({ g, l, f })
  }
  for (const pass of PASSES) {
    for (const { g, l, f } of all) {
      const st = l.style
      if (pass === 'ext' && !(st.ext && st.en)) continue
      if (pass === 'shadow' && !st.shadow) continue
      if (pass === 'stroke' && !(st.stroke && st.sw)) continue
      if (pass === 'fill' && !(f.fill ?? st.fill)) continue
      if (pass === 'dots' && !st.dots) continue
      if (pass === 'line' && !((f.line ?? st.line) && st.lw)) continue
      const size = l.size
      ctx.save()
      ctx.globalAlpha *= c01(f.a ?? 1)
      ctx.translate(g.cx + (f.dx ?? 0), l.y + (f.dy ?? 0))
      if (l.rot) ctx.rotate(l.rot)
      if (f.rot) ctx.rotate(f.rot)
      const s = f.s ?? 1
      ctx.scale(s * (f.sx ?? 1) * (l.sx ?? fontSx(l.font)), s * (f.sy ?? 1))
      if (f.clipTop !== undefined || f.clipBot !== undefined) {
        const t0 = (f.clipTop ?? -0.7) * size
        const t1 = (f.clipBot ?? 0.7) * size
        ctx.beginPath()
        ctx.rect(-size * 2, t0, size * 4, Math.max(0, t1 - t0))
        ctx.clip()
      }
      ctx.font = fontCss(l.font, size)
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.lineJoin = 'round'
      ctx.miterLimit = 2
      const ch = f.ch ?? g.ch
      if (pass === 'ext') {
        const n = st.en ?? 4
        ctx.fillStyle = st.ext as string
        if (st.stroke && st.sw) {
          ctx.strokeStyle = st.ext as string
          ctx.lineWidth = st.sw * size
        }
        for (let k = n; k >= 1; k -= 1) {
          const ox = (st.edx ?? 0.02) * size * k
          const oy = (st.edy ?? 0.02) * size * k
          if (st.stroke && st.sw) ctx.strokeText(ch, ox, oy)
          ctx.fillText(ch, ox, oy)
        }
      } else if (pass === 'shadow') {
        const ox = (st.sdx ?? 0.06) * size
        const oy = (st.sdy ?? 0.07) * size
        ctx.fillStyle = st.shadow as string
        if (st.stroke && st.sw) {
          ctx.strokeStyle = st.shadow as string
          ctx.lineWidth = st.sw * size
          ctx.strokeText(ch, ox, oy)
        }
        ctx.fillText(ch, ox, oy)
      } else if (pass === 'stroke') {
        ctx.strokeStyle = st.stroke as string
        ctx.lineWidth = (st.sw ?? 0.1) * size
        ctx.strokeText(ch, 0, 0)
      } else if (pass === 'fill') {
        ctx.fillStyle = (f.fill ?? st.fill) as string
        ctx.fillText(ch, 0, 0)
      } else if (pass === 'dots') {
        const p = dotPattern(ctx, st.dots as string, size * 0.085)
        if (p) {
          ctx.fillStyle = p
          ctx.fillText(ch, 0, 0)
        }
      } else {
        ctx.strokeStyle = (f.line ?? st.line) as string
        ctx.lineWidth = (st.lw ?? 0.05) * size
        ctx.strokeText(ch, 0, 0)
      }
      ctx.restore()
    }
  }
}

// 常用字效（按配色生成）
export const ST = {
  /** 贴纸字：主色填 + 纸色厚边 + 副色硬投影（压在画面上也清楚） */
  sticker: (p: Pal3, c = p.a, sh = p.b): TStyle => ({ fill: c, stroke: p.paper, sw: 0.2, shadow: sh, sdx: 0.05, sdy: 0.07 }),
  /** 空心字：纸色填 + 油墨细边（参考图上面那行 PAWS） */
  hollow: (p: Pal3, c = p.a): TStyle => ({ fill: p.paper, line: c, lw: 0.075 }),
  /** 空心字 + 外圈纸边（压在画面上） */
  hollowOn: (p: Pal3, c = p.a): TStyle => ({ fill: p.paper, line: c, lw: 0.075, stroke: c, sw: 0.0, shadow: rgba(p.ink, 0.35), sdx: 0.04, sdy: 0.05 }),
  /** 实心粗字（纸上用） */
  solid: (c: string): TStyle => ({ fill: c }),
  /** 错版套印：副色错开一点垫在下面 */
  misreg: (p: Pal3, c = p.a, under = p.b): TStyle => ({ fill: c, shadow: under, sdx: 0.045, sdy: 0.035 }),
  /** 错版套印 + 纸边 */
  misregOn: (p: Pal3, c = p.a, under = p.b): TStyle => ({ fill: c, stroke: p.paper, sw: 0.16, shadow: under, sdx: 0.06, sdy: 0.05 }),
  /** 立体叠层 */
  block: (p: Pal3, c = p.a, side = p.b): TStyle => ({ fill: c, stroke: p.paper, sw: 0.12, ext: side, en: 5, edx: 0.016, edy: 0.022 }),
  /** 网点字：主色网点 + 副色描边 */
  dotted: (p: Pal3, c = p.a, edge = p.b): TStyle => ({ fill: p.paper, dots: c, line: edge, lw: 0.06, stroke: p.paper, sw: 0.14 }),
  /** 纸色字（压在色块上） */
  paperOn: (p: Pal3): TStyle => ({ fill: p.paper }),
  /** 深色字 + 纸边 */
  inkOn: (p: Pal3): TStyle => ({ fill: p.ink, stroke: p.paper, sw: 0.18 })
}

// ── 形状 ─────────────────────────────────────────────────────────────

export function rrPath(ctx: Ctx, b: Box, r: number): void {
  const rad = Math.max(0, Math.min(r, b.w / 2, b.h / 2))
  ctx.beginPath()
  ctx.moveTo(b.x + rad, b.y)
  ctx.arcTo(b.x + b.w, b.y, b.x + b.w, b.y + b.h, rad)
  ctx.arcTo(b.x + b.w, b.y + b.h, b.x, b.y + b.h, rad)
  ctx.arcTo(b.x, b.y + b.h, b.x, b.y, rad)
  ctx.arcTo(b.x, b.y, b.x + b.w, b.y, rad)
  ctx.closePath()
}

/** 手绘感的圆角框（四条边每帧轻轻抖） */
export function wobRect(e: Env3, b: Box, r: number, amp = 0.0025, salt = 0): void {
  const ctx = e.ctx
  const a = e.S * amp
  const j = (i: number): number => jit(e, salt + i) * a
  const rad = Math.max(0, Math.min(r, b.w / 2, b.h / 2))
  const x0 = b.x + j(1)
  const y0 = b.y + j(2)
  const x1 = b.x + b.w + j(3)
  const y1 = b.y + b.h + j(4)
  ctx.beginPath()
  ctx.moveTo(x0 + rad, y0)
  ctx.quadraticCurveTo((x0 + x1) / 2, y0 + j(5), x1 - rad, y0 + j(6) * 0.3)
  ctx.quadraticCurveTo(x1, y0, x1, y0 + rad)
  ctx.quadraticCurveTo(x1 + j(7), (y0 + y1) / 2, x1, y1 - rad)
  ctx.quadraticCurveTo(x1, y1, x1 - rad, y1)
  ctx.quadraticCurveTo((x0 + x1) / 2, y1 + j(8), x0 + rad, y1)
  ctx.quadraticCurveTo(x0, y1, x0, y1 - rad)
  ctx.quadraticCurveTo(x0 + j(9), (y0 + y1) / 2, x0, y0 + rad)
  ctx.quadraticCurveTo(x0, y0, x0 + rad, y0)
  ctx.closePath()
}

/** 手绘圆（28 个点，半径轻轻抖） */
export function wobCircle(e: Env3, x: number, y: number, r: number, amp = 0.012, salt = 0): void {
  const ctx = e.ctx
  const n = 28
  ctx.beginPath()
  for (let i = 0; i <= n; i += 1) {
    const a = (i / n) * Math.PI * 2
    const rr = r * (1 + jit(e, salt + (i % n)) * amp)
    const px = x + Math.cos(a) * rr
    const py = y + Math.sin(a) * rr
    if (i === 0) ctx.moveTo(px, py)
    else ctx.lineTo(px, py)
  }
  ctx.closePath()
}

/** 贴纸卡：副色硬投影块 + 底色 + 副色手绘边 */
export function stickerCard(e: Env3, b: Box, o: { fill: string; edge?: string; shadow?: string; r?: number; lw?: number; sd?: number; salt?: number }): void {
  const ctx = e.ctx
  const r = o.r ?? e.S * 0.03
  const sd = (o.sd ?? 0.014) * e.S
  if (o.shadow) {
    ctx.fillStyle = o.shadow
    wobRect(e, { x: b.x + sd, y: b.y + sd * 1.15, w: b.w, h: b.h }, r, 0.002, (o.salt ?? 0) + 40)
    ctx.fill()
  }
  ctx.fillStyle = o.fill
  wobRect(e, b, r, 0.002, o.salt ?? 0)
  ctx.fill()
  if (o.edge) {
    ctx.strokeStyle = o.edge
    ctx.lineWidth = (o.lw ?? 0.006) * e.S
    ctx.lineJoin = 'round'
    ctx.stroke()
  }
}

export function starPath(ctx: Ctx, x: number, y: number, r: number, n = 5, inner = 0.45, rot = -Math.PI / 2): void {
  ctx.beginPath()
  for (let i = 0; i < n * 2; i += 1) {
    const rr = i % 2 ? r * inner : r
    const a = rot + (i / (n * 2)) * Math.PI * 2
    if (i === 0) ctx.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr)
    else ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr)
  }
  ctx.closePath()
}

/** 锯齿爆炸贴（n 个尖） */
export function burstPath(e: Env3, x: number, y: number, r: number, n = 14, inner = 0.78, rot = 0, salt = 0): void {
  const ctx = e.ctx
  ctx.beginPath()
  for (let i = 0; i < n * 2; i += 1) {
    const rr = (i % 2 ? r * inner : r) * (1 + jit(e, salt + i) * 0.02)
    const a = rot + (i / (n * 2)) * Math.PI * 2
    if (i === 0) ctx.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr)
    else ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr)
  }
  ctx.closePath()
}

export function heartPath(ctx: Ctx, x: number, y: number, s: number): void {
  ctx.beginPath()
  ctx.moveTo(x, y + s * 0.35)
  ctx.bezierCurveTo(x - s * 0.95, y - s * 0.25, x - s * 0.45, y - s * 0.95, x, y - s * 0.42)
  ctx.bezierCurveTo(x + s * 0.45, y - s * 0.95, x + s * 0.95, y - s * 0.25, x, y + s * 0.35)
  ctx.closePath()
}

export function cloudPath(ctx: Ctx, x: number, y: number, w: number, h: number): void {
  ctx.beginPath()
  const r = h * 0.38
  ctx.moveTo(x - w / 2 + r, y + h / 2)
  ctx.arc(x - w / 2 + r, y + h / 2 - r, r, Math.PI / 2, Math.PI * 1.5)
  ctx.arc(x - w * 0.12, y - h * 0.08, h * 0.45, Math.PI * 1.05, Math.PI * 1.85)
  ctx.arc(x + w * 0.2, y - h * 0.02, h * 0.38, Math.PI * 1.2, Math.PI * 1.95)
  ctx.arc(x + w / 2 - r, y + h / 2 - r, r, Math.PI * 1.5, Math.PI / 2)
  ctx.closePath()
}

export function boltPath(ctx: Ctx, x: number, y: number, s: number): void {
  ctx.beginPath()
  ctx.moveTo(x + s * 0.12, y - s * 0.6)
  ctx.lineTo(x - s * 0.32, y + s * 0.08)
  ctx.lineTo(x - s * 0.02, y + s * 0.08)
  ctx.lineTo(x - s * 0.14, y + s * 0.6)
  ctx.lineTo(x + s * 0.34, y - s * 0.1)
  ctx.lineTo(x + s * 0.04, y - s * 0.1)
  ctx.closePath()
}

export function dropPath(ctx: Ctx, x: number, y: number, s: number): void {
  ctx.beginPath()
  ctx.moveTo(x, y - s * 0.6)
  ctx.bezierCurveTo(x + s * 0.15, y - s * 0.3, x + s * 0.42, y - s * 0.02, x + s * 0.42, y + s * 0.2)
  ctx.arc(x, y + s * 0.2, s * 0.42, 0, Math.PI)
  ctx.bezierCurveTo(x - s * 0.42, y - s * 0.02, x - s * 0.15, y - s * 0.3, x, y - s * 0.6)
  ctx.closePath()
}

/** 爪印（掌垫 + 四个趾垫），s 约等于整体高 */
export function pawPath(ctx: Ctx, x: number, y: number, s: number): void {
  ctx.beginPath()
  ctx.ellipse(x, y + s * 0.18, s * 0.27, s * 0.22, 0, 0, Math.PI * 2)
  for (const [dx, dy, r] of [
    [-0.33, -0.08, 0.11],
    [-0.13, -0.3, 0.12],
    [0.13, -0.3, 0.12],
    [0.33, -0.08, 0.11]
  ] as const) {
    ctx.moveTo(x + dx * s + r * s, y + dy * s)
    ctx.ellipse(x + dx * s, y + dy * s, r * s, r * s * 1.25, dx * 0.9, 0, Math.PI * 2)
  }
}

/** 一条线按 k（0..1）画出来（多段折线） */
export function strokePart(ctx: Ctx, pts: Array<[number, number]>, k: number): void {
  if (pts.length < 2 || k <= 0) return
  const seg: number[] = []
  let total = 0
  for (let i = 1; i < pts.length; i += 1) {
    const a = pts[i - 1] as [number, number]
    const b = pts[i] as [number, number]
    const d = Math.hypot(b[0] - a[0], b[1] - a[1])
    seg.push(d)
    total += d
  }
  let left = total * c01(k)
  ctx.beginPath()
  ctx.moveTo(pts[0]?.[0] ?? 0, pts[0]?.[1] ?? 0)
  for (let i = 1; i < pts.length && left > 0; i += 1) {
    const a = pts[i - 1] as [number, number]
    const b = pts[i] as [number, number]
    const d = seg[i - 1] ?? 0
    const f = Math.min(1, left / Math.max(1e-6, d))
    ctx.lineTo(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f)
    left -= d
  }
  ctx.stroke()
}

/** 波浪下划线（从左画到右） */
export function squiggle(e: Env3, x: number, y: number, w: number, amp: number, k: number, color: string, lw: number, waves = 4): void {
  const ctx = e.ctx
  const pts: Array<[number, number]> = []
  const n = waves * 8
  for (let i = 0; i <= n; i += 1) pts.push([x + (w * i) / n, y + Math.sin((i / 8) * Math.PI * 2) * amp + jit(e, i) * amp * 0.12])
  ctx.save()
  ctx.strokeStyle = color
  ctx.lineWidth = lw
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  strokePart(ctx, pts, k)
  ctx.restore()
}

/** 闪光短线（参考图太阳 / 汗滴旁边那几道小短线）：在 (x,y) 周围 from..to 角度散开 n 道 */
export function ticks(e: Env3, x: number, y: number, r: number, len: number, n: number, from: number, to: number, k: number, color: string, lw: number): void {
  const ctx = e.ctx
  ctx.save()
  ctx.strokeStyle = color
  ctx.lineWidth = lw
  ctx.lineCap = 'round'
  for (let i = 0; i < n; i += 1) {
    const a = n === 1 ? from : from + ((to - from) * i) / (n - 1)
    const ki = stag(k, i, n, 0.4)
    if (ki <= 0) continue
    const r0 = r + jit(e, i) * len * 0.08
    const r1 = r0 + len * backOut(ki)
    ctx.beginPath()
    ctx.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0)
    ctx.lineTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1)
    ctx.stroke()
  }
  ctx.restore()
}

/** 太阳：圆 + 一圈短射线（rot 转） */
export function sun(e: Env3, x: number, y: number, r: number, k: number, color: string, rot = 0, rays = 12, dotted = false): void {
  const ctx = e.ctx
  const kk = backOut(k)
  if (kk <= 0) return
  ctx.save()
  ctx.fillStyle = color
  wobCircle(e, x, y, r * kk, 0.01, 300)
  ctx.fill()
  if (dotted) {
    const p = dotPattern(ctx, rgba('#ffffff', 0.35), r * 0.16)
    if (p) {
      ctx.fillStyle = p
      ctx.fill()
    }
  }
  ctx.strokeStyle = color
  ctx.lineWidth = Math.max(1.5, r * 0.12)
  ctx.lineCap = 'round'
  for (let i = 0; i < rays; i += 1) {
    const a = rot + (i / rays) * Math.PI * 2
    const ki = stag(k, i, rays, 0.5)
    if (ki <= 0) continue
    const r0 = r * 1.3
    const r1 = r * (1.3 + 0.42 * backOut(ki) * (i % 2 ? 0.7 : 1))
    ctx.beginPath()
    ctx.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0)
    ctx.lineTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1)
    ctx.stroke()
  }
  ctx.restore()
}

/** 三角燕尾旗（参考图的 MOVE 旗）：旗杆顶 (x,y)，旗往右飘；wave 是飘动相位 */
export function pennant(e: Env3, x: number, y: number, w: number, h: number, k: number, color: string, text: string, textColor: string, wave: number, pole = true): void {
  const ctx = e.ctx
  const kk = backOut(k, 1.4)
  if (kk <= 0) return
  ctx.save()
  if (pole) {
    ctx.strokeStyle = color
    ctx.lineWidth = Math.max(2, h * 0.07)
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(x, y - h * 0.15)
    ctx.lineTo(x, y + h * 2.6 * kk)
    ctx.stroke()
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.arc(x, y - h * 0.2, h * 0.09, 0, Math.PI * 2)
    ctx.fill()
  }
  const ww = w * kk
  const n = 10
  const top: Array<[number, number]> = []
  const bot: Array<[number, number]> = []
  for (let i = 0; i <= n; i += 1) {
    const u = i / n
    const off = Math.sin(wave + u * 3.2) * h * 0.12 * u
    top.push([x + ww * u, y + off])
    bot.push([x + ww * u, y + h + off])
  }
  ctx.beginPath()
  top.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)))
  const tail = top[n] as [number, number]
  ctx.lineTo(tail[0] - ww * 0.12, tail[1] + h / 2)
  for (let i = n; i >= 0; i -= 1) {
    const p = bot[i] as [number, number]
    ctx.lineTo(p[0], p[1])
  }
  ctx.closePath()
  ctx.fillStyle = color
  ctx.fill()
  if (text && kk > 0.6) {
    const mid = top[5] as [number, number]
    const size = h * 0.62
    ctx.globalAlpha *= c01((kk - 0.6) / 0.4)
    ctx.font = fontCss('cond', size)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = textColor
    const tw = ctx.measureText(text).width
    const sx = Math.min(1, (ww * 0.74) / Math.max(1, tw))
    ctx.translate(x + ww * 0.44, mid[1] + h / 2)
    ctx.rotate(Math.sin(wave + 1.6) * 0.06)
    ctx.scale(sx * 0.9, 1)
    ctx.fillText(text, 0, 0)
  }
  ctx.restore()
}

/** 燕尾彩带横幅（中间放字），k 从中间展开 */
export function ribbon(e: Env3, b: Box, k: number, color: string, fold: string): void {
  const ctx = e.ctx
  const kk = cubicOut(k)
  if (kk <= 0) return
  const cx = b.x + b.w / 2
  const w = b.w * kk
  const tail = b.h * 0.7
  ctx.save()
  // 两边的尾巴
  ctx.fillStyle = fold
  for (const sgn of [-1, 1]) {
    const ex = cx + (sgn * w) / 2
    ctx.beginPath()
    ctx.moveTo(ex - sgn * tail * 0.2, b.y + b.h * 0.25)
    ctx.lineTo(ex + sgn * tail, b.y + b.h * 0.25)
    ctx.lineTo(ex + sgn * tail * 0.6, b.y + b.h * 0.75)
    ctx.lineTo(ex + sgn * tail, b.y + b.h * 1.25)
    ctx.lineTo(ex - sgn * tail * 0.2, b.y + b.h * 1.25)
    ctx.closePath()
    ctx.fill()
  }
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.rect(cx - w / 2, b.y, w, b.h)
  ctx.fill()
  ctx.restore()
}

/** 速度线（从 box 的一侧往外拖） */
export function speedLines(e: Env3, b: Box, dir: 1 | -1, k: number, color: string, n = 4): void {
  const ctx = e.ctx
  if (k <= 0 || k >= 1) return
  ctx.save()
  ctx.strokeStyle = color
  ctx.lineCap = 'round'
  ctx.lineWidth = Math.max(2, e.S * 0.006)
  const fade = Math.sin(k * Math.PI)
  for (let i = 0; i < n; i += 1) {
    const y = b.y + b.h * (0.2 + (0.6 * i) / Math.max(1, n - 1))
    const len = b.w * (0.25 + hash(i * 3.7) * 0.25) * fade
    const x0 = dir > 0 ? b.x - e.S * 0.02 : b.x + b.w + e.S * 0.02
    ctx.globalAlpha = fade
    ctx.beginPath()
    ctx.moveTo(x0, y)
    ctx.lineTo(x0 - dir * len, y)
    ctx.stroke()
  }
  ctx.restore()
}

/** 箭头（手绘弧线 + 箭头尖，按 k 画出来） */
export function arrow(e: Env3, x0: number, y0: number, x1: number, y1: number, bend: number, k: number, color: string, lw: number): void {
  const ctx = e.ctx
  const mx = (x0 + x1) / 2 - (y1 - y0) * bend
  const my = (y0 + y1) / 2 + (x1 - x0) * bend
  const pts: Array<[number, number]> = []
  for (let i = 0; i <= 20; i += 1) {
    const u = i / 20
    pts.push([(1 - u) * (1 - u) * x0 + 2 * (1 - u) * u * mx + u * u * x1 + jit(e, i) * lw * 0.15, (1 - u) * (1 - u) * y0 + 2 * (1 - u) * u * my + u * u * y1])
  }
  ctx.save()
  ctx.strokeStyle = color
  ctx.lineWidth = lw
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  strokePart(ctx, pts, k)
  if (k > 0.85) {
    const a = Math.atan2(y1 - my, x1 - mx)
    const h = lw * 3.2 * backOut((k - 0.85) / 0.15)
    ctx.beginPath()
    ctx.moveTo(x1 - Math.cos(a - 0.5) * h, y1 - Math.sin(a - 0.5) * h)
    ctx.lineTo(x1, y1)
    ctx.lineTo(x1 - Math.cos(a + 0.5) * h, y1 - Math.sin(a + 0.5) * h)
    ctx.stroke()
  }
  ctx.restore()
}

/** 手绘圈（绕一圈多一点，按 k 画） */
export function scribbleRing(e: Env3, b: Box, k: number, color: string, lw: number): void {
  const pts: Array<[number, number]> = []
  const cx = b.x + b.w / 2
  const cy = b.y + b.h / 2
  for (let i = 0; i <= 40; i += 1) {
    const a = -2.2 + (i / 40) * Math.PI * 2.25
    const r = 1 + 0.05 * Math.sin(i * 0.9) + jit(e, i) * 0.012
    pts.push([cx + Math.cos(a) * (b.w / 2) * r, cy + Math.sin(a) * (b.h / 2) * r * (1 + i * 0.002)])
  }
  const ctx = e.ctx
  ctx.save()
  ctx.strokeStyle = color
  ctx.lineWidth = lw
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  strokePart(ctx, pts, k)
  ctx.restore()
}

export function checkMark(e: Env3, x: number, y: number, s: number, k: number, color: string, lw: number): void {
  const ctx = e.ctx
  ctx.save()
  ctx.strokeStyle = color
  ctx.lineWidth = lw
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  strokePart(
    ctx,
    [
      [x - s * 0.42, y],
      [x - s * 0.1, y + s * 0.32],
      [x + s * 0.48, y - s * 0.38]
    ],
    k
  )
  ctx.restore()
}

/** 一块网点（渐变：dir 方向越往后点越小），用来做参考图那种网点阴影 */
export function halftoneBox(e: Env3, b: Box, color: string, cell: number, dir: 'x' | 'y' | 'r' | 'none' = 'none', k = 1): void {
  const ctx = e.ctx
  const c = Math.max(3, cell)
  ctx.save()
  ctx.fillStyle = color
  const cx = b.x + b.w / 2
  const cy = b.y + b.h / 2
  const maxR = Math.hypot(b.w, b.h) / 2
  for (let y = b.y + c / 2, row = 0; y < b.y + b.h; y += c * 0.87, row += 1) {
    for (let x = b.x + c / 2 + (row % 2 ? c / 2 : 0); x < b.x + b.w; x += c) {
      let f = 1
      if (dir === 'x') f = 1 - (x - b.x) / b.w
      else if (dir === 'y') f = 1 - (y - b.y) / b.h
      else if (dir === 'r') f = 1 - Math.hypot(x - cx, y - cy) / maxR
      const r = c * 0.42 * c01(f) * k
      if (r < 0.4) continue
      ctx.beginPath()
      ctx.arc(x, y, r, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  ctx.restore()
}

// ── 纸纹 ─────────────────────────────────────────────────────────────

let paperTile: HTMLCanvasElement | null = null
function paperTex(): HTMLCanvasElement | null {
  if (paperTile) return paperTile
  const cv = mkCanvas(320, 320)
  const g = cv?.getContext('2d')
  if (!cv || !g) return null
  const img = g.createImageData(320, 320)
  for (let i = 0; i < img.data.length; i += 4) {
    const n = hash(i * 0.173) - 0.5
    const v = 128 + n * 46
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v
    img.data[i + 3] = 255
  }
  g.putImageData(img, 0, 0)
  // 几根纸纤维
  g.strokeStyle = 'rgba(90,70,40,0.25)'
  g.lineWidth = 0.8
  for (let k = 0; k < 40; k += 1) {
    const x = hash(k * 1.7) * 320
    const y = hash(k * 2.9) * 320
    const a = hash(k * 4.1) * Math.PI
    g.beginPath()
    g.moveTo(x, y)
    g.quadraticCurveTo(x + Math.cos(a) * 8, y + Math.sin(a) * 8 + 3, x + Math.cos(a) * 16, y + Math.sin(a) * 16)
    g.stroke()
  }
  paperTile = cv
  return cv
}

/** 铺一张纸（纸色 + 纸纹） */
export function paper(e: Env3, b: Box = { x: 0, y: 0, w: e.W, h: e.H }, color = e.pal.paper, tex = 0.5): void {
  const ctx = e.ctx
  ctx.save()
  ctx.fillStyle = color
  ctx.fillRect(b.x, b.y, b.w, b.h)
  const t = paperTex()
  if (t && tex > 0) {
    const p = ctx.createPattern(t, 'repeat')
    if (p) {
      ctx.globalCompositeOperation = 'soft-light'
      ctx.globalAlpha = 0.55 * tex
      ctx.fillStyle = p
      ctx.fillRect(b.x, b.y, b.w, b.h)
    }
  }
  ctx.restore()
}

/** 印刷颗粒：整屏压一层细噪点（multiply，很淡） */
export function printGrain(e: Env3, a = 0.12): void {
  const t = paperTex()
  if (!t || a <= 0) return
  const ctx = e.ctx
  const p = ctx.createPattern(t, 'repeat')
  if (!p) return
  ctx.save()
  ctx.globalCompositeOperation = 'overlay'
  ctx.globalAlpha = a
  ctx.translate((e.seed * 37) % 320, (e.seed * 53) % 320)
  ctx.fillStyle = p
  ctx.fillRect(-320, -320, e.W + 640, e.H + 640)
  ctx.restore()
}

// ── 素材卡 ───────────────────────────────────────────────────────────

export type Shape = 'rect' | 'round' | 'circle' | 'arch' | 'star' | 'blob' | 'heart' | 'ticket' | 'stamp' | 'hex' | 'tv' | 'oval' | 'burst' | 'cloud' | 'tilt'

/** 素材比例装进 zone（contain），maxFill 最多占 zone 多少 */
export function fitPict(p: Pict | null, zone: Box, maxFill = 1, aspect?: number): Box {
  const ar = aspect ?? (p ? p.iw / Math.max(1, p.ih) : 4 / 3)
  let w = zone.w * maxFill
  let h = w / ar
  if (h > zone.h * maxFill) {
    h = zone.h * maxFill
    w = h * ar
  }
  return { x: zone.x + (zone.w - w) / 2, y: zone.y + (zone.h - h) / 2, w, h }
}

export function coverInto(ctx: Ctx, p: Pict, b: Box, z = 1, cx = 0.5, cy = 0.5): void {
  const s = Math.max(b.w / Math.max(1, p.iw), b.h / Math.max(1, p.ih)) * z
  const w = p.iw * s
  const h = p.ih * s
  ctx.drawImage(p.img, b.x + (b.w - w) * cx, b.y + (b.h - h) * cy, w, h)
}

/** 形状的路径（以 b 为外框） */
export function shapePath(e: Env3, shape: Shape, b: Box): void {
  const ctx = e.ctx
  const cx = b.x + b.w / 2
  const cy = b.y + b.h / 2
  const m = Math.min(b.w, b.h)
  switch (shape) {
    case 'rect':
      ctx.beginPath()
      ctx.rect(b.x, b.y, b.w, b.h)
      return
    case 'round':
    case 'tilt':
      wobRect(e, b, m * 0.08, 0.0015, 11)
      return
    case 'circle':
      wobCircle(e, cx, cy, m / 2, 0.006, 21)
      return
    case 'oval':
      ctx.beginPath()
      ctx.ellipse(cx, cy, b.w / 2, b.h / 2, 0, 0, Math.PI * 2)
      return
    case 'arch':
      ctx.beginPath()
      ctx.moveTo(b.x, b.y + b.h)
      ctx.lineTo(b.x, b.y + b.w / 2)
      ctx.arc(cx, b.y + b.w / 2, b.w / 2, Math.PI, 0)
      ctx.lineTo(b.x + b.w, b.y + b.h)
      ctx.closePath()
      return
    case 'star':
      starPath(ctx, cx, cy + m * 0.04, m * 0.56, 5, 0.55)
      return
    case 'burst':
      burstPath(e, cx, cy, m * 0.52, 16, 0.84, 0, 33)
      return
    case 'blob': {
      ctx.beginPath()
      const n = 8
      for (let i = 0; i <= n; i += 1) {
        const a = (i / n) * Math.PI * 2
        const r = 0.46 + 0.05 * Math.sin(i * 2.3 + 1) + jit(e, i + 60) * 0.006
        const px = cx + Math.cos(a) * b.w * r
        const py = cy + Math.sin(a) * b.h * r
        if (i === 0) ctx.moveTo(px, py)
        else {
          const a0 = ((i - 0.5) / n) * Math.PI * 2
          ctx.quadraticCurveTo(cx + Math.cos(a0) * b.w * 0.55, cy + Math.sin(a0) * b.h * 0.55, px, py)
        }
      }
      ctx.closePath()
      return
    }
    case 'heart':
      heartPath(ctx, cx, cy + m * 0.12, m * 0.62)
      return
    case 'cloud':
      cloudPath(ctx, cx, cy, b.w, b.h * 0.8)
      return
    case 'ticket': {
      const r = m * 0.09
      ctx.beginPath()
      ctx.moveTo(b.x, b.y)
      ctx.lineTo(b.x + b.w, b.y)
      ctx.lineTo(b.x + b.w, cy - r)
      ctx.arc(b.x + b.w, cy, r, -Math.PI / 2, Math.PI / 2, true)
      ctx.lineTo(b.x + b.w, b.y + b.h)
      ctx.lineTo(b.x, b.y + b.h)
      ctx.lineTo(b.x, cy + r)
      ctx.arc(b.x, cy, r, Math.PI / 2, -Math.PI / 2, true)
      ctx.closePath()
      return
    }
    case 'stamp': {
      // 邮票齿边
      const r = m * 0.03
      ctx.beginPath()
      const nx = Math.max(4, Math.round(b.w / (r * 3)))
      const ny = Math.max(4, Math.round(b.h / (r * 3)))
      ctx.moveTo(b.x, b.y)
      for (let i = 0; i < nx; i += 1) ctx.arc(b.x + ((i + 0.5) * b.w) / nx, b.y, r, Math.PI, 0, true)
      for (let i = 0; i < ny; i += 1) ctx.arc(b.x + b.w, b.y + ((i + 0.5) * b.h) / ny, r, -Math.PI / 2, Math.PI / 2, true)
      for (let i = nx - 1; i >= 0; i -= 1) ctx.arc(b.x + ((i + 0.5) * b.w) / nx, b.y + b.h, r, 0, Math.PI, true)
      for (let i = ny - 1; i >= 0; i -= 1) ctx.arc(b.x, b.y + ((i + 0.5) * b.h) / ny, r, Math.PI / 2, -Math.PI / 2, true)
      ctx.closePath()
      return
    }
    case 'hex': {
      ctx.beginPath()
      for (let i = 0; i < 6; i += 1) {
        const a = (i / 6) * Math.PI * 2 + Math.PI / 6
        const px = cx + Math.cos(a) * b.w * 0.5
        const py = cy + Math.sin(a) * b.h * 0.5
        if (i === 0) ctx.moveTo(px, py)
        else ctx.lineTo(px, py)
      }
      ctx.closePath()
      return
    }
    case 'tv':
      rrPath(ctx, b, m * 0.2)
      return
  }
}

/**
 * 素材卡：形状里 cover 铺素材 + 副色边 + 硬投影（主色网点 / 实色）。
 * z 素材在框里的放大（慢推），frame 'line' 细边 / 'paper' 纸边（宝丽来那种白边） / 'none'
 */
export function matCard(
  e: Env3,
  p: Pict | null,
  b: Box,
  o: { shape?: Shape; z?: number; frame?: 'line' | 'paper' | 'none'; shadow?: 'solid' | 'dots' | 'none'; edge?: string; shadowColor?: string; lw?: number; sd?: number }
): void {
  const ctx = e.ctx
  const shape = o.shape ?? 'round'
  const edge = o.edge ?? e.pal.b
  const sd = (o.sd ?? 0.016) * e.S
  if (b.w < 2 || b.h < 2) return
  const pad = o.frame === 'paper' ? Math.min(b.w, b.h) * 0.05 : 0
  const outer: Box = { x: b.x - pad, y: b.y - pad, w: b.w + pad * 2, h: b.h + pad * 2 }
  // 投影
  if ((o.shadow ?? 'solid') !== 'none') {
    ctx.save()
    ctx.translate(sd, sd * 1.15)
    shapePath(e, shape, outer)
    if (o.shadow === 'dots') {
      const pat = dotPattern(ctx, o.shadowColor ?? e.pal.a, e.S * 0.011, 0.36)
      ctx.fillStyle = pat ?? (o.shadowColor ?? e.pal.a)
    } else ctx.fillStyle = o.shadowColor ?? e.pal.a
    ctx.fill()
    ctx.restore()
  }
  if (pad) {
    shapePath(e, shape, outer)
    ctx.fillStyle = '#fffdf7'
    ctx.fill()
  }
  ctx.save()
  shapePath(e, shape, b)
  ctx.clip()
  if (p) coverInto(ctx, p, b, o.z ?? 1)
  else {
    ctx.fillStyle = e.pal.soft
    ctx.fillRect(b.x, b.y, b.w, b.h)
  }
  ctx.restore()
  if ((o.frame ?? 'line') !== 'none') {
    shapePath(e, shape, pad ? outer : b)
    ctx.strokeStyle = edge
    ctx.lineWidth = (o.lw ?? 0.006) * e.S
    ctx.lineJoin = 'round'
    ctx.stroke()
  }
}

// ── 字幕拆句 ─────────────────────────────────────────────────────────

const BEFORE = new Set(Array.from('只就都也还才是要在和跟把被让给对但而所因如可不没很最更再又这那今明昨每从到用'))
const AFTER = new Set(Array.from('的了吧呢啊吗呀着过，。！？、；：,.!?;:'))
const PUNCT = /[，。！？、；：,.!?;:…—~～"“”'‘’（）()《》]/
/** 常见的两字词：拆句时不从中间切开（没有分词，靠这张小表兜住最常见的） */
const NOSPLIT = new Set(
  (
    '第一 第二 第三 第四 第五 一个 一种 一下 一点 一句 一样 一定 一起 一直 记住 知道 觉得 因为 所以 但是 可以 什么 怎么 为什么 这个 那个 这样 那样 这支 这款 ' +
    '我们 你们 他们 大家 今天 明天 昨天 现在 时候 其实 真的 应该 需要 已经 还是 或者 如果 就是 不是 没有 不要 一般 特别 非常 比较 比如 例如 然后 最后 首先 ' +
    '肤色 场合 质地 颜色 皮肤 口红 选择 喜欢 推荐 好看 适合 效果 东西 问题 方法 时间 视频 关注 下期 嘴唇 显白 哑光 水光 豆沙 砖红 简单 容易 重要 注意 问题'
  )
    .split(/\s+/)
    .filter((w) => w.length === 2)
)

/** 句子切成 token（英文单词 / 数字连着算一个） */
function tokens(text: string): string[] {
  return text.match(/[A-Za-z0-9%.+\-']+|\s+|./gu) ?? []
}

/** 去掉首尾标点（句末的逗号句号不好看） */
export function cleanCap(text: string): string {
  return text.replace(/^[\s，。！？、；：,.!?;:…]+|[\s，。、；：,.;:…]+$/g, '').trim()
}

/** 一句话拆成 n 段（按标点、按常见虚词前后找断点，尽量等长） */
export function chunksOf(text0: string, n: number): string[] {
  const text = cleanCap(text0)
  const tk = tokens(text)
  if (n <= 1 || tk.length < 2) return [text]
  const lens = tk.map((x) => Array.from(x).length)
  const total = lens.reduce((a, b) => a + b, 0)
  const cuts: number[] = []
  let from = 0
  for (let part = 1; part < n; part += 1) {
    const ideal = (total * part) / n
    let best = -1
    let bestScore = Infinity
    let acc = 0
    for (let i = 0; i < tk.length - 1; i += 1) {
      acc += lens[i] ?? 0
      if (i < from) continue
      const cur = tk[i] as string
      const next = tk[i + 1] as string
      let score = Math.abs(acc - ideal)
      if (PUNCT.test(cur)) score -= 2.2
      else if (AFTER.has(cur)) score -= 0.9
      if (BEFORE.has(Array.from(next)[0] ?? '')) score -= 1.1
      // 切口两边能拼成常见词（记|住、肤|色、第|一）：别从这里切
      const pair = (Array.from(cur).pop() ?? '') + (Array.from(next)[0] ?? '')
      if (NOSPLIT.has(pair)) score += 3
      // 「第」后面总跟着数字，切在「第」前面最自然
      if ((Array.from(next)[0] ?? '') === '第') score -= 1.4
      if (score < bestScore) {
        bestScore = score
        best = i
      }
    }
    if (best < 0) break
    cuts.push(best)
    from = best + 1
  }
  const out: string[] = []
  let start = 0
  for (const c of [...cuts, tk.length - 1]) {
    out.push(cleanCap(tk.slice(start, c + 1).join('')))
    start = c + 1
  }
  return out.filter(Boolean)
}

/** 按字数自动拆：≤5 字一段，≤11 字两段，再长三段 */
export function autoChunks(text: string, max = 3): string[] {
  const n = Array.from(cleanCap(text)).length
  return chunksOf(text, Math.min(max, n <= 5 ? 1 : n <= 11 ? 2 : 3))
}

/** 重点段：带数字的那段，没有就最后一段（最后一段往往是落点） */
export function hotIndex(chunks: string[], prefer: 'last' | 'first' | 'long' = 'last'): number {
  const d = chunks.findIndex((c) => /\d|[一二三四五六七八九十百千万亿两]+[个次倍成点种招步]/.test(c))
  if (d >= 0) return d
  if (prefer === 'first') return 0
  if (prefer === 'long') {
    let bi = 0
    chunks.forEach((c, i) => {
      if (Array.from(c).length > Array.from(chunks[bi] ?? '').length) bi = i
    })
    return bi
  }
  return Math.max(0, chunks.length - 1)
}

/** 并列词：「A、B、C」「A,B,C」「A+B+C」「A 和 B」都认 */
export function itemsOf(raw: string): string[] {
  return raw
    .split(/[、,，+＋;；]|\s{2,}/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 6)
}

/** 读的进度：字幕出现 t 秒、共 d 秒，按 85% 时长读完 */
export const readOf = (t: number, d: number): number => c01(t / Math.max(0.3, d * 0.85))

/** 文字一行塞进 b（单行，按宽 / 高取字号），画在中心 */
export function fitLine(e: Env3, text: string, b: Box, font: FontKey, style: TStyle, cap = 1, fx?: (g: Glyph, l: LaidLine) => GFx | null, align: 'left' | 'center' | 'right' = 'center'): Laid {
  const laid = typeset(e.ctx, b, [{ text, font, style }], { cap: b.h * cap, align })
  paintLaid(e, laid, fx)
  return laid
}
