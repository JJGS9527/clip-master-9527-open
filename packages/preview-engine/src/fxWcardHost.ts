/**
 * 白卡讲解的画面层：口播按脸取景进人物窗（只从口播片段自己的画面区域里取，不把空白裁进来）、配图铺进配图区、按时间找素材位。
 */
import { drawHostCrop, solveHostCrop } from './hostFraming'
import { strParam, type MotionValues } from './motionParams'
import type { Eb3Painter } from './fxEb3'
import { pictOf } from './fxWgKit'
import { clamp01, coverPict, fillRR, hostInto, rrPath, soft, type Box, type Pict } from './fxCleanKit'
import type { Ctx } from './fxWcardKit'

type Tools = Parameters<Eb3Painter>[5]
export const slot = (i: number): string => (i === 0 ? 'img' : 'img' + (i + 1))

/**
 * 这张卡（这段配图）用哪几张素材：写了 media 就从它开始，否则找起点离卡片出现时刻 0.6 秒内的素材位；n = 要几张。
 * 都对不上时从第 fallback 个素材位起（= 前面几段配图已经用掉的位数），这样几条素材都铺满整段时每段配图各拿一条轨，
 * 不会每段都是第 1 条（2026-12-01 白卡讲解多轨核对复现）；那个位空着就退回第 1 个。
 */
export function mediaAll(v: MotionValues, t: number, media: number | undefined, n: number, tools: Tools, fallback = 0): Array<Pict | null> {
  const at = strParam(v, '__materialAt', '')
    .split(',')
    .map((x) => (x.trim() ? Number(x) : Infinity))
  let idx = at.map((s, i) => [s, i] as const).filter(([s]) => Math.abs(s - t) < 0.6).map(([, i]) => i)
  if (media !== undefined) idx = Array.from({ length: n }, (_, i) => media - 1 + i)
  if (!idx.length) {
    const from = fallback > 0 && strParam(v, slot(fallback), '') ? fallback : 0
    idx = [from, ...Array.from({ length: n - 1 }, (_, i) => (from > 0 && strParam(v, slot(from + i + 1), '') ? from + i + 1 : from))]
  }
  return Array.from({ length: n }, (_, i) => {
    const path = strParam(v, slot(idx[i] ?? idx[0] ?? 0), '')
    return pictOf(path ? (tools.image(path) ?? null) : null)
  })
}

/** 口播片段在画布上的区域（和画布取交集；太小就当整张画布） */
export function areaOf(box: Box, W: number, H: number): Box {
  const x = Math.max(0, box.x),
    y = Math.max(0, box.y)
  const w = Math.min(W, box.x + box.w) - x,
    h = Math.min(H, box.y + box.h) - y
  return w > W * 0.2 && h > H * 0.2 ? { x, y, w, h } : { x: 0, y: 0, w: W, h: H }
}

function hostCrop(c: Ctx, src: HTMLCanvasElement, area: Box, face: Box, b: Box, o: { r: number; frac: number; zoom: number; whole: boolean }): void {
  const crop = solveHostCrop(area, b, face, { headFrac: o.whole ? 0 : o.frac*1.64, faceAt: .4, zoom: o.zoom })
  c.save()
  if (o.r > 0.5) {
    rrPath(c, b.x, b.y, b.w, b.h, o.r)
    c.clip()
  }
  drawHostCrop(c, src, area, crop, b)
  c.restore()
}

/** 人物窗：不是整屏时加柔和投影和圆角；area = 口播片段在画布上的区域 */
export function plate(c: Ctx, host: HTMLCanvasElement | null, W: number, H: number, area: Box, face: Box, b: Box, r: number, a: number, S: number, zoom = 1, sh = 1): void {
  if (!host || a <= 0.001) return
  c.save()
  c.globalAlpha *= clamp01(a)
  const whole = b.w > W - 2 && b.h > H - 2
  const fills = area.x < 2 && area.y < 2 && area.w > W - 4 && area.h > H - 4
  if (!whole) soft(c, S * 0.05, 0.25 * sh, S * 0.014, () => fillRR(c, b, r, '#2a2c30'))
  if (whole && fills) hostInto(c, host, W, H, face, b, { zoom })
  else hostCrop(c, host, area, face, b, { r: whole ? 0 : r, frac: whole ? 0.42 : b.w < W * 0.5 ? 0.36 : 0.32, zoom, whole })
  c.restore()
}

/** 配图进配图区：铺满整屏时直接 cover，小框加圆角和投影；停着也慢慢推近（drift 0..1）。没图时画一块柔和渐变占位 */
export function mediaInto(c: Ctx, pic: Pict | null, b: Box, W: number, H: number, S: number, a: number, drift: number, accent: string, push = 0.04): void {
  if (a <= 0.001) return
  const whole = b.w > W - 2 && b.h > H - 2
  c.save()
  c.globalAlpha *= clamp01(a)
  if (!whole) soft(c, S * 0.045, 0.22, S * 0.012, () => fillRR(c, b, S * 0.04, '#d9d4ca'))
  if (pic) coverPict(c, pic, b, { r: whole ? 0 : S * 0.04, zoom: 1.02 + push * clamp01(drift) })
  else {
    const g = c.createLinearGradient(b.x, b.y, b.x + b.w, b.y + b.h)
    g.addColorStop(0, accent + '55')
    g.addColorStop(1, '#f2c79a88')
    c.fillStyle = g
    rrPath(c, b.x, b.y, b.w, b.h, whole ? 0 : S * 0.04)
    c.fill()
  }
  c.restore()
}
