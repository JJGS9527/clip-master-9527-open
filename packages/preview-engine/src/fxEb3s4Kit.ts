/**
 * 「多层版式」第四种剪辑风格（主画面让位）的元件车间 —— 共用画法。
 *
 * 风格 4 不抠像：主画面平时整屏，要插素材 / 演示 / 要点 / 标题时，主画面整块「让开」（移出、被推走、收进窗口、
 * 让出半屏、缩到角落、翻过去、被穿进去），露出后面的内容，讲完再回来。
 * 每个元件在 work 阶段：先把这一层快照下来当「主画面」，清空，画后面的内容（素材铺满 / 版面底），
 * 再把主画面按让位进度画到它该在的位置（整屏 → 窗口 / 画外 / 半屏 / 角落），所以不管怎么让，主画面都是同一张实拍。
 *
 * 眉头注释不 import 引擎（技能索引自检会把引擎换成桩），元件表照本文件写，改元件时一起改。
 */
import { numParam as wnum, strParam as wstr, type MotionValues } from './motionParams'
import { rrPath } from './fxZen'
import { clamp, clamp01, lerp, setFont, type Box, type Ctx, type Pict } from './fxWgKit'
import { drawMarkupLine, drawPaper, eBack, eInOut, eOut, toks, type Accent } from './fxEb3s1Kit'

export const TAU = Math.PI * 2

/** 让位进度：0 = 主画面整屏，1 = 完全让开。入场 inSec 让开、结尾 outSec 回来（outSec = 0 不回来） */
export function yieldK(t: number, dur: number, inSec: number, outSec: number): { k: number; kIn: number; kOut: number } {
  const kIn = inSec > 0.01 ? eInOut(t / inSec) : 1
  const kOut = outSec > 0.01 ? eInOut((dur - t) / outSec) : 1
  return { k: Math.min(kIn, kOut), kIn, kOut }
}

export type Rect = { x: number; y: number; w: number; h: number; r: number; rot?: number }

/**
 * 把主画面画进一个框：框比画面小时按人脸取景（脸在框里偏上、铺满不露底），带投影和描边。
 * full = 框就是整个画布（画面原样画，不加圆角投影）。
 */
export function mainInto(
  ctx: Ctx,
  snap: HTMLCanvasElement,
  W: number,
  H: number,
  S: number,
  box: Box,
  face: Box,
  rc: Rect,
  o: { shadow?: number; border?: string; borderW?: number; faceY?: number; circle?: boolean; alpha?: number; zoom?: number } = {}
): void {
  if (rc.w < 2 || rc.h < 2) return
  const full = rc.x <= 0.5 && rc.y <= 0.5 && rc.w >= W - 1 && rc.h >= H - 1 && rc.r < 0.5 && !rc.rot
  ctx.save()
  if (o.alpha !== undefined) ctx.globalAlpha *= o.alpha
  if (full) {
    ctx.drawImage(snap, 0, 0)
    ctx.restore()
    return
  }
  const cx = rc.x + rc.w / 2
  const cy = rc.y + rc.h / 2
  if (rc.rot) {
    ctx.translate(cx, cy)
    ctx.rotate(rc.rot)
    ctx.translate(-cx, -cy)
  }
  const path = o.circle ? (() => {
    const p = new Path2D()
    p.arc(cx, cy, Math.min(rc.w, rc.h) / 2, 0, TAU)
    return p
  })() : rrPath(rc.x, rc.y, rc.w, rc.h, rc.r)
  const sh = o.shadow ?? 1
  if (sh > 0.01) {
    ctx.save()
    ctx.shadowColor = `rgba(0,0,0,${0.45 * sh})`
    ctx.shadowBlur = S * 0.05 * sh
    ctx.shadowOffsetY = S * 0.016 * sh
    ctx.fillStyle = '#000'
    ctx.fill(path)
    ctx.restore()
  }
  // 取景：按人脸放进框里（框和画面同比例时就是整张缩小）
  // zoom > 1：小窗里推近到脸（小圆窗里装整张画面人太小）
  const s = Math.max(rc.w / box.w, rc.h / box.h) * Math.max(1, o.zoom ?? 1)
  const fcx = face.x + face.w / 2
  const fcy = face.y + face.h / 2
  const dx = clamp(cx - fcx * s, rc.x + rc.w - (box.x + box.w) * s, rc.x - box.x * s)
  const dy = clamp(rc.y + rc.h * (o.faceY ?? 0.42) - fcy * s, rc.y + rc.h - (box.y + box.h) * s, rc.y - box.y * s)
  ctx.save()
  ctx.clip(path)
  ctx.drawImage(snap, dx, dy, W * s, H * s)
  ctx.restore()
  if (o.border !== 'none') {
    ctx.strokeStyle = o.border ?? 'rgba(255,255,255,0.9)'
    ctx.lineWidth = Math.max(2, S * (o.borderW ?? 0.006))
    ctx.stroke(path)
  }
  ctx.restore()
}

export const S4_BGS: Array<[string, string]> = [
  ['blur', '主画面虚化压暗（默认）'],
  ['dark', '深色渐变'],
  ['color', '强调色渐变'],
  ['paper', '浅色方格纸'],
  ['white', '纯白']
]

/** 版面底（窗口 / 半屏 / 标题卡这些「主画面让开后」的底）；返回底是不是深色 */
export function stageBg(ctx: Ctx, W: number, H: number, S: number, snap: HTMLCanvasElement, kind: string, acc: Accent, t: number): boolean {
  if (kind === 'paper') {
    drawPaper(ctx, W, H, { paper: 'lavender', drift: 0.15 }, t)
    return false
  }
  if (kind === 'white') {
    ctx.fillStyle = '#f7f7fa'
    ctx.fillRect(0, 0, W, H)
    return false
  }
  if (kind === 'color') {
    const g = ctx.createLinearGradient(0, 0, W * 0.4, H)
    g.addColorStop(0, acc.lo)
    g.addColorStop(1, acc.ext)
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, H)
    return true
  }
  if (kind === 'dark') {
    const g = ctx.createLinearGradient(0, 0, 0, H)
    g.addColorStop(0, '#14161c')
    g.addColorStop(1, '#262a34')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, H)
    return true
  }
  ctx.save()
  ctx.filter = `blur(${Math.round(S * 0.03)}px) brightness(0.5)`
  ctx.drawImage(snap, -S * 0.05, -S * 0.05, W + S * 0.1, H + S * 0.1)
  ctx.restore()
  return true
}

/** 铺满一块区域（cover） */
export function coverInto(ctx: Ctx, pict: Pict, x: number, y: number, w: number, h: number, zoom = 1): void {
  const s = Math.max(w / pict.iw, h / pict.ih) * zoom
  ctx.drawImage(pict.img, x + (w - pict.iw * s) / 2, y + (h - pict.ih * s) / 2, pict.iw * s, pict.ih * s)
}

/** 没素材时的占位：深色渐变 + 标题 */
export function placeholder(ctx: Ctx, x: number, y: number, w: number, h: number, S: number, label: string, acc: Accent): void {
  const g = ctx.createLinearGradient(x, y, x + w, y + h)
  g.addColorStop(0, '#2b2f3a')
  g.addColorStop(1, acc.ext)
  ctx.fillStyle = g
  ctx.fillRect(x, y, w, h)
  if (label) {
    setFont(ctx, Math.min(S * 0.08, (w * 1.5) / Math.max(3, Array.from(label).length)), { family: 'sans', weight: 900 })
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = '#ffffff'
    ctx.fillText(label, x + w / 2, y + h / 2, w * 0.86)
  }
}

/**
 * 素材铺满一块区域，讲到第几个换第几个：换的时候沿 (ux, uy) 方向推过去，刚出来的那张慢慢放大一点（Ken Burns）。
 */
export function materialsInto(
  ctx: Ctx,
  list: Array<Pict | null>,
  labels: string[],
  area: Box,
  S: number,
  cur: number,
  since: number,
  slideSec: number,
  ux: number,
  uy: number,
  acc: Accent
): void {
  const one = (i: number, ox: number, oy: number, age: number): void => {
    ctx.save()
    ctx.beginPath()
    ctx.rect(area.x, area.y, area.w, area.h)
    ctx.clip()
    ctx.translate(ox, oy)
    const p = list[i]
    if (p) coverInto(ctx, p, area.x, area.y, area.w, area.h, 1.06 - 0.06 * clamp01(age / 3))
    else placeholder(ctx, area.x, area.y, area.w, area.h, S, labels[i] ?? '', acc)
    ctx.restore()
  }
  const L = Math.abs(ux) > 0.5 ? area.w : area.h
  if (cur > 0 && since < slideSec) {
    const p = eInOut(since / slideSec)
    one(cur - 1, -ux * p * L, -uy * p * L, 9)
    one(cur, ux * (1 - p) * L, uy * (1 - p) * L, since)
  } else one(cur, 0, 0, since)
}

/** 素材铺满时压在下面的大标题（白字 + 投影，**词** 强调） */
export function titleBand(ctx: Ctx, raw: string, cx: number, cy: number, maxW: number, size0: number, acc: Accent, k: number, ink = '#ffffff'): void {
  const lines = raw.split('|').map((s) => s.trim()).filter(Boolean).slice(0, 2)
  if (!lines.length || k <= 0.001) return
  let size = size0
  for (const l of lines) {
    setFont(ctx, size, { family: 'sans', weight: 900 })
    const w = toks(l).reduce((a, tk) => a + ctx.measureText(tk.t).width, 0)
    if (w > maxW) size *= maxW / w
  }
  const lh = size * 1.2
  const top = cy - ((lines.length - 1) * lh) / 2
  ctx.save()
  ctx.globalAlpha *= clamp01(k * 1.5)
  ctx.translate(0, (1 - eOut(k)) * size * 0.6)
  if (ink === '#ffffff') {
    ctx.shadowColor = 'rgba(0,0,0,0.55)'
    ctx.shadowBlur = size * 0.3
    ctx.shadowOffsetY = size * 0.05
  }
  lines.forEach((line, row) => drawMarkupLine(ctx, line, cx, top + row * lh, size, { style: '3d', anim: 'none', family: 'sans', ink, acc, t: 99, row, inSec: 0.3 }))
  ctx.restore()
}

/** 左上角的小标签（素材是什么：「步骤 1」「案例」） */
export function tagPill(ctx: Ctx, text: string, x: number, y: number, S: number, acc: Accent, k: number): void {
  if (!text || k <= 0.001) return
  const fs = S * 0.042
  setFont(ctx, fs, { family: 'sans', weight: 900 })
  const w = ctx.measureText(text).width + fs * 1.4
  const h = fs * 1.8
  ctx.save()
  ctx.globalAlpha *= clamp01(k * 2)
  ctx.translate(x, y + h / 2)
  const s = clamp(eBack(k, 1.5), 0, 1.1)
  ctx.scale(s, s)
  ctx.shadowColor = 'rgba(0,0,0,0.35)'
  ctx.shadowBlur = fs * 0.5
  const g = ctx.createLinearGradient(0, -h / 2, 0, h / 2)
  g.addColorStop(0, acc.hi)
  g.addColorStop(1, acc.lo)
  ctx.fillStyle = g
  ctx.fill(rrPath(0, -h / 2, w, h, h / 2))
  ctx.shadowColor = 'transparent'
  ctx.fillStyle = '#ffffff'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, fs * 0.7, fs * 0.04)
  ctx.restore()
}

/** 背后一行巨大的淡字（窗口 / 半屏时垫在主画面下面） */
export function backWord(ctx: Ctx, text: string, cx: number, cy: number, W: number, S: number, ink: string, k: number, drift: number): void {
  if (!text || k <= 0.01) return
  let size = S * 0.42
  setFont(ctx, size, { family: 'sans', weight: 900 })
  const w = ctx.measureText(text).width
  if (w > W * 1.1) size *= (W * 1.1) / w
  ctx.save()
  ctx.globalAlpha *= 0.16 * k
  setFont(ctx, size, { family: 'sans', weight: 900 })
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = ink
  ctx.fillText(text, cx + (1 - k) * W * 0.2 + drift, cy)
  ctx.restore()
}

/** 要点清单（圆点 / 编号 / 勾），讲到第几条出第几条；返回用掉的高度 */
export function bullets(
  ctx: Ctx,
  items: string[],
  zone: Box,
  S: number,
  t: number,
  cues: number[],
  acc: Accent,
  ink: string,
  kind: string,
  size0: number
): number {
  const n = items.length
  if (!n) return 0
  const ls = Math.min(size0, zone.h / (n * 1.9))
  const cur = cues.reduce((c, at, i) => (t >= at ? i : c), -1)
  items.forEach((label, i) => {
    const e = clamp(eBack((t - cues[i]) / 0.4, 1.2), 0, 1.1)
    if (e <= 0.001) return
    const ly = zone.y + ls * 0.9 + i * ls * 1.9
    const active = i === cur
    ctx.save()
    ctx.globalAlpha *= clamp01(e * 2) * (active || kind === 'plain' ? 1 : 0.72)
    ctx.translate((1 - clamp01(e)) * S * 0.06, 0)
    const bx = zone.x + ls * 0.45
    if (kind === 'number') {
      const g = ctx.createLinearGradient(0, ly - ls * 0.5, 0, ly + ls * 0.5)
      g.addColorStop(0, acc.hi)
      g.addColorStop(1, acc.lo)
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.arc(bx, ly, ls * 0.48, 0, TAU)
      ctx.fill()
      setFont(ctx, ls * 0.56, { family: 'unbounded', weight: 900 })
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(String(i + 1), bx, ly + ls * 0.03)
    } else if (kind === 'check') {
      ctx.strokeStyle = acc.solid
      ctx.lineWidth = Math.max(3, ls * 0.13)
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      ctx.beginPath()
      ctx.moveTo(bx - ls * 0.3, ly)
      ctx.lineTo(bx - ls * 0.05, ly + ls * 0.25)
      ctx.lineTo(bx + ls * 0.35, ly - ls * 0.28)
      ctx.stroke()
    } else {
      ctx.fillStyle = acc.solid
      ctx.beginPath()
      ctx.arc(bx, ly, ls * 0.2, 0, TAU)
      ctx.fill()
    }
    setFont(ctx, ls, { family: 'sans', weight: 800 })
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = ink
    ctx.fillText(label, zone.x + ls * 1.25, ly + ls * 0.04, zone.w - ls * 1.3)
    if (active && kind !== 'plain') {
      const tw = Math.min(zone.w - ls * 1.3, ctx.measureText(label).width)
      ctx.fillStyle = acc.solid
      ctx.fillRect(zone.x + ls * 1.25, ly + ls * 0.62, tw * eOut(clamp01((t - cues[i]) / 0.35)), Math.max(2, ls * 0.08))
    }
    ctx.restore()
  })
  return n * ls * 1.9
}

/** 讲到第几个（times → 素材在轨道上的起点 → 平均分） */
export function cuesFrom(v: MotionValues, n: number, dur: number, gap?: number): number[] {
  const parse = (raw: string): number[] => raw.split(',').map((s) => (s.trim() ? parseFloat(s.trim()) : NaN))
  const own = parse(wstr(v, 'times', ''))
  const mat = parse(wstr(v, '__materialAt', ''))
  const out: number[] = []
  for (let i = 0; i < n; i += 1) {
    const fb = gap !== undefined ? i * gap : (i * Math.max(0.5, dur)) / Math.max(1, n)
    const at = Number.isFinite(own[i]) ? own[i] : Number.isFinite(mat[i]) ? mat[i] : fb
    out.push(Math.max(i ? out[i - 1] : 0, Math.max(0, Math.min(at, dur))))
  }
  return out
}

export const curOf = (cues: number[], t: number): number => cues.reduce((c, at, i) => (i && t >= at ? i : c), 0)

/** 方向 → 单位向量（主画面往这边走） */
export function dirVec(dir: string): [number, number] {
  if (dir === 'right') return [1, 0]
  if (dir === 'up') return [0, -1]
  if (dir === 'down') return [0, 1]
  return [-1, 0]
}

export const lerpRect = (a: Rect, b: Rect, e: number): Rect => ({ x: lerp(a.x, b.x, e), y: lerp(a.y, b.y, e), w: lerp(a.w, b.w, e), h: lerp(a.h, b.h, e), r: lerp(a.r, b.r, e), rot: lerp(a.rot ?? 0, b.rot ?? 0, e) })

/** 入场 / 退场时长参数（每个元件都有） */
export function inOut(v: MotionValues, inDef = 0.55, outDef = 0.45): { inSec: number; outSec: number } {
  return { inSec: clamp(wnum(v, 'inSec', inDef), 0, 2), outSec: clamp(wnum(v, 'outSec', outDef), 0, 2) }
}
