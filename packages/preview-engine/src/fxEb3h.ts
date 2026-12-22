/**
 * 视频效果「多层版式」第八批：第十一种剪辑风格「黑白显影」（fx-eb3-m*）。
 *
 * 照一张时装设计毕业展海报提炼：照片全是一比特的黑白（像复印机印出来的：只有纯黑和纯白，边上带一点颗粒），
 * 九张不同裁法的照片排成 3×3 的格子，格子之间是粗黑缝；上面一条黑底白色粗体大字，下面一条白底信息栏。
 *
 * 一个剪辑师会这样把它用进整条口播：平常讲话是彩色的，**一换画面就先变成一比特黑白**：
 * - fx-eb3-mcut   黑白转场（跨在剪切点上）：画面变黑白 → 裂成 3×3 格子 → 格子一格格翻成不同的裁切 → 翻回来 → 一道扫描光扫过、显影回彩色
 * - fx-eb3-mmono  黑白显影（入场 / 出场，挂在任何片段上：主画面、B-roll、MG 动画、动效视频）：
 *                 进场时格子一格格从黑里亮起来（黑白），扫描光扫过显影成彩色；结尾反过来
 * - fx-eb3-mshow  黑白素材卡：素材进来先是黑白格子拼起来、再显影；讲到下一个，格子翻面换成下一张；也能铺成 3×3 黑白拼贴
 * - fx-eb3-mtitle 黑白标题：一条黑底白色粗体大字砸进来（四种砸法），同时整个画面压成黑白
 * - fx-eb3-mframe 海报栏（常驻）：上面黑色标题栏、下面白色信息栏、中间粗黑框的主画面；开场整屏先黑白再显影
 *
 * 黑白不是灰度：是 grayscale + 很高的 contrast（GPU 滤镜，导出同一条管线），叠一层颗粒，边上才有复印的毛刺。
 * 眉头注释不 import 引擎（技能索引自检会把引擎换成桩），元件表照本文件写，改元件时一起改。
 */

import { boolParam, numParam as wnum, strParam as wstr, type MotionParamDef, type MotionValues } from './motionParams'
import { cueIndex, cueTimes, easeInOut, easeOut, type Eb3EffectDef, type Eb3Painter } from './fxEb3'
import { rand } from './fxEb3c'
import { B, I, R, Sel, T, clamp, clamp01, faceRect, frameOf, hash, isMatted, listOf, pictOf, sec, setFont, timeOf, type Box, type Ctx, type FxItem, type Pict } from './fxWgKit'

const IN = (def: number): MotionParamDef => sec(R('inSec', '入场用时', 'anim', 0.1, 3, 0.01, def))
const OUT = (def: number): MotionParamDef => sec(R('outSec', '结尾收走（0 = 直接消失）', 'anim', 0, 2, 0.01, def))
const GRAIN = (): MotionParamDef => R('grain', '黑白颗粒（复印毛刺）', 'look', 0, 1, 0.01, 0.45)
const LEVEL = (): MotionParamDef => R('level', '黑白分界（越大越白）', 'look', -0.5, 0.5, 0.01, 0)
const GRIDN = (def: number): MotionParamDef => R('cells', '格子（每行几格）', 'look', 2, 5, 1, def)

export const EB3H_EFFECT_ASSETS: Eb3EffectDef[] = [
  {
    id: 'fx-eb3-mcut',
    name: '黑白显影·黑白转场（变黑白 → 裂成格子翻面 → 扫描光显影回彩色，跨在剪切点上）',
    category: 'eb3',
    durationFrames: 24,
    params: [
      Sel('mode', '怎么转', 'anim', 'grid', [
        ['grid', '格子翻面（3×3 每格翻成不同裁切再翻回来）'],
        ['strips', '竖条错位（一条条上下错开再合上）'],
        ['scan', '扫描（扫描光扫下去变黑白、再扫上来显影）'],
        ['flash', '闪切（黑白 / 反白一帧帧闪）']
      ]),
      GRIDN(3),
      GRAIN(),
      LEVEL()
    ]
  },
  {
    id: 'fx-eb3-mmono',
    name: '黑白显影·入场 / 出场（挂在主画面、B-roll、MG 动画上：黑白格子亮起 → 扫描显影成彩色，结尾反过来）',
    category: 'eb3',
    durationFrames: 120,
    params: [
      Sel('mode', '怎么进场', 'anim', 'grid', [
        ['grid', '格子一格格亮起 + 扫描显影'],
        ['scan', '只扫描显影'],
        ['flash', '黑白闪几下再显影']
      ]),
      Sel('gap', '格子缝', 'look', 'auto', [
        ['auto', '自动（透明底的 MG / 抠像：缝透明；整屏画面：黑缝）'],
        ['black', '黑缝'],
        ['clear', '透明缝']
      ]),
      GRIDN(3),
      B('outro', '结尾也反着来一遍', 'anim', true),
      GRAIN(),
      LEVEL(),
      IN(0.8),
      OUT(0.5)
    ]
  },
  {
    id: 'fx-eb3-mshow',
    name: '黑白显影·素材卡（黑白格子拼起来再显影，讲到下一个格子翻面换下一张；也能铺成 3×3 黑白拼贴）',
    category: 'eb3',
    durationFrames: 150,
    params: [
      ...Array.from({ length: 4 }, (_, i) => I(i ? `img${i + 1}` : 'img', `素材 ${i + 1}（素材位：图片 / 视频 / MG 渲染视频）`)),
      T('items', '每张的标签（| 分隔，可空）', ''),
      T('times', '讲到第几个的秒数（逗号分隔；空 = 按素材在轨道上的起点）', ''),
      Sel('layout', '排法', 'look', 'card', [
        ['card', '卡片（胸前一张粗黑框卡片）'],
        ['full', '整屏（切出去的 B-roll）'],
        ['grid', '3×3 黑白拼贴（讲到哪张哪几格显影成彩色）']
      ]),
      R('size', '卡片宽（占画面）', 'transform', 0.5, 1, 0.01, 0.86),
      GRAIN(),
      LEVEL(),
      IN(0.7),
      OUT(0.4)
    ]
  },
  {
    id: 'fx-eb3-mtitle',
    name: '黑白显影·黑白标题（黑底白色粗体大字砸进来，画面同时压成黑白）',
    category: 'eb3',
    durationFrames: 90,
    params: [
      T('text', '大字（| 分行）', 'GRADUATION|SHOW'),
      T('sub', '下面一行（像海报的日期行：2026.11.06 [FRI] 19:00）', ''),
      T('side', '最右边竖着的小字（| 分行，最多 3 行）', ''),
      Sel('anim', '怎么砸进来', 'anim', 'slam', [
        ['slam', '一行行砸下（两档定格 + 反白一帧）'],
        ['shutter', '百叶遮挡条一条条抽走'],
        ['split', '上下半截从左右对插'],
        ['type', '逐字打出（方块光标）']
      ]),
      Sel('pos', '放哪', 'transform', 'top', [
        ['top', '上方'],
        ['middle', '中间'],
        ['bottom', '下方（字幕上面）']
      ]),
      Sel('band', '底条', 'look', 'black', [
        ['black', '黑底白字'],
        ['white', '白底黑字']
      ]),
      B('mono', '标题在的时候画面压成黑白', 'look', true),
      GRAIN(),
      IN(0.5),
      OUT(0.3)
    ]
  },
  {
    id: 'fx-eb3-mframe',
    name: '黑白显影·海报栏（常驻：上面黑色标题栏 + 下面白色信息栏 + 粗黑框主画面，开场整屏黑白显影）',
    category: 'eb3',
    durationFrames: 300,
    params: [
      T('title', '标题栏（| 分行，第二行最大）', 'KEIMYUNG FASHION DESIGN|GRADUATION SHOW'),
      T('sub', '标题栏最下面一行（日期 / 期数）', ''),
      T('side', '标题栏右边竖着的小字（| 分行，最多 3 行）', ''),
      T('logo', '信息栏左边圆圈里的字（1–2 个字母）', 'iC'),
      T('info', '信息栏（| 分行，最多 2 行）', ''),
      T('tag', '信息栏右边黑块（| 分 4 格：左上 | 右上 | 左下 | 右下）', "I'M|NOT|A|ROBOT"),
      Sel('mono', '主画面黑白', 'look', 'enter', [
        ['enter', '只在开场黑白再显影'],
        ['always', '一直黑白'],
        ['off', '一直彩色']
      ]),
      GRAIN(),
      LEVEL(),
      IN(0.9)
    ]
  }
]

export const EB3H_IDS: ReadonlySet<string> = new Set(EB3H_EFFECT_ASSETS.map((item) => item.id))
/** 海报栏 / 入场显影整层重画先画 1 → 素材卡 5 → 黑白标题 6（把下面的都压成黑白）→ 黑白转场最后 8 */
export const EB3H_ORDER: Readonly<Record<string, number>> = { 'fx-eb3-mframe': 1, 'fx-eb3-mmono': 1, 'fx-eb3-mshow': 5, 'fx-eb3-mtitle': 6, 'fx-eb3-mcut': 8 }

type Tools = { values: (i: FxItem) => MotionValues; snapshot: (s: string, w: HTMLCanvasElement) => HTMLCanvasElement | null; image: (p: string) => CanvasImageSource | null }

// ── 离屏画布 ────────────────────────────────────────────────────────

const pool = new Map<string, HTMLCanvasElement>()
export function layer(name: string, W: number, H: number, clear = true): { c: HTMLCanvasElement; g: Ctx } | null {
  if (typeof document === 'undefined') return null
  let c = pool.get(name)
  if (!c) {
    c = document.createElement('canvas')
    pool.set(name, c)
  }
  if (c.width !== W || c.height !== H) {
    c.width = Math.max(1, W)
    c.height = Math.max(1, H)
  }
  const g = c.getContext('2d')
  if (!g) return null
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.globalCompositeOperation = 'source-over'
  g.globalAlpha = 1
  g.filter = 'none'
  if (clear) g.clearRect(0, 0, c.width, c.height)
  return { c, g }
}

let noise: HTMLCanvasElement | null = null
/** 一块可平铺的灰色噪点（叠在画面上再拉高对比，黑白交界处就有复印机那种毛刺） */
function noiseTile(): HTMLCanvasElement | null {
  if (noise || typeof document === 'undefined') return noise
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 256
  const g = c.getContext('2d')
  if (!g) return null
  const img = g.createImageData(256, 256)
  const r = rand(91)
  for (let i = 0; i < 256 * 256; i += 1) {
    const v = Math.round(128 + (r() - 0.5) * 255)
    img.data[i * 4] = v
    img.data[i * 4 + 1] = v
    img.data[i * 4 + 2] = v
    img.data[i * 4 + 3] = 255
  }
  g.putImageData(img, 0, 0)
  noise = c
  return c
}

/**
 * 一比特黑白：k 0..1 = 黑白的程度（0 原样彩色，1 纯黑纯白）。先叠一层颗粒（overlay），再 grayscale + 高 contrast。
 * level 往正走更白、往负走更黑。返回画好的画布（尺寸 = W×H），src 按 0,0 原样画。
 */
export function mono(src: CanvasImageSource, W: number, H: number, k: number, grain: number, level: number, name = 'mono'): HTMLCanvasElement | null {
  const a = layer(`${name}-a`, W, H)
  const b = layer(`${name}-b`, W, H)
  if (!a || !b) return null
  a.g.drawImage(src, 0, 0)
  const tile = noiseTile()
  if (tile && grain > 0.01 && k > 0.01) {
    const pat = a.g.createPattern(tile, 'repeat')
    if (pat) {
      a.g.globalCompositeOperation = 'source-atop'
      a.g.globalAlpha = 0.12 + 0.3 * grain * k
      a.g.fillStyle = pat
      // 颗粒每一档时间挪一点（复印机的噪点是活的；按效果条时间算，预览和导出一样）
      const off = Math.floor(hash(grainStep * 1.37 + 0.5) * 256)
      a.g.translate(-off, -off * 0.7)
      a.g.fillRect(off, off * 0.7, W, H)
      a.g.setTransform(1, 0, 0, 1, 0, 0)
      a.g.globalAlpha = 1
      a.g.globalCompositeOperation = 'source-over'
    }
  }
  const kk = clamp01(k)
  b.g.filter = `grayscale(${Math.min(1, kk * 2.5)}) brightness(${(1 + level * 0.6 * kk).toFixed(3)}) contrast(${(1 + 26 * kk * kk).toFixed(2)})`
  b.g.drawImage(a.c, 0, 0)
  b.g.filter = 'none'
  return b.c
}

/** 颗粒跟时间走：每个效果画之前按自己的效果条时间设一下（1/12 秒一档） */
let grainStep = 0
export const setGrainTime = (t: number): void => {
  grainStep = Math.floor(t * 12)
}

/** 格子：把 box 切成 cols × rows，缝宽 gap（缝在格子之间，最外圈也留半条缝） */
export function cellsOf(box: Box, cols: number, rows: number, gap: number): Box[] {
  const out: Box[] = []
  const cw = (box.w - gap * (cols + 1)) / cols
  const ch = (box.h - gap * (rows + 1)) / rows
  for (let r = 0; r < rows; r += 1) for (let c = 0; c < cols; c += 1) out.push({ x: box.x + gap + c * (cw + gap), y: box.y + gap + r * (ch + gap), w: cw, h: ch })
  return out
}

/** 竖屏 cols × (cols)（格子是竖的，像海报），横屏 cols × (cols - 1) */
export function gridDims(n: number, land: boolean): [number, number] {
  const c = clamp(Math.round(n), 2, 6)
  return land ? [c + 1, c] : [c, c]
}

/** 第 i 格「换一种裁法」：放大 1.6–2.8 倍、取景中心随机挪（按 i 定死） */
export function mosaicCrop(i: number, seed: number): { z: number; fx: number; fy: number } {
  return { z: 1.6 + hash(seed + i * 3.1) * 1.2, fx: 0.2 + hash(seed + i * 7.7) * 0.6, fy: 0.2 + hash(seed + i * 5.3) * 0.6 }
}

/**
 * 画一格：img 原样对齐（aligned = 格子就是整幅画面的那一块）或者换成别的裁法（mosaic）；flip 0..1 横向翻面（0.5 那一刻最窄）。
 * 画在 ctx 上，格子以外不画。
 */
export function drawCell(ctx: Ctx, img: CanvasImageSource, W: number, H: number, cell: Box, mosaic: boolean, i: number, seed: number, squeeze = 1): void {
  if (cell.w < 1 || cell.h < 1 || squeeze <= 0.01) return
  ctx.save()
  const cx = cell.x + cell.w / 2
  ctx.beginPath()
  ctx.rect(cx - (cell.w / 2) * squeeze, cell.y, cell.w * squeeze, cell.h)
  ctx.clip()
  ctx.translate(cx, 0)
  ctx.scale(squeeze, 1)
  ctx.translate(-cx, 0)
  if (!mosaic) ctx.drawImage(img, 0, 0, W, H)
  else {
    const m = mosaicCrop(i, seed)
    const s = Math.max(cell.w / W, cell.h / H) * m.z
    const dx = cell.x + cell.w / 2 - W * m.fx * s
    const dy = cell.y + cell.h / 2 - H * m.fy * s
    ctx.drawImage(img, clamp(dx, cell.x + cell.w - W * s, cell.x), clamp(dy, cell.y + cell.h - H * s, cell.y), W * s, H * s)
  }
  ctx.restore()
}

/**
 * 扫描显影：u 0..1 是扫描光的位置（从上往下）。光以上是 top，光以下是 bottom，光那里一条亮白线 + 一圈白晕。
 * clipBox 限定范围（素材卡里只扫卡片那块）。
 */
export function scanReveal(ctx: Ctx, top: CanvasImageSource, bottom: CanvasImageSource, u: number, clipBox: Box, S: number, srcW: number, srcH: number, at: Box | null = null): void {
  const y = clipBox.y + clipBox.h * clamp01(u)
  const draw = (img: CanvasImageSource, y0: number, y1: number): void => {
    if (y1 <= y0) return
    ctx.save()
    ctx.beginPath()
    ctx.rect(clipBox.x, y0, clipBox.w, y1 - y0)
    ctx.clip()
    if (at) ctx.drawImage(img, at.x, at.y, at.w, at.h)
    else ctx.drawImage(img, 0, 0, srcW, srcH)
    ctx.restore()
  }
  draw(top, clipBox.y, y)
  draw(bottom, y, clipBox.y + clipBox.h)
  if (u > 0.001 && u < 0.999) {
    ctx.save()
    ctx.beginPath()
    ctx.rect(clipBox.x, clipBox.y, clipBox.w, clipBox.h)
    ctx.clip()
    const glow = S * 0.05
    const g = ctx.createLinearGradient(0, y - glow, 0, y + glow)
    g.addColorStop(0, 'rgba(255,255,255,0)')
    g.addColorStop(0.5, 'rgba(255,255,255,0.55)')
    g.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = g
    ctx.fillRect(clipBox.x, y - glow, clipBox.w, glow * 2)
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(clipBox.x, y - Math.max(1, S * 0.002), clipBox.w, Math.max(2, S * 0.004))
    ctx.restore()
  }
}

export const ink = '#0b0b0b'

/** 海报栏（fx-eb3-mframe）里主画面窗口的位置：head = 有标题栏，foot = 有信息栏（版式从这个窗口变过去，落回来严丝合缝） */
export function frameWindow(W: number, H: number, S: number, land: boolean, head: boolean, foot: boolean): Box {
  const headH = head ? H * (land ? 0.2 : 0.15) : 0
  const footH = foot ? H * (land ? 0.1 : 0.07) : 0
  const line = Math.max(3, S * 0.008)
  return { x: line * 2, y: headH + line * 2, w: W - line * 4, h: H - headH - footH - line * 4 }
}

// ── fx-eb3-mcut 黑白转场 ─────────────────────────────────────────────

function paintCut(work: HTMLCanvasElement, ctx: Ctx, _box: Box, item: FxItem, v: MotionValues, tools: Tools): void {
  const { W, H, S, land } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(0.2, item.duration ?? 0.8)
  const p = clamp01(t / dur)
  const snap = tools.snapshot('eb3-mcut', work)
  if (!snap) return
  const grain = clamp01(wnum(v, 'grain', 0.45))
  const level = clamp(wnum(v, 'level', 0), -1, 1)
  const mode = wstr(v, 'mode', 'grid')
  // 黑白的程度：前 22% 变过去，后 22% 显影回来（grid / strips 的显影走扫描光）
  const kIn = easeOut(p / 0.2)
  const M = mono(snap, W, H, kIn, grain, level)
  if (!M) return
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  const full: Box = { x: 0, y: 0, w: W, h: H }
  if (mode === 'flash') {
    // 一帧帧闪：黑白 / 反白 / 黑白 / 彩色，按 1/12 秒一档
    const step = Math.floor(t * 12)
    const last = p > 0.82
    ctx.clearRect(0, 0, W, H)
    if (last) ctx.drawImage(snap, 0, 0)
    else {
      const Mf = mono(snap, W, H, 1, grain, level, 'flash')
      if (Mf) ctx.drawImage(Mf, 0, 0)
      if (step % 3 === 1) {
        ctx.globalCompositeOperation = 'difference'
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(0, 0, W, H)
        ctx.globalCompositeOperation = 'source-over'
      }
    }
    ctx.restore()
    return
  }
  if (mode === 'scan') {
    // 前半：扫描光往下，扫过的地方变黑白；后半：往上扫回来，扫过的地方显影
    const Mf = mono(snap, W, H, 1, grain, level, 'scanm')
    if (!Mf) {
      ctx.restore()
      return
    }
    ctx.clearRect(0, 0, W, H)
    if (p < 0.5) scanReveal(ctx, Mf, snap, easeInOut(p / 0.5), full, S, W, H)
    else scanReveal(ctx, Mf, snap, 1 - easeInOut((p - 0.5) / 0.5), full, S, W, H)
    ctx.restore()
    return
  }
  const [cols, rows] = mode === 'strips' ? [land ? 8 : 6, 1] : gridDims(wnum(v, 'cells', 3), land)
  // 缝：0.12–0.25 张开，0.75–0.88 合上
  const g = easeInOut(clamp01((p - 0.1) / 0.14)) * (1 - easeInOut(clamp01((p - 0.74) / 0.14)))
  const cells = cellsOf(full, cols, rows, S * 0.018 * g)
  const seed = 17
  ctx.fillStyle = ink
  ctx.fillRect(0, 0, W, H)
  cells.forEach((cell, i) => {
    const r = Math.floor(i / cols)
    const cc = i % cols
    const d = (r + cc) / Math.max(1, rows + cols - 2)
    if (mode === 'strips') {
      // 竖条：一条往上、一条往下错开，再合上
      const off = Math.sin(clamp01((p - 0.2) / 0.55) * Math.PI) * H * 0.18 * (i % 2 ? 1 : -1) * (0.6 + hash(i * 2.3) * 0.4)
      ctx.save()
      ctx.beginPath()
      ctx.rect(cell.x, cell.y, cell.w, cell.h)
      ctx.clip()
      ctx.drawImage(M, 0, off)
      ctx.restore()
      return
    }
    // 格子：先翻成别的裁法（0.24 + 0.14d 起翻 0.12 秒的比例），再翻回来（0.52 + 0.14d）
    const f1 = clamp01((p - (0.24 + 0.14 * d)) / 0.12)
    const f2 = clamp01((p - (0.52 + 0.14 * d)) / 0.12)
    const f = f2 > 0 ? f2 : f1
    const toMosaic = f2 > 0 ? f < 0.5 : f >= 0.5
    const squeeze = Math.abs(Math.cos(f * Math.PI))
    drawCell(ctx, M, W, H, cell, toMosaic, i, seed, squeeze)
  })
  // 显影：最后 20% 一道扫描光从上往下扫回彩色（缝已经合上）
  const dev = clamp01((p - 0.8) / 0.2)
  if (dev > 0) {
    const holder = layer('mcut-hold', W, H)
    if (holder) {
      holder.g.drawImage(work, 0, 0)
      ctx.clearRect(0, 0, W, H)
      scanReveal(ctx, snap, holder.c, easeInOut(dev), full, S, W, H)
    }
  }
  ctx.restore()
}

// ── fx-eb3-mmono 入场 / 出场黑白显影 ───────────────────────────────────

/**
 * 一段画面的「黑白进场」：q 0..1。前 55% 格子一格格从缝里亮起（黑白），后 45% 扫描光显影成彩色。
 * out = true 时反过来（q 从 1 走到 0 就是出场）。dst 上先清空（透明缝）或铺黑（黑缝）。
 */
export function developIn(dst: Ctx, src: HTMLCanvasElement, W: number, H: number, S: number, q: number, mode: string, area: Box, cols: number, rows: number, clearGap: boolean, grain: number, level: number, name: string, at: Box | null = null): void {
  const M = mono(src, W, H, 1, grain, level, name)
  if (!M) return
  if (q >= 1) {
    if (at) dst.drawImage(src, at.x, at.y, at.w, at.h)
    else dst.drawImage(src, 0, 0)
    return
  }
  const put = (img: CanvasImageSource): void => {
    if (at) dst.drawImage(img, at.x, at.y, at.w, at.h)
    else dst.drawImage(img, 0, 0)
  }
  if (mode === 'flash') {
    const step = Math.floor(q * 9)
    if (q > 0.7) scanReveal(dst, src, M, easeInOut((q - 0.7) / 0.3), area, S, W, H, at)
    else if (step % 2 === 0) put(M)
    return
  }
  if (mode === 'scan') {
    // 先从黑里浮出黑白（前 35%），再扫描显影
    if (q < 0.35) {
      dst.save()
      dst.globalAlpha *= easeOut(q / 0.35)
      put(M)
      dst.restore()
    } else scanReveal(dst, src, M, easeInOut((q - 0.35) / 0.65), area, S, W, H, at)
    return
  }
  const gap = S * 0.016
  const cells = cellsOf(area, cols, rows, gap)
  const cellK = clamp01(q / 0.55)
  // 格子按随机顺序亮起（像一张张贴上去）
  const order = cells.map((_, i) => ({ i, o: hash(i * 4.7 + cols) })).sort((a, b) => a.o - b.o)
  const tmp = layer(`${name}-cells`, W, H)
  if (!tmp) return
  if (!clearGap) {
    tmp.g.fillStyle = ink
    tmp.g.fillRect(area.x, area.y, area.w, area.h)
  }
  order.forEach(({ i }, rank) => {
    const k = clamp01(cellK * order.length * 0.9 - rank * 0.75)
    if (k <= 0) return
    const cell = cells[i]
    // 每格从中间一条缝张开（上下各收一半），带一档定格（不用平滑的缓动：硬、像快门）
    const kk = k < 0.5 ? 0.45 : 1
    const h = cell.h * kk
    tmp.g.save()
    tmp.g.beginPath()
    tmp.g.rect(cell.x, cell.y + (cell.h - h) / 2, cell.w, h)
    tmp.g.clip()
    if (at) tmp.g.drawImage(M, at.x, at.y, at.w, at.h)
    else tmp.g.drawImage(M, 0, 0)
    tmp.g.restore()
  })
  if (q < 0.55) {
    dst.drawImage(tmp.c, 0, 0)
    return
  }
  // 格子都亮了：缝合上（黑白整幅）→ 扫描显影
  const close = clamp01((q - 0.55) / 0.12)
  if (close < 1) {
    dst.drawImage(tmp.c, 0, 0)
    dst.save()
    dst.globalAlpha *= close
    dst.beginPath()
    dst.rect(area.x, area.y, area.w, area.h)
    dst.clip()
    put(M)
    dst.restore()
    return
  }
  scanReveal(dst, src, M, easeInOut((q - 0.67) / 0.33), area, S, W, H, at)
}

function paintMono(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Tools): void {
  const { W, H, S, land } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(0.2, item.duration ?? 3)
  const inSec = clamp(wnum(v, 'inSec', 0.8), 0.05, 4)
  const outSec = boolParam(v, 'outro', true) ? clamp(wnum(v, 'outSec', 0.5), 0, 3) : 0
  const qIn = clamp01(t / inSec)
  const qOut = outSec > 0.01 ? clamp01((dur - t) / outSec) : 1
  const q = Math.min(qIn, qOut)
  if (q >= 1) return
  const gapRaw = wstr(v, 'gap', 'auto')
  const clearGap = gapRaw === 'clear' || (gapRaw === 'auto' && isMatted(work, ctx, box, item))
  const snap = tools.snapshot('eb3-mmono', work)
  if (!snap) return
  const [cols, rows] = gridDims(wnum(v, 'cells', 3), land)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, W, H)
  // 只在这段画面自己的范围里拼格子（画中画、半屏的 B-roll 不会铺满整屏）
  const area: Box = { x: Math.max(0, box.x), y: Math.max(0, box.y), w: Math.min(W, box.x + box.w) - Math.max(0, box.x), h: Math.min(H, box.y + box.h) - Math.max(0, box.y) }
  developIn(ctx, snap, W, H, S, q, wstr(v, 'mode', 'grid'), area, cols, rows, clearGap, clamp01(wnum(v, 'grain', 0.45)), clamp(wnum(v, 'level', 0), -1, 1), 'mmono')
  ctx.restore()
}

// ── fx-eb3-mshow 黑白素材卡 ─────────────────────────────────────────

/** 胸前的一块（避开人脸，下沿停在 0.76 给字幕）；横屏放在人旁边空的那边 */
export function zoneOf(W: number, H: number, face: Box, land: boolean, wFrac: number): Box {
  if (land) {
    const right = face.x + face.w / 2 < W / 2
    const w = W * 0.44
    return { x: right ? W * 0.52 : W * 0.04, y: H * 0.14, w, h: H * 0.62 }
  }
  const floor = H * 0.76
  // 下巴往下让 0.6 张脸（人脸框常常没框到下巴）；最矮留 0.18 画面高
  const y = clamp(Math.max(face.y + face.h * 1.6, H * 0.46), H * 0.3, floor - H * 0.18)
  const w = W * wFrac
  return { x: (W - w) / 2, y, w, h: floor - y }
}

export function fitIn(p: Pict | null, zone: Box): Box {
  const ar = clamp(p ? p.iw / Math.max(1, p.ih) : 1.4, 0.6, 2)
  let w = zone.w
  let h = w / ar
  if (h > zone.h) {
    h = zone.h
    w = h * ar
  }
  return { x: zone.x + (zone.w - w) / 2, y: zone.y + (zone.h - h) / 2, w, h }
}

/** 素材画进一块和画布一样大的离屏图（cover 进 b），给 mono / developIn 用 */
export function pictCanvas(p: Pict | null, b: Box, W: number, H: number, name: string): HTMLCanvasElement | null {
  const l = layer(name, W, H)
  if (!l) return null
  if (!p) {
    l.g.fillStyle = '#9a9a9a'
    l.g.fillRect(b.x, b.y, b.w, b.h)
    return l.c
  }
  l.g.save()
  l.g.beginPath()
  l.g.rect(b.x, b.y, b.w, b.h)
  l.g.clip()
  const s = Math.max(b.w / p.iw, b.h / p.ih)
  l.g.drawImage(p.img, b.x + (b.w - p.iw * s) / 2, b.y + (b.h - p.ih * s) / 2, p.iw * s, p.ih * s)
  l.g.restore()
  return l.c
}

export function blackLabel(ctx: Ctx, text: string, x: number, y: number, S: number, maxW: number): void {
  if (!text) return
  const fs = S * 0.03
  setFont(ctx, fs, { family: 'sans', weight: 900 })
  const tw = Math.min(maxW, ctx.measureText(text).width + fs * 1.1)
  ctx.fillStyle = ink
  ctx.fillRect(x, y, tw, fs * 1.6)
  ctx.fillStyle = '#ffffff'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, x + fs * 0.55, y + fs * 0.82, tw - fs * 1.1)
}

function paintShow(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Tools): void {
  const { W, H, S, land } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(0.2, item.duration ?? 4)
  const inSec = clamp(wnum(v, 'inSec', 0.7), 0.1, 3)
  const outSec = clamp(wnum(v, 'outSec', 0.4), 0, 2)
  const grain = clamp01(wnum(v, 'grain', 0.45))
  const level = clamp(wnum(v, 'level', 0), -1, 1)
  const list = Array.from({ length: 4 }, (_, i) => pictOf(tools.image(wstr(v, i ? `img${i + 1}` : 'img', '')) ?? null))
  const labels = listOf(wstr(v, 'items', ''))
  let last = -1
  list.forEach((p, i) => {
    if (p) last = i
  })
  const n = clamp(Math.max(last + 1, labels.length, 1), 1, 4)
  const cues = cueTimes(v, n, dur, false)
  const c = cueIndex(cues, t)
  const layout = wstr(v, 'layout', 'card')
  const face = faceRect(item, box, null)
  const qOut = outSec > 0.01 ? clamp01((dur - t) / outSec) : 1
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  if (layout === 'grid') {
    // 3×3 拼贴：九格轮着放这几张素材的不同裁法，整片黑白；讲到第几张，它的那几格扫描显影成彩色。
    // 每张素材只画一次（半分辨率：格子只有画面的 1/3 大），格子从里面裁一块
    const [cols, rows] = gridDims(3, land)
    const full: Box = { x: 0, y: 0, w: W, h: H }
    const cells = cellsOf(full, cols, rows, S * 0.018)
    const appear = clamp01(t / inSec)
    const w2 = Math.max(16, Math.round(W / 2))
    const h2 = Math.max(16, Math.round(H / 2))
    const srcs: Array<{ col: HTMLCanvasElement; bw: HTMLCanvasElement } | null> = []
    for (let j = 0; j < n; j += 1) {
      const col = pictCanvas(list[j] ?? null, { x: 0, y: 0, w: w2, h: h2 }, w2, h2, `mshow-g${j}`)
      const bw = col ? mono(col, w2, h2, 1, grain, level, `mshow-gm${j}`) : null
      srcs.push(col && bw ? { col, bw } : null)
    }
    ctx.fillStyle = ink
    ctx.globalAlpha = Math.min(1, qOut * 1.5)
    ctx.fillRect(0, 0, W, H)
    cells.forEach((cell, i) => {
      const k = clamp01(appear * cells.length * 0.9 - hash(i * 3.9) * cells.length * 0.75)
      if (k <= 0 || qOut <= 0.01) return
      const which = i % n
      const pair = srcs[which]
      if (!pair) return
      // 这一格从素材里裁哪一块（格子比例，放大 1.2–1.6 倍，中心按格子定死）
      const crop = mosaicCrop(i, 29)
      const z = 1 + (crop.z - 1) * 0.35
      const cs = Math.min(w2 / cell.w, h2 / cell.h) / z
      const sw = cell.w * cs
      const sh = cell.h * cs
      const sx = clamp(w2 * crop.fx - sw / 2, 0, w2 - sw)
      const sy = clamp(h2 * crop.fy - sh / 2, 0, h2 - sh)
      const colorK = which === c ? clamp01((t - cues[c] - 0.1) / 0.5) : 0
      const hh = cell.h * (k < 0.5 ? 0.45 : 1) * (qOut < 1 ? qOut : 1)
      ctx.save()
      ctx.beginPath()
      ctx.rect(cell.x, cell.y + (cell.h - hh) / 2, cell.w, hh)
      ctx.clip()
      // 扫描显影：扫描线以上彩色、以下黑白（按格子里的高度切开，源图按同样的比例切）
      const split = colorK > 0 ? easeInOut(colorK) : 0
      const part = (img: HTMLCanvasElement, f0: number, f1: number): void => {
        if (f1 <= f0) return
        ctx.drawImage(img, sx, sy + sh * f0, sw, sh * (f1 - f0), cell.x, cell.y + cell.h * f0, cell.w, cell.h * (f1 - f0))
      }
      part(pair.col, 0, split)
      part(pair.bw, split, 1)
      if (split > 0 && split < 1) {
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(cell.x, cell.y + cell.h * split - Math.max(1, S * 0.002), cell.w, Math.max(2, S * 0.004))
      }
      ctx.restore()
      // 当前那张的格子描一圈白边
      if (which === c && colorK > 0) {
        ctx.strokeStyle = '#ffffff'
        ctx.lineWidth = Math.max(2, S * 0.006)
        ctx.strokeRect(cell.x + S * 0.003, cell.y + S * 0.003, cell.w - S * 0.006, cell.h - S * 0.006)
      }
    })
    if (labels[c] && qOut > 0.5) blackLabel(ctx, labels[c], S * 0.04, H * 0.06, S, W * 0.6)
    ctx.restore()
    return
  }
  const zone = layout === 'full' ? { x: 0, y: 0, w: W, h: H } : zoneOf(W, H, face, land, clamp(wnum(v, 'size', 0.86), 0.4, 1))
  const cardOf = (p: Pict | null): Box => (layout === 'full' ? zone : fitIn(p, zone))
  const border = layout === 'full' ? 0 : Math.max(3, S * 0.012)
  const drawOne = (i: number, q: number, flip = 1): void => {
    const p = list[i] ?? null
    const b = cardOf(p)
    const src = pictCanvas(p, b, W, H, `mshow-p${i % 2}`)
    if (!src) return
    if (border) {
      ctx.fillStyle = ink
      const sq = flip
      ctx.fillRect(b.x + (b.w * (1 - sq)) / 2 - border, b.y - border, b.w * sq + border * 2, b.h + border * 2)
    }
    ctx.save()
    if (flip < 1) {
      const cx = b.x + b.w / 2
      ctx.beginPath()
      ctx.rect(cx - (b.w / 2) * flip, b.y, b.w * flip, b.h)
      ctx.clip()
      ctx.translate(cx, 0)
      ctx.scale(flip, 1)
      ctx.translate(-cx, 0)
    }
    const [cols, rows] = layout === 'full' ? gridDims(3, land) : [3, 2]
    developIn(ctx, src, W, H, S, q, 'grid', b, cols, rows, false, grain, level, `mshow-d${i % 2}`)
    ctx.restore()
    if (labels[i] && flip > 0.9 && q > 0.5) blackLabel(ctx, labels[i], b.x + (layout === 'full' ? S * 0.04 : 0), b.y + (layout === 'full' ? H * 0.06 : -S * 0.06), S, b.w)
  }
  if (qOut < 1) {
    // 出场：反着显影回黑白、格子收掉
    drawOne(c, qOut)
    ctx.restore()
    return
  }
  const since = t - cues[c]
  if (c > 0 && since < 0.36) {
    // 换下一张：上一张先压回黑白，整张卡横向翻面，翻过来是下一张（黑白），再显影
    const half = since / 0.36
    if (half < 0.5) drawOne(c - 1, 0.62, Math.cos(half * Math.PI))
    else drawOne(c, 0.6, Math.abs(Math.cos(half * Math.PI)))
    ctx.restore()
    return
  }
  const q = c > 0 ? clamp01(0.6 + (since - 0.36) / inSec) : clamp01(t / inSec)
  drawOne(c, q)
  ctx.restore()
}

// ── fx-eb3-mtitle 黑白标题 ─────────────────────────────────────────

function paintTitle(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Tools): void {
  const { W, H, S, land } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(0.2, item.duration ?? 3)
  const inSec = clamp(wnum(v, 'inSec', 0.5), 0.1, 3)
  const outSec = clamp(wnum(v, 'outSec', 0.3), 0, 2)
  const kOut = outSec > 0.01 ? clamp01((dur - t) / outSec) : 1
  const lines = wstr(v, 'text', '').split('|').map((s) => s.trim()).filter(Boolean)
  if (!lines.length) return
  const sub = wstr(v, 'sub', '').trim()
  const side = wstr(v, 'side', '').split('|').map((s) => s.trim()).filter(Boolean).slice(0, 3)
  const white = wstr(v, 'band', 'black') === 'white'
  const fg = white ? ink : '#ffffff'
  const bg = white ? '#ffffff' : ink
  const anim = wstr(v, 'anim', 'slam')
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  // 画面压成黑白（标题在的时候）
  if (boolParam(v, 'mono', true)) {
    const snap = tools.snapshot('eb3-mtitle', work)
    const k = Math.min(easeOut(t / Math.min(0.25, inSec)), kOut)
    if (snap && k > 0.01) {
      const M = mono(snap, W, H, k, clamp01(wnum(v, 'grain', 0.45)), 0, 'mtitle')
      if (M) {
        ctx.clearRect(0, 0, W, H)
        ctx.drawImage(M, 0, 0)
      }
    }
  }
  // 版面：底条宽 = 整屏，字号按最宽一行放进 0.9 宽
  const pad = S * 0.04
  let size = S * (land ? 0.11 : 0.12)
  setFont(ctx, size, { family: 'sans', weight: 900 })
  const sideW = side.length ? S * 0.12 : 0
  const maxW = W - pad * 2 - sideW
  for (const l of lines) {
    const w = ctx.measureText(l).width
    if (w > maxW) size *= maxW / w
  }
  // 第一行小一号（海报上面那行），后面的大
  const sizes = lines.map((_, i) => (lines.length > 1 && i === 0 ? size * 0.62 : size))
  const subSize = size * 0.5
  const lh = (s: number): number => s * 1.08
  const bandH = pad * 1.2 + sizes.reduce((a, s) => a + lh(s), 0) + (sub ? subSize * 1.35 : 0)
  const face = faceRect(item, box, null)
  const pos = wstr(v, 'pos', 'top')
  const y0 = pos === 'bottom' ? H * 0.76 - bandH : pos === 'middle' ? clamp(face.y + face.h * 1.7, H * 0.4, H * 0.76 - bandH) : H * 0.04
  // 底条：从左往右一档档切出来（两档定格），出场往上收
  const bandK = anim === 'type' ? clamp01(t / (inSec * 0.3)) : t < inSec * 0.12 ? 0.55 : 1
  const hK = kOut
  ctx.fillStyle = bg
  ctx.fillRect(0, y0 + bandH * (1 - hK), W * bandK, bandH * hK)
  ctx.save()
  ctx.beginPath()
  ctx.rect(0, y0 + bandH * (1 - hK), W * bandK, bandH * hK)
  ctx.clip()
  let y = y0 + pad * 0.6
  lines.forEach((line, i) => {
    const s = sizes[i]
    const start = (i / Math.max(1, lines.length)) * inSec * 0.6
    const k = clamp01((t - start) / (inSec * 0.4))
    setFont(ctx, s, { family: 'sans', weight: 900 })
    ctx.textBaseline = 'top'
    ctx.textAlign = 'left'
    ctx.fillStyle = fg
    const x = pad
    if (k > 0) {
      if (anim === 'slam') {
        // 两档：先大 1.18 倍（一帧反白底），再落到原大
        const big = k < 0.5
        ctx.save()
        if (big) {
          ctx.fillStyle = fg
          ctx.fillRect(0, y - s * 0.05, W, lh(s))
          ctx.fillStyle = bg
          ctx.translate(x, y)
          ctx.scale(1.18, 1.18)
          ctx.fillText(line, 0, -s * 0.05)
        } else ctx.fillText(line, x, y)
        ctx.restore()
      } else if (anim === 'shutter') {
        ctx.fillText(line, x, y)
        // 五条遮挡条一条条抽走
        const bars = 5
        for (let b = 0; b < bars; b += 1) {
          const kb = clamp01(k * (bars + 1) - b)
          if (kb >= 1) continue
          ctx.fillStyle = bg
          const bh = lh(s) / bars
          ctx.fillRect(x + (W - x) * kb, y + b * bh, W, bh + 1)
        }
      } else if (anim === 'split') {
        const e = easeOut(k)
        ctx.save()
        ctx.beginPath()
        ctx.rect(0, y, W, s * 0.55)
        ctx.clip()
        ctx.fillText(line, x - (1 - e) * W * 0.6, y)
        ctx.restore()
        ctx.save()
        ctx.beginPath()
        ctx.rect(0, y + s * 0.55, W, lh(s))
        ctx.clip()
        ctx.fillText(line, x + (1 - e) * W * 0.6, y)
        ctx.restore()
      } else {
        const chars = Array.from(line)
        const nShow = Math.floor(chars.length * k)
        const part = chars.slice(0, nShow).join('')
        ctx.fillText(part, x, y)
        if (k < 1 && Math.floor(t * 6) % 2 === 0) ctx.fillRect(x + ctx.measureText(part).width + s * 0.05, y + s * 0.08, s * 0.5, s * 0.86)
      }
    }
    y += lh(s)
  })
  if (sub) {
    const k = clamp01((t - inSec * 0.55) / (inSec * 0.4))
    if (k > 0) {
      setFont(ctx, subSize, { family: 'sans', weight: 400 })
      ctx.fillStyle = fg
      ctx.textBaseline = 'top'
      const chars = Array.from(sub)
      ctx.fillText(chars.slice(0, Math.ceil(chars.length * k)).join(''), pad, y + subSize * 0.1)
    }
  }
  if (side.length) {
    const fs = Math.min(S * 0.022, (bandH - pad) / 3.6)
    setFont(ctx, fs, { family: 'sans', weight: 800 })
    ctx.fillStyle = fg
    ctx.textAlign = 'right'
    ctx.textBaseline = 'top'
    side.forEach((s, i) => ctx.fillText(Array.from(s).join(' '), W - pad * 0.6, y0 + bandH - pad * 0.5 - (side.length - i) * fs * 1.3))
  }
  ctx.restore()
  ctx.restore()
}

// ── fx-eb3-mframe 海报栏（常驻） ───────────────────────────────────

function paintFrame(work: HTMLCanvasElement, ctx: Ctx, _box: Box, item: FxItem, v: MotionValues, tools: Tools): void {
  const { W, H, S, land } = frameOf(work)
  const t = timeOf(item)
  const inSec = clamp(wnum(v, 'inSec', 0.9), 0.1, 3)
  const snap = tools.snapshot('eb3-mframe', work)
  if (!snap) return
  const grain = clamp01(wnum(v, 'grain', 0.45))
  const level = clamp(wnum(v, 'level', 0), -1, 1)
  const monoMode = wstr(v, 'mono', 'enter')
  const title = wstr(v, 'title', '').split('|').map((s) => s.trim()).filter(Boolean)
  const sub = wstr(v, 'sub', '').trim()
  const side = wstr(v, 'side', '').split('|').map((s) => s.trim()).filter(Boolean).slice(0, 3)
  const info = wstr(v, 'info', '').split('|').map((s) => s.trim()).filter(Boolean).slice(0, 2)
  const tag = wstr(v, 'tag', '').split('|').map((s) => s.trim())
  const logo = wstr(v, 'logo', '').trim().slice(0, 2)
  const pad = S * 0.035
  const headH = title.length || sub ? H * (land ? 0.2 : 0.15) : 0
  const footH = info.length || logo || tag.some(Boolean) ? H * (land ? 0.1 : 0.07) : 0
  const line = Math.max(3, S * 0.008)
  const win = frameWindow(W, H, S, land, headH > 0, footH > 0)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, W, H)
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, W, H)
  // 主画面：原位裁进窗口（人脸位置不动，别的元件按人脸框排不会错）；开场黑白格子亮起再显影
  ctx.save()
  ctx.beginPath()
  ctx.rect(win.x, win.y, win.w, win.h)
  ctx.clip()
  ctx.fillStyle = ink
  ctx.fillRect(win.x, win.y, win.w, win.h)
  if (monoMode === 'always') {
    const M = mono(snap, W, H, 1, grain, level, 'mframe')
    if (M) ctx.drawImage(M, 0, 0)
  } else if (monoMode === 'enter' && t < inSec) developIn(ctx, snap, W, H, S, clamp01(t / inSec), 'grid', win, ...gridDims(3, land), false, grain, level, 'mframe')
  else ctx.drawImage(snap, 0, 0)
  ctx.restore()
  ctx.strokeStyle = ink
  ctx.lineWidth = line
  ctx.strokeRect(win.x - line / 2, win.y - line / 2, win.w + line, win.h + line)
  const k = clamp01(t / (inSec * 0.5))
  // 标题栏：黑底白色粗体；一档档切出来
  if (headH) {
    const hk = k < 0.3 ? 0.4 : 1
    ctx.fillStyle = ink
    ctx.fillRect(0, 0, W * hk, headH)
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, 0, W * hk, headH)
    ctx.clip()
    const sideW = side.length ? S * 0.14 : 0
    const avail = W - pad * 2
    const rows = [...title.map((s, i) => ({ s, big: i === title.length - 1 && title.length > 1 })), ...(sub ? [{ s: sub, big: false }] : [])]
    let total = 0
    const sizes = rows.map((r, i) => {
      const isSub = sub && i === rows.length - 1
      let fs = headH * (r.big ? 0.36 : isSub ? 0.27 : 0.22)
      setFont(ctx, fs, { family: 'sans', weight: isSub ? 400 : 900 })
      const w = ctx.measureText(r.s).width
      const room = isSub ? avail - sideW : avail
      if (w > room) fs *= room / w
      total += fs * 1.08
      return fs
    })
    const sc = Math.min(1, (headH - pad * 0.8) / Math.max(1, total))
    let y = (headH - total * sc) / 2
    rows.forEach((r, i) => {
      const fs = sizes[i] * sc
      const isSub = sub && i === rows.length - 1
      setFont(ctx, fs, { family: 'sans', weight: isSub ? 400 : 900 })
      ctx.fillStyle = '#ffffff'
      ctx.textBaseline = 'top'
      ctx.textAlign = isSub ? 'left' : 'center'
      ctx.fillText(r.s, isSub ? pad : W / 2, y)
      y += fs * 1.08
    })
    if (side.length) {
      const fs = Math.min(S * 0.02, headH * 0.09)
      setFont(ctx, fs, { family: 'sans', weight: 800 })
      ctx.textAlign = 'right'
      side.forEach((s, i) => ctx.fillText(Array.from(s).join(' '), W - pad, headH - pad * 0.4 - (side.length - i) * fs * 1.25))
    }
    ctx.restore()
  }
  // 信息栏：白底，上面一条黑线；左边圆圈字标 + 两行信息，右边黑块四格字
  if (footH) {
    const fy = H - footH
    ctx.fillStyle = ink
    ctx.fillRect(0, fy - line * 0.5, W * (k < 0.3 ? 0.4 : 1), line)
    const fk = clamp01((t - inSec * 0.3) / (inSec * 0.3))
    if (fk > 0) {
      ctx.save()
      ctx.globalAlpha = fk < 0.5 ? 0.5 : 1
      let x = pad
      if (logo) {
        const r = footH * 0.32
        ctx.beginPath()
        ctx.arc(x + r, fy + footH / 2, r, 0, Math.PI * 2)
        ctx.lineWidth = Math.max(2, r * 0.14)
        ctx.strokeStyle = ink
        ctx.stroke()
        setFont(ctx, r * 1.05, { family: 'sans', weight: 900 })
        ctx.fillStyle = ink
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(logo, x + r, fy + footH / 2)
        x += r * 2 + pad * 0.5
      }
      const tagW = tag.some(Boolean) ? Math.min(W * 0.3, footH * 2.6) : 0
      const fs = Math.min(footH * 0.28, S * 0.026)
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      info.forEach((s, i) => {
        setFont(ctx, fs, { family: 'sans', weight: i === 0 ? 800 : 600 })
        ctx.fillStyle = ink
        ctx.fillText(s, x, fy + footH / 2 + (i - (info.length - 1) / 2) * fs * 1.25, W - x - tagW - pad)
      })
      if (tagW) {
        const tx = W - tagW - line
        ctx.fillStyle = ink
        ctx.fillRect(tx, fy + line, tagW, footH - line * 2)
        const ts = Math.min((footH - line * 2) * 0.32, S * 0.024)
        setFont(ctx, ts, { family: 'sans', weight: 900 })
        ctx.fillStyle = '#ffffff'
        ctx.textBaseline = 'middle'
        const cells: Array<[number, number, CanvasTextAlign]> = [
          [tx + ts * 0.4, fy + footH * 0.32, 'left'],
          [tx + tagW - ts * 0.4, fy + footH * 0.32, 'right'],
          [tx + ts * 0.4, fy + footH * 0.7, 'left'],
          [tx + tagW - ts * 0.4, fy + footH * 0.7, 'right']
        ]
        cells.forEach(([cx, cy, al], i) => {
          if (!tag[i]) return
          ctx.textAlign = al
          ctx.fillText(tag[i], cx, cy)
        })
      }
      ctx.restore()
    }
  }
  ctx.restore()
}

const withGrain =
  (paint: Eb3Painter): Eb3Painter =>
    (work, ctx, box, item, v, tools) => {
      setGrainTime(timeOf(item))
      paint(work, ctx, box, item, v, tools)
    }

export const EB3H_PAINTERS: Record<string, Eb3Painter> = {
  'fx-eb3-mcut': withGrain(paintCut),
  'fx-eb3-mmono': withGrain(paintMono),
  'fx-eb3-mshow': withGrain(paintShow),
  'fx-eb3-mtitle': withGrain(paintTitle),
  'fx-eb3-mframe': withGrain(paintFrame)
}

/** 效果面板缩略图：3×3 黑格子 + 一条黑底白字 */
export function paintEb3hThumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!EB3H_IDS.has(id)) return false
  const W = width
  const H = height
  const S = Math.min(W, H)
  ctx.save()
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, W, H)
  const cells = cellsOf({ x: 0, y: H * 0.22, w: W, h: H * 0.78 }, 3, 3, S * 0.03)
  const r = rand(5)
  cells.forEach((c) => {
    ctx.fillStyle = ink
    ctx.fillRect(c.x, c.y, c.w, c.h)
    ctx.fillStyle = '#ffffff'
    for (let i = 0; i < 4; i += 1) ctx.fillRect(c.x + r() * c.w * 0.7, c.y + r() * c.h * 0.7, c.w * (0.15 + r() * 0.3), c.h * (0.1 + r() * 0.3))
  })
  ctx.fillStyle = ink
  ctx.fillRect(0, 0, W, H * 0.2)
  setFont(ctx, H * 0.1, { family: 'sans', weight: 900 })
  ctx.fillStyle = '#ffffff'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(id === 'fx-eb3-mtitle' ? 'TITLE' : id === 'fx-eb3-mcut' ? 'CUT' : 'MONO', W / 2, H * 0.1)
  ctx.restore()
  return true
}
