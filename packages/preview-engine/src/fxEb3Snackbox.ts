/**
 * 视频效果「多层版式」：第三十三种剪辑风格「甜点包装盒」（fx-eb3-snackbox）。
 *
 * 照参考图（橙红底上一张米白的点心包装盒展开图：模切外轮廓、粉色折线、上下的插舌和侧边的粘口；
 * 每一面是一块双线回纹角的框，墨绿 + 朱红两色线稿印刷，红色圆印章）只取**色彩和版式语言**，元素自己画：
 * - 整个画面是一张摊开的包装盒：橙红底，米白的盒身，四周插舌 / 粘口，面和面之间粉色虚线折痕，外面一圈浅色模切线。
 * - **所有内容都嵌在盒面里**：顶上一面是店名标题；中间一大面是主画面窗（回纹角的双线框，按脸取景，不抠像），
 *   讲到素材时窗像翻盒面一样翻过来换成素材，主画面缩成右下角一枚圆形小窗；
 *   底下一面是字幕（墨绿粗字一个字一个字印出来，上面一行朱红小标题）；旁边一面是重点词的红色圆印章（没有重点词时放一块甜点线稿）。
 * - 装饰全是两色线稿（墨绿描边 + 朱红 / 米白填色）：小花、叶枝、探头的小兔子、蹲着的小猫、草莓蛋糕、马卡龙、樱桃、小星星；
 *   挂在框角、插舌上和盒子外面的橙红底上，轻轻摇摆，兔子耳朵会动。
 *
 * 眉头注释不 import 引擎（技能索引自检会把引擎换成桩），元件表照本文件写，改元件时一起改。
 */

import { withCards } from './fxEb3Cards'
import { trySubFx } from './fxEb3Subs'
import { boolParam, numParam as wnum, strParam as wstr, type MotionValues } from './motionParams'
import { effectFont } from './effectFonts'
import { easeInOut, easeOut, type Eb3EffectDef, type Eb3Painter } from './fxEb3'
import { B, I, R, Sel, T, clamp, clamp01, faceRect, frameOf, pictOf, sec, timeOf, type Box, type Ctx, type FxItem, type Pict } from './fxWgKit'

export const EB3BOX_EFFECT_ASSETS: Eb3EffectDef[] = [
  {
    id: 'fx-eb3-snackbox',
    name: '甜点包装盒（整片：橙红底上一张摊开的米白包装盒，墨绿 + 朱红两色线稿；顶面店名、中间主画面窗（讲到素材翻面换素材）、底面嵌字幕、侧面红印章重点词；小花 / 小兔 / 小猫 / 蛋糕 / 马卡龙等线稿装饰挂在框角和插舌上。加在口播片段上）',
    category: 'eb3',
    durationFrames: 300,
    params: [
      T('title', '顶面的店名大字', '甜心小铺'),
      T('titleSub', '店名下面一行小字', 'SWEET · DAYS · BAKERY'),
      T('tag', '顶面右边的小红标', '每日现做'),
      T('subHead', '字幕面上面那行朱红小标题', '— 今日小语 —'),
      T('info', '字幕面最下面一行小字', 'HANDMADE WITH LOVE'),
      T('words', '重点词红印章（「秒 文字」用 | 分隔，停 hold 秒；字前面加 % = 大数字卡（数字/说明）、> = 清单卡（a/b/c）、" = 金句卡、= = 对比卡（左/右））', ''),
      T('kinds', '用哪些装饰（逗号分隔，空 = 全部）：flower sprig bunny cat cake macaron cherry star', ''),
      Sel('theme', '配色', 'look', 'tomato', [
        ['tomato', '橙红底 + 墨绿朱红（默认）'],
        ['peach', '蜜桃底 + 可可棕玫红'],
        ['matcha', '抹茶底 + 墨绿朱红'],
        ['berry', '莓果底 + 深紫玫红']
      ]),
      R('decor', '装饰多少', 'look', 0, 1.5, 0.01, 1),
      R('faceY', '主画面窗里脸的高度位置（× 窗高）', 'transform', 0.2, 0.6, 0.01, 0.4),
      B('dieline', '模切线和折痕虚线', 'look', true),
      B('subs', '收时间线上的字幕（印在底面）', 'look', true),
      ...Array.from({ length: 6 }, (_, i) => I(i ? `img${i + 1}` : 'img', `素材 ${i + 1}（翻进主画面窗，按素材起点出现）`)),
      sec(R('hold', '一张素材 / 一个重点词最多停多久', 'anim', 0.8, 12, 0.01, 3)),
      sec(R('flip', '翻面用时', 'anim', 0.2, 1.2, 0.01, 0.5)),
      sec(R('inSec', '开场用时', 'anim', 0.2, 2, 0.01, 0.8))
    ]
  }
]

export const EB3BOX_IDS: ReadonlySet<string> = new Set(EB3BOX_EFFECT_ASSETS.map((item) => item.id))

type Tools = { values: (i: FxItem) => MotionValues; snapshot: (s: string, w: HTMLCanvasElement) => HTMLCanvasElement | null; image: (p: string) => CanvasImageSource | null }

// ── 配色 ────────────────────────────────────────────────────────────

/** bg 底、sheet 盒身、ink 主线色（墨绿）、accent 第二色（朱红）、fold 折痕、cut 模切线 */
export type Theme = { bg: string; sheet: string; ink: string; accent: string; fold: string; cut: string }
export const THEMES: Record<string, Theme> = {
  tomato: { bg: '#e4532f', sheet: '#f7f0e2', ink: '#1f5e45', accent: '#d63a2b', fold: '#e58bb4', cut: '#f6b36a' },
  peach: { bg: '#f29a7c', sheet: '#fff5ea', ink: '#5a3a2a', accent: '#e0466a', fold: '#d99ad0', cut: '#ffd2a8' },
  matcha: { bg: '#7fa760', sheet: '#f8f3e3', ink: '#1f5e45', accent: '#d63a2b', fold: '#e58bb4', cut: '#e9f0b0' },
  berry: { bg: '#b8436a', sheet: '#fbf1ee', ink: '#4a2350', accent: '#e0466a', fold: '#f0a3c8', cut: '#f7c1d4' }
}

// ── 形状 ────────────────────────────────────────────────────────────

/** 回纹角：四个角往里折一个小方口 */
function notch(ctx: Ctx | Path2D, x: number, y: number, w: number, h: number, n: number): void {
  const k = Math.max(0, Math.min(n, w / 3, h / 3))
  ctx.moveTo(x + k, y)
  ctx.lineTo(x + w - k, y)
  ctx.lineTo(x + w - k, y + k)
  ctx.lineTo(x + w, y + k)
  ctx.lineTo(x + w, y + h - k)
  ctx.lineTo(x + w - k, y + h - k)
  ctx.lineTo(x + w - k, y + h)
  ctx.lineTo(x + k, y + h)
  ctx.lineTo(x + k, y + h - k)
  ctx.lineTo(x, y + h - k)
  ctx.lineTo(x, y + k)
  ctx.lineTo(x + k, y + k)
  ctx.closePath()
}

/** 插舌 / 粘口：一边贴着盒面的梯形，外沿圆角；side = 朝哪边伸出去 */
function flap(p: Path2D, b: Box, side: 'top' | 'bottom' | 'left' | 'right', depth: number, slant: number, round: number): void {
  const r = Math.min(round, depth * 0.6)
  if (side === 'top' || side === 'bottom') {
    const y0 = side === 'top' ? b.y : b.y + b.h
    const y1 = side === 'top' ? y0 - depth : y0 + depth
    const x0 = b.x
    const x1 = b.x + b.w
    p.moveTo(x0, y0)
    p.lineTo(x0 + slant, y1 + (side === 'top' ? r : -r))
    p.quadraticCurveTo(x0 + slant, y1, x0 + slant + r, y1)
    p.lineTo(x1 - slant - r, y1)
    p.quadraticCurveTo(x1 - slant, y1, x1 - slant, y1 + (side === 'top' ? r : -r))
    p.lineTo(x1, y0)
    p.closePath()
  } else {
    const x0 = side === 'left' ? b.x : b.x + b.w
    const x1 = side === 'left' ? x0 - depth : x0 + depth
    const y0 = b.y
    const y1 = b.y + b.h
    p.moveTo(x0, y0)
    p.lineTo(x1 + (side === 'left' ? r : -r), y0 + slant)
    p.quadraticCurveTo(x1, y0 + slant, x1, y0 + slant + r)
    p.lineTo(x1, y1 - slant - r)
    p.quadraticCurveTo(x1, y1 - slant, x1 + (side === 'left' ? r : -r), y1 - slant)
    p.lineTo(x0, y1)
    p.closePath()
  }
}

/** 一块盒面的框：外面一道回纹角粗线，里面一道细线 */
function panelFrame(ctx: Ctx, b: Box, ink: string, S: number, u = 1): void {
  if (u <= 0) return
  const m = S * 0.018
  const lw = Math.max(1.5, S * 0.0042)
  ctx.save()
  ctx.strokeStyle = ink
  ctx.lineJoin = 'miter'
  const L = (b.w + b.h) * 2.4
  if (u < 1) ctx.setLineDash([L * u, L])
  ctx.lineWidth = lw
  ctx.beginPath()
  notch(ctx, b.x + m, b.y + m, b.w - m * 2, b.h - m * 2, S * 0.022)
  ctx.stroke()
  ctx.lineWidth = Math.max(1, lw * 0.4)
  ctx.beginPath()
  notch(ctx, b.x + m + lw * 2.4, b.y + m + lw * 2.4, b.w - (m + lw * 2.4) * 2, b.h - (m + lw * 2.4) * 2, S * 0.014)
  ctx.stroke()
  ctx.restore()
}

// ── 装饰（两色线稿：ink 描边，accent / sheet 填色；单位 s ≈ 半径） ─────────

export type Deco = 'flower' | 'sprig' | 'bunny' | 'cat' | 'cake' | 'macaron' | 'cherry' | 'star'
export const DECOS: Deco[] = ['flower', 'sprig', 'bunny', 'cat', 'cake', 'macaron', 'cherry', 'star']
export type Pal = { ink: string; accent: string; sheet: string }

function stroke(ctx: Ctx, lw: number, ink: string): void {
  ctx.lineWidth = lw
  ctx.strokeStyle = ink
  ctx.stroke()
}

export function drawDeco(ctx: Ctx, kind: Deco, x: number, y: number, s: number, t: number, ph: number, pal: Pal, lw: number): void {
  if (s < 2) return
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(Math.sin(t * 1.6 + ph) * 0.06)
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  const { ink, accent, sheet } = pal
  switch (kind) {
    case 'flower': {
      ctx.rotate(t * 0.25 + ph)
      for (let i = 0; i < 5; i += 1) {
        const a = (i / 5) * Math.PI * 2
        ctx.beginPath()
        ctx.ellipse(Math.cos(a) * s * 0.5, Math.sin(a) * s * 0.5, s * 0.42, s * 0.3, a, 0, Math.PI * 2)
        ctx.fillStyle = accent
        ctx.fill()
        stroke(ctx, lw, ink)
      }
      ctx.beginPath()
      ctx.arc(0, 0, s * 0.26, 0, Math.PI * 2)
      ctx.fillStyle = sheet
      ctx.fill()
      stroke(ctx, lw, ink)
      ctx.beginPath()
      ctx.arc(0, 0, s * 0.09, 0, Math.PI * 2)
      ctx.fillStyle = ink
      ctx.fill()
      break
    }
    case 'sprig': {
      ctx.beginPath()
      ctx.moveTo(0, s)
      ctx.quadraticCurveTo(s * 0.25, 0, 0, -s)
      stroke(ctx, lw, ink)
      for (let i = 0; i < 3; i += 1) {
        const yy = s * (0.55 - i * 0.55)
        for (const d of [-1, 1]) {
          ctx.save()
          ctx.translate(s * 0.08, yy)
          ctx.rotate(d * 0.9 - 0.2)
          ctx.beginPath()
          ctx.ellipse(0, -s * 0.24, s * 0.12, s * 0.26, 0, 0, Math.PI * 2)
          ctx.fillStyle = ink
          ctx.fill()
          ctx.restore()
        }
      }
      ctx.beginPath()
      ctx.arc(0, -s, s * 0.14, 0, Math.PI * 2)
      ctx.fillStyle = accent
      ctx.fill()
      stroke(ctx, lw * 0.8, ink)
      break
    }
    case 'bunny': {
      // 探头的小兔：两只长耳朵（一只会动），圆脸，腮红，嘴巴
      const wig = Math.sin(t * 3.1 + ph) * 0.18
      for (const [d, a] of [[-1, -0.18], [1, 0.18 + wig]] as Array<[number, number]>) {
        ctx.save()
        ctx.translate(d * s * 0.32, -s * 0.55)
        ctx.rotate(a)
        ctx.beginPath()
        ctx.ellipse(0, -s * 0.55, s * 0.2, s * 0.6, 0, 0, Math.PI * 2)
        ctx.fillStyle = sheet
        ctx.fill()
        stroke(ctx, lw, ink)
        ctx.beginPath()
        ctx.ellipse(0, -s * 0.52, s * 0.08, s * 0.4, 0, 0, Math.PI * 2)
        ctx.fillStyle = accent
        ctx.fill()
        ctx.restore()
      }
      ctx.beginPath()
      ctx.ellipse(0, 0, s * 0.72, s * 0.6, 0, 0, Math.PI * 2)
      ctx.fillStyle = sheet
      ctx.fill()
      stroke(ctx, lw, ink)
      ctx.fillStyle = ink
      for (const d of [-1, 1]) {
        ctx.beginPath()
        ctx.arc(d * s * 0.28, -s * 0.05, s * 0.07, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.fillStyle = accent
      for (const d of [-1, 1]) {
        ctx.beginPath()
        ctx.ellipse(d * s * 0.44, s * 0.15, s * 0.12, s * 0.07, 0, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.beginPath()
      ctx.moveTo(-s * 0.1, s * 0.12)
      ctx.quadraticCurveTo(0, s * 0.24, 0, s * 0.12)
      ctx.quadraticCurveTo(0, s * 0.24, s * 0.1, s * 0.12)
      stroke(ctx, lw * 0.8, ink)
      break
    }
    case 'cat': {
      // 蹲着的小猫：身子、尾巴卷起来、三角耳、眯眼笑
      ctx.beginPath()
      ctx.moveTo(s * 0.5, s * 0.75)
      ctx.quadraticCurveTo(s * 1.1, s * 0.7, s * 0.95, s * 0.1 + Math.sin(t * 2 + ph) * s * 0.08)
      stroke(ctx, lw * 2.2, ink)
      ctx.beginPath()
      ctx.ellipse(0, s * 0.42, s * 0.62, s * 0.5, 0, 0, Math.PI * 2)
      ctx.fillStyle = sheet
      ctx.fill()
      stroke(ctx, lw, ink)
      ctx.beginPath()
      ctx.moveTo(-s * 0.48, -s * 0.28)
      ctx.lineTo(-s * 0.42, -s * 0.85)
      ctx.lineTo(-s * 0.08, -s * 0.52)
      ctx.lineTo(s * 0.08, -s * 0.52)
      ctx.lineTo(s * 0.42, -s * 0.85)
      ctx.lineTo(s * 0.48, -s * 0.28)
      ctx.closePath()
      ctx.fillStyle = sheet
      ctx.fill()
      stroke(ctx, lw, ink)
      ctx.beginPath()
      ctx.ellipse(0, -s * 0.22, s * 0.52, s * 0.42, 0, 0, Math.PI * 2)
      ctx.fillStyle = sheet
      ctx.fill()
      stroke(ctx, lw, ink)
      for (const d of [-1, 1]) {
        ctx.beginPath()
        ctx.arc(d * s * 0.2, -s * 0.22, s * 0.09, Math.PI * 1.1, Math.PI * 1.9)
        stroke(ctx, lw * 0.9, ink)
      }
      ctx.fillStyle = accent
      ctx.beginPath()
      ctx.arc(0, -s * 0.1, s * 0.05, 0, Math.PI * 2)
      ctx.fill()
      ctx.beginPath()
      ctx.ellipse(0, s * 0.05, s * 0.36, s * 0.07, 0, 0, Math.PI * 2)
      ctx.fillStyle = accent
      ctx.fill()
      break
    }
    case 'cake': {
      // 草莓蛋糕一角：两层蛋糕 + 一层奶油 + 顶上一颗草莓
      const w = s * 1.5
      const h = s * 0.9
      ctx.beginPath()
      ctx.moveTo(-w / 2, -h * 0.1)
      ctx.lineTo(w / 2, -h * 0.35)
      ctx.lineTo(w / 2, h * 0.6)
      ctx.lineTo(-w / 2, h * 0.6)
      ctx.closePath()
      ctx.fillStyle = sheet
      ctx.fill()
      stroke(ctx, lw, ink)
      ctx.beginPath()
      ctx.moveTo(-w / 2, h * 0.2)
      ctx.lineTo(w / 2, h * 0.08)
      ctx.lineTo(w / 2, h * 0.22)
      ctx.lineTo(-w / 2, h * 0.34)
      ctx.closePath()
      ctx.fillStyle = accent
      ctx.fill()
      stroke(ctx, lw * 0.7, ink)
      ctx.beginPath()
      ctx.ellipse(s * 0.1, -h * 0.45, s * 0.26, s * 0.3, 0.2, 0, Math.PI * 2)
      ctx.fillStyle = accent
      ctx.fill()
      stroke(ctx, lw, ink)
      ctx.beginPath()
      ctx.moveTo(s * 0.02, -h * 0.75)
      ctx.lineTo(s * 0.2, -h * 0.82)
      stroke(ctx, lw * 1.3, ink)
      break
    }
    case 'macaron': {
      for (const [dy, c] of [[-s * 0.3, accent], [s * 0.3, accent]] as Array<[number, string]>) {
        ctx.beginPath()
        ctx.ellipse(0, dy, s * 0.8, s * 0.3, 0, 0, Math.PI * 2)
        ctx.fillStyle = c
        ctx.fill()
        stroke(ctx, lw, ink)
      }
      ctx.beginPath()
      ctx.rect(-s * 0.72, -s * 0.08, s * 1.44, s * 0.16)
      ctx.fillStyle = sheet
      ctx.fill()
      stroke(ctx, lw * 0.7, ink)
      break
    }
    case 'cherry': {
      ctx.beginPath()
      ctx.moveTo(-s * 0.4, s * 0.3)
      ctx.quadraticCurveTo(-s * 0.2, -s * 0.4, s * 0.15, -s * 0.85)
      ctx.moveTo(s * 0.45, s * 0.35)
      ctx.quadraticCurveTo(s * 0.4, -s * 0.3, s * 0.15, -s * 0.85)
      stroke(ctx, lw, ink)
      ctx.beginPath()
      ctx.ellipse(s * 0.38, -s * 0.85, s * 0.3, s * 0.13, -0.4, 0, Math.PI * 2)
      ctx.fillStyle = ink
      ctx.fill()
      for (const [cx, cy] of [[-s * 0.4, s * 0.45], [s * 0.45, s * 0.5]]) {
        ctx.beginPath()
        ctx.arc(cx, cy, s * 0.32, 0, Math.PI * 2)
        ctx.fillStyle = accent
        ctx.fill()
        stroke(ctx, lw, ink)
        ctx.beginPath()
        ctx.arc(cx - s * 0.1, cy - s * 0.1, s * 0.07, 0, Math.PI * 2)
        ctx.fillStyle = sheet
        ctx.fill()
      }
      break
    }
    case 'star': {
      const k = 0.18
      const r = s * (0.9 + 0.12 * Math.sin(t * 4 + ph))
      ctx.beginPath()
      ctx.moveTo(0, -r)
      ctx.quadraticCurveTo(r * k, -r * k, r, 0)
      ctx.quadraticCurveTo(r * k, r * k, 0, r)
      ctx.quadraticCurveTo(-r * k, r * k, -r, 0)
      ctx.quadraticCurveTo(-r * k, -r * k, 0, -r)
      ctx.closePath()
      ctx.fillStyle = accent
      ctx.fill()
      stroke(ctx, lw * 0.8, ink)
      break
    }
  }
  ctx.restore()
}

// ── 字 ──────────────────────────────────────────────────────────────

export const cjk = (s: string): boolean => /[\u3400-\u9fff]/.test(s)

/** 按宽度折行（中文按字、英文按词） */
export function wrap(ctx: Ctx, text: string, w: number): string[] {
  const out: string[] = []
  const tokens = cjk(text) ? Array.from(text) : text.split(/(\s+)/)
  let line = ''
  for (const tk of tokens) {
    const next = line + tk
    if (line.trim() && ctx.measureText(next.trimEnd()).width > w) {
      out.push(line.trim())
      line = tk.trimStart()
    } else line = next
  }
  if (line.trim()) out.push(line.trim())
  return out
}

/** 一行字缩到 box 里（居中、竖直按墨迹居中） */
export function fitLine(ctx: Ctx, text: string, b: Box, font: string, color: string, spacingK = 0): void {
  if (!text || b.w < 4 || b.h < 4) return
  const F = 100
  ctx.save()
  ctx.font = effectFont(font, F)
  const g = ctx as Ctx & { letterSpacing?: string }
  if ('letterSpacing' in g) g.letterSpacing = `${(F * spacingK).toFixed(1)}px`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  const m = ctx.measureText(text)
  const asc = m.actualBoundingBoxAscent || F * 0.8
  const desc = m.actualBoundingBoxDescent || F * 0.12
  const k = Math.min(b.w / Math.max(1, m.width), b.h / (asc + desc))
  ctx.translate(b.x + b.w / 2, b.y + b.h / 2 + ((asc - desc) / 2) * k)
  ctx.scale(k, k)
  ctx.fillStyle = color
  ctx.fillText(text, 0, 0)
  ctx.restore()
}

/** 折成几行后把字均匀分到每一行（中文不按「塞满一行再换」，免得最后一行只剩一个字）；英文保持按词折 */
export function balance(ctx: Ctx, text: string, lines: string[]): string[] {
  if (lines.length < 2 || !cjk(text)) return lines
  const cs = Array.from(text.replace(/\s+/g, ''))
  const n = lines.length
  const per = Math.ceil(cs.length / n)
  const out: string[] = []
  for (let i = 0; i < cs.length; i += per) out.push(cs.slice(i, i + per).join(''))
  void ctx
  return out
}

// ── 版面 ────────────────────────────────────────────────────────────

type Lay = { title: Box; main: Box; sub: Box; key: Box; flaps: Array<{ b: Box; side: 'top' | 'bottom' | 'left' | 'right'; d: number }> }

function layoutOf(W: number, H: number, S: number, land: boolean): Lay {
  if (!land) {
    const x = W * 0.08
    const w = W * 0.84
    const title: Box = { x, y: H * 0.075, w, h: H * 0.13 }
    const main: Box = { x, y: title.y + title.h, w, h: H * 0.46 }
    const rowY = main.y + main.h
    const rowH = H * 0.225
    const sub: Box = { x, y: rowY, w: w * 0.63, h: rowH }
    const key: Box = { x: x + w * 0.63, y: rowY, w: w * 0.37, h: rowH }
    return {
      title,
      main,
      sub,
      key,
      flaps: [
        { b: { x: x + w * 0.12, y: title.y, w: w * 0.76, h: 0 }, side: 'top', d: H * 0.045 },
        { b: { x: x + w * 0.06, y: rowY + rowH, w: w * 0.5, h: 0 }, side: 'bottom', d: H * 0.04 },
        { b: { x: key.x + key.w * 0.12, y: rowY + rowH, w: key.w * 0.76, h: 0 }, side: 'bottom', d: H * 0.028 },
        { b: { x, y: main.y + main.h * 0.14, w: 0, h: main.h * 0.72 }, side: 'left', d: W * 0.05 },
        { b: { x: x + w, y: main.y + main.h * 0.14, w: 0, h: main.h * 0.72 }, side: 'right', d: W * 0.05 }
      ]
    }
  }
  const y = H * 0.12
  const h = H * 0.76
  const title: Box = { x: W * 0.06, y, w: W * 0.2, h }
  const main: Box = { x: title.x + title.w, y, w: W * 0.42, h }
  const cx = main.x + main.w
  const cw = W * 0.26
  const sub: Box = { x: cx, y, w: cw, h: h * 0.6 }
  const key: Box = { x: cx, y: y + h * 0.6, w: cw, h: h * 0.4 }
  void S
  return {
    title,
    main,
    sub,
    key,
    flaps: [
      { b: { x: main.x + main.w * 0.1, y, w: main.w * 0.8, h: 0 }, side: 'top', d: H * 0.07 },
      { b: { x: main.x + main.w * 0.1, y: y + h, w: main.w * 0.8, h: 0 }, side: 'bottom', d: H * 0.07 },
      { b: { x: title.x, y: y + h * 0.12, w: 0, h: h * 0.76 }, side: 'left', d: W * 0.03 },
      { b: { x: cx + cw, y: y + h * 0.12, w: 0, h: h * 0.76 }, side: 'right', d: W * 0.03 }
    ]
  }
}

const subMemo = new Map<string, { text: string; at: number }>()

// ── fx-eb3-snackbox ─────────────────────────────────────────────────

function paintBox(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Tools): void {
  const { W, H, S, land } = frameOf(work)
  const t = timeOf(item)
  const snap = tools.snapshot('eb3-snackbox', work)
  if (!snap || typeof document === 'undefined') return
  const th = THEMES[wstr(v, 'theme', 'tomato')] ?? THEMES.tomato
  const pal: Pal = { ink: th.ink, accent: th.accent, sheet: th.sheet }
  const hold = clamp(wnum(v, 'hold', 3), 0.5, 30)
  const flipSec = clamp(wnum(v, 'flip', 0.5), 0.1, 3)
  const inSec = clamp(wnum(v, 'inSec', 0.8), 0.1, 4)
  const decorK = clamp(wnum(v, 'decor', 1), 0, 3)
  const kindsP = wstr(v, 'kinds', '')
    .split(/[,，\s]+/)
    .map((s) => s.trim())
    .filter((s): s is Deco => (DECOS as string[]).includes(s))
  const kinds = kindsP.length ? kindsP : DECOS
  const pick = (want: Deco, i: number): Deco => (kinds.includes(want) ? want : kinds[i % kinds.length])
  const lay = layoutOf(W, H, S, land)
  const lw = Math.max(1.4, S * 0.0038)
  const intro = (d: number, len = inSec): number => easeOut(clamp01((t - d) / len))
  const pop = (d: number): number => {
    const u = clamp01((t - d) / 0.4)
    if (u <= 0) return 0
    const c = 1.8
    return u >= 1 ? 1 : 1 + (c + 1) * (u - 1) ** 3 + c * (u - 1) ** 2
  }

  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
  ctx.fillStyle = th.bg
  ctx.fillRect(0, 0, W, H)

  // ── 盒身：开场从中间往外摊开（整张轻微放大 + 渐显） ──
  const open = intro(0, inSec * 0.7)
  const cxS = W / 2
  const cyS = H / 2
  ctx.save()
  ctx.translate(cxS, cyS)
  const sc = 0.92 + 0.08 * open
  ctx.scale(sc, sc * (0.6 + 0.4 * open))
  ctx.translate(-cxS, -cyS)
  ctx.globalAlpha = clamp01(open * 1.6)
  const body = new Path2D()
  for (const b of [lay.title, lay.main, lay.sub, lay.key]) body.rect(b.x, b.y, b.w, b.h)
  for (const f of lay.flaps) flap(body, f.b, f.side, f.d, f.d * 0.55, S * 0.02)
  if (boolParam(v, 'dieline', true)) {
    // 模切线：盒身外面一圈浅色线（往外描粗一圈再盖上盒身）
    ctx.strokeStyle = th.cut
    ctx.lineWidth = S * 0.012
    ctx.lineJoin = 'round'
    ctx.stroke(body)
  }
  ctx.fillStyle = th.sheet
  ctx.fill(body)
  if (boolParam(v, 'dieline', true)) {
    // 折痕：面和面之间、插舌根部的粉色虚线
    ctx.save()
    ctx.strokeStyle = th.fold
    ctx.lineWidth = Math.max(1, S * 0.0024)
    ctx.setLineDash([S * 0.012, S * 0.008])
    ctx.beginPath()
    const seg = (x0: number, y0: number, x1: number, y1: number): void => {
      ctx.moveTo(x0, y0)
      ctx.lineTo(x1, y1)
    }
    if (!land) {
      seg(lay.main.x - S * 0.03, lay.main.y, lay.main.x + lay.main.w + S * 0.03, lay.main.y)
      seg(lay.main.x - S * 0.03, lay.sub.y, lay.main.x + lay.main.w + S * 0.03, lay.sub.y)
      seg(lay.key.x, lay.key.y, lay.key.x, lay.key.y + lay.key.h)
      seg(lay.main.x, lay.main.y, lay.main.x, lay.main.y + lay.main.h)
      seg(lay.main.x + lay.main.w, lay.main.y, lay.main.x + lay.main.w, lay.main.y + lay.main.h)
    } else {
      seg(lay.main.x, lay.main.y - S * 0.03, lay.main.x, lay.main.y + lay.main.h + S * 0.03)
      seg(lay.sub.x, lay.sub.y - S * 0.03, lay.sub.x, lay.sub.y + lay.main.h + S * 0.03)
      seg(lay.key.x, lay.key.y, lay.key.x + lay.key.w, lay.key.y)
      seg(lay.main.x, lay.main.y, lay.main.x + lay.main.w, lay.main.y)
      seg(lay.main.x, lay.main.y + lay.main.h, lay.main.x + lay.main.w, lay.main.y + lay.main.h)
    }
    for (const f of lay.flaps) {
      if (f.side === 'top' || f.side === 'bottom') seg(f.b.x, f.b.y, f.b.x + f.b.w, f.b.y)
      else seg(f.b.x, f.b.y, f.b.x, f.b.y + f.b.h)
    }
    ctx.stroke()
    ctx.restore()
  }
  ctx.restore()

  // ── 顶面：店名 + 小字 + 小红标，两边各一枝花 ──
  const T0 = lay.title
  panelFrame(ctx, T0, th.ink, S, intro(0.15))
  const title = wstr(v, 'title', '甜心小铺').trim()
  const titleSub = wstr(v, 'titleSub', '').trim()
  const tag = wstr(v, 'tag', '').trim()
  {
    const a = intro(0.3, 0.45)
    ctx.save()
    ctx.globalAlpha = a
    const pad = S * 0.06
    const tagW = tag ? Math.min(T0.w * 0.2, S * 0.17) : 0
    const inner: Box = land
      ? { x: T0.x + pad * 0.6, y: T0.y + T0.h * 0.22, w: T0.w - pad * 1.2, h: T0.h * 0.5 }
      : { x: T0.x + pad + S * 0.04, y: T0.y + T0.h * 0.2, w: T0.w - pad * 2 - S * 0.04 - tagW, h: T0.h * 0.6 }
    if (land) {
      // 横屏顶面是竖条：店名竖排
      const chars = Array.from(title)
      const ch = Math.min(inner.h / Math.max(1, chars.length), inner.w * 0.8)
      chars.forEach((c, i) => fitLine(ctx, c, { x: inner.x + (inner.w - ch) / 2, y: inner.y + i * ch, w: ch, h: ch * 0.9 }, 'serif', th.ink))
      if (titleSub) fitLine(ctx, titleSub, { x: T0.x + pad * 0.5, y: T0.y + T0.h * 0.8, w: T0.w - pad, h: S * 0.022 }, 'poppins', th.accent, 0.08)
    } else {
      fitLine(ctx, title, { ...inner, h: inner.h * 0.72 }, 'serif', th.ink, 0.06)
      if (titleSub) fitLine(ctx, titleSub, { x: inner.x, y: inner.y + inner.h * 0.78, w: inner.w, h: inner.h * 0.2 }, 'poppins', th.accent, 0.1)
      if (tag) {
        // 小红标：竖排两三个字的朱红长方印
        const tb: Box = { x: T0.x + T0.w - pad - tagW * 0.75, y: T0.y + T0.h * 0.2, w: tagW * 0.62, h: T0.h * 0.6 }
        ctx.fillStyle = th.accent
        ctx.beginPath()
        notch(ctx, tb.x, tb.y, tb.w, tb.h, S * 0.008)
        ctx.fill()
        const cs = Array.from(tag).slice(0, 4)
        const chh = (tb.h * 0.84) / cs.length
        cs.forEach((c, i) => fitLine(ctx, c, { x: tb.x + tb.w * 0.18, y: tb.y + tb.h * 0.08 + i * chh, w: tb.w * 0.64, h: chh * 0.82 }, 'serif', th.sheet))
      }
    }
    ctx.restore()
    if (!land && decorK > 0) {
      drawDeco(ctx, pick('sprig', 0), T0.x + S * 0.06, T0.y + T0.h * 0.5, S * 0.04 * pop(0.6), t, 0.3, pal, lw * 0.8)
    }
  }

  // ── 中间一面：主画面窗（讲到素材翻面换素材，主画面缩成右下角圆窗） ──
  const M0 = lay.main
  panelFrame(ctx, M0, th.ink, S, intro(0.1))
  const win: Box = { x: M0.x + S * 0.045, y: M0.y + S * 0.045, w: M0.w - S * 0.09, h: M0.h - S * 0.09 }
  const matAt = wstr(v, '__materialAt', '').split(',').map((s) => (s.trim() ? parseFloat(s) : Number.NaN))
  const pictAt = (k: number): Pict | null => (k < 0 ? null : pictOf(tools.image(wstr(v, k ? `img${k + 1}` : 'img', '')) ?? null))
  const mats = matAt.map((at, k) => ({ at, k })).filter((m) => Number.isFinite(m.at)).sort((a, b) => a.at - b.at)
  type Seg = { t: number; k: number }
  const segs: Seg[] = [{ t: 0, k: -1 }]
  mats.forEach((m, i) => {
    const start = Math.max(m.at, segs[segs.length - 1].t)
    if (segs[segs.length - 1].t >= start - 1e-6) segs.pop()
    segs.push({ t: start, k: m.k })
    const nx = mats[i + 1]
    if (!nx || nx.at > m.at + hold + 0.05) segs.push({ t: m.at + hold, k: -1 })
  })
  if (!segs.length) segs.push({ t: 0, k: -1 })
  let si = 0
  segs.forEach((s, i) => {
    if (s.t <= t + 1e-6) si = i
  })
  const fu = si > 0 ? clamp01((t - segs[si].t) / flipSec) : 1
  const showSeg = fu < 0.5 ? segs[si - 1] : segs[si]
  const flipX = si > 0 && fu < 1 ? Math.abs(Math.cos(fu * Math.PI)) : 1
  const face = faceRect(item, box, null)
  const faceY = clamp(wnum(v, 'faceY', 0.4), 0.1, 0.8)
  const drawMain = (g: Ctx, r: Box): void => {
    const s = Math.max(r.w / box.w, r.h / box.h, (r.h * 0.3) / Math.max(1, face.h))
    let dx = r.x + r.w / 2 - (face.x + face.w / 2) * s
    let dy = r.y + r.h * faceY - (face.y + face.h / 2) * s
    dx = clamp(dx, r.x + r.w - (box.x + box.w) * s, r.x - box.x * s)
    dy = clamp(dy, r.y + r.h - (box.y + box.h) * s, r.y - box.y * s)
    g.save()
    g.transform(s, 0, 0, s, dx, dy)
    g.drawImage(snap, 0, 0)
    g.restore()
  }
  const winIn = intro(0.2, inSec * 0.8)
  let medallion: { x: number; y: number; r: number } | null = null
  // 弹信息卡（withCards 给的 __cardK）：和出素材一样翻面，窗里换成空白盒面、主画面缩成右上角圆窗，
  // 卡片放进圆窗下面那块（正在出素材时也放这块，盖住素材下半、不压圆窗里的脸）
  const ck = clamp01(wnum(v, '__cardK', 0))
  if (ck > 0) {
    const rF = Math.min(win.w, win.h) * 0.2
    const top = win.y + rF * 2 + S * 0.03 + S * 0.012 + S * 0.012
    v.__cardSlot = `${win.x},${top},${win.w},${Math.max(0, win.y + win.h - top)}`
  }
  if (winIn > 0.01) {
    const pict = showSeg.k >= 0 ? pictAt(showSeg.k) : null
    const cardOn = ck > 0 && !pict
    // 翻面进度：进场跟 __cardK；退场跟卡片缩小对齐（卡片快没了正好翻到一半，翻回来就是人），不留空白盒面
    const ckF = Math.min(ck, 1 - clamp01(wnum(v, '__cardOut', 0)))
    // 卡片翻面：前半压扁、过了一半换成空白盒面
    const fX = cardOn ? flipX * Math.abs(Math.cos(ckF * Math.PI)) : flipX
    const blank = cardOn && ckF >= 0.5
    const ww = win.w * fX
    const wb: Box = { x: win.x + (win.w - ww) / 2, y: win.y + win.h * (1 - winIn) * 0.5, w: ww, h: win.h * winIn }
    ctx.save()
    ctx.beginPath()
    notch(ctx, wb.x, wb.y, wb.w, wb.h, S * 0.03 * fX)
    ctx.clip()
    ctx.fillStyle = th.sheet
    ctx.fillRect(wb.x, wb.y, wb.w, wb.h)
    // 翻面：内容按窗的满宽画好，横向跟着压扁
    ctx.translate(win.x + win.w / 2, 0)
    ctx.scale(fX, 1)
    ctx.translate(-(win.x + win.w / 2), 0)
    if (pict) {
      const s = Math.max(win.w / pict.iw, win.h / pict.ih)
      ctx.drawImage(pict.img, win.x + (win.w - pict.iw * s) / 2, win.y + (win.h - pict.ih * s) / 2, pict.iw * s, pict.ih * s)
    } else if (!blank) drawMain(ctx, win)
    ctx.restore()
    ctx.save()
    ctx.strokeStyle = th.ink
    ctx.lineWidth = lw * 1.2
    ctx.beginPath()
    notch(ctx, wb.x, wb.y, wb.w, wb.h, S * 0.03 * fX)
    ctx.stroke()
    ctx.restore()
    // 素材在窗里时（或翻成卡片面时）：主画面缩成右上角一枚圆窗（米白圈 + 墨绿线），弹出来
    if ((pict && flipX > 0.98) || blank) {
      const k = pict ? pop(segs[si].t + flipSec * 0.6) : easeOut(clamp01((ckF - 0.5) / 0.5))
      const r = Math.min(win.w, win.h) * 0.2 * k
      if (r > 2) {
        const cx = win.x + win.w - r - S * 0.03
        const cy = win.y + r + S * 0.03
        medallion = { x: cx, y: cy, r }
        ctx.save()
        ctx.beginPath()
        ctx.arc(cx, cy, r + S * 0.012, 0, Math.PI * 2)
        ctx.fillStyle = th.sheet
        ctx.fill()
        ctx.strokeStyle = th.ink
        ctx.lineWidth = lw
        ctx.stroke()
        ctx.beginPath()
        ctx.arc(cx, cy, r, 0, Math.PI * 2)
        ctx.clip()
        drawMain(ctx, { x: cx - r, y: cy - r, w: r * 2, h: r * 2 })
        ctx.restore()
        ctx.beginPath()
        ctx.arc(cx, cy, r, 0, Math.PI * 2)
        ctx.strokeStyle = th.accent
        ctx.lineWidth = lw
        ctx.stroke()
      }
    }
  }
  // 框角装饰：左上探头小兔、右上一簇小花、左下小猫、右下蛋糕（有圆窗时让开）
  if (decorK > 0) {
    // 左上一簇小花、左下探头小兔（耳朵朝上伸进窗里）、右下蹲着的小猫、右上叶枝 + 小花（有圆窗时右上让开）、左边粘口上一块蛋糕
    const ds = S * 0.085 * Math.sqrt(decorK)
    drawDeco(ctx, pick('flower', 2), win.x + ds * 0.15, win.y + ds * 0.15, ds * 0.7 * pop(0.8), t, 1.3, pal, lw)
    drawDeco(ctx, pick('flower', 3), win.x + ds * 1.0, win.y - ds * 0.1, ds * 0.42 * pop(0.85), t, 2.2, pal, lw)
    drawDeco(ctx, pick('bunny', 1), win.x + ds * 0.85, win.y + win.h - ds * 0.25, ds * pop(0.7), t, 0.1, pal, lw)
    drawDeco(ctx, pick('cat', 4), win.x + win.w - ds * 0.85, win.y + win.h - ds * 0.45, ds * 0.9 * pop(0.9), t, 0.7, pal, lw)
    if (!medallion) {
      drawDeco(ctx, pick('sprig', 9), win.x + win.w - ds * 0.25, win.y + ds * 0.55, ds * 0.6 * pop(0.95), t, 2.6, pal, lw)
      drawDeco(ctx, pick('flower', 10), win.x + win.w - ds * 0.05, win.y - ds * 0.05, ds * 0.5 * pop(1.0), t, 0.5, pal, lw)
    }
    const fl = lay.flaps.find((f) => f.side === 'left')
    if (fl) drawDeco(ctx, pick('cake', 5), fl.b.x - fl.d * 0.45, fl.b.y + fl.b.h * 0.5, ds * 0.55 * pop(1.05), t, 2.9, pal, lw * 0.9)
  }

  // ── 底面：字幕（朱红小标题 + 墨绿粗字一个字一个字印出来 + 一行小字） ──
  const U0 = lay.sub
  panelFrame(ctx, U0, th.ink, S, intro(0.25))
  let sub = boolParam(v, 'subs', true) ? wstr(v, '__sub', '').replace(/\*\*/g, '').trim() : ''
  let subT = Math.max(0, wnum(v, '__subT', 0))
  const mk = `${item.clipId ?? '?'}|${item.id}`
  const memo = subMemo.get(mk)
  if (sub) {
    if (subMemo.size > 32) subMemo.clear()
    subMemo.set(mk, { text: sub, at: t })
  } else if (memo && t >= memo.at && t - memo.at < 3) {
    sub = memo.text
    subT = 10
  }
  {
    const pad = S * 0.055
    const inner: Box = { x: U0.x + pad, y: U0.y + pad * 0.9, w: U0.w - pad * 2, h: U0.h - pad * 1.8 }
    const a = intro(0.4, 0.4)
    ctx.save()
    ctx.globalAlpha = a
    const head = wstr(v, 'subHead', '').trim()
    const info = wstr(v, 'info', '').trim()
    const hh = head ? inner.h * 0.16 : 0
    const ih = info ? inner.h * 0.12 : 0
    if (head) fitLine(ctx, head, { x: inner.x + inner.w * 0.15, y: inner.y, w: inner.w * 0.7, h: hh }, 'heavy', th.accent, 0.05)
    if (info) fitLine(ctx, info, { x: inner.x + inner.w * 0.1, y: inner.y + inner.h - ih, w: inner.w * 0.8, h: ih * 0.8 }, 'poppins', th.ink, 0.12)
    const tb: Box = { x: inner.x, y: inner.y + hh + inner.h * 0.04, w: inner.w, h: inner.h - hh - ih - inner.h * 0.08 }
    // 选了别的字幕动画就照它画在字幕格里（小标题 / 小字照常画）
    const fxDone = tb.h > 4 && trySubFx(ctx, v, tb, { fg: th.ink, hl: th.accent, family: 'sans', weight: 900, size: Math.min(S * 0.068, tb.h * 0.5) })
    if (sub && tb.h > 4 && !fxDone) {
      let fs = Math.min(S * 0.068, tb.h * 0.5)
      let lines: string[] = []
      for (let i = 0; i < 8; i += 1) {
        ctx.font = effectFont('heavy', fs)
        lines = balance(ctx, sub, wrap(ctx, sub, tb.w))
        if (lines.length <= 3 && lines.length * fs * 1.25 <= tb.h) break
        fs *= 0.88
      }
      ctx.font = effectFont('heavy', fs)
      ctx.fillStyle = th.ink
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      const total = Array.from(sub).length
      let shown = Math.ceil(total * clamp01(subT / Math.max(0.25, Math.min(0.9, total * 0.05))))
      const y0 = tb.y + tb.h / 2 - ((lines.length - 1) * fs * 1.25) / 2
      lines.forEach((ln, i) => {
        const cs = Array.from(ln)
        const n = Math.max(0, Math.min(cs.length, shown))
        shown -= cs.length
        if (n <= 0) return
        const full = ctx.measureText(ln).width
        ctx.textAlign = 'left'
        ctx.fillText(cs.slice(0, n).join(''), tb.x + (tb.w - full) / 2, y0 + i * fs * 1.25)
      })
    }
    ctx.restore()
  }

  // ── 侧面：重点词红印章 / 没有重点词时一块甜点线稿 ──
  const K0 = lay.key
  panelFrame(ctx, K0, th.ink, S, intro(0.3))
  const words: Array<{ t: number; text: string; end: number }> = []
  for (const part of wstr(v, 'words', '').split('|')) {
    const m = part.trim().match(/^(\d+(?:\.\d+)?)\s+(.+)$/)
    if (m) words.push({ t: parseFloat(m[1]), text: m[2].trim(), end: 0 })
  }
  words.sort((a, b) => a.t - b.t)
  words.forEach((w2, i) => (w2.end = Math.min(w2.t + hold, words[i + 1]?.t ?? Infinity)))
  const wd = words.find((w2) => t >= w2.t && t < w2.end)
  const kc = { x: K0.x + K0.w / 2, y: K0.y + K0.h / 2 }
  const kr = Math.min(K0.w, K0.h) * 0.34
  // 甜点线稿：重点词盖下来时缩走，印章收起后弹回来
  const lastEnd = words.filter((w2) => w2.end <= t).reduce((a, w2) => Math.max(a, w2.end), -Infinity)
  const idleK = wd ? 1 - easeInOut(clamp01((t - wd.t) / 0.15)) : Math.min(pop(0.9), Number.isFinite(lastEnd) ? pop(lastEnd + 0.1) : 1)
  if (idleK > 0.01 && decorK > 0) {
    const bob = Math.sin(t * 2.2) * kr * 0.05
    drawDeco(ctx, pick('macaron', 6), kc.x - kr * 0.3, kc.y - kr * 0.3 + bob, kr * 0.72 * idleK, t, 0.4, pal, lw)
    drawDeco(ctx, pick('cherry', 7), kc.x + kr * 0.5, kc.y + kr * 0.4 - bob, kr * 0.62 * idleK, t, 1.9, pal, lw)
    drawDeco(ctx, 'star', kc.x - kr * 0.7, kc.y + kr * 0.65, kr * 0.22 * idleK, t, 0.8, pal, lw * 0.8)
  }
  if (wd) {
    // 印章：从大往下盖（1.5 → 1，带一点晃），停 hold 秒，最后 0.2 秒缩走
    const u = clamp01((t - wd.t) / 0.28)
    const outK = easeInOut(clamp01((wd.end - t) / 0.2))
    const k = (1.5 - 0.5 * easeOut(u)) * outK
    const a = clamp01(u * 3) * outK
    if (k > 0.02) {
      ctx.save()
      ctx.globalAlpha = a
      ctx.translate(kc.x, kc.y)
      ctx.rotate(-0.12 + (1 - u) * 0.2)
      ctx.scale(k, k)
      ctx.beginPath()
      ctx.arc(0, 0, kr, 0, Math.PI * 2)
      ctx.fillStyle = th.accent
      ctx.fill()
      ctx.beginPath()
      ctx.arc(0, 0, kr * 0.86, 0, Math.PI * 2)
      ctx.strokeStyle = th.sheet
      ctx.lineWidth = Math.max(1.2, kr * 0.04)
      ctx.stroke()
      const cs = Array.from(wd.text)
      if (cjk(wd.text) && cs.length === 4) {
        // 四个字排成田字格（印章的排法）
        const c = kr * 0.5
          ;[[0, 0], [1, 0], [0, 1], [1, 1]].forEach(([col, row], i) =>
            fitLine(ctx, cs[i], { x: (col - 1) * c * 1.02, y: (row - 1) * c * 1.02, w: c * 0.95, h: c * 0.95 }, 'serif', th.sheet)
          )
      } else fitLine(ctx, wd.text, { x: -kr * 0.7, y: -kr * 0.32, w: kr * 1.4, h: kr * 0.64 }, cjk(wd.text) ? 'serif' : 'luckiest', th.sheet)
      ctx.restore()
    }
  }

  // ── 插舌上和盒子外面的小装饰 ──
  if (decorK > 0) {
    const ds = S * 0.055 * Math.sqrt(decorK)
    const spots: Array<[Deco, number, number, number]> = land
      ? [
        ['flower', lay.main.x + lay.main.w * 0.5, lay.main.y - H * 0.035, 1],
        ['cherry', lay.main.x + lay.main.w * 0.5, lay.main.y + lay.main.h + H * 0.035, 0.9],
        ['star', W * 0.03, H * 0.06, 0.6],
        ['flower', W * 0.97, H * 0.94, 0.8],
        ['star', W * 0.97, H * 0.07, 0.5]
      ]
      : [
        ['flower', lay.title.x + lay.title.w * 0.5, lay.title.y - H * 0.022, 0.9],
        ['cherry', lay.sub.x + lay.main.w * 0.31, lay.sub.y + lay.sub.h + H * 0.02, 0.8],
        ['star', W * 0.04, H * 0.035, 0.6],
        ['star', W * 0.95, H * 0.97, 0.55],
        ['flower', W * 0.04, H * 0.965, 0.7],
        ['star', W * 0.96, H * 0.04, 0.45]
      ]
    spots.forEach(([k0, x, y, s], i) => {
      const k = i < 2 ? pick(k0, i + 8) : k0
      drawDeco(ctx, k, x, y, ds * s * pop(0.9 + i * 0.07), t, i * 1.37, pal, lw * 0.85)
    })
  }
  ctx.restore()
}

export const EB3BOX_PAINTERS: Record<string, Eb3Painter> = {
  'fx-eb3-snackbox': withCards(paintBox, { paper: '#fff5e6', edge: '#e05a4f', fg: '#5a2a20', accent: '#e0302a' }, 'words')
}

/** 效果面板缩略图：橙红底 + 米白盒身 + 绿框 + 红印章 */
export function paintEb3BoxThumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!EB3BOX_IDS.has(id)) return false
  const W = width
  const H = height
  const S = Math.min(W, H)
  const th = THEMES.tomato
  ctx.save()
  ctx.fillStyle = th.bg
  ctx.fillRect(0, 0, W, H)
  const b: Box = { x: W * 0.14, y: H * 0.12, w: W * 0.72, h: H * 0.76 }
  ctx.fillStyle = th.sheet
  ctx.fillRect(b.x, b.y, b.w, b.h)
  ctx.strokeStyle = th.ink
  ctx.lineWidth = Math.max(1, S * 0.02)
  ctx.beginPath()
  notch(ctx, b.x + S * 0.05, b.y + S * 0.05, b.w - S * 0.1, b.h * 0.55, S * 0.05)
  ctx.stroke()
  ctx.fillStyle = th.accent
  ctx.beginPath()
  ctx.arc(b.x + b.w * 0.72, b.y + b.h * 0.8, S * 0.1, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
  return true
}
