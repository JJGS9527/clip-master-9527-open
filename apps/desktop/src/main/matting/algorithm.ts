/**
 * 本地纯像素抠像。均匀背景按颜色分离，复杂底图从边界和前景种子传播，
 * 同时考虑路径上的边缘、前景 / 背景的颜色分布和相邻帧。无需模型权重、网络或 GPU。
 */
import { normalizeAlgorithm, type AlgorithmMatting, type MattingHints } from '../../shared/matting'

import { createAlgorithmBackend, type AlgorithmBackend } from './algorithmBackends'

export const ALGORITHM_VERSION = 4
type RGB = [number, number, number]
type Data = Uint8Array
type Bounds = { x: number; y: number; w: number; h: number }
const full: Bounds = { x: 0, y: 0, w: 1, h: 1 }
const clamp = (f: number) => Math.min(1, Math.max(0, f))
const smooth = (f: number) => (f <= 0 ? 0 : f >= 1 ? 1 : f * f * (3 - 2 * f))
const sq = (a: number) => a * a
const dist = (r: number, g: number, b: number) => r * r + g * g + b * b

/** 矩形和笔迹由界面、AI 共同传入。无效值不能把整个画面默认为前景。 */
export function checkHints(hints?: MattingHints): MattingHints {
  if (!hints) return {}
  const box = hints.box
  const valid = (n: number) => Number.isFinite(n) && n >= 0 && n <= 1
  if (
    box &&
    (![box.x, box.y, box.w, box.h].every(valid) ||
      box.w < 0.005 ||
      box.h < 0.005 ||
      box.x + box.w > 1.00001 ||
      box.y + box.h > 1.00001)
  )
    throw Error('抠像范围无效，请检查四边留白或选框')
  let total = 0
  for (const lines of [hints.fg, hints.bg]) {
    if (!lines) continue
    if (!Array.isArray(lines)) throw Error('抠像笔迹无效')
    for (const line of lines) {
      if (
        !Array.isArray(line?.points) ||
        (total += line.points.length) > 16384 ||
        line.points.some(p => !Array.isArray(p) || !valid(p[0]) || !valid(p[1]))
      ) {
        throw Error('抠像选点过多或坐标不在 0 到 1 之间')
      }
    }
  }
  return {
    box: box || undefined,
    fg: hints.fg,
    bg: hints.bg,
    brush: Number.isFinite(hints.brush) ? Math.max(0.002, Math.min(0.25, Number(hints.brush))) : 0.018
  }
}

function raster(hints: MattingHints, w: number, h: number) {
  const labels = new Int8Array(w * h)
  const r = Math.max(1, (hints.brush ?? 0.018) * Math.min(w, h))
  for (const value of [1, -1]) {
    for (const line of (value > 0 ? hints.fg : hints.bg) ?? []) {
      let ox = 0,
        oy = 0,
        first = true
      for (const [px, py] of line.points) {
        const x = px * (w - 1),
          y = py * (h - 1)
        const steps = first ? 1 : Math.max(1, Math.ceil(Math.hypot(x - ox, y - oy) / r))
        for (let i = 1; i <= steps; i++) {
          const cx = ox + ((x - ox) * i) / steps,
            cy = oy + ((y - oy) * i) / steps
          for (let j = Math.max(0, Math.ceil(cy - r)); j <= Math.min(h - 1, cy + r); j++) {
            const d = Math.sqrt(Math.max(0, sq(r) - sq(j - cy)))
            labels.fill(value, j * w + Math.max(0, Math.ceil(cx - d)), j * w + Math.min(w, Math.floor(cx + d) + 1))
          }
        }
        ox = x
        oy = y
        first = false
      }
    }
  }
  return labels
}

function scaleDown(src: Data, sw: number, sh: number, w: number, h: number): Data {
  if (w === sw && h === sh) return src.slice()
  const dst = new Uint8Array(w * h * 4)
  for (let y = 0, j = 0; y < h; y++) {
    const ya = Math.floor(((y + 0.25) * sh) / h) * sw,
      yb = Math.floor(((y + 0.75) * sh) / h) * sw
    for (let x = 0; x < w; x++) {
      const xa = Math.floor(((x + 0.25) * sw) / w),
        xb = Math.floor(((x + 0.75) * sw) / w)
      for (let k = 0; k < 4; k++) {
        dst[j++] =
          (src[(ya + xa) * 4 + k] + src[(ya + xb) * 4 + k] + src[(yb + xa) * 4 + k] + src[(yb + xb) * 4 + k] + 2) >> 2
      }
    }
  }
  return dst
}

// 只信画面四周的大面积底色。底边在人像视频中常被衣服占满，降低采样密度。
function screenColor(src: Data, w: number, h: number): RGB | null {
  const samples: number[] = []
  for (let x = 0; x < w; x += 2) {
    samples.push(x * 4)
    if (!(x % 6)) samples.push(((h - 1) * w + x) * 4)
  }
  for (let y = 0; y < h; y += 2) samples.push(y * w * 4, (y * w + w - 1) * 4)
  const median = (c: number) => samples.map(i => src[i + c]).sort((a, b) => a - b)[samples.length >> 1]
  const r = median(0),
    g = median(1),
    b = median(2)
  const chroma = Math.max(r, g, b) - Math.min(r, g, b)
  let hits = 0
  for (const i of samples) {
    const k = chroma > 85 ? Math.max(0.35, Math.min(1.6, (src[i] + src[i + 1] + src[i + 2]) / (r + g + b))) : 1
    if (src[i + 3] > 20 && dist(src[i] - r * k, src[i + 1] - g * k, src[i + 2] - b * k) < 32 * 32) hits++
  }
  return hits >= samples.length * 0.68 ? [r, g, b] : null
}

/** 用背景的色相方向消除绿/蓝幕反光，保留亮度，灰色背景按绝对亮度区分。 */
function keyFrame(src: Data, color: RGB, prefs: AlgorithmMatting, manual: Int8Array, w: number, h: number) {
  const [r, g, b] = color
  const gray = (r + g + b) / 3
  const cr = r - gray,
    cg = g - gray,
    cb = b - gray
  const sat = dist(cr, cg, cb)
  const vivid = sat > 1500
  const limit = prefs.tolerance * 230
  const blend = Math.max(0.5, prefs.softness * 240)
  const alpha = new Uint8Array(w * h)
  for (let i = 0, j = 0; i < alpha.length; i++, j += 4) {
    const rr = src[j],
      gg = src[j + 1],
      bb = src[j + 2]
    const level = vivid ? (rr * cr + gg * cg + bb * cb) / sat : 0
    // 饱和幕允许不同明暗。纯黑和中性色物体不沿色相射线被扣掉。
    const k = vivid ? Math.min(1.7, Math.max(0.43, level)) : 1
    const d = Math.sqrt(dist(rr - k * r, gg - k * g, bb - k * b)) / (vivid ? Math.max(0.65, k) : 1)
    const a = manual[i] ? +(manual[i] > 0) : smooth((d - limit) / blend)
    alpha[i] = Math.round(255 * a)
    if (vivid && prefs.despill > 0 && level > 0 && a > 0) {
      const spill = prefs.despill * level * (1 - smooth((d - limit - blend) / 112))
      if (spill > 0) {
        src[j] = Math.max(0, Math.min(255, Math.round(rr - cr * spill)))
        src[j + 1] = Math.max(0, Math.min(255, Math.round(gg - cg * spill)))
        src[j + 2] = Math.max(0, Math.min(255, Math.round(bb - cb * spill)))
      }
    }
  }
  return alpha
}

// 只用于决定前景种子落点。用积分图比较肤色区域和附近的反差，不进行身份识别。
type FaceSeed = { x: number; y: number; r: number; score: number }

function portraitSeed(src: Data, w: number, h: number, area: Bounds, prior?: FaceSeed, stability = 0) {
  const stride = w + 1,
    n = stride * (h + 1)
  const warm = new Int32Array(n),
    dark = new Int32Array(n)
  for (let y = 0, j = 0; y < h; y++) {
    let a = 0,
      b = 0
    for (let x = 0; x < w; x++, j += 4) {
      const r = src[j],
        g = src[j + 1],
        blue = src[j + 2]
      if (r > 48 && r - g > 10 && r - blue > 16 && g >= blue - 5 && r - g <= 100 && r - blue < 149 && g > r * 0.39) a++
      if (r + g + blue < 287) b++
      const pos = (y + 1) * stride + x + 1
      warm[pos] = warm[pos - stride] + a
      dark[pos] = dark[pos - stride] + b
    }
  }
  const sample = (p: Int32Array, x: number, y: number, dx: number, dy: number) => {
    const l = Math.max(0, Math.round(x - dx)),
      t = Math.max(0, Math.round(y - dy))
    const r = Math.min(w, Math.round(x + dx)),
      b = Math.min(h, Math.round(y + dy))
    if (l >= r || t >= b) return 0
    return (p[b * stride + r] - p[b * stride + l] - p[t * stride + r] + p[t * stride + l]) / ((r - l) * (b - t))
  }
  let best = {
    x: (area.x + area.w * 0.5) * w,
    y: (area.y + area.h * 0.32) * h,
    r: Math.min(w * area.w * 0.15, h * area.h * 0.115),
    score: -Infinity
  }
  const short = Math.min(w * area.w, h * area.h)
  for (let r = Math.max(4, short * 0.063); r <= short * 0.255; r *= 1.22) {
    const step = Math.max(2, r * 0.32)
    for (let y = area.y * h + 1.25 * r; y < (area.y + 0.61 * area.h) * h; y += step) {
      for (let x = area.x * w + 1.35 * r; x < (area.x + area.w) * w - 1.35 * r; x += step) {
        const mid = sample(warm, x, y, r * 0.72, r * 0.87)
        if (mid < 0.43) continue
        const side = sample(warm, x, y, r * 1.7, r * 1.55)
        const contrast =
          (sample(dark, x, y - r * 1.42, r, r * 0.37) +
            sample(dark, x - r * 1.2, y, r * 0.26, r * 0.89) +
            sample(dark, x + r * 1.2, y, r * 0.26, r * 0.89)) /
          3
        const center = Math.abs((x / w - area.x) / area.w - 0.5)
        // 允许跟随实际运动，降低连续帧在相近尺寸的候选框间跳变的概率。
        const history =
          prior && prior.score > 0.76
            ? Math.min(1, Math.hypot(x - prior.x, y - prior.y, 2 * (r - prior.r)) / Math.max(1, prior.r))
            : 0
        const score =
          1.12 * mid -
          0.89 * side +
          0.76 * contrast -
          0.54 * center -
          Math.abs(r / short - 0.15) * 1.78 -
          history * stability * 0.24
        if (score > best.score) best = { x, y, r, score }
      }
    }
  }
  return best
}

// 在量化色域上计算到两个采样集合的距离。三个方向各扫两次，避免逐像素遍历色板。
const binOf = (r: number, g: number, b: number) => (r >> 3) * 1024 + (g >> 3) * 32 + (b >> 3)
function spreadBins(map: Uint16Array) {
  for (const step of [1, 32, 1024]) {
    for (let base = 0; base < map.length; base += 32 * step) {
      for (let j = 0; j < step; j++) {
        const lo = base + j,
          hi = lo + 31 * step
        for (let i = lo + step; i <= hi; i += step) if (map[i] > map[i - step] + 1) map[i] = map[i - step] + 1
        for (let i = hi - step; i >= lo; i -= step) if (map[i] > map[i + step] + 1) map[i] = map[i + step] + 1
      }
    }
  }
}

type Prior = { pixels: Data; mask: Data; face?: FaceSeed }
function segment(
  src: Data,
  w: number,
  h: number,
  strokes: Int8Array,
  area: Bounds,
  prefs: AlgorithmMatting,
  prior: Prior | undefined,
  forcedObject: boolean,
  face: FaceSeed
): Data {
  const n = w * h
  const near = new Float32Array(n).fill(1e6),
    far = new Float32Array(n).fill(1e6)
  const left = new Float32Array(n),
    top = new Float32Array(n)
  const fg = new Uint16Array(32768).fill(256),
    bg = new Uint16Array(32768).fill(256)
  const chest = new Uint16Array(32768).fill(256)
  const seed = new Int8Array(n),
    bias = new Float32Array(n),
    fixed = new Int8Array(n)
  const manual = strokes.includes(1)
  // 用户用点标记人像时，脸与胸前仍属于同一个主体。只采样点下的颜色通常只剩一小块皮肤。
  const anchored =
    !manual ||
    strokes.some(
      (value, i) =>
        value > 0 &&
        Math.abs((i % w) - face.x) < face.r * 1.45 &&
        Math.floor(i / w) > face.y - face.r * 1.6 &&
        Math.floor(i / w) < face.y + face.r * 5.5
    )
  const portrait = anchored && !forcedObject && (prefs.mode === 'portrait' || face.score > 0.76)
  const edge = (i: number, j: number) => {
    const dr = src[i] - src[j],
      dg = src[i + 1] - src[j + 1],
      db = src[i + 2] - src[j + 2]
    return 1 + Math.min(1400, dist(dr, dg, db) * 0.046)
  }
  let numFore = 0,
    numBack = 0
  let clothSamples = 0,
    redDelta = 0,
    blueDelta = 0,
    light = 0
  for (let y = 0, i = 0; y < h; y++)
    for (let x = 0; x < w; x++, i++) {
      const j = i * 4
      left[i] = x ? edge(j, j - 4) : 1e6
      top[i] = y ? edge(j, j - 4 * w) : 1e6
      const u = ((x + 0.5) / w - area.x) / area.w
      const v = ((y + 0.5) / h - area.y) / area.h
      const du = Math.abs(u - 0.5),
        dv = Math.abs(v - 0.5)
      const outside = u < 0 || v < 0 || u > 1 || v > 1
      const border = x <= 1 || y <= 1 || x >= w - 2 || y >= h - 2
      let label = 0
      if (portrait) {
        const dx = Math.abs(x - face.x) / face.r,
          dy = (y - face.y) / face.r
        const head = Math.sqrt(sq(dx / 1.41) + sq(dy / 1.86))
        const body = Math.max(dx / Math.min(2.84, 1.74 + 0.71 * (dy - 1)), 2.22 - dy)
        const radius = dy < 1 ? head : Math.min(head, body)
        bias[i] = clamp(1.42 - radius * 0.92) - 0.5 - (dy > 5.8 && dx > 1.4 ? 0.32 : 0)
        const inHead = sq(dx / 0.72) + sq(dy / 1.04) < 1
        const hair = dy > -1.46 && dy < 0.46 && dx < 1.05 && src[j] + src[j + 1] + src[j + 2] < 245
        if (inHead || hair || (dy > 0.75 && dx < (dy > 2.16 ? 1.25 : 0.38))) label = 1
        else if ((border && (dy < 1.35 || dx > 4.2 || (dy > 6.1 && dx > 2.34))) || dy < -2.33 || (dy < 1.13 && dx > 1.99))
          label = -1
      } else {
        const radius = Math.sqrt(sq(du * 2) + sq(dv * 2))
        bias[i] = manual ? 0 : clamp(1.15 - 1.1 * radius) - 0.5
        if (!manual && radius < 0.31) label = 1
        else if (border || (radius > 1.11 && !manual)) label = -1
      }
      if (strokes[i]) fixed[i] = label = strokes[i]
      if (outside || !src[j + 3]) fixed[i] = label = -1
      seed[i] = label
      const bin = binOf(src[j], src[j + 1], src[j + 2])
      if (label > 0 && portrait && y > face.y + face.r * 1.9) {
        chest[bin] = 0
        if (y < face.y + face.r * 4.65 && Math.abs(x - face.x) < 0.8 * face.r) {
          redDelta += src[j] - src[j + 1]
          blueDelta += src[j + 2] - src[j + 1]
          light += src[j + 1]
          clothSamples++
        }
      }
      if (label > 0) {
        near[i] = 0
        fg[bin] = 0
        numFore++
      }
      if (label < 0) {
        far[i] = 0
        bg[bin] = 0
        numBack++
      }
    }
  if (!numFore || !numBack) throw Error('无法确定前景和背景，请调整选框或指定背景颜色')
  if (clothSamples) {
    redDelta /= clothSamples
    blueDelta /= clothSamples
    light /= clothSamples
  }
  if (portrait) spreadBins(chest)
  spreadBins(fg)
  spreadBins(bg)
  // 加权距离变换。沿同色范围传播成本低，跨越发丝、衣袖等强边缘时成本高。
  const pass = (d: Float32Array) => {
    for (let i = 0; i < n; i++) {
      let a = d[i]
      if (!a) continue
      if (i > 0) a = Math.min(a, d[i - 1] + left[i])
      if (i >= w) a = Math.min(a, d[i - w] + top[i])
      d[i] = a
    }
    for (let i = n - 1; i >= 0; i--) {
      let a = d[i]
      if (!a) continue
      if (i + 1 < n) a = Math.min(a, d[i + 1] + left[i + 1])
      if (i + w < n) a = Math.min(a, d[i + w] + top[i + w])
      d[i] = a
    }
  }
  pass(near)
  pass(far)
  pass(near)
  pass(far)
  const unary = new Float32Array(n),
    mask = new Uint8Array(n)
  for (let i = 0, j = 0; i < n; i++, j += 4) {
    const bin = binOf(src[j], src[j + 1], src[j + 2])
    const location = (far[i] - near[i]) / (far[i] + near[i] + 16)
    const color = (bg[bin] - fg[bin]) / (bg[bin] + fg[bin] + 3)
    let score = 0.56 * location + 0.89 * color + bias[i] * (portrait ? 0.66 : 0.45) - (prefs.tolerance - 0.18)
    if (
      portrait &&
      Math.abs((i % w) - face.x) > face.r * 1.74 &&
      Math.floor(i / w) > face.y + face.r * 1.25 &&
      bg[bin] < 3 &&
      fg[bin] > 1
    )
      score -= 0.36
    if (portrait) {
      const dx = Math.abs((i % w) - face.x) / face.r,
        dy = (Math.floor(i / w) - face.y) / face.r
      // 从脸部估计头颈到肩膀的外廓。用平滑惩罚，避免衣领、头发被硬切成直角。
      const close = clamp((9 - (h * area.h) / face.r) / 3)
      const shoulder = 1.6 - 1.35 * close
      const neck = smooth((dy - 0.2) / 1.3) * (1 - close)
      const side = 1.41 - 0.71 * close - neck * 0.3 + 2.65 * smooth((dy - shoulder) / (0.83 + 0.63 * close))
      score -= 1.43 * smooth((dx - side) * 1.87)
      if (close > 0) score -= close * smooth((dx - 1.88) / 0.5) * 1.48
      if (dy > 0.3 && dy < shoulder + 0.8 && src[j] + src[j + 1] + src[j + 2] > 308) {
        score -= 0.57 * smooth((dx - 0.92) * 2) * clamp((chest[bin] - 2) / 3) * clamp(2.0 - bg[bin] * 0.44)
      }
      const body = smooth((dy - 1.3) * 1.7) * smooth((dx - 0.84) * 2)
      // 颜色不像前景，且可沿弱边缘通向背景时，降低肩膀外沿、手臂之间误带背景的概率。
      const fabric = clothSamples
        ? 1 -
          smooth(
            (Math.sqrt(
              dist(src[j] - src[j + 1] - redDelta, src[j + 2] - src[j + 1] - blueDelta, (src[j + 1] - light) * 0.18)
            ) -
              9) /
              15
          )
        : 0
      score -=
        (1 - fabric * 0.86) *
        smooth((dx - 0.92) * 3) *
        smooth((dy - 1.25) * 2) *
        smooth((-location - 0.04) * 3.9) *
        clamp((4 - bg[bin]) / 2.6) *
        0.73
      score -= body * clamp((chest[bin] - 2.0) / 2.3) * clamp(3 - bg[bin]) * clamp(fg[bin]) * 0.36
      score -= body * smooth((dx - 2.45) * 2.1) * clamp(fg[bin]) * clamp((4 - bg[bin]) / 2) * 0.23
      score += body * fabric * smooth((location + 0.5) * 4) * 0.22
      // 明亮衣袖下方的阴影常与头发同色。用上衣样本和背景同时约束手臂间的负空间。
      const shadow = smooth((0.62 * light - src[j + 1]) / 58) * smooth((light - 102) / 52)
      score -= body * shadow * smooth((dx - 1.48) * 2.2) * clamp((chest[bin] - 1) / 2) * clamp(3 - bg[bin])
      const sleeve = smooth((Math.min(src[j], src[j + 1], src[j + 2]) - light * 0.54) / 35)
      score +=
        body *
        sleeve *
        smooth((light - 150) / 40) *
        smooth((location + 0.55) * 5) *
        clamp((dx - 1.5) * 2) *
        clamp((2.92 - dx) * 4) *
        clamp(1 - fg[bin]) *
        0.23
      score +=
        body *
        (0.31 * clamp((3.08 - dx) * 2.1) * clamp(6.2 - dy) * clamp(1.45 - chest[bin] / 2) -
          0.72 * clamp((chest[bin] - 4) / 6) * clamp((4 - bg[bin]) / 3))
    }
    if (prior && prefs.stability) {
      const change = dist(prior.pixels[j] - src[j], prior.pixels[j + 1] - src[j + 1], prior.pixels[j + 2] - src[j + 2])
      score += (prior.mask[i] / 255 - 0.5) * prefs.stability * 0.64 * Math.max(0, 1 - change / 1340)
    }
    if (fixed[i]) score = fixed[i] * 5
    unary[i] = score
    mask[i] = score > 0 ? 255 : 0
  }
  // 只在颜色相近的相邻像素间平滑，避免裁掉前景内部高对比度的细节。
  for (let k = 0; k < 3; k++) {
    for (let i = w + 1; i < n - w - 1; i++) {
      if (Math.abs(unary[i]) > 0.51) continue
      const vote =
        (mask[i - 1] - 127.5) / (left[i] + 3) +
        (mask[i + 1] - 127.5) / (left[i + 1] + 3) +
        (mask[i - w] - 127.5) / (top[i] + 3) +
        (mask[i + w] - 127.5) / (top[i + w] + 3)
      mask[i] = unary[i] + vote * 0.0038 > 0 ? 255 : 0
    }
  }
  const scratch = new Uint8Array(n)
  const soften = (input: Data, out: Data) => {
    for (let i = 0; i < n; i++) {
      if (fixed[i] || i < w || i >= n - w || i % w === 0 || i % w === w - 1) {
        out[i] = input[i]
        continue
      }
      const a = 8 / (7 + left[i]),
        b = 8 / (7 + left[i + 1]),
        c = 8 / (7 + top[i]),
        d = 8 / (7 + top[i + w])
      out[i] = Math.round(
        (input[i] * 0.6 + a * input[i - 1] + b * input[i + 1] + c * input[i - w] + d * input[i + w]) /
          (0.6 + a + b + c + d)
      )
    }
  }
  for (let r = 0; r < 6; r++) {
    soften(mask, scratch)
    soften(scratch, mask)
  }
  for (let i = 0; i < n; i++) mask[i] = mask[i] > 127 ? 255 : 0
  cleanIslands(mask, w, h, seed, fixed, manual)
  return mask
}

function cleanIslands(mask: Data, w: number, h: number, seeds: Int8Array, marks: Int8Array, manual: boolean) {
  const n = w * h,
    visited = new Uint8Array(n),
    queue = new Int32Array(n)
  for (let start = 0; start < n; start++) {
    if (visited[start]) continue
    const value = mask[start]
    let length = 1,
      keep = false,
      boundary = false
    visited[start] = 1
    queue[0] = start
    const add = (j: number) => {
      if (mask[j] !== value || visited[j]) return
      visited[j] = 1
      queue[length++] = j
    }
    for (let i = 0; i < length; i++) {
      const j = queue[i],
        x = j % w
      if (value ? seeds[j] === 1 : marks[j] === -1) keep = true
      if (!x || x === w - 1 || j < w || j >= n - w) boundary = true
      if (x) add(j - 1)
      if (x < w - 1) add(j + 1)
      if (j >= w) add(j - w)
      if (j + w < n) add(j + w)
    }
    if (!keep && (value ? manual || length < n * 0.018 : !boundary && length < n * 0.0013)) {
      for (let i = 0; i < length; i++) mask[queue[i]] = 255 - value
    }
  }
}

// 仅轮廓像素需要联合颜色插值。不同于低分辨率遮罩的普通放大，采样优先留在真实的物体边缘内。
function enlarge(src: Data, w: number, h: number, small: Data, mask: Data, sw: number, sh: number, softness: number) {
  const out = new Uint8Array(w * h)
  const sx = sw / w,
    sy = sh / h
  const blur = 90 + 3100 * softness
  const width = 0.22 + softness * 1.58
  for (let y = 0, i = 0; y < h; y++) {
    const fy = Math.max(0, (y + 0.5) * sy - 0.5),
      y0 = Math.floor(fy),
      dy = fy - y0
    const row = y0 * sw,
      next = Math.min(sh - 1, y0 + 1) * sw
    for (let x = 0; x < w; x++, i++) {
      const fx = Math.max(0, (x + 0.5) * sx - 0.5),
        x0 = Math.floor(fx),
        dx = fx - x0,
        x1 = Math.min(sw - 1, x0 + 1)
      const p = row + x0,
        q = row + x1,
        r = next + x0,
        s = next + x1
      const a = mask[p] + mask[q] + mask[r] + mask[s]
      if (!a || a === 1020) {
        out[i] = a >> 2
        continue
      }
      const j = i * 4
      let sum = 0,
        total = 0
      for (let k = 0; k < 4; k++) {
        const index = k === 0 ? p : k === 1 ? q : k === 2 ? r : s
        const v = index * 4
        const d = dist(small[v] - src[j], small[v + 1] - src[j + 1], small[v + 2] - src[j + 2])
        const weight = (((k & 1 ? dx : 1 - dx) + 0.07) * ((k & 2 ? dy : 1 - dy) + 0.07)) / (blur + d)
        sum += mask[index] * weight
        total += weight
      }
      out[i] = Math.round(255 * smooth((sum / (255 * total) - 0.5) / width + 0.5))
    }
  }
  return out
}

export class AlgorithmMasker {
  private readonly prefs: AlgorithmMatting
  private readonly area: Bounds
  private readonly labels: Int8Array
  private readonly detail: Int8Array
  private readonly sw: number
  private readonly sh: number
  private prior?: Prior
  private oldAlpha?: Data
  private prevKey?: RGB
  private cuts = 0
  private lastFlat?: boolean
  private backend?: AlgorithmBackend
  private readonly selection: MattingHints

  constructor(
    private readonly w: number,
    private readonly h: number,
    options?: Partial<AlgorithmMatting>,
    hints?: MattingHints,
    private readonly object = false
  ) {
    this.prefs = normalizeAlgorithm(options)
    const valid = checkHints(hints)
    this.selection = valid
    const scale = Math.min(1, 320 / Math.max(w, h))
    this.sw = Math.max(1, Math.round(w * scale))
    this.sh = Math.max(1, Math.round(h * scale))
    this.area = valid.box ?? full
    this.labels = raster(valid, this.sw, this.sh)
    this.detail = raster(valid, w, h)
  }

  async prepare(still = false) {
    if (!this.backend) this.backend = await createAlgorithmBackend(this.sw, this.sh, this.prefs, this.selection, still)
  }

  close() {
    this.backend?.close()
    this.backend = undefined
    this.prior = undefined
    this.oldAlpha = undefined
  }

  /** 原地处理 RGBA，绝不把原本透明的区域填实。 */
  apply(src: Data) {
    const { w, h, sw, sh, area, prefs } = this
    if (src.length !== w * h * 4) throw Error('画面像素数量不正确')
    const small = scaleDown(src, w, h, sw, sh)
    let change = 0
    if (this.prior) {
      for (let i = 0; i < small.length; i += 16) {
        change +=
          Math.abs(small[i] - this.prior.pixels[i]) +
          Math.abs(small[i + 1] - this.prior.pixels[i + 1]) +
          Math.abs(small[i + 2] - this.prior.pixels[i + 2])
      }
      change /= 3 * Math.ceil(small.length / 16)
      const motion = prefs.mode === 'mog2' || prefs.mode === 'knn'
      if (change > (motion ? 75 : 38)) {
        this.backend?.reset()
        this.prior = undefined
        this.oldAlpha = undefined
        this.prevKey = undefined
        this.lastFlat = undefined
        this.cuts++
      }
    }
    const hex = Number.parseInt(prefs.keyColor.substring(1), 16)
    let key: RGB | null =
      prefs.mode === 'color'
        ? [hex >> 16, (hex >> 8) & 255, hex & 255]
        : prefs.mode === 'auto'
          ? screenColor(small, sw, sh)
          : null
    if (this.prior && prefs.mode !== 'color') {
      if (this.lastFlat === false) key = null
      if (this.prevKey && this.lastFlat) {
        const prev = this.prevKey
        key = key ? (key.map((v, i) => Math.round(v + (prev[i] - v) * prefs.stability)) as RGB) : prev
      }
    }
    if (prefs.mode !== 'color' && this.labels.includes(1)) key = null
    let alpha: Data
    if (key) {
      alpha = keyFrame(src, key, prefs, this.detail, w, h)
      this.prevKey = key
      this.prior = { pixels: small, mask: new Uint8Array(0) }
    } else {
      let face = this.prior?.face
      const seed = () => {
        face = portraitSeed(small, sw, sh, area, this.prior?.face, prefs.stability)
        if (this.selection.box && area.w * area.h > 0.52 && !this.object) {
          const wide = portraitSeed(small, sw, sh, full, this.prior?.face, prefs.stability)
          if (
            wide.score > 0.8 &&
            wide.score + 0.05 >= face.score &&
            wide.x > area.x * sw &&
            wide.y > area.y * sh &&
            wide.x < (area.x + area.w) * sw &&
            wide.y < (area.y + area.h) * sh
          )
            face = wide
        }
        return segment(small, sw, sh, this.labels, area, prefs, this.prior, this.object, face)
      }
      if (!this.backend && prefs.mode !== 'auto' && prefs.mode !== 'portrait') throw Error('所选算法尚未初始化')
      const mask = this.backend ? this.backend.mask(small, this.labels, seed) : seed()
      alpha = enlarge(src, w, h, small, mask, sw, sh, prefs.softness)
      this.prior = { pixels: small, mask, face }
    }
    this.lastFlat = Boolean(key)
    const old = this.oldAlpha
    const x0 = Math.floor(w * area.x),
      x1 = Math.ceil(w * (area.x + area.w))
    const y0 = Math.floor(h * area.y),
      y1 = Math.ceil(h * (area.y + area.h))
    let sum = 0
    for (let y = 0, i = 0; y < h; y++)
      for (let x = 0; x < w; x++, i++) {
        let a = alpha[i]
        if (old && prefs.stability && Math.abs(a - old[i]) < 110)
          a = Math.round(a + (old[i] - a) * prefs.stability * 0.76)
        if (this.detail[i]) a = this.detail[i] > 0 ? 255 : 0
        if (x < x0 || x >= x1 || y < y0 || y >= y1) a = 0
        alpha[i] = a
        const k = 4 * i + 3
        src[k] = Math.round((src[k] * a) / 255)
        sum += src[k]
      }
    this.oldAlpha = alpha
    return { share: sum / (w * h * 255), cuts: this.cuts, method: key ? 'color' : this.backend ? prefs.mode : 'region' }
  }
}
