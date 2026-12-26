/**
 * 人物叙事 大词上的水珠波点：每颗整个落在笔画里面，按球冠水滴算折射和光。
 * 光从左上来：左上一块硬高光，透过水珠的光聚到右下内沿（焦散），迎光一侧内沿发暗；
 * 水珠当小透镜，看到的是倒过来收拢的字面渐变；右下在字面上落一小块软影。
 */
import { clamp01 } from './fxWgKit'

export type DropStyle = {
  /** 字面渐变两端（折射看到的就是它） */
  top: string
  bottom: string
  horizontal?: boolean
  /** 暗部和落影的颜色 */
  shade: string
  density: number
  size: number
  refract: number
  shine: number
  shadow: number
}
/** 画布像素 */
export type Drop = { x: number; y: number; rx: number; ry: number }
type RGB = [number, number, number]

const rgb = (hex: string, fallback: RGB): RGB => {
  const m = /^#?([0-9a-f]{6}|[0-9a-f]{3})/i.exec(hex.trim())
  if (!m) return fallback
  const s = m[1]!.length === 3 ? m[1]!.replace(/./g, '$&$&') : m[1]!
  const n = parseInt(s, 16)
  return [n >> 16, (n >> 8) & 255, n & 255]
}
const smooth = (a: number, b: number, x: number): number => {
  const t = clamp01((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}
const unit3 = (x: number, y: number, z: number): [number, number, number] => {
  const l = Math.hypot(x, y, z)
  return [x / l, y / l, z / l]
}
const random = (seed: number): (() => number) => {
  let a = seed || 1
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// 接触角约 72° 的球冠（底圆半径为 1）
const ANGLE = (72 * Math.PI) / 180
const SPHERE = 1 / Math.sin(ANGLE)
const SINK = SPHERE * Math.cos(ANGLE)
const ETA = 1 / 1.333
const LIGHT = unit3(-0.5, -0.65, 0.58)
const HALF = unit3(LIGHT[0], LIGHT[1], LIGHT[2] + 1)
/** 高光小椭圆的朝向 */
const TILT = (-40 * Math.PI) / 180

/** 在字面里挑水珠的位置：大的先放，整颗（带一点边距）都要在笔画里，彼此不挨 */
function place(alpha: Uint8ClampedArray, W: number, H: number, box: { x: number; y: number; w: number; h: number }, px: number, seed: number, s: DropStyle): Drop[] {
  const next = random(seed)
  const base = px * 0.037 * s.size
  const want = Math.min(400, Math.round((s.density * box.w * box.h * 13) / (px * px)))
  const radii = Array.from({ length: want }, () => base * (0.45 + 1.35 * next() ** 2)).sort((a, b) => b - a)
  const solid = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < W && y < H && alpha[(Math.floor(y) * W + Math.floor(x)) * 4 + 3]! > 240
  const out: Drop[] = []
  for (const wanted of radii) {
    // 笔画窄、放不下的就缩小再找，不整颗丢掉
    let r = wanted
    for (let tries = 1; tries <= 150; tries++) {
      if (tries % 50 === 0) r *= 0.82
      const x = box.x + next() * box.w
      const y = box.y + next() * box.h
      const ry = r * (1.03 + 0.12 * next())
      if (!solid(x, y) || out.some((o) => Math.hypot(o.x - x, o.y - y) < (o.rx + r) * 1.3 + 2)) continue
      const pad = Math.max(1, r * 0.12)
      let inside = true
      for (let i = 0; inside && i < 16; i++) {
        const a = (i / 16) * Math.PI * 2
        inside = solid(x + Math.cos(a) * (r + pad), y + Math.sin(a) * (ry + pad))
      }
      if (!inside) continue
      out.push({ x, y, rx: r, ry })
      break
    }
  }
  return out
}

/** 一颗水珠逐像素写进 data */
function shadeDrop(data: Uint8ClampedArray, W: number, H: number, d: Drop, along: number, s: DropStyle, top: RGB, bottom: RGB, shade: RGB): void {
  const depth = 3.2 * s.refract
  const bend = Math.min(1, s.refract)
  const edge = Math.min(d.rx, d.ry)
  for (let y = Math.max(0, Math.floor(d.y - d.ry - 1)); y <= Math.min(H - 1, Math.ceil(d.y + d.ry + 1)); y++) {
    for (let x = Math.max(0, Math.floor(d.x - d.rx - 1)); x <= Math.min(W - 1, Math.ceil(d.x + d.rx + 1)); x++) {
      let u = (x + 0.5 - d.x) / d.rx
      let v = (y + 0.5 - d.y) / d.ry
      const far = Math.hypot(u, v)
      const cover = clamp01((1 - far) * edge + 0.5)
      if (cover <= 0) continue
      if (far > 1) {
        u /= far
        v /= far
      }
      const r = Math.min(1, far)
      const zs = Math.sqrt(SPHERE * SPHERE - r * r)
      const nx = u / SPHERE
      const ny = v / SPHERE
      const nz = zs / SPHERE
      // 斯涅尔折射：视线进水后偏向球心，再走到字面上
      const k = ETA * nz - Math.sqrt(1 - ETA * ETA * (1 - nz * nz))
      const run = (zs - SINK + depth) / (ETA - k * nz)
      const seen = s.horizontal ? u + k * nx * run : v + k * ny * run
      const t = clamp01(along + seen * 0.9 * bend)
      const c: RGB = [top[0] + (bottom[0] - top[0]) * t, top[1] + (bottom[1] - top[1]) * t, top[2] + (bottom[2] - top[2]) * t]
      const mix = (to: RGB, k2: number): void => {
        if (k2 <= 0) return
        const q = Math.min(1, k2)
        c[0] += (to[0] - c[0]) * q
        c[1] += (to[1] - c[1]) * q
        c[2] += (to[2] - c[2]) * q
      }
      const white: RGB = [255, 255, 255]
      const facing = -(u * 0.6 + v * 0.8)
      mix(shade, smooth(-0.1, 0.9, facing) * smooth(0.1, 0.95, r) * 0.72)
      mix(white, smooth(0.1, 0.85, -facing) * smooth(0.28, 0.72, r) * (1 - smooth(0.84, 0.99, r)) * 0.78)
      mix(shade, smooth(0.78, 1, r) * (0.66 - 0.4 * smooth(0, 0.9, v)))
      const du = u + 0.36
      const dv = v + 0.44
      const a = du * Math.cos(TILT) - dv * Math.sin(TILT)
      const b = du * Math.sin(TILT) + dv * Math.cos(TILT)
      const window = clamp01((1 - (a / 0.27) ** 2 - (b / 0.16) ** 2) * 2.4)
      const gloss = Math.max(0, nx * HALF[0] + ny * HALF[1] + nz * HALF[2]) ** 40
      mix(white, (window + gloss * 0.3) * s.shine)
      mix(white, clamp01((1 - ((u - 0.4) ** 2 + (v - 0.54) ** 2) / 0.014) * 2) * 0.75 * s.shine)
      const i = (y * W + x) * 4
      data[i] = c[0]
      data[i + 1] = c[1]
      data[i + 2] = c[2]
      data[i + 3] = Math.max(data[i + 3]!, cover * 255)
    }
  }
}

/** 在已经填好色的字面层上加水珠；box = 字的墨迹框。返回每颗的位置（扫光时水珠里跟着闪） */
export function paintDrops(layer: HTMLCanvasElement, box: { x: number; y: number; w: number; h: number }, px: number, seed: number, s: DropStyle): Drop[] {
  const g = layer.getContext('2d')
  if (!g || s.density <= 0) return []
  const W = layer.width
  const H = layer.height
  const drops = place(g.getImageData(0, 0, W, H).data, W, H, box, px, seed, s)
  if (!drops.length) return drops
  const shade = rgb(s.shade, [0, 0, 0])
  g.save()
  g.globalCompositeOperation = 'source-atop'
  if (s.shadow > 0) {
    for (const d of drops) {
      const cx = d.x + d.rx * 0.24
      const cy = d.y + d.ry * 0.36
      const soft = g.createRadialGradient(cx, cy, d.rx * 0.55, cx, cy, d.rx * 1.32)
      soft.addColorStop(0, `rgba(${shade[0] >> 1},${shade[1] >> 1},${shade[2] >> 1},${clamp01(s.shadow).toFixed(3)})`)
      soft.addColorStop(1, `rgba(${shade[0] >> 1},${shade[1] >> 1},${shade[2] >> 1},0)`)
      g.fillStyle = soft
      g.fillRect(cx - d.rx * 1.4, cy - d.rx * 1.4, d.rx * 2.8, d.rx * 2.8)
    }
  }
  const over = document.createElement('canvas')
  over.width = W
  over.height = H
  const o = over.getContext('2d')
  if (o) {
    const img = o.createImageData(W, H)
    const top = rgb(s.top, [255, 255, 255])
    const bottom = rgb(s.bottom, top)
    for (const d of drops) shadeDrop(img.data, W, H, d, clamp01(s.horizontal ? (d.x - box.x) / box.w : (d.y - box.y) / box.h), s, top, bottom, shade)
    o.putImageData(img, 0, 0)
    g.drawImage(over, 0, 0)
  }
  g.restore()
  return drops
}
