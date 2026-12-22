/**
 * 讲解板（fx-er2-s3）的风格包和画法底座：干货风（studio）/ 白板风（board）的配色、字体、进场，
 * 条目解析，以及两套视觉共用的小件（荧光笔、划掉、打勾、计数、便签、手绘圈、印章…）。
 * 卡片在 fxBoardStudio.ts（干货风 28 种）和 fxBoardWhite.ts（白板风 13 种）。
 * 坐标：卡片都按「设计像素」画（竖屏 1080 宽的画布上的像素），外面已经 translate + scale 好了。
 */
import { effectFont } from './effectFonts'
import { fontString } from './fontKit'
import { clamp01, rgba } from './fxCleanKit'

export type C = CanvasRenderingContext2D

// ── 时间 ──
/** 先快后慢（≈ cubic-bezier(0.22, 1, 0.36, 1)） */
export const eOut = (p: number): number => 1 - (1 - clamp01(p)) ** 3.2
export const eInOut = (p: number): number => {
  const x = clamp01(p)
  return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2
}
/** 带一点回弹（便签贴上） */
export function eBack(p: number): number {
  const x = clamp01(p)
  const k = 1.56
  return 1 + (k + 1) * (x - 1) ** 3 + k * (x - 1) ** 2
}
export const ramp = (t: number, a: number, d: number, ease: (p: number) => number = eOut): number =>
  d <= 0 ? (t >= a ? 1 : 0) : ease((t - a) / d)
export const lerp = (a: number, b: number, p: number): number => a + (b - a) * p

// ── 随机（同一条视频固定，换 seed 就变） ──
export function rnd(key: string): number {
  let h = 2166136261
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  h ^= h >>> 13
  h = Math.imul(h, 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

// ── 字体 ──
const EFFECT = new Set(['heavy', 'douyin', 'marker', 'longcang', 'kuaile', 'anton', 'bebas', 'fraunces', 'unbounded', 'poppins'])
/** c.font：sans / serif 走字体系统，手写和展示字体走随包字体 */
export function setFace(c: C, family: string, size: number, weight = 600): void {
  if (EFFECT.has(family)) c.font = effectFont(family, size)
  else c.font = fontString({ family: family === 'elegant' ? 'serif' : family, size, weight })
}

// ── 条目 ──
export type BMark = '' | 'tick' | 'x' | 'circle' | 'hot' | 'erase'
export type BItem = {
  text: string
  sub: string
  value: string
  num?: number
  /** 「名称=数值=数值」拆开的格子（表格、对比用） */
  cells: string[]
  mark: BMark
  /** 我方发的（对话） */
  me: boolean
  /** 段内秒：出现、标记、撕走 */
  at?: number
  markAt?: number
  out?: number
}
const NUM = /[-−+]?\d[\d,，]*(?:\.\d+)?/
export function numOf(s: string): number | undefined {
  const m = NUM.exec(s)
  return m ? Number(m[0].replace(/[,，]/g, '').replace('−', '-')) : undefined
}
const MARK_HEAD: Array<[RegExp, BMark]> = [
  [/^[✓✔√]\s*/, 'tick'],
  [/^[×✕✗xX]\s+|^[×✕✗]\s*/, 'x'],
  [/^[○◯]\s*/, 'circle'],
  [/^[★☆]\s*/, 'hot'],
  [/^[~～]\s*/, 'erase']
]
const MARK_WORD: Record<string, BMark> = { tick: 'tick', ok: 'tick', check: 'tick', x: 'x', cross: 'x', no: 'x', circle: 'circle', ring: 'circle', hot: 'hot', erase: 'erase' }
const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)
const str = (v: unknown): string => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '')

export function parseItem(raw: unknown): BItem | null {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const o = raw as Record<string, unknown>
    const base = parseItem(str(o.text ?? o.t ?? o.label ?? o.name))
    if (!base) return null
    const value = str(o.value ?? o.v)
    const sub = str(o.sub ?? o.d ?? o.desc)
    const mark = MARK_WORD[str(o.mark)] ?? base.mark
    return {
      ...base,
      ...(value ? { value, num: numOf(value), cells: [base.text, value] } : {}),
      ...(sub ? { sub } : {}),
      mark,
      me: o.me === true || o.who === 'me' || base.me,
      at: num(o.at),
      markAt: num(o.markAt),
      out: num(o.out)
    }
  }
  let s = str(raw).trim()
  if (!s) return null
  let mark: BMark = ''
  for (const [re, m] of MARK_HEAD)
    if (re.test(s)) {
      mark = m
      s = s.replace(re, '')
      break
    }
  let me = false
  if (/^(我|me)\s*[：:]/i.test(s)) {
    me = true
    s = s.replace(/^(我|me)\s*[：:]\s*/i, '')
  }
  const [head = '', ...subs] = s.split(/[｜|]/)
  const cells = head.split('=').map((x) => x.trim())
  const value = cells.slice(1).join('=')
  return { text: cells[0] ?? '', sub: subs.join('｜').trim(), value, num: value ? numOf(value) : undefined, cells, mark, me }
}
export function parseItems(raw: unknown): BItem[] {
  const list = Array.isArray(raw) ? raw : str(raw).split(/[；;\n]/)
  return list.map(parseItem).filter((x): x is BItem => x !== null).slice(0, 16)
}

// ── 风格包 ──
type Accent = { a: string; deep: string; mono?: boolean }
const ACCENTS: Record<string, Accent> = {
  gold: { a: '#F2B705', deep: '#9A6F00' },
  jade: { a: '#2EC4A0', deep: '#137A62' },
  azure: { a: '#4C7DFF', deep: '#2447B8' },
  wine: { a: '#C8457E', deep: '#84204D' },
  coral: { a: '#FF7A3D', deep: '#B4471A' },
  silver: { a: '#C7CCD4', deep: '#4B525C', mono: true }
}
/** 旧编号（讲解板第一版） */
const ACCENT_ALIAS: Record<string, string> = { copper: 'gold', teal: 'jade', blue: 'azure', berry: 'wine', amber: 'coral', mono: 'silver' }
const BASES: Record<string, { bg: string; text: string; muted: string; dark: boolean }> = {
  carbon: { bg: '#1F2329', text: '#FFFFFF', muted: '#A0A6AF', dark: true },
  ocean: { bg: '#16203A', text: '#FFFFFF', muted: '#97A3BC', dark: true },
  pine: { bg: '#13282A', text: '#FFFFFF', muted: '#93AAA6', dark: true },
  ivory: { bg: '#EEE8DC', text: '#1E2228', muted: '#6E7178', dark: false }
}
export const STUDIO_INK = '#191C22'
export const STUDIO_PAPER = '#FBFBF8'

export type Studio = {
  kind: 'studio'
  base: string
  baseText: string
  baseMuted: string
  dark: boolean
  accent: string
  deep: string
  mono: boolean
  hl: string
  hlSoft: string
  warn: string
  warnSoft: string
  finish: string
  light: boolean
  cardBg: string
  cardRadius: number
  cardBorder: { w: number; color: string } | null
  cardShadow: { blur: number; dy: number; a: number } | null
  bar: boolean
  cardText: string
  cardMuted: string
  cardAc: string
  cardLine: string
  cardChip: string
  titleFont: string
  titleWeight: number
  elegant: boolean
  numFont: string
  numScale: number
  motion: string
  sub: string
  tag: string
  column: string
}

export type StudioLook = { surface?: string; accent?: string; finish?: string; titleFont?: string; numberFont?: string; entrance?: string; subStyle?: string; tag?: string; column?: string }

const NUM_FACE: Record<string, [string, number]> = { barlow: ['sans', 1], oswald: ['anton', 1], bebas: ['bebas', 1.12], serif: ['fraunces', 0.92] }

export function studioTheme(look: StudioLook): Studio {
  const ac = ACCENTS[ACCENT_ALIAS[look.accent ?? ''] ?? look.accent ?? ''] ?? ACCENTS.gold!
  const b = BASES[look.surface ?? ''] ?? BASES.carbon!
  const finish = ['paper', 'glass', 'line', 'slab'].includes(look.finish ?? '') ? look.finish! : 'paper'
  const light = finish === 'paper' || finish === 'slab' || !b.dark
  const wine = look.accent === 'wine' || look.accent === 'berry'
  const [numFont, numScale] = NUM_FACE[look.numberFont ?? ''] ?? (look.numberFont === 'anton' ? NUM_FACE.oswald! : NUM_FACE.barlow!)
  const titleFont = look.titleFont === 'serif' || look.titleFont === 'elegant' ? look.titleFont : 'sans'
  const rgbOf = (hex: string): string => {
    const n = parseInt(hex.slice(1), 16)
    return `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`
  }
  const th: Studio = {
    kind: 'studio',
    base: b.bg,
    baseText: b.text,
    baseMuted: b.muted,
    dark: b.dark,
    accent: ac.a,
    deep: ac.deep,
    mono: Boolean(ac.mono),
    hl: rgba(ac.a, 0.6),
    hlSoft: rgba(ac.a, 0.22),
    warn: wine ? '#C9761A' : '#D8574B',
    warnSoft: wine ? '#F0AE5A' : '#F2958A',
    finish,
    light,
    cardBg: STUDIO_PAPER,
    cardRadius: 10,
    cardBorder: { w: 1, color: 'rgba(18,22,28,0.55)' },
    cardShadow: { blur: 8, dy: 3, a: 0.3 },
    bar: false,
    cardText: light ? STUDIO_INK : '#FFFFFF',
    cardMuted: light ? '#8A8F98' : '#B7BCC4',
    cardAc: light ? ac.deep : ac.a,
    cardLine: light ? 'rgba(18,22,28,0.10)' : 'rgba(255,255,255,0.14)',
    cardChip: light ? '#E4DED2' : 'rgba(255,255,255,0.10)',
    titleFont,
    titleWeight: titleFont === 'elegant' ? 500 : 800,
    elegant: titleFont === 'elegant',
    numFont,
    numScale,
    motion: ['rise', 'mask', 'slide', 'scale', 'wipe'].includes(look.entrance ?? '') ? look.entrance! : 'rise',
    sub: ['shadow', 'bar', 'outline', 'lowkey'].includes(look.subStyle ?? '') ? look.subStyle! : 'shadow',
    tag: ['bar', 'chip', 'line', 'none'].includes(look.tag ?? '') ? look.tag! : 'bar',
    column: look.column ?? ''
  }
  if (ac.mono && light) {
    th.hl = rgba(ac.deep, 0.32)
    th.hlSoft = rgba(ac.deep, 0.14)
  }
  // 外框：paper 白卡 + 深色页眉条；glass 磨砂半透 + 顶线 + L 角标；line 只描边 + L 角标；slab 直角白卡 + 底边厚条（画法在 fxBoardDraw.ts 的 studioShell）
  if (finish === 'slab') Object.assign(th, { cardBg: '#FFFFFF', cardRadius: 4, bar: true })
  else if (finish === 'glass')
    Object.assign(th, {
      cardBg: `rgba(${rgbOf(b.bg)},0.82)`,
      cardBorder: { w: 1, color: b.dark ? 'rgba(255,255,255,0.16)' : 'rgba(18,22,28,0.14)' }
    })
  else if (finish === 'line') Object.assign(th, { cardBg: `rgba(${rgbOf(b.bg)},0.4)`, cardBorder: { w: 1.5, color: ac.a }, cardShadow: null })
  return th
}

type Palette = { paper: string; ink: string; blue: string; red: string; green: string; muted: string; hl: string; notes: [string, string, string, string] }
const PALETTES: Record<string, Palette> = {
  classic: { paper: '#FBFAF6', ink: '#1F2430', blue: '#2B59C3', red: '#E4572E', green: '#2A9D6F', muted: '#8B909A', hl: 'rgba(255,209,0,0.5)', notes: ['#FFE173', '#B8E1F2', '#C9F0D0', '#FFD1B8'] },
  macaron: { paper: '#FFF8F0', ink: '#3B2F4A', blue: '#5B7CFA', red: '#FF5C8A', green: '#3DBE8B', muted: '#A497AE', hl: 'rgba(255,160,200,0.55)', notes: ['#E7D9FF', '#FFE0B5', '#C5F2F0', '#FFC7C7'] },
  retro: { paper: '#EFE6D2', ink: '#2B2620', blue: '#3A6073', red: '#B5483A', green: '#6B7F3A', muted: '#8A7F6E', hl: 'rgba(230,160,40,0.45)', notes: ['#E9C77B', '#B9CFC7', '#D8D2A0', '#E3A58F'] },
  contrast: { paper: '#FFFFFF', ink: '#0E0E10', blue: '#1F4BFF', red: '#FF3B30', green: '#00B86B', muted: '#6F6F75', hl: 'rgba(0,255,170,0.45)', notes: ['#D4FF3A', '#6FE7FF', '#FF9DE2', '#FFB23E'] },
  morandi: { paper: '#F1EEE9', ink: '#403C38', blue: '#6F8597', red: '#A9746E', green: '#7E9180', muted: '#9A948C', hl: 'rgba(200,180,150,0.5)', notes: ['#CFC6D6', '#B9C4B0', '#E2D6C2', '#C4CDD8'] },
  mono: { paper: '#FAFAFA', ink: '#1A1A1A', blue: '#1A1A1A', red: '#1A1A1A', green: '#1A1A1A', muted: '#8A8A8A', hl: 'rgba(26,26,26,0.12)', notes: ['#FFFFFF', '#FFFFFF', '#F4F4F4', '#F4F4F4'] }
}
const PAPER_TINT: Record<string, string> = { kraft: '#CDAA7D', cork: '#B98650' }

export type White = Palette & {
  kind: 'board'
  surface: string
  palette: string
  grid: string
  margin: string
  titleFont: string
  handFont: string
  frame: string
  note: string
  motion: string
  tilt: number
  seed: string
  /** 牛皮纸 / 软木板上直接写的手写字加一圈浅色描边 */
  halo: boolean
}
export type WhiteLook = { surface?: string; palette?: string; titleFont?: string; handFont?: string; frame?: string; note?: string; entrance?: string; tilt?: number; seed?: string }

export function whiteTheme(look: WhiteLook): White {
  const pal = PALETTES[look.palette ?? ''] ?? PALETTES.classic!
  const surface = ['grid', 'ruled', 'dot', 'kraft', 'cork', 'blank'].includes(look.surface ?? '') ? look.surface! : 'grid'
  return {
    ...pal,
    kind: 'board',
    paper: PAPER_TINT[surface] ?? pal.paper,
    surface,
    palette: PALETTES[look.palette ?? ''] ? look.palette! : 'classic',
    grid: 'rgba(90,110,140,0.13)',
    margin: look.palette === 'mono' ? 'rgba(26,26,26,0.16)' : 'rgba(226,72,61,0.35)',
    titleFont: ['marker', 'kuaile', 'douyin'].includes(look.titleFont ?? '') ? look.titleFont! : 'marker',
    handFont: ['longcang', 'mashan', 'xingshu', 'kuaile'].includes(look.handFont ?? '') ? look.handFont! : 'longcang',
    frame: ['tape', 'clip', 'photo', 'drawn', 'plain'].includes(look.frame ?? '') ? look.frame! : 'tape',
    note: ['tape', 'sticky', 'pin', 'masking', 'torn', 'fold', 'clip', 'mix'].includes(look.note ?? '') ? look.note! : 'tape',
    motion: ['pop', 'slide', 'drop'].includes(look.entrance ?? '') ? look.entrance! : 'pop',
    tilt: typeof look.tilt === 'number' && Number.isFinite(look.tilt) ? Math.max(0, Math.min(2, look.tilt)) : 1,
    seed: look.seed || 'board',
    halo: surface === 'kraft' || surface === 'cork'
  }
}
/** 同一条视频里每个元素的歪斜 / 偏移略有不同（seed × key），tilt 0 端正 … 2 很随意 */
export const jit = (w: White, key: string, amp = 1): number => (rnd(w.seed + '|' + key) - 0.5) * 2 * amp * w.tilt
