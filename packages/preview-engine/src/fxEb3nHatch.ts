/**
 * 线条画（排线）工具，给「线描波浪」（fx-eb3-hatch）用：
 * - fieldOf：把一个元素的形状（文字 / 圆角框 / 抠像人形）画进低分辨率遮罩，求「离这个形状多远」的距离场；
 * - haloSegs：在形状外面一圈（离开 gap，宽度按位置起伏 = 波浪外轮廓）里排一根根平行短线（竖排 / 横排），
 *   线在轮廓处断开，偶尔断一小截（手画的感觉），结果是一串线段，缓存起来，画的时候一笔描完；
 * - hatchSegs：任意区域（判断函数）里排线，背景的天空、云、水面、山坡都用它。
 * 线段坐标是画面像素；画的时候可以整体套变换（入场缩放），也可以按扫过的比例只画一部分（「画出来」）。
 */

import { clamp, hash, type Box, type Ctx } from './fxWgKit'

export type Field = { d: Float32Array; gw: number; gh: number; q: number; ox: number; oy: number }

let maskCv: HTMLCanvasElement | null = null
const BIG = 1e6

/**
 * 距离场：bbox（画面像素）外扩 pad，按 q（每像素几格）建格子；draw 在画面像素坐标里画形状（不透明 = 形状）。
 * 返回每格离形状最近的距离（画面像素；形状里面 = 0）。
 */
export function fieldOf(bbox: Box, pad: number, q: number, draw: (g: Ctx) => void): Field | null {
  if (typeof document === 'undefined') return null
  const ox = bbox.x - pad
  const oy = bbox.y - pad
  const gw = Math.max(4, Math.ceil((bbox.w + pad * 2) * q))
  const gh = Math.max(4, Math.ceil((bbox.h + pad * 2) * q))
  if (gw * gh > 900_000) return null
  maskCv ??= document.createElement('canvas')
  if (maskCv.width < gw || maskCv.height < gh) {
    maskCv.width = Math.max(maskCv.width, gw)
    maskCv.height = Math.max(maskCv.height, gh)
  }
  const g = maskCv.getContext('2d', { willReadFrequently: true })
  if (!g) return null
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.clearRect(0, 0, gw, gh)
  g.save()
  g.setTransform(q, 0, 0, q, -ox * q, -oy * q)
  g.fillStyle = '#000'
  g.strokeStyle = '#000'
  draw(g)
  g.restore()
  let px: Uint8ClampedArray
  try {
    px = g.getImageData(0, 0, gw, gh).data
  } catch {
    return null
  }
  const n = gw * gh
  const d = new Float32Array(n)
  for (let i = 0; i < n; i += 1) d[i] = px[i * 4 + 3] > 110 ? 0 : BIG
  // 两遍倒角距离（1 / √2）
  const D = Math.SQRT2
  for (let y = 0; y < gh; y += 1)
    for (let x = 0; x < gw; x += 1) {
      const i = y * gw + x
      let v = d[i]
      if (v === 0) continue
      if (x > 0) v = Math.min(v, d[i - 1] + 1)
      if (y > 0) {
        v = Math.min(v, d[i - gw] + 1)
        if (x > 0) v = Math.min(v, d[i - gw - 1] + D)
        if (x < gw - 1) v = Math.min(v, d[i - gw + 1] + D)
      }
      d[i] = v
    }
  for (let y = gh - 1; y >= 0; y -= 1)
    for (let x = gw - 1; x >= 0; x -= 1) {
      const i = y * gw + x
      let v = d[i]
      if (v === 0) continue
      if (x < gw - 1) v = Math.min(v, d[i + 1] + 1)
      if (y < gh - 1) {
        v = Math.min(v, d[i + gw] + 1)
        if (x < gw - 1) v = Math.min(v, d[i + gw + 1] + D)
        if (x > 0) v = Math.min(v, d[i + gw - 1] + D)
      }
      d[i] = v
    }
  for (let i = 0; i < n; i += 1) d[i] = d[i] >= BIG ? BIG : d[i] / q
  return { d, gw, gh, q, ox, oy }
}

/** 距离场取值（画面像素，双线性；格子外面当很远） */
export function sampleField(f: Field, x: number, y: number): number {
  const gx = (x - f.ox) * f.q - 0.5
  const gy = (y - f.oy) * f.q - 0.5
  if (gx < 0 || gy < 0 || gx > f.gw - 1 || gy > f.gh - 1) return BIG
  const x0 = Math.floor(gx)
  const y0 = Math.floor(gy)
  const x1 = Math.min(f.gw - 1, x0 + 1)
  const y1 = Math.min(f.gh - 1, y0 + 1)
  const fx = gx - x0
  const fy = gy - y0
  const a = f.d[y0 * f.gw + x0]
  const b = f.d[y0 * f.gw + x1]
  const c = f.d[y1 * f.gw + x0]
  const e = f.d[y1 * f.gw + x1]
  return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + e * fx) * fy
}

export type HatchOpt = {
  /** 'v' 竖排 / 'h' 横排 */
  dir: 'v' | 'h'
  /** 线距（像素） */
  step: number
  /** 沿线取样间隔（像素，越小轮廓越准） */
  sample: number
  /** 断线：每根线平均多长断一下（× 线距；0 = 不断） */
  dash: number
  seed: number
}

/** 区域里排线：rect 是要扫的范围，inside(x, y) 判断这一点在不在要画线的地方。返回 [x0,y0,x1,y1,...] */
export function hatchSegs(rect: Box, inside: (x: number, y: number) => boolean, o: HatchOpt): number[] {
  const out: number[] = []
  const v = o.dir === 'v'
  const a0 = v ? rect.x : rect.y
  const a1 = v ? rect.x + rect.w : rect.y + rect.h
  const b0 = v ? rect.y : rect.x
  const b1 = v ? rect.y + rect.h : rect.x + rect.w
  const step = Math.max(1.2, o.step)
  const sp = Math.max(0.6, o.sample)
  // 线从网格对齐的位置起（整幅画面同一套线距，不同元素的线对得齐）
  for (let a = Math.ceil(a0 / step) * step; a <= a1; a += step) {
    const lineSeed = o.seed * 0.137 + Math.round(a / step) * 1.618
    let start = -1
    let since = 0
    let nextGap = o.dash > 0 ? step * o.dash * (0.5 + hash(lineSeed) * 1.2) : Infinity
    const push = (s: number, e: number): void => {
      if (e - s < step * 0.25) return
      if (v) out.push(a, s, a, e)
      else out.push(s, a, e, a)
    }
    for (let b = b0; b <= b1 + 1e-6; b += sp) {
      const inn = b <= b1 && (v ? inside(a, b) : inside(b, a))
      if (inn && start < 0) {
        start = b
        since = 0
      } else if (!inn && start >= 0) {
        push(start, b)
        start = -1
      }
      if (start >= 0) {
        since += sp
        if (since >= nextGap) {
          // 断一小截
          push(start, b)
          start = b + step * (0.5 + hash(lineSeed + b * 0.01) * 0.8)
          b = start
          since = 0
          nextGap = step * o.dash * (0.5 + hash(lineSeed + b * 0.013 + 7) * 1.2)
        }
      }
    }
    if (start >= 0) push(start, b1)
  }
  return out
}

export type HaloOpt = HatchOpt & {
  /** 离形状多远开始排线 */
  gap: number
  /** 排线这圈的宽（平均） */
  width: number
  /** 外轮廓的波浪起伏（0..1） */
  wave: number
  /** 波浪的大小（像素，一个起伏大约多宽） */
  waveLen: number
  /** 波浪的相位（每张定格往前挪一点 = 轮廓在慢慢「沸腾」） */
  phase: number
  /** 只在这块里画（元素自己的地盘） */
  clip?: Box
}

/** 波浪宽度：按位置的两组正弦相乘，外轮廓一鼓一鼓的 */
export function waveWidth(x: number, y: number, o: { width: number; wave: number; waveLen: number; phase: number }): number {
  const f = (Math.PI * 2) / Math.max(4, o.waveLen)
  const p1 = o.phase
  const p2 = o.phase * 0.63 + 1.9
  const w = 0.5 + 0.5 * Math.sin((x * 0.82 + y * 0.57) * f + p1) * Math.cos((x * 0.44 - y * 0.9) * f * 0.73 + p2)
  return o.width * (1 - o.wave * 0.55 + o.wave * 0.9 * w)
}

/** 形状外面一圈波浪排线 */
export function haloSegs(f: Field, o: HaloOpt): number[] {
  const rmax = o.gap + o.width * (1 + o.wave * 0.4)
  const rect: Box = { x: f.ox, y: f.oy, w: f.gw / f.q, h: f.gh / f.q }
  const c = o.clip
  const r = c ? { x: Math.max(rect.x, c.x), y: Math.max(rect.y, c.y), w: 0, h: 0 } : { ...rect }
  if (c) {
    r.w = Math.min(rect.x + rect.w, c.x + c.w) - r.x
    r.h = Math.min(rect.y + rect.h, c.y + c.h) - r.y
    if (r.w <= 0 || r.h <= 0) return []
  }
  return hatchSegs(
    r,
    (x, y) => {
      const d = sampleField(f, x, y)
      if (d < o.gap || d > rmax) return false
      return d <= o.gap + waveWidth(x, y, o)
    },
    o
  )
}

/**
 * 画线段：progress < 1 时按 sweep 方向只画扫过的部分（'x' 从左往右，'y' 从上往下，'out' 从中心往外）。
 */
export function strokeSegs(ctx: Ctx, segs: number[], width: number, color: string, progress = 1, sweep: 'x' | 'y' | 'out' = 'x', area?: Box): void {
  if (!segs.length || progress <= 0) return
  ctx.save()
  ctx.strokeStyle = color
  ctx.lineWidth = Math.max(0.6, width)
  ctx.lineCap = 'round'
  ctx.beginPath()
  const full = progress >= 1
  let bx = 0
  let by = 0
  let bw = 1
  let bh = 1
  if (!full) {
    if (area) {
      bx = area.x
      by = area.y
      bw = Math.max(1, area.w)
      bh = Math.max(1, area.h)
    } else {
      let x0 = Infinity
      let y0 = Infinity
      let x1 = -Infinity
      let y1 = -Infinity
      for (let i = 0; i < segs.length; i += 2) {
        x0 = Math.min(x0, segs[i])
        x1 = Math.max(x1, segs[i])
        y0 = Math.min(y0, segs[i + 1])
        y1 = Math.max(y1, segs[i + 1])
      }
      bx = x0
      by = y0
      bw = Math.max(1, x1 - x0)
      bh = Math.max(1, y1 - y0)
    }
  }
  const cx = bx + bw / 2
  const cy = by + bh / 2
  const rr = Math.hypot(bw, bh) / 2
  for (let i = 0; i < segs.length; i += 4) {
    let x0 = segs[i]
    let y0 = segs[i + 1]
    let x1 = segs[i + 2]
    let y1 = segs[i + 3]
    if (!full) {
      if (sweep === 'x') {
        const lim = bx + bw * progress
        if (Math.min(x0, x1) > lim) continue
        if (x1 > lim && x1 !== x0) {
          y1 = y0 + ((y1 - y0) * (lim - x0)) / (x1 - x0)
          x1 = lim
        }
      } else if (sweep === 'y') {
        const lim = by + bh * progress
        if (Math.min(y0, y1) > lim) continue
        if (y1 > lim && y1 !== y0) {
          x1 = x0 + ((x1 - x0) * (lim - y0)) / (y1 - y0)
          y1 = lim
        }
      } else {
        const d = Math.hypot((x0 + x1) / 2 - cx, (y0 + y1) / 2 - cy) / rr
        if (d > progress * 1.05) continue
      }
    }
    ctx.moveTo(x0, y0)
    ctx.lineTo(x1, y1)
  }
  ctx.stroke()
  ctx.restore()
}

// ── 线段缓存 ────────────────────────────────────────────────────────

const cache = new Map<string, number[]>()
const CACHE_N = 48

export function cached(key: string, make: () => number[] | null): number[] {
  const hit = cache.get(key)
  if (hit) {
    cache.delete(key)
    cache.set(key, hit)
    return hit
  }
  const v = make() ?? []
  cache.set(key, v)
  while (cache.size > CACHE_N) {
    const first = cache.keys().next().value
    if (first === undefined) break
    cache.delete(first)
  }
  return v
}

export const round2 = (b: Box): string => [b.x, b.y, b.w, b.h].map((x) => Math.round(clamp(x, -1e5, 1e5) / 2)).join(',')
