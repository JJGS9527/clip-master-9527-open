import {
  brightestAt,
  extractHighlights,
  glowSizePx,
  paintGlow,
  radialSmear
} from './glowCore'
import { boolParam, numParam, strParam, type MotionValues } from './motionParams'
import { previewLog } from './previewLog'

type FxItem = { id: string; params?: MotionValues }
type Box = { x: number; y: number; w: number; h: number }

export const MORE_PIXEL_IDS = [
  'fx-kaleido',
  'fx-tile',
  'fx-fisheye',
  'fx-swirl',
  'fx-ripple',
  'fx-bulge',
  'fx-pinch',
  'fx-glitch',
  'fx-vhs',
  'fx-crt',
  'fx-sketch',
  'fx-cartoon',
  'fx-thermal',
  'fx-infrared',
  'fx-spotlight',
  'fx-halftone',
  'fx-neon',
  'fx-tilt',
  'fx-frost',
  'fx-prism',
  'fx-oldfilm',
  'fx-lightleak',
  'fx-comic',
  'fx-polar',
  'fx-temperature',
  'fx-gamma',
  'fx-highlights',
  'fx-lift',
  'fx-clarity',
  'fx-fade',
  'fx-cinematic',
  'fx-cyberpunk',
  'fx-lomo',
  'fx-xray',
  'fx-underwater',
  'fx-oilpaint',
  'fx-crystallize',
  'fx-motionblur',
  'fx-radialblur',
  'fx-zoomblur',
  'fx-quadmirror',
  'fx-tunnel',
  'fx-slice',
  'fx-led',
  'fx-gameboy',
  'fx-tritone',
  'fx-channelswap',
  'fx-dehaze',
  'fx-splittone',
  'fx-crossprocess',
  'fx-moonlight',
  'fx-sunset',
  'fx-pastel',
  'fx-metallic',
  'fx-ice',
  'fx-matrix',
  'fx-noir',
  'fx-isolate',
  'fx-equalize',
  'fx-barrel',
  'fx-pincushion',
  'fx-echo',
  'fx-hologram',
  'fx-fog',
  'fx-popart',
  'fx-blueprint',
  'fx-radialchroma',
  'fx-watercolor',
  'fx-hexcell',
  'fx-security'
] as const

/**
 * more 类里**不是逐像素**的效果。
 *
 * 用途只有一个：让 `effectUsesDestStage` 把它们挡在 WebGL 快路径之外
 * （GL 只做逐像素那一段，合成语义类效果走 GL 会静默丢掉混合模式）。
 *
 * 注意它的名字里虽然写着 DEST，但实际分布在三个阶段：
 * - 主画面**之上**（`applyMoreOver`）：bloom / dream / anamorphic / godrays
 * - 整帧叠加层（`applyMoreOverlay`）：frame / filmborder / binocular
 * - 主画面**之下**（`applyMoreDest`）：目前没有
 * 所以别把这个清单当成「在 dest 阶段绘制」来读。
 */
export const MORE_DEST_IDS = ['fx-bloom', 'fx-dream', 'fx-anamorphic', 'fx-frame', 'fx-filmborder', 'fx-binocular', 'fx-godrays'] as const

/**
 * 粉彩的默认强度。
 *
 * 放在这里导出、由 `effects.ts` 的参数表引用，是为了让「UI 上显示的默认值」和
 * 「`numParam` 取不到参数时的回退值」永远是同一个数。
 * 两处各写一遍的话，工程里 `params: {}`（用默认值）的片段会出现
 * 面板显示一个值、实际渲染用另一个值，这种偏差极难发现。
 *
 * 从 0.5 降到 0.32：配合新的亮度加权算法，这个强度下奶油感仍在，
 * 而中高调的位移幅度回到可接受范围（128 → 134.5）。
 */
export const PASTEL_DEFAULT_AMOUNT = 0.32

function valuesOf(item: FxItem): MotionValues {
  return item.params ?? {}
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function sample(src: Uint8ClampedArray, width: number, height: number, x: number, y: number, dest: Uint8ClampedArray, i: number): void {
  const sx = clamp(Math.round(x), 0, width - 1)
  const sy = clamp(Math.round(y), 0, height - 1)
  const j = (sy * width + sx) * 4
  dest[i] = src[j]
  dest[i + 1] = src[j + 1]
  dest[i + 2] = src[j + 2]
  dest[i + 3] = src[j + 3]
}

function remap(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  map: (x: number, y: number) => [number, number]
): void {
  const src = new Uint8ClampedArray(data)
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4
      const [sx, sy] = map(x, y)
      sample(src, width, height, sx, sy, data, i)
    }
  }
}

/**
 * 2026-11-28 参数补全：下面每一款都把算法里原来写死的数开成了 x_ 开头的参数
 * （参数表在 fxFilterExtras.ts 的 FILTER_EXTRA_PARAMS）。
 * 规矩：取不到参数时的回退值 = 原来写死的那个数，默认值时走的是原来那一句，画面不变；
 * 改过任何一个 x_ 参数时 effectNeedsCanvas 会让这一款退出 GL、走这里的 CPU 实现。
 */
function nx(item: FxItem, key: string, fallback: number): number {
  return numParam(valuesOf(item), key, fallback)
}
function sv(item: FxItem, key: string, fallback: string): string {
  return strParam(valuesOf(item), key, fallback) || fallback
}
function bx(item: FxItem, key: string, fallback: boolean): boolean {
  return boolParam(valuesOf(item), key, fallback)
}
/** 0..1 → 渐变色（stops 均匀分布） */
function ramp(stops: Array<[number, number, number]>, t: number): [number, number, number] {
  const x = clamp(t, 0, 1) * (stops.length - 1)
  const k = Math.min(stops.length - 2, Math.floor(x))
  const u = x - k
  const a = stops[k]
  const b = stops[k + 1]
  return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u]
}
/** 可复现的 0..1 哈希 */
function hash01(n: number): number {
  let h = Math.imul(n | 0, 2654435761) ^ 0x5bd1e995
  h = Math.imul(h ^ (h >>> 15), 2246822519)
  return ((h ^ (h >>> 13)) >>> 0) / 4294967295
}

function applyKaleido(data: Uint8ClampedArray, width: number, height: number, item: FxItem): void {
  const values = valuesOf(item)
  const segments = Math.max(2, Math.round(numParam(values, 'segments', 6)))
  const offset = (numParam(values, 'rotate', 0) * Math.PI) / 180
  const zoom = Math.max(0.1, nx(item, 'x_zoom', 1))
  const sector = Math.PI / segments
  const cx = width * 0.5
  const cy = height * 0.5
  remap(data, width, height, (x, y) => {
    const dx = x - cx
    const dy = y - cy
    const r = Math.hypot(dx, dy) / zoom
    let a = Math.atan2(dy, dx) - offset
    const wrap = sector * 2
    a = ((a % wrap) + wrap) % wrap
    a = a > sector ? wrap - a : a
    a += offset
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]
  })
}

function applyTile(data: Uint8ClampedArray, width: number, height: number, item: FxItem): void {
  const tiles = Math.max(1, numParam(valuesOf(item), 'tiles', 3))
  const mirror = bx(item, 'x_mirror', false)
  const brick = nx(item, 'x_brick', 0)
  if (!mirror && !brick) {
    remap(data, width, height, (x, y) => [((x * tiles) % width + width) % width, ((y * tiles) % height + height) % height])
    return
  }
  remap(data, width, height, (x, y) => {
    const fy = (y * tiles) / height
    const row = Math.floor(fy)
    const fx = (x * tiles) / width + (row % 2 ? brick : 0)
    const col = Math.floor(fx)
    let u = fx - col
    let v = fy - row
    if (mirror) {
      if (col % 2) u = 1 - u
      if (row % 2) v = 1 - v
    }
    return [u * (width - 1), v * (height - 1)]
  })
}

function applyFisheye(data: Uint8ClampedArray, width: number, height: number, item: FxItem): void {
  const amount = numParam(valuesOf(item), 'amount', 0.45)
  const reach = Math.max(0.05, nx(item, 'x_radius', 1))
  const cx = width * 0.5
  const cy = height * 0.5
  const maxR = Math.hypot(cx, cy) * reach
  remap(data, width, height, (x, y) => {
    const dx = x - cx
    const dy = y - cy
    const r = Math.hypot(dx, dy) / maxR
    const k = 1 + amount * (r * r)
    return [cx + dx * k, cy + dy * k]
  })
}

function applySwirl(data: Uint8ClampedArray, width: number, height: number, item: FxItem): void {
  const amount = numParam(valuesOf(item), 'amount', 1.2)
  const reach = Math.max(0.05, nx(item, 'x_radius', 1))
  const fall = Math.max(0.1, nx(item, 'x_falloff', 2))
  const cx = width * 0.5
  const cy = height * 0.5
  const maxR = Math.hypot(cx, cy) * reach
  remap(data, width, height, (x, y) => {
    const dx = x - cx
    const dy = y - cy
    const r = Math.hypot(dx, dy)
    const t = 1 - clamp(r / maxR, 0, 1)
    const a = Math.atan2(dy, dx) + amount * (fall === 2 ? t * t : t ** fall)
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]
  })
}

function applyRipple(data: Uint8ClampedArray, width: number, height: number, item: FxItem): void {
  const values = valuesOf(item)
  const amp = numParam(values, 'amount', 8)
  const freq = numParam(values, 'freq', 10)
  const decay = nx(item, 'x_decay', 0)
  const phase = (nx(item, 'x_phase', 0) * Math.PI) / 180
  const cx = width * 0.5
  const cy = height * 0.5
  const maxR = Math.hypot(cx, cy)
  remap(data, width, height, (x, y) => {
    const dx = x - cx
    const dy = y - cy
    const r = Math.hypot(dx, dy)
    const fade = decay ? Math.max(0, 1 - (decay * r) / maxR) : 1
    const shift = Math.sin(r / Math.max(1, freq) * Math.PI * 2 + phase) * amp * fade
    const a = Math.atan2(dy, dx)
    return [cx + Math.cos(a) * (r + shift), cy + Math.sin(a) * (r + shift)]
  })
}

function applyRadiusWarp(data: Uint8ClampedArray, width: number, height: number, item: FxItem, invert: boolean): void {
  const amount = numParam(valuesOf(item), 'amount', 0.45)
  const reach = Math.max(0.05, nx(item, 'x_radius', 1))
  const fall = Math.max(0.1, nx(item, 'x_falloff', 1))
  const cx = width * 0.5
  const cy = height * 0.5
  const maxR = Math.hypot(cx, cy) * reach
  remap(data, width, height, (x, y) => {
    const dx = x - cx
    const dy = y - cy
    const r = Math.hypot(dx, dy)
    const t0 = 1 - clamp(r / maxR, 0, 1)
    const t = fall === 1 ? t0 : t0 ** fall
    const k = invert ? 1 - amount * t : 1 + amount * t
    return [cx + dx * k, cy + dy * k]
  })
}

function applyGlitch(data: Uint8ClampedArray, width: number, height: number, item: FxItem): void {
  const amount = numParam(valuesOf(item), 'amount', 0.35)
  const bands = Math.max(0, nx(item, 'x_bands', 1))
  const bandH = Math.max(0, nx(item, 'x_bandH', 8))
  const shiftK = nx(item, 'x_shift', 1)
  const channel = sv(item, 'x_channel', 'random')
  const src = new Uint8ClampedArray(data)
  const slices = Math.max(4, Math.round(height * 0.08 * (0.4 + amount) * bands))
  for (let s = 0; s < slices; s += 1) {
    const y0 = Math.floor(Math.random() * height)
    const h = Math.max(1, Math.floor(2 + Math.random() * bandH))
    const shift = Math.round((Math.random() - 0.5) * width * amount * 0.35 * shiftK)
    const pick = Math.floor(Math.random() * 3)
    const chans = channel === 'all' ? [0, 1, 2] : channel === 'r' ? [0] : channel === 'g' ? [1] : channel === 'b' ? [2] : [pick]
    for (let y = y0; y < Math.min(height, y0 + h); y += 1) {
      for (let x = 0; x < width; x += 1) {
        const i = (y * width + x) * 4
        const sx0 = clamp(x + shift, 0, width - 1)
        const j = (y * width + sx0) * 4
        for (const c of chans) data[i + c] = src[j + c]
      }
    }
  }
}

function applyVhs(data: Uint8ClampedArray, width: number, height: number, item: FxItem): void {
  const amount = numParam(valuesOf(item), 'amount', 0.55)
  const tear = nx(item, 'x_glitch', 1)
  const gap = Math.max(2, Math.round(nx(item, 'x_lines', 3)))
  const jitterK = nx(item, 'x_jitter', 1)
  const tint = bx(item, 'x_tint', true)
  if (tear > 0) applyGlitch(data, width, height, { id: item.id, params: { amount: amount * 0.35 * tear } })
  for (let y = 0; y < height; y += 1) {
    const line = y % gap === 0 ? 1 - amount * 0.25 : 1
    const jitter = Math.round(Math.sin(y * 0.35) * amount * 3 * jitterK)
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4
      const sx0 = clamp(x + jitter, 0, width - 1)
      const j = (y * width + sx0) * 4
      data[i] = data[j] * line
      data[i + 1] = data[j + 1] * line * (tint ? 0.92 : 1)
      data[i + 2] = data[j + 2] * line * (tint ? 1.05 : 1)
    }
  }
}

function applyCrt(data: Uint8ClampedArray, width: number, height: number, item: FxItem): void {
  const amount = numParam(valuesOf(item), 'amount', 0.65)
  const curve = nx(item, 'x_curve', 1)
  const scanK = nx(item, 'x_scan', 1)
  const vigK = nx(item, 'x_vig', 1)
  const gap = Math.max(2, Math.round(nx(item, 'x_lineGap', 2)))
  const cx = width * 0.5
  const cy = height * 0.5
  const src = new Uint8ClampedArray(data)
  for (let y = 0; y < height; y += 1) {
    const scan = y % gap === 0 ? 1 : 1 - amount * 0.28 * scanK
    for (let x = 0; x < width; x += 1) {
      const dx = (x - cx) / cx
      const dy = (y - cy) / cy
      const r2 = dx * dx + dy * dy
      const k = 1 + amount * 0.12 * curve * r2
      const sx0 = clamp(cx + (x - cx) * k, 0, width - 1)
      const sy0 = clamp(cy + (y - cy) * k, 0, height - 1)
      const i = (y * width + x) * 4
      const j = (Math.round(sy0) * width + Math.round(sx0)) * 4
      const vig = 1 - clamp(r2 * amount * 0.55 * vigK, 0, 0.7)
      data[i] = src[j] * scan * vig
      data[i + 1] = src[j + 1] * scan * vig
      data[i + 2] = src[j + 2] * scan * vig
    }
  }
}

function applySketch(data: Uint8ClampedArray, width: number, height: number, item: FxItem): void {
  const amount = numParam(valuesOf(item), 'amount', 0.85)
  const inkHex = sv(item, 'x_ink', '#000000')
  const paperHex = sv(item, 'x_paper', '#ffffff')
  const keep = bx(item, 'x_keep', false)
  const src = new Uint8ClampedArray(data)
  for (let i = 0; i < data.length; i += 4) {
    const luma = 0.2126 * src[i] + 0.7152 * src[i + 1] + 0.0722 * src[i + 2]
    data[i] = luma
    data[i + 1] = luma
    data[i + 2] = luma
  }
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const i = (y * width + x) * 4
      const gx = data[i + 4] - data[i - 4]
      const gy = data[i + width * 4] - data[i - width * 4]
      const edge = clamp(255 - Math.hypot(gx, gy) * amount * 1.8, 0, 255)
      data[i] = edge
      data[i + 1] = edge
      data[i + 2] = edge
    }
  }
  if (!keep && inkHex.toLowerCase() === '#000000' && paperHex.toLowerCase() === '#ffffff') return
  const ink = hexRgb(inkHex, [0, 0, 0])
  const paper = hexRgb(paperHex, [255, 255, 255])
  for (let i = 0; i < data.length; i += 4) {
    const e = data[i] / 255
    for (let c = 0; c < 3; c += 1) {
      const base = keep ? src[i + c] : ink[c]
      data[i + c] = base + (paper[c] - base) * e
    }
  }
}

function applyCartoon(data: Uint8ClampedArray, width: number, height: number, item: FxItem): void {
  const levels = Math.max(2, Math.round(numParam(valuesOf(item), 'levels', 5)))
  const edgeAt = nx(item, 'x_edge', 48)
  const keepEdge = 1 - clamp(nx(item, 'x_edgeDark', 0.75), 0, 1)
  const step = 255 / (levels - 1)
  const src = new Uint8ClampedArray(data)
  for (let i = 0; i < data.length; i += 4) {
    data[i] = Math.round(data[i] / step) * step
    data[i + 1] = Math.round(data[i + 1] / step) * step
    data[i + 2] = Math.round(data[i + 2] / step) * step
  }
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const i = (y * width + x) * 4
      const mag = Math.hypot(src[i + 4] - src[i - 4], src[i + width * 4] - src[i - width * 4])
      if (mag > edgeAt) {
        data[i] *= keepEdge
        data[i + 1] *= keepEdge
        data[i + 2] *= keepEdge
      }
    }
  }
}

const THERMAL_RAMPS: Record<string, Array<[number, number, number]>> = {
  iron: [[0, 0, 0], [80, 0, 120], [200, 20, 60], [255, 120, 0], [255, 230, 80], [255, 255, 255]],
  rainbow: [[0, 0, 160], [0, 160, 255], [0, 220, 80], [255, 230, 0], [255, 40, 0]],
  night: [[0, 8, 0], [30, 140, 30], [170, 255, 150]]
}

function applyThermal(data: Uint8ClampedArray, _w: number, _h: number, item: FxItem): void {
  const amount = numParam(valuesOf(item), 'amount', 1)
  const palette = sv(item, 'x_palette', 'classic')
  const invert = bx(item, 'x_invert', false)
  const stops = THERMAL_RAMPS[palette]
  for (let i = 0; i < data.length; i += 4) {
    const t0 = (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255
    const t = invert ? 1 - t0 : t0
    let r: number
    let g: number
    let b: number
    if (stops) [r, g, b] = ramp(stops, t)
    else {
      r = t < 0.5 ? t * 2 * 255 : 255
      g = t < 0.5 ? 0 : (t - 0.5) * 2 * 255
      b = (1 - t) * 180
    }
    data[i] = data[i] + (r - data[i]) * amount
    data[i + 1] = data[i + 1] + (g - data[i + 1]) * amount
    data[i + 2] = data[i + 2] + (b - data[i + 2]) * amount
  }
}

function applyInfrared(data: Uint8ClampedArray, _w: number, _h: number, item: FxItem): void {
  const amount = numParam(valuesOf(item), 'amount', 1)
  const mono = bx(item, 'x_mono', false)
  const glow = nx(item, 'x_glow', 0)
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i]
    const g = data[i + 1]
    const b = data[i + 2]
    const lit = glow ? lumaOf(r, g, b) : 0
    if (mono) {
      const v = clamp(g * 1.3 + r * 0.1 - b * 0.2, 0, 255)
      data[i] = r + (v - r) * amount
      data[i + 1] = g + (v - g) * amount
      data[i + 2] = b + (v - b) * amount
    } else {
      data[i] = r + (g - r) * amount
      data[i + 1] = g + (b * 0.2 - g) * amount
      data[i + 2] = b + (r * 0.15 - b) * amount
    }
    if (glow) {
      // 按原画面亮度：原来亮的地方（红外里植被 / 天空）泛白发光
      const k = glow * clamp((lit - 100) / 155, 0, 1)
      data[i] += (255 - data[i]) * k
      data[i + 1] += (255 - data[i + 1]) * k
      data[i + 2] += (255 - data[i + 2]) * k
    }
  }
}

function applySpotlight(data: Uint8ClampedArray, width: number, height: number, item: FxItem): void {
  const values = valuesOf(item)
  const radius = numParam(values, 'radius', 0.45)
  const amount = numParam(values, 'amount', 0.75)
  const cx = numParam(values, 'cx', 0.5) * width
  const cy = numParam(values, 'cy', 0.5) * height
  const floor = clamp(nx(item, 'x_floor', 0.08), 0, 1)
  const aspect = Math.max(0.1, nx(item, 'x_aspect', 1))
  const [lr, lg, lb] = hexRgb(sv(item, 'x_color', '#ffffff'), [255, 255, 255]).map((c) => c / 255)
  const maxR = Math.hypot(width, height) * radius
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4
      const d = Math.hypot((x - cx) / aspect, y - cy) / Math.max(1, maxR)
      const light = clamp(1 - d * d * amount, floor, 1)
      data[i] *= light * (1 + (lr - 1) * light)
      data[i + 1] *= light * (1 + (lg - 1) * light)
      data[i + 2] *= light * (1 + (lb - 1) * light)
    }
  }
}

function applyHalftone(data: Uint8ClampedArray, width: number, height: number, item: FxItem): void {
  const size = Math.max(3, Math.round(numParam(valuesOf(item), 'size', 6)))
  const paperHex = sv(item, 'x_paper', '#ffffff')
  const mono = bx(item, 'x_mono', false)
  const dotK = Math.max(0.1, nx(item, 'x_dotScale', 1))
  const src = new Uint8ClampedArray(data)
  if (paperHex.toLowerCase() === '#ffffff') data.fill(255)
  else {
    const [pr, pg, pb] = hexRgb(paperHex, [255, 255, 255])
    for (let i = 0; i < data.length; i += 4) {
      data[i] = pr
      data[i + 1] = pg
      data[i + 2] = pb
    }
  }
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4
      data[i + 3] = src[i + 3]
    }
  }
  for (let cy = size / 2; cy < height; cy += size) {
    for (let cx = size / 2; cx < width; cx += size) {
      const i = (Math.floor(cy) * width + Math.floor(cx)) * 4
      const luma = (0.2126 * src[i] + 0.7152 * src[i + 1] + 0.0722 * src[i + 2]) / 255
      const rad = (1 - luma) * (size * 0.48) * dotK
      const r0 = mono ? 0 : src[i]
      const g0 = mono ? 0 : src[i + 1]
      const b0 = mono ? 0 : src[i + 2]
      for (let y = Math.floor(cy - rad); y <= cy + rad; y += 1) {
        for (let x = Math.floor(cx - rad); x <= cx + rad; x += 1) {
          if (x < 0 || y < 0 || x >= width || y >= height) continue
          if (Math.hypot(x - cx, y - cy) > rad) continue
          const j = (y * width + x) * 4
          data[j] = r0 * 0.2
          data[j + 1] = g0 * 0.2
          data[j + 2] = b0 * 0.2
        }
      }
    }
  }
}

const NEON_HUES: Record<string, [number, number, number]> = {
  violet: [1.4, 1, 1.6],
  cyan: [0.3, 1.4, 1.6],
  pink: [1.7, 0.5, 1.2],
  green: [0.4, 1.7, 0.5],
  gold: [1.7, 1.2, 0.3]
}

function applyNeon(data: Uint8ClampedArray, width: number, height: number, item: FxItem): void {
  const amount = numParam(valuesOf(item), 'amount', 0.8)
  const [wr, wg, wb] = NEON_HUES[sv(item, 'x_hue', 'violet')] ?? NEON_HUES.violet
  const bg = nx(item, 'x_bg', 1)
  const src = new Uint8ClampedArray(data)
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const i = (y * width + x) * 4
      const mag = Math.hypot(src[i + 4] - src[i - 4], src[i + width * 4] - src[i - width * 4]) * amount
      data[i] = clamp(src[i] * 0.15 * bg + mag * wr, 0, 255)
      data[i + 1] = clamp(src[i + 1] * 0.25 * bg + mag * wg, 0, 255)
      data[i + 2] = clamp(src[i + 2] * 0.55 * bg + mag * wb, 0, 255)
    }
  }
}

function applyTilt(data: Uint8ClampedArray, width: number, height: number, item: FxItem): void {
  const values = valuesOf(item)
  const band = numParam(values, 'band', 0.18)
  const amount = numParam(values, 'amount', 0.7)
  const pos = numParam(values, 'cy', 0.5)
  const vertical = sv(item, 'x_dir', 'h') === 'v'
  const maxBlur = nx(item, 'x_maxBlur', 8)
  const src = new Uint8ClampedArray(data)
  const along = vertical ? width : height
  const centre = pos * along
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const p = vertical ? x : y
      const dist = Math.abs(p - centre) / along - band
      const radius = Math.round(clamp(dist, 0, 1) * amount * maxBlur)
      if (radius <= 0) continue
      const i = (y * width + x) * 4
      let r = 0
      let g = 0
      let b = 0
      let n = 0
      for (let k = -radius; k <= radius; k += 1) {
        const j = vertical ? (y * width + clamp(x + k, 0, width - 1)) * 4 : (clamp(y + k, 0, height - 1) * width + x) * 4
        r += src[j]
        g += src[j + 1]
        b += src[j + 2]
        n += 1
      }
      data[i] = r / n
      data[i + 1] = g / n
      data[i + 2] = b / n
    }
  }
}

function applyFrost(data: Uint8ClampedArray, width: number, height: number, item: FxItem): void {
  const amount = numParam(valuesOf(item), 'amount', 0.45)
  const white = nx(item, 'x_white', 1)
  const spread = nx(item, 'x_spread', 1)
  const src = new Uint8ClampedArray(data)
  const radius = Math.max(1, Math.round(amount * 6 * spread))
  const mul = white === 1 ? [0.85, 0.9, 0.95] : [1 - 0.15 * white, 1 - 0.1 * white, 1 - 0.05 * white]
  const add = white === 1 ? [40, 30, 35] : [40 * white, 30 * white, 35 * white]
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4
      const jx = clamp(x + (Math.random() - 0.5) * radius * 2, 0, width - 1)
      const jy = clamp(y + (Math.random() - 0.5) * radius * 2, 0, height - 1)
      const j = (Math.round(jy) * width + Math.round(jx)) * 4
      data[i] = src[j] * mul[0] + add[0]
      data[i + 1] = src[j + 1] * mul[1] + add[1]
      data[i + 2] = src[j + 2] * mul[2] + add[2]
    }
  }
}

function applyPrism(data: Uint8ClampedArray, width: number, height: number, item: FxItem): void {
  const offset = Math.round(numParam(valuesOf(item), 'offset', 6))
  const angle = nx(item, 'x_angle', 0)
  const src = new Uint8ClampedArray(data)
  const c = Math.cos((angle * Math.PI) / 180)
  const s = Math.sin((angle * Math.PI) / 180)
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4
      if (!angle) {
        const xl = clamp(x - offset, 0, width - 1)
        const xr = clamp(x + offset, 0, width - 1)
        const ym = clamp(y + Math.round(offset * 0.4), 0, height - 1)
        data[i] = src[(y * width + xl) * 4]
        data[i + 1] = src[(ym * width + x) * 4 + 1]
        data[i + 2] = src[(y * width + xr) * 4 + 2]
        continue
      }
      const at = (px: number, py: number): number =>
        (clamp(Math.round(py), 0, height - 1) * width + clamp(Math.round(px), 0, width - 1)) * 4
      data[i] = src[at(x - c * offset, y - s * offset)]
      data[i + 1] = src[at(x - s * offset * 0.4, y + c * offset * 0.4) + 1]
      data[i + 2] = src[at(x + c * offset, y + s * offset) + 2]
    }
  }
}

function applyOldFilm(data: Uint8ClampedArray, width: number, height: number, item: FxItem): void {
  const amount = numParam(valuesOf(item), 'amount', 0.7)
  const noiseK = nx(item, 'x_noise', 1)
  const scratch = nx(item, 'x_scratch', 0.35)
  const vigK = nx(item, 'x_vig', 1)
  const sepia = bx(item, 'x_sepia', true)
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i]
    const g = data[i + 1]
    const b = data[i + 2]
    const sepiaR = sepia ? Math.min(255, r * 0.393 + g * 0.769 + b * 0.189) : r
    const sepiaG = sepia ? Math.min(255, r * 0.349 + g * 0.686 + b * 0.168) : g
    const sepiaB = sepia ? Math.min(255, r * 0.272 + g * 0.534 + b * 0.131) : b
    const n = (Math.random() - 0.5) * 40 * amount * noiseK
    data[i] = clamp(sepiaR + n, 0, 255)
    data[i + 1] = clamp(sepiaG + n, 0, 255)
    data[i + 2] = clamp(sepiaB + n, 0, 255)
  }
  if (Math.random() < scratch * amount) {
    const x = Math.floor(Math.random() * width)
    for (let y = 0; y < height; y += 1) {
      const i = (y * width + x) * 4
      data[i] = data[i + 1] = data[i + 2] = 220
    }
  }
  const cx = width / 2
  const cy = height / 2
  const maxR = Math.hypot(cx, cy)
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4
      const vig = 1 - clamp((Math.hypot(x - cx, y - cy) / maxR - 0.45) * amount * vigK, 0, 0.65)
      data[i] *= vig
      data[i + 1] *= vig
      data[i + 2] *= vig
    }
  }
}

function applyLightLeak(data: Uint8ClampedArray, width: number, height: number, item: FxItem): void {
  const amount = numParam(valuesOf(item), 'amount', 0.45)
  const side = strParam(valuesOf(item), 'side', 'right')
  const [lr, lg, lb] = hexRgb(sv(item, 'x_color', '#dc7828'), [220, 120, 40])
  const spread = Math.max(0.05, nx(item, 'x_spread', 1))
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4
      const u = side === 'left' ? 1 - x / width : side === 'top' ? 1 - y / height : x / width
      const t = clamp(spread === 1 ? u * 1.4 - 0.4 : 1 - ((1 - u) * 1.4) / spread, 0, 1) * amount
      data[i] = clamp(data[i] + lr * t, 0, 255)
      data[i + 1] = clamp(data[i + 1] + lg * t, 0, 255)
      data[i + 2] = clamp(data[i + 2] + lb * t, 0, 255)
    }
  }
}

function applyComic(data: Uint8ClampedArray, width: number, height: number, item: FxItem): void {
  const values = valuesOf(item)
  applyCartoon(data, width, height, {
    id: item.id,
    params: { levels: numParam(values, 'levels', 4), x_edge: nx(item, 'x_edge', 48), x_edgeDark: nx(item, 'x_edgeDark', 0.75) }
  })
  const gap = Math.max(2, Math.round(nx(item, 'x_dotGap', 3)))
  const warm = nx(item, 'x_dotWarm', 18)
  const warmG = warm === 18 ? 8 : (warm * 8) / 18
  for (let y = 0; y < height; y += gap) {
    for (let x = 0; x < width; x += gap) {
      const i = (y * width + x) * 4
      data[i] = Math.min(255, data[i] + warm)
      data[i + 1] = Math.min(255, data[i + 1] + warmG)
    }
  }
}

function applyPolar(data: Uint8ClampedArray, width: number, height: number, item: FxItem): void {
  const amount = numParam(valuesOf(item), 'amount', 1)
  const rot = (nx(item, 'x_rotate', 0) * Math.PI) / 180
  const inside = bx(item, 'x_invert', false)
  const cx = width * 0.5
  const cy = height * 0.5
  const maxR = Math.min(cx, cy)
  remap(data, width, height, (x, y) => {
    const u = x / width
    const v = y / height
    const a = (u - 0.5) * Math.PI * 2 + rot
    const r = (inside ? 1 - v : v) * maxR
    const px = cx + Math.cos(a) * r
    const py = cy + Math.sin(a) * r
    return [x + (px - x) * amount, y + (py - y) * amount]
  })
}

function lumaOf(r: number, g: number, b: number): number {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function applyTemperature(data: Uint8ClampedArray, item: FxItem): void {
  const t = numParam(valuesOf(item), 'amount', 0.35)
  const tint = nx(item, 'x_tint', 0)
  for (let i = 0; i < data.length; i += 4) {
    data[i] = clamp(data[i] + t * 48, 0, 255)
    data[i + 2] = clamp(data[i + 2] - t * 48, 0, 255)
    if (tint) {
      data[i + 1] = clamp(data[i + 1] + tint * 40, 0, 255)
      data[i] = clamp(data[i] - tint * 12, 0, 255)
      data[i + 2] = clamp(data[i + 2] - tint * 12, 0, 255)
    }
  }
}

function applyGamma(data: Uint8ClampedArray, item: FxItem): void {
  const g = Math.max(0.2, numParam(valuesOf(item), 'amount', 0.7))
  const channel = sv(item, 'x_channel', 'rgb')
  const lut = new Float64Array(256)
  for (let v = 0; v < 256; v += 1) lut[v] = 255 * (v / 255) ** g
  const on = [channel === 'rgb' || channel === 'r', channel === 'rgb' || channel === 'g', channel === 'rgb' || channel === 'b']
  for (let i = 0; i < data.length; i += 4) {
    if (on[0]) data[i] = lut[data[i]]
    if (on[1]) data[i + 1] = lut[data[i + 1]]
    if (on[2]) data[i + 2] = lut[data[i + 2]]
  }
}

function applyHighlights(data: Uint8ClampedArray, item: FxItem): void {
  const amount = numParam(valuesOf(item), 'amount', -0.25)
  const pivot = clamp(nx(item, 'x_pivot', 0.55), 0, 0.95)
  const span = pivot === 0.55 ? 0.45 : 1 - pivot
  for (let i = 0; i < data.length; i += 4) {
    const t = clamp((lumaOf(data[i], data[i + 1], data[i + 2]) / 255 - pivot) / span, 0, 1)
    const m = 1 + amount * t
    data[i] = clamp(data[i] * m, 0, 255)
    data[i + 1] = clamp(data[i + 1] * m, 0, 255)
    data[i + 2] = clamp(data[i + 2] * m, 0, 255)
  }
}

function applyLift(data: Uint8ClampedArray, item: FxItem): void {
  const amount = numParam(valuesOf(item), 'amount', 0.25)
  const pivot = Math.max(0.05, nx(item, 'x_pivot', 0.5))
  const [cr, cg, cb] = hexRgb(sv(item, 'x_color', '#ffffff'), [255, 255, 255]).map((c) => c / 255)
  for (let i = 0; i < data.length; i += 4) {
    const t = clamp(1 - lumaOf(data[i], data[i + 1], data[i + 2]) / 255 / pivot, 0, 1)
    data[i] = clamp(data[i] + amount * 70 * t * cr, 0, 255)
    data[i + 1] = clamp(data[i + 1] + amount * 70 * t * cg, 0, 255)
    data[i + 2] = clamp(data[i + 2] + amount * 70 * t * cb, 0, 255)
  }
}

function applyClarity(data: Uint8ClampedArray, width: number, height: number, item: FxItem): void {
  const amount = numParam(valuesOf(item), 'amount', 0.45)
  const rad = Math.max(1, Math.round(nx(item, 'x_radius', 1)))
  const taps = (rad * 2 + 1) * (rad * 2 + 1)
  const src = new Uint8ClampedArray(data)
  for (let y = rad; y < height - rad; y += 1) {
    for (let x = rad; x < width - rad; x += 1) {
      const i = (y * width + x) * 4
      const luma = lumaOf(src[i], src[i + 1], src[i + 2]) / 255
      const mid = 1 - Math.abs(luma - 0.5) * 2
      let blur = 0
      for (let oy = -rad; oy <= rad; oy += 1) {
        for (let ox = -rad; ox <= rad; ox += 1) {
          const j = ((y + oy) * width + (x + ox)) * 4
          blur += lumaOf(src[j], src[j + 1], src[j + 2])
        }
      }
      blur /= taps
      const sharpen = (luma * 255 - blur) * amount * mid
      data[i] = clamp(src[i] + sharpen, 0, 255)
      data[i + 1] = clamp(src[i + 1] + sharpen, 0, 255)
      data[i + 2] = clamp(src[i + 2] + sharpen, 0, 255)
    }
  }
}

function applyFade(data: Uint8ClampedArray, item: FxItem): void {
  const amount = numParam(valuesOf(item), 'amount', 0.4)
  const [fr, fg, fb] = hexRgb(sv(item, 'x_color', '#918c87'), [145, 140, 135])
  for (let i = 0; i < data.length; i += 4) {
    data[i] = data[i] + (fr - data[i]) * amount
    data[i + 1] = data[i + 1] + (fg - data[i + 1]) * amount
    data[i + 2] = data[i + 2] + (fb - data[i + 2]) * amount
  }
}

function applyCinematic(data: Uint8ClampedArray, item: FxItem): void {
  const amount = numParam(valuesOf(item), 'amount', 0.55)
  const bal = nx(item, 'x_balance', 0)
  const hi = 1 + bal
  const lo = 1 - bal
  for (let i = 0; i < data.length; i += 4) {
    const t = lumaOf(data[i], data[i + 1], data[i + 2]) / 255
    const shadow = 1 - t
    data[i] = clamp(data[i] + (40 - 18) * t * amount * hi - 12 * shadow * amount * lo, 0, 255)
    data[i + 1] = clamp(data[i + 1] + 6 * t * amount * hi + 8 * shadow * amount * lo, 0, 255)
    data[i + 2] = clamp(data[i + 2] - 22 * t * amount * hi + 28 * shadow * amount * lo, 0, 255)
  }
}

function applyCyberpunk(data: Uint8ClampedArray, item: FxItem): void {
  const amount = numParam(valuesOf(item), 'amount', 0.65)
  const bal = nx(item, 'x_balance', 0)
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i]
    const g = data[i + 1]
    const b = data[i + 2]
    data[i] = clamp(r + (r * 0.25 + b * 0.2 - g * 0.1) * amount * (1 + bal), 0, 255)
    data[i + 1] = clamp(g + (g * 0.05 - r * 0.15) * amount, 0, 255)
    data[i + 2] = clamp(b + (b * 0.35 + r * 0.1 - g * 0.05) * amount * (1 - bal), 0, 255)
  }
}

function applyLomo(data: Uint8ClampedArray, width: number, height: number, item: FxItem): void {
  const amount = numParam(valuesOf(item), 'amount', 0.7)
  const vigK = nx(item, 'x_vig', 1)
  const satK = nx(item, 'x_sat', 1)
  const tint = bx(item, 'x_tint', true) ? 1 : 0
  const cx = width / 2
  const cy = height / 2
  const maxR = Math.hypot(cx, cy)
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4
      const luma = lumaOf(data[i], data[i + 1], data[i + 2])
      data[i] = clamp(luma + (data[i] - luma) * (1 + amount * 0.7 * satK) + 8 * amount * tint, 0, 255)
      data[i + 1] = clamp(luma + (data[i + 1] - luma) * (1 + amount * 0.55 * satK) + 18 * amount * tint, 0, 255)
      data[i + 2] = clamp(luma + (data[i + 2] - luma) * (1 + amount * 0.4 * satK) - 10 * amount * tint, 0, 255)
      const vig = 1 - clamp((Math.hypot(x - cx, y - cy) / maxR - 0.35) * amount * 1.4 * vigK, 0, 0.75)
      data[i] *= vig
      data[i + 1] *= vig
      data[i + 2] *= vig
    }
  }
}

function applyXray(data: Uint8ClampedArray, item: FxItem): void {
  const amount = numParam(valuesOf(item), 'amount', 1)
  const tint = sv(item, 'x_tint', 'blue')
  for (let i = 0; i < data.length; i += 4) {
    const invR = 255 - data[i]
    const invG = 255 - data[i + 1]
    const invB = 255 - data[i + 2]
    let tr = invG * 0.35
    let tg = invB * 0.85
    let tb = invR * 0.95
    if (tint === 'mono') {
      const v = 255 - lumaOf(data[i], data[i + 1], data[i + 2])
      tr = v * 0.92
      tg = v * 0.95
      tb = v
    } else if (tint === 'green') {
      tr = invB * 0.3
      tg = invG * 0.95
      tb = invR * 0.4
    } else if (tint === 'amber') {
      tr = invG * 0.98
      tg = invB * 0.7
      tb = invR * 0.2
    }
    data[i] = data[i] + (tr - data[i]) * amount
    data[i + 1] = data[i + 1] + (tg - data[i + 1]) * amount
    data[i + 2] = data[i + 2] + (tb - data[i + 2]) * amount
  }
}

function applyUnderwater(data: Uint8ClampedArray, width: number, height: number, item: FxItem): void {
  const amount = numParam(valuesOf(item), 'amount', 0.7)
  const causticK = nx(item, 'x_caustic', 1)
  const freq = nx(item, 'x_waveFreq', 0.09)
  for (let y = 0; y < height; y += 1) {
    const caustic = 1 + Math.sin(y * freq) * 0.08 * amount * causticK
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4
      data[i] = clamp(data[i] * (1 - 0.35 * amount) * caustic, 0, 255)
      data[i + 1] = clamp(data[i + 1] * (1 + 0.08 * amount) * caustic, 0, 255)
      data[i + 2] = clamp(data[i + 2] * (1 + 0.28 * amount) * caustic, 0, 255)
    }
  }
}

function applyOilPaint(data: Uint8ClampedArray, width: number, height: number, item: FxItem): void {
  const radius = Math.max(1, Math.round(numParam(valuesOf(item), 'radius', 3)))
  const sat = nx(item, 'x_sat', 1)
  const contrast = nx(item, 'x_contrast', 1)
  const grade = sat !== 1 || contrast !== 1
  const src = new Uint8ClampedArray(data)
  for (let y = 0; y < height; y += radius) {
    for (let x = 0; x < width; x += radius) {
      let r = 0
      let g = 0
      let b = 0
      let n = 0
      for (let oy = 0; oy < radius; oy += 1) {
        for (let ox = 0; ox < radius; ox += 1) {
          const xx = Math.min(width - 1, x + ox)
          const yy = Math.min(height - 1, y + oy)
          const j = (yy * width + xx) * 4
          r += src[j]
          g += src[j + 1]
          b += src[j + 2]
          n += 1
        }
      }
      r /= n
      g /= n
      b /= n
      if (grade) {
        const l = lumaOf(r, g, b)
        r = clamp((l + (r - l) * sat - 128) * contrast + 128, 0, 255)
        g = clamp((l + (g - l) * sat - 128) * contrast + 128, 0, 255)
        b = clamp((l + (b - l) * sat - 128) * contrast + 128, 0, 255)
      }
      for (let oy = 0; oy < radius; oy += 1) {
        for (let ox = 0; ox < radius; ox += 1) {
          const xx = x + ox
          const yy = y + oy
          if (xx >= width || yy >= height) continue
          const i = (yy * width + xx) * 4
          data[i] = r
          data[i + 1] = g
          data[i + 2] = b
        }
      }
    }
  }
}

function applyCrystallize(data: Uint8ClampedArray, width: number, height: number, item: FxItem): void {
  const size = Math.max(4, Math.round(numParam(valuesOf(item), 'size', 14)))
  const jit = Math.max(0, Math.round(nx(item, 'x_jitter', 3)))
  const src = new Uint8ClampedArray(data)
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const cx = Math.min(width - 1, Math.floor(x / size) * size + (size >> 1))
      const cy = Math.min(height - 1, Math.floor(y / size) * size + (size >> 1))
      const jitter = ((cx * 13 + cy * 7) % (jit * 2 + 1)) - jit
      const px = clamp(cx + jitter, 0, width - 1)
      const py = clamp(cy + jitter, 0, height - 1)
      const i = (y * width + x) * 4
      const j = (py * width + px) * 4
      data[i] = src[j]
      data[i + 1] = src[j + 1]
      data[i + 2] = src[j + 2]
    }
  }
}

function applyMotionBlur(data: Uint8ClampedArray, width: number, height: number, item: FxItem): void {
  const values = valuesOf(item)
  const length = Math.max(1, Math.round(numParam(values, 'amount', 12)))
  const angle = (numParam(values, 'angle', 0) * Math.PI) / 180
  const trail = sv(item, 'x_mode', 'both') === 'trail'
  const dx = Math.cos(angle)
  const dy = Math.sin(angle)
  const src = new Uint8ClampedArray(data)
  const k0 = trail ? 0 : -length
  const k1 = trail ? length * 2 : length
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      let r = 0
      let g = 0
      let b = 0
      let a = 0
      let n = 0
      for (let k = k0; k <= k1; k += 2) {
        const px = clamp(Math.round(x - (trail ? dx * k : -dx * k)), 0, width - 1)
        const py = clamp(Math.round(y - (trail ? dy * k : -dy * k)), 0, height - 1)
        const j = (py * width + px) * 4
        r += src[j]
        g += src[j + 1]
        b += src[j + 2]
        a += src[j + 3]
        n += 1
      }
      const i = (y * width + x) * 4
      data[i] = r / n
      data[i + 1] = g / n
      data[i + 2] = b / n
      data[i + 3] = a / n
    }
  }
}

/** 中心清晰范围：离中心 inner（0..1，相对半对角线）以内不糊，往外渐强 */
function innerFade(r: number, maxR: number, inner: number): number {
  if (inner <= 0) return 1
  return clamp((r / maxR - inner) / Math.max(1e-4, 1 - inner), 0, 1)
}

function applyRadialBlur(data: Uint8ClampedArray, width: number, height: number, item: FxItem): void {
  const amount = numParam(valuesOf(item), 'amount', 0.45)
  const inner = nx(item, 'x_inner', 0)
  const cx = width * 0.5
  const cy = height * 0.5
  const maxR = Math.hypot(cx, cy)
  const src = new Uint8ClampedArray(data)
  const taps = Math.max(1, Math.round(nx(item, 'x_taps', 7)))
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const dx = x - cx
      const dy = y - cy
      const a = Math.atan2(dy, dx)
      const r = Math.hypot(dx, dy)
      const step = inner > 0 ? 0.045 * amount * innerFade(r, maxR, inner) * (7 / taps) : taps === 7 ? 0.045 * amount : 0.045 * amount * (7 / taps)
      let sr = 0
      let sg = 0
      let sb = 0
      let n = 0
      for (let t = -taps; t <= taps; t += 1) {
        const ang = inner > 0 || taps !== 7 ? a + t * step : a + t * 0.045 * amount
        const px = clamp(Math.round(cx + Math.cos(ang) * r), 0, width - 1)
        const py = clamp(Math.round(cy + Math.sin(ang) * r), 0, height - 1)
        const j = (py * width + px) * 4
        sr += src[j]
        sg += src[j + 1]
        sb += src[j + 2]
        n += 1
      }
      const i = (y * width + x) * 4
      data[i] = sr / n
      data[i + 1] = sg / n
      data[i + 2] = sb / n
    }
  }
}

function applyZoomBlur(data: Uint8ClampedArray, width: number, height: number, item: FxItem): void {
  const amount = numParam(valuesOf(item), 'amount', 0.4)
  const inner = nx(item, 'x_inner', 0)
  const cx = width * 0.5
  const cy = height * 0.5
  const maxR = Math.hypot(cx, cy)
  const src = new Uint8ClampedArray(data)
  const taps = Math.max(2, Math.round(nx(item, 'x_taps', 8)))
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const k = inner > 0 ? amount * innerFade(Math.hypot(x - cx, y - cy), maxR, inner) : amount
      let sr = 0
      let sg = 0
      let sb = 0
      let n = 0
      for (let t = 0; t < taps; t += 1) {
        const s = 1 - (t / taps) * k * 0.55
        const px = clamp(Math.round(cx + (x - cx) * s), 0, width - 1)
        const py = clamp(Math.round(cy + (y - cy) * s), 0, height - 1)
        const j = (py * width + px) * 4
        sr += src[j]
        sg += src[j + 1]
        sb += src[j + 2]
        n += 1
      }
      const i = (y * width + x) * 4
      data[i] = sr / n
      data[i + 1] = sg / n
      data[i + 2] = sb / n
    }
  }
}

function applyQuadMirror(data: Uint8ClampedArray, width: number, height: number, item: FxItem): void {
  const mode = strParam(valuesOf(item), 'mode', 'both')
  const flip = bx(item, 'x_flip', false)
  const pos = clamp(nx(item, 'x_pos', 0.5), 0.05, 0.95)
  const src = new Uint8ClampedArray(data)
  const plain = !flip && pos === 0.5
  const hx = plain ? width >> 1 : Math.round(width * pos)
  const hy = plain ? height >> 1 : Math.round(height * pos)
  const fold = (p: number, half: number, size: number): number => {
    if (plain) return p < half ? p : size - 1 - p
    const m = flip ? (p >= half ? p : 2 * half - 1 - p) : p < half ? p : 2 * half - 1 - p
    return clamp(m, 0, size - 1)
  }
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const px = mode === 'v' ? x : fold(x, hx, width)
      const py = mode === 'h' ? y : fold(y, hy, height)
      const i = (y * width + x) * 4
      const j = (py * width + px) * 4
      data[i] = src[j]
      data[i + 1] = src[j + 1]
      data[i + 2] = src[j + 2]
      data[i + 3] = src[j + 3]
    }
  }
}

function applyTunnel(data: Uint8ClampedArray, width: number, height: number, item: FxItem): void {
  const amount = numParam(valuesOf(item), 'amount', 0.85)
  const twist = nx(item, 'x_twist', 0)
  const cx = width * 0.5
  const cy = height * 0.5
  const maxR = Math.hypot(cx, cy)
  remap(data, width, height, (x, y) => {
    const dx = x - cx
    const dy = y - cy
    const r = Math.hypot(dx, dy) / maxR
    const a = Math.atan2(dy, dx) + (twist ? twist * (1 - clamp(r, 0, 1)) : 0)
    const nr = r ** (1 + amount * 0.8)
    return [cx + Math.cos(a) * nr * maxR, cy + Math.sin(a) * nr * maxR]
  })
}

function applySlice(data: Uint8ClampedArray, width: number, height: number, item: FxItem): void {
  const values = valuesOf(item)
  const size = Math.max(4, Math.round(numParam(values, 'size', 18)))
  const amount = numParam(values, 'amount', 16)
  const vertical = sv(item, 'x_dir', 'h') === 'v'
  const random = sv(item, 'x_pattern', 'alt') === 'random'
  const src = new Uint8ClampedArray(data)
  const shiftOf = (p: number): number => {
    const band = Math.floor(p / size)
    return random ? Math.round((hash01(band + 17) * 2 - 1) * amount) : Math.round(((band % 2) * 2 - 1) * amount)
  }
  for (let y = 0; y < height; y += 1) {
    const rowShift = vertical ? 0 : shiftOf(y)
    for (let x = 0; x < width; x += 1) {
      const px = vertical ? x : clamp(x + rowShift, 0, width - 1)
      const py = vertical ? clamp(y + shiftOf(x), 0, height - 1) : y
      const i = (y * width + x) * 4
      const j = (py * width + px) * 4
      data[i] = src[j]
      data[i + 1] = src[j + 1]
      data[i + 2] = src[j + 2]
      data[i + 3] = src[j + 3]
    }
  }
}

function applyLed(data: Uint8ClampedArray, width: number, height: number, item: FxItem): void {
  const size = Math.max(3, Math.round(numParam(valuesOf(item), 'size', 8)))
  const pad = Math.max(0, Math.round(nx(item, 'x_gap', 1)))
  const round = bx(item, 'x_round', false)
  const [br, bg, bb] = hexRgb(sv(item, 'x_bg', '#000000'), [0, 0, 0])
  const src = new Uint8ClampedArray(data)
  data.fill(0)
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4
      data[i] = br
      data[i + 1] = bg
      data[i + 2] = bb
      data[i + 3] = 255
    }
  }
  for (let cy = 0; cy < height; cy += size) {
    for (let cx = 0; cx < width; cx += size) {
      const j = (Math.min(height - 1, cy + (size >> 1)) * width + Math.min(width - 1, cx + (size >> 1))) * 4
      const mx = cx + size / 2
      const my = cy + size / 2
      const rr = size / 2 - pad
      for (let y = cy + pad; y < Math.min(height, cy + size - pad); y += 1) {
        for (let x = cx + pad; x < Math.min(width, cx + size - pad); x += 1) {
          if (round && Math.hypot(x + 0.5 - mx, y + 0.5 - my) > rr) continue
          const i = (y * width + x) * 4
          data[i] = src[j]
          data[i + 1] = src[j + 1]
          data[i + 2] = src[j + 2]
        }
      }
    }
  }
}

const GAMEBOY_TINTS: Record<string, [number, number, number]> = {
  green: [0.35, 1, 0.28],
  gray: [1, 1, 1],
  amber: [1, 0.68, 0.18],
  blue: [0.4, 0.75, 1]
}

function applyGameboy(data: Uint8ClampedArray, item: FxItem): void {
  const contrast = 1 + numParam(valuesOf(item), 'amount', 0.2)
  const [tr, tg, tb] = GAMEBOY_TINTS[sv(item, 'x_palette', 'green')] ?? GAMEBOY_TINTS.green
  const levels = Math.max(2, Math.round(nx(item, 'x_levels', 4)))
  const palette = levels === 4 ? [15, 72, 140, 210] : Array.from({ length: levels }, (_, k) => 15 + (195 * k) / (levels - 1))
  for (let i = 0; i < data.length; i += 4) {
    const luma = clamp((lumaOf(data[i], data[i + 1], data[i + 2]) - 128) * contrast + 128, 0, 255)
    const idx = Math.min(levels - 1, Math.floor((luma / 256) * levels))
    const v = palette[idx]
    data[i] = v * tr
    data[i + 1] = v * tg
    data[i + 2] = v * tb
  }
}

function applyTritone(data: Uint8ClampedArray, item: FxItem): void {
  const values = valuesOf(item)
  const parse = (hex: string, fallback: [number, number, number]): [number, number, number] => {
    const raw = hex.trim().replace('#', '')
    const n = Number.parseInt(raw.length === 3 ? raw.split('').map((c) => c + c).join('') : raw.slice(0, 6), 16)
    if (!Number.isFinite(n)) return fallback
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
  }
  const s = parse(strParam(values, 'shadow', '#1e1b4b'), [30, 27, 75])
  const m = parse(strParam(values, 'mid', '#e11d48'), [225, 29, 72])
  const h = parse(strParam(values, 'highlight', '#fde68a'), [253, 230, 138])
  const bal = clamp(nx(item, 'x_balance', 0.5), 0.05, 0.95)
  for (let i = 0; i < data.length; i += 4) {
    const t = lumaOf(data[i], data[i + 1], data[i + 2]) / 255
    const [a, b, u] = bal === 0.5 ? (t < 0.5 ? [s, m, t * 2] : [m, h, (t - 0.5) * 2]) : t < bal ? [s, m, t / bal] : [m, h, (t - bal) / (1 - bal)]
    data[i] = a[0] + (b[0] - a[0]) * u
    data[i + 1] = a[1] + (b[1] - a[1]) * u
    data[i + 2] = a[2] + (b[2] - a[2]) * u
  }
}

function applyChannelSwap(data: Uint8ClampedArray, item: FxItem): void {
  const mode = strParam(valuesOf(item), 'mode', 'rbg')
  const invert = bx(item, 'x_invert', false)
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i]
    const g = data[i + 1]
    const b = data[i + 2]
    if (mode === 'grb') {
      data[i] = g
      data[i + 1] = r
    } else if (mode === 'bgr') {
      data[i] = b
      data[i + 2] = r
    } else {
      data[i + 1] = b
      data[i + 2] = g
    }
    if (invert) {
      data[i] = 255 - data[i]
      data[i + 1] = 255 - data[i + 1]
      data[i + 2] = 255 - data[i + 2]
    }
  }
}

function hexRgb(hex: string, fallback: [number, number, number]): [number, number, number] {
  const raw = hex.trim().replace('#', '')
  const full = raw.length === 3 ? raw.split('').map((ch) => ch + ch).join('') : raw
  const n = Number.parseInt(full.slice(0, 6), 16)
  if (!Number.isFinite(n)) return fallback
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function applyDehaze(data: Uint8ClampedArray, item: FxItem): void {
  const amount = numParam(valuesOf(item), 'amount', 0.45)
  const satK = nx(item, 'x_sat', 1)
  const blackK = nx(item, 'x_black', 1)
  for (let i = 0; i < data.length; i += 4) {
    const luma = lumaOf(data[i], data[i + 1], data[i + 2])
    data[i] = clamp((data[i] - 18 * amount * blackK) * (1 + amount * 0.28), 0, 255)
    data[i + 1] = clamp((data[i + 1] - 16 * amount * blackK) * (1 + amount * 0.28), 0, 255)
    data[i + 2] = clamp((data[i + 2] - 22 * amount * blackK) * (1 + amount * 0.32), 0, 255)
    data[i] = clamp(luma + (data[i] - luma) * (1 + amount * 0.35 * satK), 0, 255)
    data[i + 1] = clamp(luma + (data[i + 1] - luma) * (1 + amount * 0.35 * satK), 0, 255)
    data[i + 2] = clamp(luma + (data[i + 2] - luma) * (1 + amount * 0.35 * satK), 0, 255)
  }
}

function applySplitTone(data: Uint8ClampedArray, item: FxItem): void {
  const values = valuesOf(item)
  const [sr, sg, sb] = hexRgb(strParam(values, 'shadow', '#1d4ed8'), [29, 78, 216])
  const [hr, hg, hb] = hexRgb(strParam(values, 'highlight', '#f97316'), [249, 115, 22])
  const amount = numParam(values, 'amount', 0.45)
  const bal = nx(item, 'x_balance', 0)
  const expo = 2 * 2 ** -bal
  for (let i = 0; i < data.length; i += 4) {
    const t = lumaOf(data[i], data[i + 1], data[i + 2]) / 255
    const w = bal === 0 ? t * t : t ** expo
    data[i] = clamp(data[i] + ((1 - w) * (sr - 128) + w * (hr - 128)) * amount * 0.55, 0, 255)
    data[i + 1] = clamp(data[i + 1] + ((1 - w) * (sg - 128) + w * (hg - 128)) * amount * 0.55, 0, 255)
    data[i + 2] = clamp(data[i + 2] + ((1 - w) * (sb - 128) + w * (hb - 128)) * amount * 0.55, 0, 255)
  }
}

function applyCrossProcess(data: Uint8ClampedArray, item: FxItem): void {
  const amount = numParam(valuesOf(item), 'amount', 0.6)
  const shadowBlue = nx(item, 'x_shadowBlue', 0.18)
  const redBoost = nx(item, 'x_red', 1.15)
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i] / 255
    const g = data[i + 1] / 255
    const b = data[i + 2] / 255
    const nr = clamp((r * redBoost + 0.08 - b * 0.12) * 255, 0, 255)
    const ng = clamp((g * 0.92 + r * 0.08) * 255, 0, 255)
    const nb = clamp((b * 0.78 + shadowBlue) * 255, 0, 255)
    data[i] = data[i] + (nr - data[i]) * amount
    data[i + 1] = data[i + 1] + (ng - data[i + 1]) * amount
    data[i + 2] = data[i + 2] + (nb - data[i + 2]) * amount
  }
}

function applyMoonlight(data: Uint8ClampedArray, item: FxItem): void {
  const amount = numParam(valuesOf(item), 'amount', 0.7)
  const blue = nx(item, 'x_blue', 20)
  const dark = nx(item, 'x_dark', 18)
  for (let i = 0; i < data.length; i += 4) {
    const luma = lumaOf(data[i], data[i + 1], data[i + 2])
    data[i] = clamp(data[i] + (luma * 0.45 - data[i]) * amount - dark * amount, 0, 255)
    data[i + 1] = clamp(data[i + 1] + (luma * 0.7 - data[i + 1]) * amount, 0, 255)
    data[i + 2] = clamp(data[i + 2] + (luma * 1.05 + blue - data[i + 2]) * amount, 0, 255)
  }
}

function applySunset(data: Uint8ClampedArray, item: FxItem): void {
  const amount = numParam(valuesOf(item), 'amount', 0.6)
  const red = nx(item, 'x_red', 38)
  const green = nx(item, 'x_green', 8)
  const blue = nx(item, 'x_blue', 28)
  for (let i = 0; i < data.length; i += 4) {
    data[i] = clamp(data[i] + red * amount, 0, 255)
    data[i + 1] = clamp(data[i + 1] + green * amount, 0, 255)
    data[i + 2] = clamp(data[i + 2] - blue * amount, 0, 255)
  }
}

/**
 * 粉彩：柔和奶油感。
 *
 * ## 改过什么，为什么
 *
 * 旧实现是朝固定亮色**无条件线性插值**：
 * `data[i] += (210 - data[i]) * amount * 0.45`。
 * 这一句对每个像素施加同样的拉力，不看它原来多亮，后果是把**黑场整体抬起来**：
 * amount=0.5 时 0 → 47、255 → 245，动态范围从 255 压到 198（对比度只剩 77.5%），
 * 再叠一层全局降饱和 17.5%。这正是「整片发灰」的定义。
 * 它铺满整条时间线时，成片必然灰。
 *
 * 固定偏移对暗部的相对影响也远大于亮部（20 → 62.8 是 +214%，
 * 200 → 202.3 只有 +1%），素材内部的明暗层次关系被压坏。
 *
 * 顺带说清一件容易误解的事：**这个滤镜不论怎么调都统一不了素材间的色彩差异**。
 * 实测两个平均亮度 48 / 176 的素材，旧实现把差距从 128 压到 101.7 ——
 * 看着「拉近」了，但那是靠把所有画面一起推向灰白换来的，属于把差异糊掉而非对齐。
 * 素材间要真正对齐得靠一级校色（逐段测光后写 `fx-color`），
 * 风格滤镜只负责在对齐之后统一叠一层观感。
 *
 * ## 现在的做法：亮度加权 + 黑场锚定
 *
 * 柔光提升乘上一个亮度权重 `w = (luma/255) ** 1.35`：
 * - `luma = 0` 时 `w = 0` —— **黑场原地不动**，对比度得以保住
 * - 中高调 `w` 接近 1 —— 奶油感该出现的地方照常出现
 *
 * 指数 1.35 让权重在暗部衰减得比线性更快，阴影层次因此保留。
 * 降饱和同样按 `w` 加权，避免阴影被抽成死灰。
 *
 * amount=0.32（新默认）下的实际曲线：0 → 0、128 → 134.5、255 → 251.3，
 * 动态范围 98.6%。风格仍在，对比度不再被吃掉。
 *
 * 这和 `applyCinematic` / `applyHighlights` 用 `t = luma/255` 加权是同一套思路。
 * 注意 `applyFade`（褪色）**刻意**抬黑场，那是它的效果本意，不要照这里改。
 */
function applyPastel(data: Uint8ClampedArray, item: FxItem): void {
  const amount = numParam(valuesOf(item), 'amount', PASTEL_DEFAULT_AMOUNT)
  // 奶油白目标。比旧值（210/200/205）更亮更淡，因为现在只作用在中高调上
  const [targetR, targetG, targetB] = hexRgb(sv(item, 'x_cream', '#e8dee4'), [232, 222, 228])
  // 暗部保护曲线（越大暗部越不受影响）
  const curve = Math.max(0.2, nx(item, 'x_curve', 1.35))
  for (let i = 0; i < data.length; i += 4) {
    const luma = lumaOf(data[i], data[i + 1], data[i + 2])
    // 暗部保护权重：0 处恒为 0，黑场不会被抬起来
    const w = (luma / 255) ** curve
    const lift = amount * 0.5 * w
    data[i] = data[i] + (targetR - data[i]) * lift
    data[i + 1] = data[i + 1] + (targetG - data[i + 1]) * lift
    data[i + 2] = data[i + 2] + (targetB - data[i + 2]) * lift
    // 降饱和也按亮度加权，暗部保留原有色彩浓度
    const lit = lumaOf(data[i], data[i + 1], data[i + 2])
    const keep = 1 - amount * 0.3 * w
    data[i] = lit + (data[i] - lit) * keep
    data[i + 1] = lit + (data[i + 1] - lit) * keep
    data[i + 2] = lit + (data[i + 2] - lit) * keep
  }
}

const METAL_TINTS: Record<string, [number, number, number]> = {
  warm: [1.02, 0.98, 0.9],
  silver: [0.98, 1, 1.05],
  gold: [1.1, 0.92, 0.55],
  copper: [1.1, 0.72, 0.52]
}

function applyMetallic(data: Uint8ClampedArray, item: FxItem): void {
  const amount = numParam(valuesOf(item), 'amount', 0.7)
  const contrast = nx(item, 'x_contrast', 1.6)
  const [mr, mg, mb] = METAL_TINTS[sv(item, 'x_tint', 'warm')] ?? METAL_TINTS.warm
  for (let i = 0; i < data.length; i += 4) {
    const luma = lumaOf(data[i], data[i + 1], data[i + 2])
    const shine = clamp(128 + (luma - 128) * contrast, 0, 255)
    data[i] = data[i] + (shine * mr - data[i]) * amount
    data[i + 1] = data[i + 1] + (shine * mg - data[i + 1]) * amount
    data[i + 2] = data[i + 2] + (shine * mb - data[i + 2]) * amount
  }
}

function applyIce(data: Uint8ClampedArray, item: FxItem): void {
  const amount = numParam(valuesOf(item), 'amount', 0.65)
  const frost = nx(item, 'x_frost', 1)
  for (let i = 0; i < data.length; i += 4) {
    data[i] = clamp(data[i] * (1 - 0.25 * amount), 0, 255)
    data[i + 1] = clamp(data[i + 1] * (1 + 0.08 * amount) + 12 * amount * frost, 0, 255)
    data[i + 2] = clamp(data[i + 2] * (1 + 0.28 * amount) + 22 * amount * frost, 0, 255)
  }
}

const MATRIX_TINTS: Record<string, [number, number, number]> = {
  green: [0.08, 1.25, 0.12],
  cyan: [0.08, 1.05, 1.2],
  amber: [1.25, 0.8, 0.1],
  red: [1.25, 0.12, 0.1]
}

function applyMatrix(data: Uint8ClampedArray, item: FxItem): void {
  const amount = numParam(valuesOf(item), 'amount', 0.85)
  const [kr, kg, kb] = MATRIX_TINTS[sv(item, 'x_color', 'green')] ?? MATRIX_TINTS.green
  for (let i = 0; i < data.length; i += 4) {
    const luma = lumaOf(data[i], data[i + 1], data[i + 2])
    data[i] = data[i] + (luma * kr - data[i]) * amount
    data[i + 1] = data[i + 1] + (luma * kg - data[i + 1]) * amount
    data[i + 2] = data[i + 2] + (luma * kb - data[i + 2]) * amount
  }
}

function applyNoir(data: Uint8ClampedArray, width: number, height: number, item: FxItem): void {
  const amount = numParam(valuesOf(item), 'amount', 0.8)
  const vigK = nx(item, 'x_vig', 1)
  const [tr, tg, tb] = hexRgb(sv(item, 'x_tint', '#ffffff'), [255, 255, 255]).map((c) => c / 255)
  const cx = width / 2
  const cy = height / 2
  const maxR = Math.hypot(cx, cy)
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4
      const luma = clamp((lumaOf(data[i], data[i + 1], data[i + 2]) - 128) * (1 + amount) + 128, 0, 255)
      const vig = 1 - clamp((Math.hypot(x - cx, y - cy) / maxR - 0.4) * amount * vigK, 0, 0.8)
      data[i] = luma * vig * tr
      data[i + 1] = luma * vig * tg
      data[i + 2] = luma * vig * tb
    }
  }
}

function applyIsolate(data: Uint8ClampedArray, item: FxItem): void {
  const values = valuesOf(item)
  const [kr, kg, kb] = hexRgb(strParam(values, 'color', '#ef4444'), [239, 68, 68])
  const range = numParam(values, 'range', 0.22)
  const gray = numParam(values, 'gray', 1)
  const soft = Math.max(0, nx(item, 'x_soft', 0))
  for (let i = 0; i < data.length; i += 4) {
    const dist = Math.hypot(data[i] - kr, data[i + 1] - kg, data[i + 2] - kb) / 441.67
    if (dist > range) {
      const k = soft > 0 ? gray * clamp((dist - range) / soft, 0, 1) : gray
      const luma = lumaOf(data[i], data[i + 1], data[i + 2])
      data[i] = data[i] + (luma - data[i]) * k
      data[i + 1] = data[i + 1] + (luma - data[i + 1]) * k
      data[i + 2] = data[i + 2] + (luma - data[i + 2]) * k
    }
  }
}

function applyEqualize(data: Uint8ClampedArray, item: FxItem): void {
  const amount = numParam(valuesOf(item), 'amount', 0.7)
  if (sv(item, 'x_mode', 'luma') === 'rgb') {
    const total = data.length / 4
    for (let c = 0; c < 3; c += 1) {
      const hist = new Uint32Array(256)
      for (let i = 0; i < data.length; i += 4) hist[data[i + c]] += 1
      const lut = new Float64Array(256)
      let acc = 0
      for (let v = 0; v < 256; v += 1) {
        acc += hist[v]
        lut[v] = (acc / total) * 255
      }
      for (let i = 0; i < data.length; i += 4) data[i + c] = data[i + c] + (lut[data[i + c]] - data[i + c]) * amount
    }
    return
  }
  const hist = new Uint32Array(256)
  for (let i = 0; i < data.length; i += 4) {
    hist[Math.round(lumaOf(data[i], data[i + 1], data[i + 2]))] += 1
  }
  const cdf = new Float64Array(256)
  let acc = 0
  const total = data.length / 4
  for (let v = 0; v < 256; v += 1) {
    acc += hist[v]
    cdf[v] = acc / total
  }
  for (let i = 0; i < data.length; i += 4) {
    const luma = lumaOf(data[i], data[i + 1], data[i + 2])
    const target = cdf[Math.round(luma)] * 255
    const scale = luma <= 1 ? 1 : target / luma
    const mixed = 1 + (scale - 1) * amount
    data[i] = clamp(data[i] * mixed, 0, 255)
    data[i + 1] = clamp(data[i + 1] * mixed, 0, 255)
    data[i + 2] = clamp(data[i + 2] * mixed, 0, 255)
  }
}

function applyBarrelKind(data: Uint8ClampedArray, width: number, height: number, item: FxItem, sign: number): void {
  const amount = numParam(valuesOf(item), 'amount', 0.35) * sign
  const zoom = Math.max(0.1, nx(item, 'x_zoom', 1))
  const cx = width * 0.5
  const cy = height * 0.5
  const maxR = Math.hypot(cx, cy)
  remap(data, width, height, (x, y) => {
    const dx = (x - cx) / maxR
    const dy = (y - cy) / maxR
    const r2 = dx * dx + dy * dy
    const k = 1 + amount * r2
    return [cx + (x - cx) * k * zoom, cy + (y - cy) * k * zoom]
  })
}

function applyEcho(data: Uint8ClampedArray, width: number, height: number, item: FxItem): void {
  const values = valuesOf(item)
  const offset = Math.round(numParam(values, 'offset', 14))
  const amount = numParam(values, 'amount', 0.4)
  const angle = nx(item, 'x_angle', 0)
  const count = Math.max(1, Math.round(nx(item, 'x_count', 1)))
  const src = new Uint8ClampedArray(data)
  if (!angle && count === 1) {
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const i = (y * width + x) * 4
        const px = clamp(x - offset, 0, width - 1)
        const j = (y * width + px) * 4
        data[i] = src[i] * (1 - amount) + src[j] * amount
        data[i + 1] = src[i + 1] * (1 - amount) + src[j + 1] * amount
        data[i + 2] = src[i + 2] * (1 - amount) + src[j + 2] * amount
      }
    }
    return
  }
  const ux = Math.cos((angle * Math.PI) / 180)
  const uy = Math.sin((angle * Math.PI) / 180)
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4
      let r = 0
      let g = 0
      let b = 0
      for (let c = 1; c <= count; c += 1) {
        const px = clamp(Math.round(x - ux * offset * c), 0, width - 1)
        const py = clamp(Math.round(y - uy * offset * c), 0, height - 1)
        const j = (py * width + px) * 4
        r += src[j]
        g += src[j + 1]
        b += src[j + 2]
      }
      data[i] = src[i] * (1 - amount) + (r / count) * amount
      data[i + 1] = src[i + 1] * (1 - amount) + (g / count) * amount
      data[i + 2] = src[i + 2] * (1 - amount) + (b / count) * amount
    }
  }
}

const HOLO_TINTS: Record<string, Array<[number, number]>> = {
  cyan: [[0.25, 20], [0.95, 40], [1.15, 60]],
  green: [[0.2, 10], [1.15, 50], [0.45, 20]],
  pink: [[1.15, 60], [0.35, 20], [0.95, 50]],
  gold: [[1.15, 55], [0.9, 35], [0.25, 10]]
}

function applyHologram(data: Uint8ClampedArray, width: number, height: number, item: FxItem): void {
  const amount = numParam(valuesOf(item), 'amount', 0.7)
  const gap = Math.max(2, Math.round(nx(item, 'x_lineGap', 3)))
  const tint = HOLO_TINTS[sv(item, 'x_color', 'cyan')] ?? HOLO_TINTS.cyan
  for (let y = 0; y < height; y += 1) {
    const scan = y % gap === 0 ? 1 - amount * 0.25 : 1
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4
      const luma = lumaOf(data[i], data[i + 1], data[i + 2])
      data[i] = clamp((luma * tint[0][0] + tint[0][1]) * scan * amount + data[i] * (1 - amount), 0, 255)
      data[i + 1] = clamp((luma * tint[1][0] + tint[1][1]) * scan * amount + data[i + 1] * (1 - amount), 0, 255)
      data[i + 2] = clamp((luma * tint[2][0] + tint[2][1]) * scan * amount + data[i + 2] * (1 - amount), 0, 255)
    }
  }
}

function applyFog(data: Uint8ClampedArray, width: number, height: number, item: FxItem): void {
  const amount = numParam(valuesOf(item), 'amount', 0.45)
  const [fr, fg, fb] = hexRgb(sv(item, 'x_color', '#d2d6dc'), [210, 214, 220])
  const dir = sv(item, 'x_dir', 'bottom')
  for (let y = 0; y < height; y += 1) {
    const depth = dir === 'even' ? 1 : dir === 'top' ? (1 - y / height) * 0.35 + 0.65 : (y / height) * 0.35 + 0.65
    const fog = amount * depth
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4
      data[i] = data[i] + (fr - data[i]) * fog
      data[i + 1] = data[i + 1] + (fg - data[i + 1]) * fog
      data[i + 2] = data[i + 2] + (fb - data[i + 2]) * fog
    }
  }
}

function applyPopArt(data: Uint8ClampedArray, item: FxItem): void {
  const levels = Math.max(2, Math.round(numParam(valuesOf(item), 'levels', 3)))
  const boost = nx(item, 'x_boost', 1)
  const up = boost === 1 ? 1.15 : 1 + 0.15 * boost
  const down = boost === 1 ? 0.85 : 1 - 0.15 * boost
  const step = 255 / (levels - 1)
  for (let i = 0; i < data.length; i += 4) {
    data[i] = Math.round(data[i] / step) * step
    data[i + 1] = Math.round(clamp(data[i + 1] * up, 0, 255) / step) * step
    data[i + 2] = Math.round(clamp(data[i + 2] * down, 0, 255) / step) * step
    data[i] = clamp(data[i] * up, 0, 255)
  }
}

function applyBlueprint(data: Uint8ClampedArray, width: number, height: number, item: FxItem): void {
  const amount = numParam(valuesOf(item), 'amount', 0.9)
  const gain = nx(item, 'x_lineGain', 1.6)
  const style = sv(item, 'x_style', 'blue')
  const src = new Uint8ClampedArray(data)
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const i = (y * width + x) * 4
      const mag = Math.hypot(src[i + 4] - src[i - 4], src[i + width * 4] - src[i - width * 4])
      const line = clamp(mag * gain, 0, 255)
      const paper = 18
      const ink = 180
      const v = paper + (ink - paper) * (line / 255)
      // 线条落在哪个通道：蓝图 = 蓝，红线稿 = 红，夜视绿 = 绿
      const [tr, tg, tb] = style === 'red' ? [v, paper, paper + 28] : style === 'green' ? [paper, v, paper + 28] : [paper, paper + 28, v]
      data[i] = data[i] + (tr - data[i]) * amount
      data[i + 1] = data[i + 1] + (tg - data[i + 1]) * amount
      data[i + 2] = data[i + 2] + (tb - data[i + 2]) * amount
    }
  }
}

function applyRadialChroma(data: Uint8ClampedArray, width: number, height: number, item: FxItem): void {
  const amount = numParam(valuesOf(item), 'amount', 8)
  const inner = nx(item, 'x_inner', 0)
  const cx = width * 0.5
  const cy = height * 0.5
  const src = new Uint8ClampedArray(data)
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const dx = x - cx
      const dy = y - cy
      const r0 = Math.hypot(dx, dy) / Math.hypot(cx, cy)
      const r = inner > 0 ? clamp((r0 - inner) / Math.max(1e-4, 1 - inner), 0, 1) : r0
      const s = amount * r
      const i = (y * width + x) * 4
      const xl = clamp(Math.round(cx + dx * (1 - s / Math.max(1, Math.hypot(cx, cy)))), 0, width - 1)
      const xr = clamp(Math.round(cx + dx * (1 + s / Math.max(1, Math.hypot(cx, cy)))), 0, width - 1)
      data[i] = src[(y * width + xl) * 4]
      data[i + 2] = src[(y * width + xr) * 4 + 2]
    }
  }
}

function applyWatercolor(data: Uint8ClampedArray, width: number, height: number, item: FxItem): void {
  const radius = Math.max(1, Math.round(numParam(valuesOf(item), 'radius', 4)))
  const mix = clamp(nx(item, 'x_mix', 0.65), 0, 1)
  const sat = nx(item, 'x_sat', 1)
  const keep = mix === 0.65 ? 0.35 : 1 - mix
  const src = new Uint8ClampedArray(data)
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const jx = clamp(x + ((x * 17 + y * 13) % (radius * 2 + 1)) - radius, 0, width - 1)
      const jy = clamp(y + ((x * 7 + y * 19) % (radius * 2 + 1)) - radius, 0, height - 1)
      const i = (y * width + x) * 4
      const j = (jy * width + jx) * 4
      data[i] = src[i] * keep + src[j] * mix
      data[i + 1] = src[i + 1] * keep + src[j + 1] * mix
      data[i + 2] = src[i + 2] * keep + src[j + 2] * mix
      if (sat !== 1) {
        const l = lumaOf(data[i], data[i + 1], data[i + 2])
        data[i] = clamp(l + (data[i] - l) * sat, 0, 255)
        data[i + 1] = clamp(l + (data[i + 1] - l) * sat, 0, 255)
        data[i + 2] = clamp(l + (data[i + 2] - l) * sat, 0, 255)
      }
    }
  }
}

function applyHexCell(data: Uint8ClampedArray, width: number, height: number, item: FxItem): void {
  const size = Math.max(6, Math.round(numParam(valuesOf(item), 'size', 16)))
  const line = Math.max(0, nx(item, 'x_line', 0))
  const [lr, lg, lb] = hexRgb(sv(item, 'x_lineColor', '#000000'), [0, 0, 0])
  const src = new Uint8ClampedArray(data)
  const hexH = size * 0.866
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const row = Math.floor(y / hexH)
      const offset = row % 2 ? size * 0.5 : 0
      const col = Math.floor((x - offset) / size)
      const cx = clamp(Math.round(col * size + offset + size * 0.5), 0, width - 1)
      const cy = clamp(Math.round(row * hexH + hexH * 0.5), 0, height - 1)
      const i = (y * width + x) * 4
      if (line > 0 && (y - row * hexH < line || x - offset - col * size < line)) {
        data[i] = lr
        data[i + 1] = lg
        data[i + 2] = lb
        continue
      }
      const j = (cy * width + cx) * 4
      data[i] = src[j]
      data[i + 1] = src[j + 1]
      data[i + 2] = src[j + 2]
    }
  }
}

const SECURITY_TINTS: Record<string, [number, number, number]> = {
  green: [0.75, 0.85, 0.7],
  gray: [0.8, 0.8, 0.8],
  blue: [0.6, 0.75, 0.95],
  amber: [0.95, 0.78, 0.5]
}

function applySecurity(data: Uint8ClampedArray, width: number, height: number, item: FxItem): void {
  const amount = numParam(valuesOf(item), 'amount', 0.7)
  const gap = Math.max(2, Math.round(nx(item, 'x_lineGap', 4)))
  const [kr, kg, kb] = SECURITY_TINTS[sv(item, 'x_color', 'green')] ?? SECURITY_TINTS.green
  for (let y = 0; y < height; y += 1) {
    const scan = y % gap === 0 ? 1 - amount * 0.2 : 1
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4
      const luma = lumaOf(data[i], data[i + 1], data[i + 2])
      data[i] = clamp(luma * kr * scan, 0, 255)
      data[i + 1] = clamp(luma * kg * scan, 0, 255)
      data[i + 2] = clamp(luma * kb * scan, 0, 255)
    }
  }
}


export function applyMorePixels(item: FxItem, data: Uint8ClampedArray, width: number, height: number): boolean {
  switch (item.id) {
    case 'fx-kaleido':
      applyKaleido(data, width, height, item)
      return true
    case 'fx-tile':
      applyTile(data, width, height, item)
      return true
    case 'fx-fisheye':
      applyFisheye(data, width, height, item)
      return true
    case 'fx-swirl':
      applySwirl(data, width, height, item)
      return true
    case 'fx-ripple':
      applyRipple(data, width, height, item)
      return true
    case 'fx-bulge':
      applyRadiusWarp(data, width, height, item, false)
      return true
    case 'fx-pinch':
      applyRadiusWarp(data, width, height, item, true)
      return true
    case 'fx-glitch':
      applyGlitch(data, width, height, item)
      return true
    case 'fx-vhs':
      applyVhs(data, width, height, item)
      return true
    case 'fx-crt':
      applyCrt(data, width, height, item)
      return true
    case 'fx-sketch':
      applySketch(data, width, height, item)
      return true
    case 'fx-cartoon':
      applyCartoon(data, width, height, item)
      return true
    case 'fx-thermal':
      applyThermal(data, width, height, item)
      return true
    case 'fx-infrared':
      applyInfrared(data, width, height, item)
      return true
    case 'fx-spotlight':
      applySpotlight(data, width, height, item)
      return true
    case 'fx-halftone':
      applyHalftone(data, width, height, item)
      return true
    case 'fx-neon':
      applyNeon(data, width, height, item)
      return true
    case 'fx-tilt':
      applyTilt(data, width, height, item)
      return true
    case 'fx-frost':
      applyFrost(data, width, height, item)
      return true
    case 'fx-prism':
      applyPrism(data, width, height, item)
      return true
    case 'fx-oldfilm':
      applyOldFilm(data, width, height, item)
      return true
    case 'fx-lightleak':
      applyLightLeak(data, width, height, item)
      return true
    case 'fx-comic':
      applyComic(data, width, height, item)
      return true
    case 'fx-polar':
      applyPolar(data, width, height, item)
      return true
    case 'fx-temperature':
      applyTemperature(data, item)
      return true
    case 'fx-gamma':
      applyGamma(data, item)
      return true
    case 'fx-highlights':
      applyHighlights(data, item)
      return true
    case 'fx-lift':
      applyLift(data, item)
      return true
    case 'fx-clarity':
      applyClarity(data, width, height, item)
      return true
    case 'fx-fade':
      applyFade(data, item)
      return true
    case 'fx-cinematic':
      applyCinematic(data, item)
      return true
    case 'fx-cyberpunk':
      applyCyberpunk(data, item)
      return true
    case 'fx-lomo':
      applyLomo(data, width, height, item)
      return true
    case 'fx-xray':
      applyXray(data, item)
      return true
    case 'fx-underwater':
      applyUnderwater(data, width, height, item)
      return true
    case 'fx-oilpaint':
      applyOilPaint(data, width, height, item)
      return true
    case 'fx-crystallize':
      applyCrystallize(data, width, height, item)
      return true
    case 'fx-motionblur':
      applyMotionBlur(data, width, height, item)
      return true
    case 'fx-radialblur':
      applyRadialBlur(data, width, height, item)
      return true
    case 'fx-zoomblur':
      applyZoomBlur(data, width, height, item)
      return true
    case 'fx-quadmirror':
      applyQuadMirror(data, width, height, item)
      return true
    case 'fx-tunnel':
      applyTunnel(data, width, height, item)
      return true
    case 'fx-slice':
      applySlice(data, width, height, item)
      return true
    case 'fx-led':
      applyLed(data, width, height, item)
      return true
    case 'fx-gameboy':
      applyGameboy(data, item)
      return true
    case 'fx-tritone':
      applyTritone(data, item)
      return true
    case 'fx-channelswap':
      applyChannelSwap(data, item)
      return true
    case 'fx-dehaze':
      applyDehaze(data, item)
      return true
    case 'fx-splittone':
      applySplitTone(data, item)
      return true
    case 'fx-crossprocess':
      applyCrossProcess(data, item)
      return true
    case 'fx-moonlight':
      applyMoonlight(data, item)
      return true
    case 'fx-sunset':
      applySunset(data, item)
      return true
    case 'fx-pastel':
      applyPastel(data, item)
      return true
    case 'fx-metallic':
      applyMetallic(data, item)
      return true
    case 'fx-ice':
      applyIce(data, item)
      return true
    case 'fx-matrix':
      applyMatrix(data, item)
      return true
    case 'fx-noir':
      applyNoir(data, width, height, item)
      return true
    case 'fx-isolate':
      applyIsolate(data, item)
      return true
    case 'fx-equalize':
      applyEqualize(data, item)
      return true
    case 'fx-barrel':
      applyBarrelKind(data, width, height, item, 1)
      return true
    case 'fx-pincushion':
      applyBarrelKind(data, width, height, item, -1)
      return true
    case 'fx-echo':
      applyEcho(data, width, height, item)
      return true
    case 'fx-hologram':
      applyHologram(data, width, height, item)
      return true
    case 'fx-fog':
      applyFog(data, width, height, item)
      return true
    case 'fx-popart':
      applyPopArt(data, item)
      return true
    case 'fx-blueprint':
      applyBlueprint(data, width, height, item)
      return true
    case 'fx-radialchroma':
      applyRadialChroma(data, width, height, item)
      return true
    case 'fx-watercolor':
      applyWatercolor(data, width, height, item)
      return true
    case 'fx-hexcell':
      applyHexCell(data, width, height, item)
      return true
    case 'fx-security':
      applySecurity(data, width, height, item)
      return true
    default:
      return false
  }
}

/**
 * 「整片亮部绽放」类光效，**画在主画面之上**。
 *
 * 原来这四个在 `applyMoreDest`（主画面 `drawImage` 之前）绘制，而满屏不透明素材
 * 会把之前画的一切 100% 覆盖掉 —— 拿真实帧量过，四个的改变像素占比与亮度增益
 * 全是 0（tmp-audit/glow.cjs）。`lighter` 的加色成果被随后的 source-over 擦得
 * 一点不剩，只有片段不满屏时框外那一圈能露出来。
 *
 * 顺带修掉算法本身的三个问题：
 * 1. **没有亮度阈值**：整幅画面模糊后加色，暗部一起被抬亮，观感是「起雾 / 发灰」
 *    而不是辉光。现在统一走 {@link extractHighlights}，只让亮部绽放。
 * 2. **模糊半径写死**（柔光梦境 10px、变形光晕 18px、丁达尔 22px），面板上调不了，
 *    而且是目标画布的绝对像素 —— 预览与导出的相对扩散差好几倍。现在都有 size 参数
 *    并经 {@link glowSizePx} 按画幅归一。
 * 3. **丁达尔压根不是丁达尔**：原来是「整帧模糊 + 偏移 + 缩放」，既不径向、也和光源
 *    位置无关。现在按最亮处做径向涂抹（{@link radialSmear}）。
 */
export function applyMoreOver(
  dest: CanvasRenderingContext2D,
  work: HTMLCanvasElement,
  box: Box,
  effects: FxItem[]
): void {
  const minSide = Math.min(box.w, box.h)
  /**
   * 这个阶段的坐标原点已经被 `blitWithEffectsInner` 平移到绘制框中心（好让整层变换
   * 绕中心发生），所以画「和绘制框等大」的贴图必须用这个矩形，不能用 `box.x/box.y`。
   * 用错的表现是贴图整体错位、出图上多一条矩形硬边，而亮度指标照常有增益 ——
   * 只有看图才发现。
   */
  const rect: Box = { x: -box.w / 2, y: -box.h / 2, w: box.w, h: box.h }
  for (const item of effects) {
    const values = valuesOf(item)
    if (item.id === 'fx-bloom') {
      paintGlow(dest, work, box, rect, {
        threshold: numParam(values, 'threshold', 0.7),
        localness: 0,
        slot: 'more-bloom',
        sizePx: glowSizePx(numParam(values, 'size', 18), minSide),
        amount: numParam(values, 'amount', 0.7),
        blend: 'screen'
      })
    } else if (item.id === 'fx-dream') {
      // 柔光梦境要的是大范围低对比的奶油感：阈值低、扩散大、只两级
      paintGlow(dest, work, box, rect, {
        threshold: numParam(values, 'threshold', 0.5),
        localness: 0,
        slot: 'more-dream',
        sizePx: glowSizePx(numParam(values, 'size', 26), minSide),
        amount: numParam(values, 'amount', 0.35),
        blend: 'screen',
        levels: [
          [1, 1],
          [2.6, 0.7]
        ]
      })
    } else if (item.id === 'fx-anamorphic') {
      // 变形宽光：横向拉长的镜头光晕。只压扁高光板，主画面不动
      const amount = numParam(values, 'amount', 0.7)
      const hl = extractHighlights(work, box, {
        threshold: numParam(values, 'threshold', 0.75),
        localness: 0.2,
        slot: 'more-anam'
      })
      if (!hl || hl.coverage <= 0) continue
      const sizePx = glowSizePx(numParam(values, 'size', 22), minSide)
      // 横向 3.2 倍、纵向 0.34 倍：典型变形宽银幕镜头的光晕比例
      const stretchW = box.w * 3.2
      const stretchH = box.h * 0.34
      const rx = rect.x + (box.w - stretchW) / 2
      const ry = rect.y + (box.h - stretchH) / 2
      dest.save()
      dest.globalCompositeOperation = 'screen'
      for (const [radius, weight] of [[0.7, 1], [1.9, 0.55]] as const) {
        dest.filter = `blur(${Math.max(0.5, sizePx * radius).toFixed(2)}px)`
        dest.globalAlpha = Math.min(1, amount * weight)
        dest.drawImage(hl.plate, rx, ry, stretchW, stretchH)
      }
      dest.filter = 'none'
      dest.restore()
    } else if (item.id === 'fx-godrays') {
      const hl = extractHighlights(work, box, {
        threshold: numParam(values, 'threshold', 0.78),
        localness: 0.1,
        slot: 'more-rays'
      })
      if (!hl || hl.coverage <= 0) continue
      const src = brightestAt(hl.data)
      const rays = radialSmear(hl.plate, src.x, src.y, 0.55, 14, 1, 'more-rays-smear')
      if (!rays) continue
      dest.save()
      dest.globalCompositeOperation = 'screen'
      dest.filter = `blur(${Math.max(0.5, glowSizePx(numParam(values, 'size', 24), minSide) * 0.35).toFixed(2)}px)`
      dest.globalAlpha = Math.min(1, numParam(values, 'amount', 0.7))
      dest.drawImage(rays, rect.x, rect.y, rect.w, rect.h)
      dest.filter = 'none'
      dest.restore()
    }
  }
}

/**
 * dest 阶段（主画面之前）已经没有 more 类效果了。
 *
 * 保留这个空实现是刻意的：调用点在 `blitWithEffectsInner` 的固定阶段序列里，
 * 删掉它就要改那串调用，而下次再有「真的该画在主画面下面」的 more 类效果
 * （比如衬底、投影）又得加回来。留一个显式的空壳比反复改管线安全。
 */
export function applyMoreDest(
  _dest: CanvasRenderingContext2D,
  _work: HTMLCanvasElement,
  _box: Box,
  _effects: FxItem[]
): void {
  // 有意为空，见上方注释
}

/**
 * 遮挡板的复用池。
 *
 * 望远镜的羽化边必须先在**独立画布**上把「满屏镜筒色 + 挖洞」画好，再整体贴到合成画布上。
 * 不能直接在合成画布上 `destination-out` 挖洞 —— 那会把下面已经画好的画面一起擦掉，
 * 洞里露出的是**透明**，不是画面。
 *
 * 按尺寸缓存：每帧新建 1080p 画布会持续触发显存分配。
 */
const maskPlates = new Map<string, HTMLCanvasElement>()

function maskPlate(width: number, height: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null
  const w = Math.max(1, Math.round(width))
  const h = Math.max(1, Math.round(height))
  const key = `${w}x${h}`
  const hit = maskPlates.get(key)
  if (hit) return hit
  const plate = document.createElement('canvas')
  plate.width = w
  plate.height = h
  // 只会同时存在「预览尺寸 + 导出尺寸 + 复合片段尺寸」这么几种，留 4 个够用
  if (maskPlates.size > 4) {
    const oldest = maskPlates.keys().next().value
    if (oldest) maskPlates.delete(oldest)
  }
  maskPlates.set(key, plate)
  return plate
}

/**
 * 望远镜 / 单筒镜。
 *
 * 语义是「透过目镜看放大的画面，目镜之外被镜筒挡住」。原来的 11 行实现只做了后半句，
 * 而且三处都错：
 *
 * 1. **没有放大**。形参写成 `_work` —— 画面纹理压根没被用过，所以它只是一块挖了洞的黑板。
 * 2. **视野正中有一块黑柳叶**。两个椭圆靠 `fill('evenodd')` 挖洞，而圆心距 `0.32w`
 *    小于半径和 `0.44w`，两圆必然相交；重叠区的穿越数是 3（奇数），evenodd 判为路径内部
 *    → 被填黑。路径挖洞在洞相交时**根本做不对**（nonzero 同样不行：+1-1-1 = -1 仍非零），
 *    所以这里改成独立遮挡板 + `destination-out`，洞的并集才是正确结果。
 * 3. **目镜随画幅变形**。`rx = w*0.22`、`ry = h*0.32` 分别按宽高算，且两个系数还不相等 ——
 *    16:9 得横椭圆、9:16 得竖长椭圆，方形画布下也不是圆。现在统一按短边。
 *
 * 关于「不跟随片段变换」：这是**有意的**。望远镜是观看者的器械，不是素材的一部分，
 * 所以它固定在画框上、覆盖整帧（原来只盖 `box`，片段不满屏时框外画面照常露出）。
 * 同一阶段的 `fx-frame` / `fx-filmborder` / letterbox 也都是这个语义。
 */
function paintBinocular(
  dest: CanvasRenderingContext2D,
  work: HTMLCanvasElement,
  box: Box,
  values: MotionValues
): void {
  /**
   * 注意：本文件的 `valuesOf` 是 `params ?? {}`，**不合并效果定义里的默认值**
   * （effects.ts 那边的 `valuesOf` 才合并，见 gl/glEffects.ts:1978-1990 的说明）。
   * 所以下面每个 `numParam(..., fallback)` 的 fallback 必须和 effects.ts 里
   * `fx-binocular` 声明的 default 逐一对上 —— 不一致的话，用户没动过的参数
   * 在面板上显示一个值、画面上是另一个值。
   */
  const W = Math.max(1, work.width)
  const H = Math.max(1, work.height)
  // 圆形视野必须基于短边，否则画幅一变就是椭圆
  const side = Math.min(W, H)
  const zoom = clamp(numParam(values, 'zoom', 1.6), 1, 4)
  const r = side * clamp(numParam(values, 'radius', 0.3), 0.06, 0.62)
  const single = boolParam(values, 'single', false)
  const gap = single ? 0 : side * clamp(numParam(values, 'gap', 0.34), 0, 0.95)
  const feather = clamp(numParam(values, 'feather', 0.12), 0, 0.6)
  const vignette = clamp(numParam(values, 'vignette', 0.45), 0, 1)
  // 视野中心默认对齐画面中心（而不是画布中心）：片段做过 contain 适配时才对得上
  const cx = box.x + box.w / 2 + side * clamp(numParam(values, 'offsetX', 0), -0.5, 0.5)
  const cy = box.y + box.h / 2 + side * clamp(numParam(values, 'offsetY', 0), -0.5, 0.5)
  const centers = single ? [cx] : [cx - gap / 2, cx + gap / 2]

  /** 目镜轮廓（一个或两个圆）。每个圆前面必须 moveTo，否则 arc 之间会被直线连起来。 */
  const ringPath = (ctx: CanvasRenderingContext2D): void => {
    ctx.beginPath()
    for (const ex of centers) {
      ctx.moveTo(ex + r, cy)
      ctx.arc(ex, cy, r, 0, Math.PI * 2)
    }
  }

  dest.save()
  dest.setTransform(1, 0, 0, 1, 0, 0)
  /**
   * 这三项必须显式复位。这个函数继承调用方残留的状态，漏掉的后果是
   * 「镜筒半透明」或者「被上一层效果的 blur 糊成一团」。
   * 同一个函数里 `fx-frame` 分支一直是复位的，`fx-binocular` 与 `fx-filmborder` 漏了。
   */
  dest.globalAlpha = 1
  dest.filter = 'none'
  dest.globalCompositeOperation = 'source-over'

  // ① 目镜里换成放大后的画面。锚点是**视野中心**，不是画面中心 —— 否则放大之后
  //    目镜里看到的不是原本对准的那块内容。
  if (zoom > 1.001) {
    dest.save()
    ringPath(dest)
    dest.clip()
    dest.translate(cx, cy)
    dest.scale(zoom, zoom)
    dest.translate(-cx, -cy)
    dest.drawImage(work, 0, 0, W, H)
    dest.restore()
  }

  // ② 目镜边缘压暗。这是「透过镜筒看」最关键的一笔，少了它就只是个圆形裁剪。
  if (vignette > 0.001) {
    dest.save()
    ringPath(dest)
    dest.clip()
    for (const ex of centers) {
      const grad = dest.createRadialGradient(ex, cy, r * 0.45, ex, cy, r)
      grad.addColorStop(0, 'rgba(0,0,0,0)')
      grad.addColorStop(1, `rgba(0,0,0,${vignette.toFixed(3)})`)
      dest.fillStyle = grad
      dest.fillRect(ex - r, cy - r, r * 2, r * 2)
    }
    dest.restore()
  }

  // ③ 镜筒遮挡：独立板上「满屏 + 挖洞」，再整体贴上来
  const plate = maskPlate(W, H)
  const pctx = plate?.getContext('2d') ?? null
  if (!plate || !pctx) {
    // 拿不到画布时宁可不画遮挡，也不要画一个错的（路径挖洞在洞相交时必然出黑块）
    previewLog.warnOnce('binocular-no-plate', 'effect', '望远镜拿不到遮挡板画布，这一帧不画镜筒', {
      width: W,
      height: H
    })
    dest.restore()
    return
  }
  pctx.setTransform(1, 0, 0, 1, 0, 0)
  pctx.globalCompositeOperation = 'source-over'
  pctx.globalAlpha = 1
  pctx.filter = 'none'
  pctx.clearRect(0, 0, W, H)
  pctx.fillStyle = strParam(values, 'maskColor', '#000000') || '#000000'
  pctx.fillRect(0, 0, W, H)
  pctx.globalCompositeOperation = 'destination-out'
  // 内圈全挖穿，从 r*(1-feather) 到 r 线性收回 —— 这就是羽化边
  const inner = Math.max(0, 1 - feather)
  for (const ex of centers) {
    if (feather <= 0.001) {
      pctx.beginPath()
      pctx.arc(ex, cy, r, 0, Math.PI * 2)
      pctx.fill()
      continue
    }
    const hole = pctx.createRadialGradient(ex, cy, r * inner, ex, cy, r)
    hole.addColorStop(0, 'rgba(0,0,0,1)')
    hole.addColorStop(1, 'rgba(0,0,0,0)')
    pctx.fillStyle = hole
    pctx.fillRect(ex - r, cy - r, r * 2, r * 2)
  }
  pctx.globalCompositeOperation = 'source-over'
  dest.drawImage(plate, 0, 0)

  // ④ 十字准线（单筒/狙击镜才有意义，默认关）
  if (boolParam(values, 'crosshair', false)) {
    dest.save()
    ringPath(dest)
    dest.clip()
    dest.strokeStyle = strParam(values, 'crossColor', '#e5e7eb') || '#e5e7eb'
    // 线宽也按短边归一化，否则 4K 上细得看不见
    dest.lineWidth = Math.max(1, side * 0.0018)
    dest.globalAlpha = 0.85
    for (const ex of centers) {
      dest.beginPath()
      dest.moveTo(ex - r, cy)
      dest.lineTo(ex + r, cy)
      dest.moveTo(ex, cy - r)
      dest.lineTo(ex, cy + r)
      dest.stroke()
    }
    dest.restore()
  }

  dest.restore()
}

export function applyMoreOverlay(dest: CanvasRenderingContext2D, work: HTMLCanvasElement, box: Box, effects: FxItem[]): void {
  const x = box.x
  const y = box.y
  const w = Math.max(1, box.w)
  const h = Math.max(1, box.h)
  for (const item of effects) {
    if (item.id === 'fx-frame') {
      const values = valuesOf(item)
      const pad = numParam(values, 'width', 28)
      dest.save()
      dest.setTransform(1, 0, 0, 1, 0, 0)
      dest.globalCompositeOperation = 'source-over'
      dest.globalAlpha = 1
      dest.filter = 'none'
      dest.strokeStyle = strParam(values, 'color', '#f8fafc')
      dest.lineWidth = pad
      dest.strokeRect(x + pad / 2, y + pad / 2, w - pad, h - pad)
      dest.restore()
    } else if (item.id === 'fx-filmborder') {
      /**
       * 边宽按短边归一化。原来 `width` 是裸像素（16..72，默认 36），
       * 于是同一个数值在 1080p 上是明显的胶片边，在 4K 上只有一半相对宽度、
       * 在 540p 预览上又粗得盖住画面 —— 预览和成片长得不一样。
       *
       * 换算基准取 1080：让老工程里存的数值在 1080p 下保持原样，不改变既有成品的观感。
       */
      const values = valuesOf(item)
      const pad = (numParam(values, 'width', 36) / 1080) * Math.min(w, h)
      dest.save()
      dest.setTransform(1, 0, 0, 1, 0, 0)
      // 和 fx-frame 一样显式复位：这两项原来漏了，会被上一层的 alpha/blur 污染
      dest.globalCompositeOperation = 'source-over'
      dest.globalAlpha = 1
      dest.filter = 'none'
      dest.fillStyle = '#111111'
      dest.fillRect(x, y, w, pad)
      dest.fillRect(x, y + h - pad, w, pad)
      dest.fillStyle = '#f8fafc'
      const hole = Math.max(2, pad * 0.28)
      for (let px = x + pad; px < x + w - pad; px += hole * 2.2) {
        dest.fillRect(px, y + pad * 0.28, hole, hole)
        dest.fillRect(px, y + h - pad * 0.28 - hole, hole, hole)
      }
      dest.restore()
    } else if (item.id === 'fx-binocular') {
      paintBinocular(dest, work, box, valuesOf(item))
    }
  }
}

export function paintMoreThumb(ctx: CanvasRenderingContext2D, id: string, width: number, height: number): boolean {
  const pad = Math.min(width, height) * 0.16
  const fill = (color: string): void => {
    ctx.fillStyle = color
    ctx.fillRect(pad, pad, width - pad * 2, height - pad * 2)
  }
  if (id === 'fx-kaleido') {
    ctx.fillStyle = '#15171c'
    ctx.fillRect(0, 0, width, height)
    ctx.fillStyle = '#38bdf8'
    for (let i = 0; i < 6; i += 1) {
      ctx.save()
      ctx.translate(width / 2, height / 2)
      ctx.rotate((i * Math.PI) / 3)
      ctx.beginPath()
      ctx.moveTo(0, 0)
      ctx.lineTo(width * 0.28, -8)
      ctx.lineTo(width * 0.28, 8)
      ctx.closePath()
      ctx.fillStyle = i % 2 ? '#f59e0b' : '#a78bfa'
      ctx.fill()
      ctx.restore()
    }
    return true
  }
  const colors: Record<string, string> = {
    'fx-tile': '#22d3ee',
    'fx-fisheye': '#fb923c',
    'fx-swirl': '#c084fc',
    'fx-ripple': '#38bdf8',
    'fx-bulge': '#f472b6',
    'fx-pinch': '#818cf8',
    'fx-glitch': '#f43f5e',
    'fx-vhs': '#a3e635',
    'fx-crt': '#4ade80',
    'fx-sketch': '#e5e7eb',
    'fx-cartoon': '#fbbf24',
    'fx-thermal': '#ef4444',
    'fx-infrared': '#fb7185',
    'fx-spotlight': '#fde68a',
    'fx-halftone': '#94a3b8',
    'fx-neon': '#22d3ee',
    'fx-tilt': '#67e8f9',
    'fx-frost': '#e0f2fe',
    'fx-prism': '#c084fc',
    'fx-oldfilm': '#d6b07c',
    'fx-lightleak': '#fb923c',
    'fx-comic': '#facc15',
    'fx-polar': '#60a5fa',
    'fx-bloom': '#fde68a',
    'fx-temperature': '#fb923c',
    'fx-gamma': '#e2e8f0',
    'fx-highlights': '#fef3c7',
    'fx-lift': '#334155',
    'fx-clarity': '#cbd5e1',
    'fx-fade': '#d6d3d1',
    'fx-cinematic': '#0d9488',
    'fx-cyberpunk': '#d946ef',
    'fx-lomo': '#65a30d',
    'fx-xray': '#67e8f9',
    'fx-underwater': '#0ea5e9',
    'fx-oilpaint': '#c2410c',
    'fx-crystallize': '#a78bfa',
    'fx-motionblur': '#94a3b8',
    'fx-radialblur': '#7dd3fc',
    'fx-zoomblur': '#38bdf8',
    'fx-quadmirror': '#f472b6',
    'fx-tunnel': '#6366f1',
    'fx-slice': '#f43f5e',
    'fx-led': '#22c55e',
    'fx-gameboy': '#4ade80',
    'fx-tritone': '#fb7185',
    'fx-channelswap': '#f59e0b',
    'fx-dream': '#fbcfe8',
    'fx-anamorphic': '#93c5fd',
    'fx-frame': '#f8fafc',
    'fx-dehaze': '#bae6fd',
    'fx-splittone': '#fb923c',
    'fx-crossprocess': '#84cc16',
    'fx-moonlight': '#818cf8',
    'fx-sunset': '#f97316',
    'fx-pastel': '#f9a8d4',
    'fx-metallic': '#cbd5e1',
    'fx-ice': '#7dd3fc',
    'fx-matrix': '#22c55e',
    'fx-noir': '#111827',
    'fx-isolate': '#ef4444',
    'fx-equalize': '#e5e7eb',
    'fx-barrel': '#f59e0b',
    'fx-pincushion': '#a78bfa',
    'fx-echo': '#94a3b8',
    'fx-hologram': '#22d3ee',
    'fx-fog': '#cbd5e1',
    'fx-popart': '#f43f5e',
    'fx-blueprint': '#1d4ed8',
    'fx-radialchroma': '#e879f9',
    'fx-watercolor': '#93c5fd',
    'fx-hexcell': '#34d399',
    'fx-security': '#6b7280',
    'fx-filmborder': '#1f2937',
    'fx-binocular': '#0f172a',
    'fx-godrays': '#fde68a'
  }
  if (!colors[id]) return false
  ctx.fillStyle = '#15171c'
  ctx.fillRect(0, 0, width, height)
  fill(colors[id])
  if (id === 'fx-glitch') {
    ctx.fillStyle = '#22d3ee'
    ctx.fillRect(pad, height * 0.4, width - pad * 2, 4)
  }
  if (id === 'fx-spotlight') {
    const g = ctx.createRadialGradient(width / 2, height / 2, 4, width / 2, height / 2, width / 2)
    g.addColorStop(0, 'rgba(255,255,255,0.35)')
    g.addColorStop(1, 'rgba(0,0,0,0.65)')
    ctx.fillStyle = g
    ctx.fillRect(pad, pad, width - pad * 2, height - pad * 2)
  }
  if (id === 'fx-binocular') {
    // 原来只是一块纯色，用户在效果库里根本看不出这是什么。
    // 画成「黑镜筒 + 两个相交目镜」—— 顺便也是这次修复的视觉验证：
    // 两圆相交处必须是通透的，出现黑块就说明挖洞又退回路径填充了。
    const side = Math.min(width, height)
    const r = side * 0.3
    const cy = height / 2
    const cx = width / 2
    const centers = [cx - r * 0.62, cx + r * 0.62]
    ctx.fillStyle = '#05070c'
    ctx.fillRect(pad, pad, width - pad * 2, height - pad * 2)
    ctx.save()
    ctx.beginPath()
    for (const ex of centers) {
      ctx.moveTo(ex + r, cy)
      ctx.arc(ex, cy, r, 0, Math.PI * 2)
    }
    ctx.clip()
    const view = ctx.createLinearGradient(0, cy - r, 0, cy + r)
    view.addColorStop(0, '#7dd3fc')
    view.addColorStop(1, '#0369a1')
    ctx.fillStyle = view
    ctx.fillRect(0, 0, width, height)
    for (const ex of centers) {
      const vig = ctx.createRadialGradient(ex, cy, r * 0.45, ex, cy, r)
      vig.addColorStop(0, 'rgba(0,0,0,0)')
      vig.addColorStop(1, 'rgba(0,0,0,0.6)')
      ctx.fillStyle = vig
      ctx.fillRect(ex - r, cy - r, r * 2, r * 2)
    }
    ctx.restore()
  }
  return true
}
