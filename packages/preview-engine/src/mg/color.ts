/**
 * 颜色：解析 / 格式化，sRGB ↔ 线性 ↔ OKLab / OKLCH / Lab，按用途选空间的混色，
 * 渐变停靠点采样与加密，对比度与自动文字色，常用调色，精选色板，带种子的随机色。
 *
 * 为什么默认在 OKLab 里混：sRGB 直接插值，红→绿中间是脏褐色、黑→白中点偏暗；
 * OKLab 感知均匀，中间色干净。发光 / 光效叠加要物理正确，用线性空间。
 * 透明度按预乘插值：`transparent → 红` 不会先变灰再变红。
 *
 * 来源：Motion 的 OKLab 矩阵与预乘插值、Remotion interpolateColors 解析器、three 的色彩空间、
 * svg.js 随机色（报告 02、04、09、10、23）。
 */

export interface RGBA {
  /** sRGB 0..1（解析结果不夹紧，输出时夹紧） */
  r: number
  g: number
  b: number
  a: number
}

export type ColorSpace = 'oklab' | 'linear' | 'oklch' | 'srgb' | 'hsl'
export type HueMode = 'shorter' | 'longer' | 'increasing' | 'decreasing'

const NAMED_RAW =
  'aliceblue:f0f8ff antiquewhite:faebd7 aqua:00ffff aquamarine:7fffd4 azure:f0ffff beige:f5f5dc bisque:ffe4c4 black:000000 ' +
  'blanchedalmond:ffebcd blue:0000ff blueviolet:8a2be2 brown:a52a2a burlywood:deb887 cadetblue:5f9ea0 chartreuse:7fff00 ' +
  'chocolate:d2691e coral:ff7f50 cornflowerblue:6495ed cornsilk:fff8dc crimson:dc143c cyan:00ffff darkblue:00008b ' +
  'darkcyan:008b8b darkgoldenrod:b8860b darkgray:a9a9a9 darkgreen:006400 darkgrey:a9a9a9 darkkhaki:bdb76b darkmagenta:8b008b ' +
  'darkolivegreen:556b2f darkorange:ff8c00 darkorchid:9932cc darkred:8b0000 darksalmon:e9967a darkseagreen:8fbc8f ' +
  'darkslateblue:483d8b darkslategray:2f4f4f darkslategrey:2f4f4f darkturquoise:00ced1 darkviolet:9400d3 deeppink:ff1493 ' +
  'deepskyblue:00bfff dimgray:696969 dimgrey:696969 dodgerblue:1e90ff firebrick:b22222 floralwhite:fffaf0 forestgreen:228b22 ' +
  'fuchsia:ff00ff gainsboro:dcdcdc ghostwhite:f8f8ff gold:ffd700 goldenrod:daa520 gray:808080 green:008000 greenyellow:adff2f ' +
  'grey:808080 honeydew:f0fff0 hotpink:ff69b4 indianred:cd5c5c indigo:4b0082 ivory:fffff0 khaki:f0e68c lavender:e6e6fa ' +
  'lavenderblush:fff0f5 lawngreen:7cfc00 lemonchiffon:fffacd lightblue:add8e6 lightcoral:f08080 lightcyan:e0ffff ' +
  'lightgoldenrodyellow:fafad2 lightgray:d3d3d3 lightgreen:90ee90 lightgrey:d3d3d3 lightpink:ffb6c1 lightsalmon:ffa07a ' +
  'lightseagreen:20b2aa lightskyblue:87cefa lightslategray:778899 lightslategrey:778899 lightsteelblue:b0c4de ' +
  'lightyellow:ffffe0 lime:00ff00 limegreen:32cd32 linen:faf0e6 magenta:ff00ff maroon:800000 mediumaquamarine:66cdaa ' +
  'mediumblue:0000cd mediumorchid:ba55d3 mediumpurple:9370db mediumseagreen:3cb371 mediumslateblue:7b68ee ' +
  'mediumspringgreen:00fa9a mediumturquoise:48d1cc mediumvioletred:c71585 midnightblue:191970 mintcream:f5fffa ' +
  'mistyrose:ffe4e1 moccasin:ffe4b5 navajowhite:ffdead navy:000080 oldlace:fdf5e6 olive:808000 olivedrab:6b8e23 ' +
  'orange:ffa500 orangered:ff4500 orchid:da70d6 palegoldenrod:eee8aa palegreen:98fb98 paleturquoise:afeeee ' +
  'palevioletred:db7093 papayawhip:ffefd5 peachpuff:ffdab9 peru:cd853f pink:ffc0cb plum:dda0dd powderblue:b0e0e6 ' +
  'purple:800080 rebeccapurple:663399 red:ff0000 rosybrown:bc8f8f royalblue:4169e1 saddlebrown:8b4513 salmon:fa8072 ' +
  'sandybrown:f4a460 seagreen:2e8b57 seashell:fff5ee sienna:a0522d silver:c0c0c0 skyblue:87ceeb slateblue:6a5acd ' +
  'slategray:708090 slategrey:708090 snow:fffafa springgreen:00ff7f steelblue:4682b4 tan:d2b48c teal:008080 thistle:d8bfd8 ' +
  'tomato:ff6347 turquoise:40e0d0 violet:ee82ee wheat:f5deb3 white:ffffff whitesmoke:f5f5f5 yellow:ffff00 yellowgreen:9acd32'

const NAMED = new Map<string, string>(NAMED_RAW.split(' ').map((pair) => pair.split(':') as [string, string]))

// ── 空间换算 ────────────────────────────────────────────────────────

export const toLinear = (c: number): number => {
  const s = Math.sign(c)
  const v = Math.abs(c)
  return s * (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4))
}
export const toSrgb = (c: number): number => {
  const s = Math.sign(c)
  const v = Math.abs(c)
  return s * (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055)
}

/** 线性 sRGB → OKLab */
export function linearToOklab(r: number, g: number, b: number): [number, number, number] {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  ]
}

/** OKLab → 线性 sRGB */
export function oklabToLinear(L: number, a: number, b: number): [number, number, number] {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s
  ]
}

export function rgbaToOklab(c: RGBA): [number, number, number] {
  return linearToOklab(toLinear(c.r), toLinear(c.g), toLinear(c.b))
}

export function oklabToRgba(L: number, a: number, b: number, alpha = 1): RGBA {
  const [r, g, bb] = oklabToLinear(L, a, b)
  return { r: toSrgb(r), g: toSrgb(g), b: toSrgb(bb), a: alpha }
}

/** OKLab → OKLCH（h 为度；C<1e−4 视为无彩色，h 返回 NaN） */
export function oklabToOklch(L: number, a: number, b: number): [number, number, number] {
  const C = Math.hypot(a, b)
  const h = C < 1e-4 ? NaN : ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360
  return [L, C, h]
}

export function oklchToOklab(L: number, C: number, h: number): [number, number, number] {
  const hr = ((Number.isFinite(h) ? h : 0) * Math.PI) / 180
  return [L, C * Math.cos(hr), C * Math.sin(hr)]
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const hh = (((h % 360) + 360) % 360) / 360
  if (s <= 0) return [l, l, l]
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s
  const p = 2 * l - q
  const f = (t: number): number => {
    let x = t
    if (x < 0) x += 1
    if (x > 1) x -= 1
    if (x < 1 / 6) return p + (q - p) * 6 * x
    if (x < 1 / 2) return q
    if (x < 2 / 3) return p + (q - p) * (2 / 3 - x) * 6
    return p
  }
  return [f(hh + 1 / 3), f(hh), f(hh - 1 / 3)]
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  if (max - min < 1e-9) return [NaN, 0, l]
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  let h: number
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0)
  else if (max === g) h = (b - r) / d + 2
  else h = (r - g) / d + 4
  return [h * 60, s, l]
}

const D65 = [0.95047, 1, 1.08883]
function labToRgb(L: number, a: number, b: number): [number, number, number] {
  const fy = (L + 16) / 116
  const fx = fy + a / 500
  const fz = fy - b / 200
  const inv = (t: number): number => (t > 6 / 29 ? t * t * t : 3 * (6 / 29) ** 2 * (t - 4 / 29))
  const X = D65[0] * inv(fx)
  const Y = D65[1] * inv(fy)
  const Z = D65[2] * inv(fz)
  const r = 3.2409699 * X - 1.5373832 * Y - 0.4986108 * Z
  const g = -0.9692436 * X + 1.8759675 * Y + 0.0415551 * Z
  const bb = 0.0556301 * X - 0.203977 * Y + 1.0569715 * Z
  return [toSrgb(r), toSrgb(g), toSrgb(bb)]
}

// ── 解析 ────────────────────────────────────────────────────────────

const parseCache = new Map<string, RGBA | null>()

function hexToRgba(hex: string): RGBA | null {
  const h = hex.replace(/^#/, '')
  if (!/^[0-9a-f]+$/i.test(h)) return null
  if (h.length === 3 || h.length === 4) {
    const v = h.split('').map((c) => parseInt(c + c, 16) / 255)
    return { r: v[0], g: v[1], b: v[2], a: v[3] ?? 1 }
  }
  if (h.length === 6 || h.length === 8) {
    const v = [0, 2, 4, 6].map((i) => (i < h.length ? parseInt(h.slice(i, i + 2), 16) / 255 : 1))
    return { r: v[0], g: v[1], b: v[2], a: v[3] }
  }
  return null
}

function chan(tok: string | undefined, full: number): number {
  if (tok === undefined || tok === 'none') return 0
  if (tok.endsWith('%')) return (Number(tok.slice(0, -1)) / 100) * full
  return Number(tok)
}

function hueOf(tok: string | undefined): number {
  if (tok === undefined || tok === 'none') return NaN
  const m = /^([-+]?[\d.]+(?:e[-+]?\d+)?)(deg|rad|grad|turn)?$/i.exec(tok)
  if (!m) return NaN
  const v = Number(m[1])
  switch ((m[2] ?? 'deg').toLowerCase()) {
    case 'rad':
      return (v * 180) / Math.PI
    case 'grad':
      return v * 0.9
    case 'turn':
      return v * 360
    default:
      return v
  }
}

/** 解析 CSS 颜色：#rgb #rgba #rrggbb #rrggbbaa / rgb() hsl() hwb() lab() lch() oklab() oklch() / 148 个颜色名 / transparent */
export function parseColor(input: unknown): RGBA | null {
  if (typeof input !== 'string') return null
  const src = input.trim().toLowerCase()
  if (!src) return null
  const hit = parseCache.get(src)
  if (hit !== undefined) return hit
  let out: RGBA | null = null
  if (src === 'transparent') out = { r: 0, g: 0, b: 0, a: 0 }
  else if (src.startsWith('#')) out = hexToRgba(src)
  else if (NAMED.has(src)) out = hexToRgba(NAMED.get(src) as string)
  else {
    const m = /^([a-z]+)\(\s*([^)]*)\)$/.exec(src)
    if (m) {
      const fname = m[1]
      const body = m[2].replace(/\s*\/\s*/, ' / ').replace(/,/g, ' ')
      const [main, alphaPart] = body.split(' / ')
      const toks = main.split(/\s+/).filter(Boolean)
      let alphaTok: string | undefined = alphaPart?.trim()
      if (!alphaTok && toks.length === 4) alphaTok = toks.pop()
      const alpha = alphaTok === undefined ? 1 : alphaTok.endsWith('%') ? Number(alphaTok.slice(0, -1)) / 100 : Number(alphaTok)
      if (toks.length === 3 && Number.isFinite(alpha)) {
        let rgb: [number, number, number] | null = null
        switch (fname) {
          case 'rgb':
          case 'rgba':
            rgb = [chan(toks[0], 255) / 255, chan(toks[1], 255) / 255, chan(toks[2], 255) / 255]
            break
          case 'hsl':
          case 'hsla': {
            const h = hueOf(toks[0])
            rgb = hslToRgb(Number.isFinite(h) ? h : 0, chan(toks[1], 100) / 100, chan(toks[2], 100) / 100)
            break
          }
          case 'hwb': {
            const h = hueOf(toks[0])
            let w = chan(toks[1], 100) / 100
            let bl = chan(toks[2], 100) / 100
            if (w + bl > 1) {
              const s = w + bl
              w /= s
              bl /= s
            }
            const base = hslToRgb(Number.isFinite(h) ? h : 0, 1, 0.5)
            rgb = base.map((c) => c * (1 - w - bl) + w) as [number, number, number]
            break
          }
          case 'lab':
            rgb = labToRgb(chan(toks[0], 100), chan(toks[1], 125), chan(toks[2], 125))
            break
          case 'lch': {
            const h = hueOf(toks[2])
            const C = chan(toks[1], 150)
            const hr = ((Number.isFinite(h) ? h : 0) * Math.PI) / 180
            rgb = labToRgb(chan(toks[0], 100), C * Math.cos(hr), C * Math.sin(hr))
            break
          }
          case 'oklab': {
            const c = oklabToRgba(chan(toks[0], 1), chan(toks[1], 0.4), chan(toks[2], 0.4))
            rgb = [c.r, c.g, c.b]
            break
          }
          case 'oklch': {
            const [L, a, b] = oklchToOklab(chan(toks[0], 1), chan(toks[1], 0.4), hueOf(toks[2]))
            const c = oklabToRgba(L, a, b)
            rgb = [c.r, c.g, c.b]
            break
          }
        }
        if (rgb && rgb.every(Number.isFinite)) out = { r: rgb[0], g: rgb[1], b: rgb[2], a: Math.max(0, Math.min(1, alpha)) }
      }
    }
  }
  if (parseCache.size > 2048) parseCache.clear()
  parseCache.set(src, out)
  return out
}

export function isColorString(value: unknown): boolean {
  return parseColor(value) !== null
}

const c255 = (v: number): number => Math.round(Math.max(0, Math.min(1, v)) * 255)

/** RGBA → Canvas 可用的字符串（夹紧到色域内） */
export function toCss(c: RGBA): string {
  const a = Math.max(0, Math.min(1, c.a))
  if (a >= 0.9995) return `rgb(${c255(c.r)},${c255(c.g)},${c255(c.b)})`
  return `rgba(${c255(c.r)},${c255(c.g)},${c255(c.b)},${Math.round(a * 1000) / 1000})`
}

export function toHex(c: RGBA): string {
  const h = (v: number): string => c255(v).toString(16).padStart(2, '0')
  return `#${h(c.r)}${h(c.g)}${h(c.b)}${c.a < 0.9995 ? h(c.a) : ''}`
}

/** 字符串颜色换透明度 */
export function withAlpha(color: string, alpha: number): string {
  const c = parseColor(color)
  if (!c) return color
  return toCss({ ...c, a: c.a * alpha })
}

// ── 混色 ────────────────────────────────────────────────────────────

function hueLerp(h1: number, h2: number, u: number, mode: HueMode): number {
  if (!Number.isFinite(h1) && !Number.isFinite(h2)) return 0
  if (!Number.isFinite(h1)) return h2
  if (!Number.isFinite(h2)) return h1
  let d = h2 - h1
  switch (mode) {
    case 'longer':
      if (d > 0 && d < 180) d -= 360
      else if (d > -180 && d <= 0) d += 360
      break
    case 'increasing':
      if (d < 0) d += 360
      break
    case 'decreasing':
      if (d > 0) d -= 360
      break
    default:
      if (d > 180) d -= 360
      else if (d < -180) d += 360
  }
  return (((h1 + d * u) % 360) + 360) % 360
}

/**
 * 两色插值（预乘透明度）。u 可以超出 [0,1]（过冲缓动），结果在输出时夹紧。
 * space：oklab（默认，关键帧/渐变）/ linear（光、发光）/ oklch（色相扫动）/ srgb（与 CSS/AE 一致）/ hsl（旧写法）
 */
export function mixRgba(c1: RGBA, c2: RGBA, u: number, space: ColorSpace = 'oklab', hue: HueMode = 'shorter'): RGBA {
  const a = c1.a + (c2.a - c1.a) * u
  const w1 = c1.a
  const w2 = c2.a
  const pre = (x1: number, x2: number): number => {
    const v = x1 * w1 + (x2 * w2 - x1 * w1) * u
    return a > 1e-6 ? v / a : x1 + (x2 - x1) * u
  }
  switch (space) {
    case 'srgb':
      return { r: pre(c1.r, c2.r), g: pre(c1.g, c2.g), b: pre(c1.b, c2.b), a }
    case 'linear': {
      const r = pre(toLinear(c1.r), toLinear(c2.r))
      const g = pre(toLinear(c1.g), toLinear(c2.g))
      const b = pre(toLinear(c1.b), toLinear(c2.b))
      return { r: toSrgb(Math.max(0, Math.min(1, r))), g: toSrgb(Math.max(0, Math.min(1, g))), b: toSrgb(Math.max(0, Math.min(1, b))), a }
    }
    case 'hsl': {
      const [h1, s1, l1] = rgbToHsl(c1.r, c1.g, c1.b)
      const [h2, s2, l2] = rgbToHsl(c2.r, c2.g, c2.b)
      const hh = hueLerp(w1 > 0 ? h1 : NaN, w2 > 0 ? h2 : NaN, u, hue)
      const [r, g, b] = hslToRgb(hh, pre(s1, s2), pre(l1, l2))
      return { r, g, b, a }
    }
    case 'oklch': {
      const [L1, C1, H1] = oklabToOklch(...rgbaToOklab(c1))
      const [L2, C2, H2] = oklabToOklch(...rgbaToOklab(c2))
      const H = hueLerp(w1 > 0 ? H1 : NaN, w2 > 0 ? H2 : NaN, u, hue)
      const [L, A, B] = oklchToOklab(pre(L1, L2), Math.max(0, pre(C1, C2)), H)
      return oklabToRgba(L, A, B, a)
    }
    default: {
      const [L1, A1, B1] = rgbaToOklab(c1)
      const [L2, A2, B2] = rgbaToOklab(c2)
      return oklabToRgba(pre(L1, L2), pre(A1, A2), pre(B1, B2), a)
    }
  }
}

/** 字符串版混色；解析不了的一端直接返回另一端 */
export function mixColor(c1: string, c2: string, u: number, space: ColorSpace = 'oklab', hue: HueMode = 'shorter'): string {
  const a = parseColor(c1)
  const b = parseColor(c2)
  if (!a) return c2
  if (!b) return c1
  if (u === 0) return toCss(a)
  if (u === 1) return toCss(b)
  return toCss(mixRgba(a, b, u, space, hue))
}

export interface ColorStop {
  /** 位置 0..1 */
  at: number
  color: string
}

/** 多停靠点渐变在 u 处的颜色 */
export function sampleStops(stops: readonly ColorStop[], u: number, space: ColorSpace = 'oklab'): string {
  if (!stops.length) return 'rgba(0,0,0,0)'
  const sorted = [...stops].sort((a, b) => a.at - b.at)
  if (u <= sorted[0].at) return sorted[0].color
  const last = sorted[sorted.length - 1]
  if (u >= last.at) return last.color
  for (let i = 0; i < sorted.length - 1; i += 1) {
    const a = sorted[i]
    const b = sorted[i + 1]
    if (u >= a.at && u <= b.at) {
      const span = b.at - a.at
      return mixColor(a.color, b.color, span > 1e-9 ? (u - a.at) / span : 1, space)
    }
  }
  return last.color
}

/**
 * Canvas 渐变在 sRGB 里插值；要 OKLab/线性效果时，把每对相邻停靠点加密成 n 个中间点。
 * 返回可以直接 addColorStop 的列表。
 */
export function densifyStops(stops: readonly ColorStop[], space: ColorSpace = 'oklab', n = 8): ColorStop[] {
  const sorted = [...stops].sort((a, b) => a.at - b.at)
  if (space === 'srgb' || sorted.length < 2) return sorted.map((s) => ({ at: Math.max(0, Math.min(1, s.at)), color: s.color }))
  const out: ColorStop[] = []
  const steps = Math.max(1, Math.min(16, Math.round(n)))
  for (let i = 0; i < sorted.length - 1; i += 1) {
    const a = sorted[i]
    const b = sorted[i + 1]
    for (let k = 0; k < steps; k += 1) {
      const u = k / steps
      out.push({ at: Math.max(0, Math.min(1, a.at + (b.at - a.at) * u)), color: k === 0 ? a.color : mixColor(a.color, b.color, u, space) })
    }
  }
  const last = sorted[sorted.length - 1]
  out.push({ at: Math.max(0, Math.min(1, last.at)), color: last.color })
  return out
}

/** 在一组颜色间均匀插出 n 个（manim color_gradient） */
export function colorGradient(colors: readonly string[], n: number, space: ColorSpace = 'oklab'): string[] {
  if (!colors.length || n <= 0) return []
  if (colors.length === 1 || n === 1) return Array.from({ length: n }, () => colors[0])
  const stops = colors.map((color, i) => ({ at: i / (colors.length - 1), color }))
  return Array.from({ length: n }, (_, i) => sampleStops(stops, i / (n - 1), space))
}

// ── 亮度 / 对比 / 调色 ──────────────────────────────────────────────

/** 相对亮度（线性 RGB，Rec.709 权重） */
export function luminance(color: string | RGBA): number {
  const c = typeof color === 'string' ? parseColor(color) : color
  if (!c) return 0
  return 0.2126 * toLinear(c.r) + 0.7152 * toLinear(c.g) + 0.0722 * toLinear(c.b)
}

/** WCAG 对比度 1..21 */
export function contrast(c1: string | RGBA, c2: string | RGBA): number {
  const y1 = luminance(c1)
  const y2 = luminance(c2)
  return (Math.max(y1, y2) + 0.05) / (Math.min(y1, y2) + 0.05)
}

/** 自动文字色：背景亮度 > 0.179 用深色字，否则白字（两者对比度相等的分界点） */
export function autoInk(bg: string, dark = '#111111', light = '#FFFFFF'): string {
  return contrast(bg, dark) >= contrast(bg, light) ? dark : light
}

function adjustLch(color: string, f: (L: number, C: number, H: number) => [number, number, number]): string {
  const c = parseColor(color)
  if (!c) return color
  const [L, C, H] = oklabToOklch(...rgbaToOklab(c))
  const [L2, C2, H2] = f(L, C, H)
  const [l, a, b] = oklchToOklab(Math.max(0, Math.min(1, L2)), Math.max(0, C2), H2)
  return toCss(oklabToRgba(l, a, b, c.a))
}

export const lighten = (color: string, dL: number): string => adjustLch(color, (L, C, H) => [L + dL, C, H])
export const darken = (color: string, dL: number): string => adjustLch(color, (L, C, H) => [L - dL, C, H])
export const saturate = (color: string, k: number): string => adjustLch(color, (L, C, H) => [L, C * k, H])
export const rotateHue = (color: string, deg: number): string =>
  adjustLch(color, (L, C, H) => [L, C, Number.isFinite(H) ? H + deg : H])
export const tint = (color: string, u: number): string => mixColor(color, '#ffffff', u)
export const shade = (color: string, u: number): string => mixColor(color, '#000000', u)

// ── 色板 / 随机色 ────────────────────────────────────────────────────

/** 精选色板（出自研究报告里各项目的实际取值） */
export const PALETTES: Record<string, readonly string[]> = {
  captionTikTok: ['#FFFFFF', '#39E508'],
  marker: ['#FDD835', '#FACC15'],
  glitchRGB: ['#FF00FF', '#00FFFF'],
  mintNeon: ['#14CF93', '#64FFDA', '#03E9F4', '#F43F5E', '#FFF900', '#FF6C00', '#1E293B'],
  diamond4: ['#F79F1F', '#12CBC4', '#ED4C67', '#A3CB38'],
  sunsetGlow: ['#4158D0', '#C850C0', '#FFCC70'],
  explainer: ['#F7F8FA', '#E8EBF0', '#7C3AED', '#9CA3AF', '#C3CCDD', '#A5B1CC'],
  skeleton: ['#ECF0F1', '#1C2325'],
  nightSky: ['#9EC1FF', '#FFD9A8', '#072A39'],
  ledPurple: ['#A855F7'],
  spinnerGrad: ['#EC4899', '#2563EB'],
  manimIndicate: ['#FFFF00'],
  confetti: ['#26CCFF', '#A25AFD', '#FF5E7E', '#88FF5A', '#FCFF42', '#FFA62D', '#FF36FF']
}

/**
 * 带种子的随机色（在 LCH 里取，保证观感一致）：
 * vibrant 鲜艳 / pastel 粉彩 / dark 深色 / sine 调色板游走（t=i/n）
 */
export function randomColor(mode: 'vibrant' | 'pastel' | 'dark' | 'sine', u1: number, u2 = 0.5, u3 = 0.5): string {
  if (mode === 'sine') {
    const t = u1
    const r = 80 * Math.sin(4 * Math.PI * t + 0.01) + 150
    const g = 50 * Math.sin(4 * Math.PI * t + 4.6) + 200
    const b = 100 * Math.sin(4 * Math.PI * t + 2.3) + 150
    return toCss({ r: r / 255, g: g / 255, b: b / 255, a: 1 })
  }
  const ranges = {
    vibrant: { L: [57, 81], C: [45, 83] },
    pastel: { L: [86, 94], C: [9, 26] },
    dark: { L: [10, 20], C: [75, 125] }
  }[mode]
  const L = ranges.L[0] + (ranges.L[1] - ranges.L[0]) * u1
  let C = ranges.C[0] + (ranges.C[1] - ranges.C[0]) * u2
  const H = 360 * u3
  // 出色域就降彩度（二分）
  for (let i = 0; i < 12; i += 1) {
    const hr = (H * Math.PI) / 180
    const rgb = labToRgb(L, C * Math.cos(hr), C * Math.sin(hr))
    if (rgb.every((v) => v >= -1e-3 && v <= 1.001)) break
    C *= 0.8
  }
  const hr = (H * Math.PI) / 180
  const [r, g, b] = labToRgb(L, C * Math.cos(hr), C * Math.sin(hr))
  return toCss({ r, g, b, a: 1 })
}
