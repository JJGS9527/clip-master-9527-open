/**
 * intro3d-kit.js —— 三维片头引擎（intro3d.js）的公用小工具：缓动、确定性随机、程序生成的真材质贴图
 * （颜色 + 法线 + 粗糙度：皮纹、金属、木纹、碳纤维、帆布、台呢、软木、切割垫、大理石…）、圆角形状、
 * 挤出几何体按「正面 / 背面 / 侧面」分组、文字、素材按比例裁切。
 *
 * 全部确定性（同一个 seed 画出来一模一样），不碰 Math.random / Date。只在 intro3d*.js 里用。
 */
import * as THREE from 'three'

export const TAU = Math.PI * 2
export const DEG = Math.PI / 180
export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
export const clamp01 = (v) => clamp(v, 0, 1)
export const lerp = (a, b, k) => a + (b - a) * k
/** t 在 [a, b] 里走到哪了（0..1） */
export const seg = (t, a, b) => clamp01((t - a) / Math.max(1e-6, b - a))
export const smooth = (x) => {
  const t = clamp01(x)
  return t * t * (3 - 2 * t)
}
export const easeIn = (x) => Math.pow(clamp01(x), 3)
export const easeOut = (x) => 1 - Math.pow(1 - clamp01(x), 3)
export const easeOut5 = (x) => 1 - Math.pow(1 - clamp01(x), 5)
export const easeInOut = (x) => {
  const t = clamp01(x)
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}
export const easeInOut5 = (x) => {
  const t = clamp01(x)
  return t < 0.5 ? 16 * Math.pow(t, 5) : 1 - Math.pow(-2 * t + 2, 5) / 2
}
export const easeOutBack = (x, s = 1.70158) => {
  const t = clamp01(x) - 1
  return 1 + (s + 1) * t * t * t + s * t * t
}
/** 落地弹两下（0..1 → 0..1，最后停在 1） */
export const easeOutBounce = (x) => {
  const t = clamp01(x)
  const n = 7.5625
  const d = 2.75
  if (t < 1 / d) return n * t * t
  if (t < 2 / d) return n * (t - 1.5 / d) * (t - 1.5 / d) + 0.75
  if (t < 2.5 / d) return n * (t - 2.25 / d) * (t - 2.25 / d) + 0.9375
  return n * (t - 2.625 / d) * (t - 2.625 / d) + 0.984375
}
/** 一下凸起（0 → 1 → 0） */
export const bump = (x) => {
  const t = clamp01(x)
  return Math.sin(Math.PI * t)
}

/** 确定性哈希 → [0, 1) */
export function hash(a, b = 0, c = 0) {
  let h = Math.imul((a | 0) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul((b | 0) + 0x7f4a7c15, 0xc2b2ae35) ^ Math.imul((c | 0) + 0x165667b1, 0x27d4eb2f)
  h ^= h >>> 15
  h = Math.imul(h, 0x2c1b3c6d)
  h ^= h >>> 12
  h = Math.imul(h, 0x297a2d39)
  h ^= h >>> 15
  return (h >>> 0) / 4294967296
}
/** 带种子的随机数发生器（mulberry32） */
export function rng(seed) {
  let a = (seed >>> 0) || 1
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
/** 平滑的一维噪声（手持晃动、光扫） */
export function noise1(x, seed = 0) {
  const i = Math.floor(x)
  const f = x - i
  const a = hash(i, seed, 11) * 2 - 1
  const b = hash(i + 1, seed, 11) * 2 - 1
  return lerp(a, b, f * f * (3 - 2 * f))
}

// ── 画布 / 贴图 ────────────────────────────────────────────────────

export function mkCanvas(w, h) {
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(w))
  c.height = Math.max(1, Math.round(h))
  return c
}
export function ctx2d(c) {
  const g = c.getContext('2d')
  if ('imageSmoothingQuality' in g) g.imageSmoothingQuality = 'high'
  return g
}
/** 画布 → 贴图。color = 颜色贴图（sRGB）；数据贴图（法线 / 粗糙度）传 color:false */
export function canvasTex(c, o = {}) {
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = o.color === false ? THREE.NoColorSpace : THREE.SRGBColorSpace
  if (o.repeat) {
    t.wrapS = THREE.RepeatWrapping
    t.wrapT = THREE.RepeatWrapping
    t.repeat.set(o.repeat[0], o.repeat[1])
  }
  t.anisotropy = o.aniso === undefined ? 8 : o.aniso
  if (o.mip === false) {
    t.generateMipmaps = false
    t.minFilter = THREE.LinearFilter
  }
  t.needsUpdate = true
  return t
}

/** 可平铺的值噪声（period 个格子一循环；periodY 不给就和 x 一样） */
function valueNoise(seed) {
  return (x, y, period, periodY) => {
    const xi = Math.floor(x)
    const yi = Math.floor(y)
    const xf = x - xi
    const yf = y - yi
    const P = period || 1e9
    const Q = periodY || P
    const m = (v) => ((v % P) + P) % P
    const my = (v) => ((v % Q) + Q) % Q
    const v00 = hash(m(xi), my(yi), seed)
    const v10 = hash(m(xi + 1), my(yi), seed)
    const v01 = hash(m(xi), my(yi + 1), seed)
    const v11 = hash(m(xi + 1), my(yi + 1), seed)
    const u = xf * xf * (3 - 2 * xf)
    const v = yf * yf * (3 - 2 * yf)
    return lerp(lerp(v00, v10, u), lerp(v01, v11, u), v)
  }
}
/** 分形噪声：size×size 的格子里平铺，cells = 基础格子数 */
function fbmField(size, cells, oct, seed, gain = 0.5) {
  const n = valueNoise(seed)
  const out = new Float32Array(size * size)
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      let a = 1
      let f = cells
      let s = 0
      let norm = 0
      for (let o = 0; o < oct; o += 1) {
        s += a * n((x / size) * f, (y / size) * f, f)
        norm += a
        a *= gain
        f *= 2
      }
      out[y * size + x] = s / norm
    }
  }
  return out
}
/** Worley（细胞）噪声：返回 F1、F2 距离（按格子边长归一）和格子 id，平铺 */
function worleyField(size, cells, seed, jitter = 0.9) {
  const f1 = new Float32Array(size * size)
  const f2 = new Float32Array(size * size)
  const id = new Float32Array(size * size)
  const pts = []
  for (let gy = 0; gy < cells; gy += 1) {
    for (let gx = 0; gx < cells; gx += 1) pts.push([gx + 0.5 + (hash(gx, gy, seed) - 0.5) * jitter, gy + 0.5 + (hash(gx, gy, seed + 7) - 0.5) * jitter])
  }
  for (let y = 0; y < size; y += 1) {
    const py = (y / size) * cells
    const gy0 = Math.floor(py)
    for (let x = 0; x < size; x += 1) {
      const px = (x / size) * cells
      const gx0 = Math.floor(px)
      let d1 = 9
      let d2 = 9
      let best = 0
      for (let oy = -1; oy <= 1; oy += 1) {
        for (let ox = -1; ox <= 1; ox += 1) {
          const gx = gx0 + ox
          const gy = gy0 + oy
          const wx = ((gx % cells) + cells) % cells
          const wy = ((gy % cells) + cells) % cells
          const p = pts[wy * cells + wx]
          const dx = gx - wx + p[0] - px
          const dy = gy - wy + p[1] - py
          const d = Math.sqrt(dx * dx + dy * dy)
          if (d < d1) {
            d2 = d1
            d1 = d
            best = wy * cells + wx
          } else if (d < d2) d2 = d
        }
      }
      const k = y * size + x
      f1[k] = d1
      f2[k] = d2
      id[k] = hash(best, seed, 3)
    }
  }
  return { f1, f2, id }
}
/** 高度场 → 法线贴图画布（切线空间，平铺取邻居） */
function normalCanvas(h, size, strength) {
  const c = mkCanvas(size, size)
  const g = c.getContext('2d')
  const im = g.createImageData(size, size)
  const d = im.data
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const l = h[y * size + ((x - 1 + size) % size)]
      const r = h[y * size + ((x + 1) % size)]
      const u = h[((y - 1 + size) % size) * size + x]
      const b = h[((y + 1) % size) * size + x]
      let nx = (l - r) * strength
      let ny = (b - u) * strength
      let nz = 1
      const len = Math.hypot(nx, ny, nz)
      nx /= len
      ny /= len
      nz /= len
      const k = (y * size + x) * 4
      d[k] = (nx * 0.5 + 0.5) * 255
      d[k + 1] = (ny * 0.5 + 0.5) * 255
      d[k + 2] = (nz * 0.5 + 0.5) * 255
      d[k + 3] = 255
    }
  }
  g.putImageData(im, 0, 0)
  return c
}
/** 每个像素给一个颜色（rgb 0..255）和粗糙度（0..1） → 颜色画布 + 粗糙度画布（G 通道，three 读 G） */
function paint(size, fn) {
  const col = mkCanvas(size, size)
  const rough = mkCanvas(size, size)
  const cg = col.getContext('2d')
  const rg = rough.getContext('2d')
  const ci = cg.createImageData(size, size)
  const ri = rg.createImageData(size, size)
  const out = [0, 0, 0, 0.5]
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      fn(x, y, y * size + x, out)
      const k = (y * size + x) * 4
      ci.data[k] = clamp(out[0], 0, 255)
      ci.data[k + 1] = clamp(out[1], 0, 255)
      ci.data[k + 2] = clamp(out[2], 0, 255)
      ci.data[k + 3] = 255
      const r = clamp(out[3], 0, 1) * 255
      ri.data[k] = r
      ri.data[k + 1] = r
      ri.data[k + 2] = r
      ri.data[k + 3] = 255
    }
  }
  cg.putImageData(ci, 0, 0)
  rg.putImageData(ri, 0, 0)
  return { col, rough }
}
const hexRgb = (hex) => {
  const h = String(hex).replace('#', '')
  const v = h.length === 3 ? h.split('').map((c) => c + c).join('') : h
  return [parseInt(v.slice(0, 2), 16), parseInt(v.slice(2, 4), 16), parseInt(v.slice(4, 6), 16)]
}
const mixRgb = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)]

const LEATHER = {
  'leather-black': { c: '#1a1918', c2: '#0c0b0b', cells: 30, rough: 0.62 },
  'leather-brown': { c: '#5a3520', c2: '#2e190c', cells: 26, rough: 0.58 },
  'leather-tan': { c: '#a8784a', c2: '#6e4724', cells: 26, rough: 0.6 },
  'leather-red': { c: '#8e1c1c', c2: '#4e0a0c', cells: 28, rough: 0.55 },
  'leather-green': { c: '#24402e', c2: '#0f2016', cells: 28, rough: 0.6 },
  'leather-navy': { c: '#1c2a46', c2: '#0b1222', cells: 28, rough: 0.6 },
  'leather-pink': { c: '#d89aa6', c2: '#a8606e', cells: 28, rough: 0.58 },
  vulcanite: { c: '#121212', c2: '#080808', cells: 54, rough: 0.74 },
  cracked: { c: '#4e3424', c2: '#26170e', cells: 22, rough: 0.7 }
}

/**
 * 机身 / 桌面材质：返回 { map, normalMap, roughnessMap, metalness, roughness, clearcoat, normalScale, tile（每多少世界单位一块）, envIntensity }。
 * 贴图都是可平铺的 512（木纹 / 金属拉丝按方向拉长）。
 */
export function makeSurface(key, seed = 1) {
  const S = 512
  const L = LEATHER[key]
  if (L) {
    const w = worleyField(S, L.cells, seed + 1)
    const fine = fbmField(S, 48, 2, seed + 2)
    const crack = key === 'cracked' ? worleyField(S, 7, seed + 9, 1) : null
    const height = new Float32Array(S * S)
    const base = hexRgb(L.c)
    const deep = hexRgb(L.c2)
    const { col, rough } = paint(S, (x, y, k, o) => {
      // 荔枝纹：每个细胞是一个小鼓包，细胞边是凹下去的褶
      const edge = clamp01((w.f2[k] - w.f1[k]) * 3.2)
      let hgt = Math.sqrt(edge) * 0.8 + fine[k] * 0.2
      let cr = 0
      if (crack) {
        const ce = crack.f2[k] - crack.f1[k]
        cr = ce < 0.035 ? 1 - ce / 0.035 : 0
        hgt -= cr * 0.6
      }
      height[k] = hgt
      const tone = 0.78 + 0.22 * hgt + (w.id[k] - 0.5) * 0.08
      const c = mixRgb(deep, base, clamp01(tone))
      const dry = crack ? mixRgb(c, [176, 150, 120], cr * 0.7) : c
      o[0] = dry[0]
      o[1] = dry[1]
      o[2] = dry[2]
      o[3] = L.rough + (1 - edge) * 0.18 + cr * 0.2
    })
    return { col, rough, normal: normalCanvas(height, S, key === 'vulcanite' ? 3.2 : 4.5), metalness: 0, roughness: 1, clearcoat: key === 'leather-pink' || key === 'leather-red' ? 0.15 : 0.05, normalScale: 1, tile: key === 'vulcanite' ? 0.55 : 0.8, env: 0.55 }
  }
  if (key === 'lizard') {
    const w = worleyField(S, 12, seed + 3, 0.7)
    const fine = fbmField(S, 32, 2, seed + 4)
    const height = new Float32Array(S * S)
    const a = hexRgb('#6b5a2c')
    const b = hexRgb('#2f2612')
    const { col, rough } = paint(S, (x, y, k, o) => {
      const groove = clamp01((w.f2[k] - w.f1[k]) * 5)
      const dome = 1 - clamp01(w.f1[k] * 1.4)
      height[k] = Math.sqrt(groove) * 0.75 + dome * 0.15 + fine[k] * 0.1
      const c = mixRgb(b, a, clamp01(0.35 + 0.65 * groove * (0.7 + w.id[k] * 0.5)))
      o[0] = c[0]
      o[1] = c[1]
      o[2] = c[2]
      o[3] = 0.42 + (1 - groove) * 0.3
    })
    return { col, rough, normal: normalCanvas(height, S, 5), metalness: 0, roughness: 1, clearcoat: 0.35, normalScale: 1, tile: 0.9, env: 0.7 }
  }
  if (key === 'crinkle') {
    const n = fbmField(S, 40, 3, seed + 5, 0.55)
    const height = new Float32Array(S * S)
    const { col, rough } = paint(S, (x, y, k, o) => {
      const r = 1 - Math.abs(n[k] * 2 - 1)
      height[k] = r * r
      const v = 18 + r * 14
      o[0] = v
      o[1] = v
      o[2] = v + 1
      o[3] = 0.42 + (1 - r) * 0.25
    })
    return { col, rough, normal: normalCanvas(height, S, 6), metalness: 0.1, roughness: 1, clearcoat: 0.25, normalScale: 1, tile: 0.35, env: 0.8 }
  }
  if (key === 'aluminum' || key === 'chrome' || key === 'gunmetal') {
    const brushed = key === 'aluminum'
    const n = valueNoise(seed + 6)
    const mott = fbmField(S, 6, 3, seed + 7)
    const height = new Float32Array(S * S)
    const tint = key === 'aluminum' ? [205, 208, 212] : key === 'chrome' ? [236, 238, 242] : [92, 96, 102]
    const { col, rough } = paint(S, (x, y, k, o) => {
      // 拉丝：横向拉长的细噪声
      const s = brushed ? n((x / S) * 4, (y / S) * 420, 0) * 0.7 + n((x / S) * 9, (y / S) * 900, 0) * 0.3 : mott[k]
      height[k] = s
      const v = brushed ? 0.9 + s * 0.12 : key === 'gunmetal' ? 0.85 + mott[k] * 0.25 : 0.98 + s * 0.04
      o[0] = tint[0] * v
      o[1] = tint[1] * v
      o[2] = tint[2] * v
      o[3] = key === 'chrome' ? 0.05 + s * 0.04 : brushed ? 0.28 + s * 0.14 : 0.36 + mott[k] * 0.2
    })
    return { col, rough, normal: normalCanvas(height, S, brushed ? 1.6 : key === 'gunmetal' ? 1.2 : 0.3), metalness: 1, roughness: 1, clearcoat: 0, normalScale: 1, tile: brushed ? 1.6 : 1.2, env: 1.1 }
  }
  if (key === 'walnut' || key === 'wood') {
    const n = valueNoise(seed + 8)
    const height = new Float32Array(S * S)
    const dark = key === 'walnut' ? hexRgb('#2a170c') : hexRgb('#6e4527')
    const light = key === 'walnut' ? hexRgb('#6b4227') : hexRgb('#c08e5a')
    // 横着铺的木板：每块板自己一套纹理（年轮细线 + 顺着板长的细纹），板缝、板头接缝
    const planks = key === 'wood' ? 5 : 3
    const { col, rough } = paint(S, (x, y, k, o) => {
      const u = x / S
      const v = y / S
      const pi = Math.floor(v * planks)
      const pv = v * planks - pi
      const off = hash(pi, seed, 5)
      const warp = n(u * 3 + off * 10, pv * 2 + pi * 3, 3, 1e9) * 1.6 + n(u * 8 + off * 5, pv * 5, 8, 1e9) * 0.35
      const lines = Math.abs(Math.sin((pv * 5.5 + warp) * Math.PI))
      const ring = Math.pow(lines, 0.4)
      const streak = n(u * 4 + off * 9, v * 140, 4, 140)
      const knot = Math.max(0, 1 - Math.hypot((u - ((off * 7.3) % 1)) * 6, (pv - 0.5) * 3)) * (off > 0.6 ? 1 : 0)
      const seamV = Math.min(pv, 1 - pv) * (S / planks)
      const joint = Math.abs(((u + off) % 1) - 0.5) * S
      const seam = Math.min(1, seamV / 1.6) * Math.min(1, joint / 1.4)
      const g = 0.5 * ring + 0.32 * streak + 0.18 - knot * 0.5
      height[k] = g * 0.35 + (seam < 1 ? -(1 - seam) * 0.8 : 0)
      const c = mixRgb(dark, light, clamp01(0.18 + g * 0.72 + (off - 0.5) * 0.28))
      const sk = 0.4 + seam * 0.6
      o[0] = c[0] * sk
      o[1] = c[1] * sk
      o[2] = c[2] * sk
      o[3] = 0.48 + (1 - ring) * 0.18
    })
    return { col, rough, normal: normalCanvas(height, S, 2), metalness: 0, roughness: 1, clearcoat: key === 'walnut' ? 0.5 : 0.25, normalScale: 1, tile: key === 'wood' ? 4.5 : 1.6, env: 0.45 }
  }
  if (key === 'carbon') {
    const height = new Float32Array(S * S)
    const tow = 32
    const { col, rough } = paint(S, (x, y, k, o) => {
      // 2×2 斜纹：每个丝束一个方向，丝束上有细纤维条纹
      const cx = Math.floor((x / S) * tow)
      const cy = Math.floor((y / S) * tow)
      const dirH = ((cx + cy) >> 1) % 2 === 0
      const fx = ((x / S) * tow) % 1
      const fy = ((y / S) * tow) % 1
      const along = dirH ? fy : fx
      const across = Math.sin(along * Math.PI)
      const fib = 0.5 + 0.5 * Math.sin((dirH ? fx : fy) * TAU * 6)
      height[k] = across * 0.8 + fib * 0.08
      const v = 14 + across * 26 + fib * 6
      o[0] = v
      o[1] = v
      o[2] = v + 3
      o[3] = 0.3 + (1 - across) * 0.2
    })
    return { col, rough, normal: normalCanvas(height, S, 3.5), metalness: 0.2, roughness: 1, clearcoat: 1, normalScale: 1, tile: 0.6, env: 0.9 }
  }
  if (key === 'canvas' || key === 'linen') {
    const fine = fbmField(S, 24, 3, seed + 10)
    const height = new Float32Array(S * S)
    const th = key === 'canvas' ? 96 : 128
    const base = key === 'canvas' ? hexRgb('#4a5236') : hexRgb('#cdbf9f')
    const { col, rough } = paint(S, (x, y, k, o) => {
      const wx = 0.5 + 0.5 * Math.sin((x / S) * th * TAU)
      const wy = 0.5 + 0.5 * Math.sin((y / S) * th * TAU)
      const over = ((Math.floor((x / S) * th) + Math.floor((y / S) * th)) & 1) === 0
      const h = over ? wx * 0.6 + wy * 0.25 : wy * 0.6 + wx * 0.25
      height[k] = h + fine[k] * 0.35
      const v = 0.82 + h * 0.18 + (fine[k] - 0.5) * 0.18
      o[0] = base[0] * v
      o[1] = base[1] * v
      o[2] = base[2] * v
      o[3] = 0.85
    })
    return { col, rough, normal: normalCanvas(height, S, 2.2), metalness: 0, roughness: 1, clearcoat: 0, normalScale: 1, tile: key === 'canvas' ? 0.8 : 1.6, env: 0.35 }
  }
  if (key === 'white' || key === 'cream') {
    const n = fbmField(S, 90, 2, seed + 11)
    const height = new Float32Array(S * S)
    const base = key === 'white' ? hexRgb('#ecebe6') : hexRgb('#e7d7b6')
    const { col, rough } = paint(S, (x, y, k, o) => {
      height[k] = n[k]
      const v = 0.95 + n[k] * 0.06
      o[0] = base[0] * v
      o[1] = base[1] * v
      o[2] = base[2] * v
      o[3] = 0.55 + n[k] * 0.15
    })
    return { col, rough, normal: normalCanvas(height, S, 1.6), metalness: 0, roughness: 1, clearcoat: 0.1, normalScale: 1, tile: 0.4, env: 0.6 }
  }
  // key 直接写 #rrggbb = 这个颜色的台呢（麻将自定义桌面颜色）
  const customFelt = /^#[0-9a-f]{6}$/i.test(String(key))
  if (customFelt || key === 'felt' || key === 'felt-red' || key === 'velvet' || key === 'felt-blue' || key === 'felt-deep') {
    const n = fbmField(S, 64, 4, seed + 12, 0.6)
    const height = new Float32Array(S * S)
    // felt-blue / felt-deep：麻将桌常见的蓝色台呢、麻将机那种深绿（intro3d-mahjong.js 用）
    const base = customFelt ? hexRgb(key) : key === 'felt' ? hexRgb('#1d5e3e') : key === 'felt-red' ? hexRgb('#5c1520') : key === 'felt-blue' ? hexRgb('#1c4c80') : key === 'felt-deep' ? hexRgb('#0f4730') : hexRgb('#141416')
    const { col, rough } = paint(S, (x, y, k, o) => {
      height[k] = n[k]
      const v = 0.85 + n[k] * 0.3
      o[0] = base[0] * v
      o[1] = base[1] * v
      o[2] = base[2] * v
      o[3] = 0.95
    })
    return { col, rough, normal: normalCanvas(height, S, 1.2), metalness: 0, roughness: 1, clearcoat: 0, normalScale: 1, tile: 1.2, env: 0.25, sheen: key === 'velvet' ? 0.6 : 0.3 }
  }
  if (key === 'cork') {
    const w = worleyField(S, 60, seed + 13, 1)
    const n = fbmField(S, 16, 3, seed + 14)
    const height = new Float32Array(S * S)
    const a = hexRgb('#b07a48')
    const b = hexRgb('#6a4224')
    const { col, rough } = paint(S, (x, y, k, o) => {
      const g = clamp01((w.f2[k] - w.f1[k]) * 4)
      height[k] = g * 0.7 + n[k] * 0.3
      const c = mixRgb(b, a, clamp01(0.3 + w.id[k] * 0.6 + g * 0.2))
      o[0] = c[0]
      o[1] = c[1]
      o[2] = c[2]
      o[3] = 0.9
    })
    return { col, rough, normal: normalCanvas(height, S, 3), metalness: 0, roughness: 1, clearcoat: 0, normalScale: 1, tile: 0.9, env: 0.3 }
  }
  if (key === 'mat') {
    const n = fbmField(S, 32, 2, seed + 15)
    const height = new Float32Array(S * S)
    const base = hexRgb('#25624a')
    const { col, rough } = paint(S, (x, y, k, o) => {
      // 每块 8 格细线、每 4 格一条粗线（切割垫）
      const fx = ((x / S) * 8) % 1
      const fy = ((y / S) * 8) % 1
      const thin = Math.min(fx, 1 - fx, fy, 1 - fy) < 0.012 ? 1 : 0
      const thick = Math.min((x / S) % 0.5, 0.5 - ((x / S) % 0.5), (y / S) % 0.5, 0.5 - ((y / S) % 0.5)) < 0.005 ? 1 : 0
      height[k] = n[k] * 0.4
      const line = Math.max(thin * 0.55, thick)
      const c = mixRgb(base.map((v) => v * (0.9 + n[k] * 0.15)), [210, 230, 218], line * 0.7)
      o[0] = c[0]
      o[1] = c[1]
      o[2] = c[2]
      o[3] = 0.7
    })
    return { col, rough, normal: normalCanvas(height, S, 1), metalness: 0, roughness: 1, clearcoat: 0, normalScale: 1, tile: 2.2, env: 0.35 }
  }
  if (key === 'slate') {
    const n = fbmField(S, 8, 5, seed + 16, 0.55)
    const height = new Float32Array(S * S)
    const { col, rough } = paint(S, (x, y, k, o) => {
      height[k] = n[k]
      const v = 36 + n[k] * 30
      o[0] = v
      o[1] = v + 2
      o[2] = v + 5
      o[3] = 0.6 + n[k] * 0.25
    })
    return { col, rough, normal: normalCanvas(height, S, 2), metalness: 0, roughness: 1, clearcoat: 0, normalScale: 1, tile: 2.4, env: 0.4 }
  }
  if (key === 'marble') {
    const n = valueNoise(seed + 17)
    const height = new Float32Array(S * S)
    const { col, rough } = paint(S, (x, y, k, o) => {
      const u = x / S
      const v = y / S
      let turb = 0
      let a = 1
      let f = 3
      for (let i = 0; i < 5; i += 1) {
        turb += a * Math.abs(n(u * f, v * f, f) * 2 - 1)
        a *= 0.5
        f *= 2
      }
      const vein = Math.pow(1 - Math.abs(Math.sin((u * 2 + v * 1.2 + turb * 0.9) * Math.PI)), 6)
      height[k] = 1 - vein * 0.2
      const c = mixRgb([236, 234, 230], [120, 118, 116], vein * 0.8)
      o[0] = c[0]
      o[1] = c[1]
      o[2] = c[2]
      o[3] = 0.18 + vein * 0.1
    })
    return { col, rough, normal: normalCanvas(height, S, 0.6), metalness: 0, roughness: 1, clearcoat: 0.4, normalScale: 1, tile: 3, env: 0.7 }
  }
  return makeSurface('leather-black', seed)
}

const surfaceCache = new Map()
/**
 * 材质（MeshPhysicalMaterial）：贴图按「每 tile 个世界单位一块」平铺（UV 用世界坐标的几何体直接用 repeat = 1 / tile）。
 * uvScale = 几何体的 UV 是几个世界单位一单位（ExtrudeGeometry 默认 1）。
 */
export function surfaceMaterial(key, seed = 1, o = {}) {
  const ck = `${key}|${seed}`
  let s = surfaceCache.get(ck)
  if (!s) {
    s = makeSurface(key, seed)
    surfaceCache.set(ck, s)
  }
  const rep = (o.uvScale || 1) / s.tile
  const map = canvasTex(s.col, { repeat: [rep, rep] })
  const normalMap = canvasTex(s.normal, { color: false, repeat: [rep, rep] })
  const roughnessMap = canvasTex(s.rough, { color: false, repeat: [rep, rep] })
  const m = new THREE.MeshPhysicalMaterial({
    map,
    normalMap,
    roughnessMap,
    roughness: s.roughness,
    metalness: s.metalness,
    clearcoat: s.clearcoat || 0,
    clearcoatRoughness: 0.35,
    envMapIntensity: s.env,
    sheen: s.sheen || 0,
    sheenRoughness: 0.8,
    sheenColor: new THREE.Color('#ffffff')
  })
  m.normalScale.set(s.normalScale * (o.normal || 1), s.normalScale * (o.normal || 1))
  return m
}

/** 饰条金属（亮铬 / 黑漆 / 黄铜 / 香槟金 / 枪灰 / 玫瑰金） */
export function trimMaterial(key) {
  const T = {
    chrome: { color: '#e9ebef', metalness: 1, roughness: 0.12 },
    black: { color: '#121214', metalness: 0.4, roughness: 0.35, clearcoat: 0.8 },
    brass: { color: '#c79a4a', metalness: 1, roughness: 0.28 },
    gold: { color: '#d8b77a', metalness: 1, roughness: 0.22 },
    gunmetal: { color: '#55595f', metalness: 1, roughness: 0.32 },
    rose: { color: '#e2a58e', metalness: 1, roughness: 0.22 }
  }[key] || { color: '#e9ebef', metalness: 1, roughness: 0.14 }
  return new THREE.MeshPhysicalMaterial({ color: new THREE.Color(T.color), metalness: T.metalness, roughness: T.roughness, clearcoat: T.clearcoat || 0, envMapIntensity: 1.2 })
}

// ── 形状 / 几何体 ──────────────────────────────────────────────────

/** 圆角矩形路径（x0,y0 左下 → x1,y1 右上），加进 path（Shape 或 Path） */
export function roundRect(path, x0, y0, x1, y1, r) {
  const rr = Math.max(0, Math.min(r, (x1 - x0) / 2, (y1 - y0) / 2))
  path.moveTo(x0 + rr, y0)
  path.lineTo(x1 - rr, y0)
  if (rr) path.quadraticCurveTo(x1, y0, x1, y0 + rr)
  path.lineTo(x1, y1 - rr)
  if (rr) path.quadraticCurveTo(x1, y1, x1 - rr, y1)
  path.lineTo(x0 + rr, y1)
  if (rr) path.quadraticCurveTo(x0, y1, x0, y1 - rr)
  path.lineTo(x0, y0 + rr)
  if (rr) path.quadraticCurveTo(x0, y0, x0 + rr, y0)
  return path
}
export function roundRectShape(x0, y0, x1, y1, r) {
  return roundRect(new THREE.Shape(), x0, y0, x1, y1, r)
}
export function roundRectHole(x0, y0, x1, y1, r) {
  return roundRect(new THREE.Path(), x0, y0, x1, y1, r)
}

/**
 * 挤出几何体重新分组：0 = 正面（法线朝 +z），1 = 背面（朝 −z），2 = 侧面 / 倒角。
 * uvFront(x, y) 给了就按位置重算正面 / 背面的 UV（拼图 / 扑克要把整张图贴在正面）。
 */
export function splitCaps(geo, uvFront) {
  const g = geo.index ? geo.toNonIndexed() : geo
  const pos = g.attributes.position
  const nor = g.attributes.normal
  const uv = g.attributes.uv
  const tri = pos.count / 3
  const buckets = [[], [], []]
  const a = new THREE.Vector3()
  const b = new THREE.Vector3()
  const c = new THREE.Vector3()
  for (let t = 0; t < tri; t += 1) {
    a.fromBufferAttribute(pos, t * 3)
    b.fromBufferAttribute(pos, t * 3 + 1)
    c.fromBufferAttribute(pos, t * 3 + 2)
    const n = b.clone().sub(a).cross(c.clone().sub(a))
    const len = n.length() || 1
    const nz = n.z / len
    buckets[nz > 0.9 ? 0 : nz < -0.9 ? 1 : 2].push(t)
  }
  const P = []
  const N = []
  const U = []
  const out = new THREE.BufferGeometry()
  let start = 0
  buckets.forEach((list, gi) => {
    for (const t of list) {
      for (let v = 0; v < 3; v += 1) {
        const i = t * 3 + v
        const x = pos.getX(i)
        const y = pos.getY(i)
        P.push(x, y, pos.getZ(i))
        N.push(nor.getX(i), nor.getY(i), nor.getZ(i))
        if (uvFront && gi < 2) {
          const q = uvFront(x, y, gi)
          U.push(q[0], q[1])
        } else U.push(uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0)
      }
    }
    out.addGroup(start, list.length * 3, gi)
    start += list.length * 3
  })
  out.setAttribute('position', new THREE.Float32BufferAttribute(P, 3))
  out.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3))
  out.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2))
  if (g !== geo) g.dispose()
  geo.dispose()
  return out
}

// ── 文字 ───────────────────────────────────────────────────────────

export const FONT_STACKS = {
  bold: { fam: '"Douyin Sans","Noto Sans SC","Microsoft YaHei","PingFang SC",sans-serif', w: 700 },
  display: { fam: '"Anton","Douyin Sans","Noto Sans SC","Microsoft YaHei",sans-serif', w: 400 },
  serif: { fam: '"Noto Serif SC","Cormorant Garamond","Source Han Serif SC","SimSun",serif', w: 900 },
  mono: { fam: '"JetBrains Mono","Noto Sans SC","Consolas",monospace', w: 600 },
  hand: { fam: '"Long Cang","Mr Dafoe","KaiTi",cursive', w: 400 },
  marker: { fam: '"LXGW Marker Gothic","ZCOOL KuaiLe","Noto Sans SC",sans-serif', w: 400 },
  sans: { fam: '"Noto Sans SC","Microsoft YaHei",sans-serif', w: 700 },
  plate: { fam: '"Unbounded","Anton","Noto Sans SC",sans-serif', w: 800 }
}
export function fontCss(kind, px, weight) {
  const F = FONT_STACKS[kind] || FONT_STACKS.bold
  return `${weight || F.w} ${Math.max(1, px).toFixed(1)}px ${F.fam}`
}
/** 一行字装进 maxW：从 px 往下缩，最小 minPx；返回实际字号 */
export function fitFont(g, text, kind, maxW, px, minPx, weight) {
  let s = px
  g.font = fontCss(kind, s, weight)
  const w = g.measureText(text).width
  if (w > maxW) s = Math.max(minPx, (s * maxW) / w)
  g.font = fontCss(kind, s, weight)
  return s
}
/** 长标题折两行（中文对半；西文按空格挑最匀的位置） */
export function splitLines(text, maxChars) {
  const s = String(text || '').trim()
  if (!s) return []
  if (s.includes('\n')) return s.split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 3)
  const chars = [...s]
  if (chars.length <= maxChars) return [s]
  if (/\s/.test(s)) {
    const parts = s.split(/\s+/)
    let best = 1
    let bestD = Infinity
    for (let i = 1; i < parts.length; i += 1) {
      const d = Math.abs(parts.slice(0, i).join(' ').length - parts.slice(i).join(' ').length)
      if (d < bestD) {
        bestD = d
        best = i
      }
    }
    return [parts.slice(0, best).join(' '), parts.slice(best).join(' ')]
  }
  const mid = Math.ceil(chars.length / 2)
  return [chars.slice(0, mid).join(''), chars.slice(mid).join('')]
}

// ── 素材 ───────────────────────────────────────────────────────────

/** 素材（图 / 视频帧 / 画布）按 focus 裁满 w × h 画进去 */
export function drawCover(g, src, x, y, w, h, focus) {
  if (!src) return
  const iw = src.videoWidth || src.naturalWidth || src.width || 1
  const ih = src.videoHeight || src.naturalHeight || src.height || 1
  const a = w / Math.max(1e-6, h)
  let sw = iw
  let sh = ih
  if (iw / ih > a) sw = ih * a
  else sh = iw / a
  const fx = focus ? focus[0] : 0.5
  const fy = focus ? focus[1] : 0.45
  const sx = clamp(fx * iw - sw / 2, 0, Math.max(0, iw - sw))
  const sy = clamp(fy * ih - sh / 2, 0, Math.max(0, ih - sh))
  try {
    g.drawImage(src, sx, sy, sw, sh, x, y, w, h)
  } catch (err) {
    g.fillStyle = '#444'
    g.fillRect(x, y, w, h)
  }
}
/** 贴图按比例裁满（cover）：设 repeat / offset。aspect = 要贴的那块的宽高比 */
export function coverTexture(tex, mediaAspect, aspect, focus) {
  const fx = focus ? focus[0] : 0.5
  const fy = focus ? focus[1] : 0.45
  if (mediaAspect > aspect) {
    const rx = aspect / mediaAspect
    tex.repeat.set(rx, 1)
    tex.offset.set(clamp(fx - rx / 2, 0, 1 - rx), 0)
  } else {
    const ry = mediaAspect / aspect
    tex.repeat.set(1, ry)
    tex.offset.set(0, clamp(1 - fy - ry / 2, 0, 1 - ry))
  }
  tex.wrapS = THREE.ClampToEdgeWrapping
  tex.wrapT = THREE.ClampToEdgeWrapping
  return tex
}
/**
 * 视频素材克隆出来的贴图：每帧都要标一下 needsUpdate（three 按每张贴图自己的版本号决定传不传，克隆的不跟着原来那张走）。
 * intro3d.js 每帧遍历这里。
 */
export const liveTextures = new Set()
/** 同一个素材按另一个比例裁：克隆贴图（共用同一份图像数据） */
export function mediaTex(m, aspect) {
  const t = m.tex.clone()
  if(m.embedded)m.copies.add(t)
  t.needsUpdate = true
  if (m.video) {
    t.userData.video = m.video
    liveTextures.add(t)
  }
  return coverTexture(t, m.aspect, aspect, m.focus)
}
const coverCache = new WeakMap()
/** { tex, cover: Vector4(scale.xy, offset.xy), m? } → 按 cover 裁好的贴图（同一组参数只克隆一次） */
export function mediaTexCached(src) {
  let byCover = coverCache.get(src.tex)
  if (!byCover) {
    byCover = new Map()
    coverCache.set(src.tex, byCover)
  }
  const c = src.cover
  const key = `${c.x.toFixed(4)},${c.y.toFixed(4)},${c.z.toFixed(4)},${c.w.toFixed(4)}`
  let t = byCover.get(key)
  if (!t) {
    t = src.tex.clone()
    if(src.m?.embedded)src.m.copies.add(t)
    t.needsUpdate = true
    t.repeat.set(c.x, c.y)
    t.offset.set(c.z, c.w)
    t.wrapS = THREE.ClampToEdgeWrapping
    t.wrapT = THREE.ClampToEdgeWrapping
    if (src.m && src.m.video) {
      t.userData.video = src.m.video
      liveTextures.add(t)
    }
    byCover.set(key, t)
  }
  return t
}
/** 着色器里用的 cover 变换：vec4(scale.xy, offset.xy) */
export function coverVec(mediaAspect, aspect, focus) {
  const fx = focus ? focus[0] : 0.5
  const fy = focus ? focus[1] : 0.45
  if (mediaAspect > aspect) {
    const rx = aspect / mediaAspect
    return new THREE.Vector4(rx, 1, clamp(fx - rx / 2, 0, 1 - rx), 0)
  }
  const ry = mediaAspect / aspect
  return new THREE.Vector4(1, ry, 0, clamp(1 - fy - ry / 2, 0, 1 - ry))
}

/** 占位图（素材没加载出来）：渐变 + 编号 */
export function placeholderCanvas(i, w = 960, h = 540) {
  const c = mkCanvas(w, h)
  const g = c.getContext('2d')
  const hues = [18, 200, 140, 330, 45, 260, 95, 0]
  const hue = hues[i % hues.length]
  const lg = g.createLinearGradient(0, 0, w, h)
  lg.addColorStop(0, `hsl(${hue},55%,62%)`)
  lg.addColorStop(1, `hsl(${(hue + 40) % 360},50%,30%)`)
  g.fillStyle = lg
  g.fillRect(0, 0, w, h)
  g.fillStyle = 'rgba(255,255,255,0.85)'
  g.font = `900 ${Math.round(h * 0.4)}px "Noto Sans SC",sans-serif`
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText(String(i + 1), w / 2, h / 2)
  return c
}

/** 一个跟着画面一起淡入淡出的整屏平面（不受光，颜色和素材原样一致） */
export function fullscreenPlane(w, h, tex) {
  const m = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, depthWrite: false, toneMapped: false })
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m)
  mesh.renderOrder = 50
  return mesh
}

/** 扑克 / 胶片上的花色路径（中心 x, y，大小 s：大约 s 宽 s 高） */
export function suitPath(g, suit, x, y, s) {
  g.beginPath()
  if (suit === 'H') {
    g.moveTo(x, y + s * 0.42)
    g.bezierCurveTo(x - s * 0.1, y + s * 0.3, x - s * 0.5, y + s * 0.05, x - s * 0.5, y - s * 0.18)
    g.bezierCurveTo(x - s * 0.5, y - s * 0.42, x - s * 0.22, y - s * 0.52, x, y - s * 0.28)
    g.bezierCurveTo(x + s * 0.22, y - s * 0.52, x + s * 0.5, y - s * 0.42, x + s * 0.5, y - s * 0.18)
    g.bezierCurveTo(x + s * 0.5, y + s * 0.05, x + s * 0.1, y + s * 0.3, x, y + s * 0.42)
  } else if (suit === 'D') {
    g.moveTo(x, y - s * 0.5)
    g.quadraticCurveTo(x + s * 0.18, y - s * 0.18, x + s * 0.38, y)
    g.quadraticCurveTo(x + s * 0.18, y + s * 0.18, x, y + s * 0.5)
    g.quadraticCurveTo(x - s * 0.18, y + s * 0.18, x - s * 0.38, y)
    g.quadraticCurveTo(x - s * 0.18, y - s * 0.18, x, y - s * 0.5)
  } else if (suit === 'S') {
    g.moveTo(x, y - s * 0.5)
    g.bezierCurveTo(x + s * 0.1, y - s * 0.35, x + s * 0.5, y - s * 0.12, x + s * 0.5, y + s * 0.1)
    g.bezierCurveTo(x + s * 0.5, y + s * 0.32, x + s * 0.22, y + s * 0.4, x + s * 0.04, y + s * 0.22)
    g.quadraticCurveTo(x + s * 0.08, y + s * 0.42, x + s * 0.2, y + s * 0.5)
    g.lineTo(x - s * 0.2, y + s * 0.5)
    g.quadraticCurveTo(x - s * 0.08, y + s * 0.42, x - s * 0.04, y + s * 0.22)
    g.bezierCurveTo(x - s * 0.22, y + s * 0.4, x - s * 0.5, y + s * 0.32, x - s * 0.5, y + s * 0.1)
    g.bezierCurveTo(x - s * 0.5, y - s * 0.12, x - s * 0.1, y - s * 0.35, x, y - s * 0.5)
  } else {
    const r = s * 0.22
    g.moveTo(x + r, y - s * 0.24)
    g.arc(x, y - s * 0.24, r, 0, TAU)
    g.moveTo(x - s * 0.24 + r, y + s * 0.06)
    g.arc(x - s * 0.24, y + s * 0.06, r, 0, TAU)
    g.moveTo(x + s * 0.24 + r, y + s * 0.06)
    g.arc(x + s * 0.24, y + s * 0.06, r, 0, TAU)
    g.moveTo(x - s * 0.06, y)
    g.quadraticCurveTo(x - s * 0.04, y + s * 0.36, x - s * 0.2, y + s * 0.5)
    g.lineTo(x + s * 0.2, y + s * 0.5)
    g.quadraticCurveTo(x + s * 0.04, y + s * 0.36, x + s * 0.06, y)
    g.closePath()
  }
  g.fill()
}

/** 姿态（位置 + 四元数）插值 */
export function poseLerp(a, b, k, out) {
  out.p.lerpVectors(a.p, b.p, k)
  out.q.slerpQuaternions(a.q, b.q, k)
  return out
}
export function pose(x, y, z, rx = 0, ry = 0, rz = 0) {
  return { p: new THREE.Vector3(x, y, z), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'XYZ')) }
}
