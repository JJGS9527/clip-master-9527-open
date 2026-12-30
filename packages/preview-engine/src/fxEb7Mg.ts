/**
 * 三维动效 风格4「口播 MG」的 MG 零件：一份画法，三个地方用 ——
 * - 视频效果窗口「三维动效」组：fx-eb7m-<id>（叠在画面上，painter 见 EB7M_PAINTERS，在 effects.ts 里接进 applyEb3Work）；
 * - 动效窗口「三维动效 · 口播 MG」：eb7m-<id>（motionLib/eb7.ts 用 motion() 包一层，带音效）；
 * - 编排工具 做片子时，口播的每一句话就是放上一段这样的动效（背景 studio 垫底，人物方块人透明叠在最上面）。
 *
 * 每个设计都画在一张 1000×600 的「虚拟画板」上，按 zone（full 全画面 / left 左边，人站在右边 / right 右边）缩放进画面；
 * 背景 studio 直接铺满整个画面。时间 t 从片段开头算（秒），D 是片段长度；最后 0.4 秒整体淡出（背景不淡）。
 * 配色：深海军蓝底、电光青（AI）、暖橙（传统 / 手工）、白字。
 */
import { numParam, strParam, type MotionParamDef, type MotionValues } from './motionParams'
import type { MotionSoundCue } from './motionSound'
import type { Eb3EffectDef, Eb3Painter } from './fxEb3'
import { C, R, Sel, T, timeOf } from './fxWgKit'

type Ctx = CanvasRenderingContext2D

export type MgEnv = {
  c: Ctx
  /** 画面宽高（像素） */
  w: number
  h: number
  /** 片段内秒数 */
  t: number
  /** 片段长度（秒） */
  D: number
  v: MotionValues
}

export type MgDesign = {
  id: string
  /** 中文名（面板里显示） */
  cn: string
  /** 一句话说明 */
  note: string
  sec: number
  params: MotionParamDef[]
  sounds: MotionSoundCue[]
  /** 整张铺满：不按 zone 缩放、不淡出 */
  full?: boolean
  /** 不是「一句一段」的零件：bg 背景（垫底）/ hud 画面框（整条片子一段，压在最上面）/ fx 转场（两句之间一闪） */
  role?: 'bg' | 'hud' | 'fx'
  /** 画完整的那一刻（缩略图取这一帧） */
  still: number
  draw: (e: MgEnv) => void
}

// ── 小工具 ────────────────────────────────────────────────────────────

const c01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v)
const out3 = (x: number): number => 1 - Math.pow(1 - c01(x), 3)
const io2 = (x: number): number => {
  const t = c01(x)
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2
}
const back = (x: number, s = 1.7): number => {
  // 起点必须精确为 0，负的舍入余量会让 arc() 抛异常并中断整层绘制。
  if (x <= 0) return 0
  const t = c01(x) - 1
  return 1 + (s + 1) * t * t * t + s * t * t
}
const hash = (n: number): number => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return x - Math.floor(x)
}
/** 局部进度：从 a 秒开始、d 秒走完 */
const k = (t: number, a: number, d: number): number => c01((t - a) / Math.max(1e-4, d))
const SANS = '"Noto Sans SC","Source Han Sans SC","Microsoft YaHei",sans-serif'
const NUM = '"Bahnschrift","DIN Alternate","Noto Sans SC",sans-serif'
const font = (w: number, px: number, fam = SANS): string => `${w} ${Math.round(px)}px ${fam}`
const list = (raw: string): string[] =>
  raw
    .split(/[\/|｜\n]/)
    .map((s) => s.trim())
    .filter(Boolean)
const nums = (raw: string): number[] =>
  list(raw)
    .map((s) => Number(s))
    .filter((n) => Number.isFinite(n))

function rr(c: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  const q = Math.max(0, Math.min(r, w / 2, h / 2))
  c.beginPath()
  c.moveTo(x + q, y)
  c.arcTo(x + w, y, x + w, y + h, q)
  c.arcTo(x + w, y + h, x, y + h, q)
  c.arcTo(x, y + h, x, y, q)
  c.arcTo(x, y, x + w, y, q)
  c.closePath()
}

/** 字号自动缩到放得下 maxW */
function fitFont(c: Ctx, text: string, weight: number, px: number, maxW: number, fam = SANS): number {
  c.font = font(weight, px, fam)
  const w = c.measureText(text).width
  if (w <= maxW || w <= 0) return px
  const f = Math.max(10, Math.floor((px * maxW) / w))
  c.font = font(weight, f, fam)
  return f
}

const rgba = (hex: string, a: number): string => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return `rgba(255,255,255,${a})`
  const n = parseInt(m[1], 16)
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`
}

const env = (e: MgEnv) => ({
  s: (key: string, def: string): string => strParam(e.v, key, def),
  n: (key: string, def: number): number => {
    const x = e.v[key]
    if (typeof x === 'string' && x.trim() && Number.isFinite(Number(x))) return Number(x)
    return numParam(e.v, key, def)
  },
  col: (key: string, def: string): string => {
    const x = strParam(e.v, key, '').trim()
    return /^#[0-9a-f]{3,8}$/i.test(x) ? x : def
  }
})

/** 虚拟画板 1000×600 在画面里的位置 */
function boardOf(e: MgEnv): { ox: number; oy: number; s: number } {
  const zone = strParam(e.v, 'zone', 'full')
  const { w, h } = e
  const box =
    zone === 'left'
      ? { x: w * 0.035, y: h * 0.1, w: w * 0.6, h: h * 0.74 }
      : zone === 'right'
        ? { x: w * 0.365, y: h * 0.1, w: w * 0.6, h: h * 0.74 }
        : zone === 'wideL'
          ? { x: w * 0.035, y: h * 0.08, w: w * 0.72, h: h * 0.78 }
          : zone === 'wideR'
            ? { x: w * 0.245, y: h * 0.08, w: w * 0.72, h: h * 0.78 }
            : { x: w * 0.06, y: h * 0.08, w: w * 0.88, h: h * 0.78 }
  const s = Math.min(box.w / 1000, box.h / 600)
  return { ox: box.x + (box.w - 1000 * s) / 2, oy: box.y + (box.h - 600 * s) / 2, s }
}

const ZONE: MotionParamDef = Sel('zone', '放在哪', 'transform', 'full', [
  ['full', '整个画面居中'],
  ['left', '左边（人物站在右边）'],
  ['right', '右边（人物站在左边）'],
  ['wideL', '偏左放大（人物缩在右下角）'],
  ['wideR', '偏右放大（人物缩在左下角）']
])
/** 镜头漂移：零件整块慢慢推近、轻轻晃，进场时从稍大落回来（0 = 完全不动） */
const DRIFT: MotionParamDef = R('drift', '镜头漂移（0 = 不动）', 'transform', 0, 1, 0.05, 0.6)
const ACCENT = (def = '#3be0ff'): MotionParamDef => C('accent', '主色（AI / 强调）', def)
const ACCENT2 = (def = '#ff9f43'): MotionParamDef => C('accent2', '辅色（传统 / 手工）', def)

const WHITE = '#f4f7ff'
const MUTE = '#9fb0d0'
const CARD = '#141e36'
const LINE = 'rgba(160,190,255,0.14)'

// ── 背景：MG 演播室 ───────────────────────────────────────────────────

function drawStudio(e: MgEnv): void {
  const { c, w, h, t } = e
  const p = env(e)
  const a1 = p.col('accent', '#3be0ff')
  const a2 = p.col('accent2', '#ff9f43')
  const S = Math.min(w, h)
  const g = c.createLinearGradient(0, 0, 0, h)
  g.addColorStop(0, p.col('bgTop', '#0a1122'))
  g.addColorStop(1, p.col('bgBottom', '#131d36'))
  c.fillStyle = g
  c.fillRect(0, 0, w, h)
  // 两团柔光：左上青、右下橙
  const glow = (x: number, y: number, r: number, col: string, a: number): void => {
    const rg = c.createRadialGradient(x, y, 0, x, y, r)
    rg.addColorStop(0, rgba(col, a))
    rg.addColorStop(1, rgba(col, 0))
    c.fillStyle = rg
    c.fillRect(0, 0, w, h)
  }
  glow(w * (0.18 + Math.sin(t * 0.15) * 0.03), h * 0.2, S * 0.9, a1, 0.16)
  glow(w * (0.86 + Math.cos(t * 0.12) * 0.03), h * 0.92, S * 0.8, a2, 0.12)
  // 点阵网格（慢慢往左上漂）
  const step = S * 0.05
  const off = (t * S * 0.006) % step
  c.fillStyle = 'rgba(170,200,255,0.13)'
  for (let y = -off; y < h + step; y += step) {
    for (let x = -off; x < w + step; x += step) c.fillRect(x, y, S * 0.0028, S * 0.0028)
  }
  // 斜着扫过的一道光带
  const band = ((t * 0.06) % 1.6) - 0.3
  c.save()
  c.translate(w * band, 0)
  c.rotate(-0.35)
  const bg = c.createLinearGradient(-S * 0.25, 0, S * 0.25, 0)
  bg.addColorStop(0, 'rgba(120,180,255,0)')
  bg.addColorStop(0.5, 'rgba(120,180,255,0.05)')
  bg.addColorStop(1, 'rgba(120,180,255,0)')
  c.fillStyle = bg
  c.fillRect(-S * 0.25, -h, S * 0.5, h * 3)
  c.restore()
  // 漂浮的小几何件
  for (let i = 0; i < 14; i++) {
    const x = (hash(i + 1) * 1.1 - 0.05) * w + Math.sin(t * 0.3 + i) * S * 0.02
    const y = (hash(i + 31) * 1.1 - 0.05) * h + Math.cos(t * 0.25 + i * 1.7) * S * 0.025
    const r = S * (0.012 + hash(i + 61) * 0.02)
    const col = i % 3 === 0 ? a1 : i % 3 === 1 ? a2 : '#ffffff'
    c.save()
    c.translate(x, y)
    c.rotate(t * (0.2 + hash(i + 91) * 0.4) * (i % 2 ? 1 : -1))
    c.strokeStyle = rgba(col, 0.22)
    c.fillStyle = rgba(col, 0.22)
    c.lineWidth = S * 0.003
    const kind = i % 4
    c.beginPath()
    if (kind === 0) c.arc(0, 0, r, 0, Math.PI * 2)
    else if (kind === 1) {
      c.moveTo(-r, 0)
      c.lineTo(r, 0)
      c.moveTo(0, -r)
      c.lineTo(0, r)
    } else if (kind === 2) c.rect(-r * 0.8, -r * 0.8, r * 1.6, r * 1.6)
    else {
      c.moveTo(0, -r)
      c.lineTo(r * 0.9, r * 0.6)
      c.lineTo(-r * 0.9, r * 0.6)
      c.closePath()
    }
    c.stroke()
    c.restore()
  }
  // 地平线
  const hy = h * 0.9
  const hl = c.createLinearGradient(0, 0, w, 0)
  hl.addColorStop(0, rgba(a1, 0))
  hl.addColorStop(0.5, rgba(a1, 0.35))
  hl.addColorStop(1, rgba(a2, 0))
  c.fillStyle = hl
  c.fillRect(0, hy, w, Math.max(1, S * 0.002))
  // 开头从黑里亮起来
  const fin = k(t, 0, 0.6)
  if (fin < 1) {
    c.fillStyle = `rgba(0,0,0,${1 - out3(fin)})`
    c.fillRect(0, 0, w, h)
  }
}

// ── 标题 ──────────────────────────────────────────────────────────────

function drawTitle(e: MgEnv): void {
  const { c, t } = e
  const p = env(e)
  const a1 = p.col('accent', '#3be0ff')
  const a2 = p.col('accent2', '#ff9f43')
  const kick = p.s('kicker', '剪辑行业观察')
  const t1 = p.s('title', '手工剪辑')
  const t2 = p.s('title2', 'vs AI 剪辑')
  const sub = p.s('sub', '剪辑这件事，正在被重写')
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  // 眉题胶囊
  if (kick) {
    const kk = out3(k(t, 0.05, 0.4))
    c.save()
    c.globalAlpha *= kk
    const f = fitFont(c, kick, 700, 28, 600)
    const tw = c.measureText(kick).width + 56
    rr(c, 500 - tw / 2, 120 - 24 + (1 - kk) * 16, tw, 48, 24)
    c.fillStyle = rgba(a1, 0.14)
    c.fill()
    c.strokeStyle = rgba(a1, 0.7)
    c.lineWidth = 2
    c.stroke()
    c.fillStyle = a1
    c.font = font(700, f)
    c.fillText(kick, 500, 121 + (1 - kk) * 16)
    c.restore()
  }
  // 两行大标题逐字弹进来
  const line = (text: string, y: number, at: number, fill: string | CanvasGradient, size: number): number => {
    const f = fitFont(c, text, 900, size, 920)
    c.font = font(900, f)
    const chars = [...text]
    const widths = chars.map((ch) => c.measureText(ch).width)
    const total = widths.reduce((a, b) => a + b, 0)
    let x = 500 - total / 2
    chars.forEach((ch, i) => {
      const q = k(t, at + i * 0.045, 0.45)
      if (q > 0) {
        c.save()
        c.globalAlpha *= c01(q * 2)
        c.translate(x + widths[i] / 2, y + (1 - back(q)) * 40)
        c.scale(0.6 + 0.4 * back(q), 0.6 + 0.4 * back(q))
        c.fillStyle = fill
        c.fillText(ch, 0, 0)
        c.restore()
      }
      x += widths[i]
    })
    return total
  }
  c.shadowColor = 'rgba(0,0,0,0.45)'
  c.shadowBlur = 18
  line(t1, 235, 0.25, WHITE, 104)
  const gr = c.createLinearGradient(250, 0, 750, 0)
  gr.addColorStop(0, a2)
  gr.addColorStop(1, a1)
  const w2 = line(t2, 365, 0.55, gr, 104)
  c.shadowBlur = 0
  // 下划线扫过
  const uk = io2(k(t, 1.05, 0.5))
  if (uk > 0) {
    c.fillStyle = gr
    rr(c, 500 - w2 / 2, 432, w2 * uk, 10, 5)
    c.fill()
  }
  if (sub) {
    const sk = out3(k(t, 1.3, 0.5))
    c.save()
    c.globalAlpha *= sk
    c.fillStyle = MUTE
    fitFont(c, sub, 500, 34, 860)
    c.fillText(sub, 500, 505 + (1 - sk) * 14)
    c.restore()
  }
}

// ── 手工剪辑时间线（片段一块块排上去、播放头扫过、剪刀剪开一刀） ─────────

function scissors(c: Ctx, x: number, y: number, s: number, open: number, col: string): void {
  c.save()
  c.translate(x, y)
  c.strokeStyle = col
  c.fillStyle = col
  c.lineWidth = s * 0.09
  c.lineCap = 'round'
  for (const sgn of [-1, 1]) {
    c.save()
    c.rotate(sgn * (0.12 + open * 0.35))
    c.beginPath()
    c.moveTo(0, 0)
    c.lineTo(0, -s * 1.05)
    c.stroke()
    c.beginPath()
    c.arc(sgn * s * 0.16, s * 0.42, s * 0.2, 0, Math.PI * 2)
    c.stroke()
    c.restore()
  }
  c.beginPath()
  c.arc(0, 0, s * 0.06, 0, Math.PI * 2)
  c.fill()
  c.restore()
}

function drawTimeline(e: MgEnv): void {
  const { c, t, D } = e
  const p = env(e)
  const a2 = p.col('accent2', '#ff9f43')
  const a1 = p.col('accent', '#3be0ff')
  const win = out3(k(t, 0, 0.45))
  c.save()
  c.globalAlpha *= win
  c.translate(0, (1 - win) * 30)
  // 窗口
  rr(c, 60, 50, 880, 420, 20)
  c.fillStyle = CARD
  c.fill()
  c.strokeStyle = LINE
  c.lineWidth = 2
  c.stroke()
    ;['#ff6b6b', '#ffd166', '#4ade80'].forEach((col, i) => {
      c.fillStyle = col
      c.beginPath()
      c.arc(92 + i * 26, 78, 7, 0, Math.PI * 2)
      c.fill()
    })
  c.fillStyle = MUTE
  c.font = font(600, 22)
  c.textAlign = 'left'
  c.textBaseline = 'middle'
  c.fillText(p.s('caption', '时间线 · 手工剪辑'), 180, 79)
  // 时间刻度
  const X0 = 170
  const X1 = 910
  c.strokeStyle = 'rgba(160,190,255,0.18)'
  c.lineWidth = 1.5
  for (let i = 0; i <= 20; i++) {
    const x = X0 + ((X1 - X0) * i) / 20
    c.beginPath()
    c.moveTo(x, 108)
    c.lineTo(x, i % 5 ? 116 : 124)
    c.stroke()
  }
  // 三条轨
  const tracks = [
    { name: 'V2', y: 150, col: '#7c8cff', segs: [[0.05, 0.18], [0.42, 0.14], [0.7, 0.22]] },
    { name: 'V1', y: 240, col: a2, segs: [[0, 0.3], [0.31, 0.27], [0.6, 0.38]] },
    { name: 'A1', y: 330, col: '#4ade80', segs: [[0, 0.56], [0.58, 0.4]] }
  ]
  const cutAt = Math.min(2.3, D * 0.5)
  const cutX = X0 + (X1 - X0) * 0.46
  const gap = io2(k(t, cutAt, 0.35)) * 16
  let n = 0
  for (const tr of tracks) {
    c.fillStyle = MUTE
    c.font = font(700, 22)
    c.fillText(tr.name, 90, tr.y + 32)
    c.fillStyle = 'rgba(255,255,255,0.03)'
    c.fillRect(X0, tr.y, X1 - X0, 64)
    for (const [s0, len] of tr.segs) {
      const q = out3(k(t, 0.35 + n * 0.1, 0.4))
      n += 1
      if (q <= 0) continue
      const x = X0 + (X1 - X0) * s0 + (1 - q) * 220
      const wd = (X1 - X0) * len - 4
      c.save()
      c.globalAlpha *= q
      const drawClip = (x0: number, w0: number): void => {
        rr(c, x0, tr.y + 6, w0, 52, 8)
        c.fillStyle = rgba(tr.col, 0.85)
        c.fill()
        c.fillStyle = 'rgba(255,255,255,0.25)'
        c.fillRect(x0 + 6, tr.y + 12, Math.max(0, w0 - 12), 6)
        if (tr.name === 'A1') {
          c.fillStyle = 'rgba(10,20,30,0.45)'
          for (let i = 0; x0 + 8 + i * 7 < x0 + w0 - 8; i++) {
            const hh = 6 + Math.abs(Math.sin(i * 0.9 + s0 * 9)) * 18
            c.fillRect(x0 + 8 + i * 7, tr.y + 34 - hh / 2, 3, hh)
          }
        }
      }
      // V1 上被剪刀剪开的那一段：分成两块，中间拉开一道缝
      if (tr.name === 'V1' && cutX > x && cutX < x + wd && gap > 0) {
        drawClip(x, cutX - x - gap / 2)
        drawClip(cutX + gap / 2, x + wd - cutX - gap / 2)
      } else drawClip(x, wd)
      c.restore()
    }
  }
  // 播放头
  const ph = io2(k(t, 1.0, Math.max(0.6, cutAt - 1.0)))
  const px = X0 + (cutX - X0) * ph + (X1 - cutX) * io2(k(t, cutAt + 0.6, Math.max(0.5, D - cutAt - 1.4)))
  if (t > 0.9) {
    c.strokeStyle = '#ff5d73'
    c.lineWidth = 3
    c.beginPath()
    c.moveTo(px, 104)
    c.lineTo(px, 404)
    c.stroke()
    c.fillStyle = '#ff5d73'
    c.beginPath()
    c.moveTo(px - 11, 96)
    c.lineTo(px + 11, 96)
    c.lineTo(px, 112)
    c.closePath()
    c.fill()
  }
  // 剪刀：剪的那一下开合
  const sk = k(t, cutAt - 0.5, 0.35)
  if (sk > 0) {
    const close = k(t, cutAt - 0.1, 0.18)
    const fade = 1 - k(t, cutAt + 0.9, 0.4)
    c.save()
    c.globalAlpha *= out3(sk) * fade
    scissors(c, cutX, 238 - (1 - out3(sk)) * 30, 46, 1 - close + k(t, cutAt + 0.25, 0.2), '#ffffff')
    c.restore()
    // 剪下去那一刻一圈闪
    const fl = k(t, cutAt, 0.4)
    if (fl > 0 && fl < 1) {
      c.strokeStyle = rgba(a1, 1 - fl)
      c.lineWidth = 4
      c.beginPath()
      c.arc(cutX, 272, 20 + fl * 50, 0, Math.PI * 2)
      c.stroke()
    }
  }
  c.restore()
  // 下面的说明
  const note = p.s('note', '逐帧找剪辑点 · 对口型 · 配字幕 · 全靠手')
  if (note) {
    const q = out3(k(t, 1.2, 0.5))
    c.save()
    c.globalAlpha *= q
    c.textAlign = 'center'
    c.fillStyle = WHITE
    fitFont(c, note, 700, 36, 900)
    c.fillText(note, 500, 535 + (1 - q) * 14)
    c.restore()
  }
}

// ── 大数字（环形进度 + 滚动的数） ───────────────────────────────────────

function drawCounter(e: MgEnv): void {
  const { c, t } = e
  const p = env(e)
  const a2 = p.col('accent2', '#ff9f43')
  const ringCol = p.s('ringTone', 'accent2') === 'accent' ? p.col('accent', '#3be0ff') : a2
  const value = p.n('value', 6)
  const dec = Math.max(0, Math.min(2, Math.round(p.n('decimals', 0))))
  const unit = p.s('unit', '小时')
  const frac = c01(p.n('ring', 0.78))
  const cx = 300
  const cy = 300
  const R0 = 200
  const ap = out3(k(t, 0, 0.5))
  c.save()
  c.globalAlpha *= ap
  c.lineCap = 'round'
  c.strokeStyle = 'rgba(160,190,255,0.12)'
  c.lineWidth = 22
  c.beginPath()
  c.arc(cx, cy, R0, 0, Math.PI * 2)
  c.stroke()
  const rk = io2(k(t, 0.3, 1.4))
  c.strokeStyle = ringCol
  c.shadowColor = ringCol
  c.shadowBlur = 24
  c.beginPath()
  c.arc(cx, cy, R0, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac * rk)
  c.stroke()
  c.shadowBlur = 0
  // 刻度
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2
    c.strokeStyle = i / 48 <= frac * rk ? rgba(ringCol, 0.6) : 'rgba(160,190,255,0.15)'
    c.lineWidth = 3
    c.beginPath()
    c.moveTo(cx + Math.cos(a) * (R0 - 40), cy + Math.sin(a) * (R0 - 40))
    c.lineTo(cx + Math.cos(a) * (R0 - 30), cy + Math.sin(a) * (R0 - 30))
    c.stroke()
  }
  const vk = out3(k(t, 0.3, 1.4))
  const shown = (value * vk).toFixed(dec)
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillStyle = WHITE
  fitFont(c, shown, 800, 150, 300, NUM)
  c.fillText(shown, cx, cy - 12)
  c.fillStyle = ringCol
  c.font = font(800, 44)
  c.fillText(unit, cx, cy + 82)
  c.restore()
  // 右边的说明
  const kick = p.s('kicker', '传统手工剪辑')
  const lines = list(p.s('label', '剪一条 10 分钟口播/常常要花上几个小时'))
  const note = p.s('note', '经验值，因人而异')
  c.textAlign = 'left'
  c.textBaseline = 'alphabetic'
  const q1 = out3(k(t, 0.45, 0.45))
  c.save()
  c.globalAlpha *= q1
  c.fillStyle = a2
  c.font = font(800, 30)
  c.fillText(kick, 560 + (1 - q1) * 30, 210)
  c.fillStyle = a2
  c.fillRect(560 + (1 - q1) * 30, 228, 60, 6)
  c.restore()
  lines.slice(0, 3).forEach((ln, i) => {
    const q = out3(k(t, 0.7 + i * 0.2, 0.45))
    c.save()
    c.globalAlpha *= q
    c.fillStyle = WHITE
    fitFont(c, ln, 800, 46, 420)
    c.fillText(ln, 560 + (1 - q) * 30, 300 + i * 66)
    c.restore()
  })
  if (note) {
    const q = out3(k(t, 1.4, 0.4))
    c.save()
    c.globalAlpha *= q
    c.fillStyle = MUTE
    c.font = font(500, 24)
    c.fillText(note, 560, 300 + Math.min(3, lines.length) * 66 + 10)
    c.restore()
  }
}

// ── AI 芯片 + 神经网络 ─────────────────────────────────────────────────

function drawAiChip(e: MgEnv): void {
  const { c, t } = e
  const p = env(e)
  const a1 = p.col('accent', '#3be0ff')
  const cx = 500
  const cy = 250
  const title = p.s('title', 'AI 剪辑')
  // 节点：左右各一弧
  const nodes = Array.from({ length: 12 }, (_, i) => {
    const side = i < 6 ? -1 : 1
    const j = i % 6
    const a = (-0.62 + (j / 5) * 1.24) * Math.PI * 0.5
    return { x: cx + side * (330 + Math.cos(a * 2) * 30), y: cy + Math.sin(a) * 230, i }
  })
  const ln = io2(k(t, 0.2, 0.8))
  c.lineCap = 'round'
  for (const nd of nodes) {
    const ex = cx + Math.sign(nd.x - cx) * 95
    const ey = cy + (nd.y - cy) * 0.35
    c.strokeStyle = rgba(a1, 0.28)
    c.lineWidth = 2
    c.beginPath()
    c.moveTo(nd.x, nd.y)
    c.lineTo(nd.x + (ex - nd.x) * ln, nd.y + (ey - nd.y) * ln)
    c.stroke()
    // 脉冲：沿线往芯片流
    if (ln >= 1) {
      const f = (t * 0.7 + hash(nd.i)) % 1
      const px = nd.x + (ex - nd.x) * f
      const py = nd.y + (ey - nd.y) * f
      c.fillStyle = a1
      c.shadowColor = a1
      c.shadowBlur = 14
      c.beginPath()
      c.arc(px, py, 4, 0, Math.PI * 2)
      c.fill()
      c.shadowBlur = 0
    }
    const q = back(k(t, 0.1 + nd.i * 0.04, 0.4))
    c.fillStyle = CARD
    c.strokeStyle = a1
    c.lineWidth = 3
    c.beginPath()
    c.arc(nd.x, nd.y, 13 * q, 0, Math.PI * 2)
    c.fill()
    c.stroke()
  }
  // 芯片
  const ck = back(k(t, 0.35, 0.55), 1.4)
  const breath = 0.6 + 0.4 * Math.sin(t * 3)
  c.save()
  c.translate(cx, cy)
  c.scale(ck, ck)
  c.strokeStyle = rgba(a1, 0.8)
  c.lineWidth = 6
  for (let i = 0; i < 6; i++) {
    const o = -75 + i * 30
    for (const [x1, y1, x2, y2] of [
      [o, -95, o, -118],
      [o, 95, o, 118],
      [-95, o, -118, o],
      [95, o, 118, o]
    ]) {
      c.beginPath()
      c.moveTo(x1, y1)
      c.lineTo(x2, y2)
      c.stroke()
    }
  }
  const g = c.createLinearGradient(-95, -95, 95, 95)
  g.addColorStop(0, '#1e3260')
  g.addColorStop(1, '#0d1630')
  rr(c, -95, -95, 190, 190, 26)
  c.fillStyle = g
  c.shadowColor = a1
  c.shadowBlur = 30 * breath
  c.fill()
  c.shadowBlur = 0
  c.strokeStyle = a1
  c.lineWidth = 4
  c.stroke()
  c.fillStyle = a1
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.font = font(900, 84, NUM)
  c.fillText(p.s('chip', 'AI'), 0, 4)
  c.restore()
  // 标题 + 能力标签
  if (title) {
    const q = out3(k(t, 0.6, 0.4))
    c.save()
    c.globalAlpha *= q
    c.textAlign = 'center'
    c.fillStyle = WHITE
    fitFont(c, title, 900, 40, 500)
    c.fillText(title, cx, cy + 165)
    c.restore()
  }
  const items = list(p.s('items', '语音转文字/自动粗剪/一键字幕/智能配乐')).slice(0, 4)
  if (items.length) {
    c.font = font(700, 28)
    const ws = items.map((s) => c.measureText(s).width + 52)
    const gapX = 22
    const total = ws.reduce((a, b) => a + b, 0) + gapX * (items.length - 1)
    let x = 500 - total / 2
    items.forEach((s, i) => {
      const q = back(k(t, 1.0 + i * 0.22, 0.4))
      c.save()
      c.globalAlpha *= c01(q * 1.5)
      c.translate(x + ws[i] / 2, 520)
      c.scale(q, q)
      rr(c, -ws[i] / 2, -28, ws[i], 56, 28)
      c.fillStyle = rgba(a1, 0.14)
      c.fill()
      c.strokeStyle = rgba(a1, 0.75)
      c.lineWidth = 2
      c.stroke()
      c.fillStyle = WHITE
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.font = font(700, 28)
      c.fillText(s, 0, 1)
      c.restore()
      x += ws[i] + gapX
    })
  }
}

// ── 流程（节点 → 箭头，光点沿着流） ────────────────────────────────────

function drawFlow(e: MgEnv): void {
  const { c, t } = e
  const p = env(e)
  const a1 = p.col('accent', '#3be0ff')
  const a2 = p.col('accent2', '#ff9f43')
  const items = list(p.s('items', '素材/AI 粗剪/人工精修/成片')).slice(0, 5)
  const hl = Math.round(p.n('highlight', 2))
  const title = p.s('title', '现在主流的工作流')
  if (title) {
    const q = out3(k(t, 0, 0.4))
    c.save()
    c.globalAlpha *= q
    c.textAlign = 'center'
    c.fillStyle = WHITE
    fitFont(c, title, 900, 46, 900)
    c.fillText(title, 500, 110)
    c.restore()
  }
  const n = Math.max(1, items.length)
  const bw = Math.min(190, (880 - (n - 1) * 50) / n)
  const gapX = n > 1 ? (900 - bw * n) / (n - 1) : 0
  const x0 = 50
  const y = 300
  items.forEach((s, i) => {
    const x = x0 + i * (bw + gapX)
    const at = 0.3 + i * 0.4
    const q = back(k(t, at, 0.45))
    const isHi = i + 1 === hl
    const col = isHi ? a1 : i === 0 ? a2 : 'rgba(160,190,255,0.5)'
    // 箭头（先画，节点盖在上面）
    if (i < n - 1) {
      const ak = io2(k(t, at + 0.25, 0.35))
      const sx = x + bw + 8
      const ex = x + bw + gapX - 8
      c.strokeStyle = 'rgba(160,190,255,0.35)'
      c.lineWidth = 4
      c.setLineDash([10, 10])
      c.lineDashOffset = -t * 40
      c.beginPath()
      c.moveTo(sx, y)
      c.lineTo(sx + (ex - sx) * ak, y)
      c.stroke()
      c.setLineDash([])
      if (ak >= 1) {
        c.fillStyle = 'rgba(160,190,255,0.7)'
        c.beginPath()
        c.moveTo(ex, y)
        c.lineTo(ex - 14, y - 9)
        c.lineTo(ex - 14, y + 9)
        c.closePath()
        c.fill()
        const f = (t * 0.8 + i * 0.3) % 1
        c.fillStyle = a1
        c.shadowColor = a1
        c.shadowBlur = 12
        c.beginPath()
        c.arc(sx + (ex - sx - 14) * f, y, 5, 0, Math.PI * 2)
        c.fill()
        c.shadowBlur = 0
      }
    }
    if (q <= 0) return
    const pulse = isHi && t > at + 0.5 ? 1 + Math.sin((t - at) * 4) * 0.03 : 1
    c.save()
    c.translate(x + bw / 2, y)
    c.scale(q * pulse, q * pulse)
    rr(c, -bw / 2, -70, bw, 140, 22)
    c.fillStyle = isHi ? rgba(a1, 0.16) : CARD
    if (isHi) {
      c.shadowColor = a1
      c.shadowBlur = 26
    }
    c.fill()
    c.shadowBlur = 0
    c.strokeStyle = col
    c.lineWidth = isHi ? 4 : 2.5
    c.stroke()
    // 序号
    c.fillStyle = col
    c.beginPath()
    c.arc(0, -70, 20, 0, Math.PI * 2)
    c.fill()
    c.fillStyle = '#0b1220'
    c.font = font(900, 22, NUM)
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText(String(i + 1), 0, -69)
    c.fillStyle = WHITE
    const parts = s.length > 5 && s.includes(' ') ? s.split(' ') : [s]
    parts.slice(0, 2).forEach((ln, j) => {
      fitFont(c, ln, 800, 34, bw - 24)
      c.fillText(ln, 0, 8 + (j - (Math.min(2, parts.length) - 1) / 2) * 40)
    })
    c.restore()
  })
  const note = p.s('note', '')
  if (note) {
    const q = out3(k(t, 0.3 + n * 0.4, 0.4))
    c.save()
    c.globalAlpha *= q
    c.textAlign = 'center'
    c.fillStyle = MUTE
    fitFont(c, note, 600, 30, 880)
    c.fillText(note, 500, 470)
    c.restore()
  }
}

// ── 对比（两边条形从中轴往外长） ──────────────────────────────────────

function drawVersus(e: MgEnv): void {
  const { c, t } = e
  const p = env(e)
  const a1 = p.col('accent', '#3be0ff')
  const a2 = p.col('accent2', '#ff9f43')
  const left = p.s('left', '手工剪辑')
  const right = p.s('right', 'AI 剪辑')
  const rows = list(p.s('rows', '速度/成本/创意/审美')).slice(0, 4)
  const lv = nums(p.s('leftValues', '3/3/9/9'))
  const rv = nums(p.s('rightValues', '9/9/5/4'))
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  const head = (text: string, x: number, col: string, at: number): void => {
    const q = back(k(t, at, 0.45))
    c.save()
    c.globalAlpha *= c01(q * 1.4)
    c.translate(x, 70)
    c.scale(q, q)
    c.font = font(900, 40)
    const wd = Math.min(340, c.measureText(text).width + 60)
    rr(c, -wd / 2, -34, wd, 68, 34)
    c.fillStyle = rgba(col, 0.18)
    c.fill()
    c.strokeStyle = col
    c.lineWidth = 3
    c.stroke()
    c.fillStyle = col
    fitFont(c, text, 900, 40, wd - 30)
    c.fillText(text, 0, 2)
    c.restore()
  }
  head(left, 250, a2, 0.05)
  head(right, 750, a1, 0.2)
  // VS 徽章
  const vq = back(k(t, 0.4, 0.4), 2.2)
  c.save()
  c.translate(500, 70)
  c.scale(vq, vq)
  c.rotate((1 - c01(vq)) * -0.6)
  c.fillStyle = '#ffffff'
  c.beginPath()
  c.arc(0, 0, 40, 0, Math.PI * 2)
  c.fill()
  c.fillStyle = '#0b1220'
  c.font = font(900, 34, NUM)
  c.fillText('VS', 0, 2)
  c.restore()
  const max = Math.max(10, ...lv, ...rv)
  rows.forEach((name, i) => {
    const y = 185 + i * 100
    const at = 0.6 + i * 0.25
    const q = out3(k(t, at, 0.3))
    c.save()
    c.globalAlpha *= q
    c.fillStyle = WHITE
    fitFont(c, name, 800, 32, 150)
    c.fillText(name, 500, y)
    c.restore()
    const L = 300
    const bk = io2(k(t, at + 0.1, 0.7))
    const l = (lv[i] ?? 0) / max
    const r = (rv[i] ?? 0) / max
    const bar = (dir: number, frac: number, col: string, val: number | undefined): void => {
      const len = L * frac * bk
      const x0 = 500 + dir * 90
      c.fillStyle = 'rgba(160,190,255,0.08)'
      rr(c, dir > 0 ? x0 : x0 - L, y - 18, L, 36, 18)
      c.fill()
      if (len > 1) {
        const g = c.createLinearGradient(x0, 0, x0 + dir * L, 0)
        g.addColorStop(0, rgba(col, 0.55))
        g.addColorStop(1, col)
        c.fillStyle = g
        rr(c, dir > 0 ? x0 : x0 - len, y - 18, len, 36, 18)
        c.fill()
      }
      if (val !== undefined && bk > 0.3) {
        c.fillStyle = col
        c.font = font(800, 28, NUM)
        c.textAlign = dir > 0 ? 'left' : 'right'
        c.fillText(String(val), x0 + dir * (len + 16), y + 1)
        c.textAlign = 'center'
      }
    }
    bar(-1, l, a2, lv[i])
    bar(1, r, a1, rv[i])
  })
  const note = p.s('note', '')
  if (note) {
    const q = out3(k(t, 0.6 + rows.length * 0.25 + 0.5, 0.4))
    c.save()
    c.globalAlpha *= q
    c.fillStyle = MUTE
    fitFont(c, note, 500, 26, 900)
    c.fillText(note, 500, 575)
    c.restore()
  }
}

// ── 趋势折线（两条线画出来，终点发光） ─────────────────────────────────

function drawTrend(e: MgEnv): void {
  const { c, t } = e
  const p = env(e)
  const a1 = p.col('accent', '#3be0ff')
  const a2 = p.col('accent2', '#ff9f43')
  const labels = list(p.s('labels', '2020/2021/2022/2023/2024/2025'))
  const A = nums(p.s('aValues', '8/14/25/42/63/82'))
  const B = nums(p.s('bValues', '92/86/75/58/37/18'))
  const title = p.s('title', '剪辑工作量里谁在挑大梁')
  const X0 = 110
  const X1 = 900
  const Y0 = 470
  const Y1 = 140
  const ak = out3(k(t, 0, 0.4))
  c.save()
  c.globalAlpha *= ak
  c.textBaseline = 'middle'
  c.textAlign = 'left'
  c.fillStyle = WHITE
  fitFont(c, title, 900, 40, 700)
  c.fillText(title, X0, 70)
  // 示意角标
  c.font = font(700, 20)
  rr(c, 830, 54, 70, 32, 16)
  c.fillStyle = 'rgba(255,255,255,0.08)'
  c.fill()
  c.fillStyle = MUTE
  c.textAlign = 'center'
  c.fillText(p.s('tag', '示意'), 865, 71)
  // 网格 + 坐标
  c.strokeStyle = LINE
  c.lineWidth = 1.5
  for (let i = 0; i <= 4; i++) {
    const y = Y0 - ((Y0 - Y1) * i) / 4
    c.beginPath()
    c.moveTo(X0, y)
    c.lineTo(X1, y)
    c.stroke()
  }
  c.fillStyle = MUTE
  c.font = font(600, 22, NUM)
  const n = Math.max(2, labels.length, A.length, B.length)
  const xAt = (i: number): number => X0 + ((X1 - X0) * i) / (n - 1)
  labels.forEach((l, i) => c.fillText(l, xAt(i), Y0 + 32))
  c.restore()
  const max = Math.max(100, ...A, ...B)
  const yAt = (v: number): number => Y0 - ((Y0 - Y1) * v) / max
  const series = (vals: number[], col: string, at: number, name: string): void => {
    if (vals.length < 2) return
    const q = io2(k(t, at, 1.6))
    const upto = q * (vals.length - 1)
    c.save()
    c.strokeStyle = col
    c.lineWidth = 6
    c.lineJoin = 'round'
    c.lineCap = 'round'
    c.shadowColor = col
    c.shadowBlur = 16
    c.beginPath()
    let ex = xAt(0)
    let ey = yAt(vals[0])
    c.moveTo(ex, ey)
    for (let i = 1; i < vals.length; i++) {
      if (i - 1 >= upto) break
      const f = Math.min(1, upto - (i - 1))
      ex = xAt(i - 1) + (xAt(i) - xAt(i - 1)) * f
      ey = yAt(vals[i - 1]) + (yAt(vals[i]) - yAt(vals[i - 1])) * f
      c.lineTo(ex, ey)
    }
    c.stroke()
    c.shadowBlur = 0
    // 面积淡淡的一层
    c.globalAlpha *= 0.12
    c.lineTo(ex, Y0)
    c.lineTo(xAt(0), Y0)
    c.closePath()
    c.fillStyle = col
    c.fill()
    c.restore()
    c.fillStyle = col
    c.beginPath()
    c.arc(ex, ey, 9 + (q >= 1 ? Math.sin(t * 5) * 2 : 0), 0, Math.PI * 2)
    c.fill()
    if (q >= 1) {
      c.font = font(800, 26)
      c.textAlign = 'right'
      c.textBaseline = 'middle'
      c.fillText(name, ex - 18, ey - 30)
    }
  }
  series(B, a2, 0.4, p.s('bName', '手工'))
  series(A, a1, 0.6, p.s('aName', 'AI'))
}

// ── 清单（一条条勾上） ────────────────────────────────────────────────

function drawChecklist(e: MgEnv): void {
  const { c, t } = e
  const p = env(e)
  const a1 = p.col('accent', '#3be0ff')
  const title = p.s('title', '剪辑师该做的三件事')
  const items = list(p.s('items', '用好 AI 工具，把粗剪交出去/练好叙事和节奏/建立自己的审美和风格')).slice(0, 4)
  c.textBaseline = 'middle'
  const q0 = out3(k(t, 0, 0.4))
  c.save()
  c.globalAlpha *= q0
  c.textAlign = 'center'
  c.fillStyle = WHITE
  fitFont(c, title, 900, 50, 900)
  c.fillText(title, 500, 90)
  c.restore()
  const rowH = items.length > 3 ? 96 : 112
  items.forEach((s, i) => {
    const y = 200 + i * rowH
    const at = 0.45 + i * 0.5
    const q = out3(k(t, at, 0.4))
    if (q <= 0) return
    c.save()
    c.globalAlpha *= q
    c.translate((1 - q) * -60, 0)
    rr(c, 90, y - 40, 820, 80, 18)
    c.fillStyle = CARD
    c.fill()
    c.strokeStyle = LINE
    c.lineWidth = 2
    c.stroke()
    // 勾：圆圈画出来，再画勾
    const ck = k(t, at + 0.2, 0.45)
    c.strokeStyle = a1
    c.lineWidth = 5
    c.lineCap = 'round'
    c.beginPath()
    c.arc(145, y, 22, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * io2(c01(ck * 1.6)))
    c.stroke()
    const mk = c01((ck * 1.6 - 0.6) / 0.4)
    if (mk > 0) {
      c.beginPath()
      c.moveTo(134, y + 1)
      const m1 = Math.min(1, mk * 2)
      c.lineTo(134 + 8 * m1, y + 1 + 9 * m1)
      if (mk > 0.5) {
        const m2 = (mk - 0.5) * 2
        c.lineTo(142 + 15 * m2, y + 10 - 20 * m2)
      }
      c.stroke()
    }
    c.fillStyle = WHITE
    c.textAlign = 'left'
    fitFont(c, s, 700, 36, 700)
    c.fillText(s, 195, y + 1)
    c.restore()
  })
}

// ── 关键词（大字跳出 + 笔刷下划线） ───────────────────────────────────

function drawKeyword(e: MgEnv): void {
  const { c, t } = e
  const p = env(e)
  const a1 = p.col('accent', '#3be0ff')
  const a2 = p.col('accent2', '#ff9f43')
  const text = p.s('text', '人机协作')
  const note = p.s('note', '重复的交给 AI，故事交给人')
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  const f = fitFont(c, text, 900, 170, 900)
  c.font = font(900, f)
  const chars = [...text]
  const ws = chars.map((ch) => c.measureText(ch).width)
  const total = ws.reduce((a, b) => a + b, 0)
  const g = c.createLinearGradient(500 - total / 2, 0, 500 + total / 2, 0)
  g.addColorStop(0, a2)
  g.addColorStop(1, a1)
  let x = 500 - total / 2
  chars.forEach((ch, i) => {
    const q = k(t, 0.1 + i * 0.08, 0.5)
    if (q > 0) {
      c.save()
      c.globalAlpha *= c01(q * 2)
      c.translate(x + ws[i] / 2, 270 - (1 - back(q, 2.2)) * 90)
      c.rotate((1 - c01(q * 1.5)) * (i % 2 ? 0.2 : -0.2))
      c.fillStyle = g
      c.shadowColor = rgba(a1, 0.5)
      c.shadowBlur = 30
      c.fillText(ch, 0, 0)
      c.restore()
    }
    x += ws[i]
  })
  // 笔刷下划线：两三道粗细不一的线扫过
  const uk = io2(k(t, 0.3 + chars.length * 0.08, 0.5))
  if (uk > 0) {
    c.save()
    c.lineCap = 'round'
    c.strokeStyle = g
    for (let j = 0; j < 3; j++) {
      c.lineWidth = 12 - j * 3
      c.globalAlpha *= 0.85
      c.beginPath()
      const yy = 270 + f * 0.55 + j * 9
      c.moveTo(500 - total / 2 - 10, yy + Math.sin(j) * 3)
      c.quadraticCurveTo(500, yy + 8 - j * 4, 500 - total / 2 - 10 + (total + 20) * uk, yy - 4 + j * 2)
      c.stroke()
    }
    c.restore()
  }
  // 闪光小星
  for (let i = 0; i < 6; i++) {
    const q = k(t, 0.6 + i * 0.12, 0.5)
    if (q <= 0 || q >= 1) continue
    const sx = 500 + (hash(i + 3) - 0.5) * (total + 120)
    const sy = 270 + (hash(i + 13) - 0.5) * f * 1.4
    const r = 14 * Math.sin(q * Math.PI)
    c.fillStyle = i % 2 ? a1 : '#ffffff'
    c.beginPath()
    c.moveTo(sx, sy - r)
    c.lineTo(sx + r * 0.25, sy - r * 0.25)
    c.lineTo(sx + r, sy)
    c.lineTo(sx + r * 0.25, sy + r * 0.25)
    c.lineTo(sx, sy + r)
    c.lineTo(sx - r * 0.25, sy + r * 0.25)
    c.lineTo(sx - r, sy)
    c.lineTo(sx - r * 0.25, sy - r * 0.25)
    c.closePath()
    c.fill()
  }
  if (note) {
    const q = out3(k(t, 0.9 + chars.length * 0.08, 0.45))
    c.save()
    c.globalAlpha *= q
    c.fillStyle = WHITE
    fitFont(c, note, 700, 40, 900)
    c.fillText(note, 500, 470 + (1 - q) * 16)
    c.restore()
  }
}

// ── 结尾提问（问题 + 两个选项，轮流被点一下） ──────────────────────────

function drawEnding(e: MgEnv): void {
  const { c, t } = e
  const p = env(e)
  const a1 = p.col('accent', '#3be0ff')
  const a2 = p.col('accent2', '#ff9f43')
  const q = list(p.s('question', '未来的剪辑师/会是什么样子？'))
  const A = p.s('optionA', '手工派：手艺不会被取代')
  const B = p.s('optionB', 'AI 派：会用 AI 才是新手艺')
  const cta = p.s('cta', '评论区告诉我')
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  q.slice(0, 2).forEach((ln, i) => {
    const qq = out3(k(t, 0.05 + i * 0.15, 0.45))
    c.save()
    c.globalAlpha *= qq
    c.fillStyle = i ? a1 : WHITE
    fitFont(c, ln, 900, 70, 900)
    c.fillText(ln, 500, 120 + i * 92 + (1 - qq) * 24)
    c.restore()
  })
  const opt = (text: string, letter: string, x: number, col: string, at: number, tapAt: number): void => {
    const o = back(k(t, at, 0.45))
    if (o <= 0) return
    const tap = k(t, tapAt, 0.35)
    const press = tap > 0 && tap < 1 ? 1 - Math.sin(tap * Math.PI) * 0.06 : 1
    c.save()
    c.translate(x, 380)
    c.scale(o * press, o * press)
    rr(c, -210, -60, 420, 120, 24)
    c.fillStyle = tap > 0 ? rgba(col, 0.2) : CARD
    c.fill()
    c.strokeStyle = col
    c.lineWidth = 3
    c.stroke()
    c.fillStyle = col
    c.beginPath()
    c.arc(-160, 0, 30, 0, Math.PI * 2)
    c.fill()
    c.fillStyle = '#0b1220'
    c.font = font(900, 32, NUM)
    c.fillText(letter, -160, 2)
    c.fillStyle = WHITE
    c.textAlign = 'left'
    fitFont(c, text, 700, 30, 300)
    c.fillText(text, -115, 1)
    c.restore()
  }
  opt(A, 'A', 270, a2, 0.45, 1.3)
  opt(B, 'B', 730, a1, 0.6, 1.9)
  if (cta) {
    const qq = out3(k(t, 1.0, 0.4))
    const blink = 0.6 + 0.4 * Math.sin(t * 5)
    c.save()
    c.globalAlpha *= qq
    c.fillStyle = MUTE
    fitFont(c, cta, 700, 34, 700)
    c.fillText(cta, 500, 530)
    c.globalAlpha *= blink
    c.fillStyle = a1
    c.beginPath()
    c.moveTo(500, 575)
    c.lineTo(486, 558)
    c.lineTo(514, 558)
    c.closePath()
    c.fill()
    c.restore()
  }
}

// ── 画面框（HUD）：整条片子一段，压在最上面 ──────────────────────────

const pad2 = (n: number): string => String(Math.max(0, Math.floor(n))).padStart(2, '0')

function drawHud(e: MgEnv): void {
  const { c, w, h, t, D } = e
  const p = env(e)
  const a1 = p.col('accent', '#3be0ff')
  const a2 = p.col('accent2', '#ff9f43')
  const u = Math.min(w / 1920, h / 1080)
  const marks = nums(p.s('marks', '0'))
  if (!marks.length) marks.push(0)
  const titles = list(p.s('titles', ''))
  const total = Math.max(marks.length, Math.round(p.n('total', 0)) || 0)
  let idx = 0
  marks.forEach((m, i) => {
    if (t >= m - 0.02) idx = i
  })
  const since = t - (marks[idx] ?? 0)
  const intro = out3(k(t, 0.1, 0.8))
  const m = 36 * u
  c.save()
  c.lineCap = 'square'
  // 四角框：开场从角上长出来；每换一章四个角往里一收再弹回
  const kick = 1 - out3(k(since, 0, 0.5))
  const L = 58 * u * (0.3 + 0.7 * intro) * (1 + kick * 0.35)
  const inset = m + kick * 10 * u
  c.lineWidth = 3 * u
  for (const [sx, sy] of [
    [0, 0],
    [1, 0],
    [0, 1],
    [1, 1]
  ]) {
    const x = sx ? w - inset : inset
    const y = sy ? h - inset : inset
    const dx = sx ? -1 : 1
    const dy = sy ? -1 : 1
    c.strokeStyle = rgba(sx === sy ? a1 : WHITE, (sx === sy ? 0.85 : 0.5) * intro)
    c.beginPath()
    c.moveTo(x + dx * L, y)
    c.lineTo(x, y)
    c.lineTo(x, y + dy * L)
    c.stroke()
  }
  // 左上：频道牌（闪烁的点 + 名字 + 期号）
  const chan = p.s('channel', '剪辑观察室')
  const ep = p.s('tag', '')
  if (chan || ep) {
    const slide = (1 - out3(k(t, 0.25, 0.6))) * -80 * u
    c.save()
    c.globalAlpha *= intro
    c.translate(slide, 0)
    c.font = font(800, 26 * u)
    const tw = chan ? c.measureText(chan).width : 0
    c.font = font(800, 20 * u, NUM)
    const ew = ep ? c.measureText(ep).width + 26 * u : 0
    const x0 = m + 22 * u
    const y0 = m + 18 * u
    const bw = 44 * u + tw + ew + 18 * u
    rr(c, x0, y0, bw, 46 * u, 23 * u)
    c.fillStyle = 'rgba(10,17,34,0.72)'
    c.fill()
    c.strokeStyle = LINE
    c.lineWidth = 1.5 * u
    c.stroke()
    c.fillStyle = rgba(a2, 0.55 + 0.45 * Math.sin(t * 4.2))
    c.beginPath()
    c.arc(x0 + 24 * u, y0 + 23 * u, 7 * u, 0, Math.PI * 2)
    c.fill()
    c.textBaseline = 'middle'
    c.textAlign = 'left'
    c.fillStyle = WHITE
    c.font = font(800, 26 * u)
    c.fillText(chan, x0 + 42 * u, y0 + 24 * u)
    if (ep) {
      const ex = x0 + 42 * u + tw + 14 * u
      rr(c, ex, y0 + 10 * u, ew - 10 * u, 26 * u, 6 * u)
      c.fillStyle = rgba(a1, 0.18)
      c.fill()
      c.fillStyle = a1
      c.font = font(800, 20 * u, NUM)
      c.fillText(ep, ex + 8 * u, y0 + 24 * u)
    }
    c.restore()
  }
  // 右上：章节号（换章时旧号往上滚走、新号从下面滚上来）+ 这一章的标题
  {
    const x = w - m - 22 * u
    const y = m + 62 * u
    const roll = out3(k(since, 0, 0.45))
    c.save()
    c.globalAlpha *= intro
    c.beginPath()
    c.rect(x - 200 * u, y - 60 * u, 200 * u, 70 * u)
    c.clip()
    c.textAlign = 'right'
    c.textBaseline = 'alphabetic'
    c.font = font(900, 64 * u, NUM)
    const tot = ` / ${pad2(total)}`
    c.font = font(700, 24 * u, NUM)
    const totW = c.measureText(tot).width
    c.fillStyle = MUTE
    c.fillText(tot, x, y)
    c.font = font(900, 64 * u, NUM)
    c.fillStyle = WHITE
    c.fillText(pad2(idx + 1), x - totW - 4 * u, y + (1 - roll) * 66 * u)
    if (idx > 0 && roll < 1) {
      c.globalAlpha *= 1 - roll
      c.fillText(pad2(idx), x - totW - 4 * u, y - roll * 66 * u)
    }
    c.restore()
    const title = titles[idx] ?? ''
    if (title) {
      const tt = out3(k(since, 0.12, 0.45))
      c.save()
      c.globalAlpha *= intro * tt
      c.textAlign = 'right'
      c.textBaseline = 'middle'
      c.fillStyle = a1
      fitFont(c, title, 800, 24 * u, 360 * u)
      c.fillText(title, x + (1 - tt) * 40 * u, y + 30 * u)
      c.fillStyle = rgba(a1, 0.7)
      c.fillRect(x - 120 * u * tt, y + 50 * u, 120 * u * tt, 2.5 * u)
      c.restore()
    }
  }
  // 最下面：进度条，章节处有刻度，头上一颗发光点
  {
    const y = h - 20 * u
    const x0 = m + 22 * u
    const x1 = w - m - 22 * u
    const len = (x1 - x0) * intro
    const f = c01(t / Math.max(0.1, D))
    c.save()
    c.fillStyle = 'rgba(255,255,255,0.12)'
    c.fillRect(x0, y - 2 * u, len, 4 * u)
    const g = c.createLinearGradient(x0, 0, x1, 0)
    g.addColorStop(0, a2)
    g.addColorStop(1, a1)
    c.fillStyle = g
    c.fillRect(x0, y - 2 * u, (x1 - x0) * f * intro, 4 * u)
    marks.forEach((mk, i) => {
      if (i === 0) return
      const tx = x0 + (x1 - x0) * c01(mk / Math.max(0.1, D))
      if (tx > x0 + len) return
      c.fillStyle = t >= mk ? WHITE : 'rgba(255,255,255,0.35)'
      c.fillRect(tx - 1.5 * u, y - 7 * u, 3 * u, 14 * u)
    })
    const hx = x0 + (x1 - x0) * f * intro
    const rg = c.createRadialGradient(hx, y, 0, hx, y, 16 * u)
    rg.addColorStop(0, rgba(a1, 0.9))
    rg.addColorStop(1, rgba(a1, 0))
    c.fillStyle = rg
    c.fillRect(hx - 16 * u, y - 16 * u, 32 * u, 32 * u)
    c.restore()
  }
  c.restore()
}

// ── 转场：三道斜色带横扫过去，中间那一下整屏盖住（两句之间换版式就藏在这一下里） ──

function drawWipe(e: MgEnv): void {
  const { c, w, h, t, D } = e
  const p = env(e)
  const a1 = p.col('accent', '#3be0ff')
  const a2 = p.col('accent2', '#ff9f43')
  const toLeft = p.s('dir', 'left') !== 'right'
  const text = p.s('text', '')
  const u = c01(t / Math.max(0.1, D))
  const S = w * 0.2
  const BW = w * 2.2
  const bands: Array<{ col: string; at: number }> = [
    { col: a1, at: 0.36 },
    { col: a2, at: 0.43 },
    { col: '#0b1428', at: 0.5 }
  ]
  c.save()
  if (!toLeft) {
    c.translate(w, 0)
    c.scale(-1, 1)
  }
  for (const b of bands) {
    const local = (u - b.at) / 0.8 + 0.5
    if (local <= 0 || local >= 1) continue
    const x0 = w + (-BW - w) * local
    c.beginPath()
    c.moveTo(x0 + S, 0)
    c.lineTo(x0 + BW, 0)
    c.lineTo(x0 + BW - S, h)
    c.lineTo(x0, h)
    c.closePath()
    c.fillStyle = b.col
    c.fill()
    if (b.at === 0.5 && text) {
      // 最后一道深色带上的字跟着带子走（章节号 + 标题）
      c.save()
      c.translate(x0 + BW / 2, h / 2)
      if (!toLeft) c.scale(-1, 1)
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.fillStyle = WHITE
      fitFont(c, text, 900, h * 0.09, w * 0.7)
      c.fillText(text, 0, 0)
      c.fillStyle = a1
      c.fillRect(-w * 0.06, h * 0.075, w * 0.12, h * 0.008)
      c.restore()
    }
  }
  c.restore()
}

// ── 设计表 ────────────────────────────────────────────────────────────

const RAW_DESIGNS: MgDesign[] = [
  {
    id: 'studio',
    cn: 'MG 演播室背景',
    note: '深海军蓝渐变 + 点阵网格 + 扫过的光带 + 漂浮的小几何件 + 地平线，整片铺满当背景（口播 MG 垫底）',
    sec: 10,
    full: true,
    role: 'bg',
    still: 2,
    params: [ACCENT(), ACCENT2(), C('bgTop', '背景上方', '#0a1122'), C('bgBottom', '背景下方', '#131d36')],
    sounds: [],
    draw: drawStudio
  },
  {
    id: 'title',
    cn: '双行大标题',
    note: '眉题胶囊 + 两行大标题逐字弹进来（第二行渐变色）+ 下划线扫过 + 副标题',
    sec: 5,
    still: 2.2,
    params: [T('kicker', '眉题', '剪辑行业观察'), T('title', '第一行', '手工剪辑'), T('title2', '第二行（渐变色）', 'vs AI 剪辑'), T('sub', '副标题', '剪辑这件事，正在被重写'), ZONE, ACCENT(), ACCENT2()],
    sounds: [{ at: 0.25, sfx: 'whoosh-soft', gain: -14 }, { at: 0.6, sfx: 'title-hit', gain: -12 }, { at: 1.05, sfx: 'swipe-text', gain: -16 }],
    draw: drawTitle
  },
  {
    id: 'timeline',
    cn: '手工剪辑时间线',
    note: '剪辑软件窗口：三条轨的片段一块块排上去，播放头扫过，剪刀「咔」地把 V1 剪开一刀；下面一行说明',
    sec: 6,
    still: 3.2,
    params: [T('caption', '窗口标题', '时间线 · 手工剪辑'), T('note', '下面的说明', '逐帧找剪辑点 · 对口型 · 配字幕 · 全靠手'), ZONE, ACCENT(), ACCENT2()],
    sounds: [{ at: 0.4, sfx: 'tap', gain: -16 }, { at: 0.7, sfx: 'tap', gain: -16 }, { at: 1.0, sfx: 'tap', gain: -16 }, { at: 2.3, sfx: 'snap', gain: -10 }],
    draw: drawTimeline
  },
  {
    id: 'counter',
    cn: '环形大数字',
    note: '环形进度条转到位、中间的数字滚上去 + 单位；右边眉题、两三行说明、一行小注',
    sec: 5,
    still: 2.2,
    params: [
      R('value', '数字', 'text', 0, 100000, 0.1, 6),
      R('decimals', '小数位', 'text', 0, 2, 1, 0),
      T('unit', '单位', '小时'),
      R('ring', '圆环走到多少（0–1）', 'look', 0, 1, 0.01, 0.78),
      Sel('ringTone', '圆环用哪个颜色', 'look', 'accent2', [
        ['accent2', '辅色（橙）'],
        ['accent', '主色（青）']
      ]),
      T('kicker', '眉题', '传统手工剪辑'),
      T('label', '说明（/ 换行）', '剪一条 10 分钟口播/常常要花上几个小时'),
      T('note', '小注', '经验值，因人而异'),
      ZONE,
      // 主色只在圆环用主色时画（参数体检 12-01）
      { ...ACCENT(), when: [{ key: 'ringTone', is: ['accent'] }] },
      ACCENT2()
    ],
    sounds: [{ at: 0.3, sfx: 'number-roll', gain: -12 }, { at: 1.75, sfx: 'ding', gain: -14 }],
    draw: drawCounter
  },
  {
    id: 'aichip',
    cn: 'AI 芯片 + 神经网络',
    note: '中间一块发光芯片（字可改），左右两弧神经网络节点连线、脉冲沿线流进芯片；下面能力标签一个个弹出',
    sec: 6,
    still: 2.4,
    params: [T('chip', '芯片上的字', 'AI'), T('title', '标题', 'AI 剪辑'), T('items', '能力标签（/ 分开，最多 4 个）', '语音转文字/自动粗剪/一键字幕/智能配乐'), ZONE, ACCENT()],
    sounds: [{ at: 0.35, sfx: 'data', gain: -14 }, { at: 1.0, sfx: 'pop', gain: -16 }, { at: 1.22, sfx: 'pop', gain: -16 }, { at: 1.44, sfx: 'pop', gain: -16 }, { at: 1.66, sfx: 'pop', gain: -16 }],
    draw: drawAiChip
  },
  {
    id: 'flow',
    cn: '工作流节点',
    note: '一排圆角节点卡依次弹出、虚线箭头流动、光点沿箭头跑；highlight 指定高亮哪一个（发光、轻轻呼吸）',
    sec: 6,
    still: 2.8,
    params: [T('title', '标题', '现在主流的工作流'), T('items', '节点（/ 分开，2–5 个）', '素材/AI 粗剪/人工精修/成片'), R('highlight', '高亮第几个（0 = 不高亮）', 'look', 0, 5, 1, 2), T('note', '下面的说明', ''), ZONE, ACCENT(), ACCENT2()],
    sounds: [{ at: 0.3, sfx: 'pop', gain: -16 }, { at: 0.7, sfx: 'pop', gain: -16 }, { at: 1.1, sfx: 'pop', gain: -16 }, { at: 1.5, sfx: 'pop', gain: -16 }],
    draw: drawFlow
  },
  {
    id: 'versus',
    cn: '左右对比条',
    note: '两边标题胶囊 + 中间 VS 徽章砸下来，每一项的条形从中轴往两边长（左橙右青）、末端标分数',
    sec: 6,
    still: 2.8,
    params: [T('left', '左边', '手工剪辑'), T('right', '右边', 'AI 剪辑'), T('rows', '对比项（/ 分开，最多 4 个）', '速度/成本/创意/审美'), T('leftValues', '左边分数（/ 分开，0–10）', '3/3/9/9'), T('rightValues', '右边分数（/ 分开，0–10）', '9/9/5/4'), T('note', '下面的小注', ''), ZONE, ACCENT(), ACCENT2()],
    sounds: [{ at: 0.05, sfx: 'whoosh-soft', gain: -16 }, { at: 0.4, sfx: 'impact', gain: -12 }, { at: 0.7, sfx: 'swipe', gain: -18 }],
    draw: drawVersus
  },
  {
    id: 'trend',
    cn: '趋势双折线',
    note: '坐标网格上两条线一路画过去（AI 上升、手工下降），终点发光点 + 名字，右上角「示意」角标',
    sec: 6,
    still: 2.6,
    params: [T('title', '标题', '剪辑工作量里谁在挑大梁'), T('labels', '横轴标签（/ 分开）', '2020/2021/2022/2023/2024/2025'), T('aName', '主色线名字', 'AI'), T('aValues', '主色线数值（/ 分开，0–100）', '8/14/25/42/63/82'), T('bName', '辅色线名字', '手工'), T('bValues', '辅色线数值（/ 分开）', '92/86/75/58/37/18'), T('tag', '角标', '示意'), ZONE, ACCENT(), ACCENT2()],
    sounds: [{ at: 0.4, sfx: 'whoosh-soft', gain: -16 }, { at: 2.2, sfx: 'ding', gain: -14 }],
    draw: drawTrend
  },
  {
    id: 'checklist',
    cn: '勾选清单',
    note: '标题 + 一条条卡片滑进来，圆圈画完再打勾（最多 4 条）',
    sec: 6,
    still: 2.6,
    params: [T('title', '标题', '剪辑师该做的三件事'), T('items', '条目（/ 分开，最多 4 条）', '用好 AI 工具，把粗剪交出去/练好叙事和节奏/建立自己的审美和风格'), ZONE, ACCENT()],
    sounds: [{ at: 0.65, sfx: 'pop', gain: -15 }, { at: 1.15, sfx: 'pop', gain: -15 }, { at: 1.65, sfx: 'pop', gain: -15 }, { at: 2.15, sfx: 'pop', gain: -15 }],
    draw: drawChecklist
  },
  {
    id: 'keyword',
    cn: '关键词大字',
    note: '一个关键词逐字从上面掉下来、渐变色、笔刷下划线扫过、闪几颗小星，下面一行注释',
    sec: 4,
    still: 2,
    params: [T('text', '关键词', '人机协作'), T('note', '注释', '重复的交给 AI，故事交给人'), ZONE, ACCENT(), ACCENT2()],
    sounds: [{ at: 0.15, sfx: 'whoosh-down', gain: -14 }, { at: 0.5, sfx: 'title-hit', gain: -12 }, { at: 0.8, sfx: 'sparkle', gain: -16 }],
    draw: drawKeyword
  },
  {
    id: 'ending',
    cn: '结尾提问',
    note: '两行问题 + A / B 两个选项卡（轮流被点一下）+ 闪烁的「评论区告诉我」',
    sec: 5,
    still: 2.4,
    params: [T('question', '问题（/ 换行）', '未来的剪辑师/会是什么样子？'), T('optionA', '选项 A', '手工派：手艺不会被取代'), T('optionB', '选项 B', 'AI 派：会用 AI 才是新手艺'), T('cta', '最下面一行', '评论区告诉我'), ZONE, ACCENT(), ACCENT2()],
    sounds: [{ at: 0.05, sfx: 'swipe-text', gain: -15 }, { at: 1.3, sfx: 'mouse-click', gain: -14 }, { at: 1.9, sfx: 'mouse-click', gain: -14 }],
    draw: drawEnding
  },
  {
    id: 'hud',
    cn: '节目画面框',
    note: '四角框 + 左上频道牌（闪烁点、期号）+ 右上章节号（换章时数字滚动、标题滑进来）+ 最下面的进度条（章节刻度、发光头），整条片子一段压在最上面',
    sec: 30,
    full: true,
    role: 'hud',
    still: 6,
    params: [
      T('channel', '频道名', '剪辑观察室'),
      T('tag', '期号角标', 'EP.07'),
      T('marks', '每章从第几秒开始（/ 分开）', '0/6/12/18/24'),
      T('titles', '每章标题（/ 分开）', '开场/手工剪辑/AI 剪辑/对比/结尾'),
      R('total', '一共几章（0 = 按章节数）', 'text', 0, 99, 1, 0),
      ACCENT(),
      ACCENT2()
    ],
    sounds: [],
    draw: drawHud
  },
  {
    id: 'wipe',
    cn: '斜色带转场',
    note: '青、橙、深蓝三道斜色带依次横扫过去，正中那一下整屏盖住（换版式藏在这里），深色带上带着章节号 + 标题',
    sec: 0.8,
    full: true,
    role: 'fx',
    still: 0.4,
    params: [
      T('text', '色带上的字', '02  手工剪辑'),
      Sel('dir', '往哪扫', 'transform', 'left', [
        ['left', '从右往左'],
        ['right', '从左往右']
      ]),
      ACCENT(),
      ACCENT2()
    ],
    sounds: [{ at: 0.12, sfx: 'whoosh-soft', gain: -12 }],
    draw: drawWipe
  }
]

/** 一句一段的零件都带「镜头漂移」参数 */
export const EB7M_DESIGNS: ReadonlyArray<MgDesign> = RAW_DESIGNS.map((d) => (d.role ? d : { ...d, params: [...d.params, DRIFT] }))

const BY_ID = new Map(EB7M_DESIGNS.map((d) => [d.id, d]))

/** 画一个设计：背景铺满；其余按 zone 缩进 1000×600 画板，最后 0.4 秒整体淡出 */
export function drawEb7Mg(e: MgEnv, id: string): void {
  const d = BY_ID.get(id)
  if (!d) return
  const { c } = e
  c.save()
  try {
    if (d.full) {
      d.draw(e)
      return
    }
    const out = c01((e.D - e.t) / 0.4)
    if (out <= 0.002) return
    c.globalAlpha *= out
    const b = boardOf(e)
    c.translate(b.ox, b.oy)
    c.scale(b.s, b.s)
    // 镜头漂移：进场时从大 6% 落回来，之后整段慢慢推近 4%、轻轻晃（以画板中心为准）
    const drift = c01(numParam(e.v, 'drift', 0.6))
    if (drift > 0) {
      const z = 1 + drift * (0.06 * (1 - out3(k(e.t, 0, 0.8))) + 0.04 * io2(e.t / Math.max(0.5, e.D)))
      c.translate(500 + Math.sin(e.t * 0.45) * 7 * drift, 300 + Math.cos(e.t * 0.37) * 5 * drift)
      c.rotate(Math.sin(e.t * 0.3) * 0.004 * drift)
      c.scale(z, z)
      c.translate(-500, -300)
    }
    d.draw(e)
  } finally {
    c.restore()
  }
}

export const eb7mDesign = (id: string): MgDesign | undefined => BY_ID.get(id)

// ── 视频效果窗口：fx-eb7m-<id> ─────────────────────────────────────────

export const EB7M_EFFECT_ASSETS: Eb3EffectDef[] = EB7M_DESIGNS.map((d) => ({
  id: `fx-eb7m-${d.id}`,
  name: `三维动效·口播 MG·${d.cn}（${d.note}）`,
  category: 'eb3',
  durationFrames: Math.round(d.sec * 30),
  params: d.params
}))
export const EB7M_IDS: ReadonlySet<string> = new Set(EB7M_EFFECT_ASSETS.map((d) => d.id))

const paintMg: Eb3Painter = (work, ctx, _box, item, v) => {
  const id = item.id.replace(/^fx-eb7m-/, '')
  const d = BY_ID.get(id)
  if (!d) return
  drawEb7Mg({ c: ctx, w: work.width, h: work.height, t: timeOf(item), D: Math.max(0.2, item.duration ?? d.sec), v }, id)
}
export const EB7M_PAINTERS: Record<string, Eb3Painter> = Object.fromEntries(EB7M_EFFECT_ASSETS.map((d) => [d.id, paintMg]))

/** 效果面板缩略图：演播室背景 + 这个设计画完整的那一帧 */
export function paintEb7mThumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!id.startsWith('fx-eb7m-')) return false
  const d = BY_ID.get(id.slice('fx-eb7m-'.length))
  if (!d) return false
  ctx.save()
  drawStudio({ c: ctx, w: width, h: height, t: 2, D: 10, v: {} })
  if (d.role !== 'bg') drawEb7Mg({ c: ctx, w: width, h: height, t: d.still, D: d.sec, v: {} }, d.id)
  ctx.restore()
  return true
}
