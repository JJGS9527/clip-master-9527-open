/**
 * 示波器的取样与绘制（components/ScopePanel.tsx 用）。
 *
 * ## 取样
 *
 * 节目预览画布是工程分辨率（1080p 就是 207 万像素），整张回读再逐像素统计会抢播放的主线程。
 * 这里先最近邻缩到约 10 万像素（不做平滑：示波器要的是真实像素值的分布，插值会把边缘混出本来没有的中间色），
 * 再一遍扫完同时出四样：
 * - 直方图：R / G / B / 亮度 各 256 级的像素数；
 * - 波形：画面每一列在 256 级上的像素数（R / G / B / 亮度 各一份），RGB 分量和亮度波形共用；
 * - 矢量示波器：Cb / Cr 平面上 256 × 256 格的像素数（Cb 朝右、Cr 朝上，和剪辑软件一致）。
 *
 * 亮度、色差都按 BT.709 算，用的是画布上的值（伽马编码后的 luma），和常见剪辑软件的 8 bit 示波器一个口径。
 */

export type ScopeKind = 'histogram' | 'parade' | 'waveform' | 'vector'

export const SCOPE_KINDS: ReadonlyArray<{ id: ScopeKind; label: string; hint: string }> = [
  {
    id: 'histogram',
    label: '直方图',
    hint: 'R / G / B 和亮度的像素分布：左暗右亮。堆在最左边是死黑，堆在最右边是过曝'
  },
  {
    id: 'parade',
    label: 'RGB 分量',
    hint: 'R / G / B 各一列波形（横向 = 画面从左到右，竖向 = 0 ~ 100）：白色、灰色的地方三列一样高，就是白平衡准'
  },
  {
    id: 'waveform',
    label: '亮度波形',
    hint: '画面每一列的亮度分布（横向 = 画面从左到右，竖向 = 0 ~ 100）：顶到 100 是过曝，压到 0 是死黑'
  },
  {
    id: 'vector',
    label: '矢量示波器',
    hint: '色相和饱和度：方向是色相，离中心越远越饱和；小方框是 75% 的标准色，斜线是肤色线（人脸的点落在线附近就自然）'
  }
]

export const LEVELS = 256
/** 矢量示波器的格数（每边） */
export const VEC = 256
/** 取样的目标像素数 */
const TARGET_PIXELS = 100_000

export type ScopeData = {
  /** 取样尺寸（像素） */
  width: number
  height: number
  hist: { r: Uint32Array; g: Uint32Array; b: Uint32Array; y: Uint32Array }
  /** 下标 = 列 × 256 + 级 */
  wave: { r: Uint16Array; g: Uint16Array; b: Uint16Array; y: Uint16Array }
  /** 下标 = 行 × VEC + 列（第 0 行是 Cr 最大的那一行） */
  vec: Uint32Array
  /** 矢量示波器取样时的放大倍数（×2 = 只统计饱和度一半以内的，分辨率翻倍） */
  vecZoom: number
  /** 这次取样的是第几帧 */
  frame: number
}

let probe: HTMLCanvasElement | null = null
let probeCtx: CanvasRenderingContext2D | null = null
/**
 * 先在 GPU 上缩小的那一块（不带 willReadFrequently）。
 *
 * 原来直接把节目预览（GPU 加速的 2D 画布）画进 willReadFrequently（CPU 端）的探针画布：
 * Chromium 要先把整张 1080p / 4K 原图同步读回内存再在 CPU 上缩小，播放时每秒八次，每次几 MB 的回读。
 * 现在缩小在 GPU 上做完，回读的只有 0.1 MP 的小图。
 */
let shrink: HTMLCanvasElement | null = null
let shrinkCtx: CanvasRenderingContext2D | null = null

type SampleBuffers = {
  w: number
  hr: Uint32Array
  hg: Uint32Array
  hb: Uint32Array
  hy: Uint32Array
  wr: Uint16Array
  wg: Uint16Array
  wb: Uint16Array
  wy: Uint16Array
  vec: Uint32Array
}

/**
 * 统计数组两套轮流用（每套约 1.1 MB）。原来每次取样都新建：播放时每秒 9–17 MB 的垃圾，GC 停顿会掉帧。
 * 两套是因为上一次的结果还在 React state 里、示波器可能正拿它画；隔一次才复用，那时它早被新结果换下来了。
 */
const bufferSets: Array<SampleBuffers | null> = [null, null]
let bufferTurn = 0

function buffersFor(w: number): SampleBuffers {
  bufferTurn = (bufferTurn + 1) % bufferSets.length
  const hit = bufferSets[bufferTurn]
  if (hit && hit.w === w) {
    for (const arr of [hit.hr, hit.hg, hit.hb, hit.hy, hit.wr, hit.wg, hit.wb, hit.wy, hit.vec]) arr.fill(0)
    return hit
  }
  const made: SampleBuffers = {
    w,
    hr: new Uint32Array(LEVELS),
    hg: new Uint32Array(LEVELS),
    hb: new Uint32Array(LEVELS),
    hy: new Uint32Array(LEVELS),
    wr: new Uint16Array(w * LEVELS),
    wg: new Uint16Array(w * LEVELS),
    wb: new Uint16Array(w * LEVELS),
    wy: new Uint16Array(w * LEVELS),
    vec: new Uint32Array(VEC * VEC)
  }
  bufferSets[bufferTurn] = made
  return made
}

/** 从画布取一次样。画布还没有画面（宽高不到 4）时返回 null */
export function sampleFrame(source: HTMLCanvasElement, opts: { vecZoom: number; frame: number }): ScopeData | null {
  const sw = source.width
  const sh = source.height
  if (sw < 4 || sh < 4) return null
  const scale = Math.min(1, Math.sqrt(TARGET_PIXELS / (sw * sh)))
  const w = Math.max(1, Math.round(sw * scale))
  const h = Math.max(1, Math.round(sh * scale))
  probe ??= document.createElement('canvas')
  if (probe.width !== w || probe.height !== h) {
    probe.width = w
    probe.height = h
  }
  probeCtx ??= probe.getContext('2d', { willReadFrequently: true })
  const ctx = probeCtx
  if (!ctx) return null
  shrink ??= document.createElement('canvas')
  if (shrink.width !== w || shrink.height !== h) {
    shrink.width = w
    shrink.height = h
  }
  shrinkCtx ??= shrink.getContext('2d', { alpha: true })
  // 改过宽高之后上下文状态会被重置，每次都设一遍
  ctx.imageSmoothingEnabled = false
  ctx.globalCompositeOperation = 'copy'
  if (shrinkCtx && scale < 1) {
    shrinkCtx.imageSmoothingEnabled = false
    shrinkCtx.globalCompositeOperation = 'copy'
    shrinkCtx.drawImage(source, 0, 0, w, h)
    ctx.drawImage(shrink, 0, 0)
  } else {
    ctx.drawImage(source, 0, 0, w, h)
  }
  ctx.globalCompositeOperation = 'source-over'
  const px = ctx.getImageData(0, 0, w, h).data

  const { hr, hg, hb, hy, wr, wg, wb, wy, vec } = buffersFor(w)
  const zoom = Math.max(1, opts.vecZoom)
  // Cb / Cr 在 0..255 的口径下范围是 ±127.5：放大 1 倍时正好铺满格子
  const k = ((VEC / 2) * zoom) / 127.5
  const half = VEC / 2
  for (let y = 0; y < h; y += 1) {
    let i = y * w * 4
    for (let x = 0; x < w; x += 1, i += 4) {
      const R = px[i] as number
      const G = px[i + 1] as number
      const B = px[i + 2] as number
      // BT.709 luma：0.2126 / 0.7152 / 0.0722 ≈ 54 / 183 / 19（和 256）
      const Y = (54 * R + 183 * G + 19 * B + 128) >> 8
      hr[R] += 1
      hg[G] += 1
      hb[B] += 1
      hy[Y] += 1
      const col = x * LEVELS
      wr[col + R] += 1
      wg[col + G] += 1
      wb[col + B] += 1
      wy[col + Y] += 1
      const yf = 0.2126 * R + 0.7152 * G + 0.0722 * B
      const vx = Math.floor(half + ((B - yf) / 1.8556) * k)
      const vy = Math.floor(half - ((R - yf) / 1.5748) * k)
      if (vx >= 0 && vx < VEC && vy >= 0 && vy < VEC) vec[vy * VEC + vx] += 1
    }
  }
  return {
    width: w,
    height: h,
    hist: { r: hr, g: hg, b: hb, y: hy },
    wave: { r: wr, g: wg, b: wb, y: wy },
    vec,
    vecZoom: zoom,
    frame: opts.frame
  }
}

// ---------------------------------------------------------------------------
// 绘制
// ---------------------------------------------------------------------------

const BG = '#0c0d0f'
const GRID = 'rgba(255,255,255,0.13)'
const GRID_STRONG = 'rgba(255,255,255,0.22)'
const LABEL = 'rgba(255,255,255,0.45)'

type Rect = { x: number; y: number; w: number; h: number }

type Scratch = { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; img: ImageData }

/**
 * 离屏小画布（波形 / 矢量的密度图先画在上面，再整张缩放贴到示波器上）。
 * 像素缓冲每种各留一份反复用：播放时每秒刷十几次，每次新建几百 KB 的 ImageData 是白白给垃圾回收添活
 */
const scratch = new Map<string, Scratch>()

function scratchOf(key: string, w: number, h: number): Scratch | null {
  let hit = scratch.get(key)
  if (!hit) {
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    hit = { canvas, ctx, img: ctx.createImageData(1, 1) }
    scratch.set(key, hit)
  }
  if (hit.canvas.width !== w || hit.canvas.height !== h) {
    hit.canvas.width = w
    hit.canvas.height = h
  }
  if (hit.img.width !== w || hit.img.height !== h) hit.img = hit.ctx.createImageData(w, h)
  else hit.img.data.fill(0)
  return hit
}

/** 像素数 → 亮度（0..1）：一两个像素也看得见，成片的同一个值才打满 */
function densityLut(max: number, soft: number): Float32Array {
  const lut = new Float32Array(max + 1)
  const k = Math.max(1, soft)
  for (let c = 1; c <= max; c += 1) lut[c] = 1 - Math.exp(-c / k)
  return lut
}

type Tint = readonly [number, number, number]

/** 一份波形计数 → 一张 cols × 256 的密度图（越密越亮，最密的地方偏白） */
function paintWave(key: string, counts: Uint16Array, cols: number, samples: number, tint: Tint): HTMLCanvasElement | null {
  const s = scratchOf(key, cols, LEVELS)
  if (!s) return null
  const { canvas, ctx, img } = s
  const out = img.data
  const lut = densityLut(samples, samples * 0.02)
  for (let x = 0; x < cols; x += 1) {
    const base = x * LEVELS
    for (let level = 0; level < LEVELS; level += 1) {
      const c = counts[base + level] as number
      if (!c) continue
      const v = lut[Math.min(samples, c)] as number
      const white = v * v * v * 150
      const o = ((LEVELS - 1 - level) * cols + x) * 4
      out[o] = Math.min(255, tint[0] * v * 255 + white)
      out[o + 1] = Math.min(255, tint[1] * v * 255 + white)
      out[o + 2] = Math.min(255, tint[2] * v * 255 + white)
      out[o + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  return canvas
}

function clear(ctx: CanvasRenderingContext2D, W: number, H: number): void {
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
  ctx.fillStyle = BG
  ctx.fillRect(0, 0, W, H)
}

function hline(ctx: CanvasRenderingContext2D, x0: number, x1: number, y: number): void {
  ctx.beginPath()
  ctx.moveTo(x0, Math.round(y) + 0.5)
  ctx.lineTo(x1, Math.round(y) + 0.5)
  ctx.stroke()
}

function vline(ctx: CanvasRenderingContext2D, x: number, y0: number, y1: number): void {
  ctx.beginPath()
  ctx.moveTo(Math.round(x) + 0.5, y0)
  ctx.lineTo(Math.round(x) + 0.5, y1)
  ctx.stroke()
}

/** 0 / 25 / 50 / 75 / 100 的刻度线（波形类），labels 给了就在左边写数 */
function levelGrid(ctx: CanvasRenderingContext2D, r: Rect, dpr: number, labels: boolean): void {
  ctx.lineWidth = 1
  ctx.font = `${Math.round(9 * dpr)}px sans-serif`
  ctx.textAlign = 'right'
  ctx.textBaseline = 'middle'
  for (const p of [0, 25, 50, 75, 100]) {
    const y = r.y + r.h - (p / 100) * r.h
    ctx.strokeStyle = p === 0 || p === 100 ? GRID_STRONG : GRID
    hline(ctx, r.x, r.x + r.w, y)
    if (labels) {
      ctx.fillStyle = LABEL
      ctx.fillText(String(p), r.x - 4 * dpr, y)
    }
  }
}

function drawWaveform(ctx: CanvasRenderingContext2D, data: ScopeData | null, W: number, H: number, dpr: number): void {
  const r: Rect = { x: 24 * dpr, y: 6 * dpr, w: W - 30 * dpr, h: H - 12 * dpr }
  if (r.w < 8 || r.h < 8) return
  const img = data ? paintWave('wave-y', data.wave.y, data.width, data.height, [0.62, 1, 0.7]) : null
  if (img) {
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'low'
    ctx.drawImage(img, r.x, r.y, r.w, r.h)
  }
  levelGrid(ctx, r, dpr, true)
}

const PARADE: ReadonlyArray<{ key: 'r' | 'g' | 'b'; tint: Tint; label: string; color: string }> = [
  { key: 'r', tint: [1, 0.22, 0.22], label: 'R', color: '#ff6b6b' },
  { key: 'g', tint: [0.3, 1, 0.38], label: 'G', color: '#69db7c' },
  { key: 'b', tint: [0.35, 0.55, 1], label: 'B', color: '#74a8ff' }
]

function drawParade(ctx: CanvasRenderingContext2D, data: ScopeData | null, W: number, H: number, dpr: number): void {
  const area: Rect = { x: 24 * dpr, y: 6 * dpr, w: W - 30 * dpr, h: H - 12 * dpr }
  const gap = 4 * dpr
  const cw = (area.w - gap * 2) / 3
  if (cw < 6 || area.h < 8) return
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'low'
  PARADE.forEach((ch, i) => {
    const r: Rect = { x: area.x + i * (cw + gap), y: area.y, w: cw, h: area.h }
    const img = data ? paintWave(`parade-${ch.key}`, data.wave[ch.key], data.width, data.height, ch.tint) : null
    if (img) ctx.drawImage(img, r.x, r.y, r.w, r.h)
    levelGrid(ctx, r, dpr, i === 0)
    ctx.fillStyle = ch.color
    ctx.globalAlpha = 0.8
    ctx.font = `${Math.round(9 * dpr)}px sans-serif`
    ctx.textAlign = 'right'
    ctx.textBaseline = 'top'
    ctx.fillText(ch.label, r.x + r.w - 3 * dpr, r.y + 2 * dpr)
    ctx.globalAlpha = 1
  })
}

function drawHistogram(ctx: CanvasRenderingContext2D, data: ScopeData | null, W: number, H: number, dpr: number): void {
  const r: Rect = { x: 6 * dpr, y: 6 * dpr, w: W - 12 * dpr, h: H - 12 * dpr }
  if (r.w < 8 || r.h < 8) return
  ctx.lineWidth = 1
  ctx.strokeStyle = GRID
  for (const p of [25, 50, 75]) vline(ctx, r.x + (p / 100) * r.w, r.y, r.y + r.h)
  ctx.strokeStyle = GRID_STRONG
  hline(ctx, r.x, r.x + r.w, r.y + r.h)
  if (!data) return
  const { r: hr, g: hg, b: hb, y: hy } = data.hist
  // 两头（纯黑 / 纯白）不参与定高：大片死黑会把其余的柱子压成一条线
  let peak = 0
  for (const bins of [hr, hg, hb, hy]) for (let i = 1; i < LEVELS - 1; i += 1) peak = Math.max(peak, bins[i] as number)
  if (!peak) for (const bins of [hr, hg, hb, hy]) for (const v of bins) peak = Math.max(peak, v)
  if (!peak) return
  const xAt = (i: number): number => r.x + ((i + 0.5) / LEVELS) * r.w
  const yAt = (v: number): number => r.y + r.h - Math.min(1, v / peak) * r.h
  const area = (bins: Uint32Array): Path2D => {
    const p = new Path2D()
    p.moveTo(r.x, r.y + r.h)
    for (let i = 0; i < LEVELS; i += 1) p.lineTo(xAt(i), yAt(bins[i] as number))
    p.lineTo(r.x + r.w, r.y + r.h)
    p.closePath()
    return p
  }
  // 三个通道相加混合：重叠的地方叠成白色，和剪辑软件的 RGB 直方图一样
  ctx.globalCompositeOperation = 'lighter'
  ctx.fillStyle = 'rgba(255,70,70,0.6)'
  ctx.fill(area(hr))
  ctx.fillStyle = 'rgba(70,220,90,0.6)'
  ctx.fill(area(hg))
  ctx.fillStyle = 'rgba(80,130,255,0.65)'
  ctx.fill(area(hb))
  ctx.globalCompositeOperation = 'source-over'
  const luma = new Path2D()
  for (let i = 0; i < LEVELS; i += 1) {
    if (i) luma.lineTo(xAt(i), yAt(hy[i] as number))
    else luma.moveTo(xAt(i), yAt(hy[i] as number))
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'
  ctx.lineWidth = Math.max(1, dpr)
  ctx.stroke(luma)
}

/** RGB（0..1）→ 矢量示波器上的 (Cb, Cr)，各在 ±0.5 之内 */
function cbcr(R: number, G: number, B: number): [number, number] {
  const Y = 0.2126 * R + 0.7152 * G + 0.0722 * B
  return [(B - Y) / 1.8556, (R - Y) / 1.5748]
}

/** 75% 标准色（彩条）的色标 */
const TARGETS: ReadonlyArray<{ label: string; rgb: [number, number, number] }> = [
  { label: 'R', rgb: [0.75, 0, 0] },
  { label: 'Mg', rgb: [0.75, 0, 0.75] },
  { label: 'B', rgb: [0, 0, 0.75] },
  { label: 'Cy', rgb: [0, 0.75, 0.75] },
  { label: 'G', rgb: [0, 0.75, 0] },
  { label: 'Yl', rgb: [0.75, 0.75, 0] }
]

/** 肤色线：从中心朝 123°（从 +Cb 逆时针量），在红和黄之间 */
const SKIN_DEG = 123

/** 每一格画成什么颜色（这一格的色相、中等亮度），按放大倍数缓存 */
const vecColors = new Map<number, Uint8ClampedArray>()

function vecPalette(zoom: number): Uint8ClampedArray {
  const hit = vecColors.get(zoom)
  if (hit) return hit
  const out = new Uint8ClampedArray(VEC * VEC * 3)
  const half = VEC / 2
  for (let row = 0; row < VEC; row += 1) {
    for (let col = 0; col < VEC; col += 1) {
      const cb = ((col + 0.5 - half) / half) * (0.5 / zoom)
      const cr = ((half - row - 0.5) / half) * (0.5 / zoom)
      const Y = 0.55
      let R = Y + 1.5748 * cr
      let B = Y + 1.8556 * cb
      let G = (Y - 0.2126 * R - 0.0722 * B) / 0.7152
      // 低饱和的地方偏灰白，越往外颜色越纯（看得出色相又不会糊成一片灰）
      const m = Math.max(R, G, B, 1e-6)
      R = Math.max(0, R / m)
      G = Math.max(0, G / m)
      B = Math.max(0, B / m)
      const o = (row * VEC + col) * 3
      out[o] = 90 + R * 165
      out[o + 1] = 90 + G * 165
      out[o + 2] = 90 + B * 165
    }
  }
  vecColors.set(zoom, out)
  return out
}

function drawVector(ctx: CanvasRenderingContext2D, data: ScopeData | null, W: number, H: number, dpr: number, zoom: number): void {
  const size = Math.min(W, H) - 12 * dpr
  if (size < 20) return
  const R = size / 2
  const cx = W / 2
  const cy = H / 2
  ctx.save()
  ctx.beginPath()
  ctx.arc(cx, cy, R, 0, Math.PI * 2)
  ctx.fillStyle = '#121418'
  ctx.fill()
  ctx.clip()
  const s = data ? scratchOf('vector', VEC, VEC) : null
  if (data && s) {
    const { canvas, ctx: sctx, img } = s
    const out = img.data
    const palette = vecPalette(data.vecZoom)
    const total = data.width * data.height
    const lut = densityLut(4096, total / 20000)
    for (let i = 0; i < VEC * VEC; i += 1) {
      const c = data.vec[i] as number
      if (!c) continue
      const v = lut[Math.min(4096, c)] as number
      const white = v * v * v * 120
      const o = i * 4
      const p = i * 3
      out[o] = Math.min(255, (palette[p] as number) * v + white)
      out[o + 1] = Math.min(255, (palette[p + 1] as number) * v + white)
      out[o + 2] = Math.min(255, (palette[p + 2] as number) * v + white)
      out[o + 3] = 255
    }
    sctx.putImageData(img, 0, 0)
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'low'
    // 取样时的倍数和现在要显示的不一样（刚切了 ×2、还没重新取样）：按比例缩放，位置仍然对
    const scale = zoom / data.vecZoom
    ctx.drawImage(canvas, cx - R * scale, cy - R * scale, R * 2 * scale, R * 2 * scale)
  }
  // 刻度：十字、饱和度一半的内圈、肤色线、75% 色标
  ctx.lineWidth = 1
  ctx.strokeStyle = GRID
  hline(ctx, cx - R, cx + R, cy)
  vline(ctx, cx, cy - R, cy + R)
  ctx.beginPath()
  ctx.arc(cx, cy, (R * zoom) / 2, 0, Math.PI * 2)
  ctx.stroke()
  const skin = (SKIN_DEG * Math.PI) / 180
  ctx.strokeStyle = 'rgba(255,214,170,0.45)'
  ctx.setLineDash([4 * dpr, 3 * dpr])
  ctx.beginPath()
  ctx.moveTo(cx, cy)
  ctx.lineTo(cx + Math.cos(skin) * R, cy - Math.sin(skin) * R)
  ctx.stroke()
  ctx.setLineDash([])
  const box = Math.max(5 * dpr, R * 0.07)
  ctx.font = `${Math.round(9 * dpr)}px sans-serif`
  ctx.textBaseline = 'middle'
  for (const t of TARGETS) {
    const [cb, cr] = cbcr(...t.rgb)
    const x = cx + (cb / 0.5) * R * zoom
    const y = cy - (cr / 0.5) * R * zoom
    if (Math.hypot(x - cx, y - cy) > R - box) continue
    const [r0, g0, b0] = t.rgb.map((v) => Math.round((v / 0.75) * 200 + 40)) as [number, number, number]
    ctx.strokeStyle = `rgba(${r0},${g0},${b0},0.8)`
    ctx.strokeRect(Math.round(x - box / 2) + 0.5, Math.round(y - box / 2) + 0.5, Math.round(box), Math.round(box))
    // 色标的字写在方框外侧（背离中心的方向）
    const ang = Math.atan2(y - cy, x - cx)
    ctx.fillStyle = `rgba(${r0},${g0},${b0},0.85)`
    ctx.textAlign = Math.cos(ang) > 0.3 ? 'left' : Math.cos(ang) < -0.3 ? 'right' : 'center'
    ctx.fillText(t.label, x + Math.cos(ang) * box * 1.3, y + Math.sin(ang) * box * 1.3)
  }
  ctx.restore()
  ctx.strokeStyle = GRID_STRONG
  ctx.beginPath()
  ctx.arc(cx, cy, R, 0, Math.PI * 2)
  ctx.stroke()
  if (zoom > 1) {
    ctx.fillStyle = LABEL
    ctx.font = `${Math.round(9 * dpr)}px sans-serif`
    ctx.textAlign = 'left'
    ctx.textBaseline = 'top'
    ctx.fillText(`×${zoom}`, 6 * dpr, 4 * dpr)
  }
}

/**
 * 画一种示波器（W × H 是画布的物理像素）。data 为 null 时只画刻度。
 * zoom 只对矢量示波器有用。
 */
export function drawScope(
  ctx: CanvasRenderingContext2D,
  kind: ScopeKind,
  data: ScopeData | null,
  W: number,
  H: number,
  dpr: number,
  zoom = 1
): void {
  clear(ctx, W, H)
  if (kind === 'histogram') drawHistogram(ctx, data, W, H, dpr)
  else if (kind === 'parade') drawParade(ctx, data, W, H, dpr)
  else if (kind === 'waveform') drawWaveform(ctx, data, W, H, dpr)
  else drawVector(ctx, data, W, H, dpr, zoom)
}
