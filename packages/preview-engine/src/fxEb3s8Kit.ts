/**
 * 「多层版式」第八种剪辑风格（火花卡片）的共用画法：红蓝白潮流海报的版面、版式、小卡、人像窗、闪电和爆炸星章。
 *
 * 版面（竖屏）：上面一条头带（左边正红块：斜体大字 + 放射线；右边天蓝块：深蓝闪电 + 红色爆炸星章），
 * 下面一条脚带（天蓝 / 白 / 红三块：滚动小标签、进度像素格、斜体口号），中间一张黑描边、黑色硬投影的大卡片（天蓝 / 正红交替）。
 * 卡片里分格：人像窗（黑描边 + 往右下错开的红色色块）、内容格（白色小卡：黑描边 + 细红虚线花边 + 黑色硬投影）、
 * 最下面一张黑色字幕卡（位置全片固定，时间线上的字幕正好落进去）。谁也不压谁。
 *
 * 舞台每帧把这一帧的格子位置记在 s8Now()，格子里的内容元件（fxEb3s8.ts）读它，跟着版式一起挪。
 * 眉头注释不 import 引擎（技能索引自检会把引擎换成桩），元件表照 fxEb3s8.ts 写，改元件时一起改。
 */
import { paintSpeaker } from './hostFraming'
import { fontString } from './fontKit'
import { clamp, clamp01, lerp, type Box, type Ctx } from './fxWgKit'

export const TAU = Math.PI * 2
export const INK = '#141414'
export const RED = '#e8173f'
export const SKY = '#8ccbee'
export const BLUE = '#2d7fd6'
export const PAPER = '#fbfaf6'

export const eOut = (x: number): number => 1 - Math.pow(1 - clamp01(x), 3)
export const eInOut = (x: number): number => {
  const t = clamp01(x)
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}
export const eBack = (x: number, s = 1.7): number => {
  const t = clamp01(x)
  const c3 = s + 1
  return 1 + c3 * Math.pow(t - 1, 3) + s * Math.pow(t - 1, 2)
}

export function rnd(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function rr(ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  const q = Math.max(0, Math.min(r, w / 2, h / 2))
  ctx.beginPath()
  ctx.moveTo(x + q, y)
  ctx.arcTo(x + w, y, x + w, y + h, q)
  ctx.arcTo(x + w, y + h, x, y + h, q)
  ctx.arcTo(x, y + h, x, y, q)
  ctx.arcTo(x, y, x + w, y, q)
  ctx.closePath()
}

/** 爆炸星（n 个尖） */
export function star(ctx: Ctx, cx: number, cy: number, R: number, r: number, n: number, rot = -Math.PI / 2): void {
  ctx.beginPath()
  for (let k = 0; k < n * 2; k += 1) {
    const rad = k % 2 === 0 ? R : r
    const a = rot + (k * Math.PI) / n
    if (k === 0) ctx.moveTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad)
    else ctx.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad)
  }
  ctx.closePath()
}

/** 放射线（画在当前裁剪区里） */
export function rays(ctx: Ctx, cx: number, cy: number, R: number, n: number, color: string, width = 0.5, rot = 0): void {
  ctx.fillStyle = color
  for (let k = 0; k < n; k += 1) {
    const a0 = rot + (k / n) * TAU
    const a1 = a0 + (TAU / n) * width
    ctx.beginPath()
    ctx.moveTo(cx, cy)
    ctx.lineTo(cx + Math.cos(a0) * R, cy + Math.sin(a0) * R)
    ctx.lineTo(cx + Math.cos(a1) * R, cy + Math.sin(a1) * R)
    ctx.closePath()
    ctx.fill()
  }
}

/** 一道闪电（锯齿多边形），在 (x, y, w, h) 里从上往下 */
export function bolt(ctx: Ctx, x: number, y: number, w: number, h: number): void {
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

/** 斜体窄粗大字（Anton 斜体）：填色 + 字里一圈细虚线 */
export function bigWord(ctx: Ctx, text: string, x: number, baseY: number, maxW: number, size0: number, fill: string, dash: string, align: CanvasTextAlign = 'left'): number {
  let size = size0
  ctx.font = fontString({ family: 'anton', size, weight: 400, italic: true })
  const w0 = ctx.measureText(text).width
  if (w0 > maxW && w0 > 0) {
    size = Math.max(4, (size * maxW) / w0)
    ctx.font = fontString({ family: 'anton', size, weight: 400, italic: true })
  }
  ctx.textAlign = align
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
  return size
}

/** 小号英文字（标签、星章字），字距拉开 */
export function smallCaps(ctx: Ctx, text: string, cx: number, cy: number, size: number, color: string, align: CanvasTextAlign = 'center'): number {
  ctx.font = fontString({ family: 'anton', size, weight: 400 })
  ctx.textAlign = align
  ctx.textBaseline = 'middle'
  ctx.fillStyle = color
  const c = ctx as Ctx & { letterSpacing?: string }
  const ls = c.letterSpacing
  if (ls !== undefined) c.letterSpacing = `${Math.round(size * 0.12)}px`
  ctx.fillText(text, cx, cy)
  const w = ctx.measureText(text).width
  if (ls !== undefined) c.letterSpacing = ls
  return w
}

/** 中文粗字（抖音美好体） */
export function cnFont(ctx: Ctx, size: number, weight = 900): void {
  ctx.font = fontString({ family: 'douyin', size, weight })
}

// ── 版面 ──────────────────────────────────────────────────────────────

export type PFrame = { W: number; H: number; S: number; land: boolean; head: Box; foot: Box; card: Box; inner: Box; sub: Box; area: Box; radius: number }

/** 海报版面：头带 / 脚带 / 大卡片 / 卡片里面（inner）/ 字幕黑卡（sub，全片固定）/ 格子区（area = inner 去掉字幕卡） */
export function posterFrame(W: number, H: number): PFrame {
  const S = Math.min(W, H)
  const land = W > H * 1.05
  const headH = S * (land ? 0.11 : 0.15)
  const footH = S * (land ? 0.075 : 0.1)
  const side = S * 0.045
  const card: Box = { x: side, y: headH, w: W - side * 2, h: H - headH - footH }
  const pad = S * 0.03
  const inner: Box = { x: card.x + pad, y: card.y + pad, w: card.w - pad * 2, h: card.h - pad * 2 }
  const subH = clamp(inner.h * (land ? 0.17 : 0.105), S * 0.09, S * 0.16)
  const sub: Box = land ? { x: inner.x + inner.w * 0.18, y: inner.y + inner.h - subH, w: inner.w * 0.64, h: subH } : { x: inner.x, y: inner.y + inner.h - subH, w: inner.w, h: subH }
  const gap = S * 0.022
  const area: Box = { x: inner.x, y: inner.y, w: inner.w, h: inner.h - subH - gap }
  return { W, H, S, land, head: { x: 0, y: 0, w: W, h: headH }, foot: { x: 0, y: H - footH, w: W, h: footH }, card, inner, sub, area, radius: S * 0.02 }
}

/** 字幕黑卡中心在画面里的纵向位置（0–1），给 style_subtitles 的 y 用 */
export function subCenterY(W: number, H: number): number {
  const f = posterFrame(W, H)
  return (f.sub.y + f.sub.h / 2) / H
}

export type PosterText = { title: string; badge: string; foot: string; tags: string[] }

/**
 * 背景（纸 + 头带 + 脚带 + 两侧像素方块）。
 * k：入场进度（0 = 还没出来，1 = 到位）——红块从左滑进、天蓝块从右滑进、脚带从下面升上来。
 * swap：头带大字换词的进度（0..1，旧字往下掉出去、新字从上面砸下来），prev 是旧字。
 * spin：星章转的角度；ticker：脚带小标签滚到哪（像素）；progress：脚带进度格（0–1，<0 = 不画）。
 */
export function paintPoster(
  ctx: Ctx,
  f: PFrame,
  text: PosterText,
  o: { k?: number; t?: number; prevTitle?: string; swap?: number; prevBadge?: string; badgeSwap?: number; ticker?: number; progress?: number; titleK?: number }
): void {
  const { W, H, S, card } = f
  const k = clamp01(o.k ?? 1)
  const t = o.t ?? 0
  const gut = Math.max(2, S * 0.008)
  const top = card.y
  const bottomY = card.y + card.h
  ctx.save()
  ctx.fillStyle = PAPER
  ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = 'rgba(20,20,20,0.05)'
  const dot = S * 0.03
  for (let y = dot / 2; y < H; y += dot) for (let x = dot / 2; x < W; x += dot) ctx.fillRect(x, y, S * 0.003, S * 0.003)

  // ── 头带 ──
  const split = W * 0.7
  const kr = eOut(k / 0.7)
  const ks = eOut((k - 0.15) / 0.7)
  const redB: Box = { x: gut - (1 - kr) * split, y: gut, w: split - gut * 1.5, h: top - gut * 1.5 + S * 0.03 }
  const skyB: Box = { x: split + gut * 0.5 + (1 - ks) * (W - split), y: gut, w: W - split - gut * 1.5, h: top - gut * 1.5 + S * 0.03 }
  ctx.save()
  rr(ctx, redB.x, redB.y, redB.w, redB.h, S * 0.012)
  ctx.fillStyle = RED
  ctx.fill()
  ctx.clip()
  // 放射线慢慢转
  rays(ctx, redB.x + redB.w * 0.12, redB.y + redB.h * 1.05, Math.hypot(redB.w, redB.h) * 1.2, 30, 'rgba(255,255,255,0.13)', 0.42, -0.08 + t * 0.03)
  const size = top * 1.02
  const tk = clamp01(o.titleK ?? 1)
  const sw = o.swap ?? 1
  const drawTitle = (word: string, dy: number, sc: number, alpha: number): void => {
    if (!word || alpha <= 0.001) return
    ctx.save()
    ctx.globalAlpha *= alpha
    const x0 = redB.x + S * 0.026
    const by = top + size * 0.08
    ctx.translate(x0, by + dy)
    ctx.scale(sc, sc)
    bigWord(ctx, word, 0, 0, (redB.w - S * 0.05) / Math.max(0.5, sc), size, INK, '#ffffff')
    ctx.restore()
  }
  if (sw < 1 && o.prevTitle) drawTitle(o.prevTitle, eInOut(sw / 0.45) * size * 0.9, 1, 1 - clamp01(sw / 0.45))
  const nk = sw < 1 ? clamp01((sw - 0.35) / 0.65) : 1
  const slam = Math.min(tk, nk)
  if (slam > 0.001) drawTitle(text.title, -(1 - eOut(slam)) * size * 0.9, 1 + (1 - eBack(slam, 2.2)) * 0.25, clamp01(slam * 3))
  ctx.restore()

  ctx.save()
  rr(ctx, skyB.x, skyB.y, skyB.w, skyB.h, S * 0.012)
  ctx.fillStyle = SKY
  ctx.fill()
  ctx.clip()
  // 闪电：隔一会儿闪一下（亮一帧）
  const flick = (Math.sin(t * 2.3) > 0.985 ? 1 : 0) * k
  ctx.fillStyle = flick ? '#ffffff' : BLUE
  bolt(ctx, skyB.x - skyB.w * 0.08, skyB.y - top * 0.08, skyB.w * 0.62, top * 1.25)
  ctx.fill()
  ctx.lineWidth = Math.max(1.5, S * 0.003)
  ctx.strokeStyle = INK
  ctx.stroke()
  const bR = Math.min(skyB.w * 0.3, top * 0.38)
  const bx = skyB.x + skyB.w * 0.66
  const by = skyB.y + Math.min(skyB.h, top) * 0.5
  const bs = o.badgeSwap ?? 1
  const bScale = bs < 1 ? 1 - 0.35 * Math.sin(Math.PI * bs) : 1
  ctx.save()
  ctx.translate(bx, by)
  ctx.rotate(t * 0.25 + (bs < 1 ? eInOut(bs) * TAU : 0))
  ctx.scale(bScale, bScale)
  star(ctx, 0, 0, bR, bR * 0.8, 18)
  ctx.fillStyle = RED
  ctx.fill()
  ctx.strokeStyle = INK
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(0, 0, bR * 0.66, 0, TAU)
  ctx.setLineDash([S * 0.006, S * 0.005])
  ctx.lineWidth = Math.max(1, S * 0.0018)
  ctx.strokeStyle = '#ffffff'
  ctx.stroke()
  ctx.setLineDash([])
  ctx.restore()
  const badge = bs < 0.5 && o.prevBadge !== undefined ? o.prevBadge : text.badge
  ctx.save()
  ctx.translate(bx, by)
  ctx.scale(bScale, bScale)
  const bw = smallCaps(ctx, badge, 0, 0, bR * 0.36, '#ffffff')
  if (bw > bR * 1.2) {
    ctx.fillStyle = RED
    ctx.beginPath()
    ctx.arc(0, 0, bR * 0.64, 0, TAU)
    ctx.fill()
    smallCaps(ctx, badge, 0, 0, (bR * 0.36 * bR * 1.2) / bw, '#ffffff')
  }
  ctx.restore()
  ctx.restore()

  // ── 脚带 ──
  const bottom = H - bottomY
  if (bottom > S * 0.03) {
    const kf = eOut((k - 0.3) / 0.7)
    const lift = (1 - kf) * bottom * 1.2
    const by0 = bottomY - S * 0.03 + lift
    const bh = H - (bottomY - S * 0.03) - gut
    const a = W * 0.36
    const b = W * 0.62
    const blocks: Array<[Box, string]> = [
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
    const cy = H - gut - vis / 2 + lift
    const [blueB, whiteB, redF] = blocks.map((x) => x[0])
    // 蓝块：小标签一直往左滚
    ctx.save()
    rr(ctx, blueB.x, blueB.y, blueB.w, blueB.h, S * 0.012)
    ctx.clip()
    const tagSize = clamp(vis * 0.34, S * 0.016, S * 0.03)
    const unit = `${text.tags.join(' · ')} · `
    ctx.font = fontString({ family: 'anton', size: tagSize, weight: 400 })
    // 字距拉开了 12%：一段的宽度按字数补上，不然下一段会压到上一段
    const uw = Math.max(1, ctx.measureText(unit).width + Math.round(tagSize * 0.12) * Array.from(unit).length + tagSize)
    const off = ((o.ticker ?? 0) % uw + uw) % uw
    for (let x = blueB.x + S * 0.012 - off; x < blueB.x + blueB.w; x += uw) smallCaps(ctx, unit, x, cy, tagSize, INK, 'left')
    ctx.restore()
    // 白块：进度像素格（讲到哪亮到哪）+ 箭头
    const q = Math.max(3, vis * 0.2)
    const cells = Math.max(4, Math.floor((whiteB.w * 0.62) / (q * 1.3)))
    const pr = o.progress ?? -1
    let px = whiteB.x + whiteB.w * 0.08
    for (let i = 0; i < cells; i += 1) {
      const on = pr >= 0 ? i < Math.round(pr * cells) : i % 2 === 0
      ctx.fillStyle = on ? (i % 2 ? RED : INK) : 'rgba(20,20,20,0.12)'
      ctx.fillRect(px, cy - q / 2, q, q)
      px += q * 1.3
    }
    const ax0 = whiteB.x + whiteB.w * 0.76
    const ax1 = whiteB.x + whiteB.w * 0.92
    const nud = Math.sin(t * 4) * vis * 0.05
    ctx.beginPath()
    ctx.moveTo(ax0 + nud, cy)
    ctx.lineTo(ax1 + nud, cy)
    ctx.moveTo(ax1 + nud - vis * 0.18, cy - vis * 0.16)
    ctx.lineTo(ax1 + nud, cy)
    ctx.lineTo(ax1 + nud - vis * 0.18, cy + vis * 0.16)
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.lineWidth = Math.max(1.5, S * 0.003)
    ctx.strokeStyle = INK
    ctx.stroke()
    // 红块：斜体口号
    ctx.save()
    rr(ctx, redF.x, redF.y, redF.w, redF.h, S * 0.012)
    ctx.clip()
    bigWord(ctx, text.foot, redF.x + S * 0.02, cy + vis * 0.3, redF.w - S * 0.04, vis * 0.8, '#ffffff', INK)
    ctx.restore()
  }
  // 两侧窄边的像素方块
  const q = S * 0.011
  const sideX = [card.x * 0.5 - q / 2, W - card.x * 0.5 - q / 2]
  sideX.forEach((sx, si) => {
    for (let i = 0; i < 3; i += 1) {
      ctx.globalAlpha = k
      ctx.fillStyle = (i + si) % 2 ? RED : BLUE
      ctx.fillRect(sx, top + S * 0.05 + i * q * 1.6, q, q)
      ctx.fillRect(sx, bottomY - S * 0.05 - i * q * 1.6 - q, q, q)
    }
  })
  ctx.restore()
}

/**
 * 大卡片：黑色硬投影 + 底色。换版式时新底色从左边沿一条闪电形的锯齿边劈过来盖住旧底色（wipe 0..1）。
 * drop：入场时卡片从上面落下来（0..1）。
 */
export function paintCard(ctx: Ctx, f: PFrame, from: string, to: string, wipe: number, drop = 1, look: 'bolt' | 'fade' = 'bolt'): void {
  const { card, radius, S } = f
  const off = S * 0.012
  const dy = cardDropY(f, drop)
  ctx.globalAlpha *= clamp01(drop * 3)
  ctx.save()
  ctx.translate(0, dy)
  rr(ctx, card.x + off, card.y + off, card.w, card.h, radius)
  ctx.fillStyle = INK
  ctx.fill()
  rr(ctx, card.x, card.y, card.w, card.h, radius)
  ctx.fillStyle = from
  ctx.fill()
  if (wipe > 0.001 && from !== to) {
    ctx.save()
    rr(ctx, card.x, card.y, card.w, card.h, radius)
    ctx.clip()
    if (look === 'fade') {
      ctx.globalAlpha = eInOut(wipe)
      ctx.fillStyle = to
      ctx.fillRect(card.x, card.y, card.w, card.h)
    } else {
      // 锯齿边从左往右扫（斜着，多出一截保证扫满）
      const e = eInOut(wipe)
      const span = card.w + card.h * 0.5 + S * 0.1
      const x0 = card.x - card.h * 0.25 - S * 0.05 + span * e
      const teeth = 7
      ctx.beginPath()
      ctx.moveTo(card.x - S, card.y - S)
      for (let i = 0; i <= teeth; i += 1) {
        const v = i / teeth
        const y = card.y + v * card.h
        const zig = (i % 2 ? 1 : -1) * S * 0.035
        ctx.lineTo(x0 - (v - 0.5) * card.h * 0.5 + zig, y)
      }
      ctx.lineTo(card.x - S, card.y + card.h + S)
      ctx.closePath()
      ctx.fillStyle = to
      ctx.fill()
      // 锯齿边上一道白光
      ctx.strokeStyle = 'rgba(255,255,255,0.85)'
      ctx.lineWidth = S * 0.006 * Math.sin(Math.PI * e)
      ctx.stroke()
    }
    ctx.restore()
  }
  rr(ctx, card.x, card.y, card.w, card.h, radius)
  ctx.lineWidth = Math.max(2, S * 0.0045)
  ctx.strokeStyle = INK
  ctx.stroke()
  // 边框带里一圈白色细虚线
  const d = (f.inner.x - card.x) * 0.42
  rr(ctx, card.x + d, card.y + d, card.w - 2 * d, card.h - 2 * d, Math.max(0, radius - d * 0.5))
  ctx.setLineDash([S * 0.012, S * 0.008])
  ctx.lineWidth = Math.max(1, S * 0.0022)
  ctx.strokeStyle = 'rgba(255,255,255,0.9)'
  ctx.stroke()
  ctx.restore()
}

/** 卡片入场时整体往下的位移（格子跟着卡片一起落） */
export function cardDropY(f: PFrame, drop: number): number {
  return -(1 - eBack(drop, 1.3)) * f.card.h * 0.22
}

/** 小卡里内容往里缩多少 */
export function inset(r: Box, S: number): Box {
  const d = Math.min(S * 0.026, r.w * 0.12, r.h * 0.16)
  return { x: r.x + d, y: r.y + d, w: Math.max(1, r.w - 2 * d), h: Math.max(1, r.h - 2 * d) }
}

/**
 * 一张小卡：黑色硬投影 + 底色 + 黑描边 + 往里一点的细虚线花边。
 * tone：paper 白卡 / ink 黑卡 / red 红卡 / sky 天蓝卡。prog 0..1：从下面弹上来 + 淡入。
 */
export function cell(ctx: Ctx, r: Box, S: number, tone: 'paper' | 'ink' | 'red' | 'sky', prog = 1): void {
  if (r.w < 6 || r.h < 6 || prog <= 0.001) return
  const p = clamp01(prog)
  const off = Math.min(S * 0.008, r.w * 0.04, r.h * 0.04)
  const lift = (1 - eBack(p, 1.6)) * S * 0.03
  const box: Box = { x: r.x, y: r.y + lift, w: r.w - off, h: r.h - off }
  const rad = Math.min(S * 0.012, box.h / 4)
  const fill = tone === 'ink' ? INK : tone === 'red' ? RED : tone === 'sky' ? SKY : '#ffffff'
  ctx.save()
  ctx.globalAlpha *= clamp01(p * 1.6)
  rr(ctx, box.x + off, box.y + off, box.w, box.h, rad)
  ctx.fillStyle = INK
  ctx.fill()
  rr(ctx, box.x, box.y, box.w, box.h, rad)
  ctx.fillStyle = fill
  ctx.fill()
  ctx.lineWidth = Math.max(1.5, S * 0.0032)
  ctx.strokeStyle = INK
  if (tone !== 'ink') ctx.stroke()
  const d = Math.min(S * 0.008, box.w * 0.05, box.h * 0.08)
  rr(ctx, box.x + d, box.y + d, box.w - 2 * d, box.h - 2 * d, Math.max(0, rad - d * 0.6))
  ctx.setLineDash([S * 0.009, S * 0.006])
  ctx.lineWidth = Math.max(1, S * 0.0017)
  ctx.strokeStyle = tone === 'ink' ? 'rgba(255,255,255,0.7)' : tone === 'paper' ? RED : 'rgba(255,255,255,0.9)'
  ctx.stroke()
  ctx.restore()
}

// ── 版式 ──────────────────────────────────────────────────────────────

/** 人像窗：框 + 上 / 下圆角半径（圆窗 = 两个都是一半；拱门 = 上面一半、下面小） */
export type FaceWin = { x: number; y: number; w: number; h: number; rt: number; rb: number }
export type Layout = { face: FaceWin | null; a: Box | null; b: Box | null }

export const S8_LAYOUTS: Array<[string, string]> = [
  ['host', '只有人像大窗（开场钩子 / 情绪最重的一句 / 结尾引导）'],
  ['arch', '拱门形人像大窗（同 host，换个样子）'],
  ['top', '人像圆窗在上，内容格在下'],
  ['bottom', '内容格在上，人像宽窗在下'],
  ['side', '内容格在左，人像竖椭圆窗在右'],
  ['corner', '内容大格铺满上面，人像小圆窗缩在右下角（插素材 / 数据）'],
  ['duo', '上面两格并排（a | b），人像宽窗在下（对比 / 两件东西）'],
  ['badge', '人像小圆窗在左上，右边一条标题格（b），下面内容大格（a）'],
  ['mini', '人像小圆窗在上面正中，下面内容大格（清单 / 流程 / 时间线）'],
  ['stack', '人像竖窗在左，右边上下两格（a 在上，b 在下）']
]
export const S8_LAYOUT_IDS = new Set(S8_LAYOUTS.map(([k]) => k))
/** 有内容格 a / b 的版式 */
export const S8_HAS_A = new Set(['top', 'bottom', 'side', 'corner', 'duo', 'badge', 'mini', 'stack'])
export const S8_HAS_B = new Set(['duo', 'badge', 'stack'])

const fw = (x: number, y: number, w: number, h: number, rt: number, rb = rt): FaceWin => ({ x, y, w, h, rt, rb })

/** 一个版式在格子区 area 里的格子（像素） */
export function layoutOf(name: string, f: PFrame): Layout {
  const { area: A, S, land } = f
  const g = S * 0.024
  const X = (u: number): number => A.x + A.w * u
  const Y = (v: number): number => A.y + A.h * v
  const round = S * 0.035
  if (land) {
    switch (name) {
      case 'host':
        return { face: fw(X(0.18), A.y, A.w * 0.64, A.h, round), a: null, b: null }
      case 'arch':
        return { face: fw(X(0.3), A.y, A.w * 0.4, A.h, A.w * 0.2, round), a: null, b: null }
      case 'top':
      case 'side':
        return { face: fw(X(0.62), A.y, A.w * 0.38, A.h, name === 'top' ? Math.min(A.w * 0.19, A.h / 2) : round), a: { x: A.x, y: A.y, w: A.w * 0.62 - g, h: A.h }, b: null }
      case 'bottom':
        return { face: fw(A.x, A.y, A.w * 0.4, A.h, round), a: { x: X(0.4) + g, y: A.y, w: A.w * 0.6 - g, h: A.h }, b: null }
      case 'corner': {
        const d = A.h * 0.42
        return { face: fw(A.x + A.w - d, A.y + A.h - d, d, d, d / 2), a: { x: A.x, y: A.y, w: A.w - d - g, h: A.h }, b: null }
      }
      case 'duo':
        return { face: fw(X(0.36), A.y, A.w * 0.28, A.h, round), a: { x: A.x, y: A.y, w: A.w * 0.36 - g, h: A.h }, b: { x: X(0.64) + g, y: A.y, w: A.w * 0.36 - g, h: A.h } }
      case 'badge': {
        const d = A.h * 0.3
        return { face: fw(A.x, A.y, d, d, d / 2), b: { x: A.x + d + g, y: A.y, w: A.w - d - g, h: d }, a: { x: A.x, y: A.y + d + g, w: A.w, h: A.h - d - g } }
      }
      case 'mini': {
        const d = A.h * 0.34
        return { face: fw(A.x, A.y, d, d, d / 2), a: { x: A.x + d + g, y: A.y, w: A.w - d - g, h: A.h }, b: null }
      }
      case 'stack':
        return { face: fw(A.x, A.y, A.w * 0.34, A.h, round), a: { x: X(0.34) + g, y: A.y, w: A.w * 0.66 - g, h: A.h * 0.58 - g / 2 }, b: { x: X(0.34) + g, y: Y(0.58) + g / 2, w: A.w * 0.66 - g, h: A.h * 0.42 - g / 2 } }
      default:
        return { face: fw(A.x, A.y, A.w, A.h, round), a: null, b: null }
    }
  }
  switch (name) {
    case 'host':
      return { face: fw(A.x, A.y, A.w, A.h, round), a: null, b: null }
    case 'arch':
      return { face: fw(X(0.06), A.y, A.w * 0.88, A.h, A.w * 0.44, round), a: null, b: null }
    case 'top': {
      const d = Math.min(A.w * 0.7, A.h * 0.44)
      return { face: fw(A.x + (A.w - d) / 2, A.y, d, d, d / 2), a: { x: A.x, y: A.y + d + g, w: A.w, h: A.h - d - g }, b: null }
    }
    case 'bottom':
      return { face: fw(A.x, Y(0.44) + g / 2, A.w, A.h * 0.56 - g / 2, round), a: { x: A.x, y: A.y, w: A.w, h: A.h * 0.44 - g / 2 }, b: null }
    case 'side':
      return { face: fw(X(0.5) + g / 2, Y(0.08), A.w * 0.5 - g / 2, A.h * 0.84, A.w * 0.25), a: { x: A.x, y: A.y, w: A.w * 0.5 - g / 2, h: A.h }, b: null }
    case 'corner': {
      const d = A.w * 0.42
      return { face: fw(A.x + A.w - d, A.y + A.h - d, d, d, d / 2), a: { x: A.x, y: A.y, w: A.w, h: A.h - d - g }, b: null }
    }
    case 'duo':
      return { face: fw(A.x, Y(0.5) + g / 2, A.w, A.h * 0.5 - g / 2, round), a: { x: A.x, y: A.y, w: A.w / 2 - g / 2, h: A.h * 0.5 - g / 2 }, b: { x: X(0.5) + g / 2, y: A.y, w: A.w / 2 - g / 2, h: A.h * 0.5 - g / 2 } }
    case 'badge': {
      const d = A.w * 0.36
      return { face: fw(A.x, A.y, d, d, d / 2), b: { x: A.x + d + g, y: A.y + d * 0.12, w: A.w - d - g, h: d * 0.76 }, a: { x: A.x, y: A.y + d + g, w: A.w, h: A.h - d - g } }
    }
    case 'mini': {
      const d = A.w * 0.36
      return { face: fw(A.x + (A.w - d) / 2, A.y, d, d, d / 2), a: { x: A.x, y: A.y + d + g, w: A.w, h: A.h - d - g }, b: null }
    }
    case 'stack':
      return { face: fw(A.x, A.y, A.w * 0.46 - g / 2, A.h, round), a: { x: X(0.46) + g / 2, y: A.y, w: A.w * 0.54 - g / 2, h: A.h * 0.56 - g / 2 }, b: { x: X(0.46) + g / 2, y: Y(0.56) + g / 2, w: A.w * 0.54 - g / 2, h: A.h * 0.44 - g / 2 } }
    default:
      return { face: fw(A.x, A.y, A.w, A.h, round), a: null, b: null }
  }
}

export const lerpBox = (a: Box, b: Box, e: number): Box => ({ x: lerp(a.x, b.x, e), y: lerp(a.y, b.y, e), w: lerp(a.w, b.w, e), h: lerp(a.h, b.h, e) })
export const lerpFace = (a: FaceWin, b: FaceWin, e: number): FaceWin => ({ ...lerpBox(a, b, e), rt: lerp(Math.min(a.rt, a.w / 2, a.h / 2), Math.min(b.rt, b.w / 2, b.h / 2), e), rb: lerp(Math.min(a.rb, a.w / 2, a.h / 2), Math.min(b.rb, b.w / 2, b.h / 2), e) })

/** 人像窗的路径（上下两个圆角半径可以不一样） */
export function facePath(ctx: Ctx, f: FaceWin): void {
  const rt = Math.max(0, Math.min(f.rt, f.w / 2, f.h / 2))
  const rb = Math.max(0, Math.min(f.rb, f.w / 2, f.h / 2))
  ctx.beginPath()
  ctx.moveTo(f.x + rt, f.y)
  ctx.arcTo(f.x + f.w, f.y, f.x + f.w, f.y + f.h, rt)
  ctx.arcTo(f.x + f.w, f.y + f.h, f.x, f.y + f.h, rb)
  ctx.arcTo(f.x, f.y + f.h, f.x, f.y, rb)
  ctx.arcTo(f.x, f.y, f.x + f.w, f.y, rt)
  ctx.closePath()
}

/** 人像窗：往右下错开的红色色块 + 窗里的主画面（按人脸取景）+ 黑描边。iris 0..1：从中间一个小圆张开 */
export function paintFace(ctx: Ctx, f: PFrame, win: FaceWin, snap: HTMLCanvasElement, box: Box, face: Box, iris = 1, back = RED): void {
  const { S, W, H } = f
  if (win.w < 4 || win.h < 4) return
  const off = S * 0.014 * clamp01(iris * 1.5)
  ctx.save()
  facePath(ctx, { ...win, x: win.x + off, y: win.y + off })
  ctx.fillStyle = back
  ctx.fill()
  facePath(ctx, win)
  ctx.fillStyle = '#d6ecfa'
  ctx.fill()
  ctx.lineWidth = Math.max(1.5, S * 0.003)
  ctx.strokeStyle = INK
  ctx.stroke()
  ctx.save()
  facePath(ctx, win)
  ctx.clip()
  if (iris < 0.999) {
    const cx = win.x + win.w / 2
    const cy = win.y + win.h * 0.45
    const R = Math.hypot(win.w, win.h) * 0.6 * eOut(iris)
    ctx.beginPath()
    ctx.arc(cx, cy, Math.max(0.5, R), 0, TAU)
    ctx.clip()
  }
  ctx.fillStyle = '#d6ecfa'
  ctx.fillRect(win.x, win.y, win.w, win.h)
  // 主画面按人脸取景：脸放在窗里偏上，窗小时推近
  const small = Math.min(win.w / W, win.h / H) < 0.45
  paintSpeaker(ctx, snap, box, face, win, small ? .48 : .4, small ? .64 : 0)
  ctx.restore()
  facePath(ctx, win)
  ctx.lineWidth = Math.max(2, S * 0.0042)
  ctx.strokeStyle = INK
  ctx.stroke()
  ctx.restore()
}

// ── 舞台这一帧（内容元件读） ─────────────────────────────────────────

export type S8Frame = {
  f: PFrame
  /** 这一帧的格子（已经算上变形 / 卡片落下） */
  a: Box | null
  b: Box | null
  face: FaceWin | null
  /** 格子里的内容进场进度（0..1，换版式时旧内容先收、新格子到位后才出来） */
  ka: number
  kb: number
  /** 主画面（没被画版面之前的那一帧） */
  snap: HTMLCanvasElement
  /** 卡片这一刻的底色（天蓝 / 正红） */
  cardColor: string
  layout: string
}

let s8Frame: S8Frame | null = null
export function setS8(f: S8Frame | null): void {
  s8Frame = f
}
export function s8Now(): S8Frame | null {
  return s8Frame
}
export function endEb3s8Layer(): void {
  s8Frame = null
}

// ── 文字 ──────────────────────────────────────────────────────────────

export type Run = { text: string; hot: boolean }
/** 「**词**」标出强调 */
export function runsOf(raw: string): Run[] {
  const out: Run[] = []
  const re = /\*\*(.+?)\*\*/g
  let last = 0
  let m: RegExpExecArray | null
  while ((m = re.exec(raw))) {
    if (m.index > last) out.push({ text: raw.slice(last, m.index), hot: false })
    out.push({ text: m[1], hot: true })
    last = m.index + m[0].length
  }
  if (last < raw.length) out.push({ text: raw.slice(last), hot: false })
  return out.filter((r) => r.text)
}

export const pipes = (raw: string): string[] => raw.split(/\s*[|\n]\s*/).map((x) => x.trim()).filter(Boolean)

/** 讲到第几个的秒数（逗号分隔；空 = 平均分到 dur 的前 70%） */
export function cuesOf(raw: string, n: number, dur: number, first = 0): number[] {
  const own = raw.split(',').map((s) => (s.trim() ? parseFloat(s.trim()) : NaN))
  const out: number[] = []
  for (let i = 0; i < n; i += 1) {
    const v = own[i]
    out.push(Number.isFinite(v) ? v : first + ((dur * 0.7 - first) * i) / Math.max(1, n))
  }
  for (let i = 1; i < n; i += 1) out[i] = Math.max(out[i], out[i - 1])
  return out
}
export const curOf = (cues: number[], t: number): number => {
  let c = -1
  cues.forEach((x, i) => {
    if (t >= x) c = i
  })
  return c
}

/**
 * 一段中文（可带 **强调**）排进框里：自动定字号、折行（每行均分，标点不放行首），强调词垫红色马克笔块、字变白。
 * k 0..1：一行行弹出来（每行晚一点）。返回用了的字号。
 */
export function sayBlock(ctx: Ctx, raw: string, r: Box, S: number, k: number, o: { max?: number; align?: 'center' | 'left'; ink?: string; hotFill?: string; hotInk?: string; lines?: number } = {}): number {
  const runs = runsOf(raw)
  const plain = runs.map((x) => x.text).join('')
  const chars = Array.from(plain)
  if (!chars.length) return 0
  const hot: boolean[] = []
  for (const run of runs) Array.from(run.text).forEach(() => hot.push(run.hot))
  const ink = o.ink ?? INK
  const align = o.align ?? 'center'
  let size = Math.min(o.max ?? S * 0.11, r.h * 0.42)
  let lines: number[][] = []
  const NO_HEAD = new Set(Array.from('，。！？、；：,.!?;:…）》」』”’)'))
  for (let tries = 0; tries < 24; tries += 1) {
    cnFont(ctx, size)
    const cw = ctx.measureText('字').width
    const perLine = Math.max(1, Math.floor((r.w * 0.96) / cw))
    const nLines = Math.ceil(chars.length / perLine)
    if (o.lines && nLines > o.lines) {
      size *= 0.92
      continue
    }
    const even = Math.ceil(chars.length / nLines)
    lines = []
    let cur: number[] = []
    chars.forEach((ch, i) => {
      if (cur.length >= even && !NO_HEAD.has(ch) && lines.length < nLines - 1) {
        lines.push(cur)
        cur = []
      }
      cur.push(i)
    })
    if (cur.length) lines.push(cur)
    const lh = size * 1.28
    const widest = Math.max(...lines.map((l) => ctx.measureText(l.map((i) => chars[i]).join('')).width))
    if (lines.length * lh <= r.h && widest <= r.w * 1.001) break
    size *= 0.92
  }
  cnFont(ctx, size)
  const lh = size * 1.28
  const y0 = r.y + (r.h - lines.length * lh) / 2 + lh / 2
  ctx.save()
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'left'
  lines.forEach((line, li) => {
    const lk = eBack(clamp01((k - li * 0.12) / 0.5), 1.8)
    if (lk <= 0.001) return
    const text = line.map((i) => chars[i]).join('')
    const lw = ctx.measureText(text).width
    let x = align === 'center' ? r.x + (r.w - lw) / 2 : r.x
    const y = y0 + li * lh + (1 - clamp01(lk)) * size * 0.5
    ctx.globalAlpha = clamp01(lk * 2)
    // 强调块（连续的强调字一块）
    let i = 0
    while (i < line.length) {
      const ch = chars[line[i]]
      const w = ctx.measureText(ch).width
      if (hot[line[i]]) {
        let j = i
        let ww = 0
        while (j < line.length && hot[line[j]]) {
          ww += ctx.measureText(chars[line[j]]).width
          j += 1
        }
        ctx.save()
        ctx.translate(x + ww / 2, y)
        ctx.rotate(-0.02)
        ctx.fillStyle = INK
        ctx.fillRect(-ww / 2 - size * 0.08 + size * 0.06, -size * 0.56 + size * 0.06, ww + size * 0.16, size * 1.12)
        ctx.fillStyle = o.hotFill ?? RED
        ctx.fillRect(-ww / 2 - size * 0.08, -size * 0.56, ww + size * 0.16, size * 1.12)
        ctx.restore()
        for (let q = i; q < j; q += 1) {
          ctx.fillStyle = o.hotInk ?? '#ffffff'
          ctx.fillText(chars[line[q]], x, y)
          x += ctx.measureText(chars[line[q]]).width
        }
        i = j
        continue
      }
      ctx.fillStyle = ink
      ctx.fillText(ch, x, y)
      x += w
      i += 1
    }
  })
  ctx.restore()
  return size
}

/** 一行字压进宽度里（中文粗字），返回字号 */
export function fitLine(ctx: Ctx, text: string, maxW: number, size0: number, weight = 900): number {
  let size = size0
  cnFont(ctx, size, weight)
  const w = ctx.measureText(text).width
  if (w > maxW && w > 0) {
    size = (size * maxW) / w
    cnFont(ctx, size, weight)
  }
  return size
}

/** 红色实心方块小标题（格子左上角） */
export function blockLabel(ctx: Ctx, text: string, x: number, y: number, S: number, k = 1, fill = RED): number {
  if (!text || k <= 0.001) return 0
  const size = S * 0.036
  cnFont(ctx, size)
  const w = ctx.measureText(text).width + size * 1.1
  const h = size * 1.6
  ctx.save()
  ctx.globalAlpha *= clamp01(k * 2)
  ctx.translate(x, y)
  ctx.scale(eBack(k, 1.8), eBack(k, 1.8))
  ctx.fillStyle = INK
  ctx.fillRect(S * 0.004, S * 0.004, w, h)
  ctx.fillStyle = fill
  ctx.fillRect(0, 0, w, h)
  ctx.fillStyle = '#ffffff'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, size * 0.55, h / 2 + size * 0.04)
  ctx.restore()
  return h
}

/** 像素方块装饰（一小排） */
export function pixels(ctx: Ctx, x: number, y: number, q: number, n: number, seed: number): void {
  const r = rnd(seed)
  for (let i = 0; i < n; i += 1) {
    ctx.fillStyle = i % 3 === 0 ? RED : i % 3 === 1 ? INK : BLUE
    ctx.fillRect(x + i * q * 1.3, y - (r() > 0.5 ? q : 0), q, q)
  }
}
