/**
 * 涂鸦背景（fx-eb3-doodle 用）：把真实背景按「隔几帧画一张」重绘成手绘水粉画 ——
 * 平涂的高饱和色块 + 粗的、抖动的笔刷描边 + 一点颜料纹理；人像区域先按四周的颜色补上（人一会儿画回最上面）。
 *
 * 每一张（一个抽帧间隔）的做法：
 * 1. 原画缩到长边 detail 像素（每张带一点亚像素错位，色块边会跟着抖 = 定格动画的「沸腾」感）；
 * 2. 抠像 alpha 标出人（外扩一圈），人那块从四周往里一圈圈补色；
 * 3. 逐像素定颜色（不聚类，每张结果稳定）：灰白黑按明暗分三档（亮 = 墙、中、暗），有颜色的推鲜艳后找调色板里最近的；
 * 4. 众数滤波 + 去掉小碎块，拼成大块平涂色；
 * 5. 平涂：低分辨率色块图放大；描边：每种颜色（墙除外）的轮廓用 marching squares 找出来，
 *    整条轮廓按一个低频噪声场扭一扭（每张换相位），按笔刷画上粗的圆头线。
 * 结果按「片段 + 第几张 + 尺寸 + 参数」缓存，同一个抽帧间隔里的几帧直接用。
 */

import { clamp, hash } from './fxWgKit'

export type DoodleOpt = {
  /** 低分辨率长边（像素）：越大色块越细 */
  detail: number
  /** 有颜色的地方换成里面最近的一个 */
  palette: string[]
  /** 不鲜艳的颜色按明暗分三档：亮 → wall（墙）、中 → mid、暗 → dark */
  wall: string
  mid: string
  dark: string
  /** 三档的分界亮度 [亮/中, 中/暗] */
  levels: [number, number]
  /** 描边色；描边色和色块撞色时用 ink2 */
  ink: string
  ink2: string
  /** 线宽（× 短边） */
  line: number
  /** 墙上线稿（亮处的明暗分界画细线）浓度，0 = 不画 */
  lineArt: number
  /** 抖动幅度 0..1 */
  wobble: number
  /** 颜料纹理浓度 */
  texture: number
  /** 这一张的种子（抽帧序号） */
  seed: number
}

type RGB = [number, number, number]

export function hexRgb(hex: string): RGB | null {
  const m = hex.trim().match(/^#?([0-9a-f]{6})$/i)
  if (!m) return null
  const n = parseInt(m[1], 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function rgbHsl([r, g, b]: RGB): [number, number, number] {
  const R = r / 255
  const G = g / 255
  const B = b / 255
  const mx = Math.max(R, G, B)
  const mn = Math.min(R, G, B)
  const l = (mx + mn) / 2
  const d = mx - mn
  if (d < 1e-6) return [0, 0, l]
  const s = d / (1 - Math.abs(2 * l - 1))
  let h = mx === R ? ((G - B) / d) % 6 : mx === G ? (B - R) / d + 2 : (R - G) / d + 4
  h = (h * 60 + 360) % 360
  return [h, s, l]
}

function hslRgb(h: number, s: number, l: number): RGB {
  const c = (1 - Math.abs(2 * l - 1)) * s
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1))
  const m = l - c / 2
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x]
  return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)]
}

/** 「红均值」色差（比直接 RGB 欧氏距离更接近人眼） */
function colorDist(a: RGB, b: RGB): number {
  const rm = (a[0] + b[0]) / 2
  const dr = a[0] - b[0]
  const dg = a[1] - b[1]
  const db = a[2] - b[2]
  return Math.sqrt((2 + rm / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rm) / 256) * db * db)
}

/** 真实颜色 → 往水粉画里推：饱和度拉高，亮度夹在中间 */
function vivid(c: RGB): RGB {
  const [h, s, l] = rgbHsl(c)
  const s2 = s > 0.08 ? Math.min(1, s * 1.7 + 0.15) : s * 0.6
  return hslRgb(h, s2, clamp(l, 0.2, 0.9))
}

function nearest(c: RGB, pal: RGB[]): number {
  let best = 0
  let bd = Infinity
  pal.forEach((p, i) => {
    const d = colorDist(c, p)
    if (d < bd) {
      bd = d
      best = i
    }
  })
  return best
}

/** 描边色：色块本身偏红 / 偏橙（或跟 ink 太像）就换 ink2 */
function inkFor(c: RGB, ink: RGB, ink2: RGB): RGB {
  const [h, s] = rgbHsl(c)
  const reddish = s > 0.4 && (h < 40 || h > 330)
  return reddish || colorDist(c, ink) < 140 ? ink2 : ink
}

// ── 画布缓存 ────────────────────────────────────────────────────────

const canvasOf = (w: number, h: number, c?: HTMLCanvasElement | null): HTMLCanvasElement => {
  const cv = c ?? document.createElement('canvas')
  if (cv.width !== w) cv.width = w
  if (cv.height !== h) cv.height = h
  return cv
}

let lowSrc: HTMLCanvasElement | null = null
let lowMatte: HTMLCanvasElement | null = null
let lowColor: HTMLCanvasElement | null = null
let noise: HTMLCanvasElement | null = null
type Entry = { key: string; canvas: HTMLCanvasElement; pixels: Uint8ClampedArray; mask?: Uint8ClampedArray; scale: number }
const ring: Entry[] = []
const RING_N = 4
const MAX_CACHED_PIXELS = 10_000_000

function unchanged(a?: Uint8ClampedArray, b?: Uint8ClampedArray, alphaOnly = false): boolean {
  if (a === b) return true
  if (!a || !b || a.length !== b.length) return false
  const stride = alphaOnly ? 4 : 1
  for (let i = stride - 1; i < a.length; i += stride) if (a[i] !== b[i]) return false
  return true
}

export function releaseDoodleCache(): void {
  ring.length = 0
  lowSrc = lowMatte = lowColor = noise = null
}

/** 颜料纹理：浅底上散一些深一点的小斑和短刷痕（固定种子，按张平移） */
function noiseTile(): HTMLCanvasElement {
  if (noise) return noise
  noise = canvasOf(256, 256)
  const g = noise.getContext('2d')
  if (!g) return noise
  g.fillStyle = '#ffffff'
  g.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 900; i += 1) {
    const x = hash(i * 1.37) * 256
    const y = hash(i * 2.71 + 5) * 256
    const v = 170 + Math.floor(hash(i * 3.3 + 9) * 70)
    g.fillStyle = `rgba(${v},${v},${v},0.55)`
    g.beginPath()
    g.arc(x, y, 0.6 + hash(i * 4.1) * 2.2, 0, Math.PI * 2)
    g.fill()
  }
  g.lineCap = 'round'
  for (let i = 0; i < 260; i += 1) {
    const x = hash(i * 5.9 + 1) * 256
    const y = hash(i * 6.7 + 2) * 256
    const a = hash(i * 7.3 + 3) * Math.PI
    const len = 6 + hash(i * 8.1) * 18
    const v = 185 + Math.floor(hash(i * 9.7) * 55)
    g.strokeStyle = `rgba(${v},${v},${v},0.5)`
    g.lineWidth = 1 + hash(i * 2.2) * 2.5
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len)
    g.stroke()
  }
  return noise
}

// ── 像素小工具 ──────────────────────────────────────────────────────

/** 3×3 众数滤波（标签图） */
function modeFilter(lab: Uint8Array, w: number, h: number, k: number): Uint8Array {
  const out = new Uint8Array(lab.length)
  const cnt = new Uint16Array(k)
  for (let y = 0; y < h; y += 1)
    for (let x = 0; x < w; x += 1) {
      cnt.fill(0)
      for (let dy = -1; dy <= 1; dy += 1) {
        const yy = clamp(y + dy, 0, h - 1)
        for (let dx = -1; dx <= 1; dx += 1) cnt[lab[yy * w + clamp(x + dx, 0, w - 1)]] += 1
      }
      let best = lab[y * w + x]
      let bc = cnt[best]
      for (let i = 0; i < k; i += 1)
        if (cnt[i] > bc) {
          bc = cnt[i]
          best = i
        }
      out[y * w + x] = best
    }
  return out
}

/** 去掉小于 minArea 的碎块：并进它四周最多的那种颜色 */
function dropSpecks(lab: Uint8Array, w: number, h: number, k: number, minArea: number): void {
  const comp = new Int32Array(lab.length).fill(-1)
  const stack = new Int32Array(lab.length)
  const cells: number[] = []
  const around = new Uint32Array(k)
  let id = 0
  for (let s = 0; s < lab.length; s += 1) {
    if (comp[s] >= 0) continue
    const c = lab[s]
    let sp = 0
    stack[sp++] = s
    comp[s] = id
    cells.length = 0
    around.fill(0)
    while (sp > 0) {
      const p = stack[--sp]
      cells.push(p)
      const x = p % w
      const y = (p - x) / w
      const nb = [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1]
      for (const q of nb) {
        if (q < 0) continue
        if (lab[q] === c) {
          if (comp[q] < 0) {
            comp[q] = id
            stack[sp++] = q
          }
        } else around[lab[q]] += 1
      }
    }
    if (cells.length < minArea) {
      let best = c
      let bc = 0
      for (let i = 0; i < k; i += 1)
        if (around[i] > bc) {
          bc = around[i]
          best = i
        }
      if (best !== c) for (const p of cells) lab[p] = best
    }
    id += 1
  }
}

/** 人那块从四周往里补色（广度优先，一圈圈取已知邻居的平均） */
function inpaint(rgb: Float32Array, known: Uint8Array, w: number, h: number): boolean {
  const n = w * h
  const queued = new Uint8Array(n)
  const queue = new Int32Array(n)
  let qh = 0
  let qt = 0
  let any = false
  for (let p = 0; p < n; p += 1) {
    if (known[p]) {
      any = true
      continue
    }
    const x = p % w
    const y = (p - x) / w
    if ((x > 0 && known[p - 1]) || (x < w - 1 && known[p + 1]) || (y > 0 && known[p - w]) || (y < h - 1 && known[p + w])) {
      queue[qt++] = p
      queued[p] = 1
    }
  }
  if (!any) return false
  while (qh < qt) {
    const p = queue[qh++]
    const x = p % w
    const y = (p - x) / w
    let r = 0
    let g = 0
    let b = 0
    let c = 0
    for (let dy = -1; dy <= 1; dy += 1)
      for (let dx = -1; dx <= 1; dx += 1) {
        const xx = x + dx
        const yy = y + dy
        if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue
        const q = yy * w + xx
        if (!known[q]) {
          if (!queued[q]) {
            queued[q] = 1
            queue[qt++] = q
          }
          continue
        }
        r += rgb[q * 3]
        g += rgb[q * 3 + 1]
        b += rgb[q * 3 + 2]
        c += 1
      }
    if (c) {
      rgb[p * 3] = r / c
      rgb[p * 3 + 1] = g / c
      rgb[p * 3 + 2] = b / c
    }
    known[p] = 1
  }
  return true
}

function boxBlur(rgb: Float32Array, w: number, h: number): Float32Array {
  const out = new Float32Array(rgb.length)
  for (let y = 0; y < h; y += 1)
    for (let x = 0; x < w; x += 1) {
      let r = 0
      let g = 0
      let b = 0
      for (let dy = -1; dy <= 1; dy += 1) {
        const yy = clamp(y + dy, 0, h - 1)
        for (let dx = -1; dx <= 1; dx += 1) {
          const q = (yy * w + clamp(x + dx, 0, w - 1)) * 3
          r += rgb[q]
          g += rgb[q + 1]
          b += rgb[q + 2]
        }
      }
      const p = (y * w + x) * 3
      out[p] = r / 9
      out[p + 1] = g / 9
      out[p + 2] = b / 9
    }
  return out
}

// ── 轮廓（marching squares） ────────────────────────────────────────

type Seg = [number, number, number, number]

function contours(field: Float32Array, w: number, h: number, iso: number, out: Seg[]): void {
  const at = (x: number, y: number): number => field[clamp(y, 0, h - 1) * w + clamp(x, 0, w - 1)]
  const lerpT = (a: number, b: number): number => (Math.abs(b - a) < 1e-6 ? 0.5 : (iso - a) / (b - a))
  for (let y = -1; y < h; y += 1)
    for (let x = -1; x < w; x += 1) {
      const a = at(x, y)
      const b = at(x + 1, y)
      const c = at(x + 1, y + 1)
      const d = at(x, y + 1)
      const code = (a > iso ? 8 : 0) | (b > iso ? 4 : 0) | (c > iso ? 2 : 0) | (d > iso ? 1 : 0)
      if (code === 0 || code === 15) continue
      const T: [number, number] = [x + lerpT(a, b), y]
      const Rt: [number, number] = [x + 1, y + lerpT(b, c)]
      const Bt: [number, number] = [x + lerpT(d, c), y + 1]
      const L: [number, number] = [x, y + lerpT(a, d)]
      const seg = (p: [number, number], q: [number, number]): void => {
        out.push([p[0], p[1], q[0], q[1]])
      }
      switch (code) {
        case 1:
        case 14:
          seg(L, Bt)
          break
        case 2:
        case 13:
          seg(Bt, Rt)
          break
        case 3:
        case 12:
          seg(L, Rt)
          break
        case 4:
        case 11:
          seg(T, Rt)
          break
        case 6:
        case 9:
          seg(T, Bt)
          break
        case 7:
        case 8:
          seg(L, T)
          break
        case 5:
          seg(L, T)
          seg(Bt, Rt)
          break
        case 10:
          seg(T, Rt)
          seg(L, Bt)
          break
      }
    }
}

// ── 主入口 ──────────────────────────────────────────────────────────

/**
 * 这一张涂鸦背景（W×H，和本层画布同坐标）。src = 背景原画（已画进和抠像层同一个 box），matte = 抠像层（人在哪，可空）。
 * 笔触种子可以保持多帧，底图和蒙版则跟随输入。先校验采样像素，避免跳转顺序决定画面。
 */
export function doodleBackground(src: CanvasImageSource, matte: HTMLCanvasElement | null, W: number, H: number, S: number, o: DoodleOpt, key: string): HTMLCanvasElement | null {
  if (typeof document === 'undefined' || W < 8 || H < 8) return null
  const long = Math.round(clamp(o.detail, 80, 480))
  const lw = W >= H ? long : Math.max(8, Math.round((long * W) / H))
  const lh = W >= H ? Math.max(8, Math.round((long * H) / W)) : long
  const n = lw * lh
  // 1. 缩小取样（每张一点亚像素错位）
  lowSrc = canvasOf(lw, lh, lowSrc)
  const ls = lowSrc.getContext('2d', { willReadFrequently: true })
  if (!ls) return null
  const jx = (hash(o.seed * 1.31 + 0.7) - 0.5) * 0.9 * o.wobble
  const jy = (hash(o.seed * 2.17 + 1.9) - 0.5) * 0.9 * o.wobble
  ls.clearRect(0, 0, lw, lh)
  ls.imageSmoothingEnabled = true
  ls.imageSmoothingQuality = 'high'
  let px: Uint8ClampedArray
  try {
    ls.drawImage(src, -0.5 + jx, -0.5 + jy, lw + 1, lh + 1)
    px = ls.getImageData(0, 0, lw, lh).data
  } catch {
    return null
  }
  let mask: Uint8ClampedArray | undefined
  // 2. 人那块（抠像 alpha，外扩两圈）补色
  if (matte) {
    lowMatte = canvasOf(lw, lh, lowMatte)
    const lm = lowMatte.getContext('2d', { willReadFrequently: true })
    if (lm) {
      lm.clearRect(0, 0, lw, lh)
      try {
        lm.drawImage(matte, -0.5 + jx, -0.5 + jy, lw + 1, lh + 1)
        mask = lm.getImageData(0, 0, lw, lh).data
      } catch {
        // No matte data available for this frame.
      }
    }
  }
  const hit = ring.find(e => e.key === key && e.scale === S && e.canvas.width === W && e.canvas.height === H &&
    unchanged(e.pixels, px) && unchanged(e.mask, mask, true))
  if (hit) return hit.canvas
  const known = new Uint8Array(n)
  const rgb = new Float32Array(n * 3)
  for (let p = 0; p < n; p += 1) {
    rgb[p * 3] = px[p * 4]
    rgb[p * 3 + 1] = px[p * 4 + 1]
    rgb[p * 3 + 2] = px[p * 4 + 2]
    known[p] = px[p * 4 + 3] > 200 ? 1 : 0
  }
  if (mask) {
    const ma = mask
    const person = new Uint8Array(n)
    for (let p = 0; p < n; p += 1) person[p] = ma[p * 4 + 3] > 30 ? 1 : 0
    for (let pass = 0; pass < 2; pass += 1) {
      const grow = person.slice()
      for (let y = 0; y < lh; y += 1)
        for (let x = 0; x < lw; x += 1) {
          const p = y * lw + x
          if (person[p]) continue
          if ((x > 0 && person[p - 1]) || (x < lw - 1 && person[p + 1]) || (y > 0 && person[p - lw]) || (y < lh - 1 && person[p + lw])) grow[p] = 1
        }
      person.set(grow)
    }
    for (let p = 0; p < n; p += 1) if (person[p]) known[p] = 0
  }
  const pal = o.palette.map(hexRgb).filter((c): c is RGB => !!c)
  if (!pal.length) pal.push([243, 184, 178])
  const wallRgb = hexRgb(o.wall)
  let out: HTMLCanvasElement | null = null
  let pixels = ring.reduce((sum, e) => sum + e.canvas.width * e.canvas.height, W * H)
  while (ring.length && (ring.length >= RING_N || pixels > MAX_CACHED_PIXELS)) {
    out = ring.shift()!.canvas
    pixels -= out.width * out.height
  }
  const canvas = canvasOf(W, H, out)
  const g = canvas.getContext('2d')
  if (!g) return null
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.globalAlpha = 1
  g.globalCompositeOperation = 'source-over'
  if (!inpaint(rgb, known, lw, lh)) {
    // 整张都是人（或没有原画）：只铺墙色
    const c = wallRgb ?? pal[0]
    g.fillStyle = `rgb(${c[0]},${c[1]},${c[2]})`
    g.fillRect(0, 0, W, H)
    if (W * H <= MAX_CACHED_PIXELS) ring.push({ key, canvas, pixels: px, mask, scale: S })
    return canvas
  }
  // 3. 逐像素定颜色（不聚类：同一个东西每张都落到同一个颜色上，定格之间不会整块变色）
  //    灰 / 白 / 黑这些不鲜艳的颜色按明暗分三档：亮 → 墙、中 → mid、暗 → dark；
  //    有颜色的推鲜艳一点再找调色板里最近的那个。
  const blur = boxBlur(boxBlur(rgb, lw, lh), lw, lh)
  const colors: RGB[] = [wallRgb ?? pal[0], hexRgb(o.mid) ?? [159, 211, 240], hexRgb(o.dark) ?? [38, 48, 92], ...pal]
  const baseIdx = 0
  const cn = colors.length
  const satIdx = pal.map((_, i) => i + 3).filter((i) => rgbHsl(colors[i])[1] > 0.3)
  const satPal = satIdx.map((i) => colors[i])
  const lHi = clamp(o.levels[0], 0.2, 0.95)
  const lLo = clamp(o.levels[1], 0.05, lHi - 0.05)
  const cm: Uint8Array = new Uint8Array(n)
  for (let p = 0; p < n; p += 1) {
    const c: RGB = [blur[p * 3], blur[p * 3 + 1], blur[p * 3 + 2]]
    const [, s, l] = rgbHsl(c)
    if (s < 0.2 || l > 0.9 || !satPal.length) cm[p] = l > lHi ? 0 : l > lLo ? 1 : 2
    else if (l < lLo * 0.8) cm[p] = 2
    else cm[p] = satIdx[nearest(vivid(c), satPal)]
  }
  let lab: Uint8Array = modeFilter(modeFilter(cm, lw, lh, cn), lw, lh, cn)
  dropSpecks(lab, lw, lh, cn, Math.max(6, Math.round(n * 0.004)))
  lab = modeFilter(lab, lw, lh, cn)
  // 5a. 平涂
  lowColor = canvasOf(lw, lh, lowColor)
  const lc = lowColor.getContext('2d')
  if (!lc) return null
  const img = lc.createImageData(lw, lh)
  for (let p = 0; p < n; p += 1) {
    const c = colors[lab[p]]
    img.data[p * 4] = c[0]
    img.data[p * 4 + 1] = c[1]
    img.data[p * 4 + 2] = c[2]
    img.data[p * 4 + 3] = 255
  }
  lc.putImageData(img, 0, 0)
  g.imageSmoothingEnabled = true
  g.imageSmoothingQuality = 'high'
  g.drawImage(lowColor, 0, 0, W, H)
  // 颜料纹理（按张平移）
  if (o.texture > 0.001) {
    const pat = g.createPattern(noiseTile(), 'repeat')
    if (pat) {
      g.save()
      g.globalCompositeOperation = 'multiply'
      g.globalAlpha = clamp(o.texture, 0, 1) * 2.2
      const sc = S / 700
      g.translate(-hash(o.seed * 3.1) * 256 * sc, -hash(o.seed * 4.7) * 256 * sc)
      g.scale(sc, sc)
      g.fillStyle = pat
      g.fillRect(0, 0, (W / sc) + 512, (H / sc) + 512)
      g.restore()
    }
  }
  // 5b. 描边：每种颜色（墙 / 底色除外）的轮廓
  const ink = hexRgb(o.ink) ?? [224, 48, 42]
  const ink2 = hexRgb(o.ink2) ?? [44, 95, 214]
  const sx = W / lw
  const sy = H / lh
  const A = S * 0.0045 * o.wobble
  const fq = 1 / (S * 0.055)
  const ph = [hash(o.seed * 5.3) * 6.28, hash(o.seed * 6.1) * 6.28, hash(o.seed * 7.9) * 6.28]
  const warp = (x: number, y: number): [number, number] => {
    const X = (x + 0.5) * sx
    const Y = (y + 0.5) * sy
    return [X + A * Math.sin(Y * fq + ph[0]) + A * 0.5 * Math.sin(X * fq * 1.9 + ph[1]), Y + A * Math.sin(X * fq * 1.3 + ph[2])]
  }
  const field = new Float32Array(n)
  const tmp = new Float32Array(n)
  const segs: Seg[] = []
  const present = new Set<number>()
  for (let p = 0; p < n; p += 1) present.add(lab[p])
  g.lineCap = 'round'
  g.lineJoin = 'round'
  for (const c of present) {
    if (c === baseIdx) continue
    for (let p = 0; p < n; p += 1) tmp[p] = lab[p] === c ? 1 : 0
    // 3×3 平均让轮廓圆一点
    for (let y = 0; y < lh; y += 1)
      for (let x = 0; x < lw; x += 1) {
        let s = 0
        for (let dy = -1; dy <= 1; dy += 1) {
          const yy = clamp(y + dy, 0, lh - 1)
          for (let dx = -1; dx <= 1; dx += 1) s += tmp[yy * lw + clamp(x + dx, 0, lw - 1)]
        }
        field[y * lw + x] = s / 9
      }
    segs.length = 0
    contours(field, lw, lh, 0.5, segs)
    if (!segs.length) continue
    const col = inkFor(colors[c], ink, ink2)
    g.strokeStyle = `rgb(${col[0]},${col[1]},${col[2]})`
    // 三档粗细（笔刷轻重），按位置分档
    for (let band = 0; band < 3; band += 1) {
      g.lineWidth = S * o.line * (0.8 + band * 0.25)
      g.beginPath()
      for (const [x0, y0, x1, y1] of segs) {
        const b = Math.floor(hash(Math.floor(x0 / 3) * 13.7 + Math.floor(y0 / 3) * 7.1 + o.seed * 0.37) * 3)
        if (b !== band) continue
        const [X0, Y0] = warp(x0, y0)
        const [X1, Y1] = warp(x1, y1)
        g.moveTo(X0, Y0)
        g.lineTo(X1, Y1)
      }
      g.stroke()
    }
  }
  // 5c. 墙上的线稿：亮处（都涂成墙色了）里明暗分界画细一点的线（镜框、墙板、灯 = 墙上的涂鸦线条），只画落在墙色里的那几段
  if (o.lineArt > 0.001) {
    for (let p = 0; p < n; p += 1) field[p] = (0.299 * blur[p * 3] + 0.587 * blur[p * 3 + 1] + 0.114 * blur[p * 3 + 2]) / 255
    const lHi = clamp(o.levels[0], 0.2, 0.95)
    const col = hexRgb(o.ink) ?? [224, 48, 42]
    g.strokeStyle = `rgb(${col[0]},${col[1]},${col[2]})`
    g.lineWidth = S * o.line * 0.6 * clamp(o.lineArt, 0, 2)
    g.beginPath()
    for (const iso of [lHi + (1 - lHi) * 0.35, lHi + (1 - lHi) * 0.7]) {
      segs.length = 0
      contours(field, lw, lh, iso, segs)
      for (const [x0, y0, x1, y1] of segs) {
        const cx = clamp(Math.round((x0 + x1) / 2), 0, lw - 1)
        const cy = clamp(Math.round((y0 + y1) / 2), 0, lh - 1)
        if (lab[cy * lw + cx] !== baseIdx) continue
        const [X0, Y0] = warp(x0, y0)
        const [X1, Y1] = warp(x1, y1)
        g.moveTo(X0, Y0)
        g.lineTo(X1, Y1)
      }
    }
    g.stroke()
  }
  if (W * H <= MAX_CACHED_PIXELS) ring.push({ key, canvas, pixels: px, mask, scale: S })
  return canvas
}
