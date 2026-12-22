/**
 * 节奏快切 风格 2 / 3 用的滤镜库：一块画面（源画布上的 sx,sy,sw,sh）→ 一张画好的 dw×dh 画布。
 *
 * 两类：
 * - 多层版式 各风格里已有的滤镜（直接调那几个风格文件导出的函数，出处见 FILTERS 第三列）：平涂插画、油画、热成像、复印网点、
 *   孔版颗粒、双色海报、漫画网点、印刷双色、圆珠笔、黑白复印、单色海报；
 * - 新做的：马赛克、像素画、扫描线、点阵屏、黑白剪影、黑白网点、灰调复印、彩色网点、字符画、故障。
 *
 * 规矩：都在缩小的画布上算（长边 ≤ 约 720），结果放在按滤镜名复用的画布里（同一帧同一个滤镜只用一次，够用）；
 * 颗粒 / 抖动按效果条时间分档（预览和导出一样），不每帧乱闪。
 */
import { clamp01, hash, type Ctx } from './fxWgKit'
import { layer, mono, setGrainTime } from './fxEb3h'
import { duotone } from './fxEb3c'
import { doodleBackground } from './fxEb3mPaint'
import { oilify } from './fxEb3Oil'
import { heat } from './fxEb3i'
import { xerox } from './fxEb3NordXerox'
import { riso } from './fxEb3Ceramic'
import { duoInPlace } from './fxEb3Duo'
import { toneInPlace as mangaTone } from './fxEb3q'
import { toneInPlace as printTone } from './fxEb3p'
import { toneInk } from './fxEb3Sketch'

/** 滤镜表：[id, 名字, 出处]（出处写进技能文档；顺序 = 面板里的顺序） */
export const FILTERS: ReadonlyArray<readonly [string, string, string]> = [
  ['paint', '平涂插画', '多层版式 风格16 涂鸦房间'],
  ['oil', '油画', '多层版式 风格34 厚涂油画'],
  ['thermal', '热成像', '多层版式 风格12 热像拼接'],
  ['xerox', '复印网点', '多层版式 风格41 黄色复印'],
  ['riso', '孔版颗粒', '多层版式 风格48 釉粉瓷展'],
  ['duo', '双色海报', '多层版式 风格30 双色海报'],
  ['manga', '漫画网点', '多层版式 风格20 漫画分格'],
  ['print', '印刷双色', '多层版式 风格19 复古印刷海报'],
  ['pen', '圆珠笔', '多层版式 风格27 手绘蓝笔'],
  ['mono', '黑白复印', '多层版式 风格11 黑白显影'],
  ['poster', '单色海报', '多层版式 风格6 花爆海报'],
  ['mosaic', '马赛克', '新'],
  ['pixel', '像素画', '新'],
  ['scan', '扫描线', '新'],
  ['led', '点阵屏', '新'],
  ['stencil', '黑白剪影', '新'],
  ['dots', '黑白网点', '新'],
  ['grit', '灰调复印', '新'],
  ['cmyk', '彩色网点', '新'],
  ['ascii', '字符画', '新'],
  ['glitch', '故障', '新']
]
export const FILTER_IDS: readonly string[] = FILTERS.map((f) => f[0])
export const filterName = (id: string): string => FILTERS.find((f) => f[0] === id)?.[1] ?? id

/** 每个滤镜调用时的上下文：t = 效果条时间（秒），S = 画面短边，key = 缓存用（片段 id 等） */
export type FilterCtx = { t: number; S: number; key: string }

// ── 小工具 ───────────────────────────────────────────────────────────

/** 源那一块缩放画进名为 name 的画布（w×h），可带 CSS 滤镜 */
function grab(name: string, src: CanvasImageSource, sx: number, sy: number, sw: number, sh: number, w: number, h: number, filter = 'none', smooth = true): { c: HTMLCanvasElement; g: Ctx } | null {
  const l = layer(name, Math.max(2, Math.round(w)), Math.max(2, Math.round(h)))
  if (!l) return null
  l.g.imageSmoothingEnabled = smooth
  l.g.imageSmoothingQuality = 'high'
  l.g.filter = filter
  l.g.fillStyle = '#808080'
  l.g.fillRect(0, 0, l.c.width, l.c.height)
  l.g.drawImage(src, sx, sy, sw, sh, 0, 0, l.c.width, l.c.height)
  l.g.filter = 'none'
  return l
}
/** 输出画布：把小图 c 放大到 dw×dh（smooth = 平滑放大） */
function upscale(name: string, c: CanvasImageSource, cw: number, ch: number, dw: number, dh: number, smooth: boolean, bg?: string): HTMLCanvasElement | null {
  const o = layer(`eb5f-out-${name}`, Math.max(2, Math.round(dw)), Math.max(2, Math.round(dh)))
  if (!o) return null
  if (bg) {
    o.g.fillStyle = bg
    o.g.fillRect(0, 0, o.c.width, o.c.height)
  }
  o.g.imageSmoothingEnabled = smooth
  o.g.imageSmoothingQuality = 'high'
  o.g.drawImage(c, 0, 0, cw, ch, 0, 0, o.c.width, o.c.height)
  return o.c
}
function pixels(g: Ctx, w: number, h: number): ImageData | null {
  try {
    return g.getImageData(0, 0, w, h)
  } catch {
    return null
  }
}
const lumOf = (d: Uint8ClampedArray, i: number): number => (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255
/** 一块画面的亮度范围（抽样 2% / 98%），用来自动拉开反差 */
function levels(d: Uint8ClampedArray): [number, number] {
  const hist = new Uint32Array(64)
  let n = 0
  for (let i = 0; i < d.length; i += 4 * 7) {
    hist[Math.min(63, Math.floor(lumOf(d, i) * 64))] += 1
    n += 1
  }
  let lo = 0
  let acc = 0
  for (; lo < 63; lo += 1) {
    acc += hist[lo]
    if (acc > n * 0.02) break
  }
  let hi = 63
  acc = 0
  for (; hi > 0; hi -= 1) {
    acc += hist[hi]
    if (acc > n * 0.02) break
  }
  const a = lo / 64
  const b = Math.max(a + 0.15, (hi + 1) / 64)
  return [a, b]
}
/** 显示尺寸限到长边 ≤ cap，返回缩放后的 w,h（逐像素滤镜都在这个尺寸上做） */
function capped(dw: number, dh: number, cap: number): [number, number] {
  const k = Math.min(1, cap / Math.max(dw, dh))
  return [Math.max(4, Math.round(dw * k)), Math.max(4, Math.round(dh * k))]
}

// 平涂插画的调色板：照参考那种城市插画（天蓝路面、橙黄楼、绿树、红车）
const PAINT_PALETTE = ['#2fa6e8', '#62c4f0', '#1d6fc2', '#f6c22c', '#f39a26', '#e8542e', '#d8322c', '#7cc04a', '#3c9a44', '#246b3a', '#f5d5ae', '#b46a3c', '#c95c9a', '#8d6fd8']

// ── 主入口 ───────────────────────────────────────────────────────────

/** 把 src 的 (sx,sy,sw,sh) 做成滤镜 id 的样子，返回 dw×dh 的画布；不认识的 id 当 paint */
export function runFilter(id: string, src: CanvasImageSource, sx: number, sy: number, sw: number, sh: number, dw: number, dh: number, fc: FilterCtx): HTMLCanvasElement | null {
  if (typeof document === 'undefined' || sw < 4 || sh < 4 || dw < 4 || dh < 4) return null
  const { t, S } = fc
  const step12 = Math.floor(t * 12)
  switch (id) {
    case 'oil': {
      // 多层版式 的油画色块化 + 颜色压几档（厚涂的色块）+ 斜向笔触纹
      const [cw, ch] = capped(dw, dh, 300)
      const l = layer('eb5f-oil-a', cw, ch)
      if (!l) return null
      l.g.filter = 'saturate(1.7) contrast(1.25) brightness(1.08)'
      oilify(l.g, src, sx, sy, sw, sh, { x: 0, y: 0, w: cw, h: ch }, 1)
      l.g.filter = 'none'
      const img = pixels(l.g, cw, ch)
      if (img) {
        const d = img.data
        const q = (v: number): number => Math.round(Math.round((v / 255) * 4) * 63.75)
        for (let i = 0; i < d.length; i += 4) {
          d[i] = q(d[i])
          d[i + 1] = q(d[i + 1])
          d[i + 2] = q(d[i + 2])
        }
        l.g.putImageData(img, 0, 0)
      }
      const o = upscale('oil', l.c, cw, ch, dw, dh, true)
      if (!o) return null
      const g = o.getContext('2d')
      if (g) {
        // 笔触：一层斜向短笔画（亮暗交替），soft-light 压上去
        g.save()
        g.globalCompositeOperation = 'soft-light'
        g.lineCap = 'round'
        const step = Math.max(5, S * 0.012)
        const len = step * 2.4
        for (let y = -step; y < o.height + step; y += step * 0.8) {
          for (let x = -step; x < o.width + step; x += step * 1.1) {
            const h = hash(x * 0.37 + y * 1.91)
            g.strokeStyle = h > 0.5 ? 'rgba(255,255,255,0.32)' : 'rgba(0,0,0,0.3)'
            g.lineWidth = step * (0.35 + h * 0.3)
            const a = -0.7 + (hash(x * 1.3 + y * 0.7) - 0.5) * 0.6
            g.beginPath()
            g.moveTo(x, y)
            g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len)
            g.stroke()
          }
        }
        g.restore()
      }
      return o
    }
    case 'thermal': {
      const small = heat(src, sx, sy, sw, sh, 'rainbow', 'eb5')
      return small ? upscale('thermal', small, small.width, small.height, dw, dh, true) : null
    }
    case 'xerox': {
      const [cw, ch] = capped(dw / 1.4, dh / 1.4, 560)
      const c = xerox('eb5-xerox', cw, ch, null, (g) => g.drawImage(src, sx, sy, sw, sh, 0, 0, cw, ch), [242, 214, 46], 5, 1.25, Math.floor(t * 8))
      return c ? upscale('xerox', c, c.width, c.height, dw, dh, false) : null
    }
    case 'riso': {
      const [cw, ch] = capped(dw, dh, 720)
      const c = riso(1, (g, w, h) => g.drawImage(src, sx, sy, sw, sh, 0, 0, w, h), cw, ch, '#ff3f8e', 1, 'riso')
      return c ? upscale('riso', c, c.width, c.height, dw, dh, false, '#fbf3ea') : null
    }
    case 'duo': {
      const [cw, ch] = capped(dw, dh, 640)
      const l = grab('eb5f-duo', src, sx, sy, sw, sh, cw, ch, 'contrast(1.1)')
      if (!l) return null
      duoInPlace(l.g, { x: 0, y: 0, w: l.c.width, h: l.c.height }, 'poster', '#1b2a6b', '#ffcf3a', 4)
      return upscale('duo', l.c, l.c.width, l.c.height, dw, dh, true)
    }
    case 'manga': {
      const [cw, ch] = capped(dw, dh, 760)
      const l = grab('eb5f-manga', src, sx, sy, sw, sh, cw, ch)
      if (!l) return null
      mangaTone(l.g, { x: 0, y: 0, w: l.c.width, h: l.c.height }, 'manga', '#f7f3ea', '#141414', 1)
      return upscale('manga', l.c, l.c.width, l.c.height, dw, dh, true)
    }
    case 'print': {
      const [cw, ch] = capped(dw, dh, 640)
      const l = grab('eb5f-print', src, sx, sy, sw, sh, cw, ch)
      if (!l) return null
      printTone(l.g, 0, 0, l.c.width, l.c.height, 'duo', '#1d3b8f', '#f6e9cf')
      return upscale('print', l.c, l.c.width, l.c.height, dw, dh, true)
    }
    case 'pen': {
      const [cw, ch] = capped(dw, dh, 640)
      const l = grab('eb5f-pen', src, sx, sy, sw, sh, cw, ch)
      if (!l) return null
      toneInk(l.g, { x: 0, y: 0, w: l.c.width, h: l.c.height }, 'ink', '#1f3fae', '#f6f1e4', step12 % 4)
      return upscale('pen', l.c, l.c.width, l.c.height, dw, dh, true)
    }
    case 'mono': {
      const [cw, ch] = capped(dw, dh, 760)
      const l = grab('eb5f-mono', src, sx, sy, sw, sh, cw, ch)
      if (!l) return null
      setGrainTime(t)
      const c = mono(l.c, l.c.width, l.c.height, 1, 0.7, 0.08, 'eb5mono')
      return c ? upscale('mono', c, c.width, c.height, dw, dh, true) : null
    }
    case 'poster': {
      const [cw, ch] = capped(dw, dh, 760)
      const l = grab('eb5f-poster', src, sx, sy, sw, sh, cw, ch)
      if (!l) return null
      const c = duotone(l.c, [232, 44, 64])
      return c ? upscale('poster', c, c.width, c.height, dw, dh, true) : null
    }
    case 'mosaic':
      return mosaic(src, sx, sy, sw, sh, dw, dh, S)
    case 'pixel':
      return pixelArt(src, sx, sy, sw, sh, dw, dh, S)
    case 'scan':
      return scan(src, sx, sy, sw, sh, dw, dh, S, t)
    case 'led':
      return led(src, sx, sy, sw, sh, dw, dh, S)
    case 'stencil':
      return stencil(src, sx, sy, sw, sh, dw, dh)
    case 'dots':
      return dots(src, sx, sy, sw, sh, dw, dh, S)
    case 'grit':
      return grit(src, sx, sy, sw, sh, dw, dh, step12)
    case 'cmyk':
      return cmyk(src, sx, sy, sw, sh, dw, dh, S, step12)
    case 'ascii':
      return ascii(src, sx, sy, sw, sh, dw, dh, S, Math.floor(t * 10))
    case 'glitch':
      return glitch(src, sx, sy, sw, sh, dw, dh, S, t)
    default:
      return paint(src, sx, sy, sw, sh, dw, dh, S, fc)
  }
}

// ── 平涂插画（多层版式 涂鸦房间的重绘：平涂高饱和色块 + 一点笔刷边） ─────────

function paint(src: CanvasImageSource, sx: number, sy: number, sw: number, sh: number, dw: number, dh: number, S: number, fc: FilterCtx): HTMLCanvasElement | null {
  const [cw, ch] = capped(dw, dh, 760)
  const l = grab('eb5f-paint', src, sx, sy, sw, sh, cw, ch, 'saturate(1.25)')
  if (!l) return null
  // 一秒画 8 张（定格的「沸腾」感），同一张里几帧直接用缓存
  const seed = Math.floor(fc.t * 8)
  const opt = {
    detail: 300,
    palette: PAINT_PALETTE,
    wall: '#f7efe0',
    mid: '#a9c9dd',
    dark: '#26304d',
    levels: [0.62, 0.24] as [number, number],
    ink: '#253049',
    ink2: '#f7efe0',
    line: 0.0032,
    lineArt: 0.35,
    wobble: 0.5,
    texture: 0.16,
    seed
  }
  const key = `eb5paint|${fc.key}|${seed}|${cw}x${ch}|${Math.round(sx)},${Math.round(sy)},${Math.round(sw)}`
  const c = doodleBackground(l.c, null, l.c.width, l.c.height, (S * cw) / Math.max(1, dw), opt, key)
  return c ? upscale('paint', c, c.width, c.height, dw, dh, true) : null
}

// ── 马赛克：大方块，直接放大不平滑 ─────────────────────────────────────

function mosaic(src: CanvasImageSource, sx: number, sy: number, sw: number, sh: number, dw: number, dh: number, S: number): HTMLCanvasElement | null {
  const cell = Math.max(6, S * 0.03)
  const cw = Math.max(3, Math.round(dw / cell))
  const ch = Math.max(3, Math.round(dh / cell))
  const l = grab('eb5f-mosaic', src, sx, sy, sw, sh, cw, ch, 'saturate(1.1)')
  return l ? upscale('mosaic', l.c, cw, ch, dw, dh, false) : null
}

// ── 像素画：小格子 + 颜色压成几档 + 深色格线 ─────────────────────────────

function pixelArt(src: CanvasImageSource, sx: number, sy: number, sw: number, sh: number, dw: number, dh: number, S: number): HTMLCanvasElement | null {
  const cell = Math.max(5, S * 0.02)
  const cw = Math.max(4, Math.round(dw / cell))
  const ch = Math.max(4, Math.round(dh / cell))
  const l = grab('eb5f-pixel', src, sx, sy, sw, sh, cw, ch, 'saturate(1.35) contrast(1.15)')
  if (!l) return null
  const img = pixels(l.g, cw, ch)
  if (!img) return null
  const d = img.data
  // 每个通道压成 5 档（像 16 色游戏机），暗部再压深一点
  const q = (v: number): number => Math.round(Math.round((v / 255) * 4) * 63.75)
  for (let i = 0; i < d.length; i += 4) {
    d[i] = q(d[i])
    d[i + 1] = q(d[i + 1])
    d[i + 2] = q(d[i + 2])
  }
  l.g.putImageData(img, 0, 0)
  const out = upscale('pixel', l.c, cw, ch, dw, dh, false)
  if (!out) return null
  const g = out.getContext('2d')
  if (!g) return out
  // 格线：每个像素块之间一条深色细线
  g.fillStyle = 'rgba(8,14,24,0.42)'
  const lw = Math.max(1, cell * 0.08)
  const kx = out.width / cw
  const ky = out.height / ch
  for (let x = 1; x < cw; x += 1) g.fillRect(Math.round(x * kx - lw / 2), 0, lw, out.height)
  for (let y = 1; y < ch; y += 1) g.fillRect(0, Math.round(y * ky - lw / 2), out.width, lw)
  return out
}

// ── 扫描线：偏冷的画面 + 横向细线 + 一点点色偏 ───────────────────────────

let scanTile: HTMLCanvasElement | null = null
function scan(src: CanvasImageSource, sx: number, sy: number, sw: number, sh: number, dw: number, dh: number, S: number, t: number): HTMLCanvasElement | null {
  const o = layer('eb5f-out-scan', Math.round(dw), Math.round(dh))
  if (!o) return null
  const { c, g } = o
  g.filter = 'saturate(0.75) contrast(1.12) brightness(1.06)'
  g.drawImage(src, sx, sy, sw, sh, 0, 0, c.width, c.height)
  g.filter = 'none'
  // 一层冷青色
  g.globalCompositeOperation = 'soft-light'
  g.fillStyle = '#7fb9d6'
  g.fillRect(0, 0, c.width, c.height)
  g.globalCompositeOperation = 'source-over'
  // 横线：周期约短边的 0.55%（至少 3 像素），暗线 + 亮线
  const P = Math.max(3, Math.round(S * 0.0055))
  if (!scanTile || scanTile.height !== P) {
    scanTile = document.createElement('canvas')
    scanTile.width = 1
    scanTile.height = P
    const tg = scanTile.getContext('2d')
    if (tg) {
      tg.fillStyle = 'rgba(20,40,60,0.38)'
      tg.fillRect(0, 0, 1, Math.max(1, Math.round(P * 0.4)))
      tg.fillStyle = 'rgba(230,248,255,0.14)'
      tg.fillRect(0, Math.round(P * 0.55), 1, 1)
    }
  }
  const pat = g.createPattern(scanTile, 'repeat')
  if (pat) {
    g.fillStyle = pat
    g.fillRect(0, 0, c.width, c.height)
  }
  // 一条慢慢往下走的亮带
  const y = ((t * 0.18) % 1.2 - 0.1) * c.height
  const gr = g.createLinearGradient(0, y - c.height * 0.08, 0, y + c.height * 0.08)
  gr.addColorStop(0, 'rgba(255,255,255,0)')
  gr.addColorStop(0.5, 'rgba(255,255,255,0.12)')
  gr.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = gr
  g.fillRect(0, y - c.height * 0.08, c.width, c.height * 0.16)
  return c
}

// ── 点阵屏：单色青绿 LED，一格一个亮点 + 一点辉光 ─────────────────────────

function led(src: CanvasImageSource, sx: number, sy: number, sw: number, sh: number, dw: number, dh: number, S: number): HTMLCanvasElement | null {
  const cell = Math.max(4, S * 0.011)
  const cols = Math.max(4, Math.round(dw / cell))
  const rows = Math.max(4, Math.round(dh / cell))
  const l = grab('eb5f-led-s', src, sx, sy, sw, sh, cols, rows, 'grayscale(1)')
  if (!l) return null
  const img = pixels(l.g, cols, rows)
  if (!img) return null
  const [lo, hi] = levels(img.data)
  // 每格 4×4：3×3 亮、1 像素缝
  const big = layer('eb5f-led-b', cols * 4, rows * 4)
  if (!big) return null
  const out = big.g.createImageData(cols * 4, rows * 4)
  const o = out.data
  const d = img.data
  const W4 = cols * 4
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      const u = clamp01((lumOf(d, (y * cols + x) * 4) - lo) / (hi - lo))
      const v = Math.pow(u, 1.25)
      const r = 20 + 150 * v
      const gg = 40 + 215 * v
      const b = 38 + 200 * v
      for (let j = 0; j < 4; j += 1) {
        for (let i = 0; i < 4; i += 1) {
          const p = ((y * 4 + j) * W4 + x * 4 + i) * 4
          const gap = i === 3 || j === 3
          const edge = !gap && (i === 0 || i === 2) && (j === 0 || j === 2)
          const k = gap ? 0.06 : edge ? 0.75 : 1
          o[p] = 4 + r * k
          o[p + 1] = 10 + gg * k
          o[p + 2] = 10 + b * k
          o[p + 3] = 255
        }
      }
    }
  }
  big.g.putImageData(out, 0, 0)
  const res = upscale('led', big.c, cols * 4, rows * 4, dw, dh, true, '#040a0a')
  if (!res) return null
  const g = res.getContext('2d')
  if (g) {
    // 辉光
    g.globalCompositeOperation = 'lighter'
    g.globalAlpha = 0.35
    g.filter = `blur(${Math.max(1.5, cell * 0.45).toFixed(1)}px)`
    g.drawImage(big.c, 0, 0, big.c.width, big.c.height, 0, 0, res.width, res.height)
    g.filter = 'none'
    g.globalAlpha = 1
    g.globalCompositeOperation = 'source-over'
  }
  return res
}

// ── 黑白剪影：一刀切的黑白（按画面自己的中间亮度切），边是平滑的 ───────────────

function stencil(src: CanvasImageSource, sx: number, sy: number, sw: number, sh: number, dw: number, dh: number): HTMLCanvasElement | null {
  const [cw, ch] = capped(dw / 1.6, dh / 1.6, 480)
  const l = grab('eb5f-stencil', src, sx, sy, sw, sh, cw, ch, 'grayscale(1) blur(0.6px)')
  if (!l) return null
  const img = pixels(l.g, cw, ch)
  if (!img) return null
  const d = img.data
  const [lo, hi] = levels(d)
  const mid = lo + (hi - lo) * 0.46
  for (let i = 0; i < d.length; i += 4) {
    // 窄的过渡带：放大后边缘是顺的，不是锯齿
    const u = clamp01((lumOf(d, i) - mid) / 0.05 + 0.5)
    const v = u * 255
    d[i] = v
    d[i + 1] = v
    d[i + 2] = v
    d[i + 3] = 255
  }
  l.g.putImageData(img, 0, 0)
  const out = upscale('stencil', l.c, cw, ch, dw, dh, true)
  if (!out) return null
  const g = out.getContext('2d')
  if (g) {
    // 放大后再收一次边（变硬）
    g.filter = 'contrast(3)'
    g.drawImage(out, 0, 0)
    g.filter = 'none'
  }
  return out
}

// ── 黑白网点：黑底上白点，点的大小按亮度 ───────────────────────────────

function dots(src: CanvasImageSource, sx: number, sy: number, sw: number, sh: number, dw: number, dh: number, S: number): HTMLCanvasElement | null {
  const cell = Math.max(4, S * 0.012)
  const cols = Math.max(4, Math.round(dw / cell))
  const rows = Math.max(4, Math.round(dh / cell))
  const l = grab('eb5f-dots-s', src, sx, sy, sw, sh, cols, rows, 'grayscale(1)')
  if (!l) return null
  const img = pixels(l.g, cols, rows)
  if (!img) return null
  const [lo, hi] = levels(img.data)
  const o = layer('eb5f-out-dots', Math.round(dw), Math.round(dh))
  if (!o) return null
  const g = o.g
  g.fillStyle = '#050505'
  g.fillRect(0, 0, o.c.width, o.c.height)
  g.fillStyle = '#f4f4f0'
  const kx = o.c.width / cols
  const ky = o.c.height / rows
  const rMax = Math.min(kx, ky) * 0.62
  g.beginPath()
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      const u = clamp01((lumOf(img.data, (y * cols + x) * 4) - lo) / (hi - lo))
      const r = rMax * Math.sqrt(u)
      if (r < 0.35) continue
      const cx = (x + 0.5) * kx
      const cy = (y + 0.5) * ky
      g.moveTo(cx + r, cy)
      g.arc(cx, cy, r, 0, Math.PI * 2)
    }
  }
  g.fill()
  return o.c
}

// ── 灰调复印：发灰的黑白 + 粗颗粒 + 暗斑（复印了好几遍的那种） ───────────────

function grit(src: CanvasImageSource, sx: number, sy: number, sw: number, sh: number, dw: number, dh: number, step: number): HTMLCanvasElement | null {
  const [cw, ch] = capped(dw / 1.25, dh / 1.25, 620)
  const l = grab('eb5f-grit', src, sx, sy, sw, sh, cw, ch, 'grayscale(1)')
  if (!l) return null
  const img = pixels(l.g, cw, ch)
  if (!img) return null
  const d = img.data
  const [lo, hi] = levels(d)
  const ph = (step % 3) * 7.31
  for (let y = 0; y < ch; y += 1) {
    for (let x = 0; x < cw; x += 1) {
      const i = (y * cw + x) * 4
      let u = clamp01((lumOf(d, i) - lo) / (hi - lo))
      // S 形拉开（亮部发白、暗部发黑），再加粗颗粒
      u = u * u * (3 - 2 * u)
      const n = hash(x * 0.913 + y * 7.17 + ph) - 0.5
      const n2 = hash(Math.floor(x / 2) * 3.1 + Math.floor(y / 2) * 11.7 + ph) - 0.5
      u = clamp01(u * 1.12 - 0.02 + n * 0.22 + n2 * 0.16)
      // 亮处偶尔一颗暗斑（复印机的灰尘）
      if (u > 0.7 && hash(x * 1.7 + y * 2.9 + ph * 3) > 0.992) u = 0.25
      const v = 18 + u * 220
      d[i] = v
      d[i + 1] = v
      d[i + 2] = v * 0.98
      d[i + 3] = 255
    }
  }
  l.g.putImageData(img, 0, 0)
  return upscale('grit', l.c, cw, ch, dw, dh, true)
}

// ── 彩色网点：CMYK 四色各一个角度的网屏，印在米白纸上 ───────────────────────

const SCREEN = [
  [Math.cos(0.26), Math.sin(0.26)], // C 15°
  [Math.cos(1.31), Math.sin(1.31)], // M 75°
  [1, 0], // Y 0°
  [Math.cos(0.785), Math.sin(0.785)] // K 45°
] as const
function cmyk(src: CanvasImageSource, sx: number, sy: number, sw: number, sh: number, dw: number, dh: number, S: number, step: number): HTMLCanvasElement | null {
  const [cw, ch] = capped(dw / 1.35, dh / 1.35, 560)
  const l = grab('eb5f-cmyk', src, sx, sy, sw, sh, cw, ch, 'saturate(1.3) contrast(1.08)')
  if (!l) return null
  const img = pixels(l.g, cw, ch)
  if (!img) return null
  const d = img.data
  const P = Math.max(3.2, (S * 0.0075 * cw) / Math.max(1, dw))
  const w = (Math.PI * 2) / P
  const ph = (step % 2) * 0.37
  for (let y = 0; y < ch; y += 1) {
    for (let x = 0; x < cw; x += 1) {
      const i = (y * cw + x) * 4
      const r = d[i] / 255
      const g = d[i + 1] / 255
      const b = d[i + 2] / 255
      const k = 1 - Math.max(r, g, b)
      const inv = 1 / Math.max(1e-3, 1 - k)
      const inks = [(1 - r - k) * inv, (1 - g - k) * inv, (1 - b - k) * inv, k]
      let cr = 247
      let cg = 241
      let cb = 228
      for (let c = 0; c < 4; c += 1) {
        const [ca, sa] = SCREEN[c]
        const u = (x * ca + y * sa) * w
        const v = (-x * sa + y * ca) * w
        // 网点：cos·cos 的格子，覆盖率越高点越大
        const scr = 0.5 + 0.25 * (Math.cos(u + ph) + Math.cos(v))
        const cov = clamp01(inks[c] * (c === 3 ? 1.05 : 0.95))
        if (cov > scr + (hash(x * 3.3 + y * 1.1 + c) - 0.5) * 0.12) {
          if (c === 0) cr *= 0.08
          else if (c === 1) cg *= 0.12
          else if (c === 2) cb *= 0.1
          else {
            cr *= 0.18
            cg *= 0.18
            cb *= 0.2
          }
        }
      }
      d[i] = cr
      d[i + 1] = cg
      d[i + 2] = cb
      d[i + 3] = 255
    }
  }
  l.g.putImageData(img, 0, 0)
  return upscale('cmyk', l.c, cw, ch, dw, dh, true)
}

// ── 字符画：黑底，亮的地方字符密（绿色等宽字） ─────────────────────────────

const RAMP = ' .:-=+*#%@'
function ascii(src: CanvasImageSource, sx: number, sy: number, sw: number, sh: number, dw: number, dh: number, S: number, step: number): HTMLCanvasElement | null {
  const cell = Math.max(6, S * 0.017)
  const cols = Math.max(4, Math.round(dw / (cell * 0.62)))
  const rows = Math.max(4, Math.round(dh / cell))
  const l = grab('eb5f-ascii-s', src, sx, sy, sw, sh, cols, rows, 'grayscale(1)')
  if (!l) return null
  const img = pixels(l.g, cols, rows)
  if (!img) return null
  const [lo, hi] = levels(img.data)
  const o = layer('eb5f-out-ascii', Math.round(dw), Math.round(dh))
  if (!o) return null
  const g = o.g
  g.fillStyle = '#030805'
  g.fillRect(0, 0, o.c.width, o.c.height)
  const kx = o.c.width / cols
  const ky = o.c.height / rows
  g.font = `700 ${Math.round(ky * 1.02)}px "Consolas", "Courier New", monospace`
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  for (let y = 0; y < rows; y += 1) {
    let lineTone = -1
    for (let x = 0; x < cols; x += 1) {
      const u = clamp01((lumOf(img.data, (y * cols + x) * 4) - lo) / (hi - lo))
      const ci = Math.min(RAMP.length - 1, Math.floor(u * RAMP.length))
      if (ci === 0) continue
      // 偶尔一个字跳一下（终端在刷新）
      const ch2 = hash(x * 1.3 + y * 7.1 + step) > 0.985 ? '01'[Math.floor(hash(x + y + step) * 2)] : RAMP[ci]
      const tone = Math.round(u * 4)
      if (tone !== lineTone) {
        g.fillStyle = `rgb(${60 + tone * 30},${150 + tone * 26},${90 + tone * 25})`
        lineTone = tone
      }
      g.fillText(ch2, (x + 0.5) * kx, (y + 0.5) * ky)
    }
  }
  return o.c
}

// ── 故障：RGB 三色错开 + 几条横向错位条（每 0.15 秒换一次） ───────────────────

function glitch(src: CanvasImageSource, sx: number, sy: number, sw: number, sh: number, dw: number, dh: number, S: number, t: number): HTMLCanvasElement | null {
  const base = grab('eb5f-glitch-a', src, sx, sy, sw, sh, dw, dh, 'contrast(1.12) saturate(1.2)')
  if (!base) return null
  const o = layer('eb5f-out-glitch', base.c.width, base.c.height)
  const ch = layer('eb5f-glitch-c', base.c.width, base.c.height)
  if (!o || !ch) return null
  const W = o.c.width
  const H = o.c.height
  const step = Math.floor(t / 0.15)
  const amt = S * 0.006 * (0.6 + hash(step * 3.1) * 0.8)
  o.g.fillStyle = '#000'
  o.g.fillRect(0, 0, W, H)
  // 三个通道各画一份（multiply 掉另外两色），lighter 叠回来
  const chans: Array<[string, number, number]> = [
    ['#ff0000', -amt, 0],
    ['#00ff00', 0, 0],
    ['#0000ff', amt, amt * 0.3]
  ]
  for (const [col, dx, dy] of chans) {
    ch.g.globalCompositeOperation = 'source-over'
    ch.g.drawImage(base.c, 0, 0)
    ch.g.globalCompositeOperation = 'multiply'
    ch.g.fillStyle = col
    ch.g.fillRect(0, 0, W, H)
    o.g.globalCompositeOperation = 'lighter'
    o.g.drawImage(ch.c, dx, dy)
  }
  o.g.globalCompositeOperation = 'source-over'
  // 横向错位条
  const n = 3 + Math.floor(hash(step * 7.7) * 4)
  for (let i = 0; i < n; i += 1) {
    if (hash(step * 1.9 + i * 5.3) < 0.35) continue
    const y = hash(step * 2.3 + i * 9.1) * H
    const h = H * (0.015 + hash(step * 4.1 + i) * 0.06)
    const dx = (hash(step * 5.7 + i * 2.2) - 0.5) * S * 0.08
    o.g.drawImage(o.c, 0, y, W, h, dx, y, W, h)
  }
  // 细扫描线
  o.g.fillStyle = 'rgba(0,0,0,0.18)'
  const P = Math.max(2, Math.round(S * 0.004))
  for (let y = 0; y < H; y += P * 2) o.g.fillRect(0, y, W, P)
  return o.c
}

/** 面板缩略图用：一个滤镜的代表色（缩略图画色块） */
export function filterSwatch(id: string): [string, string] {
  const m: Record<string, [string, string]> = {
    paint: ['#2fa6e8', '#f39a26'],
    oil: ['#b46a3c', '#f6c22c'],
    thermal: ['#2b1bd6', '#ffc400'],
    xerox: ['#f2d62e', '#0b0b0c'],
    riso: ['#fbf3ea', '#ff3f8e'],
    duo: ['#1b2a6b', '#ffcf3a'],
    manga: ['#f7f3ea', '#141414'],
    print: ['#1d3b8f', '#f6e9cf'],
    pen: ['#f6f1e4', '#1f3fae'],
    mono: ['#ffffff', '#000000'],
    poster: ['#e82c40', '#ffffff'],
    mosaic: ['#4d8a8f', '#e0b48a'],
    pixel: ['#1b3a5c', '#e8a07a'],
    scan: ['#9cc4d6', '#2b3c48'],
    led: ['#040a0a', '#9ff0e0'],
    stencil: ['#000000', '#ffffff'],
    dots: ['#050505', '#f4f4f0'],
    grit: ['#e6e4de', '#2a2a2a'],
    cmyk: ['#00a0d6', '#e8308a'],
    ascii: ['#030805', '#7cf09b'],
    glitch: ['#ff2050', '#20e0ff']
  }
  return m[id] ?? ['#888888', '#ffffff']
}
export const clampFilter = (id: string): string => (FILTER_IDS.includes(id) ? id : 'paint')
