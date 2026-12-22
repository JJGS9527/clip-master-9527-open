/**
 * 律动图文 风格5「白卡讲解」的基础零件：配色、清单条目、纸面底（12 种）、✓ / ✗ / 编号圆标、栏目小字。
 * 标签条 / 人名条 / 字幕 / 免责条在 fxWcardTags.ts；贴纸图标在 fxWcardMarks.ts；卡片部件在 fxWcardParts*.ts，卡片表在 fxWcardCards.ts。
 */
import { WCARD_ACCENTS, WCARD_PAPERS } from '@kb/project-schema'
import { clamp01, drawLine, easeInOut, fillRR, font, hash, lineWidth, mix, type Fam } from './fxCleanKit'
import { easeOutBack } from './fxWgKit'

export type Ctx = CanvasRenderingContext2D
export type WcardMark = 'ok' | 'no' | 'num' | ''
export type WcardItem = { text: string; mark: WcardMark; at?: number }
export type WcardTheme = {
  accent: string
  accentSoft: string
  accentPale: string
  no: string
  gold: string
  paper: string
  paper2: string
  pattern: string
  dark: boolean
  /** 白卡里的字 */
  ink: string
  mute: string
  card: string
  /** 直接写在纸面上的字（深色纸面时是浅色） */
  paperInk: string
  paperMute: string
}

const TAU = Math.PI * 2
export const WCARD_ACCENT_OPTIONS: Array<[string, string]> = WCARD_ACCENTS.map(([id, name]): [string, string] => [id, name])
export const WCARD_PAPER_OPTIONS: Array<[string, string]> = WCARD_PAPERS.map(([id, name]): [string, string] => [id, name])

export function wcardTheme(accent = 'green', paper = 'warm'): WcardTheme {
  const a = WCARD_ACCENTS.find(([id]) => id === accent)?.[2] ?? WCARD_ACCENTS[0][2]
  const p = WCARD_PAPERS.find(([id]) => id === paper) ?? WCARD_PAPERS[0]
  const dark = p[5]
  return {
    accent: a,
    accentSoft: mix(a, '#ffffff', 0.5),
    accentPale: mix(a, '#ffffff', 0.85),
    no: '#e5484d',
    gold: '#e8a21c',
    paper: p[2],
    paper2: p[3],
    pattern: p[4],
    dark,
    ink: '#17191d',
    mute: '#77716a',
    card: '#ffffff',
    paperInk: dark ? '#f2f0ea' : '#17191d',
    paperMute: dark ? '#a9a69f' : '#77716a'
  }
}

/** 贴纸换主色：强调色 / 红 / 金 / 字色都换成这一个颜色（贴纸只有一个主色） */
export function wcardTint(col: string): WcardTheme {
  const th = wcardTheme()
  return { ...th, accent: col, accentSoft: mix(col, '#ffffff', 0.5), accentPale: mix(col, '#ffffff', 0.85), no: col, gold: col, ink: col }
}

/** 一条清单：「✓ 文字」「✗ 文字」「+ 文字」「- 文字」开头标对错，其余不标 */
export function wcardItem(raw: string): WcardItem {
  const s = raw.trim()
  const ok = /^(?:[✓✔✅☑]\s*|\+\s+|(?:ok|对)[:：]\s*)/i.exec(s)
  if (ok) return { text: s.slice(ok[0].length).trim(), mark: 'ok' }
  const no = /^(?:[✗✘×❌]\s*|-\s+|(?:no|错)[:：]\s*)/i.exec(s)
  if (no) return { text: s.slice(no[0].length).trim(), mark: 'no' }
  return { text: s, mark: '' }
}
export const wcardItems = (raw: string | readonly string[]): WcardItem[] =>
  (typeof raw === 'string' ? raw.split(/[;；\n]/) : raw)
    .map((x) => x.trim())
    .filter(Boolean)
    .slice(0, 8)
    .map(wcardItem)

/** 纸面：两色渐变 + 纹样（格子 / 点阵 / 横线 / 颗粒 / 柔光）+ 一团缓慢漂移的柔光（停着也在动，但很轻） */
export function drawWcardPaper(c: Ctx, W: number, H: number, th: WcardTheme, t: number, drift = true): void {
  if (!drift) t = 0
  const S = Math.min(W, H)
  const g = c.createLinearGradient(0, 0, 0, H)
  g.addColorStop(0, th.paper)
  g.addColorStop(1, th.paper2)
  c.fillStyle = g
  c.fillRect(0, 0, W, H)
  const lineCol = th.dark ? 'rgba(255,255,255,0.06)' : 'rgba(60,50,40,0.07)'
  c.save()
  if (th.pattern === 'grid' || th.pattern === 'line') {
    const step = S * 0.045
    c.fillStyle = lineCol
    for (let y = step; y < H; y += step) c.fillRect(0, y, W, Math.max(1, S * 0.0012))
    if (th.pattern === 'grid') for (let x = step; x < W; x += step) c.fillRect(x, 0, Math.max(1, S * 0.0012), H)
  } else if (th.pattern === 'dot') {
    const step = S * 0.04,
      r = Math.max(0.8, S * 0.0022)
    c.fillStyle = th.dark ? 'rgba(255,255,255,0.1)' : 'rgba(60,50,40,0.13)'
    for (let y = step / 2; y < H; y += step)
      for (let x = step / 2; x < W; x += step) {
        c.beginPath()
        c.arc(x, y, r, 0, TAU)
        c.fill()
      }
  } else if (th.pattern === 'grain') {
    for (let i = 0; i < 900; i++) {
      c.fillStyle = hash(i * 3.1) > 0.5 ? 'rgba(255,255,255,0.18)' : 'rgba(70,55,40,0.07)'
      c.fillRect(hash(i * 7.3) * W, hash(i * 1.7 + 4) * H, S * 0.003, S * 0.003)
    }
  } else if (th.pattern === 'glow') {
    for (const [fx, fy, col, sp] of [
      [0.2, 0.25, mix(th.accent, '#ffffff', 0.72), 0.21],
      [0.85, 0.75, mix(th.accent, '#ffd9c2', 0.6), 0.17]
    ] as const) {
      const x = W * (fx + 0.06 * Math.sin(t * sp * 2)),
        y = H * (fy + 0.05 * Math.cos(t * sp * 3))
      const rg = c.createRadialGradient(x, y, 0, x, y, S * 0.8)
      rg.addColorStop(0, col + 'aa')
      rg.addColorStop(1, col + '00')
      c.fillStyle = rg
      c.fillRect(0, 0, W, H)
    }
  }
  c.restore()
  const px = W * (0.32 + 0.22 * Math.sin(t * 0.31)),
    py = H * (0.26 + 0.1 * Math.cos(t * 0.23))
  const rg = c.createRadialGradient(px, py, 0, px, py, S * 0.95)
  rg.addColorStop(0, th.dark ? 'rgba(255,255,255,0.07)' : 'rgba(255,255,255,0.42)')
  rg.addColorStop(1, 'rgba(255,255,255,0)')
  c.fillStyle = rg
  c.fillRect(0, 0, W, H)
}

/** 圆形标：绿 ✓ / 红 ✗ / 编号；k 0..1 弹出；fill 可换底色（奖牌色等） */
export function wcardIcon(c: Ctx, mark: WcardMark, cx: number, cy: number, r: number, k: number, th: WcardTheme, n: number | string = 1, fill?: string): void {
  if (k <= 0.001 || r <= 0) return
  const s = easeOutBack(clamp01(k))
  c.save()
  c.translate(cx, cy)
  c.scale(s, s)
  c.fillStyle = fill ?? (mark === 'no' ? th.no : th.accent)
  c.beginPath()
  c.arc(0, 0, r, 0, TAU)
  c.fill()
  c.strokeStyle = '#ffffff'
  c.fillStyle = '#ffffff'
  c.lineWidth = r * 0.24
  c.lineCap = 'round'
  c.lineJoin = 'round'
  c.beginPath()
  if (mark === 'no') {
    const d = r * 0.34
    c.moveTo(-d, -d)
    c.lineTo(d, d)
    c.moveTo(d, -d)
    c.lineTo(-d, d)
    c.stroke()
  } else if (mark === 'num') {
    const label = Array.from(String(n)).slice(0, 3).join('')
    const len = Array.from(label).length
    font(c, r * (len > 2 ? 0.7 : len > 1 ? 0.9 : 1.1), 800)
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText(label, 0, r * 0.06)
  } else {
    c.moveTo(-r * 0.42, r * 0.02)
    c.lineTo(-r * 0.13, r * 0.31)
    c.lineTo(r * 0.43, -r * 0.29)
    c.stroke()
  }
  c.restore()
}

/** 栏目小字：大写、灰色、字距放宽，下面一道细线；返回占的高度 */
export function wcardKicker(c: Ctx, text: string, x: number, y: number, maxW: number, size: number, color: string, a = 1, align: 'left' | 'center' = 'left', fam?: Fam): number {
  if (!text.trim()) return 0
  const raw = text.toUpperCase()
  const o = { size, weight: 800, color, spacing: 1.08, fam }
  const w0 = lineWidth(c, raw, o)
  const sz = w0 > maxW ? (size * maxW) / w0 : size
  const w = Math.min(maxW, w0)
  c.save()
  c.globalAlpha *= clamp01(a)
  drawLine(c, raw, align === 'center' ? x + maxW / 2 : x, y + sz * 0.6, align, { ...o, size: sz })
  const lx = align === 'center' ? x + (maxW - w) / 2 : x
  fillRR(c, { x: lx, y: y + sz * 1.42, w: w * easeInOut(clamp01(a * 1.4)), h: Math.max(1.5, sz * 0.09) }, 0, color)
  c.restore()
  return sz * 1.6
}
