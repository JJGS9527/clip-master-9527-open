/**
 * 三维动效 风格8「发布会大字」的画法工具箱（零件在 fxEb7KeyText / fxEb7KeyDemo / fxEb7KeyPack，注册在 fxEb7Key.ts）。
 *
 * 画风对标产品发布会和官网首屏：大面积留白（#f5f5f7 浅灰 / 纯黑），一种字色，大字逐字从模糊里浮出、逐字往上散去；
 * 强调只用两种手段：反色的黑胶囊，和一条「蓝 → 紫 → 橙」的渐变（AI 那几个字、进度条、发光描边）。
 * 卡片是白底大圆角 + 很淡的长投影 + 发丝描边；入场一律 expo-out、退场 power2-in，不弹、不抖、不转。
 * 动作语言照着 resources/mg/examples/saas-keynote-type.html（3D 产品镜头「发布会大字」）拆出来：
 * wordsIn / wordsOut、眉题字距收拢、滚轮词、胶囊词、照片长成满屏、缩略图带纵深飞进来，改成画布零件，时间线上能直接改字。
 *
 * 约定同风格6（fxEb7SaasKit）：尺寸按短边 / 60（u）算；随机一律 hash()；只用 source-over 合成。
 */
import type { MotionParamDef, MotionValues } from './motionParams'
import type { MotionSoundCue } from './motionSound'
import { B, C, R, Sel } from './fxWgKit'
import {
  EZ,
  H,
  TAU,
  c01,
  coverImg,
  colorParam,
  drawTok,
  fillR,
  gradX,
  ico,
  layoutText,
  lerp,
  mix,
  rrect,
  setF,
  shadowOff,
  shadowOn,
  str,
  strokeR,
  type Ctx,
  type FontKind,
  type Laid,
  type Pal,
  type Sx
} from './fxEb7SaasKit'

// ── 缓动（对照 GSAP 的名字） ─────────────────────────────────────────

/** power2.in：退场 */
export const p2in = (t: number): number => {
  const x = c01(t)
  return x * x
}
/** power3.inOut：滚轮换格 */
export const p3io = (t: number): number => {
  const x = c01(t)
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2
}
/** expo.inOut：照片长成满屏 */
export const expoIo = (t: number): number => {
  const x = c01(t)
  if (x <= 0) return 0
  if (x >= 1) return 1
  return x < 0.5 ? Math.pow(2, 20 * x - 10) / 2 : (2 - Math.pow(2, -20 * x + 10)) / 2
}
/** sine.out / sine.inOut */
export const sineOut = (t: number): number => Math.sin((c01(t) * Math.PI) / 2)
export const sineIo = (t: number): number => -(Math.cos(Math.PI * c01(t)) - 1) / 2
/** back.out(s)：胶囊撑开、图标转正（GSAP 同款） */
export const backOut =
  (s = 1.7) =>
    (t: number): number => {
      const x = c01(t) - 1
      return x * x * ((s + 1) * x + s) + 1
    }

// ── 配色 ─────────────────────────────────────────────────────────────

export type KPal = Pal & {
  /** 反色胶囊的底 / 字 */
  chip: string
  chipFg: string
  /** 分隔线、竖线（比 line 重一点） */
  hair: string
  /** 「灯暗下去」时盖的颜色 */
  night: string
}

export const K_THEMES: Array<{ id: string; cn: string; dark: boolean; bg: string; bg2: string }> = [
  { id: 'light', cn: '发布会浅灰（#f5f5f7，默认）', dark: false, bg: '#f5f5f7', bg2: '#ffffff' },
  { id: 'white', cn: '纯白', dark: false, bg: '#ffffff', bg2: '#f5f5f7' },
  { id: 'dark', cn: '发布会黑场（纯黑）', dark: true, bg: '#000000', bg2: '#161617' },
  { id: 'graphite', cn: '石墨（深灰）', dark: true, bg: '#101012', bg2: '#1c1c1f' }
]

export function kPal(v: MotionValues): KPal {
  const id = str(v, 'theme', 'light')
  const th = K_THEMES.find((t) => t.id === id) ?? K_THEMES[0]
  const a1 = colorParam(v, 'accent', '#2d6bff')
  const a2 = colorParam(v, 'accent2', '#ff6a3d')
  // 第三色：两色中间偏紫（「蓝 → 紫 → 橙」那条 AI 渐变的中段）
  const a3 = mix(mix(a1, a2, 0.5), '#b25cff', 0.62)
  if (th.dark)
    return {
      id: th.id,
      dark: true,
      bg: th.bg,
      bg2: th.bg2,
      fg: '#f5f5f7',
      fg2: 'rgba(245,245,247,0.74)',
      mute: '#86868b',
      card: '#161618',
      card2: '#1d1d1f',
      line: 'rgba(255,255,255,0.11)',
      line2: 'rgba(255,255,255,0.07)',
      a1,
      a2,
      a3,
      ok: '#30d158',
      warn: '#ffd60a',
      bad: '#ff453a',
      shadow: 'rgba(0,0,0,0.6)',
      chip: '#f5f5f7',
      chipFg: '#000000',
      hair: 'rgba(255,255,255,0.18)',
      night: '#000000'
    }
  return {
    id: th.id,
    dark: false,
    bg: th.bg,
    bg2: th.bg2,
    fg: '#1d1d1f',
    fg2: 'rgba(29,29,31,0.74)',
    mute: '#86868b',
    card: '#ffffff',
    card2: '#fbfbfd',
    line: 'rgba(0,0,0,0.08)',
    line2: 'rgba(0,0,0,0.05)',
    a1,
    a2,
    a3,
    ok: '#34c759',
    warn: '#ff9f0a',
    bad: '#ff3b30',
    shadow: 'rgba(0,0,0,0.11)',
    chip: '#1d1d1f',
    chipFg: '#ffffff',
    hair: 'rgba(0,0,0,0.14)',
    night: '#07080c'
  }
}

/** AI 渐变（横向） */
export function aiGrad(c: Ctx, pal: Pal, x0: number, x1: number): CanvasGradient {
  return gradX(c, x0, Math.max(x0 + 1, x1), [pal.a1, pal.a3, pal.a2])
}

// ── 公共参数 ─────────────────────────────────────────────────────────

export const P_KTHEME: MotionParamDef = Sel(
  'theme',
  '配色',
  'look',
  'light',
  K_THEMES.map((t) => [t.id, t.cn])
)
export const P_KACCENT: MotionParamDef = C('accent', '主色（渐变起点）', '#2d6bff')
export const P_KACCENT2: MotionParamDef = C('accent2', '辅色（渐变终点）', '#ff6a3d')
export const P_KDRIFT: MotionParamDef = R('drift', '镜头慢推（0 = 不动）', 'transform', 0, 1, 0.05, 0.4)
export const P_KFILL: MotionParamDef = B('fill', '铺满底色（盖住下面的画面）', 'look', false)
/** 铺满底色时开头淡进来要几秒（前面压着转场时工具写 0：转场正中已经整屏盖住，直接铺满） */
export const P_KFILLIN: MotionParamDef = { ...R('fillIn', '底色淡入（秒）', 'anim', 0, 1, 0.05, 0.4), hidden: true }

/** 胶囊 / 落版 / 卡片可选的图标 */
export const ICON_OPTIONS: Array<[string, string]> = [
  ['scissors', '剪刀'],
  ['sparkles', '星光（AI）'],
  ['wand', '魔法棒'],
  ['music', '音乐'],
  ['bolt', '闪电'],
  ['captions', '字幕'],
  ['clock', '时钟'],
  ['moon', '月亮'],
  ['microphone', '话筒'],
  ['player-play', '播放'],
  ['check', '对勾'],
  ['film', '胶片'],
  ['rocket', '火箭'],
  ['heart', '爱心']
]

// ── 零件定义 ─────────────────────────────────────────────────────────

/** 面板分类：大字文字 / MG 演示 / 背景与转场 */
export type KeyCat = 'text' | 'demo' | 'pack'

export type KSx = Sx & {
  pal: KPal
  /** 退场开始以后过了几秒（还没到退场时是负数）/ 退场一共几秒 */
  o: number
  ex: number
  /** 第 i 个（共 n 个）字的退场进度 0..1：逐字错开往上散去 */
  out: (i: number, n: number, dur?: number) => number
  /** 整个画面的宽高、这块区域在画面里的左上角（要盖满整个画面的东西用） */
  fw: number
  fh: number
  bx: number
  by: number
}

export type KeyDesign = {
  id: string
  cn: string
  note: string
  cat: KeyCat
  /** 默认时长（秒） */
  sec: number
  /** 画完整的那一刻（缩略图取这一帧） */
  still: number
  /** 入场要多久（片段比它短时整条时间轴等比压缩），默认 still */
  build?: number
  /** bg 铺满的背景 / tr 转场（铺满，自己收尾）/ ov 叠在上面的小件 */
  role?: 'bg' | 'tr' | 'ov'
  /** 'self'：零件自己逐字退场（大字类）；默认整体「模糊 + 缩一点 + 淡出」 */
  exit?: 'self' | 'fade'
  /** 不按区域，铺满整个画面（满屏照片、角标） */
  full?: boolean
  params: MotionParamDef[]
  sounds: MotionSoundCue[]
  draw: (sx: KSx) => void
}

// ── 字号 ─────────────────────────────────────────────────────────────

/** 大字字号（1080p 横屏 ≈ 112px、竖屏 ≈ 100px，和发布会大字模板一致） */
export const BIG = (sx: Sx, f = 1): number => sx.u * (sx.P ? 5.6 : 6.2) * f
/** 大字最大行宽 */
export const MAXW = (sx: Sx, f = 1): number => sx.w * (sx.P ? 0.84 : 0.8) * f

// ── 逐字浮现 / 散去的大字 ─────────────────────────────────────────────

export type WordsO = {
  size: number
  weight?: number
  /** 第几秒开始、每个字错开、每个字走多久（默认 0 / 0.07 / 0.9，expo-out） */
  at?: number
  st?: number
  dur?: number
  /** 入场时的模糊、下移（em） */
  blur?: number
  dy?: number
  maxW?: number
  lines?: number
  align?: CanvasTextAlign
  lh?: number
  ls?: number
  font?: FontKind
  /** 普通字颜色（默认主文字色） */
  color?: string
  /** 重点词（**词**）：默认 AI 渐变；写颜色就用颜色 */
  hi?: string
  a?: number
  /** 退场：'auto' 跟着片段结尾逐字散去（默认）/ 'none' 不退 / 数字 = 入场时间轴第几秒开始散去 */
  outAt?: number | 'auto' | 'none'
  /** 太长时均分成几行（默认开）：一行放得下就缩一点放一行，放不下按两三行均分，不留孤字 */
  balance?: boolean
}

/** 去掉 ** 和 / 之后的纯文字宽度 */
function plainWidth(c: Ctx, s: string, size: number, weight: number, font: FontKind | undefined, ls: number): number {
  setF(c, size, weight, font, ls)
  const w = c.measureText(s.replace(/\*\*/g, '')).width
  setF(c, size, weight, font, 0)
  return w
}

/**
 * 一段大字逐字从模糊里浮出（发布会大字的 wordsIn：blur 0.2em、下移 0.14em、错开 0.07 秒、expo-out），
 * 退场逐字往上、变糊、透明（wordsOut）。y = 整块的竖向中心，返回排版结果（box 是外框）。
 */
/**
 * 均分折行：一行放得下（或稍微超一点，横屏 ≤ 1.32 倍、竖屏 ≤ 1.1 倍）就缩字号放一行；
 * 放不下按两三行均分（每行差不多长，不留孤字）。写了 / 或换行的不动。
 */
export function fitLines(sx: Sx, s: string, o: { size: number; weight?: number; maxW: number; lines: number; ls?: number; font?: FontKind }): { size: number; maxW: number; lines: number; text: string } {
  let { size, maxW, lines } = o
  if (/[\n/]/.test(s.replace(/\/\//g, ''))) return { size, maxW, lines, text: s }
  const weight = o.weight ?? 700
  const ls = o.ls ?? -0.01
  const w0 = plainWidth(sx.c, s, size, weight, o.font, ls)
  if (w0 > maxW && w0 <= maxW * (sx.P ? 1.1 : 1.32)) size *= (maxW / w0) * 0.995
  else if (w0 > maxW) {
    // 两行能放下时优先在中间附近的逗号 / 顿号后面断（「AI 剪辑的时代，/来了。」），不把一个词劈成两半
    if (w0 <= maxW * 2.05) {
      const marks = [...s.matchAll(/[，、；：,;:]/g)].map((m) => (m.index ?? 0) + 1).filter((i) => i > 1 && i < s.length - 1)
      let best = -1
      let bestScore = Infinity
      for (const i of marks) {
        const a = plainWidth(sx.c, s.slice(0, i), size, weight, o.font, ls)
        const b = plainWidth(sx.c, s.slice(i), size, weight, o.font, ls)
        if (a > maxW || b > maxW) continue
        const score = Math.abs(a - b)
        if (score < bestScore) {
          bestScore = score
          best = i
        }
      }
      if (best > 0) return { size, maxW, lines: Math.max(lines, 2), text: `${s.slice(0, best)}/${s.slice(best).trimStart()}` }
    }
    const rows = Math.ceil(w0 / maxW)
    lines = Math.max(lines, rows)
    maxW = Math.min(maxW, (w0 / rows) * 1.1)
  }
  return { size, maxW, lines, text: s }
}

export function words(sx: KSx, s: string, x: number, y: number, o: WordsO): Laid {
  const { pal } = sx
  const c = sx.c
  const weight = o.weight ?? 700
  const ls = o.ls ?? -0.01
  let size = o.size
  let maxW = o.maxW ?? MAXW(sx)
  let lines = o.lines ?? 3
  if (o.balance !== false) ({ size, maxW, lines, text: s } = fitLines(sx, s, { size, weight, maxW, lines, ls, font: o.font }))
  const L = layoutText(sx, s, x, y, { size, weight, maxW, lines, align: o.align ?? 'center', lh: o.lh ?? 1.18, ls, font: o.font })
  const n = L.toks.length
  const at = o.at ?? 0
  const st = o.st ?? 0.07
  const dur = o.dur ?? 0.9
  const blur = o.blur ?? 0.2
  const dy = o.dy ?? 0.14
  // 渐变只铺在这一行的重点词上（从第一个重点字到最后一个），蓝 → 紫 → 橙走完整一遍
  const grads = new Map<number, CanvasGradient>()
  const hiOf = (line: number): string | CanvasGradient => {
    if (o.hi) return o.hi
    let g = grads.get(line)
    if (!g) {
      let x0 = Infinity
      let x1 = -Infinity
      for (const t of L.toks)
        if (t.line === line && t.hi) {
          x0 = Math.min(x0, t.x)
          x1 = Math.max(x1, t.x + t.w)
        }
      if (!Number.isFinite(x0)) x0 = x1 = L.rows[line]?.x ?? 0
      g = aiGrad(c, pal, x0, Math.max(x1, x0 + L.size * 1.2))
      grads.set(line, g)
    }
    return g
  }
  for (const t of L.toks) {
    const kin = EZ.out(c01((sx.T - at - t.i * st) / dur))
    if (kin <= 0.002) continue
    let ko = 0
    if (typeof o.outAt === 'number') ko = p2in(c01((sx.T - o.outAt - t.i * 0.02) / 0.4))
    else if (o.outAt !== 'none') ko = sx.out(t.i, n)
    if (ko >= 0.998) continue
    drawTok(sx, t, L.size, {
      weight,
      ls,
      font: o.font,
      fill: t.hi ? hiOf(t.line) : (o.color ?? pal.fg),
      dy: (1 - kin) * dy * L.size - ko * 0.16 * L.size,
      blur: (1 - kin) * blur * L.size + ko * 0.09 * L.size,
      a: kin * (1 - ko) * (o.a ?? 1)
    })
  }
  return L
}

/** 一行字带入场 / 退场（k 入场进度、ko 退场进度），左 / 中 / 右对齐 */
export function inText(
  sx: Sx,
  s: string,
  x: number,
  y: number,
  o: { size: number; weight?: number; k: number; ko?: number; fill?: string | CanvasGradient; align?: CanvasTextAlign; blur?: number; dy?: number; ls?: number; font?: FontKind; a?: number; maxW?: number }
): number {
  if (!s) return 0
  const ko = o.ko ?? 0
  const a = o.k * (1 - ko) * (o.a ?? 1)
  if (a <= 0.003) return 0
  const { c } = sx
  c.save()
  c.globalAlpha *= c01(a)
  const b = (1 - o.k) * o.size * (o.blur ?? 0.15) + ko * o.size * 0.09
  if (b > 0.35) c.filter = `blur(${b.toFixed(1)}px)`
  let size = o.size
  setF(c, size, o.weight ?? 700, o.font ?? 'ui', o.ls ?? -0.01)
  let w = c.measureText(s).width
  if (o.maxW && w > o.maxW) {
    size *= o.maxW / w
    setF(c, size, o.weight ?? 700, o.font ?? 'ui', o.ls ?? -0.01)
    w = o.maxW
  }
  c.textAlign = o.align ?? 'left'
  c.textBaseline = 'middle'
  c.fillStyle = o.fill ?? sx.pal.fg
  c.fillText(s, x, y + (1 - o.k) * o.size * (o.dy ?? 0.19) - ko * o.size * 0.16)
  c.restore()
  return w
}

/** 一行小字：淡入 + 从模糊里出来（at 秒开始），片段结尾跟着散去 */
export function softText(
  sx: KSx,
  s: string,
  x: number,
  y: number,
  o: { size: number; weight?: number; at?: number; dur?: number; color?: string; align?: CanvasTextAlign; maxW?: number; ls?: number; a?: number; noOut?: boolean }
): number {
  if (!s) return 0
  const k = EZ.out(c01((sx.T - (o.at ?? 0)) / (o.dur ?? 0.9)))
  return inText(sx, s, x, y, { size: o.size, weight: o.weight ?? 500, k, ko: o.noOut ? 0 : sx.out(1, 2), fill: o.color ?? sx.pal.fg, align: o.align ?? 'center', blur: 0.3, dy: 0.4, ls: o.ls ?? 0, a: o.a, maxW: o.maxW })
}

/** 字距拉开的小字（眉题）：ls 是字距（em），按视觉宽度居中（最后一个字后面的字距不算） */
export function spaced(sx: Sx, s: string, x: number, y: number, o: { size: number; weight?: number; ls?: number; color: string; a?: number; blur?: number; align?: 'left' | 'center' | 'right' }): number {
  const a = o.a ?? 1
  if (!s || a <= 0.003) return 0
  const { c } = sx
  const ls = o.ls ?? 0
  c.save()
  c.globalAlpha *= c01(a)
  if (o.blur && o.blur > 0.35) c.filter = `blur(${o.blur.toFixed(1)}px)`
  setF(c, o.size, o.weight ?? 500, 'ui', ls)
  const w = c.measureText(s).width - ls * o.size
  c.textAlign = 'left'
  c.textBaseline = 'middle'
  c.fillStyle = o.color
  const x0 = o.align === 'left' ? x : o.align === 'right' ? x - w : x - w / 2
  c.fillText(s, x0, y)
  c.restore()
  return w
}

/** 眉题：字距从 0.9em 收拢到 0.5em、从模糊里出来（发布会大字的 #kicker） */
export function kicker(sx: KSx, s: string, x: number, y: number, o: { size: number; at?: number; color?: string; outAt?: number }): void {
  const k = EZ.out(c01((sx.T - (o.at ?? 0)) / 1.2))
  const ko = o.outAt === undefined ? sx.out(0, 1) : p2in(c01((sx.T - o.outAt) / 0.4))
  spaced(sx, s, x, y, { size: o.size, weight: 500, ls: lerp(0.9, 0.5, k), color: o.color ?? sx.pal.mute, a: k * (1 - ko), blur: (1 - k) * o.size * 0.2 + ko * o.size * 0.2 })
}

// ── 数字 ─────────────────────────────────────────────────────────────

/** 里程表数字的总宽（数字等宽） */
export function odoWidth(c: Ctx, s: string, size: number, weight = 700): number {
  setF(c, size, weight, 'num')
  const dw = c.measureText('0').width
  return Array.from(s).reduce((a, ch) => a + (/\d/.test(ch) ? dw : c.measureText(ch).width), 0)
}

/**
 * 里程表数字：每一位数字竖着滚上来（左边先停，奇数位多滚一圈），非数字的字淡入。返回总宽。
 */
export function odometer(
  sx: Sx,
  s: string,
  x: number,
  y: number,
  o: { size: number; weight?: number; at?: number; dur?: number; st?: number; fill: string | CanvasGradient; align?: 'left' | 'center' | 'right'; a?: number; ko?: number }
): number {
  const { c } = sx
  const weight = o.weight ?? 700
  const total = odoWidth(c, s, o.size, weight)
  const a0 = (o.a ?? 1) * (1 - (o.ko ?? 0))
  if (a0 <= 0.003) return total
  setF(c, o.size, weight, 'num')
  const dw = c.measureText('0').width
  const chars = Array.from(s)
  let px = o.align === 'center' ? x - total / 2 : o.align === 'right' ? x - total : x
  const lh = o.size * 1.12
  const at = o.at ?? 0
  const dur = o.dur ?? 1.3
  const st = o.st ?? 0.1
  c.save()
  c.globalAlpha *= c01(a0)
  c.beginPath()
  c.rect(px - o.size, y - lh * 0.56, total + o.size * 2, lh * 1.12)
  c.clip()
  if ((o.ko ?? 0) > 0.02) c.filter = `blur(${((o.ko ?? 0) * o.size * 0.1).toFixed(1)}px)`
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillStyle = o.fill
  let di = 0
  chars.forEach((ch) => {
    const isD = /\d/.test(ch)
    const cw = isD ? dw : c.measureText(ch).width
    const k = EZ.out(c01((sx.T - at - di * st) / dur))
    if (isD) {
      const d = Number(ch)
      const loops = 1 + (di % 2)
      const pos = k * (loops * 10 + d)
      const base = Math.floor(pos)
      const fr = pos - base
      const prevA = c.globalAlpha
      c.globalAlpha = prevA * c01(k * 5)
      c.fillText(String(base % 10), px + cw / 2, y - fr * lh)
      if (fr > 0.001) c.fillText(String((base + 1) % 10), px + cw / 2, y + (1 - fr) * lh)
      c.globalAlpha = prevA
      di += 1
    } else {
      const prevA = c.globalAlpha
      c.globalAlpha = prevA * k
      c.fillText(ch, px + cw / 2, y + (1 - k) * o.size * 0.3)
      c.globalAlpha = prevA
    }
    px += cw
  })
  c.restore()
  return total
}

// ── 图标 ─────────────────────────────────────────────────────────────

/** Tabler 图标表里没有的几个（24×24 描边） */
const LOCAL_ICONS: Record<string, string> = {
  scissors: 'M6 7m-3 0a3 3 0 1 0 6 0a3 3 0 1 0 -6 0 M6 17m-3 0a3 3 0 1 0 6 0a3 3 0 1 0 -6 0 M8.6 8.6l10.4 10.4 M8.6 15.4l10.4 -10.4',
  captions: 'M3 7a2 2 0 0 1 2 -2h14a2 2 0 0 1 2 2v10a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2z M7 12h3 M13 12h4 M7 15.5h6 M15.5 15.5h1.5',
  film: 'M4 6a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v12a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2z M8 4l0 16 M16 4l0 16 M4 8l4 0 M4 16l4 0 M4 12l16 0 M16 8l4 0 M16 16l4 0',
  export: 'M14 3v4a1 1 0 0 0 1 1h4 M11.5 21h-4.5a2 2 0 0 1 -2 -2v-14a2 2 0 0 1 2 -2h7l5 5v5 M14 17h7 M18 14l3 3l-3 3'
}
const ICON_ALIAS: Record<string, string> = { subtitle: 'captions', subtitles: 'captions', mic: 'microphone', play: 'player-play', cut: 'scissors' }
const pathCache = new Map<string, Path2D>()

/** 画一个图标（居中在 x, y，size 是边长）：rot 旋转（弧度） */
export function kIcon(c: Ctx, name: string, x: number, y: number, size: number, color: string, o: { lw?: number; rot?: number; a?: number; fill?: boolean } = {}): void {
  const key = ICON_ALIAS[name] ?? name
  const a = o.a ?? 1
  if (size <= 0 || a <= 0.003) return
  c.save()
  c.translate(x, y)
  if (o.rot) c.rotate(o.rot)
  const d = LOCAL_ICONS[key]
  if (d && typeof Path2D !== 'undefined') {
    let p = pathCache.get(key)
    if (!p) {
      p = new Path2D(d)
      pathCache.set(key, p)
    }
    c.globalAlpha *= c01(a)
    c.scale(size / 24, size / 24)
    c.translate(-12, -12)
    c.strokeStyle = color
    c.lineWidth = o.lw ?? 2
    c.lineCap = 'round'
    c.lineJoin = 'round'
    c.stroke(p)
  } else ico(c, key, 0, 0, size, color, { lw: o.lw ?? 2, a, fill: o.fill })
  c.restore()
}

/** 对勾（k 画到哪） */
export function checkMark(c: Ctx, x: number, y: number, s: number, k: number, color: string, lw: number): void {
  if (k <= 0.002) return
  const pts: Array<[number, number]> = [
    [x - s * 0.36, y + s * 0.02],
    [x - s * 0.1, y + s * 0.28],
    [x + s * 0.4, y - s * 0.28]
  ]
  const l1 = Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1])
  const l2 = Math.hypot(pts[2][0] - pts[1][0], pts[2][1] - pts[1][1])
  const want = (l1 + l2) * c01(k)
  c.save()
  c.beginPath()
  c.moveTo(pts[0][0], pts[0][1])
  if (want <= l1) c.lineTo(lerp(pts[0][0], pts[1][0], want / l1), lerp(pts[0][1], pts[1][1], want / l1))
  else {
    c.lineTo(pts[1][0], pts[1][1])
    const f = (want - l1) / l2
    c.lineTo(lerp(pts[1][0], pts[2][0], f), lerp(pts[1][1], pts[2][1], f))
  }
  c.strokeStyle = color
  c.lineWidth = lw
  c.lineCap = 'round'
  c.lineJoin = 'round'
  c.stroke()
  c.restore()
}

// ── 卡片 / 发光描边 ───────────────────────────────────────────────────

/** 白底大圆角卡片 + 很淡的长投影 + 发丝描边 */
export function card(sx: Sx, x: number, y: number, w: number, h: number, r: number, o: { a?: number; fill?: string; shadow?: number; border?: boolean } = {}): void {
  const { c, pal, u } = sx
  const a = o.a ?? 1
  if (a <= 0.003 || w <= 1 || h <= 1) return
  const sh = o.shadow ?? 1
  c.save()
  c.globalAlpha *= c01(a)
  if (sh > 0) shadowOn(c, pal.shadow, u * 4.2 * sh, u * 1.5 * sh)
  fillR(c, x, y, w, h, r, o.fill ?? pal.card)
  shadowOff(c)
  if (o.border !== false) strokeR(c, x, y, w, h, r, pal.line, Math.max(1, u * 0.06))
  c.restore()
}

/** 「AI 在想」的发光描边：一圈蓝紫橙的锥形渐变绕着转，外面两层柔光 */
export function aiRing(sx: Sx, x: number, y: number, w: number, h: number, r: number, phase: number, a: number, lw: number): void {
  const { c, pal, u } = sx
  if (a <= 0.003) return
  const cx = x + w / 2
  const cy = y + h / 2
  let g: CanvasGradient
  const cc = c as Ctx & { createConicGradient?: (start: number, x: number, y: number) => CanvasGradient }
  if (typeof cc.createConicGradient === 'function') {
    g = cc.createConicGradient(phase * TAU, cx, cy)
    const cols = [pal.a1, pal.a3, pal.a2, '#ffc24d', pal.a3, pal.a1]
    cols.forEach((col, i) => g.addColorStop(i / (cols.length - 1), col))
  } else g = aiGrad(c, pal, x, x + w)
  const A0 = c.globalAlpha
  c.save()
  for (const [mul, alpha, blur] of [
    [3.4, 0.32, u * 1.8],
    [1.8, 0.55, u * 0.7]
  ] as Array<[number, number, number]>) {
    c.globalAlpha = A0 * a * alpha
    c.filter = `blur(${blur.toFixed(1)}px)`
    rrect(c, x, y, w, h, r)
    c.lineWidth = lw * mul
    c.strokeStyle = g
    c.stroke()
  }
  c.filter = 'none'
  c.globalAlpha = A0 * a
  rrect(c, x, y, w, h, r)
  c.lineWidth = lw
  c.strokeStyle = g
  c.stroke()
  c.restore()
}

/** 进度圆环（从 12 点顺时针画到 k） */
export function arcRing(c: Ctx, x: number, y: number, r: number, k: number, lw: number, stroke: string | CanvasGradient): void {
  if (k <= 0.001) return
  c.beginPath()
  c.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + TAU * c01(k))
  c.strokeStyle = stroke
  c.lineWidth = lw
  c.lineCap = 'round'
  c.stroke()
}

// ── 画面（照片位 / 示意画面） ─────────────────────────────────────────

/** 没给图时的示意画面：六种风景 / 城市夜景（像一段视频素材的一帧），按 seed 选 */
const SCENES: Array<{ sky: [string, string, string]; sun: string; far: string; near: string; kind: 'hills' | 'sea' | 'city' | 'dunes' | 'snow' }> = [
  { sky: ['#ffc59a', '#ff8a6b', '#7a5aa6'], sun: '#fff3cf', far: '#5b4680', near: '#2f2650', kind: 'hills' },
  { sky: ['#bfe3ff', '#6aaeff', '#2a6fd0'], sun: '#ffffff', far: '#3f87b0', near: '#1d5378', kind: 'sea' },
  { sky: ['#dff1d6', '#9fd1ad', '#4b9a78'], sun: '#fffbe6', far: '#3d7d5e', near: '#22513c', kind: 'hills' },
  { sky: ['#1c2542', '#2d3b6b', '#5b4380'], sun: '#ffe9ad', far: '#161d33', near: '#0c111f', kind: 'city' },
  { sky: ['#ffe2ae', '#f6ad66', '#cf7442'], sun: '#fff6dc', far: '#b5643a', near: '#7a3d22', kind: 'dunes' },
  { sky: ['#eef3fa', '#cbd9ec', '#93abcc'], sun: '#ffffff', far: '#c7d3e4', near: '#9fb2cd', kind: 'snow' }
]

function paintScene(g: CanvasRenderingContext2D, w: number, h: number, seed: number): void {
  const sc = SCENES[Math.abs(Math.floor(seed)) % SCENES.length]
  const sky = g.createLinearGradient(0, 0, 0, h * 0.8)
  sky.addColorStop(0, sc.sky[2])
  sky.addColorStop(0.55, sc.sky[1])
  sky.addColorStop(1, sc.sky[0])
  g.fillStyle = sky
  g.fillRect(0, 0, w, h)
  const sx0 = w * (0.22 + 0.56 * H(seed, 1))
  const sy0 = h * (0.3 + 0.16 * H(seed, 2))
  const sr = Math.min(w, h) * (0.07 + 0.03 * H(seed, 3))
  const halo = g.createRadialGradient(sx0, sy0, 0, sx0, sy0, sr * 5)
  halo.addColorStop(0, 'rgba(255,255,255,0.55)')
  halo.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = halo
  g.fillRect(0, 0, w, h)
  g.fillStyle = sc.sun
  g.beginPath()
  g.arc(sx0, sy0, sr, 0, TAU)
  g.fill()
  const ridge = (base: number, amp: number, color: string, s: number): void => {
    g.beginPath()
    g.moveTo(0, h)
    for (let i = 0; i <= 48; i++) {
      const x = (w * i) / 48
      const y = h * base - h * amp * (0.55 * Math.sin(i * 0.31 + s * 3.1) + 0.3 * Math.sin(i * 0.83 + s * 1.7) + 0.15 * Math.sin(i * 1.9 + s))
      g.lineTo(x, y)
    }
    g.lineTo(w, h)
    g.closePath()
    g.fillStyle = color
    g.fill()
  }
  if (sc.kind === 'city') {
    ridge(0.72, 0.03, sc.far, seed)
    let x = -w * 0.02
    let i = 0
    while (x < w) {
      const bw = w * (0.05 + 0.06 * H(seed * 7 + i, 4))
      const bh = h * (0.18 + 0.38 * H(seed * 7 + i, 5))
      g.fillStyle = sc.near
      g.fillRect(x, h - bh, bw - w * 0.006, bh)
      g.fillStyle = 'rgba(255,214,140,0.75)'
      for (let wy = h - bh + h * 0.03; wy < h - h * 0.03; wy += h * 0.045)
        for (let wx = x + bw * 0.15; wx < x + bw * 0.85; wx += bw * 0.22) if (H(wx * 0.37 + wy * 0.11, seed) > 0.55) g.fillRect(wx, wy, bw * 0.09, h * 0.018)
      x += bw
      i += 1
    }
    return
  }
  if (sc.kind === 'sea') {
    const sea = g.createLinearGradient(0, h * 0.62, 0, h)
    sea.addColorStop(0, '#5aa0d8')
    sea.addColorStop(1, '#1b4f7a')
    g.fillStyle = sea
    g.fillRect(0, h * 0.62, w, h * 0.38)
    g.fillStyle = 'rgba(255,255,255,0.35)'
    for (let k = 0; k < 9; k++) g.fillRect(sx0 - sr * (1.2 - k * 0.1), h * 0.64 + k * h * 0.035, sr * (2.4 - k * 0.2), h * 0.008)
    ridge(0.63, 0.04, sc.far, seed)
    return
  }
  ridge(sc.kind === 'dunes' ? 0.7 : 0.66, sc.kind === 'snow' ? 0.12 : 0.08, sc.far, seed)
  ridge(sc.kind === 'dunes' ? 0.84 : 0.8, sc.kind === 'snow' ? 0.09 : 0.06, sc.near, seed + 2.3)
}

const sceneCache = new Map<string, HTMLCanvasElement>()
/** 示意画面（缓存成 320×200 的小图，用的时候按 cover 铺） */
export function sceneImage(seed: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null
  const key = String(Math.abs(Math.floor(seed)) % 60)
  let cv = sceneCache.get(key)
  if (!cv) {
    cv = document.createElement('canvas')
    cv.width = 480
    cv.height = 300
    const g = cv.getContext('2d')
    if (!g) return null
    paintScene(g, cv.width, cv.height, Number(key))
    sceneCache.set(key, cv)
  }
  return cv
}

/** 照片位：有图画图（cover），没图画示意画面；zoom > 1 推近 */
export function photoAt(sx: Sx, key: string, x: number, y: number, w: number, h: number, seed: number, zoom = 1, focusY = 0.5): void {
  const { c } = sx
  if (w <= 1 || h <= 1) return
  const pic = key ? sx.pic(key) : null
  c.save()
  c.beginPath()
  c.rect(x, y, w, h)
  c.clip()
  if (zoom !== 1) {
    c.translate(x + w / 2, y + h / 2)
    c.scale(zoom, zoom)
    c.translate(-(x + w / 2), -(y + h / 2))
  }
  if (pic) coverImg(c, pic, x, y, w, h, focusY)
  else {
    const img = sceneImage(seed)
    if (img) coverImg(c, { image: img, width: img.width, height: img.height }, x, y, w, h, 0.5)
    else {
      c.fillStyle = '#9aa4b8'
      c.fillRect(x, y, w, h)
    }
  }
  c.restore()
}

/** 圆角裁出来的照片位（带投影） */
export function photoCard(sx: Sx, key: string, x: number, y: number, w: number, h: number, r: number, seed: number, o: { zoom?: number; a?: number; shadow?: number } = {}): void {
  const { c, u } = sx
  const a = o.a ?? 1
  if (a <= 0.003) return
  c.save()
  c.globalAlpha *= c01(a)
  if ((o.shadow ?? 1) > 0) {
    shadowOn(c, 'rgba(0,0,0,0.18)', u * 3.4 * (o.shadow ?? 1), u * 1.4 * (o.shadow ?? 1))
    fillR(c, x, y, w, h, r, '#8a8f99')
    shadowOff(c)
  }
  rrect(c, x, y, w, h, r)
  c.clip()
  photoAt(sx, key, x, y, w, h, seed, o.zoom ?? 1)
  c.restore()
}
