/**
 * 运动口播的背景装饰、整体叠层、画面色调（样式见 motionTalkLooks.ts）。
 *
 * - 装饰画在主题底上、内容下面：静态的（方格 / 网点 / 纸纹 / 横线 / 回纹 / 水墨）画进缓存图；会动的（彩纸 / 光斑 / 流体 / 云朵 /
 *   星星 / 霓虹网格 / 波纹 / 扫描线 / 几何块）按时间算位置 —— 同一时刻画出来永远一样，预览和导出一致。
 * - 叠层画在内容上面、字幕下面：宽银幕黑边、暗角、胶片颗粒（四张噪声图按帧轮换）、扫描线。
 * - 色调：主画面 / 素材画完之后在它的裁切范围里叠一层混合色（黑白用 saturation 混合，不依赖 ctx.filter）。
 */
import type { MtDeco, MtOverlay, MtTheme, MtTone } from './motionTalkLooks'

type Ctx = CanvasRenderingContext2D

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v))
const TAU = Math.PI * 2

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

/** 颜色加透明度：#rrggbb / #rgb / rgb() / rgba() 都认，认不出原样返回 */
export function withAlpha(color: string, a: number): string {
  const c = color.trim()
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(c)
  if (hex) {
    const h = hex[1] as string
    const full = h.length === 3 ? h.split('').map((x) => x + x).join('') : h
    const n = Number.parseInt(full, 16)
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${clamp01(a)})`
  }
  const rgb = /^rgba?\(([^)]+)\)$/i.exec(c)
  if (rgb) {
    const parts = (rgb[1] as string).split(',').map((x) => x.trim())
    return `rgba(${parts[0]},${parts[1]},${parts[2]},${clamp01(a)})`
  }
  return c
}

function makeCanvas(w: number, h: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(w))
  c.height = Math.max(1, Math.round(h))
  return c
}

// ── 噪声图（颗粒 / 纸纹） ──────────────────────────────────────────────

const noiseTiles: HTMLCanvasElement[] = []
function noiseTile(i: number): HTMLCanvasElement | null {
  const k = ((i % 4) + 4) % 4
  if (noiseTiles[k]) return noiseTiles[k] as HTMLCanvasElement
  const N = 256
  const c = makeCanvas(N, N)
  const ctx = c?.getContext('2d')
  if (!c || !ctx) return null
  const rnd = mulberry(101 + k * 7919)
  const img = ctx.createImageData(N, N)
  for (let p = 0; p < N * N; p += 1) {
    const v = 128 + (rnd() - 0.5) * 150
    img.data[p * 4] = v
    img.data[p * 4 + 1] = v
    img.data[p * 4 + 2] = v
    img.data[p * 4 + 3] = 255
  }
  ctx.putImageData(img, 0, 0)
  noiseTiles[k] = c
  return c
}

function fillTile(ctx: Ctx, tile: CanvasImageSource, W: number, H: number, scale: number, dx = 0, dy = 0): void {
  const pat = ctx.createPattern(tile, 'repeat')
  if (!pat) return
  if (typeof pat.setTransform === 'function' && typeof DOMMatrix !== 'undefined') pat.setTransform(new DOMMatrix().translate(dx, dy).scale(scale, scale))
  ctx.fillStyle = pat
  ctx.fillRect(0, 0, W, H)
}

// ── 静态装饰（缓存） ─────────────────────────────────────────────────

const staticCache = new Map<string, HTMLCanvasElement>()

function cachedStatic(key: string, W: number, H: number, draw: (ctx: Ctx) => void): HTMLCanvasElement | null {
  const hit = staticCache.get(key)
  if (hit) return hit
  const c = makeCanvas(W, H)
  const ctx = c?.getContext('2d')
  if (!c || !ctx) return null
  draw(ctx)
  while (staticCache.size >= 6) {
    const oldest = staticCache.keys().next().value as string
    const old = staticCache.get(oldest)
    if (old) old.width = 1
    staticCache.delete(oldest)
  }
  staticCache.set(key, c)
  return c
}

function drawGrid(ctx: Ctx, W: number, H: number, th: MtTheme, S: number): void {
  const step = S * 0.05
  ctx.lineWidth = Math.max(1, S * 0.0012)
  ctx.strokeStyle = withAlpha(th.dark ? th.accent : th.line, th.dark ? 0.12 : 0.9)
  ctx.beginPath()
  for (let x = step; x < W; x += step) {
    ctx.moveTo(Math.round(x) + 0.5, 0)
    ctx.lineTo(Math.round(x) + 0.5, H)
  }
  for (let y = step; y < H; y += step) {
    ctx.moveTo(0, Math.round(y) + 0.5)
    ctx.lineTo(W, Math.round(y) + 0.5)
  }
  ctx.stroke()
  // 每 4 格一条深一点的主线
  ctx.strokeStyle = withAlpha(th.dark ? th.accent : th.muted, th.dark ? 0.2 : 0.22)
  ctx.beginPath()
  for (let x = step * 4; x < W; x += step * 4) {
    ctx.moveTo(Math.round(x) + 0.5, 0)
    ctx.lineTo(Math.round(x) + 0.5, H)
  }
  for (let y = step * 4; y < H; y += step * 4) {
    ctx.moveTo(0, Math.round(y) + 0.5)
    ctx.lineTo(W, Math.round(y) + 0.5)
  }
  ctx.stroke()
}

function drawHalftone(ctx: Ctx, W: number, H: number, th: MtTheme, S: number): void {
  const step = S * 0.026
  const corners: Array<[number, number, string]> = [
    [W, 0, th.alt ?? th.accent],
    [0, H, th.accent]
  ]
  for (const [cx, cy, color] of corners) {
    ctx.fillStyle = withAlpha(color, 0.28)
    const reach = Math.hypot(W, H) * 0.55
    for (let y = 0; y < H + step; y += step) {
      for (let x = (Math.round(y / step) % 2) * (step / 2); x < W + step; x += step) {
        const d = Math.hypot(x - cx, y - cy) / reach
        if (d >= 1) continue
        const r = step * 0.46 * (1 - d) ** 1.4
        if (r < 0.6) continue
        ctx.beginPath()
        ctx.arc(x, y, r, 0, TAU)
        ctx.fill()
      }
    }
  }
}

function drawPaper(ctx: Ctx, W: number, H: number, th: MtTheme, S: number): void {
  const tile = noiseTile(3)
  if (tile) {
    ctx.save()
    ctx.globalAlpha = th.dark ? 0.08 : 0.1
    ctx.globalCompositeOperation = 'multiply'
    fillTile(ctx, tile, W, H, Math.max(1, S / 900))
    ctx.restore()
  }
  const rnd = mulberry(77)
  ctx.lineCap = 'round'
  for (let n = 0; n < 140; n += 1) {
    const x = rnd() * W
    const y = rnd() * H
    const len = S * (0.01 + rnd() * 0.04)
    const a = rnd() * TAU
    ctx.strokeStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.22)' : withAlpha(th.muted, 0.08)
    ctx.lineWidth = Math.max(0.6, S * 0.0009)
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.quadraticCurveTo(x + Math.cos(a) * len * 0.5 + (rnd() - 0.5) * len * 0.4, y + Math.sin(a) * len * 0.5, x + Math.cos(a) * len, y + Math.sin(a) * len)
    ctx.stroke()
  }
}

function drawRules(ctx: Ctx, W: number, H: number, th: MtTheme, S: number): void {
  const step = S * 0.075
  ctx.fillStyle = withAlpha(th.dark ? th.accent : th.line, th.dark ? 0.08 : 0.8)
  for (let y = step; y < H; y += step) ctx.fillRect(0, Math.round(y), W, Math.max(1, S * 0.0011))
  // 左右两条强调色细竖线 + 角标
  ctx.fillStyle = withAlpha(th.accent, th.dark ? 0.35 : 0.5)
  const m = S * 0.03
  ctx.fillRect(m, m, Math.max(1, S * 0.0016), H - 2 * m)
  ctx.fillRect(W - m, m, Math.max(1, S * 0.0016), H - 2 * m)
  ctx.fillRect(m, m, S * 0.08, Math.max(1, S * 0.0016))
  ctx.fillRect(W - m - S * 0.08, H - m, S * 0.08, Math.max(1, S * 0.0016))
}

/** 回纹边框 + 四角祥云圆纹（国潮） */
function drawMeander(ctx: Ctx, W: number, H: number, th: MtTheme, S: number): void {
  const m = S * 0.028
  const u = S * 0.014
  ctx.strokeStyle = withAlpha(th.accent, 0.75)
  ctx.lineWidth = Math.max(1.2, S * 0.0022)
  ctx.lineJoin = 'miter'
  const key = (x: number, y: number, dir: 1 | -1, horizontal: boolean): void => {
    // 一个回纹单元：方形螺旋
    const pts: Array<[number, number]> = [
      [0, 0],
      [0, 3],
      [3, 3],
      [3, 1],
      [1, 1],
      [1, 2],
      [2, 2]
    ]
    ctx.beginPath()
    pts.forEach(([a, b], i) => {
      const px = horizontal ? x + a * u * dir : x + b * u * dir
      const py = horizontal ? y + b * u : y + a * u
      if (i === 0) ctx.moveTo(px, py)
      else ctx.lineTo(px, py)
    })
    ctx.stroke()
  }
  for (let x = m; x < W - m - 4 * u; x += 4 * u) {
    key(x, m, 1, true)
    key(x, H - m - 3 * u, 1, true)
  }
  for (let y = m + 4 * u; y < H - m - 7 * u; y += 4 * u) {
    key(m, y, 1, false)
    key(W - m - 3 * u, y, 1, false)
  }
  // 四角祥云：几道同心弧
  ctx.strokeStyle = withAlpha(th.accent, 0.32)
  ctx.lineWidth = Math.max(1, S * 0.003)
  const cloud = (cx: number, cy: number, r: number, flip: number): void => {
    for (let k = 0; k < 3; k += 1) {
      ctx.beginPath()
      ctx.arc(cx + flip * k * r * 0.55, cy - k * r * 0.25, r * (1 - k * 0.22), Math.PI * 0.9, Math.PI * 2.1)
      ctx.stroke()
    }
  }
  cloud(W * 0.18, H * 0.16, S * 0.07, 1)
  cloud(W * 0.82, H * 0.86, S * 0.07, -1)
  cloud(W * 0.84, H * 0.2, S * 0.05, -1)
  cloud(W * 0.16, H * 0.82, S * 0.05, 1)
}

/** 水墨：几团晕开的淡墨 + 两笔飞白 */
function drawInk(ctx: Ctx, W: number, H: number, th: MtTheme, S: number): void {
  const rnd = mulberry(23)
  const blot = (cx: number, cy: number, r: number, a: number): void => {
    for (let k = 0; k < 7; k += 1) {
      const x = cx + (rnd() - 0.5) * r
      const y = cy + (rnd() - 0.5) * r * 0.6
      const rr = r * (0.35 + rnd() * 0.5)
      const g = ctx.createRadialGradient(x, y, 0, x, y, rr)
      g.addColorStop(0, withAlpha(th.ink, a))
      g.addColorStop(1, withAlpha(th.ink, 0))
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.arc(x, y, rr, 0, TAU)
      ctx.fill()
    }
  }
  blot(W * 0.85, H * 0.1, S * 0.5, 0.05)
  blot(W * 0.1, H * 0.92, S * 0.45, 0.05)
  ctx.lineCap = 'round'
  for (let k = 0; k < 2; k += 1) {
    const y = H * (0.18 + k * 0.62)
    ctx.strokeStyle = withAlpha(th.ink, 0.06)
    ctx.lineWidth = S * 0.03
    ctx.beginPath()
    ctx.moveTo(W * (k ? 0.55 : 0.05), y)
    ctx.bezierCurveTo(W * 0.4, y - S * 0.05, W * 0.6, y + S * 0.04, W * (k ? 0.98 : 0.45), y - S * 0.02)
    ctx.stroke()
  }
  // 一方朱印
  const sx = W - S * 0.13
  const sy = H - S * 0.16
  ctx.fillStyle = withAlpha(th.accent, 0.8)
  ctx.fillRect(sx, sy, S * 0.055, S * 0.055)
  ctx.strokeStyle = withAlpha(th.bg, 0.9)
  ctx.lineWidth = Math.max(1, S * 0.003)
  ctx.strokeRect(sx + S * 0.008, sy + S * 0.008, S * 0.039, S * 0.039)
}

// ── 会动的装饰 ───────────────────────────────────────────────────────

function star(ctx: Ctx, x: number, y: number, r: number, spikes = 5, inner = 0.45): void {
  ctx.beginPath()
  for (let i = 0; i < spikes * 2; i += 1) {
    const rr = i % 2 ? r * inner : r
    const a = (i / (spikes * 2)) * TAU - Math.PI / 2
    if (i === 0) ctx.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr)
    else ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr)
  }
  ctx.closePath()
}

function heart(ctx: Ctx, x: number, y: number, r: number): void {
  ctx.beginPath()
  ctx.moveTo(x, y + r * 0.7)
  ctx.bezierCurveTo(x - r * 1.2, y - r * 0.1, x - r * 0.6, y - r * 1.05, x, y - r * 0.4)
  ctx.bezierCurveTo(x + r * 0.6, y - r * 1.05, x + r * 1.2, y - r * 0.1, x, y + r * 0.7)
  ctx.closePath()
}

function drawConfetti(ctx: Ctx, W: number, H: number, th: MtTheme, S: number, t: number): void {
  const rnd = mulberry(5)
  const colors = [th.accent, th.alt ?? th.hot, th.hot, '#ffffff']
  for (let i = 0; i < 26; i += 1) {
    const x0 = rnd() * W
    const y0 = rnd() * H
    const speed = S * (0.02 + rnd() * 0.03)
    const r = S * (0.008 + rnd() * 0.014)
    const kind = Math.floor(rnd() * 4)
    const spin = (rnd() - 0.5) * 1.4
    const sway = rnd() * TAU
    const span = H + S * 0.2
    const y = ((((y0 + t * speed) % span) + span) % span) - S * 0.1
    const x = x0 + Math.sin(t * 0.8 + sway) * S * 0.02
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(t * spin + sway)
    ctx.fillStyle = withAlpha(colors[i % colors.length] as string, 0.55)
    if (kind === 0) star(ctx, 0, 0, r)
    else if (kind === 1) heart(ctx, 0, 0, r)
    else if (kind === 2) {
      ctx.beginPath()
      ctx.arc(0, 0, r * 0.6, 0, TAU)
    } else {
      ctx.beginPath()
      ctx.rect(-r, -r * 0.25, r * 2, r * 0.5)
      ctx.rect(-r * 0.25, -r, r * 0.5, r * 2)
    }
    ctx.fill()
    ctx.restore()
  }
}

function drawBokeh(ctx: Ctx, W: number, H: number, th: MtTheme, S: number, t: number): void {
  const rnd = mulberry(9)
  const colors = [th.hot, th.alt ?? th.accent, '#ffffff']
  ctx.save()
  ctx.globalCompositeOperation = th.dark ? 'screen' : 'source-over'
  for (let i = 0; i < 14; i += 1) {
    const r = S * (0.05 + rnd() * 0.12)
    const x = rnd() * W + Math.sin(t * (0.1 + rnd() * 0.15) + i) * S * 0.06
    const y = rnd() * H + Math.cos(t * (0.08 + rnd() * 0.12) + i * 1.7) * S * 0.05
    const a = (th.dark ? 0.16 : 0.32) * (0.6 + 0.4 * Math.sin(t * 0.7 + i))
    const g = ctx.createRadialGradient(x, y, r * 0.2, x, y, r)
    const c = colors[i % colors.length] as string
    g.addColorStop(0, withAlpha(c, a))
    g.addColorStop(0.7, withAlpha(c, a * 0.6))
    g.addColorStop(1, withAlpha(c, 0))
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(x, y, r, 0, TAU)
    ctx.fill()
  }
  ctx.restore()
}

function drawBlobs(ctx: Ctx, W: number, H: number, th: MtTheme, t: number): void {
  const colors = [th.alt ?? th.accent, th.accent, '#6a5cff', '#ff5ca8']
  const D = Math.max(W, H)
  ctx.save()
  ctx.globalCompositeOperation = 'screen'
  colors.forEach((c, i) => {
    const x = W * (0.5 + 0.38 * Math.sin(t * 0.18 + i * 1.9))
    const y = H * (0.5 + 0.36 * Math.cos(t * 0.15 + i * 2.3))
    const r = D * (0.36 + 0.06 * Math.sin(t * 0.3 + i))
    const g = ctx.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, withAlpha(c, 0.42))
    g.addColorStop(1, withAlpha(c, 0))
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, H)
  })
  ctx.restore()
}

function drawClouds(ctx: Ctx, W: number, H: number, th: MtTheme, S: number, t: number): void {
  const rnd = mulberry(31)
  for (let i = 0; i < 6; i += 1) {
    const w = S * (0.22 + rnd() * 0.18)
    const y = H * (0.06 + rnd() * 0.88)
    const speed = S * (0.012 + rnd() * 0.012)
    const span = W + w * 2
    const x = ((((rnd() * span + t * speed) % span) + span) % span) - w
    ctx.fillStyle = withAlpha('#ffffff', th.dark ? 0.08 : 0.7)
    ctx.beginPath()
    ctx.ellipse(x, y, w * 0.5, w * 0.18, 0, 0, TAU)
    ctx.ellipse(x - w * 0.18, y - w * 0.1, w * 0.2, w * 0.17, 0, 0, TAU)
    ctx.ellipse(x + w * 0.12, y - w * 0.14, w * 0.24, w * 0.2, 0, 0, TAU)
    ctx.fill()
  }
}

function drawStars(ctx: Ctx, W: number, H: number, th: MtTheme, S: number, t: number): void {
  const rnd = mulberry(47)
  for (let i = 0; i < 70; i += 1) {
    const x = rnd() * W
    const y = rnd() * H
    const r = S * (0.0015 + rnd() * 0.003)
    const a = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(t * (1 + rnd() * 2.5) + rnd() * TAU))
    ctx.fillStyle = withAlpha('#ffffff', a * 0.85)
    ctx.beginPath()
    ctx.arc(x, y, r, 0, TAU)
    ctx.fill()
  }
  for (let i = 0; i < 7; i += 1) {
    const x = rnd() * W
    const y = rnd() * H * 0.9
    const tw = 0.5 + 0.5 * Math.sin(t * (0.8 + rnd()) + i * 2)
    const r = S * (0.012 + rnd() * 0.012) * (0.6 + 0.4 * tw)
    ctx.fillStyle = withAlpha(th.hot, 0.35 + 0.5 * tw)
    star(ctx, x, y, r, 4, 0.22)
    ctx.fill()
  }
}

function drawNeonGrid(ctx: Ctx, W: number, H: number, th: MtTheme, S: number, t: number): void {
  const horizon = H * 0.58
  const cyan = th.alt ?? th.accent
  // 地平线辉光
  const g = ctx.createLinearGradient(0, horizon - S * 0.25, 0, horizon + S * 0.05)
  g.addColorStop(0, withAlpha(th.accent, 0))
  g.addColorStop(0.85, withAlpha(th.accent, 0.22))
  g.addColorStop(1, withAlpha(th.accent, 0))
  ctx.fillStyle = g
  ctx.fillRect(0, horizon - S * 0.25, W, S * 0.3)
  const lines = (color: string, width: number, alpha: number): void => {
    ctx.strokeStyle = withAlpha(color, alpha)
    ctx.lineWidth = width
    ctx.beginPath()
    // 横线：越近越疏，随时间往前滚
    const phase = (t * 0.35) % 1
    for (let k = 0; k < 14; k += 1) {
      const z = (k + 1 - phase) / 14
      const y = horizon + (H - horizon) * z * z
      ctx.moveTo(0, y)
      ctx.lineTo(W, y)
    }
    // 竖线：收向消失点
    const vx = W / 2
    for (let k = -10; k <= 10; k += 1) {
      ctx.moveTo(vx + k * W * 0.02, horizon)
      ctx.lineTo(vx + k * W * 0.22, H)
    }
    ctx.stroke()
  }
  lines(cyan, Math.max(3, S * 0.008), 0.08)
  lines(cyan, Math.max(1, S * 0.0018), 0.55)
  // 上半部分一点星
  drawStars(ctx, W, horizon * 0.9, th, S * 0.8, t)
}

function drawWaves(ctx: Ctx, W: number, H: number, th: MtTheme, S: number, t: number): void {
  const bands: Array<[number, string, number, number]> = [
    [0.86, th.accent, 0.16, 1],
    [0.9, th.alt ?? th.hot, 0.14, -0.8],
    [0.1, th.accent, 0.1, 0.6],
    [0.06, th.alt ?? th.hot, 0.1, -0.5]
  ]
  for (const [yf, color, a, dir] of bands) {
    const base = H * yf
    const amp = S * 0.025
    const len = S * 0.55
    ctx.fillStyle = withAlpha(color, a)
    ctx.beginPath()
    const top = yf < 0.5
    ctx.moveTo(0, top ? 0 : H)
    for (let x = 0; x <= W + 8; x += 8) ctx.lineTo(x, base + Math.sin((x / len) * TAU + t * 0.6 * dir) * amp)
    ctx.lineTo(W, top ? 0 : H)
    ctx.closePath()
    ctx.fill()
  }
}

function drawMemphis(ctx: Ctx, W: number, H: number, th: MtTheme, S: number, t: number): void {
  const rnd = mulberry(13)
  const colors = [th.accent, th.alt ?? th.hot, th.ink, '#ffd400']
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (let i = 0; i < 16; i += 1) {
    const x = rnd() * W
    const y = rnd() * H
    const r = S * (0.02 + rnd() * 0.03)
    const kind = i % 5
    const bob = Math.sin(t * 1.2 + i) * S * 0.008
    const rot = rnd() * TAU + Math.sin(t * 0.6 + i) * 0.15
    const color = colors[i % colors.length] as string
    ctx.save()
    ctx.translate(x, y + bob)
    ctx.rotate(rot)
    ctx.globalAlpha = 0.55
    ctx.strokeStyle = color
    ctx.fillStyle = color
    ctx.lineWidth = Math.max(2, S * 0.006)
    if (kind === 0) {
      ctx.beginPath()
      ctx.moveTo(0, -r)
      ctx.lineTo(r * 0.9, r * 0.6)
      ctx.lineTo(-r * 0.9, r * 0.6)
      ctx.closePath()
      ctx.stroke()
    } else if (kind === 1) {
      ctx.beginPath()
      for (let k = 0; k <= 6; k += 1) ctx.lineTo(-r * 1.5 + k * r * 0.5, k % 2 ? -r * 0.35 : r * 0.35)
      ctx.stroke()
    } else if (kind === 2) {
      ctx.beginPath()
      ctx.arc(0, 0, r * 0.55, 0, TAU)
      ctx.fill()
    } else if (kind === 3) {
      for (let a = 0; a < 3; a += 1) for (let b = 0; b < 3; b += 1) {
        ctx.beginPath()
        ctx.arc((a - 1) * r * 0.5, (b - 1) * r * 0.5, r * 0.09, 0, TAU)
        ctx.fill()
      }
    } else {
      ctx.beginPath()
      ctx.moveTo(-r * 1.2, 0)
      ctx.bezierCurveTo(-r * 0.6, -r * 0.8, -r * 0.2, r * 0.8, r * 0.4, 0)
      ctx.bezierCurveTo(r * 0.7, -r * 0.4, r * 1, r * 0.3, r * 1.2, 0)
      ctx.stroke()
    }
    ctx.restore()
  }
}

function drawScanBg(ctx: Ctx, W: number, H: number, th: MtTheme, S: number, t: number): void {
  // 背景上一道慢慢往下走的亮带
  const y = ((t * 0.12) % 1.3) * H - H * 0.15
  const g = ctx.createLinearGradient(0, y - S * 0.12, 0, y + S * 0.12)
  g.addColorStop(0, withAlpha(th.alt ?? th.accent, 0))
  g.addColorStop(0.5, withAlpha(th.alt ?? th.accent, 0.12))
  g.addColorStop(1, withAlpha(th.alt ?? th.accent, 0))
  ctx.fillStyle = g
  ctx.fillRect(0, y - S * 0.12, W, S * 0.24)
  drawGrid(ctx, W, H, th, S * 1.6)
}

/** 背景装饰（主题底已经画好）；amount = 装饰强度 0..1 */
export function paintDeco(ctx: Ctx, W: number, H: number, deco: MtDeco, th: MtTheme, t: number, amount = 1): void {
  if (deco === 'none' || amount <= 0.01) return
  const S = Math.max(1, Math.min(W, H))
  ctx.save()
  ctx.globalAlpha = clamp01(amount)
  const key = `${deco}|${W}x${H}|${th.name}`
  const stat = (draw: (c: Ctx) => void): void => {
    const c = cachedStatic(key, W, H, draw)
    if (c) ctx.drawImage(c, 0, 0)
  }
  switch (deco) {
    case 'dots': {
      // 波点：两色交错，慢慢斜着飘
      const sp = S * 0.085
      const c = cachedStatic(`dots-tile|${Math.round(sp)}|${th.name}`, sp, sp, (x) => {
        x.fillStyle = withAlpha(th.accent, 0.16)
        x.beginPath()
        x.arc(sp * 0.25, sp * 0.25, sp * 0.13, 0, TAU)
        x.fill()
        x.fillStyle = withAlpha(th.alt ?? th.hot, 0.2)
        x.beginPath()
        x.arc(sp * 0.75, sp * 0.75, sp * 0.1, 0, TAU)
        x.fill()
      })
      if (c) fillTile(ctx, c, W, H, 1, (t * S * 0.02) % sp, (t * S * 0.012) % sp)
      break
    }
    case 'grid':
      stat((c) => drawGrid(c, W, H, th, S))
      break
    case 'halftone':
      stat((c) => drawHalftone(c, W, H, th, S))
      break
    case 'paper':
    case 'grain':
      stat((c) => drawPaper(c, W, H, th, S))
      break
    case 'rules':
      stat((c) => drawRules(c, W, H, th, S))
      break
    case 'meander':
      stat((c) => drawMeander(c, W, H, th, S))
      break
    case 'ink':
      stat((c) => {
        drawPaper(c, W, H, th, S)
        drawInk(c, W, H, th, S)
      })
      break
    case 'confetti':
      drawConfetti(ctx, W, H, th, S, t)
      break
    case 'bokeh':
      drawBokeh(ctx, W, H, th, S, t)
      break
    case 'blobs':
      drawBlobs(ctx, W, H, th, t)
      break
    case 'clouds':
      drawClouds(ctx, W, H, th, S, t)
      break
    case 'stars':
      drawStars(ctx, W, H, th, S, t)
      break
    case 'neongrid':
      drawNeonGrid(ctx, W, H, th, S, t)
      break
    case 'waves':
      drawWaves(ctx, W, H, th, S, t)
      break
    case 'memphis':
      drawMemphis(ctx, W, H, th, S, t)
      break
    case 'scan':
      drawScanBg(ctx, W, H, th, S, t)
      break
  }
  ctx.restore()
}

// ── 叠层（内容上面、字幕下面） ──────────────────────────────────────────

/** 宽银幕黑边的高度（字幕位置要避开） */
export function letterboxHeight(W: number, H: number): number {
  return Math.round(H * (W > H * 1.2 ? 0.075 : 0.035))
}

export function paintOverlays(ctx: Ctx, W: number, H: number, list: readonly MtOverlay[], t: number, frameIndex: number): void {
  if (!list.length) return
  const S = Math.max(1, Math.min(W, H))
  ctx.save()
  for (const o of list) {
    if (o === 'vignette') {
      const g = ctx.createRadialGradient(W / 2, H / 2, S * 0.35, W / 2, H / 2, Math.hypot(W, H) * 0.6)
      g.addColorStop(0, 'rgba(0,0,0,0)')
      g.addColorStop(1, 'rgba(0,0,0,0.42)')
      ctx.globalCompositeOperation = 'source-over'
      ctx.globalAlpha = 1
      ctx.fillStyle = g
      ctx.fillRect(0, 0, W, H)
    } else if (o === 'grain') {
      const tile = noiseTile(frameIndex)
      if (tile) {
        ctx.globalCompositeOperation = 'overlay'
        ctx.globalAlpha = 0.16
        fillTile(ctx, tile, W, H, Math.max(1, S / 1080), (frameIndex * 37) % 256, (frameIndex * 91) % 256)
      }
    } else if (o === 'scan') {
      ctx.globalCompositeOperation = 'source-over'
      ctx.globalAlpha = 1
      ctx.fillStyle = 'rgba(0,0,0,0.12)'
      const step = Math.max(3, Math.round(S / 270))
      for (let y = 0; y < H; y += step) ctx.fillRect(0, y, W, Math.max(1, step / 3))
      const y = ((t * 0.25) % 1.2) * H - H * 0.1
      const g = ctx.createLinearGradient(0, y - S * 0.04, 0, y + S * 0.04)
      g.addColorStop(0, 'rgba(255,255,255,0)')
      g.addColorStop(0.5, 'rgba(255,255,255,0.06)')
      g.addColorStop(1, 'rgba(255,255,255,0)')
      ctx.fillStyle = g
      ctx.fillRect(0, y - S * 0.04, W, S * 0.08)
    } else if (o === 'letterbox') {
      ctx.globalCompositeOperation = 'source-over'
      ctx.globalAlpha = 1
      const h = letterboxHeight(W, H)
      ctx.fillStyle = '#000000'
      ctx.fillRect(0, 0, W, h)
      ctx.fillRect(0, H - h, W, h)
    }
  }
  ctx.restore()
}

/**
 * 画面色调：在当前的裁切范围里（主画面窗口 / 素材格）叠一层混合色。调用方先 clip、画好画面再调它。
 * mono 用 saturation 混合压成黑白再加一点对比；warm 暖色叠加；teal 暗部偏青；soft 柔光提亮。
 */
export function applyTone(ctx: Ctx, r: { x: number; y: number; w: number; h: number }, tone: MtTone | undefined): void {
  if (!tone || tone === 'none') return
  ctx.save()
  ctx.globalAlpha = 1
  if (tone === 'mono') {
    ctx.globalCompositeOperation = 'saturation'
    ctx.fillStyle = '#808080'
    ctx.fillRect(r.x, r.y, r.w, r.h)
    ctx.globalCompositeOperation = 'soft-light'
    ctx.fillStyle = 'rgba(40,40,40,0.35)'
    ctx.fillRect(r.x, r.y, r.w, r.h)
  } else if (tone === 'warm') {
    ctx.globalCompositeOperation = 'overlay'
    ctx.fillStyle = 'rgba(255,168,92,0.26)'
    ctx.fillRect(r.x, r.y, r.w, r.h)
    ctx.globalCompositeOperation = 'source-over'
    ctx.fillStyle = 'rgba(60,35,10,0.08)'
    ctx.fillRect(r.x, r.y, r.w, r.h)
  } else if (tone === 'teal') {
    ctx.globalCompositeOperation = 'soft-light'
    ctx.fillStyle = 'rgba(0,150,165,0.42)'
    ctx.fillRect(r.x, r.y, r.w, r.h)
    ctx.globalCompositeOperation = 'overlay'
    ctx.fillStyle = 'rgba(255,150,70,0.12)'
    ctx.fillRect(r.x, r.y, r.w, r.h)
  } else if (tone === 'soft') {
    ctx.globalCompositeOperation = 'soft-light'
    ctx.fillStyle = 'rgba(255,240,230,0.35)'
    ctx.fillRect(r.x, r.y, r.w, r.h)
  }
  ctx.restore()
}
