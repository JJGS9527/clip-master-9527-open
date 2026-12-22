/**
 * 视频效果「多层版式」：第四十一种剪辑风格「黄色复印」（fx-eb3-nord-xerox），霓虹海报九色系列的明黄。
 *
 * 明黄底 + 黑色粗字，整张画面像一张复印件（参考图三月那张）：
 * - 顶上一块黑色色块，里面明黄窄粗字标题撑满；最下面一行撑满的黑色大字；色块边上散着小号信息字。
 * - 主画面放在中间一个大矩形里，做成**黄黑两色的复印效果**：先画到小离屏画布，灰度 → 自动色阶 → 高反差阈值 + 45° 网点 + 颗粒，
 *   暗部黑、亮部黄，再放大回去；矩形四角有套准十字线。
 * - 整张叠一层细颗粒噪点和复印机横纹（1/4 分辨率的小画布上算，缓慢闪动）。
 * - 换内容一律用**扫描光条**：一道亮白偏黄的横向光条从上往下扫过，光条上方是新内容，下方还是旧内容。
 *   开场整张纸被扫出来；字幕（主画面下面的黑块，明黄撑满字）每换一句被扫一遍；讲到素材时光条扫过主画面框换成素材（素材也复印，参数可关），讲完扫回来。
 * - 重点词：一个巨大的黑色字像盖章一样「啪」地印在主画面下半截（脸下方，带明黄描边和颗粒缺损的边），整张纸震一下，停 hold 秒。
 *
 * 眉头注释不 import 引擎（技能索引自检会把引擎换成桩），元件表照本文件写，改元件时一起改。
 */

import { withCards } from './fxEb3Cards'
import { strParam as wstr, numParam as wnum, boolParam, type MotionValues } from './motionParams'
import { effectFont } from './effectFonts'
import { type Eb3EffectDef, type Eb3Painter } from './fxEb3'
import { B, C, I, R, T, clamp, clamp01, frameOf, sec, timeOf, type Box, type Ctx, type FxItem } from './fxWgKit'
import {
  NORD,
  activeAt,
  autoLines,
  canvasOf,
  drawCover,
  drawFace,
  faceIn,
  faceYOf,
  fillText,
  hash,
  hold3,
  inSecOf,
  infoText,
  isCjk,
  matSpans,
  outCubic,
  smooth,
  subOf,
  tag,
  wordSpans,
  type NordTools,
  type Span
} from './fxEb3Nord'
import { trySubFx } from './fxEb3Subs'

export const EB3NXER_EFFECT_ASSETS: Eb3EffectDef[] = [
  {
    id: 'fx-eb3-nord-xerox',
    name: '黄色复印（整片：明黄底黑粗字的复印件海报；主画面做成黄黑网点复印效果，整张带颗粒；换字幕 / 素材都用一道扫描光条从上往下扫；重点词像盖章一样印上去。加在口播片段上）',
    category: 'eb3',
    durationFrames: 300,
    params: [
      T('title', '顶上黑块里的标题', '复印一份给你'),
      T('foot', '最下面一行撑满的黑色大字', 'MÄRZ'),
      T('kicker', '主画面左上角小标签', 'COPY Nº 041'),
      T('words', '重点词（「秒 文字」用 | 分隔，像盖章一样印在脸下方，停 hold 秒；字前面加 % = 大数字卡（数字/说明）、> = 清单卡（a/b/c）、" = 金句卡、= = 对比卡（左/右））', ''),
      C('color', '主色（纸色）', NORD.yellow),
      R('faceY', '主画面里脸的高度位置（× 框高）', 'transform', 0.2, 0.6, 0.01, 0.36),
      B('subs', '收时间线上的字幕（黑块明黄字放在主画面下面）', 'look', true),
      ...Array.from({ length: 6 }, (_, i) => I(i ? `img${i + 1}` : 'img', `素材 ${i + 1}（按素材起点被扫描光条扫进主画面框）`)),
      B('xmat', '素材也做成黄黑复印效果', 'look', true),
      R('dot', '网点大小', 'look', 3, 14, 1, 6),
      R('contrast', '复印反差', 'look', 1, 3, 0.05, 1.7),
      R('grain', '颗粒噪点强度', 'look', 0, 1, 0.01, 0.5),
      sec(R('hold', '一张素材 / 一个重点词停多久', 'anim', 0.8, 12, 0.01, 3)),
      sec(R('scan', '扫描光条扫一次用时', 'anim', 0.2, 1.5, 0.01, 0.55)),
      sec(R('inSec', '开场用时（整张纸被扫出来）', 'anim', 0.2, 2, 0.01, 0.9))
    ]
  }
]

export const EB3NXER_IDS: ReadonlySet<string> = new Set(EB3NXER_EFFECT_ASSETS.map((item) => item.id))

type RGB = [number, number, number]

function rgbOf(hex: string, fb: RGB): RGB {
  const m = hex.trim().match(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i)
  if (!m) return fb
  let s = m[1]
  if (s.length === 3) s = s.split('').map((c) => c + c).join('')
  const n = parseInt(s, 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/** 整数坐标的快速伪随机 0..1（逐像素用，比 Math.sin 快） */
function ih(x: number, y: number, s: number): number {
  let h = (x * 374761393 + y * 668265263 + s * 982451653) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

// ── 复印：小画布上做阈值 + 网点 ─────────────────────────────────────

const cosMemo = new Map<number, Float32Array>()
function cosTab(P: number): Float32Array {
  let c = cosMemo.get(P)
  if (!c) {
    c = new Float32Array(P)
    for (let i = 0; i < P; i += 1) c[i] = Math.cos((i / P) * Math.PI * 2)
    cosMemo.set(P, c)
  }
  return c
}

/** 每张小画布上次算的是什么（素材是静的，同一张、同一档颗粒就不重算） */
const xMemo = new Map<string, string>()

/**
 * 把 draw 画进 cw×ch 的小画布，再做成两色复印：灰度 → 自动色阶（3% / 97%）→ 反差 → 和 45° 网点 + 颗粒比较，
 * 亮的变纸色、暗的变近黑。P = 网点周期（小画布像素）。
 */
export function xerox(key: string, cw: number, ch: number, memoKey: string | null, draw: (g: Ctx) => void, paper: RGB, P: number, contrast: number, seed: number): HTMLCanvasElement | null {
  const c = canvasOf(key, cw, ch)
  if (!c) return null
  if (memoKey && xMemo.get(key) === memoKey) return c
  const g = c.getContext('2d', { willReadFrequently: true })
  if (!g) return null
  const w = c.width
  const h = c.height
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.globalAlpha = 1
  g.globalCompositeOperation = 'source-over'
  g.fillStyle = '#808080'
  g.fillRect(0, 0, w, h)
  draw(g)
  const img = g.getImageData(0, 0, w, h)
  const d = img.data
  // 自动色阶：抽样做 64 档直方图，两头各裁 3%
  const hist = new Uint32Array(64)
  let cnt = 0
  for (let i = 0; i < d.length; i += 28) {
    hist[((d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8) >> 2] += 1
    cnt += 1
  }
  let lo = 0
  let acc = 0
  for (; lo < 63; lo += 1) {
    acc += hist[lo]
    if (acc > cnt * 0.03) break
  }
  let hi = 63
  acc = 0
  for (; hi > 0; hi -= 1) {
    acc += hist[hi]
    if (acc > cnt * 0.03) break
  }
  const L0 = lo * 4
  const L1 = Math.max(L0 + 32, hi * 4 + 3)
  const span = 1 / (L1 - L0)
  const ct = cosTab(P)
  const [pr, pg, pb] = paper
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const i = (y * w + x) * 4
      let l = (((d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8) - L0) * span
      l = (l - 0.5) * contrast + 0.53
      const dot = 0.5 + 0.25 * (ct[(x + y) % P] + ct[(((x - y) % P) + P) % P])
      const thr = 0.5 + (dot - 0.5) * 0.78 + (ih(x, y, seed) - 0.5) * 0.3
      if (l > thr) {
        d[i] = pr
        d[i + 1] = pg
        d[i + 2] = pb
      } else {
        d[i] = 11
        d[i + 1] = 11
        d[i + 2] = 12
      }
      d[i + 3] = 255
    }
  }
  g.putImageData(img, 0, 0)
  if (memoKey) xMemo.set(key, memoKey)
  else xMemo.delete(key)
  return c
}

/** 整张纸的颗粒 + 复印机横纹：W/4 × H/4 的小画布，seed 变了才重算 */
function grainOf(W: number, H: number, seed: number, amt: number): HTMLCanvasElement | null {
  const gw = Math.ceil(W / 4)
  const gh = Math.ceil(H / 4)
  const key = 'eb3-nord-xerox-grain'
  const c = canvasOf(key, gw, gh)
  if (!c) return null
  const mk = `${gw}x${gh}|${seed}|${amt.toFixed(2)}`
  if (xMemo.get(key) === mk) return c
  const g = c.getContext('2d')
  if (!g) return null
  const img = g.createImageData(gw, gh)
  const d = img.data
  const dark = 0.012 + 0.07 * amt
  const lite = 1 - 0.035 * amt
  const slow = seed >> 2
  for (let y = 0; y < gh; y += 1) {
    // 横纹：少数几行整行发灰（复印机滚筒脏）
    const streak = ih(3, y, slow) < 0.035 ? 30 * amt : 0
    for (let x = 0; x < gw; x += 1) {
      const i = (y * gw + x) * 4
      const n = ih(x, y, seed)
      if (n < dark) {
        d[i] = 11
        d[i + 1] = 11
        d[i + 2] = 12
        d[i + 3] = 120 + 100 * amt
      } else if (n > lite) {
        d[i] = 255
        d[i + 1] = 255
        d[i + 2] = 240
        d[i + 3] = 110
      } else if (streak) {
        d[i] = 11
        d[i + 1] = 11
        d[i + 2] = 12
        d[i + 3] = streak
      }
    }
  }
  g.putImageData(img, 0, 0)
  xMemo.set(key, mk)
  return c
}

/** 盖章字：半分辨率小画布上画「明黄描边 + 黑字」，再用 destination-out 打出颗粒缺损；同一个词只算一次 */
function stampOf(text: string, bw: number, bh: number, paper: string): HTMLCanvasElement | null {
  const sw = Math.max(8, Math.round(bw / 2))
  const sh = Math.max(8, Math.round(bh / 2))
  const key = 'eb3-nord-xerox-stamp'
  const c = canvasOf(key, sw, sh)
  if (!c) return null
  const mk = `${text}|${sw}x${sh}|${paper}`
  if (xMemo.get(key) === mk) return c
  const g = c.getContext('2d')
  if (!g) return null
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.globalCompositeOperation = 'source-over'
  g.clearRect(0, 0, sw, sh)
  const lines = autoLines(text, 4, 2)
  const pad = sh * 0.07
  const lh = (sh - pad * 2) / lines.length
  const halo = sh * 0.022
  lines.forEach((ln, i) => {
    const b: Box = { x: pad, y: pad + i * lh + lh * 0.04, w: sw - pad * 2, h: lh * 0.92 }
    for (let k = 0; k < 8; k += 1) {
      const a = (k / 8) * Math.PI * 2
      fillText(g, ln, { ...b, x: b.x + Math.cos(a) * halo, y: b.y + Math.sin(a) * halo }, paper, { maxStretch: 1.5, minSqueeze: 0.4 })
    }
    fillText(g, ln, b, NORD.black, { maxStretch: 1.5, minSqueeze: 0.4 })
  })
  // 缺损：大大小小的白点 + 几道横向擦痕
  g.globalCompositeOperation = 'destination-out'
  g.fillStyle = '#000'
  const n = Math.round((sw * sh) / 90)
  const base = text.length * 7.3
  for (let i = 0; i < n; i += 1) {
    const r = (0.3 + hash(base + i * 5.1) ** 2 * 1.8) * Math.max(1, sh / 160)
    g.beginPath()
    g.arc(hash(base + i * 1.3) * sw, hash(base + i * 2.7) * sh, r, 0, Math.PI * 2)
    g.fill()
  }
  g.globalAlpha = 0.55
  for (let i = 0; i < 7; i += 1) g.fillRect(hash(base + i * 9.1) * sw * 0.6, hash(base + i * 4.4) * sh, sw * (0.2 + hash(base + i * 3.3) * 0.5), Math.max(1, sh * 0.006))
  g.globalAlpha = 1
  g.globalCompositeOperation = 'source-over'
  xMemo.set(key, mk)
  return c
}

/** 扫描光条：亮白偏黄的一道横光，上方拖一段余光（screen 叠，黄底上发白、黑底上发亮） */
function scanBar(ctx: Ctx, x: number, w: number, y: number, S: number, a = 1): void {
  if (a <= 0) return
  const h = S * 0.05
  ctx.save()
  ctx.globalAlpha = a
  ctx.globalCompositeOperation = 'screen'
  const gr = ctx.createLinearGradient(0, y - h, 0, y + h * 0.3)
  gr.addColorStop(0, 'rgba(255,255,215,0)')
  gr.addColorStop(0.72, 'rgba(255,255,215,0.45)')
  gr.addColorStop(0.95, 'rgba(255,255,240,0.95)')
  gr.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = gr
  ctx.fillRect(x, y - h, w, h * 1.3)
  ctx.globalCompositeOperation = 'source-over'
  ctx.fillStyle = 'rgba(255,255,250,0.95)'
  ctx.fillRect(x, y - S * 0.0022, w, S * 0.0044)
  ctx.restore()
}

/** 主画面内容的切换点：k = -1 主画面，k ≥ 0 第 k 张素材 */
type Ev = { t: number; k: number }
function evsOf(mats: Span[]): Ev[] {
  const out: Ev[] = [{ t: -Infinity, k: -1 }]
  mats.forEach((m, i) => {
    out.push({ t: m.a, k: i })
    const nx = mats[i + 1]
    if (!nx || nx.a > m.b + 0.05) out.push({ t: m.b, k: -1 })
  })
  return out
}
function stateAt(evs: Ev[], t: number): { cur: number; prev: number; since: number } {
  let i = 0
  while (i + 1 < evs.length && evs[i + 1].t <= t) i += 1
  return { cur: evs[i].k, prev: i > 0 ? evs[i - 1].k : evs[i].k, since: t - evs[i].t }
}

type Lay = { info0: Box; title: Box; main: Box; under: Box; sub: Box; info: Box; foot: Box }

function layoutOf(W: number, H: number, land: boolean): Lay {
  if (!land) {
    const m = W * 0.045
    const w = W - m * 2
    return {
      info0: { x: m, y: H * 0.022, w: w * 0.8, h: H * 0.016 },
      title: { x: m, y: H * 0.045, w, h: H * 0.085 },
      main: { x: m, y: H * 0.15, w, h: H * 0.47 },
      under: { x: m, y: H * 0.628, w: w * 0.78, h: H * 0.015 },
      sub: { x: m, y: H * 0.652, w, h: H * 0.13 },
      info: { x: m, y: H * 0.795, w: w * 0.72, h: H * 0.034 },
      foot: { x: m, y: H * 0.842, w, h: H * 0.125 }
    }
  }
  const m = W * 0.035
  const rx = m + W * 0.59
  const rw = W - m - rx
  return {
    info0: { x: m, y: H * 0.028, w: W * 0.45, h: H * 0.026 },
    title: { x: m, y: H * 0.065, w: W - m * 2, h: H * 0.12 },
    main: { x: m, y: H * 0.22, w: W * 0.56, h: H * 0.7 },
    under: { x: m, y: H * 0.935, w: W * 0.4, h: H * 0.024 },
    sub: { x: rx, y: H * 0.22, w: rw, h: H * 0.3 },
    info: { x: rx, y: H * 0.55, w: rw, h: H * 0.06 },
    foot: { x: rx, y: H * 0.64, w: rw, h: H * 0.28 }
  }
}

/** 套准十字线（复印件四角那种） */
function regMark(ctx: Ctx, x: number, y: number, r: number, lw: number, ink: string): void {
  ctx.save()
  ctx.strokeStyle = ink
  ctx.lineWidth = lw
  ctx.beginPath()
  ctx.moveTo(x - r * 1.6, y)
  ctx.lineTo(x + r * 1.6, y)
  ctx.moveTo(x, y - r * 1.6)
  ctx.lineTo(x, y + r * 1.6)
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.stroke()
  ctx.restore()
}

/** 每个效果条上字幕的「上一句」（扫描光条下方还露着旧句子） */
const subPrev = new Map<string, { cur: string; prev: string }>()

function paintXerox(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: NordTools): void {
  const { W, H, S, land } = frameOf(work)
  const t = timeOf(item)
  const snap = tools.snapshot('eb3-nord-xerox', work)
  if (!snap || typeof document === 'undefined') return
  const paperHex = wstr(v, 'color', NORD.yellow) || NORD.yellow
  const paper = rgbOf(paperHex, [255, 230, 0])
  const ink = NORD.black
  const hold = hold3(v)
  const inSec = inSecOf(v)
  const scan = clamp(wnum(v, 'scan', 0.55), 0.15, 3)
  const P = Math.round(clamp(wnum(v, 'dot', 6), 3, 16))
  const contrast = clamp(wnum(v, 'contrast', 1.7), 0.5, 4)
  const grainK = clamp01(wnum(v, 'grain', 0.5))
  const xmat = boolParam(v, 'xmat', true)
  const fy = faceYOf(v)
  const L = layoutOf(W, H, land)
  const seed = Math.floor(t * 8)
  const px = Math.max(1, S / 540)
  const lw = Math.max(1.5, S * 0.004)
  const mats = matSpans(v, tools, hold)
  const words = wordSpans(v, hold)
  const st = stateAt(evsOf(mats), t)
  const wAct = activeAt(words, t)

  // 盖章那一下整张纸震一震
  let shx = 0
  let shy = 0
  if (wAct) {
    const k = t - wAct.a
    if (k > 0.1 && k < 0.6) {
      const e = Math.exp(-(k - 0.1) * 11)
      shx = Math.sin(k * 95) * S * 0.009 * e
      shy = Math.cos(k * 71) * S * 0.007 * e
    }
  }

  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
  ctx.fillStyle = paperHex
  ctx.fillRect(0, 0, W, H)
  ctx.translate(shx, shy)

  // ── 顶上：小号信息字 + 黑色标题块（右边一小栏规格字） ──
  {
    infoText(ctx, L.info0, ink, 41, 1, `NORD SERIES · XEROX 41 · ${String(mats.length).padStart(2, '0')} SHEETS · A4 100%`)
    const Tt = L.title
    ctx.fillStyle = ink
    ctx.fillRect(Tt.x, Tt.y, Tt.w, Tt.h)
    const side = Tt.w * 0.2
    const pad = Tt.h * 0.12
    fillText(ctx, wstr(v, 'title', '复印一份给你').trim(), { x: Tt.x + pad, y: Tt.y + pad, w: Tt.w - side - pad * 2, h: Tt.h - pad * 2 }, paperHex, { maxStretch: 1.5, minSqueeze: 0.45 })
    ctx.fillStyle = paperHex
    ctx.fillRect(Tt.x + Tt.w - side, Tt.y + pad, lw * 0.7, Tt.h - pad * 2)
    infoText(ctx, { x: Tt.x + Tt.w - side + pad, y: Tt.y + pad * 1.2, w: side - pad * 1.8, h: Tt.h - pad * 2.4 }, paperHex, 7, 3, 'COPY 041')
  }

  // ── 主画面：黄黑复印，换内容时扫描光条 ──
  // 信息卡：主画面框下沿往上收（顶边不动，按脸重新取景），框下面到字幕黑块之间空出来放卡片；__cardK = 0 时框照原样
  // 横屏：框本来就扁，收高度卡片太矮；改成框右沿往左收（左边不动），右半边整列给卡片
  const CARD_CUT = land ? 0.58 : 0.45
  const cardK = outCubic(clamp01(wnum(v, '__cardK', 0)))
  const r: Box = cardK <= 0 ? L.main : land ? { ...L.main, w: L.main.w * (1 - CARD_CUT * cardK) } : { ...L.main, h: L.main.h * (1 - CARD_CUT * cardK) }
  if (cardK > 0 && land) {
    const sx = L.main.x + L.main.w * (1 - CARD_CUT) + S * 0.03
    v.__cardSlot = `${sx},${L.main.y + S * 0.03},${L.main.x + L.main.w - sx},${L.main.h - S * 0.06}`
  } else if (cardK > 0) {
    // 按收到底以后的框算（卡片不跟着收框动画跑）；上面让出套准十字线，下面让出框下那行小字
    const sy = L.main.y + L.main.h * (1 - CARD_CUT) + S * 0.035
    const sb = land ? L.under.y - S * 0.01 : L.under.y - S * 0.008
    v.__cardSlot = `${L.main.x},${sy},${L.main.w},${Math.max(0, sb - sy)}`
  }
  const cw = Math.max(8, Math.round(r.w / px))
  const ch = Math.max(8, Math.round(r.h / px))
  const drawContent = (k: number): void => {
    if (k < 0) {
      const c = xerox('eb3-nord-xerox-face', cw, ch, null, (g) => drawFace(g, snap, item, box, { x: 0, y: 0, w: cw, h: ch }, fy), paper, P, contrast, seed)
      if (c) ctx.drawImage(c, r.x, r.y, r.w, r.h)
      return
    }
    const m = mats[k]
    // 素材画面还拿不到（片段刚开始那一两帧）时先垫主画面
    if (m && !m.pict) {
      drawContent(-1)
      return
    }
    if (!m?.pict) {
      // 没有图：黑底上一排排斜线 + 页号
      ctx.fillStyle = ink
      ctx.fillRect(r.x, r.y, r.w, r.h)
      ctx.strokeStyle = paperHex
      ctx.lineWidth = lw * 0.6
      ctx.beginPath()
      for (let x = -r.h; x < r.w; x += S * 0.03) {
        ctx.moveTo(r.x + x, r.y + r.h)
        ctx.lineTo(r.x + x + r.h, r.y)
      }
      ctx.stroke()
      fillText(ctx, `SHEET ${String(k + 1).padStart(2, '0')}`, { x: r.x + r.w * 0.15, y: r.y + r.h * 0.4, w: r.w * 0.7, h: r.h * 0.2 }, paperHex)
      return
    }
    if (!xmat) {
      drawCover(ctx, m.pict, r)
      return
    }
    const pict = m.pict
    const src = wstr(v, m.k ? `img${m.k + 1}` : 'img', '')
    const c = xerox(`eb3-nord-xerox-mat${k % 8}`, cw, ch, `${src}|${m.k}|${cw}x${ch}|${seed}|${P}|${contrast}|${paperHex}`, (g) => drawCover(g, pict, { x: 0, y: 0, w: cw, h: ch }), paper, P, contrast, seed)
    if (c) ctx.drawImage(c, r.x, r.y, r.w, r.h)
  }
  ctx.imageSmoothingEnabled = true
  ctx.save()
  ctx.beginPath()
  ctx.rect(r.x, r.y, r.w, r.h)
  ctx.clip()
  const scanning = st.since < scan && st.prev !== st.cur
  let mainLine = -1
  if (scanning) {
    drawContent(st.prev)
    mainLine = r.y + r.h * smooth(st.since / scan)
    ctx.save()
    ctx.beginPath()
    ctx.rect(r.x, r.y, r.w, mainLine - r.y)
    ctx.clip()
    drawContent(st.cur)
    ctx.restore()
  } else drawContent(st.cur)
  ctx.restore()
  ctx.strokeStyle = ink
  ctx.lineWidth = lw * 1.5
  ctx.strokeRect(r.x, r.y, r.w, r.h)
  if (mainLine >= 0) scanBar(ctx, r.x - S * 0.01, r.w + S * 0.02, mainLine, S)
  {
    const rr = S * 0.011
    const o = S * 0.016
    regMark(ctx, r.x - o * 0.2, r.y - o, rr, lw * 0.5, ink)
    regMark(ctx, r.x + r.w + o * 0.2, r.y - o, rr, lw * 0.5, ink)
    regMark(ctx, r.x - o * 0.2, r.y + r.h + o, rr, lw * 0.5, ink)
    regMark(ctx, r.x + r.w + o * 0.2, r.y + r.h + o, rr, lw * 0.5, ink)
    const kick = wstr(v, 'kicker', '').trim()
    const th = S * 0.03
    if (kick) tag(ctx, r.x + lw * 2, r.y + lw * 2, th, kick, ink, paperHex)
    const lab = st.cur < 0 ? 'LIVE · ORIGINAL' : `SHEET ${String(st.cur + 1).padStart(2, '0')}/${String(mats.length).padStart(2, '0')}`
    ctx.save()
    ctx.font = effectFont('anton', th * 0.8)
    const lwid = ctx.measureText(lab).width + th * 0.5
    ctx.restore()
    tag(ctx, r.x + r.w - lwid - lw * 2, r.y + r.h - th - lw * 2, th, lab, paperHex, ink)
    infoText(ctx, L.under, ink, 17, 1, `SCAN ${st.cur < 0 ? 'LIVE' : String(st.cur + 1).padStart(2, '0')} · ${P} LPI · CONTRAST ${contrast.toFixed(1)} · TONER LOW`)
  }

  // ── 字幕：黑块明黄撑满字，换句时被光条扫出来（光条下方还是上一句） ──
  {
    const U = L.sub
    ctx.fillStyle = ink
    ctx.fillRect(U.x, U.y, U.w, U.h)
    const sub = subOf(v, item, t)
    const mk = `${item.clipId ?? '?'}|${item.id}`
    let m = subPrev.get(mk)
    if (!m) {
      if (subPrev.size > 64) subPrev.clear()
      m = { cur: '', prev: '' }
      subPrev.set(mk, m)
    }
    if (sub.plain && sub.plain !== m.cur) {
      m.prev = m.cur
      m.cur = sub.plain
    }
    const drawSub = (text: string): void => {
      const lines = autoLines(text, land ? 6 : 7, 3)
      const pad = Math.min(U.h, U.w) * 0.1
      const lh = (U.h - pad * 2) / Math.max(lines.length, 2)
      const y0 = U.y + pad + (U.h - pad * 2 - lh * lines.length) / 2
      lines.forEach((ln, i) => fillText(ctx, ln, { x: U.x + pad, y: y0 + i * lh + lh * 0.05, w: U.w - pad * 2, h: lh * 0.9 }, paperHex, { maxStretch: 1.35, minSqueeze: 0.45 }))
    }
    // 选了字幕动画：照它画在黑块里（明黄字直接压黑底），原来光条扫出来的字幕不画；没字幕时照旧留等待的小字
    const fxDone = trySubFx(ctx, v, { x: U.x + Math.min(U.h, U.w) * 0.1, y: U.y, w: U.w - Math.min(U.h, U.w) * 0.2, h: U.h }, { fg: paperHex, hl: '#ffffff', family: isCjk(sub.plain) ? 'heavy' : 'anton', size: Math.min(U.h * 0.26, U.w * 0.1) })
    if (fxDone) {
      if (!(boolParam(v, 'subs', true) && wstr(v, '__sub', '').trim())) infoText(ctx, { x: U.x + U.h * 0.12, y: U.y + U.h * 0.12, w: U.w * 0.5, h: U.h * 0.16 }, paperHex, 23, 1, 'WAITING FOR ORIGINAL · · ·')
    } else if (sub.plain) {
      const sk = scan * 0.7
      if (sub.at < sk) {
        const line = U.y + U.h * smooth(sub.at / sk)
        if (m.prev && m.prev !== sub.plain) {
          ctx.save()
          ctx.beginPath()
          ctx.rect(U.x, line, U.w, U.y + U.h - line)
          ctx.clip()
          drawSub(m.prev)
          ctx.restore()
        }
        ctx.save()
        ctx.beginPath()
        ctx.rect(U.x, U.y, U.w, line - U.y)
        ctx.clip()
        drawSub(sub.plain)
        ctx.restore()
        scanBar(ctx, U.x, U.w, line, S * 0.8)
      } else drawSub(sub.plain)
    } else infoText(ctx, { x: U.x + U.h * 0.12, y: U.y + U.h * 0.12, w: U.w * 0.5, h: U.h * 0.16 }, paperHex, 23, 1, 'WAITING FOR ORIGINAL · · ·')
  }

  // ── 底部：信息字 + 撑满黑色大字 ──
  infoText(ctx, L.info, ink, 53, 2)
  fillText(ctx, wstr(v, 'foot', 'MÄRZ').trim(), L.foot, ink, { maxStretch: 1.7 })

  // ── 重点词：盖章 ──
  if (wAct) {
    const k = t - wAct.a
    const dur = wAct.b - wAct.a
    // 放在脸的实际下沿下面（drawFace 铺满后脸比 faceY 估的大）
    const fr = faceIn(item, box, r, fy)
    const top = Math.min(Math.max(r.y + r.h * (fy + 0.2), fr.y + fr.h * 1.06), r.y + r.h - H * 0.1)
    const sb: Box = { x: r.x + r.w * 0.03, y: top, w: r.w * 0.94, h: r.y + r.h + H * 0.012 - top }
    const c = stampOf(wAct.text, sb.w, sb.h, paperHex)
    const kin = outCubic(k / 0.11)
    const kout = clamp01((k - (dur - 0.16)) / 0.16)
    if (c && kin > 0) {
      const sc = 1.55 - 0.55 * kin + kout * 0.06
      ctx.save()
      ctx.globalAlpha = Math.min(1, kin * 1.4) * (1 - kout)
      ctx.translate(sb.x + sb.w / 2, sb.y + sb.h / 2)
      ctx.rotate((-3.5 + (hash(wAct.a) - 0.5) * 3) * (Math.PI / 180))
      ctx.scale(sc, sc)
      ctx.drawImage(c, -sb.w / 2, -sb.h / 2, sb.w, sb.h)
      ctx.restore()
    }
  }

  // ── 开场：整张纸被光条从上往下扫出来（下方还是空白纸） ──
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  const pI = clamp01(t / inSec)
  const yI = H * smooth(pI)
  if (pI < 1) {
    ctx.fillStyle = paperHex
    ctx.fillRect(0, yI, W, H - yI)
  }

  // ── 整张纸的颗粒 ──
  if (grainK > 0) {
    const g = grainOf(W, H, seed, grainK)
    if (g) {
      ctx.imageSmoothingEnabled = true
      ctx.drawImage(g, 0, 0, W, H)
    }
  }
  if (pI < 1) scanBar(ctx, 0, W, yI, S * 1.3)
  ctx.restore()
}

export const EB3NXER_PAINTERS: Record<string, Eb3Painter> = {
  'fx-eb3-nord-xerox': withCards(paintXerox, { paper: '#ffe14d', fg: '#111111', accent: '#111111', onAccent: '#ffe14d', radius: 0 }, 'words')
}

/** 效果面板缩略图：明黄纸 + 黑标题块 + 网点主画面 + 黑字幕块 + 底部黑条 */
export function paintEb3NordXeroxThumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!EB3NXER_IDS.has(id)) return false
  const W = width
  const H = height
  const S = Math.min(W, H)
  ctx.save()
  ctx.fillStyle = NORD.yellow
  ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = NORD.black
  ctx.fillRect(W * 0.08, H * 0.07, W * 0.84, H * 0.12)
  // 网点：中间深、边上浅
  const x0 = W * 0.08
  const y0 = H * 0.24
  const bw = W * 0.84
  const bh = H * 0.42
  const step = Math.max(3, S * 0.05)
  for (let y = y0 + step / 2; y < y0 + bh; y += step) {
    for (let x = x0 + step / 2; x < x0 + bw; x += step) {
      const dx = (x - (x0 + bw / 2)) / (bw / 2)
      const dy = (y - (y0 + bh * 0.45)) / (bh / 2)
      const k = clamp01(1 - Math.sqrt(dx * dx + dy * dy) * 0.9)
      ctx.beginPath()
      ctx.arc(x, y, step * 0.5 * (0.25 + k * 0.75), 0, Math.PI * 2)
      ctx.fill()
    }
  }
  ctx.lineWidth = Math.max(1, S * 0.02)
  ctx.strokeStyle = NORD.black
  ctx.strokeRect(x0, y0, bw, bh)
  ctx.fillRect(W * 0.08, H * 0.7, W * 0.84, H * 0.11)
  ctx.fillRect(W * 0.08, H * 0.85, W * 0.84, H * 0.08)
  ctx.restore()
  return true
}
