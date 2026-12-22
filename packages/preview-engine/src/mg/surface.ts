/**
 * 离屏画布池（图层效果、遮罩 / 蒙版、2.5D 卡片、网格变形共用）。
 *
 * 规则：
 * - 尺寸按 64px 分桶复用，取出时清空并重置全部绘图状态；支持嵌套借用（正在用的不会被再借出）。
 * - `renderToSurface(ctx, draw)`：借一块与目标画布同尺寸的面，套上与 ctx **相同的变换**再画，
 *   于是 draw 回调里的坐标系与直接画在 ctx 上完全一致；效果处理完用 `compositeSurface` 以
 *   单位变换贴回（设备像素对设备像素，不会二次缩放）。
 * - 没有 DOM（node 环境）时 `canUseSurfaces()` 为 false，调用方应退化为直接绘制。
 */

import type { Ctx2D } from './types'

export interface Surface {
  canvas: HTMLCanvasElement
  ctx: CanvasRenderingContext2D
  /** 本次请求的尺寸（canvas 可能因分桶而更大） */
  w: number
  h: number
}

const BUCKET = 64
const MAX_POOLED = 12
const pool: Surface[] = []
const inUse = new Set<Surface>()

export function canUseSurfaces(): boolean {
  return typeof document !== 'undefined' && typeof document.createElement === 'function'
}

function resetState(ctx: CanvasRenderingContext2D): void {
  const anyCtx = ctx as CanvasRenderingContext2D & { reset?: () => void }
  if (typeof anyCtx.reset === 'function') {
    anyCtx.reset()
    return
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
  ctx.filter = 'none'
  ctx.shadowBlur = 0
  ctx.shadowColor = 'rgba(0,0,0,0)'
  ctx.shadowOffsetX = 0
  ctx.shadowOffsetY = 0
  ctx.lineWidth = 1
  ctx.lineCap = 'butt'
  ctx.lineJoin = 'miter'
  ctx.setLineDash([])
  ctx.lineDashOffset = 0
  ctx.imageSmoothingEnabled = true
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)
}

/** 借一块至少 w×h（设备像素）的透明画布，状态已重置、单位变换 */
export function acquireSurface(w: number, h: number): Surface {
  const W = Math.max(1, Math.ceil(w))
  const H = Math.max(1, Math.ceil(h))
  let best = -1
  let bestArea = Infinity
  for (let i = 0; i < pool.length; i += 1) {
    const s = pool[i]
    if (inUse.has(s)) continue
    if (s.canvas.width >= W && s.canvas.height >= H) {
      const area = s.canvas.width * s.canvas.height
      if (area < bestArea) {
        best = i
        bestArea = area
      }
    }
  }
  let surf: Surface
  if (best >= 0) {
    surf = pool[best]
    surf.w = W
    surf.h = H
    // reset() / 手动重置都会清空画布
    resetState(surf.ctx)
  } else {
    const canvas = document.createElement('canvas')
    canvas.width = Math.ceil(W / BUCKET) * BUCKET
    canvas.height = Math.ceil(H / BUCKET) * BUCKET
    const ctx = canvas.getContext('2d') as CanvasRenderingContext2D
    surf = { canvas, ctx, w: W, h: H }
    if (pool.length >= MAX_POOLED) {
      // 丢掉最大的空闲面
      let drop = -1
      let dropArea = -1
      for (let i = 0; i < pool.length; i += 1) {
        const s = pool[i]
        if (inUse.has(s)) continue
        const area = s.canvas.width * s.canvas.height
        if (area > dropArea) {
          drop = i
          dropArea = area
        }
      }
      if (drop >= 0) pool.splice(drop, 1)
    }
    pool.push(surf)
  }
  inUse.add(surf)
  return surf
}

export function releaseSurface(s: Surface | null | undefined): void {
  if (!s) return
  inUse.delete(s)
}

/** 借一块与 ctx 画布同尺寸的面，套上 ctx 当前变换后执行 draw（调用方负责 release） */
export function renderToSurface(ctx: Ctx2D, draw: (c: CanvasRenderingContext2D) => void): Surface {
  const s = acquireSurface(ctx.canvas.width, ctx.canvas.height)
  s.ctx.setTransform(ctx.getTransform())
  draw(s.ctx)
  s.ctx.setTransform(1, 0, 0, 1, 0, 0)
  return s
}

/** 把一块面以单位变换贴回 ctx（设备像素对齐），可带透明度 / 混合模式 / 偏移 */
export function compositeSurface(
  ctx: Ctx2D,
  s: Surface,
  opts: { alpha?: number; blend?: GlobalCompositeOperation; dx?: number; dy?: number; filter?: string } = {}
): void {
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  if (opts.alpha !== undefined) ctx.globalAlpha *= Math.max(0, Math.min(1, opts.alpha))
  if (opts.blend) ctx.globalCompositeOperation = opts.blend
  if (opts.filter) ctx.filter = opts.filter
  ctx.drawImage(s.canvas, 0, 0, s.w, s.h, opts.dx ?? 0, opts.dy ?? 0, s.w, s.h)
  ctx.restore()
}

/** 借 → 用 → 还 */
export function withSurface<T>(w: number, h: number, fn: (s: Surface) => T): T {
  const s = acquireSurface(w, h)
  try {
    return fn(s)
  } finally {
    releaseSurface(s)
  }
}

/** 调试 / 测试：池里有几块、正在用几块 */
export function surfaceStats(): { pooled: number; inUse: number } {
  return { pooled: pool.length, inUse: inUse.size }
}
