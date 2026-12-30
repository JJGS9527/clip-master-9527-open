/**
 * 运动口播（fx-split-motion-talk）的画法。几何和方案格式见 motionTalkLayout.ts；预览和导出走同一条路（分屏合成）。
 *
 * 一帧的画法（从下往上）：
 * 1. 底：主题色渐变 / 主画面虚化铺底 / 主画面压暗铺底；
 * 2. 整屏素材（小窗叠加版式）—— 新的从主画面腾出来的那一侧揭开（擦除 / 滑入 / 缩放 / 淡入），整屏素材慢慢推近；
 * 3. 主画面垫底版式：主画面先画；
 * 4. 内容：上一段淡出、这一段进场（重点词大字 / 重点句 / 关键词胶囊 / 清单 / 素材 / 演示动画）；
 * 5. 主画面（遮罩 = 四角椭圆半径的圆角形，矩形 ↔ 圆 ↔ 胶囊连续变形；浮窗带投影和描边；分区版式在交界处画一道强调色分隔线）；
 * 6. 字幕（时间线上的字幕片段被工具隐藏，字和时间收进方案）。
 *
 * 没有方案（效果面板缩略图、手动加的效果条）时按时间轮着演示几种版式；效果条上「演示版式」选了某个版式就固定成它。
 * 绘制工具（折行、马克笔底、胶囊、清单、演示动画）和卡片式口播是同一套写法，单独放一份：两边各改各的，互不牵连。
 */
import { fontString } from './fontKit'
import { boolParam, numParam, strParam, type MotionValues } from './motionParams'
import type { SplitBox, SplitPaintSource } from './split'
import { bodyCutSides, bodyFitBox, paintBody, type BodyBox, type SubjectBody } from './subjectFit'
import {
  MT_LAYOUTS,
  decodeMotionTalkPlan,
  holdOf,
  motionCueAt,
  motionFrameAt,
  pickMotionLayouts,
  placeParts,
  type MtCorner,
  type MtFrame,
  type MtGeom,
  type MtHostGeom,
  type MtPlan,
  type MtRect,
  type MtSlotGeom,
  type MtState
} from './motionTalkLayout'
import {
  MT_LOOK_OPTIONS,
  MT_TEMPLATE_OPTIONS,
  motionLook,
  motionTemplate,
  type MtChip,
  type MtDeco,
  type MtFrame as MtFrameKind,
  type MtHl,
  type MtLook,
  type MtOverlay,
  type MtPanel,
  type MtShadow,
  type MtSub,
  type MtTemplate,
  type MtTheme,
  type MtTone
} from './motionTalkLooks'
import { applyTone, letterboxHeight, paintDeco, paintOverlays, withAlpha } from './motionTalkDeco'

type Ctx = CanvasRenderingContext2D

// ── 主题 ─────────────────────────────────────────────────────────────

type Theme = MtTheme

export const MOTION_TALK_THEMES: Readonly<Record<string, Theme>> = {
  night: { name: '深夜黑金', bg: '#121318', bg2: '#1d1f27', card: '#23252e', ink: '#f4efe6', muted: '#a7a29a', line: '#3a3c47', accent: '#f2b84b', soft: 'rgba(242,184,75,0.28)', box: '#2b2d37', hostBack: '#2a2c35', hot: '#ffcc55', dark: true, onAccent: '#18181d' },
  mono: { name: '白底黑字红强调', bg: '#f4f4f1', bg2: '#e6e6e1', card: '#ffffff', ink: '#17171a', muted: '#6a6a70', line: '#d8d8d3', accent: '#e8432d', soft: 'rgba(240,110,80,0.3)', box: '#ffffff', hostBack: '#d9d9d4', hot: '#ff5a3c', dark: false },
  pop: { name: '亮黄波普', bg: '#ffd84a', bg2: '#ffc93a', card: '#fff6cf', ink: '#1a1a1a', muted: '#5b4d16', line: '#e8bf2e', accent: '#e23b2e', soft: 'rgba(255,255,255,0.55)', box: '#fff3c2', hostBack: '#f2c22c', hot: '#ffe066', dark: false },
  cream: { name: '奶油米', bg: '#efe5d8', bg2: '#e4d5c3', card: '#faf3ea', ink: '#3d2a1e', muted: '#8b6f5a', line: '#dccab6', accent: '#c0683b', soft: 'rgba(226,150,100,0.32)', box: '#fcf7f1', hostBack: '#e3d3c1', hot: '#ffb27a', dark: false },
  sky: { name: '雾霾蓝', bg: '#dfe7f0', bg2: '#cfdae7', card: '#f6f9fc', ink: '#1c2c40', muted: '#63758a', line: '#c7d4e2', accent: '#2f6fd0', soft: 'rgba(90,150,230,0.28)', box: '#ffffff', hostBack: '#c9d6e4', hot: '#7fb4ff', dark: false },
  sage: { name: '鼠尾草绿', bg: '#e1e7da', bg2: '#d2dbc7', card: '#f5f7f0', ink: '#29331f', muted: '#6c7963', line: '#cbd3bf', accent: '#4f8a43', soft: 'rgba(110,170,95,0.3)', box: '#fbfcf8', hostBack: '#cfd8c3', hot: '#a6e08f', dark: false },
  rose: { name: '豆沙粉', bg: '#f1dcd9', bg2: '#e7cbc7', card: '#fcf1ef', ink: '#4a2730', muted: '#9a6f78', line: '#e8cfcc', accent: '#c2456b', soft: 'rgba(214,92,128,0.26)', box: '#fff7f6', hostBack: '#e6c9c5', hot: '#ff8fb2', dark: false },
  cyber: { name: '暗夜青', bg: '#0c1118', bg2: '#131c27', card: '#18212d', ink: '#e8f2f9', muted: '#8ea1b4', line: '#2b3a49', accent: '#22e3d1', soft: 'rgba(34,227,209,0.2)', box: '#1f2a37', hostBack: '#1d2833', hot: '#3cfbe8', dark: true, onAccent: '#0c1118' },
  chalk: { name: '黑板绿', bg: '#1e3a32', bg2: '#16302a', card: '#26453c', ink: '#f3f1e7', muted: '#a9bfb5', line: '#3f6156', accent: '#f5d76e', soft: 'rgba(245,215,110,0.24)', box: '#2e5147', hostBack: '#2c4b42', hot: '#ffe58a', dark: true, onAccent: '#1e3a32' },
  violet: { name: '电光紫', bg: '#17112a', bg2: '#251a42', card: '#2a2145', ink: '#f3eefe', muted: '#a99cc8', line: '#3f3463', accent: '#b26bff', soft: 'rgba(178,107,255,0.26)', box: '#30264f', hostBack: '#2d2448', hot: '#d49bff', dark: true, onAccent: '#17112a' }
}

export const MOTION_TALK_THEME_OPTIONS: Array<[string, string]> = Object.entries(MOTION_TALK_THEMES).map(([k, v]) => [k, v.name])
export const MOTION_TALK_FONT_OPTIONS: Array<[string, string]> = [
  ['sans', '思源黑体'],
  ['douyin', '抖音美好体'],
  ['serif', '思源宋体'],
  ['kuaile', '站酷快乐体'],
  ['marker', '霞鹜漫黑（手写感）'],
  ['round', '圆体'],
  ['longcang', '龙藏体（毛笔行书）']
]
export const MOTION_TALK_BG_OPTIONS: Array<[string, string]> = [
  ['theme', '主题色渐变 + 样式装饰'],
  ['blur', '主画面虚化铺底'],
  ['dim', '主画面压暗铺底']
]
export const MOTION_TALK_SUB_OPTIONS: Array<[string, string]> = [
  ['box', '半透明底条（压在画面上也看得清）'],
  ['stroke', '白字黑描边'],
  ['plain', '主题色字（不加底）'],
  ['band', '强调色横条'],
  ['pill', '强调色胶囊']
]
export const MOTION_TALK_REVEAL_OPTIONS: Array<[string, string]> = [
  ['wipe', '遮罩擦出（从主画面让开的那一侧揭开）'],
  ['slide', '滑入（从主画面那一侧推出来）'],
  ['zoom', '缩放弹出'],
  ['fade', '淡入']
]
export const MOTION_TALK_BORDER_OPTIONS: Array<[string, string]> = [
  ['white', '白色'],
  ['accent', '强调色'],
  ['ink', '主题字色']
]
export const MOTION_TALK_EASE_OPTIONS: Array<[string, string]> = [
  ['smooth', '平滑'],
  ['spring', '弹性（略过头再回来）'],
  ['snap', '快进慢停']
]
export const MOTION_TALK_LAYOUT_OPTIONS: Array<[string, string]> = [['auto', '轮播演示（没有方案时）'], ...MT_LAYOUTS.map((l): [string, string] => [l.id, `${l.no}. ${l.name}`])]
export const MOTION_TALK_LOOK_OPTIONS: Array<[string, string]> = MT_LOOK_OPTIONS
export const MOTION_TALK_TEMPLATE_OPTIONS: Array<[string, string]> = MT_TEMPLATE_OPTIONS

/** 一套字色（主题底上 / 底板上 / 压在画面上），带着这一套样式的强调字和胶囊画法 */
type Pal = { ink: string; muted: string; line: string; accent: string; soft: string; box: string; card: string; onAccent: string; alt: string; hk: MtHl; chip: MtChip; dark: boolean }

const themePal = (st: St, onCard = false): Pal => {
  const th = st.th
  return {
    ink: onCard ? th.cardInk ?? th.ink : th.ink,
    muted: th.muted,
    line: th.line,
    accent: th.accent,
    soft: th.soft,
    box: th.box,
    card: th.card,
    onAccent: th.onAccent ?? '#ffffff',
    alt: th.alt ?? th.hot,
    hk: st.hl,
    chip: st.chip,
    dark: th.dark
  }
}
const picPal = (st: St): Pal => ({
  ink: '#ffffff',
  muted: 'rgba(255,255,255,0.78)',
  line: 'rgba(255,255,255,0.28)',
  accent: st.th.hot,
  soft: st.hl === 'marker' ? withAlpha(st.th.hot, 0.35) : 'rgba(255,255,255,0.22)',
  box: 'rgba(0,0,0,0.42)',
  card: 'rgba(12,12,16,0.72)',
  onAccent: '#141418',
  alt: st.th.alt ?? st.th.hot,
  hk: st.hl,
  chip: st.chip === 'sticker' ? 'pill' : st.chip,
  dark: true
})

type St = {
  S: number
  th: Theme
  font: string
  /** 重点词大字的字体 */
  wordFont: string
  bg: 'theme' | 'blur' | 'dim'
  subtitles: boolean
  subStyle: MtSub
  subScale: number
  trans: number
  ease: string
  reveal: 'wipe' | 'slide' | 'zoom' | 'fade'
  border: number
  borderColor: string
  shadow: number
  zoom: number
  roundK: number
  divider: boolean
  push: boolean
  // ── 样式（look）带进来的画法 ──
  look: MtLook | null
  template: MtTemplate | null
  deco: MtDeco
  decor: number
  frame: MtFrameKind
  shadowKind: MtShadow
  panel: MtPanel
  chip: MtChip
  hl: MtHl
  overlay: readonly MtOverlay[]
  tone: MtTone
}

const pickKey = <T extends string>(v: string, list: Array<[string, string]>, fallback: T): T => (list.some(([k]) => k === v) ? (v as T) : fallback)

/**
 * 参数怎么定：效果条上明确选了的 > 样式（look）> 模板（template）> 默认。
 * 选「跟随样式 / 模板」（auto）的参数按样式 / 模板走；没有样式（经典）时和以前一样，按配色参数画。
 */
function styleOf(values: MotionValues, W: number, H: number): St {
  const template = motionTemplate(strParam(values, 'template', '')) ?? null
  const lookKey = strParam(values, 'look', 'auto')
  const look = (lookKey === 'classic' ? null : motionLook(lookKey === 'auto' ? template?.look : lookKey)) ?? null
  const themeKey = strParam(values, 'theme', 'auto')
  const explicitTheme = MOTION_TALK_THEMES[themeKey]
  const th = (explicitTheme ?? look?.th ?? MOTION_TALK_THEMES.night) as Theme
  const auto = (key: string): string => {
    const v = strParam(values, key, 'auto')
    return v === 'auto' ? '' : v
  }
  const font = pickKey(auto('font') || look?.font || 'sans', MOTION_TALK_FONT_OPTIONS, 'sans')
  return {
    S: Math.max(1, Math.min(W, H)),
    th,
    font,
    wordFont: auto('font') ? font : look?.wordFont ?? font,
    bg: pickKey(auto('bg') || template?.bg || 'theme', MOTION_TALK_BG_OPTIONS, 'theme'),
    subtitles: boolParam(values, 'subtitles', true),
    subStyle: pickKey(auto('subStyle') || look?.sub || 'box', MOTION_TALK_SUB_OPTIONS, 'box'),
    subScale: clamp(numParam(values, 'subScale', 1), 0.6, 1.6),
    trans: clamp(numParam(values, 'trans', 0.55), 0.2, 1.5),
    ease: pickKey(auto('ease') || template?.ease || 'smooth', MOTION_TALK_EASE_OPTIONS, 'smooth'),
    reveal: pickKey(auto('reveal') || template?.reveal || 'wipe', MOTION_TALK_REVEAL_OPTIONS, 'wipe'),
    border: clamp(numParam(values, 'border', 0.6), 0, 1),
    borderColor: auto('borderColor'),
    shadow: clamp(numParam(values, 'shadow', 0.6), 0, 1),
    zoom: clamp(numParam(values, 'zoom', 1), 0.5, 3),
    roundK: clamp(numParam(values, 'round', 1), 0, 2.5) * (look?.round ?? 1),
    divider: boolParam(values, 'divider', true),
    push: boolParam(values, 'push', true),
    look,
    template,
    deco: look?.deco ?? 'none',
    decor: clamp(numParam(values, 'decor', 1), 0, 1),
    frame: look?.frame ?? 'solid',
    shadowKind: look?.shadow ?? 'soft',
    panel: look?.panel ?? 'card',
    chip: look?.chip ?? 'pill',
    hl: look?.hl ?? 'marker',
    overlay: boolParam(values, 'filmFx', true) ? look?.overlay ?? [] : [],
    tone: boolParam(values, 'tone', true) ? look?.tone ?? 'none' : 'none'
  }
}

// ── 小工具 ────────────────────────────────────────────────────────────

const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v))
const clamp01 = (v: number): number => clamp(v, 0, 1)
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t
const easeOutCubic = (t: number): number => 1 - (1 - clamp01(t)) ** 3
function easeOutBack(t: number): number {
  const c1 = 1.6
  const p = clamp01(t) - 1
  return 1 + (c1 + 1) * p * p * p + c1 * p * p
}

function rrPath(ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2))
  ctx.beginPath()
  ctx.moveTo(x + rr, y)
  ctx.arcTo(x + w, y, x + w, y + h, rr)
  ctx.arcTo(x + w, y + h, x, y + h, rr)
  ctx.arcTo(x, y + h, x, y, rr)
  ctx.arcTo(x, y, x + w, y, rr)
  ctx.closePath()
}

/** 四角椭圆半径的形状（矩形 / 圆角 / 圆 / 椭圆 / 胶囊 / 拱门都是它） */
function shapePath(ctx: Ctx, g: MtHostGeom): void {
  const cr = (i: number): { rx: number; ry: number } => ({ rx: clamp(g.r[i].rx, 0, g.w / 2), ry: clamp(g.r[i].ry, 0, g.h / 2) })
  const tl = cr(0)
  const tr = cr(1)
  const br = cr(2)
  const bl = cr(3)
  ctx.beginPath()
  ctx.moveTo(g.x + tl.rx, g.y)
  ctx.lineTo(g.x + g.w - tr.rx, g.y)
  if (tr.rx > 0 && tr.ry > 0) ctx.ellipse(g.x + g.w - tr.rx, g.y + tr.ry, tr.rx, tr.ry, 0, -Math.PI / 2, 0)
  ctx.lineTo(g.x + g.w, g.y + g.h - br.ry)
  if (br.rx > 0 && br.ry > 0) ctx.ellipse(g.x + g.w - br.rx, g.y + g.h - br.ry, br.rx, br.ry, 0, 0, Math.PI / 2)
  ctx.lineTo(g.x + bl.rx, g.y + g.h)
  if (bl.rx > 0 && bl.ry > 0) ctx.ellipse(g.x + bl.rx, g.y + g.h - bl.ry, bl.rx, bl.ry, 0, Math.PI / 2, Math.PI)
  ctx.lineTo(g.x, g.y + tl.ry)
  if (tl.rx > 0 && tl.ry > 0) ctx.ellipse(g.x + tl.rx, g.y + tl.ry, tl.rx, tl.ry, 0, Math.PI, Math.PI * 1.5)
  ctx.closePath()
}

function makeCanvas(w: number, h: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(w))
  c.height = Math.max(1, Math.round(h))
  return c
}

// ── 文字：逐字（带 **强调**）折行、按框找最大字号 ─────────────────────────

type G = { ch: string; a: boolean }

function parseMarkup(text: string): G[] {
  const out: G[] = []
  let accent = false
  for (let i = 0; i < text.length;) {
    if (text.startsWith('**', i)) {
      accent = !accent
      i += 2
      continue
    }
    const ch = String.fromCodePoint(text.codePointAt(i) ?? 32)
    out.push({ ch: ch === '\r' ? '\n' : ch, a: accent })
    i += ch.length
  }
  return out
}

const CJK = /[\u2E80-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF\u3000-\u303F]/
const NO_HEAD = /^[，。！？、；：,.!?;:）」』】》〉…—~～%’”]$/

function tokenize(gs: G[]): G[][] {
  const out: G[][] = []
  let cur: G[] = []
  const flush = (): void => {
    if (cur.length) out.push(cur)
    cur = []
  }
  for (const g of gs) {
    if (g.ch === '\n' || /\s/.test(g.ch) || CJK.test(g.ch)) {
      flush()
      out.push([g])
    } else {
      if (cur.length && cur[cur.length - 1].a !== g.a) flush()
      cur.push(g)
    }
  }
  flush()
  return out
}

const widthCache = new Map<string, number>()
function textWidth(ctx: Ctx, s: string): number {
  const key = `${ctx.font}\u0000${s}`
  const hit = widthCache.get(key)
  if (hit !== undefined) return hit
  const w = ctx.measureText(s).width
  if (widthCache.size > 6000) widthCache.clear()
  widthCache.set(key, w)
  return w
}
const tokText = (tok: G[]): string => tok.map((g) => g.ch).join('')

function wrapGlyphs(ctx: Ctx, gs: G[], maxW: number): G[][] {
  const lines: G[][] = []
  let line: G[] = []
  let lw = 0
  const push = (): void => {
    while (line.length && /\s/.test(line[line.length - 1].ch)) line.pop()
    lines.push(line)
    line = []
    lw = 0
  }
  for (const tok of tokenize(gs)) {
    if (tok[0].ch === '\n') {
      push()
      continue
    }
    if (!line.length && /\s/.test(tok[0].ch)) continue
    const w = textWidth(ctx, tokText(tok))
    if (w > maxW && tok.length > 1) {
      for (const g of tok) {
        const gw = textWidth(ctx, g.ch)
        if (line.length && lw + gw > maxW) push()
        line.push(g)
        lw += gw
      }
      continue
    }
    if (line.length && lw + w > maxW) {
      if (NO_HEAD.test(tokText(tok)) && lw + w <= maxW * 1.08) {
        line.push(...tok)
        lw += w
        continue
      }
      push()
      if (/\s/.test(tok[0].ch)) continue
    }
    line.push(...tok)
    lw += w
  }
  if (line.length) push()
  return lines.filter((l, i) => l.length || i < lines.length - 1)
}

type Fit = { size: number; lines: G[][]; lineH: number }
type FitOpts = { max: number; min: number; maxLines: number; lineH: number; family: string; weight: number; balance?: boolean }

/** 折成几行后把各行拉匀（同样行数里找最窄的折行宽度） */
function balanceLines(ctx: Ctx, gs: G[], maxW: number, lines: G[][]): G[][] {
  if (lines.length < 2) return lines
  let lo = maxW * 0.45
  let hi = maxW
  let best = lines
  for (let i = 0; i < 7; i += 1) {
    const mid = (lo + hi) / 2
    const next = wrapGlyphs(ctx, gs, mid)
    if (next.length <= lines.length) {
      hi = mid
      best = next
    } else lo = mid
  }
  return best
}

/** maxW × maxH 里放得下的最大字号（max..min 二分），最多 maxLines 行；最小字号还放不下就截断加省略号（字永远不出格） */
function fitText(ctx: Ctx, text: string, maxW: number, maxH: number, o: FitOpts): Fit {
  const gs = parseMarkup(text.trim())
  const at = (size: number): G[][] => {
    ctx.font = fontString({ family: o.family, size, weight: o.weight })
    return wrapGlyphs(ctx, gs, maxW)
  }
  const ok = (size: number, lines: G[][]): boolean => lines.length <= o.maxLines && lines.length * size * o.lineH <= maxH + 0.5
  const done = (size: number, lines: G[][]): Fit => {
    if (!o.balance || lines.length < 2) return { size, lines, lineH: o.lineH }
    ctx.font = fontString({ family: o.family, size, weight: o.weight })
    return { size, lines: balanceLines(ctx, gs, maxW, lines), lineH: o.lineH }
  }
  let hi = Math.max(o.min, o.max)
  let lo = Math.max(1, Math.min(o.min, hi))
  let best = at(hi)
  if (ok(hi, best)) return done(hi, best)
  best = at(lo)
  if (!ok(lo, best)) {
    const rows = Math.max(1, Math.min(o.maxLines, Math.floor(maxH / (lo * o.lineH))))
    const lines = best.slice(0, rows)
    if (best.length > rows && lines.length) {
      const last = [...lines[lines.length - 1]]
      ctx.font = fontString({ family: o.family, size: lo, weight: o.weight })
      while (last.length > 1 && textWidth(ctx, `${tokText(last)}…`) > maxW) last.pop()
      last.push({ ch: '…', a: false })
      lines[lines.length - 1] = last
    }
    return { size: lo, lines, lineH: o.lineH }
  }
  for (let i = 0; i < 9; i += 1) {
    const mid = (lo + hi) / 2
    const lines = at(mid)
    if (ok(mid, lines)) {
      lo = mid
      best = lines
    } else hi = mid
  }
  return done(lo, best)
}

type LineOpts = { ink: string; accent: string; soft?: string; hl?: number; hk?: MtHl; onAccent?: string }

/** 从调色板拿强调字的画法（给了 soft 才画强调装饰） */
const emph = (P: Pal, hl: number): Pick<LineOpts, 'soft' | 'hl' | 'hk' | 'onAccent'> => ({ soft: P.soft, hl, hk: P.hk, onAccent: P.onAccent })

/**
 * 一行：按强调分段画。给了 soft 时强调段带装饰（hl = 装饰画出来的比例 0..1），装饰按 hk：
 * marker 马克笔底 / underline 下划线 / glow 发光字 / box 强调色色块 + 反白字 / wavy 波浪线
 */
function drawLine(ctx: Ctx, line: G[], x: number, cy: number, size: number, align: 'left' | 'center', o: LineOpts): number {
  const segs: Array<{ text: string; a: boolean; w: number }> = []
  for (const g of line) {
    const last = segs[segs.length - 1]
    if (last && last.a === g.a) last.text += g.ch
    else segs.push({ text: g.ch, a: g.a, w: 0 })
  }
  let total = 0
  for (const s of segs) {
    s.w = textWidth(ctx, s.text)
    total += s.w
  }
  let cur = align === 'center' ? x - total / 2 : x
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'left'
  const hk = o.hk ?? 'marker'
  const k = clamp01(o.hl ?? 1)
  const deco = Boolean(o.soft) && k > 0
  if (deco) {
    let hx = cur
    for (const s of segs) {
      if (s.a) {
        const w = (s.w + size * 0.08) * k
        if (hk === 'marker') {
          ctx.fillStyle = o.soft as string
          ctx.fillRect(hx - size * 0.04, cy + size * 0.02, w, size * 0.42)
        } else if (hk === 'underline') {
          ctx.fillStyle = o.accent
          ctx.fillRect(hx - size * 0.02, cy + size * 0.5, w, Math.max(2, size * 0.075))
        } else if (hk === 'box') {
          ctx.fillStyle = o.accent
          ctx.fillRect(hx - size * 0.08, cy - size * 0.6, (s.w + size * 0.16) * k, size * 1.18)
        } else if (hk === 'wavy') {
          ctx.save()
          ctx.strokeStyle = o.accent
          ctx.lineWidth = Math.max(1.5, size * 0.065)
          ctx.lineCap = 'round'
          ctx.beginPath()
          const amp = size * 0.06
          const len = size * 0.34
          for (let px = 0; px <= w; px += 2) {
            const yy = cy + size * 0.56 + Math.sin((px / len) * Math.PI * 2) * amp
            if (px === 0) ctx.moveTo(hx + px, yy)
            else ctx.lineTo(hx + px, yy)
          }
          ctx.stroke()
          ctx.restore()
        }
      }
      hx += s.w
    }
  }
  for (const s of segs) {
    const boxed = deco && s.a && hk === 'box' && k > 0.6
    ctx.fillStyle = s.a ? (boxed ? o.onAccent ?? '#ffffff' : o.accent) : o.ink
    if (deco && s.a && hk === 'glow') {
      ctx.save()
      ctx.shadowColor = o.accent
      ctx.shadowBlur = size * 0.45 * k
      ctx.fillText(s.text, cur, cy)
      ctx.restore()
    }
    ctx.fillText(s.text, cur, cy)
    cur += s.w
  }
  return total
}

const bodyWeight = (st: St): number => (st.font === 'serif' ? 700 : 800)

// ── 文字内容 ─────────────────────────────────────────────────────────

/** 小标题：强调色短竖条 + 字，返回占的高度 */
function drawLabel(ctx: Ctx, r: MtRect, text: string, P: Pal, st: St, alpha: number): number {
  const t = text.trim()
  if (!t) return 0
  const S = st.S
  const size = S * 0.03
  ctx.save()
  ctx.globalAlpha *= alpha
  ctx.font = fontString({ family: 'sans', size, weight: 700 })
  ctx.fillStyle = P.accent
  ctx.fillRect(r.x, r.y + size * 0.15, Math.max(3, S * 0.007), size * 1.1)
  ctx.fillStyle = P.muted
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  let shown = t
  while (shown.length > 1 && textWidth(ctx, shown) > r.w - size) shown = shown.slice(0, -1)
  ctx.fillText(shown, r.x + S * 0.02, r.y + size * 0.7)
  ctx.restore()
  return size * 1.9
}

/** 重点词：一两个字到七八个字，按格子放到最大，强调色 + 下面一道马克笔底，弹出来 */
function drawWord(ctx: Ctx, r: MtRect, text: string, age: number, P: Pal, st: St): void {
  const S = st.S
  const t = text.trim()
  if (!t || r.w < 8 || r.h < 8) return
  const fit = fitText(ctx, t.includes('**') ? t : `**${t}**`, r.w * 0.92, r.h * 0.8, { max: Math.min(S * 0.24, r.h * 0.62), min: S * 0.05, maxLines: 2, lineH: 1.18, family: st.wordFont, weight: 900, balance: true })
  const p = clamp01(age / 0.42)
  if (p <= 0) return
  const s = lerp(0.72, 1, easeOutBack(p))
  const blockH = fit.lines.length * fit.size * fit.lineH
  const cx = r.x + r.w / 2
  const top = r.y + (r.h - blockH) / 2
  ctx.save()
  ctx.globalAlpha *= clamp01(p * 2)
  ctx.translate(cx, r.y + r.h / 2)
  ctx.scale(s, s)
  ctx.translate(-cx, -(r.y + r.h / 2))
  ctx.font = fontString({ family: st.wordFont, size: fit.size, weight: 900 })
  fit.lines.forEach((line, i) => {
    const cy = top + fit.size * fit.lineH * (i + 0.5)
    drawLine(ctx, line, cx, cy, fit.size, 'center', { ink: P.ink, accent: P.accent, ...emph(P, clamp01((age - 0.2) / 0.35)) })
  })
  ctx.restore()
}

function sentenceFit(ctx: Ctx, r: MtRect, text: string, st: St, quote: boolean): Fit {
  const S = st.S
  return fitText(ctx, text, r.w, r.h, {
    max: Math.min(S * (quote ? 0.08 : 0.1), r.h * 0.44),
    min: S * 0.034,
    maxLines: r.h > S * 0.6 ? 5 : r.h > S * 0.4 ? 4 : 3,
    lineH: 1.32,
    family: quote ? 'serif' : st.font,
    weight: quote ? 700 : bodyWeight(st),
    balance: true
  })
}

/** 重点句：大字（强调色 + 马克笔底），整块在格子里竖着居中，一行行升上来；宽格居中排、窄格左对齐 */
function drawSentence(ctx: Ctx, r: MtRect, text: string, age: number, P: Pal, st: St, quote = false): void {
  const S = st.S
  if (!text.trim() || r.w < 8 || r.h < 8) return
  const fit = sentenceFit(ctx, r, text, st, quote)
  ctx.font = fontString({ family: quote ? 'serif' : st.font, size: fit.size, weight: quote ? 700 : bodyWeight(st) })
  const lh = fit.size * fit.lineH
  const center = r.w > S * 0.66
  const top = r.y + Math.max(0, (r.h - fit.lines.length * lh) / 2)
  fit.lines.forEach((line, i) => {
    const a = clamp01((age - i * 0.08) / 0.3)
    if (a <= 0) return
    const cy = top + lh * (i + 0.5) + (1 - easeOutCubic(a)) * fit.size * 0.4
    ctx.save()
    ctx.globalAlpha *= a
    drawLine(ctx, line, center ? r.x + r.w / 2 : r.x, cy, fit.size, center ? 'center' : 'left', { ink: P.ink, accent: P.accent, ...emph(P, clamp01((age - 0.22 - i * 0.08) / 0.35)) })
    ctx.restore()
  })
}

/** 关键词胶囊：最多三列，一个个弹出来 */
function drawChips(ctx: Ctx, r: MtRect, words: string[], age: number, P: Pal, st: St): void {
  const S = st.S
  const items = words.map((w) => w.trim()).filter(Boolean).slice(0, 6)
  if (!items.length || r.w < 8 || r.h < 8) return
  const n = items.length
  const narrow = r.w < S * 0.62
  // 三个以内的词：格子够高就竖着排成一列大胶囊（一屏的重点），扁格才横着排
  const stackUp = n <= 3 && r.h / Math.max(1, r.w) > 0.42
  const cols = stackUp ? 1 : narrow ? (n <= 3 ? 1 : 2) : n <= 3 ? n : n === 4 ? 2 : 3
  const rows = Math.ceil(n / cols)
  const gap = S * 0.022
  const colW = (r.w - (cols - 1) * gap) / cols
  let size = Math.min(S * (n <= 2 ? 0.09 : n <= 3 ? 0.076 : 0.056), colW * 0.2)
  ctx.font = fontString({ family: st.font, size, weight: bodyWeight(st) })
  for (const w of items) {
    const tw = textWidth(ctx, w)
    if (tw > colW * 0.82) size = Math.min(size, (size * colW * 0.82) / tw)
  }
  const chipH = Math.min(size * 2.1, (r.h - (rows - 1) * gap) / rows)
  size = Math.max(S * 0.024, Math.min(size, chipH / 2.1))
  ctx.font = fontString({ family: st.font, size, weight: bodyWeight(st) })
  const top = r.y + Math.max(0, (r.h - (rows * chipH + (rows - 1) * gap)) / 2)
  items.forEach((w, i) => {
    const row = Math.floor(i / cols)
    const col = i % cols
    // 一列的胶囊按字宽收窄、居中（不拉成整条按钮）
    const chipW = cols === 1 ? Math.min(colW, textWidth(ctx, w) + size * 2.2) : colW
    const x = cols === 1 ? r.x + (r.w - chipW) / 2 : r.x + col * (colW + gap)
    const y = top + row * (chipH + gap)
    const p = clamp01((age - i * 0.1) / 0.36)
    if (p <= 0) return
    const s = lerp(0.6, 1, easeOutBack(p))
    ctx.save()
    ctx.globalAlpha *= clamp01(p * 2)
    ctx.translate(x + chipW / 2, y + chipH / 2)
    ctx.scale(s, s)
    const lead = i === 0
    // 胶囊的样子跟着样式：pill 胶囊 / outline 描边 / sticker 贴纸（粗边 + 错位实色投影 + 微微歪着）/ tag 直角标签
    const kind = P.chip
    const radius = kind === 'tag' ? Math.min(chipH * 0.12, S * 0.008) : kind === 'sticker' ? chipH * 0.3 : chipH * 0.5
    if (kind === 'sticker') {
      ctx.rotate((i % 2 ? 1 : -1) * 0.045)
      rrPath(ctx, -chipW / 2 + S * 0.008, -chipH / 2 + S * 0.008, chipW, chipH, radius)
      ctx.fillStyle = lead ? P.ink : P.alt
      ctx.fill()
    }
    rrPath(ctx, -chipW / 2, -chipH / 2, chipW, chipH, radius)
    ctx.fillStyle = lead ? P.accent : kind === 'outline' ? 'rgba(0,0,0,0)' : P.box
    ctx.fill()
    if (kind === 'sticker') {
      ctx.lineWidth = Math.max(2, S * 0.004)
      ctx.strokeStyle = P.ink
      ctx.stroke()
    } else if (kind === 'outline') {
      ctx.lineWidth = Math.max(1.5, S * 0.003)
      ctx.strokeStyle = P.accent
      ctx.stroke()
    } else if (!lead) {
      ctx.lineWidth = Math.max(1, S * 0.002)
      ctx.strokeStyle = P.line
      ctx.stroke()
    }
    if (kind === 'tag') {
      ctx.fillStyle = lead ? P.onAccent : P.accent
      ctx.fillRect(-chipW / 2, -chipH / 2, Math.max(3, S * 0.009), chipH)
    }
    ctx.font = fontString({ family: st.font, size, weight: bodyWeight(st) })
    ctx.fillStyle = lead ? P.onAccent : kind === 'outline' ? P.accent : P.ink
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    let shown = w
    while (shown.length > 1 && textWidth(ctx, shown) > chipW * 0.9) shown = shown.slice(0, -1)
    ctx.fillText(shown === w ? w : `${shown}…`, 0, size * 0.03)
    ctx.restore()
  })
}

/** 编号清单 / 打勾清单：一行一个圆角框，从左边滑进来 */
function drawRows(ctx: Ctx, r: MtRect, items: string[], age: number, P: Pal, st: St, check: boolean): void {
  const S = st.S
  const list = items.map((w) => w.trim()).filter(Boolean).slice(0, 6)
  if (!list.length || r.w < 8 || r.h < 8) return
  const n = list.length
  const gap = S * 0.016
  // 又扁又宽的格（横屏的横幅）：排成两列，行才不会被压得太矮
  const cols = n >= 3 && r.w / Math.max(1, r.h) > 3 ? 2 : 1
  const perCol = Math.ceil(n / cols)
  const colW = (r.w - (cols - 1) * gap * 2) / cols
  const rowH = Math.min((r.h - (perCol - 1) * gap) / perCol, S * (perCol <= 2 ? 0.15 : 0.12))
  const pad = rowH * 0.16
  const sq = Math.min(rowH - pad * 2, S * 0.085)
  const sqY = (rowH - sq) / 2
  const textX = pad + sq + pad * 1.4
  const room = Math.max(8, colW - textX - pad * 1.5)
  const maxSize = Math.min(S * 0.046, rowH * 0.38)
  let size = maxSize
  for (const w of list) size = Math.min(size, fitText(ctx, w, room, rowH - pad * 1.2, { max: maxSize, min: S * 0.026, maxLines: 2, lineH: 1.24, family: st.font, weight: 700 }).size)
  const fits = list.map((w) => fitText(ctx, w, room, rowH - pad * 1.2, { max: size, min: size, maxLines: 2, lineH: 1.24, family: st.font, weight: 700, balance: true }))
  const top = r.y + Math.max(0, (r.h - (perCol * rowH + (perCol - 1) * gap)) / 2)
  list.forEach((_, i) => {
    const p = clamp01((age - i * 0.12) / 0.34)
    if (p <= 0) return
    const y = top + (i % perCol) * (rowH + gap)
    const x0 = r.x + Math.floor(i / perCol) * (colW + gap * 2)
    const dx = (1 - easeOutCubic(p)) * -S * 0.05
    const ticked = check ? clamp01((age - 0.35 - i * 0.42) / 0.3) : 1
    ctx.save()
    ctx.globalAlpha *= p
    ctx.translate(x0 + dx, y)
    rrPath(ctx, 0, 0, colW, rowH, Math.min(S * 0.022, rowH * 0.3))
    ctx.fillStyle = P.box
    ctx.fill()
    rrPath(ctx, pad, sqY, sq, sq, sq * 0.24)
    if (check) {
      ctx.fillStyle = ticked > 0 ? P.accent : 'rgba(0,0,0,0)'
      ctx.fill()
      ctx.lineWidth = Math.max(1.5, S * 0.003)
      ctx.strokeStyle = ticked > 0 ? P.accent : P.muted
      ctx.stroke()
      if (ticked > 0) {
        ctx.beginPath()
        ctx.moveTo(pad + sq * 0.24, sqY + sq * 0.52)
        const t1 = clamp01(ticked / 0.4)
        ctx.lineTo(lerp(pad + sq * 0.24, pad + sq * 0.43, t1), lerp(sqY + sq * 0.52, sqY + sq * 0.72, t1))
        if (ticked > 0.4) {
          const t2 = clamp01((ticked - 0.4) / 0.6)
          ctx.lineTo(lerp(pad + sq * 0.43, pad + sq * 0.78, t2), lerp(sqY + sq * 0.72, sqY + sq * 0.3, t2))
        }
        ctx.lineCap = 'round'
        ctx.lineJoin = 'round'
        ctx.lineWidth = Math.max(2, sq * 0.13)
        ctx.strokeStyle = P.onAccent
        ctx.stroke()
      }
    } else {
      ctx.fillStyle = P.accent
      ctx.fill()
      ctx.font = fontString({ family: 'sans', size: sq * 0.54, weight: 900 })
      ctx.fillStyle = P.onAccent
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(String(i + 1), pad + sq / 2, sqY + sq / 2 + sq * 0.03)
    }
    const fit = fits[i] as Fit
    ctx.font = fontString({ family: st.font, size: fit.size, weight: 700 })
    const lh = fit.size * fit.lineH
    const ty = (rowH - fit.lines.length * lh) / 2
    const ink = check && ticked <= 0 ? P.muted : P.ink
    fit.lines.forEach((line, j) => drawLine(ctx, line, textX, ty + lh * (j + 0.5) + fit.size * 0.02, fit.size, 'left', { ink, accent: P.accent }))
    ctx.restore()
  })
}

function arrow(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, g: number, color: string, S: number): void {
  const x = lerp(x0, x1, g)
  const y = lerp(y0, y1, g)
  ctx.save()
  ctx.strokeStyle = color
  ctx.fillStyle = color
  ctx.lineWidth = Math.max(2, S * 0.004)
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(x0, y0)
  ctx.lineTo(x, y)
  ctx.stroke()
  if (g > 0.85) {
    const a = Math.atan2(y1 - y0, x1 - x0)
    const hs = S * 0.016
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x - Math.cos(a - 0.5) * hs, y - Math.sin(a - 0.5) * hs)
    ctx.lineTo(x - Math.cos(a + 0.5) * hs, y - Math.sin(a + 0.5) * hs)
    ctx.closePath()
    ctx.fill()
  }
  ctx.restore()
}

/** 步骤流程：编号圆一个个弹出、中间箭头长过去；宽格横排，窄格竖排 */
function drawSteps(ctx: Ctx, r: MtRect, items: string[], age: number, P: Pal, st: St): void {
  const S = st.S
  const list = items.map((w) => w.trim()).filter(Boolean).slice(0, 5)
  if (!list.length) return
  const n = list.length
  const at = (i: number): number => 0.05 + i * 0.45
  const dot = (cx: number, cy: number, rad: number, i: number, p: number): void => {
    const s = lerp(0.5, 1, easeOutBack(p))
    ctx.beginPath()
    ctx.arc(cx, cy, rad * s, 0, Math.PI * 2)
    ctx.fillStyle = i === n - 1 ? P.accent : P.box
    ctx.fill()
    if (i !== n - 1) {
      ctx.lineWidth = Math.max(1.5, S * 0.003)
      ctx.strokeStyle = P.accent
      ctx.stroke()
    }
    ctx.font = fontString({ family: 'sans', size: rad * 0.9 * s, weight: 900 })
    ctx.fillStyle = i === n - 1 ? P.onAccent : P.accent
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(String(i + 1), cx, cy + rad * 0.05)
  }
  if (r.w / r.h > 1.25) {
    const cellW = r.w / n
    const labelH = S * 0.1
    const rad = Math.min((r.h - labelH) * 0.34, cellW * 0.28)
    const cy = r.y + Math.max(rad * 1.1, (r.h - labelH - rad * 2.4) / 2 + rad)
    list.forEach((w, i) => {
      const cx = r.x + cellW * (i + 0.5)
      if (i < n - 1) {
        const g = clamp01((age - at(i) - 0.3) / 0.25)
        if (g > 0) arrow(ctx, cx + rad * 1.15, cy, cx + cellW - rad * 1.15, cy, g, P.line, S)
      }
      const p = clamp01((age - at(i)) / 0.35)
      if (p <= 0) return
      ctx.save()
      ctx.globalAlpha *= clamp01(p * 2)
      dot(cx, cy, rad, i, p)
      const fit = fitText(ctx, w, cellW * 0.92, r.y + r.h - (cy + rad * 1.25), { max: S * 0.038, min: S * 0.022, maxLines: 2, lineH: 1.28, family: st.font, weight: 700 })
      ctx.font = fontString({ family: st.font, size: fit.size, weight: 700 })
      fit.lines.forEach((line, j) => drawLine(ctx, line, cx, cy + rad * 1.3 + fit.size * fit.lineH * (j + 0.5), fit.size, 'center', { ink: P.ink, accent: P.accent }))
      ctx.restore()
    })
    return
  }
  const rowH = Math.min(r.h / n, S * 0.16)
  const rad = Math.min(rowH * 0.3, S * 0.045)
  const top = r.y + (r.h - rowH * n) / 2
  list.forEach((w, i) => {
    const cy = top + rowH * (i + 0.5)
    const cx = r.x + rad * 1.1
    if (i < n - 1) {
      const g = clamp01((age - at(i) - 0.3) / 0.25)
      if (g > 0) arrow(ctx, cx, cy + rad * 1.2, cx, cy + rowH - rad * 1.2, g, P.line, S)
    }
    const p = clamp01((age - at(i)) / 0.35)
    if (p <= 0) return
    ctx.save()
    ctx.globalAlpha *= clamp01(p * 2)
    dot(cx, cy, rad, i, p)
    const tx = cx + rad * 1.6
    const fit = fitText(ctx, w, r.x + r.w - tx, rowH * 0.9, { max: S * 0.044, min: S * 0.024, maxLines: 2, lineH: 1.28, family: st.font, weight: 700 })
    ctx.font = fontString({ family: st.font, size: fit.size, weight: 700 })
    const ty = cy - (fit.lines.length * fit.size * fit.lineH) / 2
    fit.lines.forEach((line, j) => drawLine(ctx, line, tx, ty + fit.size * fit.lineH * (j + 0.5), fit.size, 'left', { ink: P.ink, accent: P.accent }))
    ctx.restore()
  })
}

/** 数字滚动：大数字从 0 数上去，下面一条强调色横条跟着长，再下面是说明 */
function drawCounter(ctx: Ctx, r: MtRect, value: string, caption: string, age: number, P: Pal, st: St): void {
  const S = st.S
  const m = /^(\D*?)(\d[\d,]*(?:\.\d+)?)(.*)$/.exec(value.trim())
  const prefix = m ? m[1] : ''
  const numText = m ? m[2] : ''
  const suffix = m ? m[3] : value.trim()
  const target = numText ? Number(numText.replace(/,/g, '')) : 0
  const decimals = numText.includes('.') ? (numText.split('.')[1]?.length ?? 0) : 0
  const p = easeOutCubic(clamp01((age - 0.05) / 1.1))
  let shown = decimals ? (target * p).toFixed(decimals) : String(Math.round(target * p))
  if (numText.includes(',')) shown = Number(shown).toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
  const capFit = caption.trim() ? fitText(ctx, caption, r.w, Math.min(r.h * 0.3, S * 0.12), { max: S * 0.044, min: S * 0.026, maxLines: 2, lineH: 1.3, family: st.font, weight: 700, balance: true }) : null
  const capH = capFit ? capFit.lines.length * capFit.size * capFit.lineH : 0
  const capGap = capFit ? S * 0.035 : 0
  const barH = Math.max(2, S * 0.007)
  let size = Math.min(S * 0.26, (r.h - capH - capGap) / 1.08)
  const unitScale = 0.42
  const measure = (s: number): number => {
    ctx.font = fontString({ family: 'sans', size: s, weight: 900 })
    const a = textWidth(ctx, `${prefix}${numText ? target.toFixed(decimals) : ''}`)
    ctx.font = fontString({ family: st.font, size: s * unitScale, weight: 800 })
    return a + textWidth(ctx, suffix) + s * 0.06
  }
  const wNow = measure(size)
  if (wNow > r.w * 0.94) size *= (r.w * 0.94) / wNow
  const a = clamp01(age / 0.25)
  if (a <= 0) return
  const numBlock = size * 0.76 + size * 0.16 + barH
  const blockTop = r.y + Math.max(0, (r.h - numBlock - capGap - capH) / 2)
  ctx.save()
  ctx.globalAlpha *= a
  const total = measure(size)
  const x0 = r.x + (r.w - total) / 2
  ctx.font = fontString({ family: 'sans', size, weight: 900 })
  ctx.textBaseline = 'alphabetic'
  ctx.textAlign = 'left'
  ctx.fillStyle = P.accent
  const base = blockTop + size * 0.76
  ctx.fillText(`${prefix}${shown}`, x0, base)
  const nw = textWidth(ctx, `${prefix}${numText ? target.toFixed(decimals) : ''}`)
  ctx.font = fontString({ family: st.font, size: size * unitScale, weight: 800 })
  ctx.fillStyle = P.ink
  ctx.fillText(suffix, x0 + nw + size * 0.06, base)
  const barY = base + size * 0.16
  ctx.fillStyle = P.line
  ctx.fillRect(x0, barY, total, barH)
  ctx.fillStyle = P.accent
  ctx.fillRect(x0, barY, total * p, barH)
  ctx.restore()
  if (capFit) {
    ctx.save()
    ctx.globalAlpha *= clamp01((age - 0.4) / 0.35)
    ctx.font = fontString({ family: st.font, size: capFit.size, weight: 700 })
    const top = barY + barH + capGap
    capFit.lines.forEach((line, j) => drawLine(ctx, line, r.x + r.w / 2, top + capFit.size * capFit.lineH * (j + 0.5), capFit.size, 'center', { ink: P.ink, accent: P.accent, ...emph(P, 1) }))
    ctx.restore()
  }
}

/** 柱状图：柱子依次长高（最后一根强调色），顶上数值，底下名字 */
function drawBars(ctx: Ctx, r: MtRect, labels: string[], values: string, age: number, P: Pal, st: St): void {
  const S = st.S
  const nums = values
    .split(/[,，、|\s]+/)
    .map((v) => Number(v))
    .filter((v) => Number.isFinite(v))
  const n = Math.min(6, Math.max(nums.length, labels.length))
  if (!n) return
  const vals = Array.from({ length: n }, (_, i) => Math.max(0, nums[i] ?? 0))
  const max = Math.max(1e-6, ...vals)
  const labelH = S * 0.06
  const valueH = S * 0.05
  const area = { x: r.x, y: r.y + valueH, w: r.w, h: Math.max(8, r.h - labelH - valueH) }
  const slot = area.w / n
  const bw = Math.min(S * 0.13, slot * 0.56)
  ctx.save()
  ctx.fillStyle = P.line
  ctx.fillRect(area.x, area.y + area.h, area.w, Math.max(1, S * 0.002))
  for (let i = 0; i < n; i += 1) {
    const g = easeOutCubic(clamp01((age - i * 0.15) / 0.6))
    if (g <= 0) continue
    const h = (vals[i] / max) * area.h * g
    const x = area.x + slot * (i + 0.5) - bw / 2
    const y = area.y + area.h - h
    rrPath(ctx, x, y, bw, Math.max(1, h), Math.min(bw * 0.18, S * 0.012))
    ctx.fillStyle = i === n - 1 ? P.accent : P.box
    ctx.fill()
    if (i !== n - 1) {
      ctx.lineWidth = Math.max(1, S * 0.002)
      ctx.strokeStyle = P.line
      ctx.stroke()
    }
    ctx.font = fontString({ family: 'sans', size: S * 0.032, weight: 800 })
    ctx.fillStyle = i === n - 1 ? P.accent : P.ink
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    if (g > 0.6) ctx.fillText(String(Math.round(vals[i] * g * 10) / 10), x + bw / 2, y - valueH * 0.45)
    const lab = (labels[i] ?? '').trim()
    if (lab) {
      ctx.font = fontString({ family: st.font, size: Math.min(S * 0.03, slot * 0.22), weight: 700 })
      ctx.fillStyle = P.ink
      let shown = lab
      while (shown.length > 1 && textWidth(ctx, shown) > slot * 0.95) shown = shown.slice(0, -1)
      ctx.fillText(shown, x + bw / 2, area.y + area.h + labelH * 0.55)
    }
  }
  ctx.restore()
}

/** 对比：左边（✗，暗）和右边（✓，强调色）两块，从两边滑进来，中间一个 VS */
function drawCompare(ctx: Ctx, r: MtRect, items: string[], age: number, P: Pal, st: St): void {
  const S = st.S
  const left = (items[0] ?? '').trim()
  const right = (items[1] ?? '').trim()
  if (!left && !right) return
  const stack = r.w / r.h < 1.05
  const gap = S * 0.05
  const boxes: MtRect[] = stack
    ? [
      { x: r.x, y: r.y, w: r.w, h: (r.h - gap) / 2 },
      { x: r.x, y: r.y + (r.h + gap) / 2, w: r.w, h: (r.h - gap) / 2 }
    ]
    : [
      { x: r.x, y: r.y, w: (r.w - gap) / 2, h: r.h },
      { x: r.x + (r.w + gap) / 2, y: r.y, w: (r.w - gap) / 2, h: r.h }
    ]
    ;[left, right].forEach((text, i) => {
      const p = easeOutCubic(clamp01((age - i * 0.3) / 0.4))
      if (p <= 0) return
      const b = boxes[i] as MtRect
      const good = i === 1
      ctx.save()
      ctx.globalAlpha *= p
      const off = (1 - p) * S * 0.06 * (i === 0 ? -1 : 1)
      ctx.translate(stack ? 0 : off, stack ? off : 0)
      rrPath(ctx, b.x, b.y, b.w, b.h, Math.min(S * 0.03, b.h * 0.2))
      ctx.fillStyle = P.box
      ctx.fill()
      ctx.lineWidth = Math.max(1.5, S * 0.003)
      ctx.strokeStyle = good ? P.accent : P.line
      ctx.stroke()
      const mark = Math.min(b.w, b.h) * 0.22
      const mx = b.x + b.w / 2
      const my = b.y + b.h * 0.32
      ctx.lineWidth = Math.max(3, mark * 0.16)
      ctx.lineCap = 'round'
      ctx.strokeStyle = good ? P.accent : P.muted
      ctx.beginPath()
      if (good) {
        ctx.moveTo(mx - mark * 0.45, my)
        ctx.lineTo(mx - mark * 0.1, my + mark * 0.35)
        ctx.lineTo(mx + mark * 0.5, my - mark * 0.35)
      } else {
        ctx.moveTo(mx - mark * 0.38, my - mark * 0.38)
        ctx.lineTo(mx + mark * 0.38, my + mark * 0.38)
        ctx.moveTo(mx + mark * 0.38, my - mark * 0.38)
        ctx.lineTo(mx - mark * 0.38, my + mark * 0.38)
      }
      ctx.stroke()
      const tr = { x: b.x + b.w * 0.08, y: b.y + b.h * 0.56, w: b.w * 0.84, h: b.h * 0.38 }
      const fit = fitText(ctx, text, tr.w, tr.h, { max: S * 0.046, min: S * 0.024, maxLines: 2, lineH: 1.28, family: st.font, weight: 800 })
      ctx.font = fontString({ family: st.font, size: fit.size, weight: 800 })
      const top = tr.y + (tr.h - fit.lines.length * fit.size * fit.lineH) / 2
      fit.lines.forEach((line, j) => drawLine(ctx, line, tr.x + tr.w / 2, top + fit.size * fit.lineH * (j + 0.5), fit.size, 'center', { ink: good ? P.ink : P.muted, accent: P.accent }))
      ctx.restore()
    })
  const vp = clamp01((age - 0.5) / 0.3)
  if (vp > 0) {
    const rad = gap * 0.62
    ctx.save()
    ctx.globalAlpha *= vp
    ctx.beginPath()
    ctx.arc(r.x + r.w / 2, r.y + r.h / 2, rad * easeOutBack(vp), 0, Math.PI * 2)
    ctx.fillStyle = P.accent
    ctx.fill()
    ctx.font = fontString({ family: 'sans', size: rad * 0.8, weight: 900 })
    ctx.fillStyle = P.onAccent
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('VS', r.x + r.w / 2, r.y + r.h / 2 + rad * 0.04)
    ctx.restore()
  }
}

/** 金句：大引号（强调色宋体）+ 宋体句子 */
function drawQuote(ctx: Ctx, r: MtRect, text: string, age: number, P: Pal, st: St): void {
  const S = st.S
  if (!text.trim() || r.w < 8 || r.h < 8) return
  const qs = Math.min(S * 0.15, r.h * 0.36)
  const a = clamp01(age / 0.3)
  if (a <= 0) return
  ctx.save()
  ctx.globalAlpha *= a
  ctx.font = fontString({ family: 'serif', size: qs, weight: 900 })
  ctx.fillStyle = P.accent
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
  ctx.fillText('“', r.x, r.y)
  ctx.restore()
  drawSentence(ctx, { x: r.x + qs * 0.5, y: r.y + qs * 0.42, w: r.w - qs * 0.5, h: r.h - qs * 0.42 }, text, age - 0.1, P, st, true)
}

// ── 素材 ─────────────────────────────────────────────────────────────

/** 素材按 cover / contain 放进框（不裁切，调用方自己 clip） */
function mediaBox(src: SplitPaintSource, r: MtRect, fit: 'cover' | 'contain', push = 1): SplitBox {
  const sw = Math.max(1, src.srcW ?? r.w)
  const sh = Math.max(1, src.srcH ?? r.h)
  const k = (fit === 'contain' ? Math.min(r.w / sw, r.h / sh) : Math.max(r.w / sw, r.h / sh)) * push
  const w = sw * k
  const h = sh * k
  return { x: r.x + (r.w - w) / 2, y: r.y + (r.h - h) / 2, w, h }
}

function placeholder(ctx: Ctx, r: MtRect, P: Pal, st: St, radius: number): void {
  const S = st.S
  ctx.save()
  rrPath(ctx, r.x, r.y, r.w, r.h, radius)
  ctx.fillStyle = P.box
  ctx.fill()
  ctx.setLineDash([S * 0.016, S * 0.012])
  ctx.lineWidth = Math.max(1.5, S * 0.0026)
  ctx.strokeStyle = P.muted
  ctx.stroke()
  ctx.setLineDash([])
  ctx.font = fontString({ family: 'sans', size: Math.min(S * 0.03, r.w * 0.09), weight: 600 })
  ctx.fillStyle = P.muted
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('素材放置区', r.x + r.w / 2, r.y + r.h / 2)
  ctx.restore()
}

/**
 * 一格素材：full 铺满整个画面 / bleed 贴边铺满这一格（不加框）/ circle 裁成圆 / 其余圆角框 + 投影 + 细边（framed 浮窗白边）。
 * 铺满的素材在这一段里慢慢推近（push 1 → 1.06）。下面有说明时留一行字。
 */
function drawMedia(ctx: Ctx, slot: MtSlotGeom, W: number, H: number, src: SplitPaintSource | null, fit: 'cover' | 'contain', caption: string, P: Pal, st: St, kb: number): void {
  const S = st.S
  if (slot.full || slot.bleed) {
    const r: MtRect = slot.full ? { x: 0, y: 0, w: W, h: H } : slot
    ctx.save()
    ctx.beginPath()
    ctx.rect(r.x, r.y, r.w, r.h)
    ctx.clip()
    if (src) {
      ctx.globalAlpha *= src.opacity
      src.paint(ctx, mediaBox(src, r, 'cover', st.push ? 1 + 0.06 * kb : 1))
      applyTone(ctx, r, st.tone)
    } else {
      ctx.fillStyle = P.box
      ctx.fillRect(r.x, r.y, r.w, r.h)
      ctx.font = fontString({ family: 'sans', size: S * 0.03, weight: 600 })
      ctx.fillStyle = P.muted
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText('素材放置区', r.x + r.w / 2, r.y + r.h / 2)
    }
    ctx.restore()
    return
  }
  const capSize = S * 0.03
  const capH = caption.trim() ? capSize * 1.9 : 0
  const fr: MtRect = { x: slot.x, y: slot.y, w: slot.w, h: Math.max(8, slot.h - capH) }
  if (slot.circle) {
    const d = Math.min(fr.w, fr.h)
    const g: MtHostGeom = { x: fr.x + (fr.w - d) / 2, y: fr.y + (fr.h - d) / 2, w: d, h: d, r: [{ rx: d / 2, ry: d / 2 }, { rx: d / 2, ry: d / 2 }, { rx: d / 2, ry: d / 2 }, { rx: d / 2, ry: d / 2 }], shape: 'circle' }
    frameUnder(ctx, g, st, 1, P.box)
    ctx.save()
    shapePath(ctx, g)
    ctx.clip()
    if (src) {
      ctx.globalAlpha *= src.opacity
      src.paint(ctx, mediaBox(src, g, 'cover'))
      applyTone(ctx, g, st.tone)
    }
    ctx.restore()
    frameOver(ctx, g, st, 1)
  } else {
    const radius = Math.min(S * 0.028 * st.roundK, fr.w / 6, fr.h / 6)
    const g = rectGeom(fr, radius)
    if (src) {
      // 素材卡：跟着样式的投影；浮在主画面上的小窗（framed）再加样式的边框
      frameUnder(ctx, g, slot.framed ? st : { ...st, frame: 'none' }, 1, P.box)
      ctx.save()
      rrPath(ctx, fr.x, fr.y, fr.w, fr.h, radius)
      ctx.clip()
      ctx.globalAlpha *= src.opacity
      src.paint(ctx, mediaBox(src, fr, fit, fit === 'cover' && st.push ? 1 + 0.04 * kb : 1))
      applyTone(ctx, fr, st.tone)
      ctx.restore()
      if (slot.framed) frameOver(ctx, g, st, 1)
    } else placeholder(ctx, fr, P, st, radius)
  }
  if (capH) {
    const fit2 = fitText(ctx, caption, slot.w, capH, { max: capSize, min: S * 0.022, maxLines: 1, lineH: 1.5, family: st.font, weight: 700 })
    ctx.font = fontString({ family: st.font, size: fit2.size, weight: 700 })
    if (fit2.lines[0]) drawLine(ctx, fit2.lines[0], slot.x + slot.w / 2, fr.y + fr.h + capH * 0.58, fit2.size, 'center', { ink: P.ink, accent: P.accent })
  }
}

// ── 窗口边框 / 投影（主画面浮窗、素材小窗共用，画法跟着样式） ─────────────────

const rectGeom = (r: MtRect, radius: number): MtHostGeom => {
  const c = { rx: radius, ry: radius }
  return { ...r, r: [c, c, c, c], shape: radius > 0 ? 'round' : 'rect' }
}

/** 形状往外扩 d（bottom = 底边再多扩一点：拍立得的宽下边） */
function grow(g: MtHostGeom, d: number, bottom = 0): MtHostGeom {
  const c = (k: MtCorner): MtCorner => (k.rx > 0 && k.ry > 0 ? { rx: k.rx + d, ry: k.ry + d } : { rx: 0, ry: 0 })
  return { ...g, x: g.x - d, y: g.y - d, w: g.w + 2 * d, h: g.h + 2 * d + bottom, r: [c(g.r[0]), c(g.r[1]), c(g.r[2]), c(g.r[3])] }
}

const frameColor = (st: St, fallback: string): string =>
  st.borderColor === 'accent' ? st.th.accent : st.borderColor === 'ink' ? st.th.ink : st.borderColor === 'white' ? '#ffffff' : fallback

/** 贴纸 / 漫画 / 拍立得这几种边框是「先垫一块大一圈的底」：底的形状 */
function outlineOf(g: MtHostGeom, st: St): { geom: MtHostGeom; fill: string } | null {
  const S = st.S
  const b = Math.max(0.3, st.border)
  if (st.frame === 'sticker') return { geom: grow(g, S * 0.013 * b), fill: '#ffffff' }
  if (st.frame === 'comic') return { geom: grow(g, S * 0.008 * b), fill: st.th.ink }
  if (st.frame === 'polaroid') {
    const roundish = g.r[2].rx > g.w * 0.3
    return { geom: grow(g, S * 0.018, roundish ? 0 : S * 0.06), fill: '#fbf7ef' }
  }
  return null
}

/** 窗口下面那一层：投影（柔和 / 实色错位 / 外发光）+ 垫底的大一圈底 */
function frameUnder(ctx: Ctx, g: MtHostGeom, st: St, a: number, back: string): void {
  if (a <= 0.01) return
  const S = st.S
  const out = outlineOf(g, st)
  const base = out?.geom ?? g
  ctx.save()
  if (st.shadowKind === 'hard') {
    ctx.globalAlpha *= a
    ctx.translate(S * 0.016, S * 0.016)
    shapePath(ctx, base)
    ctx.fillStyle = st.th.alt ?? st.th.ink
    ctx.fill()
  } else if (st.shadowKind === 'glow') {
    ctx.shadowColor = withAlpha(st.th.accent, 0.85 * a)
    ctx.shadowBlur = S * 0.06
    shapePath(ctx, base)
    ctx.fillStyle = back
    ctx.fill()
  } else if (st.shadowKind === 'soft' && st.shadow > 0) {
    ctx.shadowColor = `rgba(0,0,0,${((0.18 + 0.3 * st.shadow) * a).toFixed(3)})`
    ctx.shadowBlur = S * 0.045
    ctx.shadowOffsetY = S * 0.014
    shapePath(ctx, base)
    ctx.fillStyle = back
    ctx.fill()
  }
  ctx.restore()
  if (out) {
    ctx.save()
    ctx.globalAlpha *= a
    shapePath(ctx, out.geom)
    ctx.fillStyle = out.fill
    ctx.fill()
    ctx.restore()
  }
}

/** 窗口上面那一层：描边（实线 / 细线 / 双线 / 虚线 / 霓虹 / 取景框角） */
function frameOver(ctx: Ctx, g: MtHostGeom, st: St, a: number): void {
  if (st.border <= 0 || a <= 0.01) return
  const S = st.S
  const b = st.border
  const accent = st.th.accent
  ctx.save()
  ctx.globalAlpha *= a
  ctx.lineJoin = 'round'
  switch (st.frame) {
    case 'solid':
      shapePath(ctx, g)
      ctx.lineWidth = Math.max(1.5, S * 0.009 * b)
      ctx.strokeStyle = frameColor(st, '#ffffff')
      ctx.stroke()
      break
    case 'thin':
      shapePath(ctx, g)
      ctx.lineWidth = Math.max(1.2, S * 0.0035 * b)
      ctx.strokeStyle = frameColor(st, accent)
      ctx.stroke()
      break
    case 'double':
      shapePath(ctx, g)
      ctx.lineWidth = Math.max(1, S * 0.003 * b)
      ctx.strokeStyle = frameColor(st, accent)
      ctx.stroke()
      shapePath(ctx, grow(g, S * 0.013))
      ctx.lineWidth = Math.max(1, S * 0.0022 * b)
      ctx.stroke()
      break
    case 'dashed':
      shapePath(ctx, grow(g, S * 0.01))
      ctx.setLineDash([S * 0.02, S * 0.013])
      ctx.lineCap = 'round'
      ctx.lineWidth = Math.max(1.5, S * 0.006 * b)
      ctx.strokeStyle = frameColor(st, accent)
      ctx.stroke()
      break
    case 'glow':
      ctx.shadowColor = accent
      ctx.shadowBlur = S * 0.035
      shapePath(ctx, g)
      ctx.lineWidth = Math.max(1.5, S * 0.006 * b)
      ctx.strokeStyle = frameColor(st, accent)
      ctx.stroke()
      ctx.stroke()
      break
    case 'brackets': {
      shapePath(ctx, g)
      ctx.lineWidth = Math.max(1, S * 0.002)
      ctx.strokeStyle = withAlpha(frameColor(st, accent), 0.4)
      ctx.stroke()
      const o = grow(g, S * 0.016)
      const L = Math.min(o.w, o.h) * 0.16
      ctx.lineWidth = Math.max(2, S * 0.006 * b)
      ctx.strokeStyle = frameColor(st, accent)
      ctx.lineCap = 'square'
      ctx.beginPath()
      const cs: Array<[number, number, number, number]> = [
        [o.x, o.y, 1, 1],
        [o.x + o.w, o.y, -1, 1],
        [o.x + o.w, o.y + o.h, -1, -1],
        [o.x, o.y + o.h, 1, -1]
      ]
      for (const [x, y, sx, sy] of cs) {
        ctx.moveTo(x + sx * L, y)
        ctx.lineTo(x, y)
        ctx.lineTo(x, y + sy * L)
      }
      ctx.stroke()
      break
    }
    case 'comic':
      shapePath(ctx, g)
      ctx.lineWidth = Math.max(1, S * 0.002)
      ctx.strokeStyle = st.th.ink
      ctx.stroke()
      break
    default:
      break
  }
  ctx.restore()
}

// ── 主画面 ───────────────────────────────────────────────────────────

type FaceBox = { x: number; y: number; w: number; h: number }

/**
 * 主画面取景：body = 0 时按人脸推近（脸放在窗口水平正中、46% 高处；圆 / 椭圆里脸高约 40%，大窗约 34%），
 * body = 1 时整个画面铺满（整屏）；中间按 body 插值，切换时不跳。不会小于铺满，最多推近到铺满的 2.6 倍。
 */
function personBox(src: SplitPaintSource, g: MtRect, round: boolean, zoom: number, faceBox: FaceBox | undefined, body: number): SplitBox {
  const srcW = Math.max(1, src.srcW ?? g.w)
  const srcH = Math.max(1, src.srcH ?? g.h)
  // 不是真人的角色（角色主播的水果）：整只装进窗口（整屏时按铺满），不按真人脸的比例推近（见 subjectFit.ts）
  if (src.face?.body) {
    const fit = bodyFitBox(srcW, srcH, g, src.face.body, false, zoom, round)
    if (body <= 0) return fit
    const cover = Math.max(g.w / srcW, g.h / srcH) * zoom
    const full = { x: g.x + (g.w - srcW * cover) / 2, y: g.y + (g.h - srcH * cover) / 2, w: srcW * cover, h: srcH * cover }
    const k = clamp01(body)
    return { x: lerp(fit.x, full.x, k), y: lerp(fit.y, full.y, k), w: lerp(fit.w, full.w, k), h: lerp(fit.h, full.h, k) }
  }
  const cover = Math.max(g.w / srcW, g.h / srcH)
  const portrait = srcH >= srcW
  const marked = faceBox && faceBox.w > 0 && faceBox.h > 0 ? faceBox : src.face && src.face.w > 0 && src.face.h > 0 ? src.face : null
  const face = marked ?? { x: 0.5 - (portrait ? 0.17 : 0.09), y: portrait ? 0.24 : 0.16, w: portrait ? 0.34 : 0.18, h: portrait ? 0.2 : 0.34 }
  // 脸高按窗口的「有效高」算：瘦高的竖窗按宽度折算（不然脸会被推到占满整个窗宽）
  const frac = lerp(round ? 0.4 : g.h > g.w * 1.35 ? 0.3 : 0.34, 0.06, clamp01(body))
  const want = (frac * Math.min(g.h, g.w * 1.25)) / Math.max(1, face.h * srcH)
  let s = clamp(want, cover, cover * 2.6)
  if (marked && body < 0.9) {
    const room = Math.max(0.05, Math.min(face.x + face.w / 2, 1 - face.x - face.w / 2))
    s = Math.max(s, Math.min(g.w / (2 * room * srcW), s * 1.2))
  }
  s *= zoom
  const w = srcW * Math.max(s, cover)
  const h = srcH * Math.max(s, cover)
  const fx = (face.x + face.w / 2) * w
  const fy = (face.y + face.h / 2) * h
  const x = clamp(g.x + g.w / 2 - fx, g.x + g.w - w, g.x)
  const center = g.y + g.h * lerp(0.46, 0.3, clamp01(body)) - fy
  const top = g.y + g.h * (round ? 0.127 : 0.078) - Math.max(0, face.y - face.h * 0.35) * h
  const bottom = g.y + g.h * 0.93 - (face.y + face.h * 1.07) * h
  const framed = top <= bottom ? clamp(center, top, bottom) : (top + bottom) * 0.5
  const y = clamp(lerp(framed, center, clamp01((body - 0.6) / 0.4)), g.y + g.h - h, g.y)
  return { x, y, w, h }
}

/**
 * 角色主播的水果（主画面带着透明版 cut）：窗口里画透明版，按窗口形状把整只（连垂着的手）装进去，后面是主画面底色 ——
 * 带背景的主画面要盖满窗口，上下分屏的横条、圆窗里只装得下一张脸。
 * 整屏（body → 1）时换回带背景的主画面、按铺满；两份是同一次渲染出来的、逐帧对齐，取景按同一个框插值，换的时候不跳。
 */
function paintFruitHost(ctx: Ctx, g: MtHostGeom, host: SplitPaintSource, cut: SplitPaintSource, body: SubjectBody, round: boolean, zoom: number, bodyK: number): void {
  const srcW = Math.max(1, cut.srcW ?? host.srcW ?? g.w)
  const srcH = Math.max(1, cut.srcH ?? host.srcH ?? g.h)
  const fit = bodyFitBox(srcW, srcH, g, body, true, zoom, round)
  // 版式的 body：整屏 1，各种窗口 0.2–0.5（给真人用的「露多少身子」）；水果在窗口里一律整只装，只有接近整屏才换成铺满
  const t = clamp01((bodyK - 0.6) / 0.4)
  const k = t * t * (3 - 2 * t)
  const cover = Math.max(g.w / srcW, g.h / srcH) * zoom
  const full = { x: g.x + (g.w - srcW * cover) / 2, y: g.y + (g.h - srcH * cover) / 2, w: srcW * cover, h: srcH * cover }
  const box: BodyBox =
    k <= 0
      ? fit
      : {
        x: lerp(fit.x, full.x, k),
        y: lerp(fit.y, full.y, k),
        w: lerp(fit.w, full.w, k),
        h: lerp(fit.h, full.h, k),
        ...(fit.fadeBottom ? { fadeBottom: fit.fadeBottom * (1 - k) } : {}),
        ...(fit.fadeTop ? { fadeTop: fit.fadeTop * (1 - k) } : {})
      }
  if (k > 0) {
    ctx.save()
    ctx.globalAlpha *= k
    host.paint(ctx, box)
    ctx.restore()
  }
  if (k < 0.999) paintBody(ctx, cut, box, bodyCutSides(box, g, body))
}

function drawHost(ctx: Ctx, g: MtHostGeom, src: SplitPaintSource | null, st: St, f: MtFrame, faceBox: FaceBox | undefined, cut: SplitPaintSource | null = null): void {
  const framed = clamp01(f.framed)
  frameUnder(ctx, g, st, framed, st.th.hostBack)
  ctx.save()
  shapePath(ctx, g)
  ctx.clip()
  ctx.fillStyle = st.th.hostBack
  ctx.fillRect(g.x, g.y, g.w, g.h)
  if (src) {
    ctx.globalAlpha *= src.opacity
    const round = g.shape === 'circle' || g.shape === 'oval'
    const body = cut?.face?.body ?? src.face?.body
    if (cut && body) paintFruitHost(ctx, g, src, cut, body, round, st.zoom, f.body)
    // 按遮罩自己的外框取景（不是主画面格）：圆放在宽格里时直径 = 格的短边，按整格铺满会推得过近、只剩鼻子嘴
    else src.paint(ctx, personBox(src, g, round, st.zoom, faceBox, f.body))
    applyTone(ctx, g, st.tone)
  }
  ctx.restore()
  frameOver(ctx, g, st, framed)
}

/**
 * 分屏交界的强调色分隔线：只画真正把画面切开的那条边（主画面占满整宽时画上 / 下边，占满整高时画左 / 右边）；
 * 浮窗、整屏不画。主画面从通栏缩成小窗时跟着宽度淡掉，不会在小窗外面描出一个方框。
 */
function drawDivider(ctx: Ctx, f: MtFrame, W: number, H: number, st: St): void {
  if (!st.divider || f.under) return
  const k = 1 - clamp01(f.framed)
  const r = f.hostSlot
  if (k <= 0.01 || (r.w >= W - 2 && r.h >= H - 2)) return
  const wide = clamp01((r.w / W - 0.94) / 0.06)
  const tall = clamp01((r.h / H - 0.94) / 0.06)
  const t = Math.max(2, st.S * 0.006)
  ctx.save()
  ctx.fillStyle = st.th.accent
  if (wide > 0.01) {
    ctx.globalAlpha = k * wide
    if (r.y > 2) ctx.fillRect(r.x, r.y - t / 2, r.w, t)
    if (r.y + r.h < H - 2) ctx.fillRect(r.x, r.y + r.h - t / 2, r.w, t)
  }
  if (tall > 0.01) {
    ctx.globalAlpha = k * tall
    if (r.x > 2) ctx.fillRect(r.x - t / 2, r.y, t, r.h)
    if (r.x + r.w < W - 2) ctx.fillRect(r.x + r.w - t / 2, r.y, t, r.h)
  }
  ctx.restore()
}

// ── 底 ───────────────────────────────────────────────────────────────

const bgCache = new Map<string, HTMLCanvasElement>()
let blurCanvas: HTMLCanvasElement | null = null

function themeBackground(W: number, H: number, th: Theme): HTMLCanvasElement | null {
  const key = `${W}x${H}|${th.name}`
  const hit = bgCache.get(key)
  if (hit) return hit
  const c = makeCanvas(W, H)
  const ctx = c?.getContext('2d')
  if (!c || !ctx) return null
  const g = ctx.createLinearGradient(0, 0, W * 0.4, H)
  g.addColorStop(0, th.bg)
  g.addColorStop(1, th.bg2)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)
  const S = Math.min(W, H)
  const vg = ctx.createRadialGradient(W / 2, H * 0.45, S * 0.2, W / 2, H / 2, Math.hypot(W, H) * 0.62)
  vg.addColorStop(0, 'rgba(0,0,0,0)')
  vg.addColorStop(1, th.dark ? 'rgba(0,0,0,0.38)' : 'rgba(60,40,20,0.1)')
  ctx.fillStyle = vg
  ctx.fillRect(0, 0, W, H)
  while (bgCache.size >= 3) {
    const oldest = bgCache.keys().next().value as string
    const old = bgCache.get(oldest)
    if (old) old.width = 1
    bgCache.delete(oldest)
  }
  bgCache.set(key, c)
  return c
}

/** 主画面虚化：先缩到 1/24 画进小画布、再放大回来（便宜的大半径模糊），压暗一点再叠一层主题色 */
function paintBackground(ctx: Ctx, W: number, H: number, st: St, host: SplitPaintSource | null): void {
  if (st.bg !== 'theme' && host) {
    if (st.bg === 'blur') {
      const sw = Math.max(8, Math.round(W / 24))
      const sh = Math.max(8, Math.round(H / 24))
      if (!blurCanvas) blurCanvas = makeCanvas(sw, sh)
      const bctx = blurCanvas?.getContext('2d')
      if (blurCanvas && bctx) {
        if (blurCanvas.width !== sw || blurCanvas.height !== sh) {
          blurCanvas.width = sw
          blurCanvas.height = sh
        }
        bctx.clearRect(0, 0, sw, sh)
        host.paint(bctx, mediaBox(host, { x: 0, y: 0, w: sw, h: sh }, 'cover', 1.15))
        ctx.save()
        ctx.imageSmoothingEnabled = true
        ctx.imageSmoothingQuality = 'high'
        ctx.drawImage(blurCanvas, 0, 0, W, H)
        ctx.fillStyle = 'rgba(0,0,0,0.34)'
        ctx.fillRect(0, 0, W, H)
        ctx.globalAlpha = 0.22
        ctx.fillStyle = st.th.bg
        ctx.fillRect(0, 0, W, H)
        ctx.globalAlpha = 1
        applyTone(ctx, { x: 0, y: 0, w: W, h: H }, st.tone)
        ctx.restore()
        return
      }
    } else {
      ctx.save()
      host.paint(ctx, mediaBox(host, { x: 0, y: 0, w: W, h: H }, 'cover'))
      applyTone(ctx, { x: 0, y: 0, w: W, h: H }, st.tone)
      ctx.fillStyle = 'rgba(0,0,0,0.58)'
      ctx.fillRect(0, 0, W, H)
      ctx.restore()
      return
    }
  }
  const bg = themeBackground(W, H, st.th)
  if (bg) ctx.drawImage(bg, 0, 0)
  else {
    ctx.fillStyle = st.th.bg
    ctx.fillRect(0, 0, W, H)
  }
}

// ── 一段的内容 ───────────────────────────────────────────────────────

/** 进场：从主画面让开的那一侧出来（擦除 / 滑入 / 缩放 / 淡入）；返回 false = 还没开始 */
function enter(ctx: Ctx, r: MtRect, f: MtFrame, age: number, st: St, W: number, H: number): boolean {
  if (age <= 0) return false
  const p = easeOutCubic(clamp01(age / 0.45))
  const hostFull = f.hostSlot.w >= W - 2 && f.hostSlot.h >= H - 2
  const hc = hostFull ? { x: r.x + r.w / 2, y: H * 1.2 } : { x: f.host.x + f.host.w / 2, y: f.host.y + f.host.h / 2 }
  let dx = r.x + r.w / 2 - hc.x
  let dy = r.y + r.h / 2 - hc.y
  const len = Math.hypot(dx, dy)
  if (len < 1) {
    dx = 0
    dy = -1
  } else {
    dx /= len
    dy /= len
  }
  switch (st.reveal) {
    case 'wipe': {
      ctx.globalAlpha *= clamp01(p * 3)
      // 擦完就不再裁：底板的投影、气泡尾巴、贴纸边都伸出格子外面一点
      if (p < 0.999) {
        const m = st.S * 0.06
        const R = { x: r.x - m, y: r.y - m, w: r.w + 2 * m, h: r.h + 2 * m }
        ctx.beginPath()
        if (Math.abs(dx) > Math.abs(dy)) {
          const w = R.w * p
          ctx.rect(dx > 0 ? R.x : R.x + R.w - w, R.y, w, R.h)
        } else {
          const h = R.h * p
          ctx.rect(R.x, dy > 0 ? R.y : R.y + R.h - h, R.w, h)
        }
        ctx.clip()
      }
      break
    }
    case 'slide':
      ctx.globalAlpha *= p
      ctx.translate(-dx * st.S * 0.08 * (1 - p), -dy * st.S * 0.08 * (1 - p))
      break
    case 'zoom': {
      const s = lerp(0.82, 1, easeOutBack(clamp01(age / 0.45)))
      ctx.globalAlpha *= p
      ctx.translate(r.x + r.w / 2, r.y + r.h / 2)
      ctx.scale(s, s)
      ctx.translate(-(r.x + r.w / 2), -(r.y + r.h / 2))
      break
    }
    default:
      ctx.globalAlpha *= p
  }
  return true
}

/** 压暗渐变（文字叠在画面上） */
function scrimBehind(ctx: Ctx, slot: MtRect, st: St, W: number): void {
  const S = st.S
  const ext = S * 0.1
  const top = Math.max(0, slot.y - ext)
  const bottom = slot.y + slot.h + ext
  const g = ctx.createLinearGradient(0, top, 0, bottom)
  const near = slot.y < S * 0.5
  g.addColorStop(0, `rgba(0,0,0,${near ? 0.62 : 0})`)
  g.addColorStop(0.55, 'rgba(0,0,0,0.52)')
  g.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, top, W, bottom - top)
}

/**
 * 文字格的底（叠在素材 / 主画面上的格才垫底板），画法跟着样式：
 * card 卡片 / glass 毛玻璃（半透明 + 高光 + 亮边）/ note 便签（直角 + 一截胶带）/ bubble 对话气泡（尾巴指向主画面）/
 * outline 描边框 / tag 直角标签（左边一条强调色）/ plain 不垫底板（改成压暗渐变、白字）。
 * 返回字该排在哪里、用哪套字色。
 */
function textBacking(ctx: Ctx, slot: MtSlotGeom, st: St, W: number, f: MtFrame, base: Pal): { r: MtRect; P: Pal } {
  const S = st.S
  if (slot.scrim) {
    scrimBehind(ctx, slot, st, W)
    return { r: slot, P: picPal(st) }
  }
  if (!slot.panel && !slot.framed) return { r: slot, P: base }
  const kind = st.panel
  const th = st.th
  if (kind === 'plain') {
    scrimBehind(ctx, slot, st, W)
    return { r: slot, P: picPal(st) }
  }
  const sharp = kind === 'note' || kind === 'tag'
  const radius = sharp ? Math.min(S * 0.006, slot.w / 8) : Math.min(S * 0.03 * Math.max(0.3, st.roundK), slot.w / 5, slot.h / 5)
  const g = rectGeom(slot, radius)
  const panelSt: St = { ...st, frame: slot.framed ? st.frame : 'none' }
  const fill = kind === 'outline' ? withAlpha(th.bg, 0.86) : kind === 'glass' && /^#/.test(th.card) ? withAlpha(th.card, 0.62) : th.card
  frameUnder(ctx, g, panelSt, 1, fill)
  ctx.save()
  if (kind === 'bubble') {
    // 尾巴：从离主画面最近的那条边伸出去
    const hc = f.under ? { x: slot.x + slot.w / 2, y: slot.y + slot.h + S } : { x: f.host.x + f.host.w / 2, y: f.host.y + f.host.h / 2 }
    const dx = (hc.x - (slot.x + slot.w / 2)) / slot.w
    const dy = (hc.y - (slot.y + slot.h / 2)) / slot.h
    const tl = S * 0.045
    const tw = S * 0.035
    ctx.beginPath()
    if (Math.abs(dx) > Math.abs(dy)) {
      const ex = dx > 0 ? slot.x + slot.w : slot.x
      const ty = clamp(hc.y, slot.y + radius + tw, slot.y + slot.h - radius - tw)
      ctx.moveTo(ex, ty - tw / 2)
      ctx.lineTo(ex + (dx > 0 ? tl : -tl), ty + tw * 0.2)
      ctx.lineTo(ex, ty + tw / 2)
    } else {
      const ey = dy > 0 ? slot.y + slot.h : slot.y
      const tx = clamp(hc.x, slot.x + radius + tw, slot.x + slot.w - radius - tw)
      ctx.moveTo(tx - tw / 2, ey)
      ctx.lineTo(tx + tw * 0.2, ey + (dy > 0 ? tl : -tl))
      ctx.lineTo(tx + tw / 2, ey)
    }
    ctx.closePath()
    ctx.fillStyle = fill
    ctx.fill()
  }
  rrPath(ctx, slot.x, slot.y, slot.w, slot.h, radius)
  ctx.fillStyle = fill
  ctx.fill()
  if (kind === 'glass') {
    const hl = ctx.createLinearGradient(0, slot.y, 0, slot.y + slot.h)
    hl.addColorStop(0, th.dark ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.55)')
    hl.addColorStop(0.45, 'rgba(255,255,255,0)')
    ctx.fillStyle = hl
    ctx.fill()
    ctx.lineWidth = Math.max(1, S * 0.0018)
    ctx.strokeStyle = th.dark ? 'rgba(255,255,255,0.35)' : 'rgba(255,255,255,0.9)'
    ctx.stroke()
  } else if (kind === 'outline') {
    ctx.lineWidth = Math.max(1.5, S * 0.003)
    ctx.strokeStyle = th.accent
    ctx.stroke()
  } else if (kind === 'tag') {
    ctx.fillStyle = th.accent
    ctx.fillRect(slot.x, slot.y, Math.max(3, S * 0.012), slot.h)
  } else if (kind === 'note') {
    // 一截斜着的胶带
    const tw = Math.min(slot.w * 0.32, S * 0.2)
    ctx.save()
    ctx.translate(slot.x + slot.w / 2, slot.y)
    ctx.rotate(-0.06)
    ctx.fillStyle = withAlpha(th.alt ?? th.accent, 0.55)
    ctx.fillRect(-tw / 2, -S * 0.02, tw, S * 0.04)
    ctx.restore()
  }
  ctx.restore()
  if (slot.framed) frameOver(ctx, g, st, 1)
  const pad = Math.min(S * 0.04, slot.w * 0.08, slot.h * 0.12) + (kind === 'tag' ? S * 0.008 : 0)
  return { r: { x: slot.x + pad, y: slot.y + pad, w: slot.w - pad * 2, h: slot.h - pad * 2 }, P: themePal(st, true) }
}

function drawTextPart(ctx: Ctx, r0: MtRect, state: MtState, age: number, P: Pal, st: St, chipsShare: boolean): void {
  let r = r0
  if (state.lb) {
    const lh = drawLabel(ctx, r, state.lb, P, st, clamp01(age / 0.25))
    r = { x: r.x, y: r.y + lh + st.S * 0.012, w: r.w, h: r.h - lh - st.S * 0.012 }
  }
  const words = state.w ?? []
  switch (state.k) {
    case 'word':
      drawWord(ctx, r, state.tx ?? words[0] ?? '', age, P, st)
      break
    case 'sentence':
      if (chipsShare && words.length) {
        const top: MtRect = { ...r, h: r.h * 0.62 }
        drawSentence(ctx, top, state.tx ?? '', age, P, st)
        drawChips(ctx, { x: r.x, y: r.y + r.h * 0.66, w: r.w, h: r.h * 0.34 }, words, age - 0.3, P, st)
      } else drawSentence(ctx, r, state.tx ?? '', age, P, st)
      break
    case 'keywords':
      if (words.length <= 1) drawWord(ctx, r, words[0] ?? state.tx ?? '', age, P, st)
      else drawChips(ctx, r, words, age, P, st)
      break
    case 'list':
      drawRows(ctx, r, words, age, P, st, false)
      break
    case 'media':
      // 素材 + 文字的版式：文字格里放说明句（或关键词）
      if (state.tx) drawSentence(ctx, r, state.tx, age, P, st)
      else if (words.length) drawChips(ctx, r, words, age, P, st)
      break
    case 'mg':
      switch (state.mg ?? 'steps') {
        case 'steps':
          drawSteps(ctx, r, words, age, P, st)
          break
        case 'counter':
          drawCounter(ctx, r, state.n ?? '', state.tx ?? '', age, P, st)
          break
        case 'bars':
          drawBars(ctx, r, words, state.n ?? '', age, P, st)
          break
        case 'checklist':
          drawRows(ctx, r, words, age, P, st, true)
          break
        case 'compare':
          drawCompare(ctx, r, words, age, P, st)
          break
        case 'quote':
          drawQuote(ctx, r, state.tx ?? '', age, P, st)
          break
      }
      break
    default:
      break
  }
}

type StateView = { state: MtState; geom: MtGeom; age: number; since: number; dur: number }

function mediaOf(state: MtState, sources: SplitPaintSource[]): SplitPaintSource | null {
  const ids = state.m ? [state.m, ...(state.mx ?? [])] : []
  return ids.length ? sources.find((s) => Boolean(s.clipId) && ids.includes(s.clipId as string)) ?? null : null
}

/** 画一段的内容。layer：'full' 只画整屏素材；'rest' 画其余的格 */
function drawStateLayer(ctx: Ctx, v: StateView, f: MtFrame, layer: 'full' | 'rest', alpha: number, sources: SplitPaintSource[], st: St, W: number, H: number): void {
  if (v.state.k === 'host' || (alpha <= 0.002 && f.mediaMix === undefined)) return
  const placed = placeParts(v.state, v.geom)
  const kb = clamp01(v.since / Math.max(0.5, v.dur))
  const picBg = st.bg !== 'theme'
  const basePal = picBg ? picPal(st) : themePal(st)
  const draw = (slot: MtSlotGeom, paint: () => void): void => {
    ctx.save()
    const swap = slot === placed.media && f.mediaMix !== undefined
    const weight = swap ? (v.state === f.cur.state ? f.mediaMix! : 1) : alpha
    ctx.globalAlpha *= weight
    const r = slot.full ? { x: 0, y: 0, w: W, h: H } : slot
    if (weight > 0 && (swap || enter(ctx, r, f, v.age, st, W, H))) paint()
    ctx.restore()
  }
  if (placed.media) {
    const slot = placed.media
    if ((layer === 'full') === Boolean(slot.full)) {
      const src = mediaOf(v.state, sources)
      const P = slot.full || slot.bleed ? picPal(st) : basePal
      draw(slot, () => drawMedia(ctx, slot, W, H, src, v.state.fit ?? 'cover', placed.caption ? v.state.tx ?? '' : '', P, st, kb))
    }
  }
  if (layer === 'full') return
  if (placed.text) {
    const slot = placed.text
    draw(slot, () => {
      const { r, P } = textBacking(ctx, slot, st, W, f, basePal)
      drawTextPart(ctx, r, v.state, v.age, P, st, placed.chipsShare)
    })
  }
  if (placed.chips && v.state.w?.length) {
    const slot = placed.chips
    draw(slot, () => {
      const { r, P } = textBacking(ctx, slot, st, W, f, basePal)
      drawChips(ctx, r, v.state.w ?? [], v.age - 0.3, P, st)
    })
  }
}

// ── 字幕 ─────────────────────────────────────────────────────────────

function drawSub(ctx: Ctx, r: MtRect, text: string, alpha: number, st: St): void {
  const S = st.S
  if (!text.trim() || alpha <= 0) return
  const fit = fitText(ctx, text, r.w * 0.94, r.h * 0.9, { max: S * 0.043 * st.subScale, min: S * 0.026, maxLines: r.w < S * 0.6 ? 3 : 2, lineH: 1.3, family: 'sans', weight: 700, balance: true })
  ctx.save()
  ctx.globalAlpha *= alpha
  ctx.font = fontString({ family: 'sans', size: fit.size, weight: 700 })
  const lh = fit.size * fit.lineH
  const total = fit.lines.length * lh
  const top = r.y + (r.h - total) / 2
  const cx = r.x + r.w / 2
  const widest = Math.max(...fit.lines.map((l) => textWidth(ctx, tokText(l))))
  const padX = fit.size * 0.6
  const padY = fit.size * 0.22
  const th = st.th
  const sub = st.subStyle
  if (sub === 'box' || sub === 'pill') {
    rrPath(ctx, cx - widest / 2 - padX, top - padY, widest + padX * 2, total + padY * 2, sub === 'pill' ? (total + padY * 2) / 2 : fit.size * 0.4)
    ctx.fillStyle = sub === 'pill' ? th.accent : 'rgba(0,0,0,0.58)'
    ctx.fill()
  } else if (sub === 'band') {
    // 强调色横条：铺满字幕位置的宽，左边一截深一点的色块
    ctx.fillStyle = th.accent
    ctx.fillRect(r.x, top - padY, r.w, total + padY * 2)
    ctx.fillStyle = 'rgba(0,0,0,0.18)'
    ctx.fillRect(r.x, top - padY, Math.max(4, st.S * 0.012), total + padY * 2)
  }
  const on = th.onAccent ?? '#ffffff'
  fit.lines.forEach((line, i) => {
    const cy = top + lh * (i + 0.5)
    if (sub === 'stroke') {
      ctx.save()
      ctx.lineJoin = 'round'
      ctx.lineWidth = Math.max(2, fit.size * 0.16)
      ctx.strokeStyle = 'rgba(0,0,0,0.85)'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.strokeText(tokText(line), cx, cy)
      ctx.restore()
    }
    const plainOnTheme = sub === 'plain' && st.bg === 'theme'
    const filled = sub === 'band' || sub === 'pill'
    drawLine(ctx, line, cx, cy, fit.size, 'center', {
      ink: filled ? on : plainOnTheme ? th.ink : '#ffffff',
      accent: filled ? th.alt && th.alt !== th.accent ? th.alt : on : plainOnTheme ? th.accent : th.hot
    })
  })
  ctx.restore()
}

// ── 没有方案时：轮着演示 ──────────────────────────────────────────────

const DEMO_STEP = 2.4
const DEMO_MEDIA = '__mt_demo_media__'

function demoPlan(W: number, H: number, pinned: string, template: MtTemplate | null): MtPlan {
  const land = W / Math.max(1, H) > 1.25
  if (pinned !== 'auto') {
    return { v: 1, s: [{ t: 0, k: 'media', ly: pinned, m: DEMO_MEDIA, tx: '重点句放这里，**关键**的字强调' }] }
  }
  if (template) {
    // 模板的演示内容，版式从模板优先轮的那几个里挑
    const states: MtState[] = template.demo.map((d, i) => ({
      t: i * DEMO_STEP,
      k: d.k,
      ly: '',
      ...(d.tx ? { tx: d.tx } : {}),
      ...(d.w ? { w: [...d.w] } : {}),
      ...(d.mg ? { mg: d.mg } : {}),
      ...(d.n ? { n: d.n } : {}),
      ...(d.media || d.k === 'media' ? { m: DEMO_MEDIA } : {})
    }))
    const ids = pickMotionLayouts(
      states.map((s) => ({ hold: holdOf(s), kind: s.k, ...(s.w?.length ? { items: s.w.length } : {}) })),
      W,
      H,
      undefined,
      template.layouts
    )
    return { v: 1, s: states.map((s, i) => ({ ...s, ly: ids[i] ?? 'full' })) }
  }
  const seq: Array<Omit<MtState, 't'>> = [
    { k: 'sentence', ly: land ? 'left-half' : 'bottom-half', tx: '今天聊一个\n**很实用**的方法' },
    { k: 'media', ly: 'pip-circle-br', m: DEMO_MEDIA },
    { k: 'keywords', ly: land ? 'circle-left' : 'circle-top', w: ['专注', '成长', '复利'] },
    { k: 'media', ly: land ? 'mix-left-host-stack' : 'mid-media-top', m: DEMO_MEDIA, tx: '素材 + **一句说明**' },
    { k: 'word', ly: 'mix-host-full-scrim', tx: '重点' },
    { k: 'list', ly: land ? 'right-card' : 'top-half', w: ['先定目标', '再拆步骤', '每天复盘'] },
    { k: 'media', ly: land ? 'mix-lr-seam' : 'mix-l-br', m: DEMO_MEDIA, tx: '混合版式' },
    { k: 'mg', ly: 'pip-rect-br', mg: 'counter', n: '99元', tx: '才九十九元' }
  ]
  return { v: 1, s: seq.map((s, i) => ({ ...s, t: i * DEMO_STEP })) }
}

/** 主画面片段：方案里记着的那几段优先（最上面那条）；对不上就用最下面一条不是素材（也不是角色透明版）的 */
function pickHost(plan: MtPlan, sources: SplitPaintSource[], demo: boolean): SplitPaintSource | null {
  if (!sources.length) return null
  if (!demo && plan.h?.length) {
    const ids = new Set(plan.h)
    const hit = sources.filter((s) => s.clipId && ids.has(s.clipId)).sort((a, b) => (a.lane ?? 1) - (b.lane ?? 1))
    if (hit.length) return hit[hit.length - 1] as SplitPaintSource
  }
  const mats = new Set([...plan.s.flatMap((s) => [s.m, ...(s.mx ?? [])]), ...(plan.hc ?? [])].filter(Boolean))
  const rest = sources.filter((s) => !s.clipId || !mats.has(s.clipId)).sort((a, b) => (a.lane ?? 1) - (b.lane ?? 1))
  return rest[0] ?? null
}

/** 主画面是角色主播的水果时它的透明版（工具放在主画面上面一条轨、逐帧对齐）；这一刻不在就没有 */
function pickHostCut(plan: MtPlan, sources: SplitPaintSource[], demo: boolean): SplitPaintSource | null {
  if (demo || !plan.hc?.length) return null
  const ids = new Set(plan.hc)
  const hit = sources.filter((s) => s.clipId && ids.has(s.clipId)).sort((a, b) => (a.lane ?? 1) - (b.lane ?? 1))
  return hit[hit.length - 1] ?? null
}

// ── 入口 ─────────────────────────────────────────────────────────────

export function paintMotionTalk(
  dest: CanvasRenderingContext2D,
  width: number,
  height: number,
  sources: SplitPaintSource[],
  values: MotionValues,
  time: number,
  frameSec = 0,
  duration = Infinity
): void {
  dest.save()
  dest.globalCompositeOperation = 'source-over'
  dest.filter = 'none'
  dest.globalAlpha = 1
  try {
    const W = width
    const H = height
    const st = styleOf(values, W, H)
    const stored = decodeMotionTalkPlan(values.plan)
    const thumb = sources.length > 0 && !sources.some((s) => s.clipId)
    const demo = !stored || !stored.s.length || thumb
    const ordered = [...sources].sort((a, b) => (a.lane ?? 1) - (b.lane ?? 1))
    const pinned = strParam(values, 'layout', 'auto')
    const plan = demo ? demoPlan(W, H, MT_LAYOUTS.some((l) => l.id === pinned) ? pinned : 'auto', st.template) : (stored as MtPlan)
    const cycle = DEMO_STEP * plan.s.length
    const t = demo ? (plan.s.length > 1 ? time % cycle : time) + (frameSec || 0) / 2 : time + (frameSec || 0) / 2
    const frameIndex = Math.floor(time / (frameSec > 0 ? frameSec : 1 / 30))
    const host = pickHost(plan, ordered, demo)
    const hostCut = host ? pickHostCut(plan, ordered, demo) : null
    const mediaSources = demo
      ? ordered.filter((s) => s !== host).map((s, i) => ({ ...s, clipId: DEMO_MEDIA + i }))
      : sources
    if (demo && mediaSources.length) {
      // 有多个素材镜头时按轨道依次演示。共用临时 ID 会让 find 永远选中第一条素材。
      let index = 0
      for (const state of plan.s) {
        if (state.m === DEMO_MEDIA) state.m = DEMO_MEDIA + (index++ % mediaSources.length)
      }
    }
    paintBackground(dest, W, H, st, host)
    // 样式的背景装饰：只画在主题底上（主画面虚化 / 压暗铺底时不画）
    if (st.bg === 'theme' || !host) paintDeco(dest, W, H, st.deco, st.th, t, st.decor)
    const f = motionFrameAt(W, H, plan, t, st.trans, st.ease, st.roundK, demo ? (plan.s.length > 1 ? cycle : Infinity) : duration)
    if (!f) return
    // 每段自己的取景（工具在这一段中间量的人脸框）；换版式时跟着窗口从上一段的取景挪过去
    const boxOf = (s: MtState | undefined): FaceBox | undefined => {
      if (demo || !host) return undefined
      if (!s?.fb || (s.fc && s.fc !== host.clipId)) return host.face ?? undefined
      return { x: s.fb[0], y: s.fb[1], w: s.fb[2], h: s.fb[3] }
    }
    const curBox = boxOf(f.cur.state)
    const fromBox = f.move < 1 && f.cur.index > 0 ? boxOf(plan.s[f.cur.index - 1]) : undefined
    const faceBox = curBox && fromBox ? { x: lerp(fromBox.x, curBox.x, f.move), y: lerp(fromBox.y, curBox.y, f.move), w: lerp(fromBox.w, curBox.w, f.move), h: lerp(fromBox.h, curBox.h, f.move) } : curBox
    const cur: StateView = f.cur
    const prev: StateView | null = f.prev ?? null
    const prevAlpha = f.prev?.alpha ?? 0
    // 整屏素材在最下面（主画面小窗盖在它上面）
    if (prev) drawStateLayer(dest, { ...prev, age: Math.max(prev.age, 30) }, f, 'full', prevAlpha, mediaSources, st, W, H)
    drawStateLayer(dest, cur, f, 'full', 1, mediaSources, st, W, H)
    if (f.under) drawHost(dest, f.host, host, st, f, faceBox, hostCut)
    if (prev) drawStateLayer(dest, { ...prev, age: Math.max(prev.age, 30) }, f, 'rest', prevAlpha, mediaSources, st, W, H)
    drawStateLayer(dest, cur, f, 'rest', 1, mediaSources, st, W, H)
    if (!f.under) {
      drawHost(dest, f.host, host, st, f, faceBox, hostCut)
      drawDivider(dest, f, W, H, st)
    }
    // 整体叠层（宽银幕黑边 / 暗角 / 颗粒 / 扫描线）在内容上面、字幕下面
    paintOverlays(dest, W, H, st.overlay, t, frameIndex)
    if (st.subtitles && !demo) {
      const cue = motionCueAt(plan, t)
      if (cue) {
        // 有宽银幕黑边时字幕别压到黑边外面去
        const lb = st.overlay.includes('letterbox') ? letterboxHeight(W, H) : 0
        const sub = lb && f.sub.y + f.sub.h > H - lb ? { ...f.sub, y: Math.min(f.sub.y, H - lb - f.sub.h - st.S * 0.01) } : f.sub
        drawSub(dest, sub, cue.text, cue.alpha, st)
      }
    }
  } finally {
    dest.restore()
  }
}
