/**
 * 卡片式口播的「海报版」画法（装饰风格 spark 火花海报，cardFrame 的 poster 外框）：
 * - paintPosterBackground：整张背景（头带红蓝色块 + 斜体大字 + 放射线 / 闪电 / 爆炸星章，脚带三块色块 + 小标签 + 像素方块）。
 *   头带、脚带都在卡片外面；大字下沿伸进卡片上沿底下，被卡片盖住一截（海报里字被色块切开的样子）。
 * - paintPosterCard / paintPosterCardOutline：卡片的硬投影 + 底色、每帧贴在上面的黑描边。
 * - paintPosterCell：每个格子（内容格 / 第二格 / 字幕格）自己的一张小卡：硬投影 + 底色 + 黑描边 + 往里一点的细虚线花边。
 *   内容画进 posterInset 缩进去的那一块，所以字和小卡的边不挤。
 * 所有东西都只在自己的格子里：小卡就是格子本身那么大，不往外扩。
 */
import { fontString } from './fontKit'
import type { CardFrame, Rect } from './talkCardLayout'
import type { DecorPalette } from './splitTalkCardDecor'

type Ctx = CanvasRenderingContext2D

const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v))
const clamp01 = (v: number): number => clamp(v, 0, 1)

export const POSTER_INK = '#141414'
const RED = '#e8173f'
const SKY = '#8ccbee'
const PAPER = '#fbfaf6'

export type PosterText = {
  /** 头带大字（默认 SPARK!） */
  title: string
  /** 头带右边星章里的小字（默认 ON AIR） */
  badge: string
  /** 脚带红块里的字（默认 KEEP TALKING） */
  foot: string
  /** 脚带蓝块里的小标签 */
  tags: string[]
}

export const POSTER_DEFAULT: PosterText = { title: 'SPARK!', badge: 'ON AIR', foot: 'KEEP TALKING', tags: ['HOLD', 'POP', 'BURST', 'SPREAD', 'BEGIN'] }

function mulberry(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function rr(ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  const q = Math.max(0, Math.min(r, w / 2, h / 2))
  ctx.beginPath()
  ctx.moveTo(x + q, y)
  ctx.arcTo(x + w, y, x + w, y + h, q)
  ctx.arcTo(x + w, y + h, x, y + h, q)
  ctx.arcTo(x, y + h, x, y, q)
  ctx.arcTo(x, y, x + w, y, q)
  ctx.closePath()
}

function star(ctx: Ctx, cx: number, cy: number, R: number, r: number, n: number, rot = -Math.PI / 2): void {
  ctx.beginPath()
  for (let k = 0; k < n * 2; k += 1) {
    const rad = k % 2 === 0 ? R : r
    const a = rot + (k * Math.PI) / n
    if (k === 0) ctx.moveTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad)
    else ctx.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad)
  }
  ctx.closePath()
}

/** 放射线：从 (cx, cy) 往外 n 条三角光芒（画在当前裁剪区里） */
function rays(ctx: Ctx, cx: number, cy: number, R: number, n: number, color: string, width = 0.5, rot = 0): void {
  ctx.fillStyle = color
  for (let k = 0; k < n; k += 1) {
    const a0 = rot + (k / n) * Math.PI * 2
    const a1 = a0 + ((Math.PI * 2) / n) * width
    ctx.beginPath()
    ctx.moveTo(cx, cy)
    ctx.lineTo(cx + Math.cos(a0) * R, cy + Math.sin(a0) * R)
    ctx.lineTo(cx + Math.cos(a1) * R, cy + Math.sin(a1) * R)
    ctx.closePath()
    ctx.fill()
  }
}

/** 一道闪电（锯齿多边形），在 (x, y, w, h) 里从上往下 */
function bolt(ctx: Ctx, x: number, y: number, w: number, h: number): void {
  const p: Array<[number, number]> = [
    [0.62, 0],
    [0.16, 0.56],
    [0.46, 0.56],
    [0.3, 1],
    [0.86, 0.38],
    [0.54, 0.38],
    [0.74, 0]
  ]
  ctx.beginPath()
  p.forEach(([u, v], i) => (i ? ctx.lineTo(x + u * w, y + v * h) : ctx.moveTo(x + u * w, y + v * h)))
  ctx.closePath()
}

/** 斜体窄粗大字：黑字 + 字里一圈白色细虚线（海报里的描边字） */
function bigWord(ctx: Ctx, text: string, x: number, baseY: number, maxW: number, size0: number, S: number, fill: string, dash: string): void {
  let size = size0
  ctx.font = fontString({ family: 'anton', size, weight: 400, italic: true })
  const w0 = ctx.measureText(text).width
  if (w0 > maxW) {
    size = Math.max(S * 0.03, (size * maxW) / w0)
    ctx.font = fontString({ family: 'anton', size, weight: 400, italic: true })
  }
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  ctx.lineJoin = 'round'
  ctx.fillStyle = fill
  ctx.fillText(text, x, baseY)
  ctx.save()
  ctx.setLineDash([size * 0.05, size * 0.035])
  ctx.lineWidth = Math.max(1, size * 0.012)
  ctx.strokeStyle = dash
  ctx.strokeText(text, x, baseY)
  ctx.restore()
}

/** 小号英文字（标签、星章字），字距拉开 */
function smallCaps(ctx: Ctx, text: string, cx: number, cy: number, size: number, color: string, align: CanvasTextAlign = 'center'): void {
  ctx.font = fontString({ family: 'anton', size, weight: 400 })
  ctx.textAlign = align
  ctx.textBaseline = 'middle'
  ctx.fillStyle = color
  const letterSpacing = (ctx as Ctx & { letterSpacing?: string }).letterSpacing
  if (letterSpacing !== undefined) (ctx as Ctx & { letterSpacing?: string }).letterSpacing = `${Math.round(size * 0.12)}px`
  ctx.fillText(text, cx, cy)
  if (letterSpacing !== undefined) (ctx as Ctx & { letterSpacing?: string }).letterSpacing = letterSpacing
}

/**
 * 整张背景（进 backgroundOf 的缓存图）。版面：
 * 头带 = 左边红块（放射线 + 斜体大字，字下沿伸进卡片底下）+ 右边天蓝块（蓝色闪电 + 红色爆炸星章里的小字）；
 * 脚带 = 天蓝块（一排小标签）+ 白块（像素方块、圆圈、箭头）+ 红块（斜体字）；左右两条窄边留白、角上几颗像素方块。
 * 色块之间留白缝（海报网格）。
 */
export function paintPosterBackground(ctx: Ctx, W: number, H: number, fr: CardFrame, pal: DecorPalette, text: PosterText): void {
  const S = fr.S
  const { card } = fr
  const gut = Math.max(2, S * 0.008)
  const top = card.y
  const bottomY = card.y + card.h
  const bottom = H - bottomY
  ctx.save()
  ctx.fillStyle = PAPER
  ctx.fillRect(0, 0, W, H)
  // 很淡的网点（整张纸的质感）
  ctx.fillStyle = 'rgba(20,20,20,0.05)'
  const dot = S * 0.03
  for (let y = dot / 2; y < H; y += dot) for (let x = dot / 2; x < W; x += dot) ctx.fillRect(x, y, S * 0.003, S * 0.003)

  // ── 头带 ──
  const split = W * 0.7
  const redBlock: Rect = { x: gut, y: gut, w: split - gut * 1.5, h: top - gut * 1.5 + S * 0.03 }
  const skyBlock: Rect = { x: split + gut * 0.5, y: gut, w: W - split - gut * 1.5, h: top - gut * 1.5 + S * 0.03 }
  ctx.save()
  rr(ctx, redBlock.x, redBlock.y, redBlock.w, redBlock.h, S * 0.012)
  ctx.fillStyle = RED
  ctx.fill()
  ctx.clip()
  rays(ctx, redBlock.x + redBlock.w * 0.12, redBlock.y + redBlock.h * 1.05, Math.hypot(redBlock.w, redBlock.h) * 1.2, 30, 'rgba(255,255,255,0.13)', 0.42, -0.08)
  // 大字：字高约头带高的 1.05 倍，基线压到卡片上沿往下一点（下沿被卡片盖住）
  const size = top * 1.02
  bigWord(ctx, text.title, redBlock.x + S * 0.026, top + size * 0.08, redBlock.w - S * 0.05, size, S, POSTER_INK, '#ffffff')
  ctx.restore()

  ctx.save()
  rr(ctx, skyBlock.x, skyBlock.y, skyBlock.w, skyBlock.h, S * 0.012)
  ctx.fillStyle = SKY
  ctx.fill()
  ctx.clip()
  // 天蓝块：深蓝闪电斜着劈下来 + 红色爆炸星章
  ctx.fillStyle = '#2d7fd6'
  bolt(ctx, skyBlock.x - skyBlock.w * 0.08, skyBlock.y - top * 0.08, skyBlock.w * 0.62, top * 1.25)
  ctx.fill()
  ctx.lineWidth = Math.max(1.5, S * 0.003)
  ctx.strokeStyle = POSTER_INK
  ctx.stroke()
  const bR = Math.min(skyBlock.w * 0.3, top * 0.38)
  const bx = skyBlock.x + skyBlock.w * 0.66
  const by = skyBlock.y + Math.min(skyBlock.h, top) * 0.5
  star(ctx, bx, by, bR, bR * 0.8, 18)
  ctx.fillStyle = RED
  ctx.fill()
  ctx.strokeStyle = POSTER_INK
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(bx, by, bR * 0.66, 0, Math.PI * 2)
  ctx.setLineDash([S * 0.006, S * 0.005])
  ctx.lineWidth = Math.max(1, S * 0.0018)
  ctx.strokeStyle = '#ffffff'
  ctx.stroke()
  ctx.setLineDash([])
  smallCaps(ctx, text.badge, bx, by, bR * 0.36, '#ffffff')
  ctx.restore()

  // ── 脚带 ──
  if (bottom > S * 0.03) {
    const by0 = bottomY - S * 0.03
    const bh = H - by0 - gut
    const a = W * 0.36
    const b = W * 0.62
    const blocks: Array<[Rect, string]> = [
      [{ x: gut, y: by0, w: a - gut * 1.5, h: bh }, SKY],
      [{ x: a + gut * 0.5, y: by0, w: b - a - gut, h: bh }, '#ffffff'],
      [{ x: b + gut * 0.5, y: by0, w: W - b - gut * 1.5, h: bh }, RED]
    ]
    for (const [r, c] of blocks) {
      rr(ctx, r.x, r.y, r.w, r.h, S * 0.012)
      ctx.fillStyle = c
      ctx.fill()
      if (c === '#ffffff') {
        ctx.lineWidth = Math.max(1, S * 0.002)
        ctx.strokeStyle = 'rgba(20,20,20,0.25)'
        ctx.stroke()
      }
    }
    const vis = bh - S * 0.03
    const cy = H - gut - vis / 2
    // 蓝块：一排小标签（· 分开）
    const [blue, white, red] = blocks.map((x) => x[0])
    const tagSize = clamp(vis * 0.22, S * 0.014, S * 0.024)
    smallCaps(ctx, text.tags.join(' · '), blue.x + blue.w / 2, cy, tagSize, POSTER_INK)
    // 白块：像素方块 + 圆圈 + 箭头
    const rnd = mulberry(Math.round(W * 7 + H))
    const q = Math.max(3, vis * 0.16)
    let px = white.x + white.w * 0.1
    for (let k = 0; k < 4; k += 1) {
      ctx.fillStyle = k % 2 ? RED : POSTER_INK
      ctx.fillRect(px, cy - q * (rnd() > 0.5 ? 1 : 0), q, q)
      px += q * 1.25
    }
    ctx.beginPath()
    ctx.arc(white.x + white.w * 0.55, cy, vis * 0.26, 0, Math.PI * 2)
    ctx.lineWidth = Math.max(1.5, S * 0.003)
    ctx.strokeStyle = '#2d7fd6'
    ctx.stroke()
    const ax0 = white.x + white.w * 0.7
    const ax1 = white.x + white.w * 0.9
    ctx.beginPath()
    ctx.moveTo(ax0, cy)
    ctx.lineTo(ax1, cy)
    ctx.moveTo(ax1 - vis * 0.18, cy - vis * 0.16)
    ctx.lineTo(ax1, cy)
    ctx.lineTo(ax1 - vis * 0.18, cy + vis * 0.16)
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.strokeStyle = POSTER_INK
    ctx.stroke()
    // 红块：斜体字（白字 + 黑色细虚线）
    ctx.save()
    rr(ctx, red.x, red.y, red.w, red.h, S * 0.012)
    ctx.clip()
    bigWord(ctx, text.foot, red.x + S * 0.02, cy + vis * 0.3, red.w - S * 0.04, vis * 0.8, S, '#ffffff', POSTER_INK)
    ctx.restore()
  }

  // ── 左右窄边：靠近头带 / 脚带的几颗像素方块 ──
  const q = S * 0.011
  const sideX = [card.x * 0.5 - q / 2, W - card.x * 0.5 - q / 2]
  sideX.forEach((sx, si) => {
    for (let k = 0; k < 3; k += 1) {
      ctx.fillStyle = (k + si) % 2 ? RED : '#2d7fd6'
      ctx.fillRect(sx, top + S * 0.05 + k * q * 1.6, q, q)
      ctx.fillRect(sx, bottomY - S * 0.05 - k * q * 1.6 - q, q, q)
    }
  })
  void pal
  ctx.restore()
}

/** 卡片：黑色硬投影（往右下错开）+ 底色（缓存进背景图） */
export function paintPosterCard(ctx: Ctx, fr: CardFrame, color: string): void {
  const { card, radius, S } = fr
  const off = S * 0.012
  ctx.save()
  rr(ctx, card.x + off, card.y + off, card.w, card.h, radius)
  ctx.fillStyle = POSTER_INK
  ctx.fill()
  rr(ctx, card.x, card.y, card.w, card.h, radius)
  ctx.fillStyle = color
  ctx.fill()
  ctx.restore()
}

/** 卡片黑描边 + （trim）边框带中间一圈白色细虚线花边（每帧贴在换底色那层上面） */
export function paintPosterCardOutline(ctx: Ctx, fr: CardFrame, trim: boolean): void {
  const { card, radius, inner, S } = fr
  ctx.save()
  rr(ctx, card.x, card.y, card.w, card.h, radius)
  ctx.lineWidth = Math.max(2, S * 0.0045)
  ctx.strokeStyle = POSTER_INK
  ctx.stroke()
  if (trim) {
    const d = (inner.x - card.x) * 0.42
    rr(ctx, card.x + d, card.y + d, card.w - 2 * d, card.h - 2 * d, Math.max(0, radius - d * 0.5))
    ctx.setLineDash([S * 0.012, S * 0.008])
    ctx.lineWidth = Math.max(1, S * 0.0022)
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'
    ctx.stroke()
  }
  ctx.restore()
}

/** 小卡里内容往里缩多少（字、图离小卡的边） */
export function posterInset(r: Rect, S: number): Rect {
  const d = Math.min(S * 0.024, r.w * 0.12, r.h * 0.18)
  return { x: r.x + d, y: r.y + d, w: Math.max(1, r.w - 2 * d), h: Math.max(1, r.h - 2 * d) }
}

/**
 * 一个格子的小卡：黑色硬投影（错开 0.7% 短边，投影也在格子里：小卡本身往左上让出这一点）+ 底色 + 黑描边 + 细虚线花边。
 * tone：paper 白卡（内容）/ ink 黑卡（字幕）。prog 0..1 是进场（从下面弹上来一点 + 淡入）。
 */
export function paintPosterCell(ctx: Ctx, r: Rect, S: number, tone: 'paper' | 'ink', prog = 1): void {
  if (r.w < 8 || r.h < 8 || prog <= 0) return
  const p = clamp01(prog)
  const off = Math.min(S * 0.007, r.w * 0.04, r.h * 0.04)
  const box: Rect = { x: r.x, y: r.y + (1 - p) * S * 0.02, w: r.w - off, h: r.h - off }
  const rad = Math.min(S * 0.012, box.h / 4)
  ctx.save()
  ctx.globalAlpha *= p
  rr(ctx, box.x + off, box.y + off, box.w, box.h, rad)
  ctx.fillStyle = POSTER_INK
  ctx.fill()
  rr(ctx, box.x, box.y, box.w, box.h, rad)
  ctx.fillStyle = tone === 'ink' ? POSTER_INK : '#ffffff'
  ctx.fill()
  ctx.lineWidth = Math.max(1.5, S * 0.0032)
  ctx.strokeStyle = tone === 'ink' ? '#ffffff' : POSTER_INK
  if (tone === 'paper') ctx.stroke()
  // 花边：往里 0.8% 短边的一圈细虚线（白卡红线、黑卡白线），细，不抢内容
  const d = Math.min(S * 0.008, box.w * 0.05, box.h * 0.08)
  rr(ctx, box.x + d, box.y + d, box.w - 2 * d, box.h - 2 * d, Math.max(0, rad - d * 0.6))
  ctx.setLineDash([S * 0.009, S * 0.006])
  ctx.lineWidth = Math.max(1, S * 0.0017)
  ctx.strokeStyle = tone === 'ink' ? 'rgba(255,255,255,0.7)' : RED
  ctx.stroke()
  ctx.restore()
}
