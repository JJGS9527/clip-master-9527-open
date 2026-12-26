/**
 * 字幕动画里「字以外」要画的东西：上一句被分割 / 顶上去 / 滚上去、关键词轨道、关键词巨字、
 * 鼠标选中框、拉丝残影线、手绘下划线、墨迹晕染。
 *
 * ## 跨句上下文
 *
 * 字幕片段原来各画各的，一条字幕不知道上一句说了什么。几种文字动画
 * （上下分割降亮度、顶上去变暗、句子滚动、关键词轨道）要接着上一句做，所以引擎在画字幕时
 * 查同一条字幕轨上前面几条字幕，把文字、关键词、间隔塞进参数（只对 `SUBTITLE_CONTEXT_IDS`
 * 里的动画塞，见 engine.ts 的 `captionContextOf`）：
 * - `__prevText` / `__prevKey` / `__prevGap`：紧挨着的上一句、它的关键词、它结束到这句开始隔了几秒；
 * - `__prevTexts` / `__prevKeys`：往前最多 4 句（旧 → 新）；
 * - `__nextGap`：这句结束到下一句开始隔了几秒（接得紧就不做出场，让下一句接着演）。
 * 这些值每一帧现查，改字、挪位置、删句子以后立刻跟着变；AI 不用、也不该自己往参数里写。
 *
 * ## 分层
 *
 * engine.ts 的 `paintSubtitleText` 在三个地方调这里：
 * - `back`：整组变换之前、底色之前（画布原坐标）—— 上一句、轨道、巨字、拉丝线；
 * - `mid`：底色之后、字之前（跟着整组变换）—— 选中框、墨迹；
 * - `front`：所有字画完之后 —— 鼠标指针、手绘下划线。
 */
import { applyEase } from './split'

/** 上一句和这一句隔得比这短才算「接着说」，上一句的动画才接上 */
export const CONTEXT_GAP_SEC = 0.8

/**
 * 上一句只在换句那一下陪着演：入场动画做完后再留 0.25 秒，接着 0.3 秒淡完。
 * 一直压在这一句上下会成两行灰字重影，读的人分不清哪句是现在说的。
 */
function contextFade(localSec: number, inSec: number): number {
  const hold = Math.max(0.05, inSec) + 0.25
  return 1 - applyEase('easeInOut', (localSec - hold) / 0.3)
}

/** 需要引擎塞跨句上下文的动画 */
export const SUBTITLE_CONTEXT_IDS: ReadonlySet<string> = new Set(['splitDim', 'pushDim', 'rollStack', 'keyTrack'])

export function subtitleAnimWantsContext(id: string): boolean {
  return SUBTITLE_CONTEXT_IDS.has(id)
}

export type SubtitleContext = {
  prevText: string
  prevKey: string
  prevGap: number
  /** 往前几句，旧 → 新（最后一个就是 prevText） */
  prevTexts: string[]
  prevKeys: string[]
  nextGap: number
}

function strList(value: unknown): string[] {
  if (Array.isArray(value)) return value.filter((item): item is string => typeof item === 'string')
  return []
}

export function readSubtitleContext(params: Record<string, unknown>): SubtitleContext | null {
  const prevText = typeof params.__prevText === 'string' ? params.__prevText.replace(/\s*\n\s*/g, ' ').trim() : ''
  const gapRaw = Number(params.__prevGap)
  const nextRaw = Number(params.__nextGap)
  const prevKey = typeof params.__prevKey === 'string' ? params.__prevKey.trim() : ''
  let prevTexts = strList(params.__prevTexts).map((item) => item.replace(/\s*\n\s*/g, ' ').trim()).filter(Boolean)
  let prevKeys = strList(params.__prevKeys).map((item) => item.trim()).filter(Boolean)
  if (!prevTexts.length && prevText) prevTexts = [prevText]
  if (!prevKeys.length && prevKey) prevKeys = [prevKey]
  if (!prevText && !prevKeys.length) return null
  return {
    prevText,
    prevKey,
    prevGap: Number.isFinite(gapRaw) ? Math.max(0, gapRaw) : 99,
    prevTexts,
    prevKeys,
    nextGap: Number.isFinite(nextRaw) ? Math.max(0, nextRaw) : 99
  }
}

/** 下一句接得紧：这句不做出场（下一句的动画会把它分割 / 顶走 / 滚走） */
export function subtitleHoldsOut(anim: string, params: Record<string, unknown>): boolean {
  if (!SUBTITLE_CONTEXT_IDS.has(anim)) return false
  const next = Number(params.__nextGap)
  return Number.isFinite(next) && next <= CONTEXT_GAP_SEC
}

/** 字幕窗口动画卡片的演示数据（缩略图里也能看出「接上一句」的效果） */
export function subtitleThumbExtras(anim: string): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  if (SUBTITLE_CONTEXT_IDS.has(anim)) {
    out.__prevText = '上一句字幕'
    out.__prevKey = '上一句'
    out.__prevGap = 0
    out.__prevTexts = ['更早一句', '上一句字幕']
    out.__prevKeys = ['开头', '上一句']
  }
  if (KEYWORD_DEMO_IDS.has(anim)) out.keyword = '效果'
  return out
}

const KEYWORD_DEMO_IDS = new Set(['keyTrack', 'accentPop', 'bigUnder', 'selectHi', 'slotRoll', 'doodleUnder'])

export type SubtitleSceneChar = {
  cx: number
  y: number
  w: number
  line: number
  index: number
  ch: string
  accent: boolean
}

export type SubtitleSceneInfo = {
  ctx: CanvasRenderingContext2D
  anim: string
  width: number
  height: number
  localSec: number
  inSec: number
  totalSec: number
  /** 这一层该用的透明度（已含片段透明度和出场） */
  alpha: number
  fontSize: number
  lineH: number
  /** 主行的完整 font 字符串 */
  font: string
  color: string
  accentColor: string
  strokeColor: string
  strokeWidth: number
  shadowColor: string
  /** 字幕锚点（画布像素） */
  anchorX: number
  anchorY: number
  maxWidth: number
  rows: Array<{ x: number; y: number; w: number }>
  chars: SubtitleSceneChar[]
  keyword: string
  selectColor: string
  context: SubtitleContext | null
}

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v))
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t

function hash01(a: number, b: number): number {
  const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453
  return v - Math.floor(v)
}

function withAlpha(color: string, a: number): string {
  const hex = color.trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i)
  if (!hex) return color
  const h = hex[1].length === 3 ? [...hex[1]].map((c) => c + c).join('') : hex[1]
  const n = Number.parseInt(h, 16)
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${clamp01(a).toFixed(3)})`
}

/** 上一句是不是「刚说完、接着这句」 */
function linkedPrev(info: SubtitleSceneInfo): SubtitleContext | null {
  const c = info.context
  if (!c || !c.prevText || c.prevGap > CONTEXT_GAP_SEC) return null
  return c
}

type LineOpts = {
  scale?: number
  scaleY?: number
  alpha: number
  blur?: number
  /** 只画字的上半截 / 下半截（沿字自己的中线切，切口跟着 dy 一起走） */
  half?: 'top' | 'bottom'
  dy?: number
  key?: string
  /** 关键词着色（false = 全句同一个颜色） */
  tintKey?: boolean
  color?: string
}

/**
 * 画一整行字（上一句用）：和当前字幕同字体，描边 + 柔影，宽了就整体缩到画得下；关键词按强调色。
 * 原点在 (cx, cy)，`scale` / `scaleY` 绕这一点缩放。
 */
function drawLine(info: SubtitleSceneInfo, text: string, cx: number, cy: number, o: LineOpts): void {
  const { ctx, fontSize } = info
  if (!text || o.alpha <= 0.003) return
  ctx.save()
  ctx.font = info.font
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  const chars = [...text]
  const widths = chars.map((ch) => ctx.measureText(ch).width)
  const total = widths.reduce((a, b) => a + b, 0)
  const fit = total > info.maxWidth ? info.maxWidth / total : 1
  ctx.translate(cx, cy + (o.dy ?? 0))
  if (o.half) {
    const big = info.lineH * 3
    ctx.beginPath()
    ctx.rect(-info.width * 2, o.half === 'top' ? -big : 0, info.width * 4, big)
    ctx.clip()
  }
  const s = (o.scale ?? 1) * fit
  ctx.scale(s, s * (o.scaleY ?? 1))
  ctx.globalAlpha = clamp01(o.alpha)
  if ((o.blur ?? 0) > 0.25) ctx.filter = `blur(${(o.blur ?? 0).toFixed(2)}px)`
  const key = o.key ?? ''
  const keyAt = key ? text.indexOf(key) : -1
  const isKey = (i: number): boolean => keyAt >= 0 && i >= keyAt && i < keyAt + key.length
  let x = -total / 2
  const xs = widths.map((w) => {
    const at = x
    x += w
    return at
  })
  if (info.strokeWidth > 0.001) {
    ctx.lineWidth = Math.max(1, fontSize * info.strokeWidth)
    ctx.strokeStyle = info.strokeColor
    chars.forEach((ch, i) => ctx.strokeText(ch, xs[i], 0))
  }
  ctx.shadowColor = info.shadowColor
  ctx.shadowBlur = fontSize * 0.25
  ctx.shadowOffsetY = fontSize * 0.05
  chars.forEach((ch, i) => {
    ctx.fillStyle = o.tintKey !== false && isKey(i) ? info.accentColor : (o.color ?? info.color)
    ctx.fillText(ch, xs[i], 0)
  })
  ctx.restore()
}

/** 当前这条字幕整块的上沿 / 下沿（行中心 ± 半行） */
function blockSpan(info: SubtitleSceneInfo): [number, number] {
  if (!info.rows.length) return [info.anchorY - info.lineH / 2, info.anchorY + info.lineH / 2]
  return [info.rows[0].y - info.lineH / 2, info.rows[info.rows.length - 1].y + info.lineH / 2]
}

/** 要强调的字：有关键词用关键词，没有就整句（顺序和 subtitleCharPose 里的 accentRank / index 一致） */
function targetChars(info: SubtitleSceneInfo): SubtitleSceneChar[] {
  const acc = info.chars.filter((c) => c.accent)
  return acc.length ? acc : info.chars
}

// ── back：上一句 / 轨道 / 巨字 / 拉丝线 ───────────────────────────────

function paintSplitDim(info: SubtitleSceneInfo): void {
  const prev = linkedPrev(info)
  if (!prev) return
  const { localSec, inSec, fontSize, anchorX, anchorY, ctx } = info
  const [top, bottom] = blockSpan(info)
  // 上一句沿字的中线一刀切开：上半截往上、下半截往下让出位置，随后降亮度、退成背景
  const e = applyEase('easeOutQuart', localSec / Math.max(0.05, inSec * 0.9))
  const open = (bottom - top) / 2 + fontSize * 0.18
  const dim = applyEase('easeOut', (localSec - inSec * 0.35) / Math.max(0.05, inSec))
  const a = info.alpha * lerp(1, 0.26, dim) * contextFade(localSec, inSec)
  const blur = dim * fontSize * 0.035
  drawLine(info, prev.prevText, anchorX, anchorY, { alpha: a, blur, half: 'top', dy: -e * open, key: prev.prevKey, tintKey: dim < 0.5 })
  drawLine(info, prev.prevText, anchorX, anchorY, { alpha: a, blur, half: 'bottom', dy: e * open, key: prev.prevKey, tintKey: dim < 0.5 })
  // 切开那一下：中线上一道亮光，跟着裂缝张开淡掉
  const flash = (1 - e) * clamp01(localSec / 0.04)
  if (flash > 0.01) {
    ctx.save()
    ctx.font = info.font
    const w = Math.min(info.maxWidth, ctx.measureText(prev.prevText).width) * (1.02 + e * 0.12)
    const g = ctx.createLinearGradient(anchorX - w / 2, 0, anchorX + w / 2, 0)
    g.addColorStop(0, 'rgba(255,255,255,0)')
    g.addColorStop(0.5, `rgba(255,255,255,${(0.95 * flash).toFixed(3)})`)
    g.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.globalAlpha = info.alpha
    ctx.fillStyle = g
    ctx.shadowColor = '#ffffff'
    ctx.shadowBlur = fontSize * 0.4
    ctx.fillRect(anchorX - w / 2, anchorY - Math.max(1, fontSize * 0.03), w, Math.max(2, fontSize * 0.06))
    ctx.restore()
  }
}

function paintPushDim(info: SubtitleSceneInfo): void {
  const prev = linkedPrev(info)
  if (!prev) return
  const { localSec, inSec, fontSize, lineH, anchorX, anchorY } = info
  const [top] = blockSpan(info)
  // 上一句被这一句从下面顶上去：缩小、变灰、留在上面一行当「上文」
  const e = applyEase('easeOutQuart', localSec / Math.max(0.05, inSec))
  const s = lerp(1, 0.7, e)
  const toY = top - lineH * 0.08 - fontSize * 0.7 * 0.6
  drawLine(info, prev.prevText, anchorX, lerp(anchorY, toY, e), {
    scale: s,
    alpha: info.alpha * lerp(1, 0.42, e) * contextFade(localSec, inSec),
    key: prev.prevKey,
    tintKey: e < 0.4,
    color: e > 0.4 ? '#d8d8d8' : info.color
  })
}

function paintRollStack(info: SubtitleSceneInfo): void {
  const c = info.context
  if (!c || !c.prevText || c.prevGap > CONTEXT_GAP_SEC) return
  const { localSec, inSec, lineH, anchorX } = info
  const [top] = blockSpan(info)
  // 提词器转轮：上一句、上上句在一个圆柱面上往上滚，越远越扁、越淡、越糊
  const e = applyEase('easeInOut', localSec / Math.max(0.05, inSec * 1.1))
  const list = c.prevTexts.slice(-3)
  list.forEach((text, i) => {
    const slot = -(list.length - i)
    const pos = slot + (1 - e)
    const ang = Math.max(-1.35, Math.min(1.35, pos * 0.62))
    const y = top + lineH * 0.5 + Math.sin(ang) * lineH * 1.55
    const sy = Math.max(0.05, Math.cos(ang))
    const a = clamp01(1 - Math.abs(pos) * 0.38) ** 1.3
    if (a <= 0.01) return
    drawLine(info, text, anchorX, y, {
      scale: 1 - Math.min(0.3, Math.abs(pos) * 0.14),
      scaleY: sy,
      alpha: info.alpha * a * contextFade(localSec, inSec * 1.1),
      blur: Math.abs(pos) * info.fontSize * 0.035,
      key: Math.abs(pos) < 0.5 ? (c.prevKeys[c.prevKeys.length - (list.length - i)] ?? '') : '',
      color: Math.abs(pos) < 0.5 ? info.color : '#e6e6e6'
    })
  })
}

type Pill = { text: string; x: number; w: number }

/** 一排胶囊的位置（调用前 ctx.font 要设成胶囊字号） */
function pillLayout(ctx: CanvasRenderingContext2D, keys: string[], cx: number, pad: number, gap: number): Pill[] {
  const ws = keys.map((k) => ctx.measureText(k).width + pad * 2)
  const total = ws.reduce((a, b) => a + b, 0) + gap * Math.max(0, keys.length - 1)
  let x = cx - total / 2
  return keys.map((text, i) => {
    const p = { text, x, w: ws[i] }
    x += ws[i] + gap
    return p
  })
}

function drawPill(info: SubtitleSceneInfo, p: Pill, y: number, h: number, size: number, alpha: number, lit: boolean, scale = 1): void {
  const { ctx } = info
  if (alpha <= 0.003) return
  ctx.save()
  ctx.globalAlpha = clamp01(alpha)
  const cx = p.x + p.w / 2
  ctx.translate(cx, y)
  ctx.scale(scale, scale)
  const r = h / 2
  ctx.beginPath()
  if (typeof ctx.roundRect === 'function') ctx.roundRect(-p.w / 2, -h / 2, p.w, h, r)
  else ctx.rect(-p.w / 2, -h / 2, p.w, h)
  if (lit) {
    ctx.shadowColor = withAlpha(info.accentColor, 0.6)
    ctx.shadowBlur = size * 0.8
    ctx.fillStyle = info.accentColor
    ctx.fill()
    ctx.shadowBlur = 0
  } else {
    ctx.fillStyle = 'rgba(12,14,20,0.55)'
    ctx.fill()
    ctx.lineWidth = Math.max(1, size * 0.07)
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'
    ctx.stroke()
  }
  ctx.font = info.font.replace(/\d+px/, `${Math.round(size)}px`)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = lit ? '#15161a' : 'rgba(255,255,255,0.82)'
  ctx.fillText(p.text, 0, size * 0.04)
  ctx.restore()
}

function paintKeyTrack(info: SubtitleSceneInfo): void {
  const { ctx, localSec, inSec, fontSize, anchorX } = info
  const c = info.context
  // 关键词轨道一整段话都在：上一句隔得久（换段了）就不接旧词
  const olds = c && c.prevGap <= 2.5 ? c.prevKeys.filter(Boolean) : []
  const cur = info.keyword
  if (!cur && !olds.length) return
  const [top] = blockSpan(info)
  const size = fontSize * 0.5
  const h = size * 1.75
  const railY = top - fontSize * 0.55 - h / 2
  ctx.save()
  ctx.font = info.font.replace(/\d+px/, `${Math.round(size)}px`)
  const pad = size * 0.7
  const gap = size * 1.6
  const before = olds.slice(-4)
  const after = [...olds.slice(-3), ...(cur ? [cur] : [])]
  const L0 = pillLayout(ctx, before, anchorX, pad, gap)
  const L1 = pillLayout(ctx, after, anchorX, pad, gap)
  ctx.restore()
  const fly0 = inSec * 0.55
  const flyDur = 0.45
  const shift = applyEase('easeInOut', (localSec - fly0) / flyDur)
  // 上一句刚说完：轨道本来就在屏幕上，直接接着；隔了一会儿才重新淡入
  const kIn = c && c.prevGap <= CONTEXT_GAP_SEC ? 1 : clamp01(localSec / 0.25)
  // 轨道线 + 节点
  const all = [...L0, ...L1]
  if (!all.length) return
  const left = Math.min(...all.map((p) => p.x)) - size * 1.2
  const right = Math.max(...all.map((p) => p.x + p.w)) + size * 1.2
  ctx.save()
  ctx.globalAlpha = info.alpha * kIn
  const g = ctx.createLinearGradient(left, 0, right, 0)
  g.addColorStop(0, 'rgba(255,255,255,0)')
  g.addColorStop(0.15, 'rgba(255,255,255,0.6)')
  g.addColorStop(0.85, 'rgba(255,255,255,0.6)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = g
  ctx.fillRect(left, railY - Math.max(0.5, size * 0.04), right - left, Math.max(1, size * 0.08))
  ctx.restore()
  // 旧词：从旧位置挪到新位置，最老的一个往左滑出去
  const oldIn1 = after.length - (cur ? 1 : 0)
  before.forEach((text, i) => {
    const from = L0[i]
    const j = i - (before.length - oldIn1)
    const to = j >= 0 ? L1[j] : null
    const x = to ? lerp(from.x, to.x, shift) : from.x - shift * size * 4
    const a = to ? 1 : 1 - shift
    drawPill(info, { text, x, w: from.w }, railY, h, size, info.alpha * kIn * a * 0.9, false)
  })
  if (!cur) return
  const slot = L1[L1.length - 1]
  // 新词从句子里的关键词位置飞上轨道，落位时弹一下、亮成强调色
  const keyChars = info.chars.filter((ch) => ch.accent)
  const src = keyChars.length
    ? { x: (keyChars[0].cx - keyChars[0].w / 2 + keyChars[keyChars.length - 1].cx + keyChars[keyChars.length - 1].w / 2) / 2, y: keyChars[0].y }
    : { x: anchorX, y: info.anchorY }
  const f = clamp01((localSec - fly0) / flyDur)
  if (f <= 0) return
  const ef = applyEase('easeInOutQuad', f)
  const tx = slot.x + slot.w / 2
  const x = lerp(src.x, tx, ef)
  // On phones, the enlarged pill used to be fully visible while it was still
  // over the spoken word. Keep its horizontal take-off and the landing bounce,
  // but reserve the whole text block, including its first line, for the caption.
  const portrait = info.height > info.width
  const startY = portrait ? Math.min(src.y, top - h - fontSize * 0.04) : src.y
  const y = lerp(startY, railY, ef) - Math.sin(f * Math.PI) * fontSize * (portrait ? 0.23 : 0.9)
  const land = clamp01((localSec - fly0 - flyDur) / 0.3)
  const s = f < 1 ? lerp(fontSize / size, 1, ef) : 1 + Math.sin(land * Math.PI) * 0.18
  drawPill(info, { text: cur, x: x - slot.w / 2, w: slot.w }, y, h, size, info.alpha * clamp01(f * 4), f >= 0.6, s)
}

function paintBigUnder(info: SubtitleSceneInfo): void {
  const word = info.keyword.trim()
  if (!word) return
  const { ctx, localSec, inSec, totalSec, fontSize, anchorX, anchorY } = info
  const k = applyEase('easeOutQuart', (localSec - inSec * 0.2) / Math.max(0.05, inSec * 1.3))
  if (k <= 0.002) return
  ctx.save()
  ctx.font = info.font
  const n = Math.max(1, [...word].length)
  const base = ctx.measureText(word).width / Math.max(1, fontSize)
  // 巨字：字号是正文的 3 倍左右，宽度不超过画面 92%
  const bs = Math.min(fontSize * 3.3, (info.width * 0.92) / Math.max(0.5, base), (info.width * 0.92) / n)
  ctx.font = info.font.replace(/^(italic )?\d+ /, '$1900 ').replace(/\d+px/, `${Math.round(bs)}px`)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const drift = 1 + 0.05 * clamp01(localSec / Math.max(0.5, totalSec))
  const s = (1.4 - 0.4 * k) * drift
  ctx.translate(anchorX, anchorY - fontSize * 0.1)
  ctx.scale(s, s)
  ctx.globalAlpha = info.alpha * k
  const lw = Math.max(1, bs * 0.025)
  if (!drawHollowWord(ctx, word, bs, lw, info.accentColor)) {
    // 没有离屏画布（不在页面里）时的退路：只填不描，至少不出重叠线
    const g = ctx.createLinearGradient(0, -bs * 0.5, 0, bs * 0.5)
    g.addColorStop(0, withAlpha(info.accentColor, 0.5))
    g.addColorStop(1, withAlpha(info.accentColor, 0.12))
    ctx.fillStyle = g
    ctx.fillText(word, 0, 0)
  }
  ctx.restore()
}

const hollowPool: { ring: HTMLCanvasElement | null; fill: HTMLCanvasElement | null } = { ring: null, fill: null }

function hollowCanvas(which: 'ring' | 'fill', w: number, h: number): CanvasRenderingContext2D | null {
  if (typeof document === 'undefined') return null
  let c = hollowPool[which]
  if (!c) {
    c = document.createElement('canvas')
    hollowPool[which] = c
  }
  if (c.width !== w || c.height !== h) {
    c.width = w
    c.height = h
  }
  const g = c.getContext('2d')
  if (!g) return null
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.globalCompositeOperation = 'source-over'
  g.globalAlpha = 1
  g.clearRect(0, 0, w, h)
  return g
}

/**
 * 半透明渐变填充 + 外描边的巨字，画在 ctx 当前坐标系的原点（字的中心）。
 *
 * 不能直接 fillText + strokeText：很多中文字体（尤其粗体 / 可变字重）一个字由好几块互相重叠的笔画轮廓拼成，
 * strokeText 会把每块轮廓都描一圈，填充又是半透明的，重叠处的线全透出来，看上去像一块块叠起来的字。
 * 这里在离屏画布上分两张做：
 * - 外圈：描粗一倍，再用整块字形（不透明 fillText）destination-out 挖掉 —— 只剩字外面那一圈，里面的重叠线一起被挖掉；
 * - 填充：先不透明 fillText 得到整块字形蒙版，再 source-in 铺渐变 —— 重叠处不会叠出更深的块。
 * 两张不重叠，合起来按 ctx 当前的 globalAlpha 贴回去。离屏按当前缩放取分辨率，放大时不发虚。
 */
function drawHollowWord(ctx: CanvasRenderingContext2D, word: string, bs: number, lw: number, color: string): boolean {
  const m = ctx.getTransform()
  const scale = Math.max(0.1, Math.hypot(m.a, m.b))
  const w = ctx.measureText(word).width + bs * 0.4 + lw * 4
  const h = bs * 1.6 + lw * 4
  // 太大的离屏（4K 导出 + 放大入场）压到 4096 以内，宁可略糊也别分配几十 MB
  const res = Math.min(scale, 4096 / Math.max(1, w), 4096 / Math.max(1, h))
  const cw = Math.max(1, Math.ceil(w * res))
  const ch = Math.max(1, Math.ceil(h * res))
  const ring = hollowCanvas('ring', cw, ch)
  const fill = hollowCanvas('fill', cw, ch)
  if (!ring || !fill) return false
  for (const g of [ring, fill]) {
    g.setTransform(res, 0, 0, res, cw / 2, ch / 2)
    g.font = ctx.font
    g.textAlign = 'center'
    g.textBaseline = 'middle'
  }
  // 外圈
  ring.lineJoin = 'round'
  // 描边居中在轮廓上，里面那一半会被挖掉：描两倍粗，留在外面的正好是原来的 lw
  ring.lineWidth = lw * 2
  ring.strokeStyle = withAlpha(color, 0.85)
  ring.strokeText(word, 0, 0)
  ring.globalCompositeOperation = 'destination-out'
  ring.fillStyle = '#000'
  ring.fillText(word, 0, 0)
  // 填充
  fill.fillStyle = '#000'
  fill.fillText(word, 0, 0)
  fill.globalCompositeOperation = 'source-in'
  const grad = fill.createLinearGradient(0, -bs * 0.5, 0, bs * 0.5)
  grad.addColorStop(0, withAlpha(color, 0.5))
  grad.addColorStop(1, withAlpha(color, 0.12))
  fill.fillStyle = grad
  fill.fillRect(-w / 2, -h / 2, w, h)
  // 贴回去（ctx 的 globalAlpha 照常生效）：离屏中心对齐原点
  const { ring: ringCanvas, fill: fillCanvas } = hollowPool
  if (!ringCanvas || !fillCanvas) return false
  const dw = cw / res
  const dh = ch / res
  ctx.drawImage(fillCanvas, -dw / 2, -dh / 2, dw, dh)
  ctx.drawImage(ringCanvas, -dw / 2, -dh / 2, dw, dh)
  return true
}

function paintStreaks(info: SubtitleSceneInfo): void {
  const { ctx, localSec, inSec, fontSize } = info
  const e = applyEase('easeOut', localSec / Math.max(0.05, inSec * 1.3))
  if (e >= 0.995) return
  ctx.save()
  info.rows.forEach((row, r) => {
    const offs = [-0.3, 0.02, 0.28]
    offs.forEach((o, j) => {
      const len = (1 - e) * info.width * (0.28 + hash01(r, j) * 0.25)
      const x0 = row.x + row.w * (0.2 + 0.6 * e) + hash01(r, j + 5) * fontSize
      const y = row.y + o * fontSize
      const g = ctx.createLinearGradient(x0, 0, x0 + len, 0)
      const col = j === 1 ? info.accentColor : '#ffffff'
      g.addColorStop(0, withAlpha(col, 0.85 * (1 - e)))
      g.addColorStop(1, withAlpha(col, 0))
      ctx.globalAlpha = info.alpha
      ctx.fillStyle = g
      ctx.fillRect(x0, y - fontSize * 0.025, len, Math.max(1, fontSize * (j === 1 ? 0.07 : 0.04)))
    })
  })
  ctx.restore()
}

// ── mid：选中框 / 墨迹 ────────────────────────────────────────────────

/** 选中进度：句子进完场后开始拖，按字数定时长 */
function selectTiming(inSec: number, count: number): { t0: number; dur: number } {
  return { t0: inSec * 0.9 + 0.1, dur: Math.min(0.8, Math.max(0.3, count * 0.09)) }
}

function paintSelectBox(info: SubtitleSceneInfo): void {
  const list = targetChars(info)
  if (!list.length) return
  const { ctx, localSec, fontSize } = info
  const { t0, dur } = selectTiming(info.inSec, list.length)
  const s = clamp01((localSec - t0) / dur) * list.length
  if (s <= 0) return
  ctx.save()
  ctx.globalAlpha = info.alpha * 0.92
  ctx.fillStyle = info.selectColor
  list.forEach((c, k) => {
    const cover = clamp01(s - k)
    if (cover <= 0) return
    const x = c.cx - c.w / 2 - 0.5
    ctx.fillRect(x, c.y - fontSize * 0.64, (c.w + 1) * cover, fontSize * 1.28)
  })
  ctx.restore()
}

function paintInkBlot(info: SubtitleSceneInfo): void {
  const { ctx, localSec, inSec, fontSize } = info
  const k = applyEase('easeOutSine', localSec / Math.max(0.05, inSec * 1.6))
  if (k <= 0.002) return
  ctx.save()
  info.rows.forEach((row, r) => {
    // 每行底下三团淡淡的墨，从字的中间晕开（低饱和，压暗一点衬字）
    for (let j = 0; j < 3; j += 1) {
      const cx = row.x + row.w * (0.2 + 0.3 * j + (hash01(r, j) - 0.5) * 0.12)
      const cy = row.y + (hash01(r, j + 3) - 0.5) * fontSize * 0.3
      const rad = Math.max(1, (row.w * 0.24 + fontSize * 0.6) * (0.4 + 0.6 * k))
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad)
      g.addColorStop(0, withAlpha(info.accentColor, 0.22))
      g.addColorStop(0.6, withAlpha(info.accentColor, 0.1))
      g.addColorStop(1, withAlpha(info.accentColor, 0))
      ctx.globalAlpha = info.alpha * (0.5 + 0.5 * k)
      ctx.fillStyle = g
      ctx.save()
      ctx.translate(cx, cy)
      ctx.scale(1.5, 0.62)
      ctx.translate(-cx, -cy)
      ctx.beginPath()
      ctx.arc(cx, cy, rad, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }
  })
  ctx.restore()
}

// ── front：鼠标指针 / 手绘下划线 ──────────────────────────────────────

function paintCursor(info: SubtitleSceneInfo): void {
  const list = targetChars(info)
  if (!list.length) return
  const { ctx, localSec, fontSize } = info
  const { t0, dur } = selectTiming(info.inSec, list.length)
  const a = clamp01((localSec - (t0 - 0.25)) / 0.15) * (1 - clamp01((localSec - (t0 + dur + 0.3)) / 0.25))
  if (a <= 0.01) return
  const s = clamp01((localSec - t0) / dur) * list.length
  const k = Math.min(list.length - 1, Math.floor(s))
  const c = list[Math.max(0, k)]
  const cover = clamp01(s - k)
  let x = c.cx - c.w / 2 + c.w * cover
  let y = c.y + fontSize * 0.35
  if (localSec < t0) {
    // 拖之前：从右下方滑到第一个字前面
    const q = applyEase('easeOut', (localSec - (t0 - 0.25)) / 0.25)
    const first = list[0]
    x = lerp(first.cx + fontSize * 1.8, first.cx - first.w / 2, q)
    y = lerp(first.y + fontSize * 1.4, first.y + fontSize * 0.35, q)
  }
  const z = fontSize * 0.62
  ctx.save()
  ctx.globalAlpha = info.alpha * a
  ctx.translate(x, y)
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.lineTo(0, z * 1.15)
  ctx.lineTo(z * 0.3, z * 0.86)
  ctx.lineTo(z * 0.52, z * 1.32)
  ctx.lineTo(z * 0.68, z * 1.24)
  ctx.lineTo(z * 0.47, z * 0.8)
  ctx.lineTo(z * 0.86, z * 0.8)
  ctx.closePath()
  ctx.shadowColor = 'rgba(0,0,0,0.45)'
  ctx.shadowBlur = z * 0.25
  ctx.shadowOffsetY = z * 0.06
  ctx.fillStyle = '#ffffff'
  ctx.fill()
  ctx.shadowBlur = 0
  ctx.lineWidth = Math.max(1, z * 0.08)
  ctx.strokeStyle = '#111111'
  ctx.lineJoin = 'round'
  ctx.stroke()
  ctx.restore()
}

function paintDoodleUnder(info: SubtitleSceneInfo): void {
  const list = targetChars(info)
  if (!list.length) return
  const { ctx, localSec, inSec, fontSize } = info
  const t0 = inSec * 0.85
  const p = applyEase('easeInOutSine', (localSec - t0) / 0.4)
  if (p <= 0) return
  // 按行合并成一段段，每段一条手绘线（两笔叠出蜡笔感）
  const spans: Array<{ x0: number; x1: number; y: number; line: number }> = []
  for (const c of list) {
    if (!c.ch.trim()) continue
    const last = spans[spans.length - 1]
    if (last && last.line === c.line) last.x1 = c.cx + c.w / 2
    else spans.push({ x0: c.cx - c.w / 2, x1: c.cx + c.w / 2, y: c.y + fontSize * 0.62, line: c.line })
  }
  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.strokeStyle = info.accentColor
  spans.forEach((sp, si) => {
    const len = sp.x1 - sp.x0
    const end = sp.x0 - fontSize * 0.1 + (len + fontSize * 0.2) * p
    for (let pass = 0; pass < 2; pass += 1) {
      ctx.globalAlpha = info.alpha * (pass ? 0.55 : 0.95)
      ctx.lineWidth = Math.max(1.5, fontSize * (pass ? 0.06 : 0.11))
      ctx.beginPath()
      const step = Math.max(2, fontSize * 0.18)
      for (let x = sp.x0 - fontSize * 0.1, i = 0; x <= end; x += step, i += 1) {
        const wob = (hash01(si * 7 + pass, i) - 0.5) * fontSize * 0.07
        const y = sp.y + wob + Math.sin((x - sp.x0) / Math.max(1, len)) * fontSize * 0.05 + (pass ? fontSize * 0.07 : 0)
        if (i === 0) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      }
      ctx.stroke()
    }
  })
  ctx.restore()
}

export function paintSubtitleScene(info: SubtitleSceneInfo, layer: 'back' | 'mid' | 'front'): void {
  const { anim, ctx } = info
  ctx.save()
  ctx.filter = 'none'
  try {
    if (layer === 'back') {
      if (anim === 'splitDim') paintSplitDim(info)
      else if (anim === 'pushDim') paintPushDim(info)
      else if (anim === 'rollStack') paintRollStack(info)
      else if (anim === 'keyTrack') paintKeyTrack(info)
      else if (anim === 'bigUnder') paintBigUnder(info)
      else if (anim === 'streakIn') paintStreaks(info)
    } else if (layer === 'mid') {
      if (anim === 'selectHi') paintSelectBox(info)
      else if (anim === 'inkBlot') paintInkBlot(info)
    } else if (anim === 'selectHi') paintCursor(info)
    else if (anim === 'doodleUnder') paintDoodleUnder(info)
  } finally {
    ctx.restore()
  }
}

/** 这几个动画在字以外还要画东西（引擎据此决定要不要准备 SubtitleSceneInfo） */
export const SUBTITLE_SCENE_IDS: ReadonlySet<string> = new Set([
  'splitDim',
  'pushDim',
  'rollStack',
  'keyTrack',
  'bigUnder',
  'streakIn',
  'selectHi',
  'inkBlot',
  'doodleUnder'
])

/** 鼠标选中：第 k 个被选的字这一帧有没有被选中（被选中的字变白字压在选中色上） */
export function subtitleSelectCover(inSec: number, localSec: number, rank: number, count: number): number {
  if (rank < 0 || count <= 0) return 0
  const { t0, dur } = selectTiming(inSec, count)
  return clamp01(clamp01((localSec - t0) / dur) * count - rank)
}
